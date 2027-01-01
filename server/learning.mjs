import {assert,one,many,transaction,field,validId} from './common.mjs';
import {requireRole} from './access.mjs';
import {learningState,validSkill,dayOf,plus} from './learning-state.mjs';

// Each query is explicitly scoped, even for an authenticated teacher. In the
// classroom view evidence is not joined across two different teachers.
async function dataFor(tx,actor){
 const teacher=actor.role==='teacher';
 const links=await many(tx,`SELECT i.teacher,i.student FROM invitations i
  WHERE i.accepted_at IS NOT NULL AND i.revoked_at IS NULL AND i.${teacher?'teacher':'student'}=$1`,actor.id);
 const scope=`w.${teacher?'teacher':'student'}=$1 AND EXISTS(SELECT 1 FROM invitations i
  WHERE i.student=w.student AND i.teacher=w.teacher AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL)`;
 const contents=await many(tx,`SELECT w.id,w.student,w.teacher,w.title,w.prompt,w.issued_at,w.status,m.origin<>'homework' AS practice,
  m.origin='challenge' AS challenge,m.skill_id,m.source,m.external_id,(m.item->>'minutes')::int AS minutes,coalesce(c.voided,false) AS voided
  FROM work_status w JOIN work_material m ON m.work_id=w.id LEFT JOIN current_credit c ON c.work_id=w.id
  WHERE ${scope} ORDER BY w.issued_at,w.id`,actor.id);
 const rows=await many(tx,`SELECT w.id AS work_id,w.student,w.title,w.prompt,m.family_id,m.skill_id,m.item->>'type' AS type,
   a.ordinal,a.received_at AS at,a.id AS attempt_id,r.automatic,r.decision,r.revision,
   coalesce(c.voided,false) AS voided,c.reason AS void_reason,(h.opened_at<=a.received_at) IS TRUE AS used_help
  FROM works w JOIN work_material m ON m.work_id=w.id
  JOIN attempts a ON a.work_id=w.id JOIN latest_reviews r ON a.id=r.attempt_id
  LEFT JOIN opened_hints h ON h.work_id=w.id LEFT JOIN current_credit c ON c.work_id=w.id
  WHERE ${scope} AND m.skill_id IS NOT NULL ORDER BY a.received_at,a.ordinal,a.id`,actor.id);
 const library=await many(tx,`SELECT teacher,version,item,source,external_id FROM current_bank b
  WHERE b.teacher=ANY($1::uuid[]) AND b.item->>'practice'='true' AND b.item->>'type'<>'written'
   AND b.item->>'skill_id' IS NOT NULL ORDER BY b.source,b.external_id,b.version`,[...new Set(links.map(l=>l.teacher))]);
 const delays=teacher?[]:await many(tx,`SELECT skill_id,to_char(resume_on,'YYYY-MM-DD') AS resume_on FROM study_delays WHERE student=$1`,actor.id);
 const itemKey=o=>JSON.stringify([o.teacher,o.source,o.external_id]);
 for(const x of [...contents,...library])x.itemKey=itemKey(x);
 const asOf=dayOf((await one(tx,'SELECT transaction_timestamp() AS t')).t);
 const state=student=>learningState({rows:rows.filter(r=>r.student===student),works:contents.filter(w=>w.student===student),
  bank:library.filter(q=>links.some(l=>l.student===student&&l.teacher===q.teacher)),delays,asOf});
 return {state,links};
}
export async function learningFor(tx,user){
 const {state,links}=await dataFor(tx,user);
 if(user.role==='student')return {learning:state(user.id).profile,class_learning:{}};
 return {learning:state(null).profile,class_learning:Object.fromEntries(links.map(({student})=>[student,state(student).profile]))};
}
export async function createPractice(tx,student,q,origin,when=null){
 const row=await one(tx,`INSERT INTO works(teacher,student,title,prompt,issued_at) VALUES($1,$2,$3,$4,coalesce($5,clock_timestamp()))
  RETURNING id,version`,q.teacher,student,q.item.title,q.item.prompt,when);
 await tx.query(`INSERT INTO practice_cards(work_id,bank_version,student,origin,requested_at)
   VALUES($1,$2,$3,$4,coalesce($5,clock_timestamp()))`,[row.id,q.version,student,origin,when]);
 return row;
}
export async function practice(db,user,body){
 requireRole(user,'student');
 const id=validSkill(body.skill_id),star=body.challenge===true;
 return transaction(db,async tx=>{
  // Only one open diagnostic per learner and action; a double click or
  // reconnect resumes it instead of creating another instance.
  await tx.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[user.id]);
  const {state}=await dataFor(tx,user),{profile,choices}=state(user.id);
  const choice=choices.get(id),open=star?choice.challenge:choice.current;
  if(open)return {id:open.id};
  const candidate=star?choice.star:choice.candidate;
  assert(candidate,409,'Свежих вариантов пока нет. Попроси преподавателя добавить новый пример.');
  const skill=profile.skills.find(s=>s.id===id);
  const origin=star?'challenge':['due','overdue'].includes(skill.freshness)?'review':'practice';
  return createPractice(tx,user.id,candidate,origin);
 });
}
export async function later(db,user,body){
 requireRole(user,'student');const id=validSkill(body.skill_id),resume=plus(dayOf(Date.now()),1);
 await db.query(`INSERT INTO study_delays(student,skill_id,resume_on) VALUES($1,$2,$3)
  ON CONFLICT(student,skill_id) DO UPDATE SET resume_on=EXCLUDED.resume_on`,[user.id,id,resume]);
 return {ok:true,resume_on:resume};
}
export async function hint(db,user,rawId){
 requireRole(user,'student');
 const id=validId(rawId);
 return transaction(db,async tx=>{
  const w=await one(tx,`SELECT w.id FROM works w JOIN invitations i ON i.teacher=w.teacher AND i.student=w.student
   WHERE w.id=$1 AND w.student=$2 AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL FOR UPDATE OF w`,id,user.id);
  assert(w,404,'Задание недоступно.');
  const item=await one(tx,`SELECT m.item->>'hint' AS hint,s.status,h.opened_at FROM work_material m JOIN work_status s ON s.id=m.work_id
   LEFT JOIN opened_hints h ON h.work_id=m.work_id WHERE m.work_id=$1`,id);
  assert(item?.hint,404,'Для этого номера подсказка не предусмотрена.');
  if(!item.opened_at){
   assert(['issued','clarify'].includes(item.status),409,'Это решение уже отправлено.');
   await tx.query('INSERT INTO opened_hints(work_id,student) VALUES($1,$2)',[id,user.id]);
  }
  return {hint:item.hint};
 });
}
export async function credit(db,user,rawId,body){
 requireRole(user,'teacher');
 const id=validId(rawId),reason=field(body.reason,800);
 assert(reason.length>=3&&typeof body.voided==='boolean',422,'Укажи решение и понятную причину изменения.');
 return transaction(db,async tx=>{
  const owned=await one(tx,'SELECT id FROM works WHERE id=$1 AND teacher=$2 FOR UPDATE',id,user.id);
  assert(owned,404,'Работа недоступна.');
  const entry=await one(tx,`SELECT m.skill_id,c.voided,c.reason FROM work_material m
   JOIN work_status w ON w.id=m.work_id LEFT JOIN current_credit c ON c.work_id=m.work_id
   WHERE w.id=$1 AND w.reviewed_at IS NOT NULL`,id);
  assert(entry?.skill_id,409,'Нужна проверенная работа с привязкой к действию.');
  if(Boolean(entry.voided)===body.voided){
   assert(entry.reason===reason,409,'Решение уже изменено. Обнови историю.');
   return {ok:true,voided:body.voided};
  }
  await tx.query('INSERT INTO credit_changes(work_id,teacher,voided,reason) VALUES($1,$2,$3,$4)',[id,user.id,body.voided,reason]);
  return {ok:true,voided:body.voided};
 });
}

