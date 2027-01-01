import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {migrate} from '../server/access.mjs';
import {learningState,dayOf,plus} from '../server/learning-state.mjs';
import {normalize} from '../server/studio.mjs';

const day='2026-12-01';
const record=(n,family,extra={})=>{
 const id=randomUUID();
 return {work_id:id,attempt_id:randomUUID(),title:'Пример',prompt:id,skill_id:'slope',family_id:family,type:'number',
  at:plus(day,n)+'T08:00:00Z',ordinal:1,automatic:true,decision:'accepted',revision:0,...extra};
};
const read=(rows,d)=>learningState({rows,asOf:plus(day,d)}).profile.skills.find(s=>s.id==='slope');

test('Проверяемое действие: календарь, семейства, помощь и правила 1/3/7/21/60',()=>{
 A.equal(dayOf('2026-12-01T20:59:59Z'),'2026-12-01');
 A.equal(dayOf('2026-12-01T21:00:00Z'),'2026-12-02');
 A.equal(read([],0).status,'empty');
 const assisted=record(0,'first',{used_help:true});
 A.equal(read([assisted],0).status,'learning');
 A.equal(read([assisted],0).next_date,plus(day,1));
 const supplied=record(0,'first',{ordinal:2}),first=record(1,'first'),same=record(4,'first'),other=record(4,'table');
 A.equal(read([supplied,first],1).status,'independent');
 A.equal(read([supplied,first],1).next_date,plus(day,4));
 A.equal(read([supplied,first,same],4).status,'independent');
 A.equal(read([first,record(4,'')],4).status,'independent');
 A.equal(read([first,record(3,'table')],3).status,'independent');
 A.equal(read([first,record(4,'table',{prompt:first.prompt})],4).status,'independent');
 A.equal(read([first,record(4,'table',{type:'choice'})],4).status,'independent');
 A.equal(read([first,record(4,'table',{ordinal:2})],4).status,'independent');
 A.equal(read([first,record(4,'table',{voided:true,void_reason:'Ключ отозван'})],4).status,'independent');
 const valid=[first,other];
 A.equal(read(valid,4).status,'confirmed');
 A.equal(read(valid,4).next_date,plus(day,11));
 A.equal(read(valid,4).freshness,'fresh');
 A.equal(read(valid,11).freshness,'due');
 A.equal(read(valid,12).freshness,'overdue');
 A.equal(read([...valid,record(9,'first')],10).next_date,plus(day,11));
 const returned=[...valid,record(11,'first')];
 A.equal(read(returned,12).next_date,plus(day,32));
 A.equal(read([...returned,record(32,'table')],32).next_date,plus(day,92));
 const miss=record(6,'first',{decision:'clarify'}),otherMiss=record(7,'table',{decision:'clarify'});
 A.equal(read([...valid,miss],6).status,'confirmed');
 A.equal(read([...valid,miss],6).recheck,true);
 A.equal(read([...valid,miss],6).next_date,plus(day,7));
 A.equal(read([...valid,miss,otherMiss],7).need_help,true);
 A.equal(read([...valid,miss,otherMiss,record(8,'first')],8).need_help,false);
 A.equal(normalize({title:'Число',prompt:'Вопрос',type:'number',skill:'Наклон прямой',answer:1}).skill_id,'slope');
 A.throws(()=>normalize({title:'Число',prompt:'Вопрос',type:'written',practice:true,skill_id:'slope'}));
});

test('Рекомендации не вытесняют домашку, не дублируют просмотренное и не обходят отсрочку',()=>{
 const make=(key,id,minutes)=>({item:{skill_id:id,minutes,title:key,prompt:key,familyId:key},external_id:key,version:key,itemKey:key});
 const material=[make('coord','coordinates',3),make('slope','slope',6),make('other','intercept',6)];
 const one=learningState({bank:material,asOf:day}).profile;
 A.deepEqual(one.recommendations.map(q=>q.skill_id),['coordinates']);
 A.equal(one.skills[1].available,false);
 const rows=[record(0,'pair',{skill_id:'coordinates'})],asOf=plus(day,1);
 const state=(options={})=>learningState({bank:material,rows,asOf,...options}).profile;
 A.equal(state().recommendations.length,1);
 A.ok(state().recommendations.reduce((a,b)=>a+b.minutes,0)<=10);
 const works=[{id:'one',prompt:'private',status:'pending',practice:false,skill_id:'slope'}];
 A.ok(!state({works}).recommendations.some(q=>q.skill_id==='slope'));
 A.ok(!state({delays:[{skill_id:'slope',resume_on:plus(day,2)}]}).recommendations.some(q=>q.skill_id==='slope'));
 A.ok(!state({works:[{id:'two',prompt:'slope',status:'accepted',practice:false}]}).recommendations.some(q=>q.skill_id==='slope'));
});

