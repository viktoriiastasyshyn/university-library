import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive=promisify(scrypt);
const parameters={N:32768,r:8,p:1,maxmem:64*1024*1024};
const cookieName='library_session';
const eightHours=8*60*60*1000;
export class HttpError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export async function hashPassword(password){
  const salt=randomBytes(16).toString('hex');
  const result=await derive(password,salt,64,parameters);
  return 'scrypt:'+salt+':'+result.toString('hex');
}
export async function verifyPassword(password,encoded){
  const [type,salt,key]=String(encoded).split(':');
  if(type!=='scrypt'||!(/^[a-f0-9]{32}$/).test(salt??'')||!(/^[a-f0-9]{128}$/).test(key??''))return false;
  const expected=Buffer.from(key,'hex');
  const result=await derive(password,salt,64,parameters);
  return timingSafeEqual(expected,result);
}
export function validateAcademicProfile(value){
  if(value==null)value={};
  if(typeof value!=='object'||Array.isArray(value))throw new HttpError(400,'Некоректні навчальні дані.');
  const kind=value.kind??'';
  if(!['','student','teacher','staff'].includes(kind))throw new HttpError(400,'Некоректний тип читача.');
  function field(key,max){
    const val=value[key]??'';
    if(typeof val!=='string'||val.trim().length>max)throw new HttpError(400,'Перевірте навчальні дані.');
    return val.trim();
  }
  let course=null;
  if(kind==='student'&&value.course!=null&&value.course!==''){
    course=value.course;
    if(!Number.isInteger(course)||course<1||course>6)throw new HttpError(400,'Оберіть курс від 1 до 6.');
  }
  return {kind,faculty:field('faculty',120),specialty:field('specialty',150),course,group:kind==='student'?field('group',30):''};
}
export function publicUser(user){
  return {id:user.id,fullName:user.fullName,email:user.email,role:user.role,createdAt:user.createdAt,academicProfile:validateAcademicProfile(user.academicProfile),demo:user.demo===true};
}
export function validateCredentials(body,registration=false){
  if(!body||typeof body!=='object'||Array.isArray(body))throw new HttpError(400,'Некоректні дані форми.');
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  const password=typeof body.password==='string'?body.password:'';
  const fullName=typeof body.fullName==='string'?body.fullName.trim().replace(/\s+/g,' '):'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw new HttpError(400,'Введіть коректну електронну пошту.');
  if(password.length<1||password.length>128)throw new HttpError(400,'Введіть пароль довжиною до 128 символів.');
  if(registration){
    if(fullName.length<3||fullName.length>100)throw new HttpError(400,'Введіть ім’я та прізвище (від 3 до 100 символів).');
    if(password.length<8)throw new HttpError(400,'Пароль має містити щонайменше 8 символів.');
  }
  return {email,password,fullName};
}
function tokenFrom(req){
  const entry=String(req.headers.cookie??'').split(';').map(value=>value.trim()).find(value=>value.startsWith(cookieName+'='));
  const token=entry?.slice(cookieName.length+1);
  return /^[a-f0-9]{64}$/.test(token??'')?token:null;
}
export function createAuth(store){
  const sessions=new Map();
  const attempts=new Map();
  const cookieOptions={httpOnly:true,sameSite:'strict',path:'/',secure:process.env.COOKIE_SECURE==='true'};
  function limit(req){
    const now=Date.now();
    for(const [key,item] of attempts)if(item.until<now)attempts.delete(key);
    const key=req.ip;
    const item=attempts.get(key)??{count:0,until:now+10*60*1000};
    if(item.count>=20)throw new HttpError(429,'Забагато спроб. Спробуйте повторити через кілька хвилин.');
    item.count+=1;attempts.set(key,item);
  }
  function end(req,res){
    const token=tokenFrom(req);
    if(token)sessions.delete(token);
    res.clearCookie(cookieName,cookieOptions);
  }
  function start(req,res,user){
    const now=Date.now();
    for(const [token,session] of sessions)if(session.expiresAt<=now)sessions.delete(token);
    const old=tokenFrom(req);
    if(old)sessions.delete(old);
    const token=randomBytes(32).toString('hex');
    sessions.set(token,{userId:user.id,expiresAt:now+eightHours});
    res.cookie(cookieName,token,{...cookieOptions,maxAge:eightHours});
  }
  async function current(req){
    const token=tokenFrom(req);
    const session=sessions.get(token);
    if(!session)return null;
    if(session.expiresAt<=Date.now()){
      sessions.delete(token);return null;
    }
    return (await store.read()).users.find(user=>user.id===session.userId)??null;
  }
  async function requireRole(req,role){
    const user=await current(req);
    if(!user)throw new HttpError(401,'Увійдіть до свого облікового запису.');
    if(role&&user.role!==role)throw new HttpError(403,'Недостатньо прав доступу.');
    return user;
  }
  return {limit,start,end,current,requireRole};
}
