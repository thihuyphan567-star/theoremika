// Deterministic learning rules, independent of HTTP and database concerns.
// Calendar days are Moscow civil dates, never "now plus 72 hours".
import {assert,digest} from './common.mjs';

export const skillBook=[
 {id:'coordinates',title:'Читаю координаты',description:'Нахожу x и y, учитываю направление осей и цену деления.',prerequisites:[]},
 {id:'slope',title:'Нахожу наклон k',description:'Делю изменение y на изменение x, сохраняя порядок вычитания.',prerequisites:['coordinates']},
 {id:'intercept',title:'Нахожу свободный член b',description:'Восстанавливаю b по точке и известному k или по значению при x = 0.',prerequisites:['coordinates']}
];
export const validSkill=id=>{assert(skillBook.some(n=>n.id===id),422,'Выбери действие на карте знаний.');return id};
export const taskSkill=(id,title)=>{
 if(id!==undefined&&id!==null&&id!=='')return validSkill(id);
 const tag=title.trim().toLowerCase().replace(/ё/g,'е');
 const names=new Map([
  ['координаты','coordinates'],['координаты точки','coordinates'],['читаю координаты','coordinates'],
  ['наклон прямой','slope'],['наклон','slope'],['нахожу наклон k','slope'],['угловой коэффициент','slope'],
  ['свободный член','intercept'],['нахожу свободный член b','intercept'],['нахожу b','intercept']
 ]);
 return names.get(tag)??null;
};
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayOf=time=>calendar.format(new Date(time));
export const plus=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const identity=prompt=>digest(prompt.normalize('NFKC').toLowerCase().replaceAll('−','-').replace(/\s/g,''));
const cleanFamily=id=>(id||'general').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const eligible=status=>status==='independent'||status==='confirmed';
const lessons=(a,b)=>a.day.localeCompare(b.day)||Date.parse(a.at)-Date.parse(b.at)||a.attempt_id.localeCompare(b.attempt_id);

export function classify(rows){
 const seen=new Set(),facts=[];
 for(const raw of rows){
  const r={...raw,day:dayOf(raw.at)};
  const id=r.skill_id+identity(r.prompt);
  const known=seen.has(id);seen.add(id);
  let kind,reason;
  if(r.voided){kind='void';reason='Не учитывается: '+r.void_reason}
  else if(r.decision==='clarify'){
   // An open teacher question can mean an unreadable photograph. Never
   // turn a request for clarification into a mathematical diagnosis.
   kind=r.automatic?'mistake':'assisted';
   reason=r.automatic?'Ответ не совпал с ключом.':'Преподаватель попросил уточнение. Это не зачёт и не диагноз ошибки.';
  }else if(r.ordinal>1){kind='assisted';reason='Исправление после проверки не считается независимым решением.'}
  else if(r.used_help){kind='assisted';reason='До отправки открывалась содержательная подсказка.'}
  else if(known){kind='assisted';reason='Это условие уже встречалось. Нужен свежий пример.'}
  else if(r.type==='choice'){kind='assisted';reason='Один выбор из списка не доказывает самостоятельное решение.'}
  else{kind='independent';reason='Первая попытка принята без подсказки.'}
  facts.push({work_id:r.work_id,attempt_id:r.attempt_id,title:r.title,skill_id:r.skill_id,family:cleanFamily(r.family_id),
   day:r.day,at:r.at,kind,reason,revision:r.revision,automatic:r.automatic,accepted:r.decision==='accepted',corrected:r.ordinal>1});
 }
 return facts.sort(lessons);
}
const reviewIntervals=[7,21,60];
export function deriveSkill(def,evidence,asOf){
 let status='empty',since=null,stage=0,recheck=false,next=null,confirmedAt=null;
 const successes=[],failures=new Set();
 for(const ev of evidence){
  if(ev.kind==='void')continue;
  if(ev.kind!=='independent'){
   if(status==='empty')status='learning';
   if(ev.kind==='mistake')failures.add(ev.family);
   recheck=eligible(status);
   next=plus(ev.day,1);
   continue;
  }
  failures.clear();
  // A free-form label without an explicit method is not proof of transfer.
  const first=successes.find(prev=>prev.family!=='general'&&ev.family!=='general'&&prev.family!==ev.family&&
    plus(prev.day,3)<=ev.day&&prev.work_id!==ev.work_id);
  if(status==='confirmed'){
   // Only a successful scheduled return advances the 7 → 21 → 60 ladder.
   if(ev.day>=plus(since,reviewIntervals[stage])){
    since=ev.day;
    stage=Math.min(stage+1,reviewIntervals.length-1);
   }
   next=plus(since,reviewIntervals[stage]);
   if(recheck&&ev.day>=next)next=plus(ev.day,reviewIntervals[stage]);
  }else if(first){
   status='confirmed';since=ev.day;confirmedAt=ev.day;next=plus(ev.day,7);
  }else{
   status='independent';next=plus(successes[0]?.day||ev.day,3);
  }
  recheck=false;
  successes.push(ev);
 }
 const freshness=!next?'none':next>asOf?'fresh':next===asOf?'due':'overdue';
 let reason={
  empty:'Нет проверенных решений. Начни с короткой задачи.',
  learning:'После разбора реши другой пример без подсказки.',
  independent:'Есть первое самостоятельное решение. Для подтверждения нужен другой способ через три дня или позже.',
  confirmed:'Два самостоятельных решения из разных семейств с интервалом не меньше трёх дней.'
 }[status];
 if(recheck)reason='Предыдущий результат сохранён. После разбора стоит перепроверить действие.';
 if(failures.size>=2)reason='Есть расхождения в двух разных семействах. Попроси преподавателя разобрать решения.';
 return {...def,status,freshness,next_date:next,reason,available:true,need_help:failures.size>=2,recheck,
   confirmed_at:confirmedAt,remaining:0,evidence:[...evidence].reverse()};
}

