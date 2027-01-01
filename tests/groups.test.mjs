import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {normalize,autoCheck} from '../server/studio.mjs';
import {migrate} from '../server/access.mjs';

test('Точные дроби, матрица, один вариант и ручной ответ',()=>{
 const task={type:'number',title:'Пример',prompt:'Вычисли',answer:'-1/2'};
 const q=normalize(task);
 for(const a of ['−0,5','-1/2','1/-2','-4 / 8'])A.equal(autoCheck(q,a),true);
 for(const a of ['0.5','-0.50001'])A.equal(autoCheck(q,a),false);
 for(const a of ['','1/0','1e3','1/2/3','10%'])A.throws(()=>autoCheck(q,a),e=>e.status===422);
 const m=normalize({...task,type:'matrix',answer:[[1,2],['-1/2','0,3']]});
 A.equal(autoCheck(m,'[[1,2],["-0,5","3/10"]]'),true);
 A.equal(autoCheck(m,'[[1,2],["-0,5","4/10"]]'),false);
 A.throws(()=>autoCheck(m,'[1,2,3,4]'),e=>e.status===422);
 A.throws(()=>normalize({...task,type:'choice',options:['x','x'],answer:'x'}),e=>e.status===422);
 const c=normalize({...task,type:'choice',options:['x','y'],answer:'x'});
 A.throws(()=>autoCheck(c,'z'),e=>e.status===422);
 A.equal(autoCheck(c,'x'),true); A.equal(autoCheck(c,'y'),false);
 A.equal(autoCheck(normalize({...task,type:'written'}),'answer'),null);
});
test('Вся группа: роли, импорт, выдача, перевод, сроки и журнал пересмотра',async t=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только тестовая база: укажи TEST_ACCOUNTS=1');
 const dbURL=new URL(process.env.DATABASE_URL);
 const scope='qa_groups_'+randomUUID().replaceAll('-','');
 const admin=new pg.Client({connectionString:dbURL.href});await admin.connect();
 const folder=await mkdtemp(join(tmpdir(),'theoremika-group-qa-'));
 let app;
 try{
 await admin.query('CREATE SCHEMA '+scope);
 dbURL.searchParams.set('options','-c search_path='+scope);
 app=await service({DATABASE_URL:dbURL.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',FILES_DIR:folder});
 A.equal((await app.db.query('select current_schema() s')).rows[0].s,scope);
 t.diagnostic('PostgreSQL: '+(await app.db.query('show server_version')).rows[0].server_version);
 const addr=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
 const base='http://127.0.0.1:'+addr.port;
 async function req(method,path,body,cookie,status=200){
   const headers={'x-theoremika':'1',origin:base};if(cookie)headers.cookie=cookie;
   if(body&&!(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}
   const r=await fetch(base+'/api/'+path,{method,headers,body});
   A.equal(r.status,status,method+' '+path+' '+(r.status!==status?await r.clone().text():''));
   return {d:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 }
 const get=async(path,c)=> (await req('GET',path,null,c)).d;
 const post=async(path,body,c,status)=> (await req('POST',path,body,c,status)).d;
 const log=async(name,p)=>(await req('POST','login',{email:name+'@example.test',password:p})).cookie;
 const teacher=await log('teacher','Mock-Sigma-41'), sasha=await log('sasha','Mock-Group-52'), vera=await log('vera','Mock-Group-52');
 const home=await get('today',teacher);
 const who=n=>home.students.find(x=>x.email.startsWith(n+'@')).id;
 const sid=who('sasha'),vid=who('vera'), and8=['oleg','yana','ilya','sofya','artem','nina','dima','rita'].map(who);
 A.equal(home.memberships.filter(m=>!m.left_at).length,10);
 A.equal(home.works.filter(w=>!w.practice).length,40);A.equal(home.works.filter(w=>w.practice).length,3);
 A.equal(home.works.filter(w=>w.status==='pending').length,3);
 A.equal(home.bank.filter(q=>q.sourceId==='matrix-kit').length,6);A.equal(home.bank.filter(q=>q.sourceId==='theoremika-lines').length,19);
 const sh=await get('today',sasha);
 A.ok(sh.works.every(w=>w.student===sid&&!('key' in w)&&!('criterion' in w)));
 A.deepEqual(sh.students,[]);A.deepEqual(sh.bank,[]);A.deepEqual(sh.notes,[]);A.deepEqual(sh.memberships,[]);
 A.equal(sh.works.filter(w=>!w.practice).length,4);A.equal(sh.works.filter(w=>!w.practice&&w.status==='accepted').length,1);
 for(const action of ['groups','memberships','lessons','attendance','notes','sets','import','deadlines']){
   await post(action,{},sasha,403);
 }
 await post('notes',{student:sid,note:'Только учителю',action:'Задать вопрос',deadline:'2027-01-20'},teacher);
 A.ok(!(JSON.stringify(await get('today',sasha))).includes('Только учителю'));
 const g=await post('groups',{name:'Приёмка: группа 10',goal:'Повторить линейные функции'},teacher);
 const g2=await post('groups',{name:'Приёмка: перевод',goal:'Новая группа'},teacher);
 for(const student of [sid,vid,...and8]) await post('memberships',{student,group_id:g.id},teacher);
 const start=new Date(Date.now()+3600000).toISOString();
 const lesson=await post('lessons',{group_id:g.id,title:'Разбор графиков',starts_at:start,duration:60,goal:'Угол наклона'},teacher);
 const moved=new Date(Date.now()+7200000).toISOString();
 await post('lessons',{id:lesson.id,group_id:g.id,title:lesson.title||'Разбор графиков',starts_at:moved,duration:60},teacher);
 await post('attendance',{lesson_id:lesson.id,student:sid,status:'late'},teacher);
 A.equal((await app.db.query('select status from attendance where lesson_id=$1 and student=$2',[lesson.id,sid])).rows[0].status,'late');
 await post('lessons',{id:lesson.id,group_id:g.id,title:lesson.title||'Разбор графиков',starts_at:start,duration:60},teacher,409);
 const pack={version:1,tasks:[
  {type:'written',title:'Наклон A',prompt:'Объясни, от чего зависит наклон.',minutes:5,externalId:'qa-w'},
  {type:'number',title:'Свободный член',prompt:'Найди b, если y = 2x + b и y(0)=4.',minutes:3,answer:'4',externalId:'qa-n'},
  {type:'written',title:'Персональный вариант',prompt:'Почему график с k < 0 убывает?',minutes:6,externalId:'qa-p'}
 ]};
 const before=(await app.db.query('select count(*)::int as n from bank_versions')).rows[0].n;
 const broken=await post('import',{pack:{...pack,tasks:[pack.tasks[0],{...pack.tasks[1],answer:'1/0'}]},confirm:true},teacher,422);
 A.match(broken.message,/№2 .*answer/);
 A.equal((await app.db.query('select count(*)::int as n from bank_versions')).rows[0].n,before);
 const preview=await post('import',{pack,confirm:false},teacher);
 A.equal(preview.items.length,3);
 A.equal((await app.db.query('select count(*)::int as n from bank_versions')).rows[0].n,before);
 await post('import',{pack,confirm:true},teacher);
 const same=await post('import',{pack,confirm:true},teacher);
 A.ok(same.items.every(i=>i.action==='skip'));
 A.equal((await app.db.query('select count(*)::int as n from bank_versions')).rows[0].n,before+3);
 const j=(await get('today',teacher)).bank;
 const wa=j.find(x=>x.title==='Наклон A').version;
 const nb=j.find(x=>x.title==='Свободный член').version;
 const wp=j.find(x=>x.title==='Персональный вариант').version;
 const due=new Date(Date.now()-90000).toISOString();
 const set={id:randomUUID(),group_id:g.id,title:'Приёмка среды',lesson_id:lesson.id,due_at:due,tasks:[wa,nb],replacements:[{student:sid,slot:1,version:wp},{student:vid,slot:2,version:null}]};
 const plan=await post('sets',{...set,confirm:false},teacher);
 A.equal(plan.count,19);
 A.equal((await app.db.query('select count(*)::int as n from homework_sets where id=$1',[set.id])).rows[0].n,0);
 const sent=await post('sets',{...set,confirm:true},teacher);
 A.equal(sent.count,19);
 await post('sets',{...set,title:'Другое назначение',confirm:true},teacher,409);
 const again=await post('sets',{...set,confirm:true},teacher);
 A.equal(again.id,sent.id);A.equal(again.count,sent.count);
 await post('memberships',{student:sid,group_id:g2.id,from:g.id},teacher);
 await post('sets',{...set,id:randomUUID(),students:[sid],replacements:[],confirm:true},teacher,422);
 await post('lessons',{id:lesson.id,cancelled:true},teacher);
 await post('attendance',{lesson_id:lesson.id,student:vid,status:'present'},teacher,404);
 const sw=(await get('today',sasha)).works.filter(x=>x.set_id===set.id);
 A.equal(sw.length,2);
 const vo=(await get('today',vera)).works.filter(x=>x.set_id===set.id);
 A.equal(vo.length,1);
 const first=sw.find(x=>x.slot===1);
 A.equal(first.title,'Персональный вариант');
 await req('GET','works/'+first.id,null,vera,404);
 await post('import',{pack:{...pack,tasks:[{...pack.tasks[2],prompt:'Новое условие после выдачи.'}]},confirm:true},teacher);
 const detail=await get('works/'+first.id,sasha);
 A.notEqual(detail.prompt,'Новое условие после выдачи.');
 A.equal(detail.prompt,'Почему график с k < 0 убывает?');
 const f=new FormData();f.set('answer','При росте x слагаемое kx уменьшается.');f.set('version',detail.version);
 const att=randomUUID();
 const receipt=(await req('PUT','works/'+first.id+'/attempts/'+att,f,sasha)).d;
 A.equal(receipt.id,att);
 const late=(await get('today',teacher)).works.find(x=>x.id===first.id);
 A.equal(late.late,true);
 await post('works/'+first.id+'/reviews/'+att,{decision:'accepted',question:''},teacher);
 await post('works/'+first.id+'/revisions/'+att,{decision:'clarify',question:'Покажи это на двух x.',reason:'Не хватило примера',revision:0},teacher);
 const replay=await post('works/'+first.id+'/revisions/'+att,{decision:'clarify',question:'Покажи это на двух x.',reason:'Не хватило примера',revision:0},teacher);
 A.equal(replay.revision,1);
 await post('works/'+first.id+'/revisions/'+att,{decision:'accepted',question:'',reason:'Уже проверено',revision:0},teacher,409);
 const rev=await get('works/'+first.id,sasha);
 A.equal(rev.status,'clarify');
 A.equal(rev.attempts.length,1);
 A.equal((await app.db.query('select count(*)::int as n from review_log where attempt_id=$1',[att])).rows[0].n,2);
 const number=sw.find(x=>x.slot===2);
 const invalid=new FormData();invalid.set('version',number.version);invalid.set('answer','1/0');
 await req('PUT','works/'+number.id+'/attempts/'+randomUUID(),invalid,sasha,422);
 A.equal((await get('works/'+number.id,sasha)).attempts.length,0);
 const form=new FormData();form.set('answer','8/2');form.set('version',number.version);
 await req('PUT','works/'+number.id+'/attempts/'+randomUUID(),form,sasha);
 const scored=await get('works/'+number.id,sasha);
 A.equal(scored.status,'accepted');A.equal(scored.automatic,true);
 A.ok(!Object.hasOwn(scored,'answer')); // evaluation key itself is teacher data
 const future=new Date(Date.now()+3600000).toISOString();
 const ext=await post('deadlines',{set_id:set.id,student:sid,due_at:future},teacher);
 A.equal(ext.count,2);
 A.equal((await get('today',teacher)).works.find(x=>x.id===first.id).late,false);
 await migrate(app.db,true,true);
 const reopened=await get('today',teacher);
 A.equal(reopened.works.filter(w=>!w.practice).length,59);A.equal(reopened.groups.length,3);
 A.equal(reopened.notes[0].deadline,'2027-01-20');
 A.equal((await get('works/'+first.id,sasha)).attempts[0].history.length,2);
 A.equal((await get('works/'+number.id,sasha)).status,'accepted');
 console.log('PASS: 10 students, immutable bank, preview and atomic idempotent item issue, per-student replacement/exclusion, transfer, late, attendance, guarded object access, append-only revision');
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE')}finally{await admin.end();await rm(folder,{force:true,recursive:true})}
 }
})
