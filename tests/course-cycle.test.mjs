import test from 'node:test';
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {loadCourses} from '../server/courses-catalog.mjs';
import {recommendRoute,routeSets,cycleToday,cycleAction,groupSignals} from '../server/course-cycle.mjs';
import {plus, dayOf} from '../server/learning-state.mjs';

const packs=await loadCourses(true);
const fake=(course,scores)=>{
 const questions=course.sets.get('diagnostic').taskIds.map(k=>course.tasks.get(k));
 const points=scores.map(n=>n??0);
 const total=points.reduce((a,b)=>a+b,0);
 return {course_id:course.id,kind:'diagnostic',score:total,possible:questions.reduce((p,q)=>p+q.points,0),
   snapshot:{tasks:questions},grades:Object.fromEntries(questions.map((t,i)=>[t.id,{points:points[i]}])),
   evidence:questions.map((t,i)=>({taskId:t.id,skipped:scores[i]===null}))};
};
test('Маршруты: пороги трёх программ, геометрия, письменный допуск, пропущенный блок',()=>{
 const base=packs.get('base');
 for(const [scores,expected] of [
   [[1,1,1,1,0,0,0,0,0,0],'basic'],[[1,1,1,1,1,0,0,0,0,0],'regular'],
   [[1,1,1,1,1,1,1,1,0,0],'regular'],[[1,1,1,0,1,1,1,1,1,1],'regular'],
   [[1,1,1,1,1,1,1,0,1,0],'more']
 ])A.equal(recommendRoute(fake(base,scores),base).track,expected);
 A.equal(recommendRoute(fake(base,[1,1,1,1,1,1,1,1,null,null]),base).missing,true);
 A.match(recommendRoute(fake(base,[1,1,0,0,1,1,1,1,1,1]),base).advice,/таблице/);
 A.match(recommendRoute(fake(base,[1,1,1,1,1,1,1,1,0,0]),base).advice,/объём/);
 for(const id of ['oge','profile']){
   const course=packs.get(id);
   for(const [scores,expected] of [
      [[1,1,1,1,0,0,0,0,0,0],'basic'],
      [[1,1,1,1,1,1,1,1,1,0],'regular'],
      [[1,1,1,1,1,1,1,0,2,0],'more'],
      [[1,1,1,1,1,1,1,1,2,2],'more']
   ])A.equal(recommendRoute(fake(course,scores),course).track,expected,id);
   A.equal(recommendRoute(fake(course,[1,1,1,1,1,1,1,1,null,null]),course).missing,true);
   A.match(recommendRoute(fake(course,[1,1,1,1,1,1,1,1,0,0]),course).advice,/обоснование/);
   A.match(recommendRoute(fake(course,[1,1,1,1,0,0,0,0,2,2]),course).advice,/коротких задачах/);
 }
});
test('Методика группы: 40% по людям, минимум ¾ наблюдений, разные причины по программам',()=>{
 const signals=(courseId,enrolled,responded,wrong,cause='K')=>{
   const course=packs.get(courseId),skillId=course.skills.keys().next().value;
   const rows=Array.from({length:enrolled},(_,i)=>({student:'pupil-'+i,group_id:'g',name:'А',
     enrolled,title:'Диагностика',set_id:'diagnostic',submitted_at:'2027-01-08T11:00:00Z',
     evidence:['one','two'].map(taskId=>({taskId,skillIds:[skillId],points:i<wrong?0:1,max:1,skipped:i>=responded})),
     priorities:['one','two'].map(taskId=>({taskId,skillId,cause}))}));
   return groupSignals(course,rows);
 };
 for(const [enrolled,threshold] of [[6,3],[7,3],[8,4],[9,4],[10,4],[11,5],[12,5]]){
   const [signal]=signals('oge',enrolled,enrolled,threshold);
   A.equal(signal.action,'group');A.equal(signal.hits,threshold);A.equal(signal.threshold,threshold);
   A.equal(signals('oge',enrolled,enrolled,threshold-1)[0].action,'pair');
   A(!JSON.stringify(signal).includes('pupil-'));
 }
 A.equal(signals('base',8,6,3,'M')[0].action,'group');
 A.equal(signals('base',8,5,4,'M')[0].action,'probe');
 A.equal(signals('oge',8,8,1,'R')[0].action,'one');
 A.equal(signals('oge',8,8,8,'M').length,0);
 A.equal(signals('profile',8,8,8,'R').length,0);
 A.equal(signals('profile',8,8,8,'J').length,0);
 A.equal(signals('profile',8,8,8,'A')[0].action,'group');
 A.equal(signals('base',8,8,8,'?').length,0);
 A.equal(signals('base',8,8,8,'T').length,0);
 A.equal(signals('base',8,8,0,'K').length,0);
 A.equal(signals('base',8,0,8,'K').length,0);
});
test('Маршрут выдаёт одну дорожку, не открывает пробник, не выдаёт банк на дом',()=>{
 for(const course of packs.values()){
  for(const [lane,ids] of [
   ['basic',['basic','hw-02-easy','hw-02-core']],
   ['regular',['regular','hw-02-std','hw-02-standard']],
   ['more',['more','hw-02-hard','hw-02-deep']]
  ]){
   const selected=routeSets(course,lane,1,20);
   A(selected.some(s=>ids.includes(s.id)));
   A(selected.every(s=>['practice','homework'].includes(s.kind)));
   A(!selected.some(s=>/^(?:bank|series|again)-/.test(s.id)));
   A(selected.every(s=>!s.track||s.track===lane||s.track==='common'));
   A(selected.filter(s=>s.week===2).length===2,course.id+' '+lane);
   for(let week=1;week<=20;week++){
    A(selected.filter(s=>s.week===week&&s.track===lane).length<=1,course.id+' '+lane+' '+week);
   }
   for(const v of course.sets.values()){
    if(v.track!==lane||!v.id.startsWith('route-x-'))continue;
    const core=course.sets.get(v.replaces||((course.id==='oge'?'home-':'hw-')+String(v.week).padStart(2,'0')));
    A(core,course.id+' '+v.id);
    if(!v.replaces){
     A.equal(v.role,'optional');A(!selected.includes(v));A(selected.includes(core));continue;
    }
    A(selected.includes(v));A(!selected.includes(core));
    A.equal(v.estimated_min,core.estimated_min);
    const skills=new Set(v.taskIds.flatMap(k=>course.tasks.get(k).skillIds));
    for(const k of core.taskIds){
     const q=course.tasks.get(k);
     A(q.skillIds.every(id=>skills.has(id)),course.id+' '+v.id+' '+k);
     if(q.type==='written')A(v.taskIds.includes(k),course.id+' '+v.id+' '+k);
    }
   }
   const duplicate={...selected.find(s=>s.track===lane),id:'future-reserve'};
   const withDuplicate={...course,sets:new Map([...course.sets,['future-reserve',duplicate]])};
   A.deepEqual(routeSets(withDuplicate,lane,1,20),selected);
  }
 }
});