export function selectCandidate(skill,candidates,challenge=false){
 const history=skill.evidence.filter(e=>e.kind!=='void');
 const successful=history.filter(e=>e.kind==='independent');
 const last=history[0];
 const anchor=successful.at(-1);
 const score=q=>{
  const fam=cleanFamily(q.item.familyId);
  let score=0;
  if(skill.status==='independent'&&fam===anchor?.family)score+=1000;
  if(fam===last?.family)score+=100;
  score+=history.filter(e=>e.family===fam).length*10;
  return score;
 };
 return candidates.filter(q=>q.item.skill_id===skill.id&&Boolean(q.item.challenge)===challenge)
  .sort((a,b)=>score(a)-score(b)||a.external_id.localeCompare(b.external_id)||a.version.localeCompare(b.version))[0];
}
function recommendation(skill,candidate,open,due){
 let reason=due?'Пришло время проверить навык на свежем примере.':'Новая тема: создай первое самостоятельное решение.';
 const last=skill.evidence.find(e=>e.kind!=='void');
 if(open)reason='Это упражнение уже открыто. Продолжи с сохранённого места.';
 else if(last?.kind==='assisted'||last?.kind==='mistake')reason='После разбора попробуй другой пример без подсказки.';
 else if(skill.id==='slope'&&last?.family==='two-points'&&candidate?.item.familyId==='rate-table')
   reason='В прошлый раз ты нашёл наклон по двум точкам. Проверь себя на таблице.';
 else if(skill.status==='independent')reason='В прошлый раз получилось самостоятельно. Попробуй другой способ.';
 return {skill_id:skill.id,title:open?.title||candidate.item.title,minutes:open?.minutes||candidate.item.minutes,
   work_id:open?.id||null,reason,due};
}
export function learningState({rows=[],works=[],bank=[],delays=[],asOf}){
 const facts=classify(rows),skills=[];
 const used=new Set(works.map(w=>identity(w.prompt)));
 const usedSource=new Set(works.filter(w=>w.itemKey).map(w=>w.itemKey));
 const fresh=bank.filter(q=>!used.has(identity(q.item.prompt))&&!usedSource.has(q.itemKey));
 const choices=new Map(),recommendations=[],achievements=[];
 let xp=0;
 for(const def of skillBook){
  const skill=deriveSkill(def,facts.filter(e=>e.skill_id===def.id),asOf),id=def.id;
  skill.available=def.prerequisites.every(required=>eligible(skills.find(s=>s.id===required)?.status));
  const all=works.filter(w=>w.skill_id===id&&!w.voided);
  const pending=all.some(w=>w.status==='pending');
  const current=all.find(w=>w.practice&&w.status==='issued'&&!w.challenge);
  const challenge=all.find(w=>w.challenge&&['issued','clarify'].includes(w.status));
  const homework=all.some(w=>!w.practice&&['issued','clarify'].includes(w.status));
  const viable=fresh.filter(q=>q.item.skill_id===id);
  const first=selectCandidate(skill,viable),star=selectCandidate(skill,viable,true);
  choices.set(id,{current,challenge,candidate:first,star,pending});
  skill.pending=pending;
  skill.open_id=current?.id||null;
  skill.remaining=new Set(viable.filter(q=>!q.item.challenge).map(q=>identity(q.item.prompt))).size;
  skill.challenge=challenge||star?{title:challenge?.title||star.item.title,minutes:challenge?.minutes||star.item.minutes,work_id:challenge?.id||null}:null;
  skill.postponed=delays.some(d=>d.skill_id===id&&d.resume_on>asOf);
  if(!skill.available&&skill.status==='empty')skill.reason='Сначала попробуй читать координаты. Можно сразу решить диагностическую задачу.';
  if(pending)skill.reason='Преподаватель ещё проверяет работу. Ожидание не считается ошибкой.';
  const due=['due','overdue'].includes(skill.freshness);
  const successfulFamilies=new Set(skill.evidence.filter(e=>e.kind==='independent'&&e.family!=='general').map(e=>e.family));
  const hasAlternative=viable.some(q=>!q.item.challenge&&q.item.familyId&&cleanFamily(q.item.familyId)!=='general'&&
    [...successfulFamilies].some(previous=>previous!==cleanFamily(q.item.familyId)));
  skill.need_material=!current&&!homework&&!pending&&(!first||(skill.status==='independent'&&successfulFamilies.size>0&&!hasAlternative));
  if(skill.available&&!skill.need_material&&!pending&&!homework&&!skill.postponed&&(current||first)&&(current||due||skill.status==='empty'))
   recommendations.push(recommendation(skill,first,current,due));
  const families=new Set(skill.evidence.filter(e=>e.kind==='independent').map(e=>e.family));
  xp+=families.size*10;
  if(skill.status==='confirmed')xp+=20;
  const assisted=skill.evidence.some(e=>e.kind==='assisted'&&e.accepted&&e.corrected);
  if(assisted)xp+=5;
  skills.push(skill);
 }
 if(facts.some(e=>e.kind==='independent'))achievements.push('Первое самостоятельное решение');
 if(skills.some(s=>s.status==='confirmed'))achievements.push('Другой способ');
 if(skills.some(s=>s.evidence.some(e=>e.kind==='independent'&&s.evidence.some(old=>old.day<e.day&&['mistake','assisted'].includes(old.kind)))))achievements.push('Возвращение');
 if(skills.every(s=>s.status==='confirmed'))achievements.push('Три опоры');
 const dueBy=id=>skills.find(s=>s.id===id).next_date||'9999-12-31';
 recommendations.sort((a,b)=>Number(b.due)-Number(a.due)||dueBy(a.skill_id).localeCompare(dueBy(b.skill_id)));
 const usedToday=works.filter(w=>w.practice&&!w.challenge&&dayOf(w.issued_at)===asOf);
 let spent=usedToday.reduce((sum,w)=>sum+w.minutes,0);
 const taken=new Set(usedToday.map(w=>w.skill_id));
 const selected=recommendations.filter(row=>{
  if(row.work_id&&taken.has(row.skill_id))return true;
  if(spent+row.minutes>10||taken.size>=2||taken.has(row.skill_id))return false;
  spent+=row.minutes;taken.add(row.skill_id);return true;
 }).slice(0,2);
 return {profile:{skills,recommendations:selected,xp,level:1+Math.floor(xp/50),achievements,as_of:asOf,
  rule:'actions-v1',calendar:'Europe/Moscow'},choices};
}
