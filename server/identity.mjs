// Private installations: one locally provisioned teacher, individually invited
// learners. The server never sends e-mail or returns a generated password.
import {assert,one,transaction,field,validId,token,digest,json,Problem} from './common.mjs';
import {actor,credentialFor,requireRole,currentHash,throttle,credentialMatches} from './access.mjs';

const badLink='Ссылка недействительна или уже использована. Запроси новую ссылку.';
function formField(value,len){
 const clean=field(value,len);
 assert(clean.isWellFormed()&&!/[\u0000-\u001f\u007f]/u.test(clean),422,'Используй одну строку без управляющих символов.');
 return clean;
}
const emailOf=v=>{
 const email=formField(v,254).toLowerCase();
 assert(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u.test(email),422,'Укажи полный адрес электронной почты.');
 return email;
};
const nameOf=v=>formField(v,80);
async function privateDB(tx){
 const state=await one(tx,'SELECT mode FROM installation_mode WHERE singleton');
 assert(state?.mode==='private',403,'Эта операция доступна только в отдельной частной установке.');
}

// No HTTP route calls issueAccountKey. Trust comes from running the CLI on the
// host. A new request expires its predecessor without changing any password.
export async function issueAccountKey(db,purpose,email=''){
 assert(['owner','reset'].includes(purpose),400,'Укажи owner или reset.');
 return transaction(db,async tx=>{
  await privateDB(tx);
  await tx.query('SELECT pg_advisory_xact_lock(6310815)');
  let target=null;
  if(purpose==='owner'){
   if(await one(tx,"SELECT id FROM accounts WHERE role='teacher'"))return null;
  }else{
   const a=await one(tx,'SELECT id FROM accounts WHERE email=$1 AND claimed AND enabled',emailOf(email));
   assert(a,404,'Не найден активированный аккаунт с таким адресом.');
   target=a.id;
  }
  await tx.query(`UPDATE account_keys SET consumed_at=clock_timestamp()
       WHERE purpose=$1 AND target IS NOT DISTINCT FROM $2 AND consumed_at IS NULL`,[purpose,target]);
  const raw=token();
  await tx.query(`INSERT INTO account_keys(purpose,target,token_hash,expires_at)
       VALUES($1,$2,$3,clock_timestamp()+interval '15 minutes')`,[purpose,target,digest(raw)]);
  return raw;
 });
}

async function setupAccount(db,purpose,b,config){
 const policy=purpose==='reset'?null:registrationPolicy(config);
 assert(!policy||b.consentVersion===policy.version,422,'Открой действующую политику и подтверди согласие. Обнови страницу, если версия изменилась.');
 const consent=async(tx,id)=>{
  if(policy)await tx.query('INSERT INTO ops_consent(actor,version,policy_url,consent_text) VALUES($1,$2,$3,$4)',[id,policy.version,policy.url,policy.text]);
 };
 const raw=field(b.token,128);
 assert(/^[A-Za-z0-9_-]{43}$/.test(raw),410,badLink);
 const email=emailOf(b.email),password=formField(b.password,200),proof=digest(raw);
 assert(password.length>=12&&password===b.password,422,'Пароль: от 12 до 200 символов, без пробелов по краям.');
 assert(password.toLowerCase()!==email,422,'Пароль не должен совпадать с адресом.');
 return transaction(db,async tx=>{
  await privateDB(tx);
  if(purpose==='activate'){
   // Lock the account before the invitation, matching the reissue order.
   const account=await one(tx,`SELECT id,manager_id FROM accounts
    WHERE email=$1 AND role='student' AND NOT claimed AND enabled FOR UPDATE`,email);
   assert(account,410,badLink);
   const i=await one(tx,`SELECT id FROM invitations WHERE student=$1 AND teacher=$2 AND token_hash=$3
     AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE`,account.id,account.manager_id,proof);
   assert(i,410,badLink);
   const value=await credentialFor(password);
   assert(await one(tx,'UPDATE invitations SET accepted_at=clock_timestamp() WHERE id=$1 AND expires_at>clock_timestamp() RETURNING id',i.id),410,badLink);
   await tx.query('UPDATE accounts SET claimed=true,credential=$1 WHERE id=$2',[value,account.id]);
   await consent(tx,account.id);
   await tx.query(`INSERT INTO memberships(group_id,student)
    SELECT og.group_id,og.student FROM ops_invite_groups og JOIN teaching_groups g ON g.id=og.group_id AND g.teacher=og.teacher
    WHERE og.student=$1 AND og.teacher=$2 ON CONFLICT DO NOTHING`,[account.id,account.manager_id]);
   await tx.query('DELETE FROM ops_invite_groups WHERE student=$1',[account.id]);
  }else{
   await tx.query('SELECT pg_advisory_xact_lock(6310815)');
   const key=await one(tx,`SELECT target FROM account_keys WHERE token_hash=$1 AND purpose=$2
     AND consumed_at IS NULL AND expires_at>clock_timestamp() FOR UPDATE`,proof,purpose);
   assert(key,410,badLink);
   if(purpose==='owner'){
    const name=nameOf(b.name);
    assert(!await one(tx,"SELECT id FROM accounts WHERE role='teacher'"),410,badLink);
    const owner=await one(tx,`INSERT INTO accounts(email,display_name,role,credential)
      VALUES($1,$2,'teacher',$3) RETURNING id`,email,name,await credentialFor(password));
    await consent(tx,owner.id);
   }else{
    const a=await one(tx,'SELECT id FROM accounts WHERE id=$1 AND email=$2 AND claimed AND enabled FOR UPDATE',key.target,email);
    assert(a,410,badLink);
    await tx.query('UPDATE accounts SET credential=$1 WHERE id=$2',[await credentialFor(password),a.id]);
    await tx.query('DELETE FROM sessions WHERE actor=$1',[a.id]);
   }
   assert(await one(tx,'UPDATE account_keys SET consumed_at=clock_timestamp() WHERE token_hash=$1 AND expires_at>clock_timestamp() RETURNING purpose',proof),410,badLink);
  }
  return {ok:true};
 });
}

