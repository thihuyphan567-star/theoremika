/**
 * A course action and its evidence are distinct from an examination line.
 * Source: the three audited plans §5.1–5.3. Never count the same condition
 * twice or reward copying a published answer. Day boundaries are Moscow dates.
 */
import { dayOf, plus } from './learning-state.mjs';

export const blankProgress = () => ({ read:0, completed:0, confirmed:0, xp:0, level:1 });
const approved = s => s === 'confirmed' || s === 'independent';
const intervals = [7,21,60];

function skillStatus(events,today) {
  const clean = [], written = [], successful = new Set(), failures = new Set();
  let confirmed = false, stage = 0, nextDate = null, recheck = false, solved = 0;
  let lastConfirmed = null, diagnostic=null;
  for (const e of events) {
    if (e.kind === 'pending') continue;
    if (e.kind === 'skipped') {
      if (e.selfCheck==='?' || e.selfCheck==='В') {
        diagnostic=e.selfCheck;
        nextDate=plus(e.date,1);
      }
      continue;
    }
    if (e.kind === 'assisted') {
      // Retrying an exercise should not reset a mastered skill to zero, or
      // postpone its scheduled review because the learner saw the same task.
      if (!confirmed && !successful.size) nextDate = nextDate ?? plus(e.date,1);
      continue;
    }
    const ok = e.kind === 'independent';
    if (e.written) written.push(e);
    else clean.push(e);
    if (!ok) {
      if (e.selfCheck==='3') diagnostic='3';
      failures.add(e.familyId);
      nextDate = plus(e.date,1);
      recheck = confirmed;
      continue;
    }
    failures.clear();diagnostic=null;
    solved++;
    successful.add(e.familyId);
    if (confirmed) {
      if (e.date >= plus(lastConfirmed,intervals[stage])) {
        stage = Math.min(stage+1,intervals.length-1);
        lastConfirmed = e.date;
      }
      recheck = false;
      nextDate = plus(lastConfirmed,intervals[stage]);
      continue;
    }
    if (e.written) {
      // Credit the skill, never award a whole exam item on the strength of a step.
      confirmed = written.some(p=>p.kind==='independent' && p.date<e.date && p.familyId!==e.familyId);
      nextDate = plus(e.date,2);
    } else {
      const checks = clean.slice(-4);
      const successes = checks.filter(p=>p.kind==='independent');
      confirmed = checks.length===4 && successes.length>=3 &&
        new Set(checks.map(p=>p.date)).size>=3 && e.date>=plus(checks[0].date,5) &&
        checks.slice(0,-1).every(p=>p.familyId!==e.familyId);
      nextDate = checks.length>=3 ?
        [plus(e.date,1),plus(checks[0].date,5)].sort().at(-1) : plus(e.date,checks.length===1 ? 2 : 1);
    }
    if (confirmed) {
      lastConfirmed = e.date;
      nextDate = plus(e.date,7);
    }
  }
  const attempts = clean.length + written.length;
  const assisted = events.some(e=>e.kind === 'assisted');
  const pending = events.some(e=>e.kind === 'pending');
  const status = confirmed ? 'confirmed' : solved ? 'independent' : attempts||assisted ? 'learning' : 'empty';
  const freshness = !nextDate ? 'none' : nextDate>today ? 'fresh' : nextDate===today ? 'due' : 'overdue';
  let reason = {
    empty:'Нет независимых проверок. Начни с понятного примера.',
    learning:'Разбери первый трудный шаг и попробуй новое условие без подсказки.',
    independent:written.length && !clean.length ?
      'Покажи полное решение ещё раз: в другой день и на задаче другого типа.' :
      'Есть самостоятельное решение. Для зачёта нужны 3 из 4, включая перенос: не менее трёх дат и пяти дней от первого примера.',
    confirmed:'Навык подтверждён самостоятельной работой. Вернись к нему по плану повторений.'
  }[status];
  if (recheck) reason='Есть новая ошибка. Прошлый зачёт сохранён, но действие стоит перепроверить.';
  if (failures.size>=2) reason='Трудности в двух типах задач. Покажи преподавателю первую спорную строку.';
  if (pending && status==='empty') reason='Письменное решение ждёт оценки. Это не ошибка.';
  if (diagnostic==='3') reason='В диагностике была уверенность в неверном ответе. Вместе проверьте, где расходятся рассуждение и результат.';
  if (diagnostic==='?') reason='На диагностике не нашёлся первый шаг. Разберите, с чего начать новую похожую задачу.';
  if (diagnostic==='В') reason='На диагностике не хватило времени. Проверьте этот навык отдельно, без таймера.';
  return { status, freshness, nextDate, solved, attempts, reason, pending, recheck,diagnostic,
    needHelp:failures.size>=2||diagnostic==='?'||diagnostic==='3', xp:successful.size*10+(confirmed?20:0) };
}

