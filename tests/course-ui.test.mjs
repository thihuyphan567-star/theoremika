
/** Course UI contracts. These tests run pure renderers and the state machine in
 * Node: no browser, network, teacher keys in public assets, or new dependency. */
import test from 'node:test';
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {examFixture} from './course-fixture.mjs';
import {prepareCourse,publicTask} from '../server/courses-catalog.mjs';
import {courseLearning} from '../server/courses-skills.mjs';
import {rich,figure,keyForProblem,questionSheet} from '../public/courses-text.js';
import {mountCourses,allowCourseExit,unmountCourses} from '../public/courses.js';
import {RunPanel,formatWarning} from '../public/courses-run.js';
import {shell,moreSections} from '../public/ui.js';

class NodeStub extends EventTarget{
 innerHTML='';
 textContent='';
 isConnected=true;
 attrs=new Map();
 querySelector(){return null}
 querySelectorAll(){return []}
 setAttribute(k,v){this.attrs.set(k,v)}
}
function scoped(t){
 const old={matchMedia:globalThis.matchMedia,document:globalThis.document,window:globalThis.window,location:globalThis.location};
 const root=new NodeStub();globalThis.matchMedia=()=>({matches:false});
 globalThis.document=Object.assign(new EventTarget(),{
  body:{dataset:{}},documentElement:{dataset:{}},getElementById:key=>key==='course-space'?root:null,
  querySelector:()=>null
 });
 globalThis.window=Object.assign(new EventTarget(),{setTimeout,clearTimeout,setInterval,clearInterval,scrollTo(){},confirm(){return false}});
 globalThis.location=new URL('http://127.0.0.1:3086/#courses');
 t.after(()=>{unmountCourses();Object.assign(globalThis,old)});
 return root;
}
const learnerId=randomUUID(),secondId=randomUUID(),teacherId=randomUUID(),groupID=randomUUID();
function user(staff=false){
 return {user:{id:staff?teacherId:learnerId,name:staff?'Наставник':'Саша',role:staff?'teacher':'student'},
  works:[],groups:[{id:groupID,name:'Группа А'}],memberships:[{group_id:groupID,student:learnerId,left_at:null}]};
}
function contents(input=examFixture()){
 const parsed=prepareCourse(input);
 const {progress,skills,recommendations}=courseLearning(parsed,[],[],[...parsed.sets.keys()]);
 const roster=[
  {id:learnerId,name:'Лена <img>',active:true,disabled:false,progress,attention:[{skillId:'measure',reason:'Проверить единицы'}],pending:2,countDue:1},
  {id:secondId,name:'Нет доступа',active:true,disabled:true,progress}
 ];
 return {...parsed.intro,weeks:parsed.weeks,skills,progress,recommendations,roster,
  sets:[...parsed.groups.values()].map(s=>({...s,assigned:[learnerId],run:null,available:true,dueAt:null})),
  enrolled:true,students:1,pending:0,activeRun:null,runs:[],readLessons:[]};
}
function attempt(kind='practice'){
 const input=examFixture();
 const set=input.sets.find(s=>s.id===kind);
 const tasks=set.taskIds.map(id=>input.tasks.find(q=>q.id===id)).map(q=>publicTask(q,true));
 return {id:randomUUID(),studentId:learnerId,courseId:input.id,setId:set.id,title:set.title,kind,learner:'Лена',
  status:'active',version:0,set,tasks,photos:{},grades:{},answers:{},hints:{},selfCheck:{},answered:0,taskCount:tasks.length,
  startedAt:new Date().toISOString(),serverNow:new Date().toISOString(),score:0,possible:tasks.reduce((n,q)=>n+q.points,0),
  ordinal:1,submittedAt:null,expiresAt:null,pending:0,released:false,timedOut:false,late:false};
}
const env=(api,tutor=false)=>({api,home:user(tutor),note(){},popup(){},close(){},go(){}});

