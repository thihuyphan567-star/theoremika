import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {migrate,cookie,credentialFor,currentHash} from '../server/access.mjs';
import {issueAccountKey} from '../server/identity.mjs';
import {digest} from '../server/common.mjs';

const cli=fileURLToPath(new URL('../server/provision.mjs',import.meta.url));
const run=promisify(execFile);

// Fetch only local URLs declared by the release. A missing JS chunk would
// otherwise leave a blank page while the database and /health both look fine.
async function verifyPublicShell(base,req,html){
 const files=new Set([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.startsWith('#')));
 const local=(path,from)=>{
  const u=new URL(path,new URL(from,base));
  A.equal(u.origin,base,'Вход зависит от внешнего ресурса');
  return u.pathname;
 };
 for(const name of files){
  const path=local(name,'/');
  const response=await req(path);
  const type=response.headers.get('content-type')||'';
  if(path.endsWith('.js')){
   A.match(type,/javascript/);
   const js=await response.text();
   for(const m of js.matchAll(/^import\s+(?:.*?\s+from\s*)?['"]([^'"]+)['"]/gm))files.add(local(m[1],path));
  }else if(path.endsWith('.css')){
   A.match(type,/^text\/css/);
   for(const m of (await response.text()).matchAll(/url\(\s*["']?([^)"']+\.woff2)["']?\s*\)/g))files.add(local(m[1],path));
  }else{
   if(path.endsWith('.woff2'))A.match(type,/^font\/woff2/);
   if(path.endsWith('.svg'))A.match(type,/^image\/svg\+xml/);
   A.ok((await response.arrayBuffer()).byteLength>0);
  }
 }
 for(const path of ['/app.js','/identity.js','/ui.js','/courses.js','/courses-run.js','/courses-text.js','/courses.css','/vendor/katex/katex.min.js']){
  A.ok(files.has(path),'Нет зависимости '+path);
 }
}


// Never run account provisioning on the tester's own schema. A QA database
// and this random schema are both mandatory, even for the migration checks.
async function isolated(task,demo=false){
 A.equal(process.env.TEST_ACCOUNTS,'1','Только тестовая база: укажи TEST_ACCOUNTS=1');
 const dbURL=new URL(process.env.DATABASE_URL);
 const scope='qa_auth_'+randomUUID().replaceAll('-','');
 const admin=new pg.Client({connectionString:dbURL.href});await admin.connect();
 const folder=await mkdtemp(join(tmpdir(),'theoremika-access-'));
 let app;
 try{
  await admin.query('CREATE SCHEMA '+scope);
  dbURL.searchParams.set('options','-c search_path='+scope);
  const options={DATABASE_URL:dbURL.href,TEST_ACCOUNTS:demo?'1':'0',GROUP_FIXTURE:demo?'1':'0',FILES_DIR:folder};
  app=await service(options);
  A.equal((await app.db.query('SELECT current_schema() AS s')).rows[0].s,scope);
  const addr=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
  const base='http://127.0.0.1:'+addr.port;
  async function req(path,body,session,status=200,extra={}){
    const headers={'x-theoremika':'1',origin:base,...extra};
    if(session)headers.cookie=session;
    if(body!==undefined)headers['content-type']='application/json';
    const method=body===undefined?'GET':'POST';
    const response=await fetch(base+path,{method,headers,body:JSON.stringify(body)});
    A.ok([status].flat().includes(response.status),method+' '+path+' → '+response.status);
    A.match(response.headers.get('cache-control')||'',/no-store/);
    A.equal(response.headers.get('referrer-policy'),'no-referrer');
    return response;
  }
  async function command(mode,email,overrides={}){
    const {stdout,stderr}=await run(process.execPath,[cli,mode,...(email?[email]:[])],{
      env:{...process.env,...options,APP_ORIGIN:base,PUBLIC_URL:'',...overrides}
    });
    A.equal(stderr,''); A.equal(stdout.trim().split('\n').length,1);
    return stdout.trim();
  }
  async function login(email,password){
    const headers=(await req('/api/login',{email,password})).headers;
    const value=headers.get('set-cookie');
    A.match(value,/HttpOnly/);A.match(value,/SameSite=Lax/);
    return value.split(';')[0];
  }
  const today=async session=>(await req('/api/today',undefined,session)).json();
  await task({db:app.db,base,command,req,login,today});
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE')}finally{await admin.end();await rm(folder,{force:true,recursive:true})}
 }
}