// Spend the common examples first. If three observations and a transfer can
// be made with the remaining bank, preserve at least one family for transfer.
// A lesson containing e.g. A,A,A,B should suggest A,A,A,B, not A,B,A,A.
function choosePractice(pool,skill,prior,strict=false) {
  if (!pool.length) return undefined;
  if (skill.status==='confirmed') return pool.find(r=>!prior?.has(r.task.familyId))??pool[0];
  const recent=skill.evidence.filter(e=>e.kind==='independent'||e.kind==='mistake');
  const written=recent.filter(e=>e.written&&e.kind==='independent');
  const short=recent.filter(e=>!e.written).slice(0,3);
  const recentFamilies=new Set(short.map(e=>e.familyId));
  const paper=pool.filter(x=>x.task.type==='written');
  const quick=pool.filter(x=>x.task.type!=='written');
  if (written.length) {
    const next=paper.find(x=>written.some(e=>e.familyId!==x.task.familyId));
    if (next) return next;
  }
  const counts=new Map();
  for (const {task} of quick) counts.set(task.familyId,1+(counts.get(task.familyId)||0));
  const choices=[...counts].filter(([family,count])=>!recentFamilies.has(family)&&quick.length-count>=3-short.length);
  if (choices.length) {
    if (short.length===3) return quick.find(x=>!recentFamilies.has(x.task.familyId));
    const [transfer]=choices.sort((a,b)=>a[1]-b[1])[0];
    const before=quick.filter(x=>x.task.familyId!==transfer);
    const common=before.find(x=>recentFamilies.has(x.task.familyId));
    if (common) return common;
    return before.sort((a,b)=>counts.get(b.task.familyId)-counts.get(a.task.familyId))[0];
  }
  if (new Set(paper.map(x=>x.task.familyId)).size>=2) return paper[0];
  if (strict) return undefined;
  return pool.find(r=>!prior?.has(r.task.familyId))??pool[0];
}

export function courseAttention(state) {
  const {skills}=state.learning;
  const due=s=>s.freshness==='due'||s.freshness==='overdue';
  const attention=skills.filter(s=>s.needHelp||s.recheck)
    .sort((a,b)=>Number(b.needHelp)-Number(a.needHelp)||(a.nextDate||'').localeCompare(b.nextDate||''))
    .slice(0,2).map(s=>({skillId:s.id,reason:s.reason}));
  return {attention,countDue:skills.filter(due).length,pending:state.runs.filter(r=>r.status==='pending').length};
}

