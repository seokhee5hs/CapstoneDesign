import { env } from 'cloudflare:workers';
import {createClient} from '@supabase/supabase-js';
import {ApiError,assertIdentity,authorize,normalizeEmail,type Member} from './policy';
export type AppEnv={DB:D1Database;SUPABASE_URL?:string;SUPABASE_PUBLISHABLE_KEY?:string;BOOTSTRAP_TEACHER_EMAIL?:string;KAKAO_ENABLED?:string};
export function bindings(){return env as unknown as AppEnv;}
export function publicConfig(){const e=bindings();return {configured:!!(e.SUPABASE_URL&&e.SUPABASE_PUBLISHABLE_KEY),url:e.SUPABASE_URL||'',key:e.SUPABASE_PUBLISHABLE_KEY||'',kakao:e.KAKAO_ENABLED==='true'};}
export async function currentMember(request:Request,teacher=false):Promise<Member>{
 const e=bindings(),cfg=publicConfig();
 if(!cfg.configured)throw new ApiError(503,'인증 서비스 설정이 아직 완료되지 않았습니다.');
 if(!e.DB)throw new ApiError(503,'데이터베이스 연결을 확인하세요.');
 const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)throw new ApiError(401,'로그인 후 이용하세요.');
 const supabase=createClient(cfg.url,cfg.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await supabase.auth.getUser(token);
 if(error)throw new ApiError(401,'로그인이 만료되었거나 유효하지 않습니다. 다시 로그인하세요.');
 const user=data.user;assertIdentity(user);const email=normalizeEmail(user.email);
 let member=await e.DB.prepare('SELECT * FROM members WHERE auth_user_id = ?').bind(user.id).first<Member>();
 if(!member){
  const invited=await e.DB.prepare('SELECT * FROM members WHERE email = ?').bind(email).first<Member>();
  if(invited){authorize(invited);if(invited.auth_user_id&&invited.auth_user_id!==user.id)throw new ApiError(403,'이미 다른 인증 계정에 연결된 이메일입니다.');
   await e.DB.prepare('UPDATE members SET auth_user_id = ? WHERE id = ? AND auth_user_id IS NULL AND enabled = 1 AND demo = 0').bind(user.id,invited.id).run();
  }else if(e.BOOTSTRAP_TEACHER_EMAIL&&normalizeEmail(e.BOOTSTRAP_TEACHER_EMAIL)===email){
   await e.DB.prepare("INSERT OR IGNORE INTO members (id,email,name,role,auth_user_id,enabled,demo,created_at) VALUES (?,?,?,'teacher',?,1,0,?)").bind(crypto.randomUUID(),email,'담당 교수자',user.id,new Date().toISOString()).run();
  }
  member=await e.DB.prepare('SELECT * FROM members WHERE auth_user_id = ?').bind(user.id).first<Member>();
 }
 return authorize(member,teacher);
}
export async function jsonBody(request:Request){
 const text=await request.text();if(text.length>300000)throw new ApiError(413,'요청 데이터가 너무 큽니다.');
 try{return JSON.parse(text);}catch{throw new ApiError(400,'JSON 형식의 요청이 필요합니다.');}
}
export function result(body:unknown,status=200){return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