const projection='id,experiment,ax,ay,bx,by,prediction,reflection,created_at AS "createdAt"';
export async function snapshots(db,user){
 return {snapshots:await many(db,`SELECT ${projection} FROM lab_snapshots WHERE owner=$1 ORDER BY created_at DESC,id LIMIT 30`,user.id)};
}
export async function saveSnapshot(db,user,b){
 const {experiment,ax,ay,bx,by,prediction}=b,reflection=field(b.reflection,500);
 assert(['rings','parallel','area'].includes(experiment),422,'Неизвестный опыт.');
 assert([ax,ay,bx,by].every(n=>Number.isInteger(n)&&n>=-6&&n<=6),422,'Для координат нужны целые числа от −6 до 6.');
 assert(ax!==bx||ay!==by,422,'Точки не должны совпадать.');
 const options=experiment==='parallel'?['one','none','all']:['up','down','same'];
 assert(options.includes(prediction),422,'Выбери прогноз для этого опыта.');
 const ok=experiment==='rings'?ay===1-ax&&by===1-bx:
  experiment==='parallel'?2*ay===ax-2&&2*by===bx-2:ay!==by&&Math.abs(ay+2)===4&&Math.abs(by+2)===4;
 assert(ok,422,'Проверь, что обе точки отвечают условию опыта.');
 return one(db,`INSERT INTO lab_snapshots(owner,experiment,ax,ay,bx,by,prediction,reflection)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${projection}`,user.id,experiment,ax,ay,bx,by,prediction,reflection);
}