test('Разметка: формулы, таблицы и подписи не принимают HTML и ссылки из введённого текста',()=>{
 const prose=rich('**Определение** <script>x()</script>\n\n| x | y |\n|---|---|\n| 2 | 4 |\n> <iframe>\n~~~\n<b>Код</b>\n~~~');
 A.match(prose,/<strong>Определение<\/strong>/);
 A.match(prose,/<th scope="col">x<\/th>/);A.match(prose,/<td>4<\/td>/);
 A.doesNotMatch(prose,/<script|<iframe|<b>Код/);
 const plot=figure({kind:'line',title:'График"><img src=x>',series:[{label:'<a>',points:[{x:1,y:2},{x:2,y:-1}]}]});
 A.match(plot,/Данные по точкам/);A.match(plot,/viewBox=/);A.match(plot,/\(1; 2\)/);
 A.doesNotMatch(plot,/NaN|Infinity|<img|<a>/);
});

test('Каталог, темы, позиции и связи доступны из обоих кабинетов; чужие ключи не попадают в карточку',async t=>{
 const root=scoped(t),source=examFixture(),c=contents(source);
 const api=async path=>{
  if(path==='courses')return {courses:[c,contents(examFixture('base')),contents(examFixture('profile'))]};
  if(path.endsWith('/sets/quiz'))return {tasks:source.tasks.filter(q=>q.id.startsWith('test-'))};
  A.match(path,/^courses\/oge/);
  return c;
 };
 async function page(hash,tutor=false){
  unmountCourses();location.hash=hash;
  await mountCourses(env(api,tutor));
  A.equal(root.attrs.get('aria-busy'),'false');A.doesNotMatch(root.innerHTML,/Не удалось открыть|Здесь пока нет материала/);
  return root.innerHTML;
 }
 for(const tutor of [false,true]){
  const h=user(tutor);
  A.match(shell(h,'courses',''),/href="#courses" aria-current="page"/);
  A.match(moreSections(h),/href="#lab"/);
  const list=await page('#courses',tutor);
  A.equal((list.match(/class="co-book-link"/g)||[]).length,3);
  const intro=await page('#courses/oge',tutor);
  A.match(intro,/href="#courses\/oge\/lesson\/lengths"/);
  A.match(intro,/href="#courses\/oge\/set\/diagnostic"/);
  const lesson=await page('#courses/oge/lesson/lengths',tutor);
  A.match(lesson,/Показать решение/);A.match(lesson,/#courses\/oge\/skills\/measure/);
  A.equal(lesson.includes('data-co="read:'),!tutor);
  const map=await page('#courses/oge/skills/measure',tutor);
  A.match(map,/Что откроется дальше/);A.match(map,/#courses\/oge\/skills\/units/);
  const quiz=await page('#courses/oge/set/quiz',tutor);
  A.equal(quiz.includes('co-key-details'),tutor);
  A.equal(quiz.includes('data-co="start:quiz"'),!tutor);
  A.equal(quiz.includes('name="co-pupil"'),tutor);
  A.equal(quiz.includes('Умножаем длину'),tutor);
  A.equal(quiz.includes('data-co="print-blank"'),tutor);
 }
 const roster=await page('#courses/oge/roster',true);
 A.match(roster,/id="co-group-select"/);A.match(roster,/Проверить единицы/);
 A.match(roster,/Лена &lt;img&gt;/);A.doesNotMatch(roster,/Нет доступа/);
 A.match(roster,new RegExp('#courses/oge/skills/measure/'+learnerId));
 const header=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 A.match(header,/\/vendor\/katex\/katex\.min\.css/);
 A.match(header,/\/vendor\/katex\/katex\.min\.js/);
 A.doesNotMatch(header,/https?:\/\//);
 A.equal(await allowCourseExit(),true);
});

test('Черновик: ответ, введённый во время записи, отправляется с новой версией; очистка сохраняется',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const initial=attempt('diagnostic'),id=initial.tasks[0].id;
 let server=structuredClone(initial),finishOne;
 const gate=new Promise(resolve=>{finishOne=resolve});
 const calls=[];
 const api=async(path,method,payload)=>{
  calls.push(structuredClone(payload));
  A.equal(method,'POST');A.match(path,/\/draft$/);
  A.equal(payload.version,server.version);
  if(!payload.version)await gate;
  const clearBlanks=data=>Object.fromEntries(Object.entries(data).filter(([,v])=>v));
  server={...server,answers:clearBlanks(payload.answers),selfCheck:clearBlanks(payload.selfCheck),version:server.version+1};
  return structuredClone(server);
 };
 const panel=new RunPanel(root,env(api),initial,guard.signal,'');
 A.match(root.innerHTML,/id="co-confidence"/);
 panel.onEdit({id:'co-response',value:'10'});
 const first=panel.save();
 panel.onEdit({id:'co-response',value:'105'});
 panel.onEdit({id:'co-confidence',value:'3'});
 finishOne();A.equal(await first,true);
 A.equal(panel.dirty,true);A.equal(panel.answers[id],'105');
 A.equal(await panel.leave(),true);A.equal(panel.dirty,false);
 A.deepEqual(calls.map(c=>[c.version,c.answers[id],c.selfCheck[id]]),[[0,'10',undefined],[1,'105','3']]);
 panel.onEdit({id:'co-response',value:''});panel.onEdit({id:'co-confidence',value:''});
 A.equal(await panel.leave(),true);A.deepEqual(server.answers,{});A.deepEqual(server.selfCheck,{});
});

test('Конфликт версий не стирает введённый текст и не затирает ответ в другой вкладке',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const oldRun=attempt(),[q,r]=oldRun.tasks;
 const remote={...oldRun,version:4,answers:{[r.id]:'13'}};
 const api=async(path,method,payload)=>{
  if(!method)return remote;
  if(payload.version!==4)throw Object.assign(new Error('Обнови работу'),{status:409});
  return {...remote,answers:payload.answers,version:5};
 };
 const panel=new RunPanel(root,env(api),oldRun,guard.signal,'');
 panel.onEdit({id:'co-response',value:'1,5'});
 A.equal(await panel.save(),false);A.equal(panel.hasConflict,true);A.equal(panel.answers[q.id],'1,5');
 A.equal(await panel.leave(),false);
 await panel.resolveConflict();await panel.merge();
 A.equal(panel.run.version,5);A.equal(panel.dirty,false);
 A.deepEqual(panel.answers,{[q.id]:'1,5',[r.id]:'13'});
});

test('Журнал: до публикации ученик видит баллы, но не закрытый ключ; после публикации доступны разбор и части пробника',t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const run=attempt('quiz'),id=run.tasks[0].id;
 run.status='graded';run.submittedAt=run.startedAt;run.receipt='SAMPLE-RECEIPT';run.kind='mock';
 run.tasks[0].solution='Секретное решение';run.tasks[0].answers=['31'];
 run.answers[id]='<img onload="test">';run.grades[id]={points:0,automatic:true,feedback:'Не совпало'};
 run.breakdown=[{title:'Часть 1',score:0,possible:2,pending:0}];
 const panel=new RunPanel(root,env(async()=>{}),run,guard.signal,id);
 A.match(root.innerHTML,/SAMPLE-RECEIPT/);A.match(root.innerHTML,/Часть 1/);
 A.doesNotMatch(root.innerHTML,/Секретное решение|co-key-details|<img onload/);
 run.released=true;panel.draw();
 A.match(root.innerHTML,/Секретное решение/);A.match(root.innerHTML,/co-key-details/);
});