test('Через HTTP: диагностика, назначение и смена трека, разбор, новые задания и повтор', {
 skip:!process.env.DATABASE_URL||process.env.TEST_ACCOUNTS!=='1',timeout:85000
},async t=>{
 const url=new URL(process.env.DATABASE_URL),admin=new pg.Client({connectionString:url.href});
 const dir=await mkdtemp(join(tmpdir(),'theoremika-cycle-')),scope='qa_cycle_'+randomUUID().replaceAll('-','');
 let app,base;
 await admin.connect();
 async function req(path,auth,body=undefined,status=200){
   const res=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',
     headers:{'x-theoremika':'1','content-type':'application/json',origin:base,...(auth?{cookie:auth}:{})},
     body:body===undefined?undefined:JSON.stringify(body)});
   const data=await res.json();
   A.equal(res.status,status,path+' '+JSON.stringify(data).slice(0,200));
   return path==='login'?res.headers.get('set-cookie').split(';')[0]:data;
 }
 const login=(name,password='Mock-Group-52')=>req('login',null,{email:name+'@example.test',password});
 try{
   await admin.query('CREATE SCHEMA '+scope);
   url.searchParams.set('options','-c search_path='+scope);
   app=await service({DATABASE_URL:url.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',FILES_DIR:dir,COURSES_REQUIRED:'1'});
   A.equal((await app.db.query('SELECT current_schema() AS name')).rows[0].name,scope);
   base=await new Promise(ok=>app.server.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+app.server.address().port)));
   const teacher=await login('teacher','Mock-Sigma-41'),sasha=await login('sasha'),vera=await login('vera');
   const tutor=(await req('today',teacher)).user,pupil=(await req('today',sasha)).user;
   const start=(id,setId)=>req('courses/'+id+'/start',sasha,{setId,requestId:randomUUID()});
   const submit=(run,answers)=>req('courses/runs/'+run.id+'/submit',sasha,{version:run.version,answers});
   const correct=(courseId,run)=>Object.fromEntries(run.tasks.map(q=>[q.id,packs.get(courseId).tasks.get(q.id).answers?.[0]??'Моё обоснование.']));
   const path=r=>'courses/runs/'+r.id+'/cycle';
   const send=(b,r,who=teacher,status=200)=>req(path(r),who,{version:r.version,requestId:randomUUID(),...b},status);
   const get=(r,who=teacher,status=200)=>req(path(r),who,undefined,status);
   await t.test('Нельзя назначить по черновику; письменные решения ждут учителя',async()=>{
     const r=await start('oge','diagnostic');
     await get(r,teacher,404);await get(r,sasha,404);
     const submitted=await submit(r,correct('oge',r));A.equal(submitted.status,'pending');
     await get(submitted,teacher,404);
     const grades=Object.fromEntries(r.tasks.filter(x=>x.type==='written').map(x=>[x.id,{points:x.points,feedback:'Верно'}]));
     const checked=await req('courses/runs/'+r.id+'/review',teacher,{version:submitted.version,grades,release:false});
     const data=await get(checked);A.equal(data.recommendation.track,'more');
     A.deepEqual(data.recommendation.parts.map(p=>p.score),[8,4]);
     A(!Object.hasOwn(await get(checked,sasha),'recommendation'));
     const teacherToday=await cycleToday(app.db,tutor);
     A(teacherToday.some(x=>x.kind==='track'&&x.runId===r.id));
     const startedOriginal=await start('oge','home-03');
     await send({action:'track',track:'more'},checked);
     const decided=await get(checked);A(decided.already);
     const originalTracking=(await req('courses/oge',sasha)).sets;
     A.equal(originalTracking.find(s=>s.id==='home-03').run.id,startedOriginal.id);
     A(!originalTracking.some(s=>s.id.startsWith('route-x-03-')&&s.assignedToMe));
     A.equal(originalTracking.find(s=>s.id==='home-04').role,'optional');
     A.equal(originalTracking.find(s=>s.id==='home-04').dueAt,null);
     A.equal(originalTracking.find(s=>s.id==='route-x-04-more').assignedToMe,true);
     const revised=Object.fromEntries(r.tasks.filter(x=>x.type==='written').map(x=>[x.id,{points:1,feedback:'Не хватает проверки.'}]));
     const second=await req('courses/runs/'+r.id+'/review',teacher,{version:checked.version,grades:revised,release:false});
     A.equal(second.score,10);A.equal(second.possible,12);
     await send({action:'track',track:'more',previousId:decided.previousId},checked,teacher,409);
     await send({action:'plan',priorities:[]},checked,teacher,409);
     const refreshed=await get(second);A(!refreshed.already);A.equal(refreshed.recommendation.track,'regular');
     A((await req('today',teacher)).courseDesk.actions.some(a=>a.runId===r.id&&a.kind==='track'));
     A(refreshed.suggested.length);
     await send({action:'track',track:'regular',previousId:decided.previousId},second);
     await send({action:'plan',priorities:refreshed.suggested,note:'Найди недостающую проверку.'},second);
     const current=await get(second);
     // Publishing the key alone must not trigger a route reassessment.
     const published=await req('courses/runs/'+r.id+'/review',teacher,{version:second.version,grades:{},release:true});
     A((await get(published)).already);A(!(await get(published)).card.renewed);
     A(!(await req('today',teacher)).courseDesk.actions.some(a=>a.runId===r.id&&a.kind==='track'));
     const corrected=await req('courses/runs/'+r.id+'/review',teacher,{version:published.version,grades});
     const after=await get(corrected);
     A(!after.already);A(after.card.renewed);
     await send({action:'plan',priorities:refreshed.suggested,cardVersion:after.card.version,note:'Первоначальная отработка, оценка уточнена.'},corrected);
     const retained=await get(corrected);
     A(retained.card.renewed);
     A.deepEqual(retained.card.targets,current.card.targets);
     A.equal((await req('courses/runs/'+r.id,sasha)).score,12);
   });
   await t.test('Пустой блок не доказывает слабость. Отработанный календарь не рождает просрочку; паузы и Москва',async()=>{
     const r=await start('profile','diagnostic');
     const checked=await req('courses/runs/'+r.id+'/submit',sasha,{version:r.version,answers:{},
       selfCheck:{[r.tasks[0].id]:'В',[r.tasks[9].id]:'?'}});
     const d=await get(checked);
     A.equal(checked.score,0);A.equal(d.recommendation.missing,true);A.deepEqual(d.recommendation.weak,[]);
     A(d.options.every(q=>q.skipped));
     const body={action:'track',track:'basic'};
     await send(body,checked,teacher,422);await send({...body,reason:'Слишком мало данных'},checked,teacher,422);
     await send({...body,supplemented:true},checked,teacher,422);
     await req('calendar/profile',teacher,{version:0,startDate:'2001-01-01'});
     const elapsed=await get(checked);A.deepEqual(elapsed.preview.choices.basic,[]);
     const startDay=plus(d.today,-15);
     await req('calendar/profile',teacher,{version:1,startDate:startDay,week:4,pauseDays:7});
     const plan=await get(checked);
     A.equal(plan.preview.from,3);A.equal(plan.preview.through,6);
     const items=plan.preview.choices.basic;
     A.equal(items.length,8);
     A.equal(items.find(q=>q.week===3).dueAt,plus(startDay,20)+'T18:00:00.000Z');
     A.equal(items.find(q=>q.week===4).dueAt,plus(startDay,34)+'T18:00:00.000Z');
     await send({...body,supplemented:true,reason:'Устно разобрали оба блока, начнём с опор.'},checked);
     const confirmed=await get(checked);A(confirmed.history[0].supplemented);
     const pupilView=(await get(checked,sasha)).upcoming;
     A.equal(pupilView.length,items.length);
     for(const q of pupilView)A.equal(q.dueAt,items.find(x=>x.setId===q.setId).dueAt);
     const begun=await start('profile','hw-03-core');
     const manualDue=new Date(Date.now()+20*86400000).toISOString();
     await req('courses/profile/assign',teacher,{studentIds:[pupil.id],setId:'hw-04-standard',active:true,dueAt:manualDue});
     const changed=await get(checked);
     A(!changed.preview.choices.more.some(q=>q.lane&&[3,4].includes(q.week)));
     await send({...body,track:'more',supplemented:true,previousId:changed.previousId,reason:'На дополнительном варианте получилось объяснить решение.'},checked);
     const assigned=(await req('courses/profile',sasha)).sets;
     const timed=id=>assigned.find(q=>q.id===id).dueAt;
     A.equal(timed('hw-03-core'),begun.dueAt);A.equal(timed('hw-03-deep'),null);
     A.equal(timed('hw-04-standard'),manualDue);A.equal(timed('hw-04-core'),null);
     A.equal(timed('hw-04-deep'),null);A(timed('hw-05-deep'));
     A((await get(checked,sasha)).upcoming.some(q=>q.setId==='hw-03-core'));
   });
   await t.test('Подтверждение учителя, причина отклонения, повтор запроса, ручные сроки и предыдущая версия',async()=>{
     const r=await start('base','diagnostic');
     const checked=await submit(r,correct('base',r));
     const data=await get(checked);A.equal(data.recommendation.track,'more');
     A(data.preview.choices.more.some(q=>q.setId==='hw-02-hard'));
     await get(checked,vera,404);
     await send({action:'track',track:'basic'},checked,sasha,403);
     await send({action:'track',track:'basic'},checked,teacher,422);
     await send({action:'track',track:'more'},checked,teacher,422);
     const dueAt=new Date(Date.now()+11*86400000).toISOString();
     await req('courses/base/assign',teacher,{studentIds:[pupil.id],setId:'hw-03',active:true,dueAt});
     const first={action:'track',track:'basic',reason:'Личная заметка преподавателя',requestId:randomUUID()};
     await send(first,checked);await send(first,checked);
     await send({...first,track:'regular'},checked,teacher,409);
     const v=await get(checked);A.equal(v.track,'basic');A.equal(v.history.length,1);
     A(v.history[0].selections.some(x=>x.setId==='hw-02-easy'));
     A(!v.history[0].selections.some(x=>x.setId==='hw-03'));
     const student=await get(checked,sasha);
     A(!JSON.stringify(student).includes('Личная заметка'));
     A(student.upcoming.some(x=>x.setId==='hw-02-easy'));
     await send({action:'track',track:'regular',reason:'Другая дорожка'},checked,teacher,409);
     await send({action:'track',track:'more',familiar:true,previousId:v.previousId},checked);
     const after=await get(checked);A.equal(after.history.length,2);A.equal(after.track,'more');
     A(after.history[0].familiar);
     const sets=(await req('courses/base',sasha)).sets;
     A(sets.find(s=>s.id==='hw-02-hard').dueAt);
     A.equal(sets.find(s=>s.id==='hw-02-easy').dueAt,null);
     A.equal(sets.find(s=>s.id==='hw-03').dueAt,dueAt);
     A(!sets.some(s=>s.id.startsWith('route-x-03-')&&s.assignedToMe));
     A.equal(sets.find(s=>s.id==='hw-04').role,'optional');
     A.equal(sets.find(s=>s.id==='hw-04').dueAt,null);
     A.equal(sets.find(s=>s.id==='route-x-04-more').assignedToMe,true);
     A(!JSON.stringify(await req('courses/base/cycle',vera)).includes(pupil.id));
   });
   await t.test('Протокол, закрытый до срока повтор, новая задача того же навыка, без раскрытия ключа',async()=>{
     const r=await start('base','mock-a');
     const answers=correct('base',r);answers[r.tasks[0].id]='-999';answers[r.tasks[1].id]='-998';
     const checked=await submit(r,answers);
     A.equal(checked.score,19);A.equal(checked.status,'graded');
     const proposal=await get(checked);
     A(proposal.suggested.length>=1);
     const plan={action:'plan',priorities:proposal.suggested.map((s,i)=>({...s,cause:i?'?':'M'})),note:'Проверь, к чему относится число.',nextDate:plus(proposal.today,6)};
     await send({...plan,nextDate:plus(proposal.today,3)},checked,teacher,422);
     await send({...plan,parts:[999]},checked,teacher,422);
     await send({...plan,priorities:[{taskId:'bad',skillId:'bad'}]},checked,teacher,422);
     await send(plan,checked,sasha,403);
     // Keep the real attempt and DB. Inject an exhausted practice bank
     // to prove different IDs within the source family are not accepted.
     const onlyOneFamily={...packs.get('base'),questionsBySkill:new Map(packs.get('base').questionsBySkill)};
     const first=plan.priorities[0],sourceFamily=onlyOneFamily.tasks.get(first.taskId).familyId;
     const testFamily=familyId=>onlyOneFamily.questionsBySkill.set(first.skillId,
       packs.get('base').questionsBySkill.get(first.skillId).map(row=>({...row,task:{...row.task,familyId}})));
     for(const familyId of [sourceFamily,'single-new-family']){
       testFamily(familyId);
       await A.rejects(cycleAction(app.db,tutor,new Map([['base',onlyOneFamily]]),checked.id,
         {...plan,version:checked.version,requestId:randomUUID()}),error=>error.status===409);
       A.equal((await get(checked)).card,null);
     }
     await send(plan,checked);
     await send(plan,checked,teacher,409);
     const fresh=await get(checked),student=await get(checked,sasha);
     const groupJournal=await req('courses/base/cycle',teacher);
     A.equal(groupJournal.groups.length,1);A.equal(groupJournal.groups[0].action,'probe');
     A.equal(groupJournal.groups[0].hits,1);A.equal(groupJournal.groups[0].checked,1);
     A(!JSON.stringify(groupJournal.groups).includes(pupil.id));
     A(!Object.hasOwn(await req('courses/base/cycle',sasha),'groups'));
     A(!Object.hasOwn(await req('courses/base/cycle?studentId='+pupil.id,teacher),'groups'));
     A.equal(fresh.card.targets.length,2*plan.priorities.length);
     A.equal(fresh.card.minutes,proposal.minutes);
     A(!JSON.stringify(student).includes('targetTaskId'));
     A(!JSON.stringify(student).includes('targetFamily'));
     A.equal(student.card.recheckDate,plan.nextDate);
     A.equal((await cycleToday(app.db,pupil)).filter(x=>x.runId===r.id).length,fresh.card.targets.length);
     for(const target of fresh.card.targets){
       const priority=plan.priorities.find(q=>q.skillId===target.skillId);
       const task=packs.get('base').tasks.get(target.targetTaskId);
       A(task.skillIds.includes(priority.skillId));
       A.notEqual(task.familyId,packs.get('base').tasks.get(priority.taskId).familyId);
     }
     for(const p of plan.priorities)A.equal(new Set(fresh.card.targets.filter(q=>q.skillId===p.skillId).map(q=>q.targetFamily)).size,2);
     // The pupil happened to practise the scheduled drill before it opened.
     // Re-select at launch, not merely when a teacher creates the protocol.
     const repair=fresh.card.targets.find(q=>q.phase==='repair');
     const duplicate=packs.get('base').practice.find(row=>row.task.id===repair.targetTaskId);
     const outside=await req('courses/base/start',sasha,{setId:duplicate.setIds[0],taskId:repair.targetTaskId,requestId:randomUUID()});
     A.equal(outside.tasks[0].id,repair.targetTaskId);
     await app.db.query('UPDATE course_recovery_tasks SET target_date=$2 WHERE id=$1',[repair.id,proposal.today]);
     const replacement=await send({action:'launch',targetId:repair.id},checked,sasha);
     const newExercise=await req('courses/runs/'+replacement.runId,sasha);
     A.notEqual(newExercise.tasks[0].id,repair.targetTaskId);
     A.notEqual(newExercise.tasks[0].familyId,sourceFamily);
     const studentNote={action:'reflect',reflection:'Сначала уточню единицы.',cardVersion:fresh.card.version};
     await send(studentNote,checked,teacher,403);
     await send(studentNote,checked,sasha);
     await send(studentNote,checked,sasha,409);
     A.equal((await get(checked)).card.reflection,studentNote.reflection);
     const chosen=student.card.targets.find(x=>x.phase==='retest'),cmd={action:'launch',targetId:chosen.id};
     await send(cmd,checked,sasha,409);await send(cmd,checked,vera,404);
     // Advance only this isolated fixture's task date instead of waiting a week.
     await app.db.query('UPDATE course_recovery_tasks SET target_date=$2 WHERE id=$1',[chosen.id,proposal.today]);
     const [a,b]=await Promise.all([send(cmd,checked,sasha),send(cmd,checked,sasha)]);
     A.equal(a.runId,b.runId);
     const work=await req('courses/runs/'+a.runId,sasha);
     A.equal(work.taskCount,1);A(!work.tasks[0].hasHint);A(!work.tasks[0].answers);
     A.equal(work.tasks[0].id,fresh.card.targets.find(q=>q.id===chosen.id).targetTaskId);
     await req('courses/runs/'+a.runId+'/hint',sasha,{version:0,taskId:work.tasks[0].id},404);
     const solved=await submit(work,correct('base',work));A.equal(solved.score,1);
     const journal=await req('courses/base/cycle?studentId='+pupil.id,teacher);
     A.equal(journal.entries.find(a=>a.runId===r.id).closed,1);
     const score=await req('courses/runs/'+r.id,sasha);
     A.equal(score.score,19);A.equal(score.version,checked.version);A(!score.released);
     await req('courses/base/assign',teacher,{studentIds:[pupil.id],setId:'mock-a',active:false});
     await get(checked,sasha,404);
     A(!(await req('courses/base/cycle',sasha)).entries.some(e=>e.runId===r.id));
     await req('courses/base/cycle?studentId='+pupil.id,sasha,undefined,403);
   });
   await t.test('Один пропуск, ручной повтор, повторная ошибка, другое условие и журнал',async()=>{
     const r=await start('base','mock-c'),answers=correct('base',r);
     delete answers[r.tasks[2].id];answers[r.tasks[4].id]='-1234567';
     const checked=await submit(r,answers),data=await get(checked);
     A.equal(data.options.length,2);A.equal(data.options[0].skipped,false);A.equal(data.options[1].skipped,true);
     const skipped=data.options[1];
     const selection={taskId:skipped.taskId,skillId:skipped.skills[0].id,cause:'T'};
     const plan={action:'plan',priorities:[selection],schedule:false,nextDate:plus(data.today,7)};
     await send({...plan,priorities:[selection,selection]},checked,teacher,422);
     const parts=data.recommendation.parts.map(p=>p.score);parts[0]--;
     await send({...plan,parts},checked,teacher,422);
     await send({...plan,parts,note:'Номер зачли отдельно в записи разбора.'},checked);
     let card=(await get(checked)).card;
     A.equal(card.targets.length,1);A(card.needsRetry);A(card.priorities[0].skipped);
     A.equal(card.parts[0].score,parts[0]);A.equal(card.parts[0].original,parts[0]+1);
     A((await req('today',teacher)).courseDesk.actions.some(a=>a.runId===r.id&&a.kind==='retest'));
     await send({action:'repeat',cardVersion:card.version},checked);
     card=(await get(checked)).card;
     A.equal(card.targets.length,2);A(!card.needsRetry);
     await send({action:'repeat',cardVersion:card.version},checked,teacher,409);
     const attempt=card.targets.find(t=>t.phase==='retest');
     A.equal(attempt.date,plus(data.today,7));
     await app.db.query('UPDATE course_recovery_tasks SET target_date=$2 WHERE id=$1',[attempt.id,data.today]);
     const {runId}=await send({action:'launch',targetId:attempt.id},checked,sasha);
     const retry=await req('courses/runs/'+runId,sasha);
     await submit(retry,{[retry.tasks[0].id]:'-999999'});
     const failed=(await req('courses/base/cycle',sasha)).entries.find(e=>e.runId===r.id);
     A.equal(failed.retry,1);A.equal(failed.closed,0);
     const picker=(await get(checked)).card;A(picker.needsRetry);
     await send({action:'repeat',cardVersion:picker.version},checked);
     const last=(await get(checked)).card.targets.find(e=>e.round===2);
     A.equal(last.date,plus(data.today,6));A.notEqual(last.targetTaskId,attempt.targetTaskId);
     A.notEqual(last.targetFamily,attempt.targetFamily);
     A.notEqual(last.targetFamily,packs.get('base').tasks.get(skipped.taskId).familyId);
     A.equal((await req('courses/runs/'+r.id,sasha)).score,19);
   });
   await t.test('Закрытые тренировки не мешают дать комментарий; позже назначение не стирает заметку ученика',async()=>{
     const r=await start('base','mock-d'),answers=correct('base',r);
     answers[r.tasks[5].id]='-1234567';
     const checked=await submit(r,answers);
     const [first]=(await get(checked)).suggested;A(first);
     const sets=[...new Set(packs.get('base').questionsBySkill.get(first.skillId).flatMap(q=>q.setIds))];
     const access=async active=>{
       for(const setId of sets)await req('courses/base/assign',teacher,{studentIds:[pupil.id],setId,active});
     };
     await access(false);
     const blocked=await get(checked);A.equal(blocked.suggested.length,0);
     const proposal={action:'plan',priorities:[],note:'Выдели данные для сравнения.'};
     await send({...proposal,note:''},checked,teacher,422);
     await send(proposal,checked);
     const info=await get(checked,sasha);A(info.card.needsExercises);A.equal(info.card.targets.length,0);
     await send({action:'reflect',cardVersion:info.card.version,reflection:'Проверю единицы.'},checked,sasha);
     await access(true);
     const open=await get(checked);A(open.suggested.length);
     await send({...proposal,cardVersion:open.card.version,priorities:open.suggested},checked);
     const completed=await get(checked,sasha);
     A.equal(completed.card.targets.length,2);A(!completed.card.needsExercises);
     A.equal(completed.card.reflection,'Проверю единицы.');
   });
 }finally{
   if(app){await new Promise(ok=>app.server.close(ok));await app.db.end();}
   await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE');
   await admin.end();await rm(dir,{recursive:true,force:true});
 }
});
