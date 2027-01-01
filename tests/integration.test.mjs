import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {request} from 'node:http';
import {readdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import pg from 'pg';
import sharp from 'sharp';
import {service} from '../server/service.mjs';

test('Адресный доступ, обрыв фото, потеря квитанции, повтор, уточнение и история',async t=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только тестовая база: укажи TEST_ACCOUNTS=1');
 const dbURL=new URL(process.env.DATABASE_URL);
 const scope='qa_'+randomUUID().replaceAll('-','');
 const admin=new pg.Client({connectionString:dbURL.href});await admin.connect();
 const folder=await mkdtemp(join(tmpdir(),'theoremika-qa-'));
 let app;
 try{
 await admin.query('CREATE SCHEMA '+scope);
 dbURL.searchParams.set('options','-c search_path='+scope);
 app=await service({DATABASE_URL:dbURL.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'0',FILES_DIR:folder});
 A.equal((await app.db.query('select current_schema() s')).rows[0].s,scope);
 t.diagnostic('PostgreSQL: '+(await app.db.query('show server_version')).rows[0].server_version);
 const addr=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
 const base='http://127.0.0.1:'+addr.port;
 let drop=null;
 app.server.prependListener('request',(req,res)=>{
   if(req.method!=='PUT'||!drop||!req.url.endsWith(drop))return;
   drop=null;const wh=res.writeHead.bind(res),end=res.end.bind(res);let code;
   res.writeHead=function(status,...rest){code=status;return status===200?this:wh(status,...rest)};
   res.end=function(...args){if(code===200){this.destroy();return this}return end(...args)};
 });
 const req=async(method,path,body,cookie,status=200)=>{
   const headers={'x-theoremika':'1',origin:base};if(cookie)headers.cookie=cookie;
   if(body&&!(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}
   const r=await fetch(base+path,{method,headers,body});
   A.equal(r.status,status,method+' '+path+' '+(r.status!==status?await r.clone().text():''));
   return r;
 };
 const sign=async(user,pw)=>(await req('POST','/api/login',{email:user+'@example.test',password:pw})).headers.get('set-cookie').split(';')[0];
 const tc=await sign('teacher','Mock-Sigma-41'), mc=await sign('masha','Mock-Delta-52'), lc=await sign('lev','Mock-Pi-63');
 const tt=await (await req('GET','/api/today',undefined,tc)).json(), sid=tt.students.find(x=>x.email.startsWith('masha')).id;
 const makeInvite=()=>req('POST','/api/invitations',{student:sid,minutes:15},tc,201).then(r=>r.json());
 const expired=await makeInvite();
 await app.db.query("update invitations set expires_at=clock_timestamp()-interval '1 minute' where id=$1",[expired.id]);
 await req('POST','/api/accept',{token:expired.token},mc,410);
 const revoked=await makeInvite();
 await req('DELETE','/api/invitations/'+revoked.id,null,tc);
 await req('POST','/api/accept',{token:revoked.token},mc,410);
 const invite=await makeInvite();
 const w=await (await req('POST','/api/works',{student:sid,title:'Проверка релиза',prompt:'Объясни равенство 1/2 = 2/4.',requires_photo:true},tc,201)).json();
 const work='/api/works/'+w.id;
 await req('GET',work,undefined,lc,404);
 await req('GET',work,undefined,mc,404);
 await req('POST','/api/accept',{token:invite.token},lc,403);
 A.deepEqual(await (await req('POST','/api/accept',{token:invite.token},mc)).json(),{already:false});
 A.deepEqual(await (await req('POST','/api/accept',{token:invite.token},mc)).json(),{already:true});
 const photo=new Blob([await sharp({create:{width:28,height:20,channels:3,background:'#1b4699'}}).png().toBuffer()],{type:'image/png'});
 function form(answer,previous,photoOn=true){
   const f=new FormData();f.set('answer',answer);f.set('version',w.version);if(previous)f.set('previous',previous);if(photoOn)f.set('photo',photo,'fixture.png');return f;
 }
 A.equal((await app.db.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n,3);
 A.equal((await app.db.query('SELECT count(*)::int AS n FROM invitations WHERE accepted_at IS NOT NULL')).rows[0].n,1);
 const a1=randomUUID(), path1=work+'/attempts/'+a1;
 await req('PUT',path1,form('Проверка обязательного вложения',null,false),mc,422);
 await new Promise((ok,fail)=>{
   const x=request(base+path1,{method:'PUT',headers:{cookie:mc,'x-theoremika':'1',origin:base,'content-type':'multipart/form-data; boundary=qa-boundary','content-length':'5000'}});
   x.on('error',e=>e.code==='ECONNRESET'?ok():fail(e));
   x.write('--qa-boundary\r\nContent-Disposition: form-data; name="answer"\r\n\r\npartial\r\n--qa-boundary\r\nContent-Disposition: form-data; name="photo"; filename="test.jpg"\r\nContent-Type: image/jpeg\r\n\r\n');
   x.write(Buffer.from([255,216,255,224,0,16,74,70,73,70]));
   setTimeout(()=>x.destroy(),45);
 });
 A.equal((await app.db.query('select count(*)::int as n from attempts')).rows[0].n,0);
 const invalid=form('Неверная версия');invalid.set('version',randomUUID());await req('PUT',path1,invalid,mc,409);
 const broken=form('Неверный снимок');broken.set('photo',new Blob(['not a picture']),'image.jpg');await req('PUT',path1,broken,mc,422);
 A.equal((await readdir(app.dir)).length,0);
 drop=a1;
 await A.rejects(()=>req('PUT',path1,form('Первый ответ'),mc));
 A.equal((await app.db.query('select count(*)::int as n from attempts')).rows[0].n,1);
 const receipt=await (await req('PUT',path1,form('Первый ответ'),mc)).json();
 A.equal(receipt.id,a1);A.equal(receipt.version,w.version);
 const secondReceipt=await (await req('PUT',path1,form('Первый ответ'),mc)).json();
 A.equal(receipt.receipt,secondReceipt.receipt);
 await req('PUT',path1,form('С другим содержимым'),mc,409);
 A.equal((await (await req('GET','/api/today',undefined,tc)).json()).works.filter(x=>x.status==='pending').length,1);
 const ph='/api/photos/'+receipt.photo_id;
 await req('GET',ph,undefined,lc,404);await req('GET',ph,undefined,null,401);
 let pic=await req('GET',ph,undefined,tc);A.match(pic.headers.get('content-type'),/^image\/jpeg/);A.match(pic.headers.get('cache-control'),/no-store/);
 await req('GET',ph,undefined,mc);
 const reviews=work+'/reviews/';
 await req('POST',reviews+a1,{decision:'clarify',question:'Почему можно умножить обе части на 4?'},tc);
 await req('POST',reviews+a1,{decision:'accepted',question:''},tc,409);
 const a2=randomUUID();
 const reviewBody=await (await req('GET',work,undefined,mc)).json();
 A.equal(reviewBody.attempts[0].decision,'clarify');
 const retry=()=>req('PUT',work+'/attempts/'+a2,form('Умножили числитель и знаменатель на 2.',a1),mc).then(r=>r.json());
 const pair=await Promise.all([retry(),retry()]);
 A.equal(pair[0].receipt,pair[1].receipt);
 await req('POST',reviews+a2,{decision:'accepted',question:''},tc);
 const updated=await sign('teacher','Mock-Sigma-41');
 const w2=await (await req('GET',work,undefined,updated)).json();
 A.equal(w2.status,'accepted');A.equal(w2.attempts.length,2);
 A.equal(w2.attempts[0].answer,'Первый ответ');A.equal(w2.attempts[0].question,'Почему можно умножить обе части на 4?');
 A.equal(w2.attempts[1].previous,a1);A.equal(w2.attempts[1].version,w.version);
 A.equal((await readdir(app.dir)).filter(n=>n.endsWith('.jpg')).length,2);
 const readAgain=await sign('masha','Mock-Delta-52');
 const saved=await (await req('GET',work,undefined,readAgain)).json();
 A.deepEqual(saved.attempts,w2.attempts);
 A.equal((await app.db.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n,3);
 console.log('PASS: invite expiry, protected private JPEGs, truncated upload, persisted result with lost ACK, retry same receipt w/o duplicate, clarify and immutable signed-in history');
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE')}finally{await admin.end();await rm(folder,{force:true,recursive:true})}
 }
})
