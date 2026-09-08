export type TeacherRecord = { notes: Record<string,string>; statuses: Record<string,string>; checks: Record<string,boolean> };
export type Saved = { checks: Record<string,boolean>; notes: Record<string,string>; role: string; team: string; teacher: TeacherRecord };
export const emptyTeacher = (): TeacherRecord => ({notes:{},statuses:{},checks:{}});
export const initialState = (): Saved => ({checks:{},notes:{},role:'student',team:'',teacher:emptyTeacher()});
function record<T extends string|boolean>(value:unknown,type:'string'|'boolean'):Record<string,T>{
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).filter(([,v])=>typeof v===type)) as Record<string,T>;
}
export function restoreState(value:unknown):Saved{
 if(!value||typeof value!=='object')return initialState();
 const v=value as Partial<Saved>,t=v.teacher;
 return {checks:record<boolean>(v.checks,'boolean'),notes:record<string>(v.notes,'string'),role:v.role==='teacher'?'teacher':'student',team:typeof v.team==='string'?v.team:'',teacher:{notes:record<string>(t?.notes,'string'),statuses:record<string>(t?.statuses,'string'),checks:record<boolean>(t?.checks,'boolean')}};
}
export function updateTeacher(state:Saved,kind:'notes'|'statuses'|'checks',id:string,value:string|boolean):Saved{
 if((kind==='checks'&&typeof value!=='boolean')||(kind!=='checks'&&typeof value!=='string'))throw new Error('Invalid teacher record value');
 return {...state,teacher:{...state.teacher,[kind]:{...state.teacher[kind],[id]:value}}};
}
export function teacherSummary(t:TeacherRecord){
 return {reviewed:Array.from({length:5},(_,i)=>t.statuses[`기획 / ${i}`]).filter(v=>v==='확인 완료'||v==='보완 필요').length,needsWork:Array.from({length:5},(_,i)=>t.statuses[`기획 / ${i}`]).filter(v=>v==='보완 필요').length,reports:Array.from({length:11},(_,i)=>t.statuses[`보고서 / ${i}`]).filter(v=>v==='확인 완료'||v==='보완 필요').length};
}
function recordLabel(key:string):string{
 const sections:Record<string,string[]>={
  '기획':['문제 정의','사용자 가치','시장 및 독창성','기술적 실현성','범위 및 MVP'],
  '보고서':['표지 / 요약','1. 서론','2. 문제 정의 및 목표','3. 조사 및 분석','4. 기획 및 설계','5. 시스템 설계','6. 구현','7. 테스트 및 품질 개선','8. 결과 및 데모','9. 회고 및 향후 개선','부록'],
  '개입':['기획 불명확','팀 불화 또는 참여 저하','개발 지연','보고서·성과 부족','시연 실패 또는 발표 불안']
 };
 const match=key.match(/^(기획|보고서|개입) \/ (\d+)$/);
 return match&&sections[match[1]][Number(match[2])]?`${match[1]} / ${sections[match[1]][Number(match[2])]}`:key;
}
export function teacherExport(state:Saved):string{
 const t=state.teacher;
 return ['# 캡스톤 교수자 지도 기록',`내보낸 날짜: ${new Date().toLocaleDateString('ko-KR')}`,`지도 대상: ${t.notes['지도 대상 팀']||state.team||'미입력'}`,'교수자 전용 지도 메모입니다. 별도로 공유한 피드백만 학생에게 공개되며 공식 승인 처리되지 않습니다.','## 검토 상태',...Object.entries(t.statuses).map(([k,v])=>`${recordLabel(k)}: ${v}`),'## 상담 및 피드백',...Object.entries(t.notes).filter(([k])=>!k.startsWith('프롬프트 /')).map(([k,v])=>`### ${k}\n${v}`),'## 지도 확인 항목',...Object.entries(t.checks).map(([k,v])=>`${v?'[x]':'[ ]'} ${k}`)].join('\n\n');
}
