/** Client boundary tests: the same renderers and handlers RunPanel uses.
 * No browser globals, uploaded papers, or persistent data are required. */
import test from 'node:test';
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mountCycle,mountJournal,cycleCanLeave,hasCycleEdits} from '../public/course-cycle.js';

class Element extends EventTarget{
 isConnected=true;innerHTML='';dataset={};children={};attrs={};textContent='';
 querySelector(selector){
  if(selector.includes('[data-cycle-writing=')&&this.box?.dataset.cycleWriting==='yes')return this.box;
  if(selector.includes('[data-cycle-dirty=')&&this.box?.dataset.cycleDirty==='yes')return this.box;
  return this.children[selector]??null;
 }
 querySelectorAll(){return []}
 closest(selector){return this.match?.[selector]??null}
 scrollIntoView(){}
 setAttribute(k,v){this.attrs[k]=v}
}
const settle=()=>new Promise(done=>setImmediate(done));
const run={id:randomUUID(),studentId:randomUUID(),version:3,title:'Диагностика',courseId:'profile',
 status:'graded',kind:'diagnostic',set:{durationMinutes:60}};
const one={setId:'hw-02-core',title:'Пример <img>',week:2,lane:true,dueAt:'2027-01-21T18:00:00.000Z'};
const parts=[{title:'Часть 1',score:4,possible:8},{title:'Часть 2',score:1,possible:4}];
const review={today:'2027-01-15',version:3,track:null,already:false,canAssign:true,card:null,minutes:41,
 history:[],previousId:null,preview:{from:1,through:4,choices:{basic:[one],regular:[one],more:[]}},
 recommendation:{track:'regular',reason:'5 из 12.',entry:true,advice:'Проверить способ',missing:false,
  needsConfirmation:false,parts,weak:[{id:'one',title:'Углы <img>'}]},
 options:[{taskId:'q',number:3,loss:2,skipped:true,skills:[{id:'one',title:'Углы <img>',pool:2}]}],
 suggested:[{taskId:'q',skillId:'one',cause:'?'}]};
const card={version:1,priorities:[{taskId:'q',skillId:'one',title:'Угол',cause:'T',loss:2,number:3}],
 parts,minutes:41,initialDate:'2027-01-15',repairDate:'2027-01-16',recheckDate:'2027-01-21',
 note:'<script>Проверь & объясни</script>',reflection:'</textarea><img>',
 targets:['repair','retest'].map((phase,i)=>({id:randomUUID(),phase,title:'Угол',round:1,status:'ready',
  date:i?'2027-01-21':'2027-01-16'}))};
const fixture=(role,api)=>{
 const root=new Element(),box=new Element(),message=new Element(),life=new AbortController();
 root.box=box;root.children={'#co-cycle':box,'#co-cycle-journal':box};
 box.children={'.cy-alert':message};
 const navigated=[],notes=[];
 const env={api,home:{user:{role}},go:p=>navigated.push(p),note:n=>notes.push(n)};
 const click=(action,item='')=>{
  const control=new Element();control.dataset={cycle:action,target:item};
  box.match={'button[data-cycle]':control};
  box.dispatchEvent(new Event('click'));
 };
 return {root,box,message,life,navigated,notes,click,env};
};