/** A run's evidence does not include condition text, answer keys or student answers. */
export function courseLearning(course,rows,readLessons,available,today=dayOf(Date.now()),seenHints=[]) {
  const history = new Map([...course.skills.keys()].map(k=>[k,[]]));
  const known = new Set(), correct = new Set(), done = new Set();
  const prior = new Map(), progress=blankProgress();
  progress.read = readLessons.length;
  const submitted = rows.filter(r=>r.submitted_at).sort((a,b)=>
    +new Date(a.submitted_at) - +new Date(b.submitted_at) || a.id.localeCompare(b.id));
  // Only after the teacher marks a full practice sheet can a skipped
  // question be read with its solution. A drill completed before that
  // release keeps its first independent observation.
  const publications = submitted.filter(r=>r.released).flatMap(r=>
    r.evidence.filter(item=>item.skipped).map(item=>({
      hash:item.hash,at:+new Date(r.reviewed_at||r.submitted_at)
    }))).sort((a,b)=>a.at-b.at);
  let published=0;
  for (const run of submitted) {
    while (published<publications.length && publications[published].at<=+new Date(run.submitted_at))
      known.add(publications[published++].hash);
    if (run.status==='graded' && !run.drill_id && course.sets.has(run.set_id)) done.add(run.set_id);
    for (const item of run.evidence) {
      const seen = known.has(item.hash);
      // A missed item is neither a failure nor evidence. After solution release
      // its exact condition is no longer an unseen test, even when skipped.
      if (!item.skipped) known.add(item.hash);
      if (item.points === item.max) correct.add(item.hash);
      const kind = item.skipped ? 'skipped' : item.points===null ? 'pending' :
        item.help || seen ? 'assisted' : item.points===item.max ? 'independent' : 'mistake';
      const evidence = {runId:run.id,taskId:item.taskId,date:dayOf(run.submitted_at),familyId:item.familyId,
        points:item.points,max:item.max,kind,written:item.written,selfCheck:item.selfCheck};
      for (const id of item.skillIds) {
        history.get(id)?.push(evidence);
        if (kind==='independent') {
          if (!prior.has(id)) prior.set(id,new Set());
          prior.get(id).add(item.familyId);
        }
      }
    }
  }
  for (;published<publications.length;published++) known.add(publications[published].hash);
  // Credit for older submissions was evaluated with the help available at
  // their submission time. Later hints only affect fresh item selection.
  for (const hash of seenHints) known.add(hash);
  progress.completed = done.size;
  const visible = new Set(available);
  const read=new Set(readLessons);
  const readSets=new Set();
  let frontier=1;
  for (const w of course.weeks) for(const lesson of w.lessons) {
    if (!read.has(lesson.id)) continue;
    frontier=Math.max(frontier,w.number);
    for (const id of lesson.setIds) readSets.add(id);
  }
  for (const r of rows) if (!r.drill_id) frontier=Math.max(frontier,course.groups.get(r.set_id)?.week||1);
  const firstDiagnostic=submitted.find(r=>!r.drill_id && course.groups.get(r.set_id)?.kind==='diagnostic');
  if (firstDiagnostic) {
    const elapsed=Date.parse(today)-Date.parse(dayOf(firstDiagnostic.submitted_at));
    frontier=Math.max(frontier,1+Math.floor(elapsed/604800000));
  }
  // Where a bank exists, a pupil following the weekly course should not be
  // shown questions from a future regular class merely because practice is open.
  const guided=course.practice.some(r=>r.standalone) && (read.size>0||rows.some(r=>!r.drill_id));
  const busy=new Set(rows.filter(r=>r.status==='active').flatMap(r=>
    r.drill_id?[r.drill_id]:course.groups.get(r.set_id)?.taskIds||[]));
  const related = new Map([...course.skills.keys()].map(id=>[id,[]]));
  for (const set of course.groups.values()) {
    if (visible.has(set.id)) for (const key of set.skillIds) related.get(key)?.push(set.id);
  }
  const skills = [...course.skills.values()].map(({id,title,strand,description,prerequisites})=>{
    const evidence = history.get(id);
    const state = skillStatus(evidence,today);
    progress.xp += state.xp;
    if (state.status==='confirmed') progress.confirmed++;
    return {id,title,strand,description,prerequisites,...state,available:true,
      setIds:related.get(id),evidence:[...evidence].reverse()};
  });
  const byId = new Map(skills.map(s=>[s.id,s]));
  const recommendations = [];
  for (const s of skills) {
    const missing = s.prerequisites.map(key=>byId.get(key)).filter(dep=>!approved(dep.status));
    s.available=missing.length===0;
    s.missing=missing.map(m=>m.id);
    if (missing.length && s.status==='empty') s.reason=(s.diagnostic?s.reason+' ':'')+
      'Сначала попробуй: '+missing.map(m=>m.title).join(', ')+'.';
    const distinct=new Map();
    for (const r of course.questionsBySkill.get(s.id)) {
      if (known.has(r.hash)||busy.has(r.task.id)||distinct.has(r.hash)||!r.setIds.some(id=>visible.has(id))) continue;
      distinct.set(r.hash,r);
    }
    const pool=[...distinct.values()];
    s.remaining=pool.length;
    const due = ['due','overdue'].includes(s.freshness);
    if (!s.available||s.pending||!pool.length||(!due && (s.status!=='empty'||s.nextDate))) continue;
    const previous=prior.get(s.id);
    const reserve=pool.filter(x=>x.standalone);
    const ready=reserve.filter(x=>x.week<=frontier);
    const taught=pool.filter(x=>x.standalone||x.week<frontier||x.setIds.some(id=>readSets.has(id)));
    const candidate=choosePractice(ready,s,previous,true)||choosePractice(reserve,s,previous,true)||
      choosePractice(taught,s,previous,true)||choosePractice(guided?taught:pool,s,previous);
    if (!candidate) continue;
    recommendations.push({skillId:s.id,taskId:candidate.task.id,setId:candidate.setIds.find(k=>visible.has(k)),
      reason: due ? 'Пора вернуться к навыку: '+s.title+'. '+s.reason : 'Открыт следующий шаг: '+s.title+'.'});
  }
  progress.level=1+Math.floor(progress.xp/50);
  recommendations.sort((a,b)=>(byId.get(a.skillId).nextDate||'9999-12-31').localeCompare(byId.get(b.skillId).nextDate||'9999-12-31'));
  const unique = new Set();
  const selected = recommendations.filter(r=>{
    if (unique.has(r.taskId)) return false;
    unique.add(r.taskId);
    return true;
  });
  return {skills,progress,recommendations:selected.slice(0,2),known,correct,prior};
}
