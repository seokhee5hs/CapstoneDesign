import {ApiError,validateState,validateRoster,type Member} from '@/server/policy';
import {demoStudents} from '@/db/demo-students';
type Services={bindings:()=>{DB:D1Database};currentMember:(request:Request)=>Promise<Member>;jsonBody:(request:Request)=>Promise<Record<string,unknown>>;publicConfig:()=>unknown;result:(body:unknown,status?:number)=>Response};
export function createClassroomHandler({bindings,currentMember,jsonBody,publicConfig,result}:Services){
 return async function handle(request:Request){
 try{
  const url=new URL(request.url),action=url.pathname.split('/').pop(),method=request.method;
  if(action==='config'&&method==='GET')return result(publicConfig());
  const user=await currentMember(request),db=bindings().DB;
  if(action==='session'&&method==='GET')return result({user:{id:user.id,email:user.email,name:user.name,role:user.role}});
  if(action==='workspace'){
   const target=url.searchParams.get('student')||user.id;
   if(target!==user.id&&user.role!=='teacher')throw new ApiError(403,'다른 학생의 기록에 접근할 수 없습니다.');
   if(method==='GET'){
    const workspace=await db.prepare('SELECT data,revision,updated_at FROM workspaces WHERE member_id = ?').bind(target).first<{data:string;revision:number;updated_at:string}>();
    const review=await db.prepare('SELECT data,published_data,revision,updated_at FROM reviews WHERE student_id = ?').bind(target).first<{data:string;published_data:string;revision:number;updated_at:string}>();
    return result({workspace:workspace?{...workspace,data:JSON.parse(workspace.data)}:{data:{checks:{},notes:{},team:''},revision:0},review:review?{revision:review.revision,updated_at:review.updated_at,data:JSON.parse(user.role==='teacher'?review.data:review.published_data)}:{data:{checks:{},notes:{},statuses:{}},revision:0}});
   }
   if(method==='PUT'){
    if(user.role!=='student'||target!==user.id)throw new ApiError(403,'학생은 본인의 학습 기록만 저장할 수 있습니다.');
    const body=await jsonBody(request),value=validateState(body.data);if(!Number.isInteger(body.revision)||typeof body.revision!=='number'||body.revision<0)throw new ApiError(400,'기록 버전을 확인하세요.');
    const r=await db.prepare('INSERT INTO workspaces (member_id,data,revision,updated_at) SELECT ?,?,1,? WHERE ? = 0 OR EXISTS(SELECT 1 FROM workspaces WHERE member_id = ?) ON CONFLICT(member_id) DO UPDATE SET data=excluded.data,revision=workspaces.revision+1,updated_at=excluded.updated_at WHERE workspaces.revision = ?').bind(user.id,JSON.stringify(value),new Date().toISOString(),body.revision,user.id,body.revision).run();
    if(!r.meta.changes)throw new ApiError(409,'다른 화면에서 기록이 변경되었습니다. 작성 내용을 내보낸 뒤 새로 불러오세요.');
    return result({revision:Number(body.revision)+1});
   }
  }
  if(action==='review'&&method==='PUT'){
   if(user.role!=='teacher')throw new ApiError(403,'교수자만 검토 기록을 작성할 수 있습니다.');
   const body=await jsonBody(request),value=validateState(body.data,true);
   if(typeof body.student!=='string'||!Number.isInteger(body.revision)||typeof body.revision!=='number'||body.revision<0)throw new ApiError(400,'대상 학생과 기록 버전을 확인하세요.');
   const student=await db.prepare("SELECT id FROM members WHERE id=? AND role='student'").bind(body.student).first();if(!student)throw new ApiError(404,'대상 학생이 없습니다.');
   const r=await db.prepare('INSERT INTO reviews (student_id,teacher_id,data,revision,updated_at) SELECT ?,?,?,1,? WHERE ? = 0 OR EXISTS(SELECT 1 FROM reviews WHERE student_id = ?) ON CONFLICT(student_id) DO UPDATE SET teacher_id=excluded.teacher_id,data=excluded.data,revision=reviews.revision+1,updated_at=excluded.updated_at WHERE reviews.revision = ?').bind(body.student,user.id,JSON.stringify(value),new Date().toISOString(),body.revision,body.student,body.revision).run();
   if(!r.meta.changes)throw new ApiError(409,'검토 기록이 변경되었습니다. 현재 내용을 내보낸 뒤 새로 불러오세요.');return result({revision:Number(body.revision)+1});
  }
  if(action==='share-feedback'&&method==='POST'){
   if(user.role!=='teacher')throw new ApiError(403,'교수자 권한이 필요합니다.');
   const body=await jsonBody(request);
   if(typeof body.student!=='string')throw new ApiError(400,'대상 학생을 확인하세요.');
   const review=await db.prepare('SELECT data FROM reviews WHERE student_id=?').bind(body.student).first<{data:string}>();
   const feedback=review?JSON.parse(review.data).notes?.['학생에게 공유할 피드백']:'';
   if(typeof feedback!=='string'||!feedback.trim())throw new ApiError(400,'학생에게 공유할 피드백을 먼저 작성하고 저장하세요.');
   await db.prepare('UPDATE reviews SET published_data=? WHERE student_id=?').bind(JSON.stringify({notes:{'교수자 공유 피드백':feedback},checks:{},statuses:{}}),body.student).run();
   return result({shared:true});
  }
  if(action==='roster'){
   if(user.role!=='teacher')throw new ApiError(403,'교수자 권한이 필요합니다.');
   if(method==='GET')return result({students:(await db.prepare("SELECT id,name,email,enabled,demo FROM members WHERE role='student' ORDER BY demo,name").all()).results});
   if(method==='POST'){
    const rows=validateRoster((await jsonBody(request)).students),now=new Date().toISOString();
    const existing=(await db.prepare('SELECT email,role,demo FROM members').all<Pick<Member,'email'|'role'|'demo'>>()).results;
    if(rows.some(r=>existing.some(e=>e.email===r.email&&(e.role!=='student'||e.demo))))throw new ApiError(400,'기존 교수자 또는 가상 계정과 충돌하는 이메일입니다.');
    const all=new Set([...existing.filter(e=>e.role==='student'&&!e.demo).map(e=>e.email),...rows.map(r=>r.email)]);if(all.size>30)throw new ApiError(400,'현재 수업은 실제 학생 30명까지 등록할 수 있습니다.');
    await db.batch(rows.map(r=>db.prepare("INSERT INTO members (id,email,name,role,enabled,demo,created_at) SELECT ?,?,?,'student',1,0,? WHERE (SELECT COUNT(*) FROM members WHERE role='student' AND demo=0)<30 OR EXISTS(SELECT 1 FROM members WHERE email=?) ON CONFLICT(email) DO UPDATE SET name=excluded.name WHERE members.role='student' AND members.demo=0").bind(crypto.randomUUID(),r.email,r.name,now,r.email)));
    return result({registered:rows.length});
   }
  }
  if(action==='seed-demo'&&method==='POST'){
   if(user.role!=='teacher')throw new ApiError(403,'교수자 권한이 필요합니다.');
   const now=new Date().toISOString();
   await db.batch(demoStudents.flatMap(s=>[db.prepare("INSERT OR IGNORE INTO members (id,email,name,role,enabled,demo,created_at) VALUES (?,?,?,'student',0,1,?)").bind(s.id,s.email,s.name,now),db.prepare('INSERT OR IGNORE INTO workspaces (member_id,data,revision,updated_at) VALUES (?,?,1,?)').bind(s.id,JSON.stringify(s.workspace),now)]));return result({count:30,loginEnabled:false});
  }
  throw new ApiError(404,'지원하지 않는 요청입니다.');
 }catch(e){if(e instanceof ApiError)return result({error:e.message},e.status);return result({error:'서버 요청을 처리하지 못했습니다. 잠시 후 다시 시도하세요.'},500);}
}
}
