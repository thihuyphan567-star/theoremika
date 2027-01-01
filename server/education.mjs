import {randomUUID} from 'node:crypto';
import {open,readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {assert,Problem,field,validId,digest,one,many,transaction,readBody} from './common.mjs';
import {requireRole,roster} from './access.mjs';

import {learningFor} from './learning.mjs';
import {classroom} from './groups.mjs';
import {bank,autoCheck} from './studio.mjs';
import {courseDesk} from './course-desk.mjs';

const visible=`(w.teacher=$1 OR (w.student=$1 AND EXISTS(
 SELECT 1 FROM invitations i WHERE i.student=w.student AND i.teacher=w.teacher AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL
)))`;
const summary=`SELECT w.*,a.display_name AS learner,b.display_name AS tutor,
 s.set_id,s.set_title,s.group_id,s.slot,s.active_due AS due_at,COALESCE(s.late,false) AS late,
 COALESCE(m.item->>'type','written') AS type,m.item->'options' AS options,m.item->>'skill' AS skill,
 COALESCE((m.item->>'minutes')::int,8) AS minutes,m.ordinal AS bank_ordinal,
 m.skill_id,COALESCE(m.family_id,'') AS "familyId",COALESCE(m.origin<>'homework',false) AS practice,
 COALESCE(m.origin='challenge',false) AS challenge,COALESCE(m.item->>'hint','')<>'' AS has_hint,
 (h.opened_at IS NOT NULL) AS hint_used,COALESCE(c.voided,false) AS voided,
 COALESCE(r.automatic,false) AS automatic,COALESCE(r.revision,0) AS revision
 FROM work_status w JOIN accounts a ON a.id=w.student JOIN accounts b ON b.id=w.teacher
 LEFT JOIN work_material m ON m.work_id=w.id LEFT JOIN opened_hints h ON h.work_id=w.id LEFT JOIN current_credit c ON c.work_id=w.id
 LEFT JOIN slot_summary s ON s.work_id=w.id LEFT JOIN latest_reviews r ON r.attempt_id=w.latest`;
export async function today(db,user,courses){
 return transaction(db,async tx=>{
  await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const works=await many(tx,summary+` WHERE ${visible} ORDER BY w.issued_at DESC,w.id`,user.id);
  const links=await classroom(tx,user);
  if(user.role==='teacher')links.bank=await bank(tx,user.id);
  return {user,works,courseDesk:await courseDesk(tx,user,courses),students:user.role==='teacher'?await roster(tx,user.id):[],...links,...await learningFor(tx,user)};
 });
}
export async function issue(db,user,body){
 requireRole(user,'teacher');
 const student=validId(body.student);
 const title=field(body.title,120),prompt=field(body.prompt,5000);
 return transaction(db,async tx=>{
  const ok=await one(tx,`SELECT id FROM invitations WHERE student=$1 AND teacher=$2 AND revoked_at IS NULL
   AND (accepted_at IS NOT NULL OR expires_at>clock_timestamp()) FOR SHARE`,student,user.id);
  assert(ok,409,'Сначала создай действующее приглашение для этого ученика.');
  return one(tx,`INSERT INTO works(teacher,student,title,prompt,requires_photo)
    VALUES($1,$2,$3,$4,$5) RETURNING id,version`,user.id,student,title,prompt,body.requires_photo===true);
 });
}
async function canRead(db,user,id){
 const work=await one(db,summary+` WHERE ${visible} AND w.id=$2`,user.id,validId(id));
 assert(work,404,'Работа не найдена или нет доступа.');
 return work;
}
const history=`SELECT a.id,a.work_id,a.version,a.ordinal,a.previous,a.answer,a.receipt,a.photo_id,a.received_at,r.question,r.reviewed_at,r.decision,r.automatic,r.revision
 FROM attempts a LEFT JOIN latest_reviews r ON r.attempt_id=a.id`;
export async function detail(db,user,id){
 return transaction(db,async tx=>{
  await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const work=await canRead(tx,user,id);
  const attempts=await many(tx,history+' WHERE a.work_id=$1 ORDER BY a.ordinal',work.id);
  const log=await many(tx,`SELECT r.attempt_id,r.decision,r.question,r.reviewed_at,r.revision,r.reason,r.automatic, 
   CASE WHEN r.automatic THEN 'Автопроверка' ELSE t.display_name END AS author
   FROM review_log r JOIN attempts a ON a.id=r.attempt_id JOIN accounts t ON t.id=r.teacher WHERE a.work_id=$1 ORDER BY a.ordinal,r.revision`,work.id);
  for(const a of attempts)a.history=log.filter(r=>r.attempt_id===a.id);
  work.credit_history=await many(tx,'SELECT voided,reason,recorded_at FROM credit_changes WHERE work_id=$1 ORDER BY seq',work.id);
  if(user.role==='teacher'&&(work.set_id||work.practice)){
   const key=await one(tx,`SELECT v.item FROM work_material m JOIN bank_versions v ON m.bank_version=v.version WHERE m.work_id=$1 AND v.teacher=$2`,work.id,user.id);
   work.criterion=key?.item.criterion;work.key=key?.item.answer;
  }
  return {...work,attempts};
 });
}
export async function attachment(db,user,id,dir){
 const owned=await one(db,`SELECT a.photo_id FROM attempts a JOIN works w ON w.id=a.work_id
   WHERE ${visible} AND a.photo_id=$2`,user.id,validId(id));
 assert(owned,404,'Фото недоступно.');
 try{return await readFile(join(dir,owned.photo_id+'.jpg'))}
 catch{throw new Problem(503,'Снимок временно недоступен. Попробуй позже.')}
}
async function persistPhoto(dir,id,buf){
 await mkdir(dir,{recursive:true,mode:0o700});
 const file=await open(join(dir,id+'.jpg'),'wx',0o600);
 try{await file.writeFile(buf); await file.sync()}finally{await file.close()}
 if(process.platform!=='win32'){
  const folder=await open(dir,'r');
  try{await folder.sync()}finally{await folder.close()}
 }
}
const maxPhoto=10*1024*1024;
async function bodyOf(req){
 const type=req.headers['content-type']||'';
 assert(type.startsWith('multipart/form-data;'),415,'Нужна форма с ответом.');
 const raw=await readBody(req,maxPhoto+100000);
 let data;
 try{data=await new Response(raw,{headers:{'Content-Type':type}}).formData()}
 catch{throw new Problem(400,'Не удалось получить вложение целиком. Повтори отправку.')}
 const previous=data.get('previous'),answer=field(data.get('answer')??'',12000,true);
 const version=validId(data.get('version')),file=data.get('photo');
 assert(data.getAll('photo').length<=1,400,'Прикрепи один снимок.');
 assert(!file || (typeof file!=='string' && file.size>0 && file.size<=maxPhoto),413,'Нужен снимок размером до 10 МБ.');
 const photo=file?Buffer.from(await file.arrayBuffer()):null;
 assert(answer||photo,400,'Добавь текст или снимок.');
 return {previous:previous?validId(previous):null,version,answer,photo};
}
export async function normalise(photo){
 if(!photo)return null;
 try{
  const image=sharp(photo,{limitInputPixels:50000000,failOn:'error'});
  const info=await image.metadata();
  if(!['png','jpeg','webp'].includes(info.format)||info.pages>1)throw Error();
  return await image.rotate().resize({width:2600,height:2600,fit:'inside',withoutEnlargement:true})
    .flatten({background:'white'}).jpeg({quality:90,mozjpeg:true}).toBuffer();
 }catch{throw new Problem(422,'Снимок не распознан. Выбери другой JPEG, PNG или WebP.')}
}
const receiptQuery='SELECT id,work_id,version,receipt,ordinal,received_at,photo_id FROM attempts WHERE id=$1';
export async function submit(db,user,id,attempt,req,dir){
 requireRole(user,'student'); validId(attempt);
 const original=await canRead(db,user,id);
 const {previous,version,answer,photo}=await bodyOf(req);
 assert(version===original.version,409,'Версия задания не совпадает. Открой задание заново.');
 assert(!original.requires_photo || photo,422,'Для этой работы нужен снимок решения.');
 const fingerprint=digest(JSON.stringify([id,version,previous,answer,photo?digest(photo):null]));
 const ready=await normalise(photo);
 return transaction(db,async tx=>{
  await tx.query('SELECT id FROM works WHERE id=$1 FOR UPDATE',[id]);
  const w=await canRead(tx,user,id);
  const saved=await one(tx,'SELECT digest FROM attempts WHERE id=$1 AND work_id=$2 AND student=$3',attempt,id,user.id);
  if(saved){
   assert(saved.digest===fingerprint,409,'Эта квитанция относится к другому содержимому. Сверь историю перед повтором.');
   return one(tx,receiptQuery,attempt);
  }
  assert(['issued','clarify'].includes(w.status)&&w.latest===previous,409,'В другой вкладке уже есть новая сдача. Сверь историю: черновик не перезаписан.');
  let check=null,hint='';
  if(w.type!=='written'){
   assert(!photo,422,'В этом номере выбери или запиши краткий ответ без фото.');
   const v=await one(tx,'SELECT item FROM work_material WHERE work_id=$1',id);
   check=autoCheck(v.item,answer);hint=v.item.hint;
  }
  const photoId=ready?randomUUID():null;
  if(ready)await persistPhoto(dir,photoId,ready);
  await tx.query(`INSERT INTO attempts(id,work_id,version,student,ordinal,previous,answer,photo_id,photo_size,digest)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[attempt,id,w.version,user.id,(w.ordinal||0)+1,previous,answer,photoId,ready?.length||null,fingerprint]);
  if(check!==null){
   await tx.query('INSERT INTO reviews(attempt_id,teacher,decision,question) VALUES($1,$2,$3,$4)',
    [attempt,w.teacher,check?'accepted':'clarify',check?'':hint||'Ответ пока не совпал. Проверь вычисления и попробуй ещё раз.']);
   await tx.query('INSERT INTO automated(attempt_id) VALUES($1)',[attempt]);
  }
  // The pending queue is a SQL view over this very row. No second write can be lost.
  return one(tx,receiptQuery,attempt);
 });
}
export async function review(db,user,id,attempt,body){
 requireRole(user,'teacher'); validId(attempt); validId(id);
 assert(['accepted','clarify'].includes(body.decision),400,'Выбери действие.');
 const question=field(body.question??'',3000,true);
 assert(body.decision==='accepted'||question.length>=3,422,'Добавь конкретный вопрос для ученика.');
 return transaction(db,async tx=>{
  assert(await one(tx,'SELECT id FROM works WHERE id=$1 AND teacher=$2 FOR UPDATE',id,user.id),404,'Работа недоступна.');
  const w=await canRead(tx,user,id);
  const saved=await one(tx,'SELECT * FROM reviews WHERE attempt_id=$1 AND teacher=$2',attempt,user.id);
  if(saved && !w.automatic && !w.revision && w.latest===attempt && saved.decision===body.decision && saved.question===question)return saved;
  assert(w.status==='pending' && w.latest===attempt,409,'Эта попытка уже проверена или не относится к работе. Обнови историю.');
  return one(tx,'INSERT INTO reviews(attempt_id,teacher,decision,question) VALUES($1,$2,$3,$4) RETURNING *',attempt,user.id,body.decision,question);
 });
}

export async function revise(db,user,id,attempt,b){
 requireRole(user,'teacher');validId(attempt);validId(id);
 assert(['accepted','clarify'].includes(b.decision),422,'Выбери новое решение.');
 const question=field(b.question??'',3000,true),reason=field(b.reason,800);
 assert(reason.length>=3,422,'Укажи причину пересмотра.');
 assert(b.decision==='accepted'||question.length>=3,422,'Добавь вопрос для ученика.');
 assert(Number.isInteger(b.revision)&&b.revision>=0,422,'Проверь номер редакции.');
 return transaction(db,async tx=>{
  assert(await one(tx,'SELECT id FROM works WHERE id=$1 AND teacher=$2 FOR UPDATE',id,user.id),404,'Работа недоступна.');
  const w=await canRead(tx,user,id);
  const saved=await one(tx,'SELECT * FROM revisions WHERE attempt_id=$1 AND teacher=$2 AND revision=$3',attempt,user.id,b.revision+1);
  if(saved&&saved.decision===b.decision&&saved.question===question&&saved.reason===reason)return saved;
  assert(w.latest===attempt&&['accepted','clarify'].includes(w.status)&&w.revision===b.revision,409,'Решение или попытка изменились. Обнови историю.');
  return one(tx,`INSERT INTO revisions(attempt_id,revision,teacher,decision,question,reason)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,attempt,b.revision+1,user.id,b.decision,question,reason);
 });
}
