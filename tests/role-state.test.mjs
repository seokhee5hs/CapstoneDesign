import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,restoreState,updateTeacher,teacherSummary,teacherExport} from '../app/role-state.ts';

test('legacy student drafts survive migration and gain empty teacher records',()=>{
 const legacy={role:'teacher',team:'팀 A',checks:{'approve-0-0':true,'track-0-0':true},notes:{'evidence-0':'인터뷰 근거','report-1':'학생 서론'}};
 const restored=restoreState(legacy);
 assert.deepEqual(restored.checks,legacy.checks);assert.deepEqual(restored.notes,legacy.notes);
 assert.deepEqual(restored.teacher,{notes:{},statuses:{},checks:{}});
 assert.equal(restored.role,'teacher');
});
test('teacher review changes never overwrite student evidence or completion',()=>{
 const s=restoreState({checks:{'approve-0-0':true},notes:{'evidence-0':'학생 원문','report-1':'학생 서론'}});
 const old=structuredClone(s);
 let next=updateTeacher(s,'notes','기획 / 문제 정의 피드백','교수자 의견');
 next=updateTeacher(next,'statuses','기획 / 0','보완 필요');
 next=updateTeacher(next,'checks','발표 / 관찰',true);
 assert.deepEqual(next.notes,s.notes);assert.deepEqual(next.checks,s.checks);assert.deepEqual(s,old);
 assert.equal(next.teacher.notes['기획 / 문제 정의 피드백'],'교수자 의견');
 assert.equal(teacherSummary(next.teacher).reviewed,1);assert.equal(teacherSummary(next.teacher).needsWork,1);
});
test('round trip and role switching preserve independent drafts',()=>{
 let s=initialState();s.notes['report-0']='학생 요약';s.role='teacher';
 s=updateTeacher(s,'notes','보고서 / 표지 피드백','근거 보완');
 s=restoreState(JSON.parse(JSON.stringify(s)));s.role='student';
 assert.equal(s.notes['report-0'],'학생 요약');assert.equal(s.teacher.notes['보고서 / 표지 피드백'],'근거 보완');
 s.notes['report-0']='학생 수정';s.role='teacher';
 assert.equal(s.teacher.notes['보고서 / 표지 피드백'],'근거 보완');
});
test('dashboard counts reviews rather than student answers or unrelated statuses',()=>{
 const s=restoreState({checks:{'approve-0-0':true},teacher:{statuses:{'기획 / 0':'확인 완료','기획 / 1':'보완 필요','기획 / 2':'미검토','기획 / 99':'확인 완료','보고서 / 2':'보완 필요','기획 종합 의견':'다음 단계 진행 권고'}}});
 assert.deepEqual(teacherSummary(s.teacher),{reviewed:2,needsWork:1,reports:1});
});
test('teacher export contains review feedback, excludes student drafts and prompt inputs',()=>{
 const s=restoreState({notes:{'report-0':'STUDENT_PRIVATE_DRAFT'},teacher:{notes:{'지도 대상 팀':'팀 A','피드백':'근거를 보완하세요','프롬프트 / 0 / [본문]':'PROMPT_INPUT'},statuses:{'기획 종합 의견':'보완 후 재검토'}}});
 const text=teacherExport(s);assert.match(text,/교수자 지도 기록/);assert.match(text,/근거를 보완하세요/);assert.match(text,/공식 승인 처리되지/);
 assert.doesNotMatch(text,/STUDENT_PRIVATE_DRAFT|PROMPT_INPUT/);
});
test('malformed storage and invalid updates do not corrupt records',()=>{
 assert.deepEqual(restoreState(null),initialState());
 const s=restoreState({role:'admin',notes:{safe:'ok',bad:3},checks:{yes:true,no:'yes'},teacher:{notes:[],checks:null}});
 assert.equal(s.role,'student');assert.deepEqual(s.notes,{safe:'ok'});assert.deepEqual(s.checks,{yes:true});
 assert.throws(()=>updateTeacher(s,'checks','test','yes'),/Invalid/);
 assert.throws(()=>updateTeacher(s,'notes','test',false),/Invalid/);
});
