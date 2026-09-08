export type Member={id:string;email:string;name:string;role:'student'|'teacher';auth_user_id:string|null;enabled:number;demo:number};
export type Identity={id:string;email?:string;email_confirmed_at?:string|null};
export class ApiError extends Error { status:number; constructor(status:number,message:string){super(message);this.status=status;} }
export const normalizeEmail=(email:string)=>email.trim().toLowerCase();
export function assertIdentity(u:Identity|null):asserts u is Identity & {email:string}{
 if(!u?.id||!u.email||!u.email_confirmed_at)throw new ApiError(401,'확인된 이메일이 있는 계정이 필요합니다. 이메일 로그인 또는 카카오 이메일 동의를 확인하세요.');
}
export function authorize(m:Member|null,teacher=false){
 if(!m||!m.enabled||m.demo)throw new ApiError(403,'등록된 수강생 또는 교수자 계정만 접근할 수 있습니다. 담당 교수자에게 계정 등록을 요청하세요.');
 if(teacher&&m.role!=='teacher')throw new ApiError(403,'교수자 권한이 필요합니다.');
 return m;
}
export function validateState(input:unknown,teacher=false){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new ApiError(400,'잘못된 기록 형식입니다.');
 const value=input as Record<string,unknown>;
 const allowed=teacher?['notes','statuses','checks']:['notes','checks','team'];
 if(Object.keys(value).some(k=>!allowed.includes(k)))throw new ApiError(400,'허용되지 않은 기록 필드입니다.');
 const out:Record<string,unknown>={};
 for(const k of allowed){
  if(k==='team'){if(value[k]!==undefined&&(typeof value[k]!=='string'||value[k].length>200))throw new ApiError(400,'팀 이름을 확인하세요.');out[k]=value[k]||'';continue;}
  const v=value[k]??{};
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length>500)throw new ApiError(400,'기록 항목 수를 확인하세요.');
  for(const [key,item] of Object.entries(v))if(key.length>250||typeof item!==(k==='checks'?'boolean':'string')||(typeof item==='string'&&item.length>50000))throw new ApiError(400,'기록 항목의 형식이나 길이를 확인하세요.');
  out[k]=v;
 }
 if(JSON.stringify(out).length>250000)throw new ApiError(413,'기록은 250KB 이내로 나누어 저장하세요.');
 return out;
}
export function validateRoster(value:unknown){
 if(!Array.isArray(value)||!value.length||value.length>30)throw new ApiError(400,'한 번에 1~30명의 수강생을 등록하세요.');
 const emails=new Set<string>();
 return value.map(v=>{if(!v||typeof v.email!=='string'||typeof v.name!=='string')throw new ApiError(400,'이름과 이메일을 확인하세요.');const email=normalizeEmail(v.email),name=v.name.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith('.invalid')||!name||name.length>80||email.length>254||emails.has(email))throw new ApiError(400,'중복되거나 유효하지 않은 이름·이메일이 있습니다.');emails.add(email);return {name,email};});
}
