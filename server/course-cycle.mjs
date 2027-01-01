/**
 * Exam → next action. Changes here may schedule work but must never edit an
 * assessment, reinterpret its mark, or mark a skill as mastered. All dates in
 * the plans are civil Moscow dates. A child only sees their own approved work.
 */
import { assert, field, validId, one, many, transaction, digest } from './common.mjs';
import { requireRole } from './access.mjs';
import { accepted, enrolment, accessFor, canOpen, noRun } from './courses-access.mjs';
import { scoreBreakdown } from './courses-runs.mjs';
import { publicSet } from './courses-catalog.mjs';
import { dayOf, plus } from './learning-state.mjs';

const conflict='Карточка изменилась в другом окне. Обнови работу и сверь изменения.';
const tracks=['basic','regular','more'];
const reasons=['?','K','A','C','R','J','T','M'];
const roleIsTeacher=u=>u.role==='teacher';
const teachingDate=async tx=>dayOf((await one(tx,'SELECT clock_timestamp() AS ts')).ts);
const due=date=>date+'T21:00:00+03:00';
const word=(v,n)=>{const s=field(v??'',n,true);assert(s.isWellFormed?.()!==false,422,'Проверь текст.');return s};
const elapsed=r=>Math.min(480,Math.max(0,Math.ceil((+new Date(r.submitted_at)-+new Date(r.started_at))/60000)));
const assessed=r=>JSON.stringify(r.evidence.map(q=>q.points));
const part=(r,title,test)=>{
 const tasks=r.snapshot.tasks.filter(test);
 return {title,score:tasks.reduce((n,t)=>n+(r.grades[t.id].points||0),0),possible:tasks.reduce((n,t)=>n+t.points,0)};
};
const summary=r=>r.kind==='mock'?scoreBreakdown(r).map(({title,score,possible})=>({title,score,possible})):
 r.kind==='diagnostic'&&r.course_id==='base'?
  [part(r,'Задания 1–8',(_,n)=>n<8),part(r,'Геометрия · 9–10',(_,n)=>n>=8)]:
 [part(r,'Краткие ответы',t=>t.type!=='written'),part(r,'Развёрнутые решения',t=>t.type==='written')].filter(s=>s.possible);

function issues(r,course){
 const evidence=new Map(r.evidence.map(q=>[q.taskId,q]));
 return r.snapshot.tasks.flatMap((q,i)=>{
   const lost=q.points-r.grades[q.id].points;
   if(!lost)return [];
   return [{
     taskId:q.id,number:i+1,loss:lost,skipped:Boolean(evidence.get(q.id)?.skipped),
     skills:q.skillIds.filter(k=>course.skills.has(k)).map(k=>({id:k,title:course.skills.get(k).title})),
   }];
 }).sort((a,b)=>b.loss-a.loss||Number(a.skipped)-Number(b.skipped)||a.number-b.number);
}

/** §2.5 in the three audited programmes. Short quizzes and later full mocks
 * do not use the 12-point entry scale and are never converted into grades. */
export function recommendRoute(r,course,prior=null){
 const exam=r.course_id,entry=r.kind==='diagnostic',items=r.snapshot.tasks;
 const full=t=>!!t&&r.grades[t.id]?.points===t.points;
 const written=items.filter(t=>t.type==='written');
 const complete=written.some(full);
 const evident=r.evidence.filter(x=>!x.skipped);
 const short=items.filter(t=>t.type!=='written');
 let missing=false;
 if(entry){
   // A block not attempted is a lack of observations, not proof of weakness.
   const blocks=exam==='base'?[items.slice(0,8),items.slice(8)]:[short,written];
   missing=blocks.some(block=>block.length&&!block.some(q=>evident.some(x=>x.taskId===q.id)));
 }
 const losses=issues(r,course);
 const missingSkills=new Map();
 for(const e of losses){
   if(e.skipped)continue;
   for(const s of e.skills)missingSkills.set(s.id,s.title);
 }
 let track='regular',rule='';
 if(entry){
   if(r.score<=4){
     track='basic';rule='До 4 баллов включительно: начните с опорных действий.';
   }else if(exam==='base'){
     const gate=full(items[3])&&(full(items[8])||full(items[9]));
     if(r.score>=8&&gate){track='more';rule='Есть 8 и более, верный № 4 и хотя бы один из № 9–10. Уточните, что темы знакомы.';}
     else rule='Для углубления нужны 8 и более, верный № 4 и хотя бы один из № 9–10.';
   }else if(r.score>=9&&complete){
     track='more';rule='Не менее 9 баллов и есть полное письменное решение.';
   }else rule='Для углубления нужны от 9 баллов и полное письменное решение.';
 }else if(!evident.length||items.length<5){
   track=prior||'regular';rule='Для смены маршрута мало данных. Проверьте отдельный шаг на другом примере.';
 }else{
   // Explicit internal decision rule, not a purported FIPI threshold.
   const ratio=r.score/r.possible;
   if(ratio<.4){track='basic';rule='Менее 40% первичных баллов: вернитесь к опорам.';}
   else if(ratio>=.8&&(!written.length||complete)){
     track='more';rule='Не менее 80% первичных баллов'+(written.length?' и есть полное письменное решение':'')+'.';
   }else rule='Между опорным и углублённым уровнем. Проверьте первый трудный переход.';
 }
 const parts=summary(r);
 const geometry=r.kind==='mock'&&exam==='oge'&&parts.find(b=>/геометрия/.test(b.title))?.score<=1;
 const missed=n=>losses.some(t=>t.number===n&&!t.skipped);
 // Equal totals do not imply the same intervention. These are questions
 // to check with the pupil, not automatically assigned causes.
 const advice=missing?'Целый блок остался без ответа. До закрепления маршрута проверьте его на равноценном материале.':
   !losses.length?'Все ответы верны. Предложите перенос на незнакомое условие.':
   geometry?'Геометрия: не более 1 из 11. Проверьте навык на двух разных чертежах. Это не порог отметки.':
   entry&&exam==='base'&&missed(9)&&missed(10)?
     'Сравните рисунки: где нужна площадь, а где объём? Попросите назвать единицы до вычисления.':
   entry&&exam==='base'&&missed(3)&&missed(4)?
     'Проверьте, как ученик выбирает строку в таблице и что делает с остатком при подсчёте упаковок.':
   entry&&exam!=='base'&&parts[0]?.score===8&&parts[1]?.score===0?
     'Краткие ответы получились. Попросите восстановить пропущенное обоснование и проверить его на другом примере.':
   entry&&exam!=='base'&&parts[0]?.score<=4&&parts[1]?.score===4?
     'Развёрнутые решения получились. Разберите первый неверный шаг в коротких задачах: условие, способ или вычисление?':
   losses.some(x=>!x.skipped&&r.self_check?.[x.taskId]==='3')?
     'Найдите ошибку при высокой уверенности. Попросите проверить ответ другим способом до показа решения.':
   missingSkills.size?'Сначала выясните, где изменился ход решения. Ошибка в одном примере не означает, что тема не освоена.':
     'Отделите нехватку времени от незнания способа.';
 return {
   track,missing,needsConfirmation:entry&&exam==='base',
   reason:r.score+' из '+r.possible+'. '+rule,
   advice,weak:[...missingSkills].map(([id,title])=>({id,title})),parts,entry
 };
}