test('Карточка открывается только по проверенной работе; устаревшие оценки не смешиваются с новым маршрутом',async()=>{
 const pending=fixture('teacher',()=>{throw Error('Не запрашивать')});
 for(const [status,kind] of [['pending','mock'],['active','diagnostic'],['graded','practice']]){
   await mountCycle(pending.root,pending.env,{...run,status,kind},pending.life.signal);
   A.equal(pending.box.innerHTML,'');
 }
 const {root,env,box,life}=fixture('teacher',async()=>({...review,version:4}));
 await mountCycle(root,env,run,life.signal);
 A.match(box.innerHTML,/Обновить работу/);A.doesNotMatch(box.innerHTML,/Назначить маршрут/);
 life.abort();
});
test('Учитель: просмотр, запрет до сохранения оценок, потерянный ответ, безопасный повтор запроса',async()=>{
 const sent=[];
 const {root,box,message,life,click,env,notes}=fixture('teacher',async(path,method,payload)=>{
   A.equal(path,'courses/runs/'+run.id+'/cycle');
   if(method!=='POST')return sent.length<2?review:{...review,track:'basic',already:true,
    history:[{...one,at:one.dueAt,explanation:'5 из 12',reason:'<img> Тест',runId:run.id,track:'basic',selections:[one]}]};
   sent.push(payload);
   if(sent.length===1)throw Error('lost packet');
   return {ok:true};
 });
 let outstanding=true;
 await mountCycle(root,env,run,life.signal,()=>outstanding);
 A.match(box.innerHTML,/Рекомендуем · Стандарт/);A.match(box.innerHTML,/Недели 1–4/);
 A.doesNotMatch(box.innerHTML,/<img>/);A.match(box.innerHTML,/Углы &lt;img&gt;/);
 box.children['[name="cy-lane"]:checked']={value:'basic'};box.children['#cy-why']={value:'Подберём опору'};
 click('track');await settle();A.match(message.textContent,/Сначала сохрани оценки/);A.equal(sent.length,0);
 outstanding=false;
 click('track');click('track');A(!cycleCanLeave(root));A(hasCycleEdits(root));await settle();
 A.equal(sent.length,1);A.match(message.textContent,/соединение/);
 click('track');await settle();
 A.equal(sent.length,2);A.deepEqual(sent[0],sent[1]);A.equal(sent[0].reason,'Подберём опору');
 A.equal(sent[0].track,'basic');A.equal(sent[0].version,3);A(sent[0].requestId);
 A.match(box.innerHTML,/Маршрут назначен/);A.doesNotMatch(box.innerHTML,/<img>/);
 A.match(box.innerHTML,/История решений · 1/);A.equal(notes.at(-1),'Маршрут сохранён');
 A(cycleCanLeave(root));A(!hasCycleEdits(root));
 life.abort();
});
test('Ученик видит только своё упражнение к сроку, не видит настройки учителя и не отправляет черновик заметки',async()=>{
 const sent=[],runId=randomUUID();
 const {root,box,message,life,click,env,navigated}=fixture('student',async(path,method,body)=>{
   if(method!=='POST')return {...review,today:'2027-01-16',card,track:'basic',upcoming:[one]};
   sent.push(body);return {ok:true,runId};
 });
 await mountCycle(root,env,{...run,kind:'mock'},life.signal);
 A.match(box.innerHTML,/Мой маршрут · Основа/);A.match(box.innerHTML,/С 21 янв/);
 A.doesNotMatch(box.innerHTML,/Назначить маршрут|cy-why|data-cycle="plan"|<img>|<script>/);
 A.equal((box.innerHTML.match(/data-cycle="launch"/g)||[]).length,1);
 click('launch',card.targets[0].id);await settle();
 A.equal(sent[0].targetId,card.targets[0].id);A.equal(navigated[0],'courses/profile/run/'+runId);
 box.match={'[data-cycle-panel]':{dataset:{cyclePanel:'plan'}}};box.dispatchEvent(new Event('input'));
 A(hasCycleEdits(root));click('launch',card.targets[0].id);await settle();
 A.equal(sent.length,1);A.match(message.textContent,/заметку/);
 life.abort();
});
test('Фильтр журнала сохраняет ученика; счётчик просрочки, повторов и названия безопасны',async t=>{
 const before=globalThis.location;
 globalThis.location=new URL('http://127.0.0.1/#courses/profile/runs/all/'+run.studentId);
 t.after(()=>{if(before===undefined)delete globalThis.location;else globalThis.location=before});
 const sample={studentId:run.studentId,runId:run.id,kind:'mock',score:17,possible:32,
  track:'regular',title:'Пробник <script>',learner:'Аня <img>',priorities:card.priorities,
  planned:true,scheduled:1,submittedAt:one.dueAt,closed:0,steps:[{phase:'retest',skill:'Угол',day:'2027-02-01'}]};
 const {root,box,life,env}=fixture('teacher',async path=>{
   A.equal(path,'courses/profile/cycle?studentId='+run.studentId);
   return {today:'2027-02-02',entries:[sample,{...sample,runId:randomUUID(),steps:[]}]};
 });
 await mountJournal(root,env,'profile',life.signal);
 A.match(box.innerHTML,/Просрочено: 1/);A.match(box.innerHTML,/Угол · 2/);
 A.match(box.innerHTML,new RegExp('skills/one/'+run.studentId));A.doesNotMatch(box.innerHTML,/<img>|<script>/);
 life.abort();box.innerHTML='Другой экран';
 await mountJournal(root,env,'profile',life.signal);A.equal(box.innerHTML,'Другой экран');
});
