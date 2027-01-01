/**
 * Independent release checks. Use the same shipped math renderer, answer
 * comparison, evidence rules and question fingerprint as a real learner.
 * A reachable status is a constructive example, not a prediction of learning.
 */
import test from 'node:test';
import {strict as A} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {prepareCourse,accepts,publicTask,controlled,byDefault,supportedCourses} from '../server/courses-catalog.mjs';
import {courseLearning} from '../server/courses-skills.mjs';
import {rich,inline,figure} from '../public/courses-text.js';

const textKey=s=>s.normalize('NFC').replaceAll('−','-').replace(/\s+/gu,'');
const asDiagnostic=x=>x.length?x.join(', '):'нет';

// Practice can be taken as individual drills. Homework, diagnostic papers and
// assessments are submitted as a whole; two tasks in one paper are not two days.
function witness(course,skill,sets){
 const pool=new Map();
 for(const set of sets){
  for(const id of set.taskIds){
   const q=course.tasks.get(id),hash=course.hashes.get(id);
   if(!q.skillIds.includes(skill)||pool.has(hash))continue;
   pool.set(hash,{q,hash,setId:set.id,slot:set.kind==='practice'?set.id+'/'+id:set.id});
  }
 }
 for(const written of [true,false]){
  const list=[...pool.values()].filter(r=>(r.q.type==='written')===written);
  if(list.length<(written?2:4))continue;
  // The final transfer must be from a family absent from the previous
  // three observations. Reserve it first, rather than greedily consuming it.
  for(const last of list){
   const prior=list.filter(r=>r.q.familyId!==last.q.familyId&&r.slot!==last.slot);
   if(written){if(prior.length)return [prior[0],last];continue}
   if(prior.length<3)continue;
   const selected=[],slots=new Set();
   for(const c of prior){
    if(slots.size===3)break;
    if(!slots.has(c.slot)){selected.push(c);slots.add(c.slot)}
   }
   if(slots.size<2)continue;
   if(selected.length===2)selected.push(prior.find(r=>!selected.includes(r)));
   return [...selected,last];
  }
 }
 return null;
}
function simulate(course,skill,proof,assisted=false){
 const work=new Map();
 const gaps=new Set(proof.map(r=>r.slot)).size===3?[0,2,6]:[0,2,3,6];
 for(const {q,hash,slot,setId} of proof){
  if(!work.has(slot)){
   const index=work.size,when=new Date(Date.UTC(2027,0,10+gaps[index],11));
   work.set(slot,{id:slot,set_id:setId,submitted_at:when,status:'graded',released:true,
     drill_id:slot===setId?'':q.id,evidence:[]});
  }
  work.get(slot).evidence.push({hash,taskId:q.id,skillIds:q.skillIds,familyId:q.familyId,
   written:q.type==='written',points:q.points,max:q.points,skipped:false,help:assisted});
 }
 return courseLearning(course,[...work.values()],[],[...course.sets.keys()],'2027-01-21').skills.find(s=>s.id===skill);
}

// Unlike the constructive witness above, this replay only picks what the
// production recommender actually offers a pupil. It must not get stuck even
// if the diagnostic was skipped or completely unsuccessful. A full grade for
// a written exercise here simulates a teacher's approval, never auto-marking.
function replay(course,scenario,flag){
 const available=[...course.groups.values()].filter(s=>byDefault(s.kind)).map(s=>s.id);
 const diagnostic=[...course.sets.values()].find(s=>s.kind==='diagnostic');
 const evidence=(q,ok=true)=>({taskId:q.id,skillIds:q.skillIds,hash:course.hashes.get(q.id),familyId:q.familyId,
   written:q.type==='written',points:ok?q.points:0,max:q.points,skipped:false,help:false});
 const date=(day,t=0)=>new Date(Date.UTC(2027,0,9+day,11,t));
 const rows=[];
 if(scenario!=='none'){
  if(!diagnostic){flag('нет входной диагностики');return}
  rows.push({id:'diag',set_id:diagnostic.id,submitted_at:date(0),status:'graded',released:true,kind:'diagnostic',drill_id:'',
    evidence:diagnostic.taskIds.map((tid,j)=>evidence(course.tasks.get(tid),scenario==='correct'||scenario==='half'&&j%2===0))});
 }
 let state;
 const seen=new Set(rows.flatMap(r=>r.evidence.map(e=>e.hash)));
 for(let day=0;day<=147;day++){
  state=courseLearning(course,rows,[],available,date(day).toISOString().slice(0,10));
  if(state.progress.confirmed===course.skills.size)return;
  for(const [j,r] of state.recommendations.slice(0,2).entries()){
   const q=course.tasks.get(r.taskId),sig=course.hashes.get(q?.id),s=course.sets.get(r.setId);
   if(!q||s?.kind!=='practice'||!s.taskIds.includes(q.id)||!q.skillIds.includes(r.skillId)
      ||!state.skills.find(skill=>skill.id===r.skillId)?.available||seen.has(sig)){
    flag(r.taskId+': ошибочная рекомендация или повтор известной задачи');return;
   }
   seen.add(sig);
   rows.push({id:'drill-'+day+'-'+j,set_id:s.id,submitted_at:date(day,j+1),status:'graded',released:true,
    kind:s.kind,drill_id:q.id,evidence:[evidence(q)]});
  }
 }
 flag('по рекомендациям не подтверждены навыки ('+scenario+'): '+
  asDiagnostic(state.skills.filter(s=>s.status!=='confirmed').map(s=>s.id)));
}