const mapTrack=s=>tracks.includes(s.track)?s.track:
 ({basic:'basic',regular:'regular',more:'more',easy:'basic',std:'regular',hard:'more',
 core:'basic',standard:'regular',deep:'more'})[s.id.match(/^(?:hw-\d\d-|route-x-\d\d-)?(basic|regular|more|easy|std|hard|core|standard|deep)$/)?.[1]];

// A short reserve is optional, not another compulsory homework. Only a
// complete, time-bounded replacement with all original skills can take its slot.
function replaces(course,s){
 const core=course.sets.get(s?.replaces);
 if(!core||s.kind!=='homework'||core.kind!=='homework'||core.week!==s.week||
   !mapTrack(s)||mapTrack(core)||!(s.estimated_min>0&&s.estimated_min<=core.estimated_min))return null;
 const skills=new Set(s.taskIds.flatMap(k=>course.tasks.get(k).skillIds));
 return core.taskIds.every(k=>course.tasks.get(k).skillIds.every(id=>skills.has(id)))?core.id:null;
}
export function replacedHomes(course,links){
 const out=new Set();
 for(const [id,row] of links){
   if(!row.active)continue;
   const base=replaces(course,course.sets.get(id));
   if(base&&!links.get(base)?.active)out.add(base);
 }
 return out;
}

/** Only author-designated homework and route collections, not a random
 * lesson, all three routes at once, or assessments timed for a future date. */
export function routeSets(course,track,start,end){
 const lanes=new Set();
 const selected=[...course.sets.values()].filter(s=>{
   if(s.week<start||s.week>end||!['homework','practice'].includes(s.kind))return false;
   const lane=mapTrack(s);
   if(lane){
     if((s.id.startsWith('route-x-')||s.replaces)&&!replaces(course,s))return false;
     // If a future package contains both the author's and a reserve lane
     // for the same week, only issue one of them.
     if(lane!==track||lanes.has(s.week))return false;
     lanes.add(s.week);return true;
   }
   if(s.kind!=='homework'||s.usage==='reserve')return false;
   return /^(?:home-\d\d|hw-\d\d(?:-all)?)$/.test(s.id)||s.track==='common';
 });
 const omitted=new Set(selected.map(s=>replaces(course,s)).filter(Boolean));
 return selected.filter(s=>!omitted.has(s.id)).sort((a,b)=>a.week-b.week||Number(!!mapTrack(a))-Number(!!mapTrack(b)));
}

async function planned(tx,r,course,today){
 const {week}=r.snapshot.set;
 const proposed=Math.max(1,week+(r.kind==='diagnostic'?0:1));
 const {weekDue}=await import('./course-calendar.mjs');
 let from=proposed;
 const deadlines=new Map();
 for(let w=proposed;w<=Math.min(course.weeks.length,20)&&deadlines.size<4;w++){
   const official=await weekDue(tx,r.teacher,r.student,r.course_id,w);
   if(official&&+new Date(official)<Date.now()){from=w+1;continue}
   deadlines.set(w,official?new Date(official).toISOString():due(plus(today,7*(w-from+1))));
 }
 const through=deadlines.size?[...deadlines.keys()].at(-1):from-1;
 const assigned=await many(tx,`SELECT a.set_id, a.active, a.due_at, a.cycle_id
   FROM course_assignments a WHERE teacher=$1 AND student=$2 AND course_id=$3`,r.teacher,r.student,r.course_id);
 const started=new Set((await many(tx,`SELECT DISTINCT set_id FROM course_runs WHERE teacher=$1 AND student=$2
   AND course_id=$3 AND drill_id=''`,r.teacher,r.student,r.course_id)).map(x=>x.set_id));
 const existing=new Map(assigned.map(x=>[x.set_id,x]));
 // A started alternative or a deliberate manual choice already occupies
 // its week. A route change must not send a second variant to that pupil.
 const occupied=new Set(),occupiedHomes=new Set();
 for(const s of course.sets.values()){
   if(!mapTrack(s))continue;
   const a=existing.get(s.id);
   if(started.has(s.id)||(a?.active&&!a.cycle_id)){
     occupied.add(s.week);
     const base=replaces(course,s);if(base)occupiedHomes.add(base);
   }
 }
 const choices=Object.fromEntries(tracks.map(track=>[track,routeSets(course,track,from,through).flatMap(s=>{
   const a=existing.get(s.id);
   const base=replaces(course,s);
   if(base&&(started.has(base)||existing.has(base)&&!existing.get(base).cycle_id))return [];
   if(occupiedHomes.has(s.id)||started.has(s.id)||a&&!a.cycle_id||mapTrack(s)&&occupied.has(s.week))return [];
   return [{setId:s.id,title:s.title,week:s.week,dueAt:deadlines.get(s.week),lane:!!mapTrack(s)}];
 })]));
 return {from,through,choices};
}