test('HTTP × PostgreSQL: личная карта, история зачёта, возврат, подсказки, лаборатории и перезапуск',async t=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только тестовая база: укажи TEST_ACCOUNTS=1');
 const dbURL=new URL(process.env.DATABASE_URL),scope='qa_learning_'+randomUUID().replaceAll('-','');
 const admin=new pg.Client({connectionString:dbURL.href});await admin.connect();
 const folder=await mkdtemp(join(tmpdir(),'theoremika-learning-'));
 let app;
 try{
  await admin.query('CREATE SCHEMA '+scope);
  dbURL.searchParams.set('options','-c search_path='+scope);
  app=await service({DATABASE_URL:dbURL.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',FILES_DIR:folder});
  A.equal((await app.db.query('select current_schema() s')).rows[0].s,scope);
  t.diagnostic('PostgreSQL: '+(await app.db.query('show server_version')).rows[0].server_version);
  const addr=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
  const base='http://127.0.0.1:'+addr.port;
  async function send(method,path,body,cookie,status=200){
   const headers={'x-theoremika':'1',origin:base};if(cookie)headers.cookie=cookie;
   if(body&&!(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}
   const res=await fetch(base+'/api/'+path,{method,headers,body});
   A.equal(res.status,status,method+' '+path+' '+(res.status!==status?await res.clone().text():''));
   return res;
  }
  const login=async(token,password='Mock-Group-52')=>(await send('POST','login',{email:token+'@example.test',password})).headers.get('set-cookie').split(';')[0];
  const get=async(path,cookie,status=200)=>(await send('GET',path,null,cookie,status)).json();
  const post=async(path,data,cookie,status=200)=>(await send('POST',path,data,cookie,status)).json();
  const tc=await login('teacher','Mock-Sigma-41'),sc=await login('sasha'),vc=await login('vera');
  const home=await get('today',sc),teacher=await get('today',tc);
  const sid=home.user.id,vid=(await get('today',vc)).user.id;
  const report=async(c=sc)=>(await get('today',c)).learning;
  const status=async(id,c=sc)=>(await report(c)).skills.find(s=>s.id===id);
  A.equal(Object.keys(teacher.class_learning).length,10);
  A.deepEqual(home.class_learning,{});
  A.equal(home.learning.skills.length,3);
  const roundTrip=await post('import',{pack:{schemaVersion:2,tasks:teacher.bank.map(({version,ordinal,...q})=>q)},confirm:false},tc);
  A.equal(roundTrip.items.length,25);
  A.ok(roundTrip.items.every(q=>q.action==='skip'));
  A.deepEqual(home.learning.skills.map(s=>s.status),['confirmed','independent','empty']);
  A.equal(home.learning.skills[1].freshness,'due');
  A.equal(home.learning.recommendations[0].title,'Наклон по таблице');
  A.equal(home.learning.recommendations[0].minutes,4);
  A.equal(home.learning.xp,50);
  A.equal(home.learning.level,2);
  A.equal(teacher.class_learning[sid].xp,50);
  A.equal(teacher.class_learning[vid].xp,0);
  A.ok(!JSON.stringify(home.learning).includes(vid));
  await post('practice',{skill_id:'slope'},tc,403);
  await post('practice',{skill_id:'unknown'},sc,422);
  const delay=await post('later',{skill_id:'intercept'},sc);
  A.equal(delay.resume_on,plus(home.learning.as_of,1));
  A.equal((await report()).recommendations.length,1);
  const practice=()=>post('practice',{skill_id:'slope'},sc);
  const [a,b]=await Promise.all([practice(),practice()]);
  A.equal(a.id,b.id);
  const path='works/'+a.id,w=await get(path,sc);
  A.equal(w.skill_id,'slope');A.equal(w.familyId,'rate-table');A.equal(w.practice,true);
  A.ok(!Object.hasOwn(w,'hint')&&!Object.hasOwn(w,'key')&&!Object.hasOwn(w,'criterion'));
  A.equal(w.hint_used,false);A.equal(w.has_hint,true);
  await get(path,vc,404);await post(path+'/hint',{},vc,404);await post(path+'/hint',{},tc,403);
  const submit=async(w,answer,cookie)=>{
   const f=new FormData();f.set('version',w.version);f.set('answer',answer);if(w.latest)f.set('previous',w.latest);
   return (await send('PUT','works/'+w.id+'/attempts/'+randomUUID(),f,cookie)).json();
  };
  const receipt=await submit(w,'−1,5',sc);
  A.equal((await status('slope')).status,'confirmed');
  A.equal((await status('slope')).next_date,plus(home.learning.as_of,7));
  A.equal((await report()).xp,80);
  await post(path+'/hint',{},sc,409);
  await post(path+'/void',{voided:true,reason:'Проверить ключ'},vc,403);
  const voidBody={voided:true,reason:'В условии было неверное значение'};
  await post(path+'/void',voidBody,tc);await post(path+'/void',voidBody,tc);
  A.equal((await status('slope')).status,'independent');
  A.equal((await report()).xp,50);
  A.equal((await get(path,sc)).credit_history.length,1);
  A.equal((await status('slope')).evidence[0].kind,'void');
  await post(path+'/void',{voided:false,reason:'Проверка пройдена'},tc);
  A.equal((await status('slope')).status,'confirmed');
  const revise=path+'/revisions/'+receipt.id;
  await post(revise,{revision:0,decision:'clarify',question:'Как получился знак?',reason:'Нужен ход решения'},tc);
  A.equal((await status('slope')).status,'independent');
  await post(revise,{revision:1,decision:'accepted',question:'',reason:'Знак проверен'},tc);
  A.equal((await status('slope')).status,'confirmed');
  const star=await post('practice',{skill_id:'slope',challenge:true},sc);
  const challenge=await get('works/'+star.id,sc);
  A.equal(challenge.challenge,true);A.equal(challenge.title,'Параллель с параметром');
  await submit(challenge,'-13',sc);A.equal((await get('works/'+star.id,sc)).status,'accepted');
  A.equal((await status('slope')).challenge,null);
  const first=await post('practice',{skill_id:'coordinates'},vc);
  const h='works/'+first.id+'/hint',viewed=await post(h,{},vc);
  A.ok(viewed.hint);A.deepEqual(viewed,await post(h,{},vc));
  A.equal((await status('coordinates',vc)).status,'empty');
  const task=await get('works/'+first.id,vc);
  A.equal(task.hint_used,true);
  await submit(task,'-3',vc);
  A.equal((await status('coordinates',vc)).status,'learning');
  A.equal((await status('coordinates',vc)).evidence[0].kind,'assisted');
  A.equal((await report(vc)).xp,0);
  const manual={schemaVersion:2,tasks:[{title:'Покажи шаг',type:'written',prompt:'Как определить b по пересечению?',skill_id:'intercept',familyId:'manual'}]};
  const imported=await post('import',{pack:manual,confirm:true},tc);
  const setId=randomUUID();
  await post('sets',{id:setId,group_id:teacher.groups[0].id,students:[sid],title:'Одна работа',due_at:new Date(Date.now()+3600000).toISOString(),
    tasks:[imported.items[0].version],confirm:true},tc);
  const written=(await get('today',sc)).works.find(r=>r.set_id===setId);
  A.equal((await status('intercept')).evidence.length,0);
  A.equal((await status('intercept')).remaining,6); // private written homework is never offered as free practice
  const firstWritten=await submit(written,'Объяснение',sc);
  A.equal((await status('intercept')).status,'empty');A.equal((await status('intercept')).pending,true);
  const feedback='works/'+written.id+'/reviews/';
  await post(feedback+firstWritten.id,{decision:'clarify',question:'Какова абсцисса этой точки?'},tc);
  const again=await submit(await get('works/'+written.id,sc),'Абсцисса равна нулю.',sc);
  await post(feedback+again.id,{decision:'accepted'},tc);
  A.equal((await status('intercept')).status,'learning');
  A.ok((await status('intercept')).evidence.every(e=>e.kind!=='independent'));
  const experience=(await report()).xp;
  const example={experiment:'rings',ax:0,ay:1,bx:1,by:0,prediction:'same',reflection:'Ожидал другую прямую'};
  const created=await post('lab',example,sc);
  A.equal(created.reflection,example.reflection);A.ok(created.id&&created.createdAt);
  await post('lab',{...example,bx:0,by:1},sc,422);
  await post('lab',{...example,bx:8},sc,422);
  await post('lab',{...example,prediction:'none'},sc,422);
  await post('lab',{...example,experiment:'parallel',ax:0,ay:-1,bx:2,by:0,prediction:'all'},sc);
  await post('lab',{...example,experiment:'area',ax:1,ay:2,bx:1,by:-6,prediction:'same'},sc);
  A.equal((await get('lab',sc)).snapshots.length,3);
  A.equal((await get('lab',vc)).snapshots.length,0);
  A.equal((await get('lab',tc)).snapshots.length,0);
  A.equal((await report()).xp,experience);
  // A second application start must neither reset progress nor reissue a sample.
  await migrate(app.db,true,true);
  A.equal((await get('lab',sc)).snapshots.length,3);
  A.equal((await report()).xp,experience);
  A.equal((await get('today',tc)).class_learning[sid].skills[1].status,'confirmed');
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE')}finally{await admin.end();await rm(folder,{force:true,recursive:true})}
 }
})