test('Предупреждения проверяют только формат, не угадан ли ответ',()=>{
 const numeric={type:'numeric'},digits={type:'digits'};
 A.equal(formatWarning(numeric,'−70,5',true),'');
 A.equal(formatWarning(numeric,' 1 / 8 ',false),'');
 A.notEqual(formatWarning(numeric,'1/8',true),'');
 A.notEqual(formatWarning(numeric,'4/00',false),'');
 A.equal(formatWarning(numeric,'0',true),'');
 A.notEqual(formatWarning(digits,'1 3',false),'');
 A.equal(formatWarning(digits,'013',true),'');
 A.equal(formatWarning({type:'written'},'Докажем…',true),'');
});

test('Несохранённое фото не теряется при сетевом сбое и прикрепляется к тому же номеру',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const initial=attempt('homework'),id=initial.tasks[0].id;
 const photo=new File([new Uint8Array([0,1,2])],'example.png',{type:'image/png'});
 let offline=true;
 const api=async(path,method,payload)=>{
  A.match(path,new RegExp('/photo/'+id+'[?]version=0$'));
  A.equal(method,'POST');A.equal(payload.get('photo').name,photo.name);
  if(offline)throw new TypeError('Network');
  return {...initial,photos:{[id]:randomUUID()},version:1};
 };
 const panel=new RunPanel(root,env(api),initial,guard.signal,id);
 await panel.photo(photo);A.equal(panel.unsentPhoto.task,id);
 A.equal(await panel.leave(),false);
 offline=false;await panel.photo(panel.unsentPhoto.file,panel.unsentPhoto.task);
 A.equal(panel.unsentPhoto,undefined);A.equal(panel.count(),1);
 A.equal(await panel.leave(),true);
});

