import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import test from 'node:test';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {issueAccountKey,registrationPolicy,inviteCSV} from '../server/identity.mjs';
import {clientAddress,credentialFor,cookie} from '../server/access.mjs';
import {csvCell} from '../server/course-ops.mjs';
import {invitationTable,teacherActions,studentActions} from '../public/identity.js';

test('Операции: безопасный CSV, права, граница прокси и куки',()=>{
 A.deepEqual(inviteCSV('\uFEFFимя;email;класс\r\n"Оля; ""А""";A@example.test;9А\r\n'),[{name:'Оля; "А"',email:'a@example.test',group:'9А'}]);
 A.deepEqual(inviteCSV('name,email,class\nВася,user@example.test,'),[{name:'Вася',email:'user@example.test',group:''}]);
 for(const x of ['','name,email,class\nBad,not-an-address,','имя;email;класс\nМила;m@a.test;9\nАня;M@a.test;9','имя;email;класс\n"Оля;a@b.test;A'])A.throws(()=>inviteCSV(x));
 A.equal(csvCell(' =SUM(2+2)'),'"\u0027 =SUM(2+2)"');A.equal(csvCell('Оля "А"'),'"Оля ""А"""');
 A.match(invitationTable([{name:'@Bad',email:'m@example.test',group:'10А',token:'abc'}],'https://school.test'),/'@Bad/);
 A.match(teacherActions(),/Распределить пробники/);
 A.match(studentActions(randomUUID(),'" onclick=foo'),/data-name="&quot; onclick=foo"/);
 const req={socket:{remoteAddress:'::ffff:127.0.0.1'},headers:{'x-forwarded-for':'192.0.2.87, 192.0.2.3, 10.1.1.1'}};
 A.equal(clientAddress(req,{}),'127.0.0.1');
 A.equal(clientAddress(req,{TRUSTED_PROXY_IPS:'127.0.0.1,10.1.1.1'}),'192.0.2.3');
 A.equal(clientAddress({...req,headers:{'x-forwarded-for':'no ip'}},{TRUSTED_PROXY_IPS:'127.0.0.1'}),'127.0.0.1');
 A.match(cookie('test',true,false,true),/Max-Age=2592000;.*Secure/);
 A.match(cookie('test',false,true,true),/Max-Age=43200;/);
 A.equal(registrationPolicy({}),null);
 A.throws(()=>registrationPolicy({PRIVACY_POLICY_URL:'javascript:void(0)'}));
});

test('Операции: подтверждение CSV, приглашения, варианты, события, экспорт, одноразовое восстановление и смена пароля',async()=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только временная тестовая БД');
 const admin=new pg.Client({connectionString:process.env.DATABASE_URL}),schema='qa_ops_'+randomUUID().replaceAll('-','');
 await admin.connect();const folder=await mkdtemp(join(tmpdir(),'theoremika-ops-'));
 let app;
 try{
  await admin.query('CREATE SCHEMA '+schema);
  const dbURL=new URL(process.env.DATABASE_URL);dbURL.searchParams.set('options','-c search_path='+schema);
  app=await service({DATABASE_URL:dbURL.href,TEST_ACCOUNTS:'0',COURSES_REQUIRED:'1',FILES_DIR:folder,
    PRIVACY_POLICY_URL:'https://school.test/policy',PRIVACY_POLICY_VERSION:'v1',
    PRIVACY_CONSENT_TEXT:'Даю согласие на обработку данных для показа тестового кабинета.'});
  const db=app.db;
  const addr=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
  const base='http://127.0.0.1:'+addr.port;
  async function req(path,body,session,status=200){
   const headers={'x-theoremika':'1',origin:base,'content-type':'application/json'};
   if(session)headers.cookie=session;
   const res=await fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers,body:JSON.stringify(body)});
   const data=await res.json();
   A.equal(res.status,status,path+' '+JSON.stringify(data?.message||''));
   A.match(res.headers.get('cache-control')||'',/no-store/);
   if(path==='login'&&status===200)return res.headers.get('set-cookie');
   return data;
  }
  const login=async(user,setting={})=>req('login',{email:user.email,password:user.password,...setting});
  const cookieOnly=value=>value.split(';')[0];
  const owner={email:'teacher-ops@example.test',name:'Оператор',token:await issueAccountKey(db,'owner'),password:randomUUID()};
  const policy=await req('identity/policy');A.equal(policy.policy.version,'v1');
  await req('identity/owner',owner,null,422);
  await req('identity/owner',{...owner,consentVersion:'v1'});
  const normal=await login(owner,{remember:true,shared:true});A.match(normal,/Max-Age=43200/);
  const persistent=await login(owner,{remember:true});A.match(persistent,/theoremika_private_v41=.*Max-Age=2592000/);
  const teacher=cookieOnly(persistent);
  const alt={email:'other-operator@example.test',password:randomUUID()};
  await db.query("INSERT INTO accounts(email,display_name,role,credential) VALUES($1,'Чужой','teacher',$2)",[alt.email,await credentialFor(alt.password)]);
  const other=cookieOnly(await login(alt));
  const csv='имя;email;класс\n=Лена;el@example.test;9А\nБорис;bo@example.test;9А\nСаша;sa@example.test;9А\nЛёня;le@example.test;9А';
  const bulk=body=>req('identity/batch',{csv,...body},teacher);
  const preview=await bulk({confirm:false});A.equal(preview.preview.length,4);A.ok(!preview.preview[0].token);
  await req('identity/batch',{csv,confirm:true,proof:'bad'},teacher,409);
  A.equal((await db.query("SELECT count(*)::int AS n FROM accounts WHERE role='student'")).rows[0].n,0);
  const created=(await bulk({confirm:true,proof:preview.proof})).created;
  A.equal(created.length,4);
  await req('identity/batch',{csv},teacher,409);
  A.equal((await db.query('SELECT count(*)::int AS n FROM memberships')).rows[0].n,0);
  const learners=[];
  for(const entry of created){
   const person={email:entry.email,password:randomUUID(),token:entry.token};
   await req('identity/activate',{...person,consentVersion:'old'},null,422);
   await req('identity/activate',{...person,consentVersion:'v1'});
   learners.push(person);
  }
  const learner=learners[0],student=cookieOnly(await login(learner));
  A.equal((await db.query('SELECT count(*)::int AS n FROM ops_consent')).rows[0].n,5);
  const home=await req('today',undefined,teacher),group=home.groups[0].id;
  A.equal(home.memberships.filter(m=>m.group_id===group).length,4);
  const uid=home.students.find(p=>p.email===learner.email).id;
  await req('identity/batch',{csv},student,403);
  await req('identity/reset-student',{student:uid,current:alt.password},other,404);
  await req('identity/reset-student',{student:uid,current:'wrong'},teacher,403);
  await req('ops/journal',undefined,student,403);
  await req('ops/journal?student='+uid,undefined,other,404);
  await req('courses/oge/enroll',{active:true,studentIds:home.students.map(s=>s.id)},teacher);
  const dueAt=new Date(Date.now()+3600*1000).toISOString(),spec={groupId:group,courseId:'oge',exclusive:true,dueAt};
  await req('ops/variants',spec,other,404);await req('ops/variants',spec,student,403);
  const see=await req('ops/variants',spec,teacher);
  A.equal(see.list.length,4);A.equal(see.skip.length,0);
  A.deepEqual(see.list.map(v=>v.setId),['mock-a','mock-c','mock-d','mock-a']);
  await req('ops/variants',{...spec,confirm:true,proof:'x'},teacher,409);
  const confirm={...spec,confirm:true,proof:see.proof};
  A.equal((await req('ops/variants',confirm,teacher)).assigned,4);
  A.equal((await req('ops/variants',confirm,teacher)).already,true);
  A.equal((await req('ops/variants',spec,teacher)).skip.length,4);
  const myForm=see.list.find(q=>q.student===uid).setId;
  const feed=await req('ops/updates',undefined,student);
  A.equal(feed.unread,1);A.match(feed.items[0].href,new RegExp(myForm+'$'));
  A.equal((await req('ops/read',{keys:feed.items.map(n=>n.key)},student)).unread,0);
  const run=await req('courses/oge/start',{setId:myForm,requestId:randomUUID()},student);
  const written=run.tasks.find(q=>q.type==='written');
  const draft='Только мой черновик';
  const active=await req('courses/runs/'+run.id+'/draft',{version:run.version,answers:{[written.id]:draft}},student);
  const before=await req('ops/journal',undefined,teacher);A.equal(before.count,4);
  A.ok(!before.csv.includes(draft));A.ok(before.csv.includes("'=Лена"));
  const attempt=await req('courses/runs/'+run.id+'/submit',{version:active.version,answers:{[written.id]:draft}},student);
  A.equal(attempt.status,'pending');
  A.equal((await req('ops/updates',undefined,teacher)).items.filter(q=>q.href.includes(run.id)).length,1);
  A.equal((await req('ops/updates',undefined,other)).unread,0);
  const row=await req('ops/journal?student='+uid,undefined,teacher);A.equal(row.count,1);A.match(row.csv,/На проверке/);A.ok(!row.csv.includes(draft));
  A.equal((await req('ops/journal',undefined,other)).count,0);
  await req('courses/runs/'+run.id+'/review',{version:attempt.version,grades:{[written.id]:{points:1,feedback:'Обоснуй переход.'}}},teacher);
  const own=await req('ops/self',undefined,student);
  A.equal(own.courseAnswers[0].answers[written.id],draft);A.ok(!JSON.stringify(own).includes(learner.password));
  A.equal(own.consents[0].version,'v1');A.ok(!JSON.stringify(own).includes(learners[1].email));
  A.ok((await req('ops/updates',undefined,student)).items.some(n=>n.kind==='Работа проверена'));
  const request=(await req('ops/privacy',{action:'request'},student)).request;
  A.equal((await req('ops/status',undefined,other)).privacy.length,0);
  await req('ops/privacy',{action:'received',id:request.id},other,404);
  A.equal((await req('ops/privacy',{action:'received',id:request.id},teacher)).privacy[0].outcome,'received');
  A.ok(!(await req('ops/privacy',{action:'cancel'},student)).request);
  const reset=async()=>(await req('identity/reset-student',{student:uid,current:owner.password},teacher)).token;
  const previous=await reset(),next=await reset(),newData={email:learner.email,password:randomUUID()};
  await req('identity/reset',{...newData,token:previous},null,410);
  await req('identity/reset',{...newData,token:next});await req('identity/reset',{...newData,token:next},null,410);
  await req('today',undefined,student,401);
  const s2=cookieOnly(await login(newData)),newPassword=randomUUID(),leftover=await reset();
  await req('identity/password',{current:newData.password,password:newPassword},s2);
  await req('today',undefined,s2,401);
  await req('identity/reset',{...newData,token:leftover},null,410);
  await req('login',newData,null,401);
  await login({...newData,password:newPassword});
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE')}finally{await admin.end();await rm(folder,{recursive:true,force:true})}
 }
});