// A section is not a full mock. Exercise private invitation → assignment →
// marking, including the two different assessment models in the plans.
async function checkPrivateSection(req,c,student,teacher,studentId) {
 const [week,minutes,positions,points]={
   oge:[13,120,[20,21,22,23,24,25],12],
   profile:[13,120,[13,14,15,16,17],12],
   base:[15,90,[19,19,20,20,21,21],6]
 }[c.id];
 const s=c.sets.find(a=>a.week===week && ['section','quiz'].includes(a.kind) && a.durationMinutes===minutes);
 A(s,c.id+': нет отдельного среза недели '+week);
 A.equal(s.available,false);A.equal(s.possible,points);
 const route='/api/courses/'+c.id,request={setId:s.id,requestId:randomUUID()};
 await req(route+'/start',request,student,404);
 const dueAt=new Date(Date.now()+86400000).toISOString();
 const assign=active=>req(route+'/assign',{studentIds:[studentId],setId:s.id,active,dueAt:active?dueAt:null},teacher);
 await assign(true);
 const first=await (await req(route+'/start',request,student)).json();
 A.deepEqual(first.tasks.map(q=>q.position),positions);
 A.equal(first.dueAt,dueAt);
 A.equal(Date.parse(first.expiresAt)-Date.parse(first.startedAt),minutes*60000);
 const path='/api/courses/runs/'+first.id;
 await assign(false);await req(path,undefined,student,404);
 await assign(true);
 const restored=await (await req(route+'/start',{...request,requestId:randomUUID()},student)).json();
 A.equal(restored.id,first.id);A.equal(restored.expiresAt,first.expiresAt);
 const keys=(await (await req(route+'/sets/'+s.id,undefined,teacher)).json()).tasks;
 const answers=Object.fromEntries(keys.map(q=>[q.id,q.type==='written'?'Тестовый ответ для проверки очереди.':q.answers[0]]));
 let run=await (await req(path+'/submit',{version:restored.version,answers},student)).json();
 A.equal(run.pending,c.id==='base'?0:positions.length);
 A.equal(run.released,false);A.deepEqual(run.breakdown,[]);
 if(run.pending){
   const first=keys[0];
   run=await (await req(path+'/review',{version:run.version,grades:{[first.id]:{points:first.points}}},teacher)).json();
   A.equal(run.pending,positions.length-1);
   await req(path+'/review',{version:run.version,grades:{},release:true},teacher,409);
 }
 const grades=Object.fromEntries(keys.filter(q=>q.type==='written').slice(1).map(q=>[q.id,{points:q.points}]));
 await req(path+'/review',{version:run.version,grades,release:true},teacher);
 const closed=await (await req(path,undefined,student)).json();
 A.equal(closed.score,points);A.equal(closed.status,'graded');A.equal(closed.released,true);
 A( closed.tasks.every(q=>q.solution) );
}