async function decide(tx,r,e,body,rec,plan,course){
 const lane=body.track;
 assert(tracks.includes(lane),422,'Выбери один из трёх маршрутов.');
 assert((body.previousId??null)===(e.track_id??null),409,conflict);
 const why=word(body.reason,600);
 assert(!rec.missing||body.supplemented===true,422,'Сначала проверь пропущенный блок на равноценной работе.');
 assert(!rec.needsConfirmation||lane!=='more'||body.familiar===true,422,'Уточни, знакомы ли ученику темы углублённого набора.');
 assert((lane===rec.track&&!rec.missing)||why.length>=3,422,'Коротко объясни выбор маршрута.');
 const items=plan.choices[lane];
 // Never silently replace a decision triggered by a later assessment.
 const latest=e.track_id?await one(tx,`SELECT r.submitted_at FROM course_track_decisions t JOIN course_runs r
   ON r.id=t.source_run WHERE t.id=$1`,e.track_id):null;
 assert(!latest||+latest.submitted_at<=+r.submitted_at,409,'Есть более свежий разбор. Выбери его в журнале.');
 const row=await one(tx,`INSERT INTO course_track_decisions
   (teacher,student,course_id,source_run,assessed_version,track,suggested,explanation,teacher_reason,selections,
   assessed_points,supplemented,familiar)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
   r.teacher,r.student,r.course_id,r.id,r.version,lane,rec.track,rec.reason,why,JSON.stringify(items),
   assessed(r),rec.missing&&body.supplemented===true,rec.needsConfirmation&&lane==='more'&&body.familiar===true);
 // Only clear unstarted, route-issued deadlines in the overlapping window.
 // A manual assignment, revocation or started paper must survive a lane change.
 const candidates=[...new Set(tracks.flatMap(track=>routeSets(course,track,plan.from,plan.through)
   .flatMap(s=>[s.id,replaces(course,s)].filter(Boolean))))];
 await tx.query(`DELETE FROM course_assignments ca WHERE teacher=$1 AND student=$2 AND course_id=$3
   AND set_id=ANY($4::text[]) AND cycle_id IS NOT NULL AND NOT EXISTS
   (SELECT 1 FROM course_runs r WHERE r.teacher=ca.teacher AND r.student=ca.student
    AND r.course_id=ca.course_id AND r.set_id=ca.set_id AND r.drill_id='')`,
   [r.teacher,r.student,r.course_id,candidates]);
 if(items.length)await tx.query(`INSERT INTO course_assignments(teacher,student,course_id,set_id,active,due_at,cycle_id,auto_due)
   SELECT $1,$2,$3,id,true,deadline,$6,true FROM unnest($4::text[], $5::timestamptz[]) s(id,deadline)
   ON CONFLICT(teacher,student,course_id,set_id) DO NOTHING`,
   [r.teacher,r.student,r.course_id,items.map(x=>x.setId),items.map(x=>x.dueAt),row.id]);
 await tx.query(`UPDATE course_enrolments SET track_id=$4 WHERE teacher=$1 AND student=$2 AND course_id=$3`,
   [r.teacher,r.student,r.course_id,row.id]);
}

const partCheck=(r,body)=>{
 const initial=summary(r);
 if(body.parts===undefined)return initial;
 assert(Array.isArray(body.parts)&&body.parts.length===initial.length,422,'Сверь число разделов.');
 return initial.map(({title,possible,score},i)=>{
   const points=body.parts[i];
   assert(Number.isInteger(points)&&points>=0&&points<=possible,422,'Проверь баллы по разделам.');
   return {title,possible,score:points,original:score};
 });
};
const ensureGap=(value,today)=>{
 assert([5,6,7].some(n=>value===plus(today,n)),422,'Выбери дату повторного контроля через 5–7 дней.');
 return value;
};
const packCard=async(tx,r)=>one(tx,`SELECT source_run,version,assessed_version,assessed_points,initial_date::text,repair_date::text,
 recheck_date::text,minutes,parts,priorities,note,reflection,edited_at FROM course_recovery_cards WHERE source_run=$1`,r.id);
const listFor=async(tx,r)=>many(tx,`SELECT q.id,q.source_task,q.skill_id,q.skill_title,q.phase,q.round_no,
 q.target_date::text,q.set_id,q.task_id,q.family,q.condition_hash,q.target_run,r.status,r.submitted_at,
 r.score,r.possible,r.evidence,COALESCE(a.active,true) AS accessible,
 CASE WHEN r.status='graded' AND r.score=r.possible AND NOT coalesce((r.evidence->0->>'help')::boolean,false)
 AND NOT EXISTS (SELECT 1 FROM course_runs prior
 WHERE prior.student=r.student AND prior.teacher=r.teacher AND prior.course_id=r.course_id
 AND prior.id<>r.id AND prior.submitted_at<=r.submitted_at
 AND EXISTS (SELECT 1 FROM jsonb_array_elements(prior.evidence) entry
 WHERE entry->>'hash'=q.condition_hash AND (entry->>'skipped'='false' OR prior.released AND prior.reviewed_at<=r.submitted_at)))
 THEN true ELSE false END AS clean
 FROM course_recovery_tasks q JOIN course_runs source ON source.id=q.source_run
 LEFT JOIN course_runs r ON r.id=q.target_run
 LEFT JOIN course_assignments a ON a.teacher=source.teacher AND a.student=source.student
 AND a.course_id=source.course_id AND a.set_id=q.set_id
 WHERE q.source_run=$1 ORDER BY q.target_date,q.round_no,q.source_task`,r.id);

/**
 * A repair or a retest is a real one-question practice run, never an edited
 * mock or a pasted solution. Do not fetch a student's draft or pick from
 * unreleased assessments. Exclude all observed, hinted and reserved stems.
 */
async function poolFor(tx,r,course,ignore=null){
 const args=[r.teacher,r.student,r.course_id];
 const seen=new Set((await many(tx,`SELECT condition_hash AS hash FROM course_seen_hints
   WHERE teacher=$1 AND student=$2 AND course_id=$3 UNION
   SELECT item->>'hash' FROM course_runs, jsonb_array_elements(evidence) item
   WHERE teacher=$1 AND student=$2 AND course_id=$3`,...args)).map(x=>x.hash));
 const active=await many(tx,`SELECT item->>'id' AS id FROM course_runs,jsonb_array_elements(snapshot->'tasks') item
    WHERE teacher=$1 AND student=$2 AND course_id=$3 AND status='active'`,...args);
 for(const a of active)seen.add(course.hashes.get(a.id));
 const held=await many(tx,`SELECT q.source_run,q.source_task,q.family,q.condition_hash,q.phase,q.round_no FROM course_recovery_tasks q
   JOIN course_runs r ON r.id=q.source_run WHERE r.teacher=$1 AND r.student=$2 AND r.course_id=$3
   AND ($4::uuid IS NULL OR q.id<>$4)`,...args,ignore);
 const usedFamilies=new Map(),mostRecent=new Map();
 for(const x of held){
   seen.add(x.condition_hash);
   if(x.source_run===r.id){
     if(!usedFamilies.has(x.source_task))usedFamilies.set(x.source_task,new Set());
     usedFamilies.get(x.source_task).add(x.family);
     const last=mostRecent.get(x.source_task);
     if(!last||x.phase==='retest'&&(last.phase==='repair'||x.round_no>last.round_no))mostRecent.set(x.source_task,x);
   }
 }
 const closed=new Set((await many(tx,`SELECT set_id FROM course_assignments
   WHERE teacher=$1 AND student=$2 AND course_id=$3 AND NOT active`,...args)).map(x=>x.set_id));
 const mark=(origin,row)=>{
   seen.add(row.hash);
   if(!usedFamilies.has(origin))usedFamilies.set(origin,new Set());
   usedFamilies.get(origin).add(row.task.familyId);
 };
 const choices=priority=>{
   const original=r.snapshot.tasks.find(q=>q.id===priority.taskId);
   if(!original)return [];
   const prior=usedFamilies.get(original.id)||new Set();
   const lastFamily=mostRecent.get(original.id)?.family;
   return (course.questionsBySkill.get(priority.skillId)||[]).filter(row=>
     row.task.familyId!==original.familyId&&row.task.familyId!==lastFamily&&
     !seen.has(row.hash)&&row.setIds.some(id=>!closed.has(id))&&
     (row.standalone||row.week<=r.snapshot.set.week)
   ).sort((a,b)=>{
     const rank=row=>32*Number(prior.has(row.task.familyId))+
       12*Number((row.task.type==='written')!==(original.type==='written'))+
       5*Number(!row.standalone)+Number(row.task.difficulty!==original.difficulty);
     return rank(a)-rank(b)||a.task.id.localeCompare(b.task.id);
   }).map(row=>({...row,allowed:row.setIds.find(x=>!closed.has(x))}));
 };
 return {mark,choices};
}
function targetsToAssign(card,stored){
 return card.priorities.filter(p=>{
   const last=stored.filter(s=>s.phase==='retest'&&s.source_task===p.taskId).at(-1);
   return !last||last.status==='graded'&&!last.clean;
 });
}
async function schedule(tx,r,card,course,phase,items,targetDate,round=1){
 const pool=await poolFor(tx,r,course);
 for(const p of items){
   const next=pool.choices(p)[0];
   assert(next,409,'Для навыка «'+p.title+'» нет нового открытого упражнения из другого семейства. Выбери другой приоритет или открой тренировку.');
   pool.mark(p.taskId,next);
   await tx.query(`INSERT INTO course_recovery_tasks
    (source_run,source_task,skill_id,skill_title,phase,round_no,target_date,set_id,task_id,condition_hash,family)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
     [r.id,p.taskId,p.skillId,p.title,phase,round,targetDate,next.allowed,next.task.id,next.hash,next.task.familyId]);
 }
}
async function savePlan(tx,r,card,course,body,today){
 const candidates=issues(r,course);
 const selected=body.priorities;
 assert(Array.isArray(selected)&&selected.length<=2,422,
   'Выбери одну или две ошибки для ближайшей работы.');
 assert(new Set(selected.map(p=>p?.taskId)).size===selected.length,422,'Один номер можно выбрать только один раз.');
 const priorities=selected.map(p=>{
   const previous=card?.priorities.find(q=>q.taskId===p?.taskId&&q.skillId===p?.skillId);
   if(previous){
     assert(reasons.includes(p.cause||'?'),422,'Выбери причину из списка.');
     // Keep the original loss, even if a regrade later restored that point.
     return {...previous,cause:p.cause||'?'};
   }
   const item=candidates.find(x=>x.taskId===p?.taskId);
   const skill=item?.skills.find(s=>s.id===p?.skillId);
   assert(item&&skill&&reasons.includes(p.cause||'?'),422,'Выбери навык и причину из списка ошибок этой работы.');
   return {taskId:item.taskId,number:item.number,skillId:skill.id,title:skill.title,loss:item.loss,cause:p.cause||'?',skipped:item.skipped};
 });
 const minutes=body.minutes??elapsed(r);
 assert(Number.isInteger(minutes)&&minutes>=0&&minutes<=(r.snapshot.set.durationMinutes||480),422,'Проверь продолжительность попытки.');
 const parts=partCheck(r,body),note=word(body.note,1200);
 if(parts.some(x=>x.score!==x.original&&x.original!==undefined))assert(note.length>=3,422,'Для исправленной разбивки поясни, что изменилось.');
 if(!selected.length&&candidates.length){
   const pool=await poolFor(tx,r,course);
   assert(!candidates.some(x=>x.skills.some(s=>pool.choices({taskId:x.taskId,skillId:s.id}).length)),
     422,'Выбери одну или две ошибки для ближайшей работы.');
   assert(note.length>=3,422,'Пока нет нового упражнения. Запиши ученику, что проверить самостоятельно.');
 }
 const attach=card&&!card.priorities.length&&priorities.length>0;
 const base=card&&!attach?card.initial_date:today,repair=plus(base,1);
 const next=card&&!attach?card.recheck_date:ensureGap(body.nextDate??plus(base,6),base);
 if(card&&!attach){
   // Never silently erase already delivered work or a pupil's reflection.
   assert(priorities.length===card.priorities.length&&priorities.every(p=>
    card.priorities.some(q=>q.taskId===p.taskId&&q.skillId===p.skillId)),409,
    'Упражнения уже выданы. Их состав сохранён, можно уточнить причины и комментарий.');
   await tx.query(`UPDATE course_recovery_cards SET parts=$2,minutes=$3,note=$4,priorities=$5,
    version=version+1,edited_at=clock_timestamp() WHERE source_run=$1`,
    [r.id,JSON.stringify(parts),minutes,note,JSON.stringify(priorities)]);
   return;
 }
 if(attach){
   // A previous review may have had no open family in the bank. Preparing
   // exercises later must neither overwrite reflection nor backdate homework.
   await tx.query(`UPDATE course_recovery_cards SET parts=$2,minutes=$3,note=$4,priorities=$5,
    repair_date=$6,recheck_date=$7,assessed_version=$8,assessed_points=$9,
    version=version+1,edited_at=clock_timestamp() WHERE source_run=$1`,
    [r.id,JSON.stringify(parts),minutes,note,JSON.stringify(priorities),repair,next,r.version,assessed(r)]);
 }else await tx.query(`INSERT INTO course_recovery_cards
   (source_run,assessed_version,initial_date,repair_date,recheck_date,minutes,parts,priorities,note,assessed_points)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[r.id,r.version,base,repair,next,minutes,JSON.stringify(parts),JSON.stringify(priorities),note,assessed(r)]);
 if(priorities.length){
   await schedule(tx,r,card,course,'repair',priorities,repair);
   if(body.schedule!==false)await schedule(tx,r,card,course,'retest',priorities,next);
 }
}
async function repeat(tx,r,card,course,body,today){
 const stored=await listFor(tx,r);
 const pending=targetsToAssign(card,stored);
 assert(pending.length,409,'Повтор уже назначен или завершён.');
 const prior=stored.filter(t=>t.phase==='retest');
 const round=1+Math.max(0,...prior.map(t=>t.round_no));
 const day=round===1?card.recheck_date:ensureGap(body.nextDate??plus(today,6),today);
 // If a teacher returns after the planned date, the control is available now.
 const date=day<today?today:day;
 await schedule(tx,r,card,course,'retest',pending,date,round);
 await tx.query(`UPDATE course_recovery_cards SET version=version+1,recheck_date=$2,
   edited_at=clock_timestamp() WHERE source_run=$1`,[r.id,date]);
}
async function launch(tx,r,card,course,body,today,e){
 const id=validId(body.targetId);
 const task=await one(tx,`SELECT q.*,q.target_date::text AS day FROM course_recovery_tasks q
    WHERE q.source_run=$1 AND q.id=$2 FOR UPDATE`,r.id,id);
 assert(task,404,noRun);
 assert(task.day<=today,409,'Это упражнение откроется в назначенный день по московскому времени.');
 if(task.target_run){
   assert(canOpen(await accessFor(tx,e,task.set_id),'practice'),404,noRun);
   return task.target_run;
 }
 const source=card.priorities.find(p=>p.taskId===task.source_task);
 assert(source,409,'Уточни у преподавателя, какое упражнение выбрать.');
 const pool=await poolFor(tx,r,course,task.id),options=pool.choices(source);
 // A pupil might have practised this item independently since scheduling.
 // Pick a different, still fresh condition rather than award duplicate credit.
 const next=options.find(q=>q.hash===task.condition_hash&&q.task.id===task.task_id)||options[0];
 assert(next,409,'Нет нового открытого условия для этого шага. Попроси преподавателя подобрать тренировку.');
 const {task:q,allowed:setId}=next;
 const set=publicSet(course.sets.get(setId));
 const retest=task.phase==='retest';
 set.title=(retest?'Повторный контроль':'Работа над ошибкой')+' · '+task.skill_title;
 set.taskIds=[q.id];
 set.role='required';
 set.estimated_min=q.type==='written'?15:q.difficulty==='challenge'?8:5;
 delete set.variant;
 delete set.variant_group;
 set.instructions=retest?'Новое условие. Реши самостоятельно, без образца.':'Вспомни первый неверный шаг и проверь его на новом условии.';
 set.description=set.instructions;
 delete set.durationMinutes;
 const copy={...q};
 if(retest)delete copy.hint;
 const snapshot={set,tasks:[copy]};
 const previous=await one(tx,`SELECT coalesce(max(ordinal),0)+1 AS n FROM course_runs
   WHERE teacher=$1 AND student=$2 AND course_id=$3 AND set_id=$4 AND drill_id=$5`,
   r.teacher,r.student,r.course_id,setId,q.id);
 const record=await one(tx,`INSERT INTO course_runs(teacher,student,course_id,set_id,drill_id,ordinal,
   title,kind,snapshot,revision,started_at,due_at,task_count,possible)
   VALUES($1,$2,$3,$4,$5,$6,$7,'practice',$8,$9,clock_timestamp(),$10,1,$11) RETURNING id`,
   r.teacher,r.student,r.course_id,setId,q.id,previous.n,set.title,snapshot,digest(JSON.stringify(snapshot)),due(task.day),q.points);
 await tx.query(`UPDATE course_recovery_tasks SET target_run=$2,set_id=$3,task_id=$4,condition_hash=$5,family=$6
   WHERE id=$1`,[id,record.id,setId,q.id,next.hash,q.familyId]);
 return record.id;
}

const stateOf=t=> !t.accessible?'closed':!t.target_run?'ready':
 t.status==='graded'?t.clean?'passed':'again':t.status;
const cardChoices=async(tx,r,course)=>{
 const pool=await poolFor(tx,r,course);
 const options=issues(r,course);
 const suggested=[],selectedSkills=new Set();
 for(const x of options)for(const skill of x.skills){
   const available=pool.choices({taskId:x.taskId,skillId:skill.id});
   skill.pool=new Set(available.map(q=>q.task.familyId)).size;
 }
 if(r.kind==='diagnostic'&&!r.evidence.some(x=>!x.skipped))return {options,suggested};
 for(const x of options){
   const skill=x.skills.find(k=>k.pool>=2&&!selectedSkills.has(k.id));
   if(!skill)continue;
   suggested.push({taskId:x.taskId,skillId:skill.id,cause:'?'});
   selectedSkills.add(skill.id);
   if(suggested.length>=2)break;
 }
 return {options,suggested};
};
async function project(tx,u,r,e,course,card,today){
 const tutor=roleIsTeacher(u),fromHistory=[r.teacher,r.student,r.course_id];
 const route=e.track_id?await one(tx,`SELECT t.id,t.track,t.source_run AS "runId",t.created_at AS "at",r.submitted_at,t.assessed_points
   FROM course_track_decisions t JOIN course_runs r ON r.id=t.source_run WHERE t.id=$1`,e.track_id):null;
 const data={today,minutes:elapsed(r),track:route?.track??null,version:r.version,
    // Comparing the source attempt does not expose a private link to a different attempt.
    already:route?.runId===r.id&&JSON.stringify(route.assessed_points)===assessed(r),card:null};
 if(tutor){
   data.previousId=e.track_id;
   data.canAssign=!route||+route.submitted_at<=+r.submitted_at;
   data.recommendation=recommendRoute(r,course,route?.track);
   if(data.canAssign)data.preview=await planned(tx,r,course,today);
   data.history=await many(tx,`SELECT d.track,d.suggested,d.explanation,d.teacher_reason AS reason,d.familiar,d.supplemented,
      d.created_at AS "at",d.selections,r.title,d.source_run AS "runId"
      FROM course_track_decisions d JOIN course_runs r ON r.id=d.source_run
      WHERE d.teacher=$1 AND d.student=$2 AND d.course_id=$3 ORDER BY d.created_at DESC`,...fromHistory);
   if(!card?.priorities.length)Object.assign(data,await cardChoices(tx,r,course));
 }else if(route){
   data.upcoming=await many(tx,`SELECT a.set_id AS "setId",a.due_at AS "dueAt" FROM course_assignments a
      WHERE a.teacher=$1 AND a.student=$2 AND a.course_id=$3 AND a.active AND a.cycle_id IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM course_runs done WHERE done.teacher=a.teacher AND done.student=a.student
       AND done.course_id=a.course_id AND done.set_id=a.set_id AND done.drill_id='' AND done.status<>'active')
      ORDER BY a.due_at,a.set_id`,...fromHistory);
   data.upcoming=data.upcoming.flatMap(a=>course.sets.has(a.setId)?[{...a,title:course.sets.get(a.setId).title}]:[]);
 }
 if(!card)return data;
 const targets=await listFor(tx,r);
 data.card={
   version:card.version,initialDate:card.initial_date,repairDate:card.repair_date,recheckDate:card.recheck_date,
   needsExercises:!card.priorities.length&&r.score<r.possible,
   note:card.note,reflection:card.reflection,parts:card.parts,minutes:card.minutes,
   priorities:card.priorities.map(({taskId,skillId,number,loss,title,cause,skipped})=>({
     ...(tutor?{taskId}:{}),skillId,title,number,loss,cause,skipped})),
   renewed:r.version!==card.assessed_version&&JSON.stringify(card.assessed_points)!==assessed(r),
   needsRetry:tutor&&targetsToAssign(card,targets).length>0,
   targets:targets.map(t=>({
     id:t.id,skillId:t.skill_id,title:t.skill_title,phase:t.phase,round:t.round_no,
     date:t.target_date,status:stateOf(t),
     runId:t.accessible&&(!tutor||t.status!=='active')?t.target_run:null,
     ...(tutor?{targetTaskId:t.task_id,targetFamily:t.family,targetSetId:t.set_id}:{}),
   }))
 };
 return data;
}

/** All writes lock the enrolment before the attempt. The assessment stays
 * immutable; the schedule, decision and retry receipt commit together. */
export async function cycleAction(db,user,courses,id,b=null){
 const tutor=roleIsTeacher(user);
 if(b){
   assert(['track','plan','repeat','reflect','launch'].includes(b.action),422,'Неизвестное действие.');
   requireRole(user,['reflect','launch'].includes(b.action)?'student':'teacher');
   validId(b.requestId);
 }
 return transaction(db,async tx=>{
   const base=await one(tx,`SELECT r.course_id,r.teacher,r.student,r.set_id,r.kind
    FROM course_runs r JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student
    WHERE r.id=$1 AND ${tutor?'r.teacher':'r.student'}=$2 AND ${accepted} AND r.status='graded'
    AND r.kind IN ('diagnostic','quiz','section','mock')`,validId(id),user.id);
   const course=courses.get(base?.course_id);assert(course,404,noRun);
   const e=await enrolment(tx,base.student,base.course_id,!!b,base.teacher);
   if(!tutor)assert(canOpen(await accessFor(tx,e,base.set_id),base.kind),404,noRun);
   const r=await one(tx,`SELECT r.* FROM course_runs r WHERE r.id=$1 FOR ${b?'UPDATE':'SHARE'}`,id);
   const today=await teachingDate(tx),card=await packCard(tx,r);
   if(!b)return project(tx,user,r,e,course,card,today);
   const signature=digest(JSON.stringify([id,b]));
   const receipt=await one(tx,'SELECT signature,target_run FROM course_cycle_receipts WHERE actor=$1 AND request_id=$2',user.id,b.requestId);
   if(receipt){
     assert(receipt.signature===signature,409,'Этот запрос уже использован для другого действия.');
     return {ok:true,runId:receipt.target_run};
   }
   assert(b.version===r.version,409,conflict);
   if(b.action!=='launch'&&b.action!=='track')assert((b.cardVersion??0)===(card?.version||0),409,conflict);
   let runId=null;
   if(b.action==='track'){
     const prior=e.track_id?await one(tx,'SELECT track FROM course_track_decisions WHERE id=$1',e.track_id):null;
     const rec=recommendRoute(r,course,prior?.track);
     await decide(tx,r,e,b,rec,await planned(tx,r,course,today),course);
   }else if(b.action==='plan')await savePlan(tx,r,card,course,b,today);
   else{
     assert(card,404,'Карточка разбора ещё не создана.');
     if(b.action==='repeat')await repeat(tx,r,card,course,b,today);
     if(b.action==='reflect'){
       const text=word(b.reflection,1200);
       assert(text,422,'Запиши, что проверишь при следующем решении.');
       await tx.query(`UPDATE course_recovery_cards SET reflection=$2,version=version+1,edited_at=clock_timestamp()
        WHERE source_run=$1`,[id,text]);
     }
     if(b.action==='launch')runId=await launch(tx,r,card,course,b,today,e);
   }
   await tx.query(`INSERT INTO course_cycle_receipts(actor,request_id,signature,source_run,target_run)
     VALUES($1,$2,$3,$4,$5)`,[user.id,b.requestId,signature,id,runId]);
   return {ok:true,runId};
 });
}

// Both the journal and the daily dashboard use the same permission predicate
// and projection. No answer, key, teacher-only rationale or photo is selected.
async function overview(db,user,ids,student=null){
 const tutor=roleIsTeacher(user);
 const rows=await many(db,`SELECT r.course_id AS "courseId",r.student AS "studentId",a.display_name AS learner,r.id AS "runId",
   r.title,r.kind,r.submitted_at AS "submittedAt",r.score,r.possible,
   c.priorities,c.recheck_date::text AS "recheckDate",c.source_run IS NOT NULL AS "planned",
   track.track,track.source_run AS "decisionId",basis.submitted_at AS "decisionAt",
   CASE WHEN track.source_run=r.id AND r.version<>track.assessed_version
     THEN track.assessed_points IS DISTINCT FROM jsonb_path_query_array(r.evidence,'$[*].points')
     ELSE false END AS regraded,
   q.id AS "drillId",q.phase,q.target_date::text AS "day",q.skill_title AS "skill",q.skill_id AS "skillId",
   q.source_task AS "original",q.round_no AS "round",target.status AS "result",
   CASE WHEN target.status='graded' AND target.score=target.possible
       AND NOT coalesce((target.evidence->0->>'help')::boolean,false)
       AND NOT EXISTS (SELECT 1 FROM course_runs prior
         WHERE prior.student=target.student AND prior.teacher=target.teacher AND prior.course_id=target.course_id
         AND prior.id<>target.id AND prior.submitted_at<=target.submitted_at
         AND EXISTS (SELECT 1 FROM jsonb_array_elements(prior.evidence) entry
            WHERE entry->>'hash'=q.condition_hash AND (entry->>'skipped'='false' OR prior.released AND prior.reviewed_at<=target.submitted_at)))
      THEN true ELSE false END AS clean, coalesce(tr.active,true) AS accessible
   FROM course_runs r
   JOIN course_enrolments e ON (e.teacher,e.student,e.course_id)=(r.teacher,r.student,r.course_id)
   JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student
   JOIN accounts a ON a.id=r.student AND a.enabled AND a.claimed
   LEFT JOIN course_assignments ca ON (ca.teacher,ca.student,ca.course_id,ca.set_id)=(r.teacher,r.student,r.course_id,r.set_id)
   LEFT JOIN course_track_decisions track ON track.id=e.track_id
   LEFT JOIN course_runs basis ON basis.id=track.source_run
   LEFT JOIN course_recovery_cards c ON c.source_run=r.id
   LEFT JOIN course_recovery_tasks q ON q.source_run=r.id
   LEFT JOIN course_assignments tr ON (tr.teacher,tr.student,tr.course_id,tr.set_id)=(r.teacher,r.student,r.course_id,q.set_id)
   LEFT JOIN course_runs target ON target.id=q.target_run
   WHERE ${tutor?'r.teacher':'r.student'}=$1 AND e.active AND ${accepted}
   AND r.status='graded' AND r.kind IN ('mock','section','diagnostic','quiz')
   AND r.course_id=ANY($2::text[]) AND ($3::uuid IS NULL OR r.student=$3)
   ${tutor?'':"AND COALESCE(ca.active, r.kind='diagnostic')"}
   ORDER BY r.submitted_at DESC,r.id,q.target_date,q.round_no`,user.id,ids,student);
 const byRun=new Map(),latest=new Set();
 for(const x of rows){
   const key=x.studentId+':'+x.courseId;
   if(!byRun.has(x.runId)){
     const unresolved=tutor&&!latest.has(key)&&(!x.decisionAt||+x.decisionAt<+x.submittedAt||x.regraded);
     byRun.set(x.runId,{
       courseId:x.courseId,studentId:x.studentId,learner:x.learner,runId:x.runId,title:x.title,kind:x.kind,
       score:x.score,possible:x.possible,submittedAt:x.submittedAt,track:x.track,
       unresolved,planned:x.planned,recheckDate:x.recheckDate,
       priorities:(x.priorities||[]).map(p=>({title:p.title,skillId:p.skillId,number:p.number,cause:p.cause,loss:p.loss})),
       steps:[],latestTargets:new Map()
     });
     latest.add(key);
   }
   if(!x.drillId||!x.accessible)continue;
   const record=byRun.get(x.runId);
   if(x.phase==='retest')record.latestTargets.set(x.original,{day:x.day,clean:x.clean,result:x.result});
   if(!x.result||x.result==='active')record.steps.push({phase:x.phase,day:x.day,skill:x.skill,inProgress:x.result==='active'});
 }
 return [...byRun.values()].map(({latestTargets,...record})=>{
   const list=[...latestTargets.values()];
   const closed=list.filter(x=>x.clean).length;
   const retry=list.filter(x=>x.result==='graded'&&!x.clean).length;
   return {...record,closed,retry,scheduled:list.length};
 });
}

export async function cycleToday(db,user,ids=['oge','base','profile']){
 const tutor=roleIsTeacher(user),result=[];
 const list=await overview(db,user,ids instanceof Map?[...ids.keys()]:ids);
 for(const x of list){
   const add=(kind,title,date=null)=>result.push({courseId:x.courseId,studentId:x.studentId,learner:x.learner,runId:x.runId,
     kind,title,dueAt:date?due(date):null,href:'#courses/'+x.courseId+'/run/'+x.runId});
   if(tutor){
     if(x.planned&&!x.priorities.length&&x.score<x.possible)add('protocol','Подобрать отработку · '+x.title);
     else if(!x.planned&&x.kind==='mock')add('protocol','Разобрать пробник · '+x.title);
     else if(x.unresolved)add('track',x.track?'Пересмотреть маршрут · '+x.title:'Выбрать маршрут · '+x.title);
     if(x.retry)add('retest','Ещё одно условие · '+x.title);
     if(x.priorities.length&&!x.scheduled)add('retest','Назначить повтор · '+x.title,x.recheckDate);
   }else{
     for(const step of x.steps)if(!step.inProgress)add(step.phase,
       (step.phase==='repair'?'Работа над ошибкой':'Повторный контроль')+' · '+step.skill,step.day);
   }
 }
 return result.sort((a,b)=>(a.dueAt||'9999').localeCompare(b.dueAt||'9999'));
}

/** Audited programmes §2.5. Count pupils, not mistakes. A missed answer,
 * a correct regrade or an unconfirmed guess about a cause is never a vote.
 * Assessments are kept separate: unlike forms must not pad a denominator.
 * Only counts and action names leave this function, never individual IDs. */
export function groupSignals(course,rows){
 const include={oge:['K','A','R'],base:['K','A','R','M'],profile:['K','A']}[course.id]||[];
 const map=new Map();
 for(const r of rows){
   if(r.enrolled<2)continue;
   for(const q of r.evidence){
     if(q.skipped||!Number.isInteger(q.points))continue;
     for(const id of q.skillIds){
       const skill=course.skills.get(id);if(!skill)continue;
       const key=[r.group_id,r.set_id,id].join(':');
       if(!map.has(key))map.set(key,{group:r.name,paper:r.title,enrolled:r.enrolled,
         skillId:id,skill:skill.title,at:r.submitted_at,observed:new Set(),marked:new Set()});
       const s=map.get(key);
       s.observed.add(r.student);
       if(+new Date(s.at)<+new Date(r.submitted_at))s.at=r.submitted_at;
       if(q.points<q.max&&r.priorities?.some(p=>p.taskId===q.taskId&&p.skillId===id&&include.includes(p.cause)))
         s.marked.add(r.student);
     }
   }
 }
 return [...map.values()].filter(s=>s.marked.size).map(({observed,marked,...s})=>{
   const checked=observed.size,hits=marked.size,threshold=Math.ceil(2*checked/5);
   const action=4*checked<3*s.enrolled?'probe':hits>=threshold?'group':hits>=2?'pair':'one';
   return {...s,checked,hits,threshold,action};
 }).sort((a,b)=>+new Date(b.at)-+new Date(a.at)||b.hits-a.hits||a.skill.localeCompare(b.skill,'ru'));
}

async function groupOverview(db,user,course){
 const rows=await many(db,`WITH classroom AS (
   SELECT m.group_id,g.name,m.student,count(*) OVER (PARTITION BY m.group_id)::integer AS enrolled
   FROM teaching_groups g JOIN memberships m ON m.group_id=g.id AND m.left_at IS NULL
   JOIN accounts a ON a.id=m.student AND a.enabled AND a.claimed
   JOIN invitations i ON i.teacher=g.teacher AND i.student=m.student
   JOIN course_enrolments e ON e.teacher=g.teacher AND e.student=m.student AND e.course_id=$2 AND e.active
   WHERE g.teacher=$1 AND ${accepted}
 )
 SELECT c.*,r.set_id,r.title,r.submitted_at,r.evidence,p.priorities
 FROM classroom c JOIN course_runs r ON r.student=c.student AND r.teacher=$1 AND r.course_id=$2
 LEFT JOIN course_recovery_cards p ON p.source_run=r.id
 WHERE r.status='graded' AND r.kind IN ('diagnostic','quiz','section','mock')
 AND EXISTS (SELECT 1 FROM course_runs x JOIN course_recovery_cards y ON y.source_run=x.id
     WHERE x.teacher=$1 AND x.course_id=$2 AND x.set_id=r.set_id AND y.priorities<>'[]'::jsonb)`,
   user.id,course.id);
 return groupSignals(course,rows);
}

export async function cycleJournal(db,user,course,student=null){
 if(student){requireRole(user,'teacher');validId(student)}
 const entries=await overview(db,user,[course.id],student);
 const summary=roleIsTeacher(user)&&!student?{groups:await groupOverview(db,user,course)}:{};
 return {today:dayOf(Date.now()),entries,...summary};
}
