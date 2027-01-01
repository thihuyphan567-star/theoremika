import {assert,one,many,transaction,field,validId,digest,Problem} from './common.mjs';
import {requireRole} from './access.mjs';
import {taskSkill} from './learning-state.mjs';
import {instant,ownGroup} from './groups.mjs';

const record=v=>v && typeof v==='object' && !Array.isArray(v);
const text=(v,n,key,blank=false)=>{
 assert(typeof v==='string' && v.length<=n && (blank||v.trim()) && !v.includes('\0'),422,`${key}: нужен текст до ${n} символов.${blank?'':' Поле обязательно.'}`);
 return v.trim();
};
function fraction(raw){
 const value=typeof raw==='number'&&Number.isFinite(raw)&&Math.abs(raw)<=Number.MAX_SAFE_INTEGER?String(raw):raw;
 const s=typeof value==='string'?value.trim().replaceAll('−','-').replace(',','.').replace(/\s*\/\s*/g,'/'):'';
 const m=s.match(/^([+-]?)(\d{1,40})(?:\.(\d{1,40})|\/([+-]?\d{1,40}))?$/);
 assert(m,422,'Введи целое число, десятичную дробь или дробь вида −1/2.');
 const n=BigInt(m[2]+(m[3]||''))*(m[1]==='-'?-1n:1n),d=m[4]?BigInt(m[4]):10n**BigInt((m[3]||'').length);
 assert(d!==0n,422,'В знаменателе не может быть ноль.');return [n,d,s];
}
const equal=(x,y)=>{const [a,b]=fraction(x),[c,d]=fraction(y);return a*d===b*c};
function matrix(value){
 assert(Array.isArray(value)&&value.length===2&&value.every(row=>Array.isArray(row)&&row.length===2),422,'Нужна матрица из двух строк по два числа.');
 return value.map(row=>row.map(v=>fraction(v)[2]));
}
export function normalize(q){
 assert(record(q),422,'Нужен объект задания.');
 const type=q.type||'written';
 assert(['number','written','choice','matrix'].includes(type),422,'type: нужен number, matrix, choice или written.');
 const minutes=q.minutes??(type==='written'?8:4);
 assert(Number.isInteger(minutes)&&minutes>0&&minutes<=180,422,'minutes: от 1 до 180.');
 const item={type,title:text(q.title,120,'title'),prompt:text(q.prompt,5000,'prompt'),minutes,
  hint:text(q.hint??'',1000,'hint',true),skill:text(q.skill??'',120,'skill',true),
  criterion:text(q.criterion??q.rubric??'',3000,'criterion',true),familyId:text(q.familyId??'',160,'familyId',true),
  requires_photo:q.requires_photo===true};
 const skillId=taskSkill(q.skill_id??q.skillId,item.skill);
 if(skillId)item.skill_id=skillId;
 if(q.practice===true||q.challenge===true){
  assert(skillId&&type!=='written',422,'practice: для свободной практики привяжи действие и выбери автопроверку.');
  item.practice=true;
  if(q.challenge===true)item.challenge=true;
 }
 assert(!item.requires_photo||type==='written',422,'requires_photo: снимок только для письменного ответа.');
 if(q.difficulty!==undefined){
  assert(Number.isInteger(q.difficulty)&&q.difficulty>0&&q.difficulty<=5,422,'difficulty: от 1 до 5.');
  item.difficulty=q.difficulty;
 }
 try{
  if(type==='choice'){
   assert(Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=8,422,'options: нужно от 2 до 8 вариантов.');
   item.options=q.options.map(v=>text(v,500,'options'));
   assert(new Set(item.options).size===item.options.length&&item.options.includes(q.answer),422,'options: варианты должны быть разными, один совпадает с ответом.');
   item.answer=q.answer;
  }else if(type==='number')item.answer=fraction(q.answer)[2];
  else if(type==='matrix')item.answer=matrix(q.answer);
  else if(q.answer)item.criterion=text(q.answer,3000,'answer')+(item.criterion?'\n'+item.criterion:'');
 }catch(e){if(e instanceof Problem)throw new Problem(422,'answer: '+e.message);throw e}
 return item;
}
export function autoCheck(item,value){
 if(item.type==='written')return null;
 if(item.type==='number')return equal(item.answer,value);
 if(item.type==='choice'){
  assert(item.options.includes(value),422,'Выбери один из предложенных вариантов.');return item.answer===value;
 }
 let input;try{input=JSON.parse(value)}catch{throw new Problem(422,'Заполни все четыре ячейки матрицы.')}
 const values=matrix(input).flat();return item.answer.flat().every((expected,i)=>equal(expected,values[i]));
}
export async function bank(tx,id){
 const rows=await many(tx,'SELECT * FROM current_bank WHERE teacher=$1 ORDER BY created_at DESC,version',id);
 return rows.map(({item,version,ordinal,source,external_id})=>({skill_id:null,practice:false,challenge:false,...item,id:version,version,ordinal,sourceId:source,externalId:external_id}));
}
export async function importItems(tx,user,pack,save){
 requireRole(user,'teacher');
 assert(record(pack)&&Array.isArray(pack.tasks)&&pack.tasks.length&&pack.tasks.length<=100,422,'Нужен объект с массивом tasks: от 1 до 100 заданий.');
 assert(!pack.schemaVersion||[1,2,'1','2','1.0','2.0'].includes(pack.schemaVersion),422,'Неизвестная версия формата.');
 await tx.query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[user.id]);
 const keys=new Set(),items=[];
 for(const [i,q] of pack.tasks.entries()){
  try{
   const item=normalize(q),checksum=digest(JSON.stringify(item));
   const source=text(q.sourceId??pack.sourceId??'local',160,'sourceId'),externalId=text(q.externalId??('auto-'+checksum),180,'externalId');
   const key=JSON.stringify([source,externalId]);
   assert(!keys.has(key),422,'externalId: это задание уже встречается в файле.');keys.add(key);
   const old=await one(tx,'SELECT version,checksum,ordinal FROM current_bank WHERE teacher=$1 AND source=$2 AND external_id=$3',user.id,source,externalId);
   const action=!old?'create':old.checksum===checksum?'skip':'update';
   const ordinal=action==='skip'?old.ordinal:(old?.ordinal||0)+1;
   let version=action==='skip'?old.version:null;
   if(save&&action!=='skip'){
    const row=await one(tx,'INSERT INTO bank_versions(teacher,source,external_id,item,checksum,ordinal) VALUES($1,$2,$3,$4,$5,$6) RETURNING version',user.id,source,externalId,item,checksum,ordinal);
    version=row.version;
   }
   items.push({index:i+1,action,version,ordinal,item});
  }catch(e){if(e instanceof Problem)throw new Problem(422,'Задание №'+(i+1)+' · '+e.message);throw e}
 }
 return items;
}
export async function importPack(db,user,b){
 return transaction(db,async tx=>{
  const items=await importItems(tx,user,b.pack,b.confirm===true);
  const proof=digest(JSON.stringify(items.map(({action,ordinal,item})=>[action,ordinal,item])));
  if(b.confirm===true&&b.proof)assert(proof===b.proof||items.every(q=>q.action==='skip'),409,'Банк изменился. Проверь предпросмотр заново.');
  return {items,proof,bank:await bank(tx,user.id)};
 });
}
export async function issueSet(tx,user,b){
 const g=await ownGroup(tx,user,b.group_id),id=validId(b.id);
 const fingerprint=digest(JSON.stringify([b.group_id,b.title,b.due_at,b.lesson_id??null,b.students,b.tasks,b.replacements??[]]));
 const saved=await one(tx,`SELECT s.digest, (SELECT count(*)::int FROM slots WHERE set_id=s.id) AS count FROM homework_sets s WHERE s.id=$1 AND s.group_id=$2`,id,g.id);
 if(saved){
  assert(fingerprint===saved.digest&&b.confirm===true,409,'Этот комплект уже был выдан. Проверь список работ.');
  return {id,count:saved.count};
 }
 const due=instant(b.due_at),title=field(b.title,120);
 const lesson=b.lesson_id?validId(b.lesson_id):null;
 if(lesson)assert(await one(tx,'SELECT id FROM lessons WHERE id=$1 AND group_id=$2 AND NOT cancelled',lesson,g.id),422,'Выбери занятие этой группы.');
 const roster=await many(tx,`SELECT m.student FROM memberships m JOIN invitations i ON i.student=m.student AND i.teacher=$2
  WHERE m.group_id=$1 AND m.left_at IS NULL AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL ORDER BY m.student`,g.id,user.id);
 const active=roster.map(x=>x.student),people=b.students??active;
 assert(Array.isArray(people)&&people.length&&people.length<=60&&people.every(p=>active.includes(p))&&new Set(people).size===people.length,422,'Состав изменился. Выбери от 1 до 60 участников этой группы.');
 assert(Array.isArray(b.tasks)&&b.tasks.length&&b.tasks.length<=24,422,'Выбери от 1 до 24 номеров.');
 const tasks=b.tasks.map(validId),replacements=b.replacements??[];
 assert(Array.isArray(replacements)&&replacements.length<=people.length*tasks.length,422,'Проверь список замен.');
 const versions=new Set(tasks),map=new Map();
 for(const r of replacements){
  assert(record(r)&&people.includes(r.student)&&Number.isInteger(r.slot)&&r.slot>0&&r.slot<=tasks.length,422,'В замене проверь ученика и номер.');
  const key=r.student+':'+r.slot;
  assert(!map.has(key),422,'У номера не может быть двух замен.');map.set(key,r.version);
  if(r.version!==null)versions.add(validId(r.version));
 }
 const rows=await many(tx,'SELECT version,item FROM bank_versions WHERE teacher=$1 AND version=ANY($2::uuid[])',user.id,Array.from(versions));
 assert(rows.length===versions.size,422,'Не удалось найти выбранную версию в твоём банке.');
 const byId=new Map(rows.map(r=>[r.version,r.item]));
 const preview=people.map(student=>{
  const selected=[];
  for(const [i,base] of tasks.entries()){
   const slot=i+1,key=student+':'+slot,v=map.has(key)?map.get(key):base;
   if(v)selected.push({slot,version:v,...byId.get(v)});
  }
  assert(selected.length,422,'У каждого получателя должен остаться хотя бы один номер.');
  return {student,tasks:selected,minutes:selected.reduce((n,q)=>n+q.minutes,0)};
 });
 const count=preview.reduce((a,r)=>a+r.tasks.length,0);
 const proof=digest(JSON.stringify([fingerprint,people]));
 if(b.confirm!==true)return {id,count,preview,proof};
 if(b.proof)assert(b.proof===proof,409,'Состав или комплект изменились. Проверь ещё раз.');
 await tx.query('INSERT INTO homework_sets(id,group_id,title,lesson_id,due_at,digest) VALUES($1,$2,$3,$4,$5,$6)',[id,g.id,title,lesson,due,fingerprint]);
 for(const recipient of preview)for(const task of recipient.tasks){
  const w=await one(tx,'INSERT INTO works(teacher,student,title,prompt,requires_photo) VALUES($1,$2,$3,$4,$5) RETURNING id',user.id,recipient.student,task.title,task.prompt,task.requires_photo);
  await tx.query('INSERT INTO slots(work_id,set_id,student,slot,bank_version,due_at) VALUES($1,$2,$3,$4,$5,$6)',[w.id,id,recipient.student,task.slot,task.version,due]);
 }
 return {id,count};
}
export const distribute=(db,user,b)=>transaction(db,tx=>issueSet(tx,user,b));
export async function moveDeadline(db,user,b){
 requireRole(user,'teacher');
 const set=validId(b.set_id),due=instant(b.due_at),student=b.student?validId(b.student):null;
 return transaction(db,async tx=>{
  const rights=await one(tx,'SELECT 1 FROM homework_sets p JOIN teaching_groups g ON p.group_id=g.id WHERE p.id=$1 AND g.teacher=$2 FOR UPDATE',set,user.id);
  assert(rights,404,'Комплект недоступен.');
  const changed=await many(tx,`INSERT INTO deadline_changes(work_id,teacher,due_at)
   SELECT work_id,$2,$3 FROM slot_summary WHERE set_id=$1 AND ($4::uuid IS NULL OR student=$4) AND active_due<>$3 RETURNING work_id`,set,user.id,due,student);
  return {count:changed.length};
 });
}