async function newStudent(db,user,b){
 requireRole(user,'teacher');
 const email=emailOf(b.email),name=nameOf(b.name),minutes=b.minutes??1440;
 assert([15,60,1440].includes(minutes),422,'Выбери срок действия ссылки.');
 return transaction(db,async tx=>{
  await privateDB(tx);
  // A placeholder is not a login. It can only be claimed with the single
  // invitation paired to its exact address. The teacher never sets a password.
  const a=await one(tx,`INSERT INTO accounts(email,display_name,role,credential,manager_id,claimed)
     VALUES($1,$2,'student','unclaimed',$3,false) ON CONFLICT(email) DO NOTHING RETURNING id`,email,name,user.id);
  assert(a,409,'Не удалось добавить адрес. Проверь список учеников и при необходимости создай ссылку заново.');
  const raw=token();
  const i=await one(tx,`INSERT INTO invitations(student,teacher,token_hash,expires_at)
     VALUES($1,$2,$3,clock_timestamp()+$4*interval '1 minute') RETURNING id,expires_at`,
    a.id,user.id,digest(raw),minutes);
  return {...i,student:a.id,token:raw};
 });
}
async function setEnabled(db,user,b){
 requireRole(user,'teacher');
 const id=validId(b.student);
 assert(typeof b.enabled==='boolean',422,'Выбери состояние доступа.');
 return transaction(db,async tx=>{
  await privateDB(tx);
  await tx.query('SELECT pg_advisory_xact_lock(6310815)');
  const a=await one(tx,`UPDATE accounts SET enabled=$1 WHERE id=$2 AND manager_id=$3
    AND role='student' AND claimed RETURNING id`,b.enabled,id,user.id);
  assert(a,404,'Активированный ученик не найден.');
  if(!b.enabled){
   await tx.query('DELETE FROM sessions WHERE actor=$1',[id]);
   await tx.query("UPDATE account_keys SET consumed_at=clock_timestamp() WHERE target=$1 AND consumed_at IS NULL",[id]);
  }
  return {ok:true,enabled:b.enabled};
 });
}