test('Страницы решения: повтор сохраняет номер страницы, список и вход камеры доступны',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const initial=attempt('homework'),id=initial.tasks[0].id;
 initial.tasks[0]={...initial.tasks[0],type:'written'};
 const first=randomUUID(),second=randomUUID();
 initial.photos={[id]:first};initial.photoPages={[id]:[{id:first,page:1}]};
 const photo=new File([new Uint8Array([0,1,2])],'second.png',{type:'image/png'});
 let offline=true;
 const api=async(path,method,payload)=>{
  A.match(path,new RegExp('/photo/'+id+'[?]version=0&page=2$'));
  A.equal(method,'POST');A.equal(payload.get('photo').name,photo.name);
  if(offline)throw new TypeError('Network');
  return {...initial,photoPages:{[id]:[{id:first,page:1},{id:second,page:2}]},version:1};
 };
 const panel=new RunPanel(root,env(api),initial,guard.signal,id);
 A.match(root.innerHTML,/capture="environment"/);
 A.match(root.innerHTML,/Страница 1/);
 await panel.photo(photo,id,2);
 A.equal(panel.unsentPhoto.page,2);
 A.equal(await panel.leave(),false);
 offline=false;await panel.photo(panel.unsentPhoto.file,id,panel.unsentPhoto.page);
 A.match(panel.problem(),/Страница 2/);
 A.equal(panel.unsentPhoto,undefined);
 A.equal(panel.count(),1);
});


test('Окончание времени: интерфейс получает результат, а не пытается записать ответы после срока',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const initial=attempt('diagnostic');initial.expiresAt=new Date(Date.parse(initial.serverNow)-1000).toISOString();
 const final={...initial,status:'graded',timedOut:true,receipt:'TIMED-OUT',answered:0,version:1,
   submittedAt:initial.expiresAt,grades:{[initial.tasks[0].id]:{points:0,automatic:true,feedback:'Нет ответа.'}}};
 const calls=[];
 const panel=new RunPanel(root,env(async(path,method='GET')=>{calls.push([path,method]);return final}),initial,guard.signal,'');
 await panel.action;
 A.equal(panel.active,false);A.deepEqual(calls,[[('courses/runs/'+initial.id),'GET']]);
 A.match(root.innerHTML,/Время истекло/);A.match(root.innerHTML,/TIMED-OUT/);
 A.doesNotMatch(root.innerHTML,/id="co-response"|co-key-details/);
});

test('Преподаватель должен пояснить неполный балл и открыть разбор отдельным действием',async t=>{
 const root=scoped(t),guard=new AbortController();t.after(()=>guard.abort());
 const initial=attempt('quiz'),id=initial.tasks.at(-1).id;
 initial.submittedAt=initial.startedAt;initial.status='pending';initial.pending=1;
 initial.tasks[2].rubric=[{points:1,description:'Один правильный шаг'}];
 initial.grades=Object.fromEntries(initial.tasks.map(q=>[q.id,{points:q.id===id?null:q.points,feedback:'',automatic:q.id!==id}]));
 const calls=[];
 const api=async(path,method,body)=>{
  calls.push({...body});
  return {...initial,version:body.version+1,pending:0,status:'graded',released:body.release,
   grades:{...initial.grades,[id]:{points:1,automatic:false,feedback:'Обоснуй переход.'}}};
 };
 const panel=new RunPanel(root,env(api,true),initial,guard.signal,id);
 A.match(root.innerHTML,/Один правильный шаг/);
 panel.edits.set(id,{points:'1',feedback:''});await panel.review(false);
 A.equal(calls.length,0);
 panel.edits.set(id,{points:'1',feedback:'Обоснуй переход.'});await panel.review(false);
 A.equal(calls.length,1);A.equal(calls[0].release,false);A.equal(calls[0].grades[id].points,1);
 A.match(root.innerHTML,/data-co="attempt:release"/);
 await panel.review(true,true);
 A.deepEqual(calls[1],{version:1,release:true,grades:{}});
 A.doesNotMatch(root.innerHTML,/data-co="attempt:release"/);
});

