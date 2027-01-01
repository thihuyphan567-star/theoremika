/** Browser-independent checks for student/teacher calendar affordances.
 * Use npm run build first, exactly as with the other client tests. */
import test from 'node:test';
import {strict as A} from 'node:assert';
import {bindSchedule,dateMode,schedulePanel,setTime,weekInfo} from '../public/course-calendar.js';
import {dialog,lesson} from '../public/classroom.js';

class ElementStub extends EventTarget {
 isConnected=true;
 innerHTML='';
 attrs={};
 children={};
 querySelector(k){return this.children[k]??null}
 setAttribute(k,v){this.attrs[k]=v}
 closest(k){return this.match===k?this:null}
}
const day='2027-01-11',dueAt='2027-01-17T18:00:00.000Z';
const dayData={number:1,start:day,end:'2027-01-17',current:true,dueAt,pause:0};
const plan={startDate:day,version:4,today:day,weeks:[dayData],lessons:[],deadlines:[],automatic:0,undated:0};
const course={id:'oge',weeks:[{number:1,title:'План <img>'}],sets:[{id:'one',week:1}]};
const env=(api,tutor=false)=>({home:{user:{role:tutor?'teacher':'student'}},api,note(){}});
const rendered=()=>new Promise(resolve=>setImmediate(resolve));

test('План: личное назначение, закрытый комплект и ориентир времени различаются',()=>{
 const optional={kind:'practice',week:1,role:'optional',estimated_min:11,available:true};
 const assigned={...optional,assignedToMe:true};
 const locked={...optional,role:'required',available:false,estimated_min:21};
 A.match(setTime(optional),/По желанию.*11 мин/);
 A.match(setTime(assigned),/Назначено.*11 мин/);
 A.doesNotMatch(setTime(locked),/Обязательно/);
 const c={sets:[assigned,locked,optional]};
 A.match(weekInfo(c,dayData,false),/11 мин/);
 A.match(weekInfo(c,dayData,true),/32 мин/);
 A.match(schedulePanel(course,false),/aria-busy="true"/);
 A.match(dateMode(),/type="checkbox" disabled/);
});

test('Ученик видит ближайший срок даже при долгах, может повторить запрос и не видит настроек',async()=>{
 const root=new ElementStub(),box=new ElementStub(),life=new AbortController();
 root.children['#course-calendar']=box;
 let calls=0;
 const api=async(path,method)=>{
  A.equal(path,'calendar/oge');A.equal(method,'GET');
  if(!calls++)throw Error('Повторить соединение');
  return {...plan,deadlines:['Долг №1','Долг №2','На завтра'].map((title,i)=>({setId:'s'+i,title,dueAt,overdue:i<2,count:1}))};
 };
 bindSchedule(root,env(api),course,life.signal);
 await rendered();
 A.match(box.innerHTML,/data-cal-refresh/);
 box.match='[data-cal-refresh]';box.dispatchEvent(new Event('click'));await rendered();
 A.equal(calls,2);A.equal(box.attrs['aria-busy'],'false');
 A.match(box.innerHTML,/Просрочено/);A.match(box.innerHTML,/Эта неделя/);
 A.match(box.innerHTML,/href="\/api\/calendar\/oge.ics"/);
 A.match(box.innerHTML,/не обновляется сам/);
 A.doesNotMatch(box.innerHTML,/<img>|cal-settings|data-cal-save/);
 A(box.innerHTML.indexOf('На завтра')<box.innerHTML.indexOf('<details>'));
 life.abort();box.dispatchEvent(new Event('click'));A.equal(calls,2);
});

test('Настройка преподавателя: пауза отправляется как число, старая вкладка не обновляет экран',async()=>{
 const root=new ElementStub(),box=new ElementStub(),life=new AbortController();
 root.children['#course-calendar']=box;
 const field=value=>({value,validity:{valid:true},reportValidity:()=>true});
 box.children={'#cal-start':field(day),'#cal-pause-week':field('2'),'#cal-pause-days':field('7'),
  '#cal-preview':new ElementStub(),'#cal-adopt':{checked:true}};
 const sent=[];
 let resolveSave;
 const api=async(_path,method,body)=>{
  if(method==='GET')return {...plan,weeks:[dayData,{...dayData,number:2,current:false}],undated:3};
  sent.push(body);
  return new Promise(resolve=>{resolveSave=resolve});
 };
 bindSchedule(root,env(api,true),course,life.signal);
 await rendered();
 A.match(box.innerHTML,/Настроить даты и каникулы/);
 A.match(box.children['#cal-preview'].textContent,/25–31/);
 box.match='[data-cal-save]';
 box.dispatchEvent(new Event('click'));box.dispatchEvent(new Event('click'));
 A.deepEqual(sent,[{version:4,startDate:day,week:2,pauseDays:7,adoptUndated:true}]);
 life.abort();box.innerHTML='Другой экран';resolveSave(plan);await rendered();
 A.equal(box.innerHTML,'Другой экран');
});

test('Переключение срока не стирает ручное значение; календарь без даты не разрешает автоназначение',async t=>{
 const old=globalThis.location;globalThis.location=new URL('http://localhost/#courses/oge/set/one');
 t.after(()=>{if(old===undefined)delete globalThis.location;else globalThis.location=old});
 for(const active of [false,true]){
  const root=new ElementStub(),mode=new ElementStub(),input=new ElementStub(),label=new ElementStub();
  const life=new AbortController();
  const value='2027-01-12T13:15';input.value=value;
  root.children={'#calendar-auto-due':mode,'#co-deadline':input,'#calendar-auto-note':label};
  bindSchedule(root,env(async()=>({...plan,weeks:[{...dayData,dueAt:active?dueAt:null}]}),true),course,life.signal);
  await rendered();A.equal(mode.disabled,!active);
  if(!active)A.match(label.innerHTML,/Сначала задай дату/);
  else{
   mode.checked=true;mode.dispatchEvent(new Event('change'));
   A.equal(input.value,'');A(input.disabled);
   mode.checked=false;mode.dispatchEvent(new Event('change'));
   A.equal(input.value,value);A(!input.disabled);
  }
  life.abort();
 }
});

test('Урок: HTTPS открывается без передачи адреса страницы; отменённый созвон недоступен',()=>{
 const ref={id:'one',title:'План',duration:60,group_id:'g',group_name:'А',starts_at:dueAt,
  course_id:'oge',course_week:3,meeting_url:'https://meet.example.test/session?x=1&y=2'};
 const h={students:[],works:[],memberships:[],sets:[],lessons:[ref],user:{role:'student'}};
 const html=lesson(h,'one');
 A.match(html,/Подключиться/);A.match(html,/rel="noopener noreferrer"/);A.match(html,/referrerpolicy="no-referrer"/);
 A.match(html,/href="#courses\/oge\/week\/3"/);A.match(html,/x=1&amp;y=2/);
 A.match(dialog(h,'lesson','one',''),/name="course_week"/);
 ref.cancelled=true;
 A.doesNotMatch(lesson(h,'one'),/Подключиться|meet.example.test/);
 ref.cancelled=false;ref.meeting_url='javascript:void(0)';
 A.doesNotMatch(lesson(h,'one'),/Подключиться|javascript:/);
});