// Public metadata is controlled by the institution, not request parameters.
// A partially configured policy must not silently disable the opt-in.
export function registrationPolicy(c){
 const required=[c.PRIVACY_POLICY_URL,c.PRIVACY_POLICY_VERSION,c.PRIVACY_CONSENT_TEXT];
 if(!required.some(Boolean))return null;
 const [raw,version,text]=required;
 let parsed;
 try{parsed=new URL(raw)}catch{}
 assert(parsed?.protocol==='https:'&&!parsed.username&&!parsed.password&&
  typeof version==='string'&&/^[\p{L}\d._-]{1,60}$/u.test(version)&&
  typeof text==='string'&&text.trim().length>=10&&text.length<=1500,503,
  'Для регистрации владелец должен проверить параметры политики обработки данных.');
 return {url:parsed.href,version,text:text.trim()};
}

export function inviteCSV(value){
 assert(typeof value==='string'&&value.length<=128*1024&&value.isWellFormed(),422,'Ожидается CSV до 128 КБ в кодировке UTF-8.');
 const src=value.replace(/^\uFEFF/,'').trimEnd().split(/\r\n?|\n/);
 const delimiter=src[0].includes(';')?';':src[0].includes('\t')?'\t':',';
 const rows=[];
 for(const [index,line] of src.entries()){
  if(!line.trim())continue;
  const cells=[];
  let cell='',quoted=false,done=false;
  for(let i=0;i<line.length;i++){
   const char=line[i];
   if(quoted){
    if(char==='"'&&line[i+1]==='"'){cell+='"';i++}
    else if(char==='"'){quoted=false;done=true}
    else cell+=char;
   }else if(char===delimiter){cells.push(cell.trim());cell='';done=false}
   else if(char==='"'&&!cell.trim()&&!done){cell='';quoted=true}
   else{
    assert(char!=='"'&&(!done||/\s/.test(char)),422,`Строка ${index+1}: проверь кавычки.`);
    cell+=char;
   }
  }
  cells.push(cell.trim());
  assert(!quoted&&cells.length===3,422,`Строка ${index+1}: нужны три поля без переносов строк.`);
  rows.push(cells);
 }
 const header=rows.shift()?.map(e=>e.toLowerCase());
 assert(header&&['имя','name'].includes(header[0])&&header[1]==='email'&&['класс','группа','class','group'].includes(header[2]),422,
  'Первая строка: имя;email;класс. Класс можно оставлять пустым.');
 assert(rows.length>0&&rows.length<=100,422,'Загрузи от 1 до 100 учеников за раз.');
 const seen=new Set();
 return rows.map(([n,e,g],i)=>{
  let email,name,group;
  try{email=emailOf(e);name=nameOf(n);group=g?nameOf(g):'';}
  catch{throw new Problem(422,`Запись ${i+1}: проверь имя, адрес и класс.`)}
  assert(!seen.has(email),422,`Запись ${i+1}: адрес повторяется.`);
  seen.add(email);return {name,email,group};
 });
}

async function batchStudents(db,user,b){
 requireRole(user,'teacher');
 const rows=inviteCSV(b.csv),minutes=b.minutes??1440;
 assert([15,60,1440].includes(minutes),422,'Выбери срок действия ссылки.');
 const proof=digest(JSON.stringify([user.id,minutes,rows]));
 return transaction(db,async tx=>{
  await privateDB(tx);
  const duplicate=await one(tx,'SELECT 1 FROM accounts WHERE email=ANY($1::text[]) LIMIT 1',rows.map(r=>r.email));
  assert(!duplicate,409,'Не все адреса доступны. Проверь существующих учеников. Новые записи не добавлены.');
  if(b.confirm!==true)return {proof,preview:rows};
  assert(b.proof===proof,409,'Состав изменился. Открой предварительный просмотр ещё раз.');
  const groups=new Map();
  for(const name of [...new Set(rows.map(r=>r.group).filter(Boolean))].sort()){
   await tx.query('INSERT INTO teaching_groups(teacher,name) VALUES($1,$2) ON CONFLICT(teacher,name) DO NOTHING',[user.id,name]);
   groups.set(name,(await one(tx,'SELECT id FROM teaching_groups WHERE teacher=$1 AND name=$2 FOR SHARE',user.id,name)).id);
  }
  const created=[];
  for(const row of rows){
   const {email,name,group}=row;
   const a=await one(tx,`INSERT INTO accounts(email,display_name,role,credential,manager_id,claimed)
    VALUES($1,$2,'student','unclaimed',$3,false) ON CONFLICT(email) DO NOTHING RETURNING id`,email,name,user.id);
   assert(a,409,'Проверь существующих учеников. Новые записи не добавлены.');
   const raw=token();
   const invitation=await one(tx,`INSERT INTO invitations(student,teacher,token_hash,expires_at)
     VALUES($1,$2,$3,clock_timestamp()+$4*interval '1 minute') RETURNING expires_at`,a.id,user.id,digest(raw),minutes);
   if(group)await tx.query('INSERT INTO ops_invite_groups(student,teacher,group_id) VALUES($1,$2,$3)',[a.id,user.id,groups.get(group)]);
   created.push({...row,...invitation,token:raw});
  }
  return {created};
 });
}

