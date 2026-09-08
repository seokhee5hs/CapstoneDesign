import {bindings,currentMember,jsonBody,publicConfig,result} from '@/server/runtime';
import {createClassroomHandler} from '@/server/classroom';
export const dynamic='force-dynamic';
const handle=createClassroomHandler({bindings,currentMember,jsonBody,publicConfig,result});
export const GET=handle;export const POST=handle;export const PUT=handle;