test('Приватная установка: первый вход, адресные одноразовые ссылки, приостановка и восстановление',async()=>{
 await isolated(async({db,base,command,req,login,today})=>{
   const counts=async()=>Number((await db.query('SELECT COUNT(*) AS n FROM accounts')).rows[0].n);
   A.equal(await counts(),0);
   A.equal((await db.query('SELECT mode FROM installation_mode')).rows[0].mode,'private');
   await A.rejects(migrate(db,true),/Режим базы/);
   A.equal(await counts(),0);
   A.match(cookie('value',true),/; Secure$/);
   const html=await (await req('/')).text();
   A.doesNotMatch(html,/data-fixtures="yes"|Mock-Sigma|Mock-Group/);
   await verifyPublicShell(base,req,html);
   await req('/api/today',undefined,null,401);
   await req('/api/identity/students',{},null,401);
   await req('/api/login',{email:'teacher@example.test',password:'Mock-Sigma-41'},null,401);
   await req('/api/login',{demo:'teacher'},null,400);
   await A.rejects(command('owner',null,{TEST_ACCOUNTS:'1'}),/демонстрационном/);
   await A.rejects(command('owner',null,{APP_ORIGIN:'http://school.example.test'}),/HTTPS/);
   await A.rejects(command('owner',null,{PUBLIC_URL:'http://127.0.0.1:9999'}),/APP_ORIGIN/);
   const old=await command('owner'), fresh=await command('owner');
   A.equal(new URL(fresh).origin,base);
   A.match(new URL(fresh).hash,/^#setup\/[\w-]{43}$/);
   A.notEqual(old,fresh);
   const token=fresh.split('/').at(-1);
   const key=(await db.query('SELECT * FROM account_keys WHERE consumed_at IS NULL')).rows[0];
   A.equal(key.token_hash,digest(token));
   A.equal(JSON.stringify(key).includes(token),false);
   A.ok(Math.abs((key.expires_at-key.created_at)-900000)<1000);
   const owner={email:'Owner@example.test',name:'Учитель',password:randomUUID(),token};
   await req('/api/identity/owner',{...owner,token:old.split('/').at(-1)},null,410);
   await req('/api/identity/owner',{...owner,password:'short'},null,422);
   await req('/api/identity/owner',owner,null,403,{origin:'https://other.example.test'});
   await req('/api/identity/owner',owner,null,403,{'x-theoremika':'0'});
   await req('/api/identity/owner',owner);
   await req('/api/identity/owner',owner,null,410);
   A.equal(await counts(),1);
   A.equal(await command('owner'),base);
   await req('/api/login',{email:owner.email,password:owner.password+' '},null,401);
   const teacher=await login(owner.email,owner.password);
   const dashboard=await today(teacher);
   A.equal(dashboard.user.role,'teacher');
   A.equal(dashboard.students.length,0);
   A.ok(!JSON.stringify(dashboard).includes(owner.password));
   const learner={email:'Student@example.test',name:'Ученик',minutes:15};
   const add=()=>req('/api/identity/students',learner,teacher).then(r=>r.json());
   const invite=await add();
   A.match(invite.token,/^[\w-]{43}$/);
   await req('/api/identity/students',learner,teacher,409);
   const waiting=await today(teacher);
   A.equal(waiting.students[0].state,'waiting');
   A.equal(waiting.students[0].claimed,false);
   A.ok(!JSON.stringify(waiting).includes(invite.token));
   const pupil={email:learner.email,password:randomUUID(),token:invite.token};
   await req('/api/login',pupil,null,401);
   await req('/api/identity/activate',pupil,teacher,409);
   await req('/api/identity/activate',{...pupil,email:'other@example.test'},null,410);
   await db.query("UPDATE invitations SET expires_at=clock_timestamp()-interval '1 minute' WHERE id=$1",[invite.id]);
   await req('/api/identity/activate',pupil,null,410);
   const replace=()=>req('/api/invitations',{student:invite.student,minutes:60},teacher,201).then(r=>r.json());
   const first=await replace(),second=await replace();
   await req('/api/identity/activate',{...pupil,token:first.token},null,410);
   pupil.token=second.token;
   await req('/api/identity/activate',pupil);
   await req('/api/identity/activate',pupil,null,410);
   const student=await login(learner.email,pupil.password);
   const profile=await today(student);
   A.equal(profile.user.id,invite.student);A.equal(profile.user.role,'student');
   A.equal((await today(teacher)).students[0].state,'connected');
   await req('/api/identity/students',learner,student,403);
   await req('/api/identity/access',{student:invite.student,enabled:true},student,403);
   await req('/api/invitations',{student:invite.student,minutes:60},teacher,409);
   // With real course files installed, make sure an invited learner is not
   // auto-enrolled, can join each chosen programme and can be removed again.
   const catalog=(await (await req('/api/courses',undefined,student)).json()).courses;
   if(process.env.COURSES_REQUIRED==='1')A.equal(catalog.length,3);
   for(const c of catalog){
    A.equal(c.enrolled,false);
    const route='/api/courses/'+c.id;
    await req(route,undefined,student,404);
    const enrolled=active=>req(route+'/enroll',{studentIds:[invite.student],active},teacher);
    await enrolled(true);
    const learnerCourse=await (await req(route,undefined,student)).json();
    A.equal(learnerCourse.enrolled,true);A.deepEqual(learnerCourse.roster,[]);
    A.equal(learnerCourse.progress.read,0);
    A.ok(learnerCourse.sets.filter(s=>s.kind==='mock').every(s=>!s.available));
    A.ok(learnerCourse.sets.some(s=>s.kind==='practice'&&s.available));
    const lesson=learnerCourse.weeks[0].lessons[0];
    await req(route+'/read',{lessonId:lesson.id,read:true},student);
    const summary=await (await req(route,undefined,student)).json();
    A.equal(summary.progress.read,1);A.equal(summary.progress.confirmed,0);A.equal(summary.progress.xp,0);
    await enrolled(false);
    await req(route,undefined,student,404);
    await enrolled(true);
    A.equal((await (await req(route,undefined,student)).json()).progress.read,1);
    await checkPrivateSection(req,learnerCourse,student,teacher,invite.student);
   }
   const makeReset=async()=>{const link=await command('reset',pupil.email);A.match(new URL(link).hash,/^#reset\/[\w-]{43}$/);return link.split('/').at(-1)};
   const priorReset=await makeReset();
   const access=enabled=>req('/api/identity/access',{student:invite.student,enabled},teacher);
   await access(false);
   await req('/api/today',undefined,student,401);
   await req('/api/login',pupil,null,401);
   A.equal((await today(teacher)).students[0].enabled,false);
   await access(true);
   await req('/api/today',undefined,student,401);
   await req('/api/identity/reset',{...pupil,token:priorReset},null,410);
   const resumed=await login(learner.email,pupil.password);
   const reset={email:pupil.email,password:randomUUID(),token:await makeReset()};
   await req('/api/identity/reset',{...reset,email:owner.email},null,410);
   await req('/api/identity/reset',reset);
   await req('/api/identity/reset',reset,null,410);
   await req('/api/today',undefined,resumed,401);
   await req('/api/login',pupil,null,401);
   const final=await login(learner.email,reset.password);
   A.equal((await today(final)).user.id,invite.student);
   A.equal(await counts(),2);
   await migrate(db,false); A.equal(await counts(),2);
   await req('/api/logout',{},final);
   await req('/api/today',undefined,final,401);
   // No personal content is an asset, even when the viewer is logged in.
   for(const path of ['/content/oge/course.json','/content/base/course.json','/content/profile/course.json','/db/005.sql','/server/identity.mjs']){
      await req(path,undefined,teacher,404);
   }
 });
});

test('Контакты разных преподавателей изолированы, параллельная настройка однократна',async()=>{
 await isolated(async({db,req,login,today})=>{
   const details={email:'owner@example.test',name:'Частный кабинет',password:randomUUID(),token:await issueAccountKey(db,'owner')};
   const claim=async()=>(await req('/api/identity/owner',details,null,[200,410])).status;
   const pair=await Promise.all([claim(),claim()]);
   A.deepEqual(pair.sort(),[200,410]);
   const t1=await login(details.email,details.password);
   const pw=randomUUID();
   await db.query("INSERT INTO accounts(email,display_name,role,credential) VALUES ('other@example.test','Другой преподаватель','teacher',$1)",[await credentialFor(pw)]);
   const t2=await login('other@example.test',pw);
   const contact=await (await req('/api/identity/students',{email:'learner@example.test',name:'Кабинет А'},t1)).json();
   A.equal((await today(t2)).students.length,0);
   await req('/api/invitations',{student:contact.student,minutes:60},t2,404);
   await req('/api/identity/activate',{token:contact.token,email:'learner@example.test',password:randomUUID()});
   A.equal((await today(t1)).students.length,1);
   A.equal((await today(t2)).students.length,0);
   await req('/api/identity/access',{student:contact.student,enabled:false},t2,404);
   A.equal((await today(t1)).students[0].enabled,true);
   const list=await (await req('/api/courses',undefined,t1)).json();
   for(const c of list.courses){
    const path='/api/courses/'+c.id;
    await req(path+'/enroll',{studentIds:[contact.student],active:true},t1);
    await req(path+'/enroll',{studentIds:[contact.student],active:true},t2,409);
    await req(path+'?studentId='+contact.student,undefined,t2,404);
    A.deepEqual((await (await req(path,undefined,t2)).json()).roster,[]);
   }
 });
});

test('Разные порты одного компьютера: демонстрационный вход не перезаписывает частную сессию',()=>{
 const first='1'.repeat(43),second='2'.repeat(43);
 const headers={cookie:cookie(first,false).split(';')[0]+'; '+cookie(second,false,true).split(';')[0]};
 A.equal(currentHash({headers}),digest(first));
 A.notEqual(currentHash({headers:{cookie:'theoremika='+first}}),digest(first));
 A.equal(currentHash({headers,theoremikaDemo:true}),digest(second));
});

test('Демонстрация: быстрый вход только на демонстрационной базе, частные операции отключены',async()=>{
 await isolated(async({db,req,today})=>{
   A.equal((await db.query('SELECT mode FROM installation_mode')).rows[0].mode,'demo');
   await A.rejects(migrate(db,false),/Режим базы/);
   await A.rejects(issueAccountKey(db,'owner'),/частной установке/);
   A.match(await (await req('/')).text(),/data-fixtures="yes"/);
   for(const demo of ['sasha','teacher']){
     const signed=await req('/api/login',{demo});
     const session=signed.headers.get('set-cookie').split(';')[0];
     A.match(session,/^theoremika_demo_v41=/);
     const home=await today(session);
     A.equal(home.user.email,demo+'@example.test');
     await req('/api/identity/students',{},session,404);
     await req('/api/identity/owner',{},null,404);
   }
 },true);
});