async function passwordUpdate(db,user,b,req,resetStudent=false){
 throttle('credential:'+user.id,8,60000);
 if(resetStudent)requireRole(user,'teacher');
 const current=formField(b.current,200);
 if(!resetStudent)assert(typeof b.password==='string'&&formField(b.password,200)===b.password&&
   b.password.length>=12&&b.password.toLowerCase()!==user.email&&b.password!==current,422,
   'Придумай новый пароль от 12 до 200 символов. Без пробелов по краям, не адрес и не старый пароль.');
 const account=await one(db,'SELECT credential FROM accounts WHERE id=$1 AND enabled AND claimed',user.id);
 assert(current===b.current&&account&&await credentialMatches(current,account.credential),403,'Проверь текущий пароль.');
 return transaction(db,async tx=>{
  await privateDB(tx);
  await tx.query('SELECT pg_advisory_xact_lock(6310815)');
  assert(await one(tx,`SELECT a.id FROM accounts a JOIN sessions s ON s.actor=a.id
   WHERE a.id=$1 AND a.credential=$2 AND a.enabled AND a.claimed AND s.token_hash=$3
   AND s.expires_at>clock_timestamp() FOR UPDATE OF a`,user.id,account.credential,currentHash(req)),401,'Войди снова.');
  if(resetStudent){
   const id=validId(b.student);
   const person=await one(tx,`SELECT a.id FROM accounts a JOIN invitations i ON i.student=a.id AND i.teacher=a.manager_id
    WHERE a.id=$1 AND a.manager_id=$2 AND a.enabled AND a.claimed AND a.role='student'
    AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL FOR UPDATE OF a`,id,user.id);
   assert(person,404,'Не найден активированный ученик с доступом.');
   await tx.query('UPDATE account_keys SET consumed_at=clock_timestamp() WHERE target=$1 AND consumed_at IS NULL',[id]);
   const raw=token();
   const key=await one(tx,`INSERT INTO account_keys(purpose,target,token_hash,expires_at) VALUES('reset',$1,$2,clock_timestamp()+interval '15 minutes') RETURNING expires_at`,id,digest(raw));
   return {...key,token:raw};
  }
  await tx.query('UPDATE accounts SET credential=$1 WHERE id=$2',[await credentialFor(b.password),user.id]);
  await tx.query('UPDATE account_keys SET consumed_at=clock_timestamp() WHERE target=$1 AND consumed_at IS NULL',[user.id]);
  await tx.query('DELETE FROM sessions WHERE actor=$1',[user.id]);
  return {ok:true};
 });
}


export async function identityRoute(db,req,method,path,config){
 if(method==='GET'&&path==='/api/identity/policy')return {policy:config.TEST_ACCOUNTS==='1'?null:registrationPolicy(config)};
 assert(method==='POST'&&config.TEST_ACCOUNTS!=='1',404,'Страница недоступна.');
 const action=path.slice('/api/identity/'.length);
 const user=await actor(db,req);
 if(['batch','reset-student','password'].includes(action)){
  assert(user,401,'Войди в кабинет.');
  const body=await json(req);
  return action==='batch'?batchStudents(db,user,body):passwordUpdate(db,user,body,req,action==='reset-student');
 }
 if(action==='students'||action==='access'){
  assert(user,401,'Войди в кабинет преподавателя.');
  requireRole(user,'teacher');
  return (action==='students'?newStudent:setEnabled)(db,user,await json(req));
 }
 if(['owner','activate','reset'].includes(action)){
  assert(!user,409,'Сначала выйди из текущего аккаунта.');
  return setupAccount(db,action,await json(req),config);
 }
 throw new Problem(404,'Страница недоступна.');
}
