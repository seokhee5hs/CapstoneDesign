import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createClassroomHandler} from '../server/classroom.ts';
import {ApiError,authorize,assertIdentity} from '../server/policy.ts';
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const name of fs.readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())sql.exec(fs.readFileSync(`drizzle/${name}`,'utf8'));
 for(const [id,role] of [['a','student'],['b','student'],['prof','teacher']])sql.prepare('INSERT INTO members (id,email,name,role,enabled,demo,created_at) VALUES (?,?,?,?,1,0,?)').run(id,`${id}@school.edu`,id,role,'now');
 const db={prepare(text){let params=[];const statement={bind(...args){params=args;return statement;},async first(){return sql.prepare(text).get(...params)||null;},async all(){return {results:sql.prepare(text).all(...params)};},async run(){const r=sql.prepare(text).run(...params);return {meta:{changes:Number(r.changes)}};}};return statement;},async batch(statements){sql.exec('BEGIN');try{const values=[];for(const statement of statements)values.push(await statement.run());sql.exec('COMMIT');return values;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const handler=createClassroomHandler({bindings:()=>({DB:db}),currentMember:async r=>{const id=r.headers.get('authorization')?.replace('Bearer ','');if(!id)throw new ApiError(401,'login required');const member=sql.prepare('SELECT * FROM members WHERE id=?').get(id);return authorize(member);},jsonBody:r=>r.json(),publicConfig:()=>({configured:false}),result:(body,status=200)=>Response.json(body,{status})});
 const call=(who,path,method='GET',body)=>handler(new Request(`https://site.example/api/classroom/${path}`,{method,headers:who?{authorization:`Bearer ${who}`,'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{})}));
 return {sql,call};
}
test('API rejects anonymous users, cross-student reads, role escalation and teacher writes to student work',async()=>{
 const {call}=fixture();assert.equal((await call(null,'workspace')).status,401);assert.equal((await call('a','workspace?student=b')).status,403);assert.equal((await call('a','roster')).status,403);assert.equal((await call('a','review','PUT',{student:'a',data:{},revision:0})).status,403);assert.equal((await call('prof','workspace?student=a','PUT',{data:{},revision:0})).status,403);assert.equal((await call('a','workspace','PUT',{data:{role:'teacher'},revision:0})).status,400);
});
test('API saves consecutive revisions, detects stale updates, isolates students and reloads persisted data',async()=>{
 const {call}=fixture();let r=await call('a','workspace','PUT',{data:{team:'A',notes:{report:'one'},checks:{}},revision:0});assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
 r=await call('a','workspace','PUT',{data:{team:'A',notes:{report:'two'},checks:{}},revision:1});assert.equal(r.status,200);assert.equal((await r.json()).revision,2);
 assert.equal((await call('a','workspace','PUT',{data:{notes:{report:'stale'}},revision:1})).status,409);
 assert.equal((await (await call('a','workspace')).json()).workspace.data.notes.report,'two');assert.deepEqual((await (await call('b','workspace')).json()).workspace.data.notes,{});
});
test('teacher drafts remain private; only explicitly shared feedback reaches its student',async()=>{
 const {call}=fixture();const review={notes:{'internal':'PRIVATE','프롬프트 / 본문':'PROMPT','학생에게 공유할 피드백':'학생용 의견'},checks:{},statuses:{}};
 assert.equal((await call('prof','review','PUT',{student:'a',data:review,revision:0})).status,200);
 let student=await (await call('a','workspace')).json();assert.doesNotMatch(JSON.stringify(student),/PRIVATE|PROMPT|학생용 의견/);
 assert.equal((await call('a','share-feedback','POST',{student:'a'})).status,403);
 assert.equal((await call('prof','share-feedback','POST',{student:'a'})).status,200);
 student=await (await call('a','workspace')).json();assert.match(JSON.stringify(student),/학생용 의견/);assert.doesNotMatch(JSON.stringify(student),/PRIVATE|PROMPT/);
 assert.doesNotMatch(JSON.stringify(await (await call('b','workspace')).json()),/학생용 의견/);
 assert.equal((await call('prof','review','PUT',{student:'a',data:{notes:{internal:'new private'}},revision:1})).status,200);
 assert.match(JSON.stringify(await (await call('a','workspace')).json()),/학생용 의견/);
});
test('30 demo learners seed idempotently, cannot authenticate, and are separate from real roster capacity',async()=>{
 const {call,sql}=fixture();assert.equal((await call('prof','seed-demo','POST',{})).status,200);await call('prof','seed-demo','POST',{});
 assert.equal(sql.prepare('SELECT COUNT(*) as n FROM members WHERE demo=1').get().n,30);assert.equal((await call('demo-student-01','workspace')).status,403);assert.equal((await call('a','seed-demo','POST',{})).status,403);
 const rows=Array.from({length:28},(_,i)=>({name:`학생 ${i}`,email:`s${i}@school.edu`}));assert.equal((await call('prof','roster','POST',{students:rows})).status,200);
 assert.equal((await call('prof','roster','POST',{students:[{name:'31',email:'extra@school.edu'}]})).status,400);
 assert.equal((await call('prof','roster','POST',{students:[{name:'overwrite teacher',email:'prof@school.edu'}]})).status,400);
});
test('identity requires verified email and disabled accounts cannot gain access',()=>{
 assert.throws(()=>assertIdentity({id:'x',email:'x@school.edu'}),/확인된 이메일/);assert.doesNotThrow(()=>assertIdentity({id:'x',email:'x@school.edu',email_confirmed_at:'now'}));assert.throws(()=>authorize({enabled:0,demo:0}),/등록된/);
});