function checkCourse(source,t){
 const course=prepareCourse(source),id=course.id;
 const issues=[],flag=message=>issues.push(id+'/'+message);
 let mathCount=0,automatic=0,keys=0,graphs=0,tables=0;
 const scan=(text,label,render=rich)=>{
  if(!text)return;
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))flag(label+': управляющие символы');
  const html=render(text);
  mathCount+=(html.match(/class="co-math(?: |")/g)||[]).length;
  if(html.includes('class="co-raw-math"')||html.includes('class="katex-error"'))flag(label+': ошибка отображения KaTeX');
  // After removing rendered formulas, a delimiter in plain prose indicates
  // a split inline span or a missing delimiter in the original material.
  const plain=html.replace(/<math\b[\s\S]*?<\/math>/g,'').replace(/<[^>]+>/g,'');
  if(/\\[()[\]]|\$/.test(plain))flag(label+': непарный разделитель формулы');
  for(const [,table] of html.matchAll(/<table>([\s\S]*?)<\/table>/g)){
   tables++;
   const cells=[...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([,row])=>
    (row.match(/<t[hd]\b/g)||[]).length);
   if(cells.length<2||new Set(cells).size!==1||!cells[0])flag(label+': неверное количество ячеек в таблице');
  }
 };
 scan(course.intro.description,'description');
 for(const week of course.weeks)scan(week.summary,'week-'+week.number+'/summary');
 for(const s of course.skills.values())scan(s.description,s.id+'/description');
 const practice=[],open=[],all=[],revealed=new Set(),locked=new Map();
 for(const set of course.sets.values()){
  scan(set.description,set.id+'/description');scan(set.instructions,set.id+'/instructions');
  (set.kind==='practice'?practice:byDefault(set.kind)?open:all).push(set);
  for(const tid of set.taskIds){
   const hash=course.hashes.get(tid);
   if(!controlled(set.kind))revealed.add(hash);
   else locked.set(hash,tid);
  }
 }
 for(const [hash,tid] of locked)if(revealed.has(hash))flag(tid+': контрольное условие уже доступно в обычной практике или ДЗ');
 const exercises=new Set();
 for(const lesson of course.lessons.values()){
  scan(lesson.theory,lesson.id+'/theory');scan(lesson.summary,lesson.id+'/summary');
  lesson.examples.forEach((v,i)=>{
   scan(v.prompt,lesson.id+'/example-'+i);scan(v.solution,lesson.id+'/example-solution-'+i);
   exercises.add(textKey(v.prompt));
  });
  lesson.pitfalls.forEach((v,i)=>scan(v,lesson.id+'/pitfall-'+i));
 }
 for(const q of course.tasks.values()){
  const label=q.id;
  scan(q.prompt,label+'/prompt');scan(q.solution,label+'/solution');scan(q.hint,label+'/hint');
  if(locked.has(course.hashes.get(q.id))&&!q.figure&&exercises.has(textKey(q.prompt)))flag(label+': условие контрольной разобрано в теории');
  for(const k of ['answers','solution','rubric','hint']){
   if(Object.hasOwn(publicTask(q,true),k))flag(label+': поле '+k+' у ученика до проверки');
  }
  if(q.figure){
   graphs++;
   const f=q.figure,html=figure(f);
   if(!['bar','line'].includes(f.kind)||!f.title||!f.series.length||f.series.some(
    s=>!s.label||!s.points.length||s.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))
    ||!html.includes('<svg')||!html.includes('<details')||/NaN|Infinity|undefined/.test(html))flag(label+': неполные данные графика');
   // A skewed grid makes perpendicular vectors look oblique. Check rendered
   // point coordinates, not only the presence of the <svg> element.
   if(/^(grid-|chart-|line-two-points$)/.test(q.familyId)){
    const unit=Number(html.match(/data-square-grid="(\d+)"/)?.[1]);
    const dots=[...html.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map(([,x,y])=>[Number(x),Number(y)]);
    const xy=f.series.flatMap(s=>s.points);
    if(!(unit>0)||dots.length!==xy.length||xy.some((p,i)=>
      dots[i][0]-dots[0][0]!==unit*(p.x-xy[0].x)||dots[i][1]-dots[0][1]!==unit*(xy[0].y-p.y)))
      flag(label+': по осям координат разные масштабы');
   }
  }
  if(q.type==='written'){
   q.rubric.forEach(v=>scan(v.description,label+'/rubric-'+v.points,inline));
   if(accepts(q,'1',true))flag(label+': письменная работа не должна проверяться автоматически');
  }else{
   automatic++;
   if(accepts(q,'')||accepts(q,'  '))flag(label+': принят пустой ответ');
   for(const key of q.answers){
    keys++;
    if(!accepts(q,key))flag(label+': авторский ответ не принимается в экзаменационном режиме');
    if(q.type==='numeric'){
     if(!accepts(q,key.replace('.',',').replace('-','−')))flag(label+': запятая и русский минус');
     if(!accepts(q,key.replace(',','.')))flag(label+': десятичная точка');
    }
    if(q.type==='digits'){
     const reverse=[...key].reverse().join('');
     const valid=q.unorderedDigits===true||q.answers.includes(reverse);
     if(accepts(q,reverse)!==valid)flag(label+': неверный порядок цифр');
    }
   }
  }
 }
 const withoutDrills=[],needsTeacher=[],impossible=[];
 for(const skill of course.skills.keys()){
  let proof=witness(course,skill,practice);
  if(!proof){
   withoutDrills.push(skill);
   proof=witness(course,skill,practice.concat(open));
  }
  if(!proof){
   needsTeacher.push(skill);
   proof=witness(course,skill,practice.concat(open,all));
  }
  if(!proof){impossible.push(skill);continue}
  if(simulate(course,skill,proof).status!=='confirmed')flag(skill+': не подтвердился при независимом решении');
  if(simulate(course,skill,proof,true).status==='confirmed')flag(skill+': подсказки ошибочно засчитаны');
 }
 if(impossible.length)flag('невозможно подтвердить: '+asDiagnostic(impossible));
 for(const scenario of ['none','correct','error','half'])replay(course,scenario,flag);
 t.diagnostic(id+': '+automatic+' задач с автопроверкой, '+keys+' ключей, '+mathCount+' формул KaTeX, '+graphs+' графиков, '+tables+' таблиц; достижимы навыки '+(course.skills.size-impossible.length)+'/'+course.skills.size);
 if(withoutDrills.length)t.diagnostic(id+': зачёт требует работ вне отдельных тренировок: '+asDiagnostic(withoutDrills));
 if(needsTeacher.length)t.diagnostic(id+': зачёт требует выдачи теста учителем: '+asDiagnostic(needsTeacher));
 A.equal(issues.length,0,issues.slice(0,40).join('\n'));
}

test('Выпуск: отображение условий, все ключи автопроверки и достижимость подтверждения каждого навыка',{timeout:180000},async t=>{
 // Shipped UMD library in a Node ESM context. No browser, network or remote code.
 const oldSelf=globalThis.self,oldWindow=globalThis.window;
 try{
  globalThis.self={};
  await import('../public/vendor/katex/katex.min.js');
  globalThis.window={katex:self.katex};
  A.match(rich('$x^2+1$'),/class="katex"/);
  for(const id of supportedCourses){
   let source;
   try{source=JSON.parse(await readFile(new URL('../content/'+id+'/course.json',import.meta.url),'utf8'))}
   catch(e){
    if(e.code!=='ENOENT'||process.env.COURSES_REQUIRED==='1')throw e;
    await t.test(id,{skip:'Ещё нет исходного файла курса'},()=>{});continue;
   }
   await t.test(id,sub=>checkCourse(source,sub));
  }
 }finally{globalThis.self=oldSelf;globalThis.window=oldWindow}
});