test('Настоящие программы: каждый урок и комплект имеет действующую ссылку, каждый навык виден в указателе',async t=>{
 const root=scoped(t);
 for(const id of ['oge','base','profile']){
  let raw;
  try{raw=JSON.parse(await readFile(new URL('../content/'+id+'/course.json',import.meta.url),'utf8'))}
  catch(e){if(e.code==='ENOENT'&&process.env.COURSES_REQUIRED!=='1')continue;throw e}
  const parsed=contents(raw);
  const api=async path=>{A.equal(path,'courses/'+id);return parsed};
  async function render(route){
   unmountCourses();location.hash='#courses/'+id+route;
   await mountCourses(env(api));
   A.doesNotMatch(root.innerHTML,/Не удалось открыть|Здесь пока нет материала/);
   return root.innerHTML;
  }
  const main=await render(''),map=await render('/skills'),sets=await render('/sets');
  for(const w of parsed.weeks){
   A.ok(main.includes('id="co-week-'+w.number+'"'));
   for(const l of w.lessons){
    A.ok(main.includes('#courses/'+id+'/lesson/'+l.id+'"'),id+'/'+l.id);
    const lesson=await render('/lesson/'+l.id);
    A.ok(lesson.includes('data-co="read:'+l.id+'"'));
    for(const skill of l.skillIds)A.ok(lesson.includes('#courses/'+id+'/skills/'+skill+'"'),id+'/'+l.id+'/'+skill);
   }
  }
  for(const skill of parsed.skills)A.ok(map.includes('#courses/'+id+'/skills/'+skill.id+'"'),id+'/'+skill.id);
  for(const work of parsed.sets){
   const path='#courses/'+id+'/set/'+work.id+'"';
   A.ok(main.includes(path),id+'/program/'+work.id);A.ok(sets.includes(path),id+'/sets/'+work.id);
  }
  t.diagnostic(id+' · '+parsed.counts.lessons+' уроков, '+parsed.skills.length+' навыков, '+parsed.sets.length+' комплектов');
 }
});


test('Технические варианты десятичного разделителя и порядка цифр не засоряют разбор',()=>{
 const pair=keyForProblem({type:'text',answers:['-0,5; 2','2; -0.5','2;−0,5','-0.5 ; 2']});
 A.equal((pair.match(/<code>/g)||[]).length,2);
 A.match(pair,/-0,5;2/);A.match(pair,/2;-0,5/);
 const numbers=keyForProblem({type:'digits',unorderedDigits:true,answers:['12','21','45','54']});
 A.equal((numbers.match(/<code>/g)||[]).length,2);A.match(numbers,/Порядок цифр не важен/);
 A.match(rich('1) Первая\n3) Третья'),/<li value="3">Третья/);
});


test('Печатная раздатка формируется из условий: даже открытые ответы, подсказки и критерии не копируются',()=>{
 const source=examFixture(),q=source.tasks[0];
 const page=questionSheet({...source.sets[0],instructions:'Работайте самостоятельно.'},[
   {...q,answers:['ONLY_FOR_TUTOR'],solution:'PRIVATE_SOLUTION',hint:'NO_HINT',rubric:[{points:0,description:'NO_RUBRIC'}]}
 ]);
 A.match(page,/Работайте самостоятельно/);A.ok(page.includes(q.prompt));
 A.doesNotMatch(page,/ONLY_FOR_TUTOR|PRIVATE_SOLUTION|NO_HINT|NO_RUBRIC/);
});

