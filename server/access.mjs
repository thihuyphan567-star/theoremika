import {scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {readFile,readdir} from 'node:fs/promises';
import {isIP} from 'node:net';
import {assert,token,digest,one,many,transaction,field,validId} from './common.mjs';

import {learningFixtures} from './learning-fixtures.mjs';
import {fixtures} from './fixtures.mjs';
const derive=promisify(scrypt);
const hash=async(p,s)=>derive(p,s,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
export async function credentialFor(password){
 const salt=token();
 return salt+':'+(await hash(password,salt)).toString('hex');
}
async function guardInstallation(tx,demo){
 const row=await one(tx,'SELECT mode FROM installation_mode WHERE singleton FOR UPDATE');
 const expected=demo?'demo':'private';
 if(!row){
  // Detect legacy deployments before any test data is inserted. Reject an
  // unmarked non-empty installation rather than assume it is safe to share.
  const legacy=await one(tx,`SELECT
    EXISTS(SELECT 1 FROM accounts) AS populated,
    EXISTS(SELECT 1 FROM fixture_history) OR
      EXISTS(SELECT 1 FROM accounts WHERE email IN ('teacher@example.test','masha@example.test','lev@example.test')) AS seeded`);
  if(legacy.populated) assert(demo&&legacy.seeded,500,
    'Найдена база другой установки. Для нового режима нужна отдельная пустая база. Данные не изменены.');
  await tx.query('INSERT INTO installation_mode(mode) VALUES($1)',[expected]);
 }else assert(row.mode===expected,500,'Режим базы не совпадает. Запусти прежний режим или подключи отдельную пустую базу.');
}
export async function migrate(db,demo,withGroup=true){
 await transaction(db, async tx=>{
  await tx.query('SELECT pg_advisory_xact_lock(6310814)');
  const directory=new URL('../db/', import.meta.url);
  const patches=(await readdir(directory)).filter(f=>/^[0-9]{3}\.sql$/.test(f)).sort();
  for(const name of patches)await tx.query(await readFile(new URL(name,directory),'utf8'));
  await guardInstallation(tx,demo);
  if(!demo)return;
  for(const [email,name,role,password] of [
   ['teacher@example.test','Стас Лебедев','teacher','Mock-Sigma-41'],
   ['masha@example.test','Маша Соколова','student','Mock-Delta-52'],
   ['lev@example.test','Лев Волков','student','Mock-Pi-63']]){
   if(await one(tx,'SELECT id FROM accounts WHERE email=$1',email))continue;
   const credential=await credentialFor(password);
   await tx.query('INSERT INTO accounts(email,display_name,role,credential) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING',[email,name,role,credential]);
  }
  if(withGroup)await fixtures(tx,credentialFor);
  if(withGroup)await learningFixtures(tx);
  // Only demo learners, not all accounts, are contacts of the demo teacher.
  await tx.query(`UPDATE accounts a SET manager_id=t.id FROM accounts t
    WHERE t.email='teacher@example.test' AND t.role='teacher' AND a.role='student'
      AND a.manager_id IS NULL AND (a.email IN ('masha@example.test','lev@example.test')
        OR EXISTS(SELECT 1 FROM invitations i WHERE i.student=a.id AND i.teacher=t.id AND i.accepted_at IS NOT NULL))`);
 })
}
// Browsers scope cookies by host, not port: a loopback demo and the
// private classroom must not overwrite one another's session.
const sessionName=demo=>demo?'theoremika_demo_v41':'theoremika_private_v41';
export function currentHash(req){
 const prefix=sessionName(req.theoremikaDemo)+'=';
 const value=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(prefix))?.slice(prefix.length);
 return digest(value&&/^[a-zA-Z0-9_-]{43}$/.test(value)?value:'');
}
export async function actor(db,req){
 return one(db,`SELECT a.id,a.email,a.display_name AS name,a.role FROM sessions s JOIN accounts a ON a.id=s.actor
   WHERE token_hash=$1 AND expires_at>clock_timestamp() AND a.enabled AND a.claimed`,currentHash(req));
}
export function cookie(value,secure,demo=false,remember=false){
 const seconds=!value?0:remember&&!demo?2592000:43200;
 return `${sessionName(demo)}=${value}; Max-Age=${seconds}; HttpOnly; SameSite=Lax; Path=/${secure?'; Secure':''}`;
}
const recent=new Map();
// Limit the network and account separately. A successful login must not
// clear somebody else's failures behind the same NAT.
export function throttle(key,limit,windowMs=60000) {
 const now=Date.now();
 for(const [k,it] of recent)if(it.until<=now)recent.delete(k);
 const rate=recent.get(key)||{n:0,until:now+windowMs};
 assert(++rate.n<=limit,429,'Слишком много попыток. Подожди и повтори позже.');
 recent.set(key,rate);
}
const normal=ip=>ip?.replace(/^::ffff:(?=\d+\.)/i,'');
export function clientAddress(req,config={}){
 const peer=normal(req.socket.remoteAddress||'');
 const trusted=String(config.TRUSTED_PROXY_IPS||'').split(',').map(p=>normal(p.trim())).filter(p=>isIP(p));
 // Exact immediate peers only, never trust X-Forwarded-For from the client.
 // The proxy must append or replace the header, never forward it unchanged.
 if(!trusted.includes(peer))return peer;
 const hops=String(req.headers['x-forwarded-for']||'').split(',').map(p=>normal(p.trim()));
 if(hops.length>16||!hops.every(ip=>isIP(ip)))return peer;
 return hops.reverse().find(ip=>!trusted.includes(ip))||peer;
}
export async function credentialMatches(password,credential){
 const [salt,expected]=(credential||token()+':'+'0'.repeat(128)).split(':');
 const derived=await hash(password,salt);
 return !!expected && /^[0-9a-f]{128}$/.test(expected) && timingSafeEqual(derived,Buffer.from(expected,'hex'));
}
export async function login(db,req,body,config={}){
 const netKey='network:'+clientAddress(req,config);
 throttle(netKey,150);
 // The public JS bundle must not contain even the local test passwords.
 // Only demo HTTP handlers may resolve an explicit quick-selection code.
 const quick=req.theoremikaDemo&&['teacher','sasha'].includes(body.demo)?body.demo:null;
 const email=quick?quick+'@example.test':field(body.email,254).toLowerCase();
 const key='login:'+digest(email);
 throttle(key,30);
 const pwd=quick?(quick==='teacher'?'Mock-Sigma-41':'Mock-Group-52'):field(body.password,200);
 assert(quick||pwd===body.password&&pwd.isWellFormed(),401,'Проверь адрес и пароль.');
 const user=await one(db,'SELECT * FROM accounts WHERE email=$1 AND enabled AND claimed',email);
 assert(await credentialMatches(pwd,user?.credential) && user,401,'Проверь адрес и пароль.');
 recent.delete(key);
 req.theoremikaRemember=body.remember===true&&body.shared!==true&&!req.theoremikaDemo;
 const value=token();
 await transaction(db,async tx=>{
   assert(await one(tx,'SELECT id FROM accounts WHERE id=$1 AND credential=$2 AND enabled AND claimed FOR SHARE',user.id,user.credential),
    401,'Учётная запись изменилась. Войди снова.');
   await tx.query('DELETE FROM sessions WHERE token_hash=$1 OR expires_at<=clock_timestamp()',[currentHash(req)]);
   await tx.query("INSERT INTO sessions(token_hash,actor,expires_at) VALUES($1,$2,clock_timestamp()+$3*interval '1 hour')",[digest(value),user.id,req.theoremikaRemember?720:12]);
 });
 return value;
}
export function requireRole(actor,role){assert(actor.role===role,403,'Это действие недоступно для вашей роли.')}
export async function roster(db,teacher){
 return many(db,`SELECT a.id,a.email,a.display_name AS name,a.claimed,a.enabled,i.id AS invite,i.expires_at,
  CASE WHEN i.accepted_at IS NOT NULL THEN 'connected'
    WHEN i.id IS NULL THEN 'new' WHEN i.expires_at<=clock_timestamp() THEN 'expired' ELSE 'waiting' END AS state
  FROM accounts a LEFT JOIN invitations i ON i.student=a.id AND i.teacher=$1 AND i.revoked_at IS NULL
  WHERE a.role='student' AND (a.manager_id=$1 OR i.accepted_at IS NOT NULL) ORDER BY a.email DESC`,teacher);
}
export async function invite(db,user,body){
 requireRole(user,'teacher');
 const student=validId(body.student), minutes=body.minutes;
 assert([15,60,1440].includes(minutes),400,'Выбери срок приглашения.');
 return transaction(db,async tx=>{
  assert(await one(tx,`SELECT id FROM accounts WHERE id=$1 AND manager_id=$2 AND role='student' AND enabled FOR UPDATE`,student,user.id),
    404,'Ученик не найден.');
  const old=await one(tx,'SELECT * FROM invitations WHERE student=$1 AND teacher=$2 AND revoked_at IS NULL FOR UPDATE',student,user.id);
  assert(!old?.accepted_at,409,'Этот ученик уже присоединился.');
  if(old)await tx.query('UPDATE invitations SET revoked_at=clock_timestamp() WHERE id=$1',[old.id]);
  const raw=token();
  const i=await one(tx,`INSERT INTO invitations(student,teacher,token_hash,expires_at)
     VALUES($1,$2,$3,clock_timestamp()+$4*interval '1 minute') RETURNING id,expires_at`,student,user.id,digest(raw),minutes);
  return {...i,token:raw};
 });
}
export async function revoke(db,user,id){
 requireRole(user,'teacher');
 assert(await one(db,'UPDATE invitations SET revoked_at=clock_timestamp() WHERE id=$1 AND teacher=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id',validId(id),user.id),409,'Приглашение уже не активно.');
 return {ok:true};
}
export async function accept(db,user,body){
 requireRole(user,'student');
 const proof=digest(field(body.token,128));
 return transaction(db,async tx=>{
  const i=await one(tx,`SELECT *, expires_at<=clock_timestamp() AS expired FROM invitations WHERE token_hash=$1 AND student=$2 FOR UPDATE`,proof,user.id);
  assert(i,403,'Ссылка не подходит этому аккаунту. Проверь адрес входа.');
  assert(!i.revoked_at,410,'Ссылка отозвана. Попроси новое приглашение.');
  if(i.accepted_at)return {already:true};
  assert(!i.expired,410,'Срок приглашения истёк. Попроси новую ссылку.');
  assert(await one(tx,'UPDATE invitations SET accepted_at=clock_timestamp() WHERE id=$1 AND expires_at>clock_timestamp() RETURNING id',i.id),410,'Срок приглашения истёк.');
  return {already:false};
 });
}
