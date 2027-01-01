// Manual integration test: Linux host, PostgreSQL 17 tools on PATH and an
// isolated TEST_ACCOUNTS=1 QA connection with CREATEDB. Never points backup
// at the caller's database. Only the two random databases created here
// and this invocation's temporary directories are cleaned up.
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {join} from 'node:path';
import pg from 'pg';
import sharp from 'sharp';
import {service} from '../server/service.mjs';
import {issueAccountKey} from '../server/identity.mjs';

A.equal(process.env.TEST_ACCOUNTS,'1','Только временная тестовая база');
const url=new URL(process.env.DATABASE_URL);
A.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Только локальный стенд');
const admin=new pg.Client({connectionString:url.href});
await admin.connect();
const nonce=randomUUID().replaceAll('-',''),live='qa_backup_'+nonce,dest='tm_recovered_'+nonce;
const folder=await mkdtemp(join(tmpdir(),'tm-ops-drill-')),files=join(folder,'original');
const env={...process.env,PGHOST:url.hostname.replace(/^\[|\]$/g,''),PGUSER:decodeURIComponent(url.username),
 PGPASSWORD:decodeURIComponent(url.password),PGPORT:url.port||'5432',PGDATABASE:live,FILES_DIR:files,
 BACKUP_ROOT:join(folder,'vault'),RECOVERY_ROOT:join(folder,'restored')};
const script=fileURLToPath(new URL('./ops-backup.sh',import.meta.url));
const run=async(...args)=>(await promisify(execFile)('bash',[script,...args],{env})).stdout.trim();
let app,created=false,restored=false;
try{
 await admin.query('CREATE DATABASE '+live);created=true;
 const open=async(name,dir)=>{
  const dbURL=new URL(url.href);dbURL.pathname='/'+name;
  const instance=await service({DATABASE_URL:dbURL.href,TEST_ACCOUNTS:'0',COURSES_REQUIRED:'1',FILES_DIR:dir});
  await new Promise(resolve=>instance.server.listen(0,'127.0.0.1',resolve));
  return instance;
 };
 app=await open(live,files);
 const api=async(path,body,session,method=body?'POST':'GET',expected=200)=>{
  const origin='http://127.0.0.1:'+app.server.address().port,headers={origin,'x-theoremika':'1'};
  if(session)headers.cookie=session;
  if(Buffer.isBuffer(body))headers['content-type']='image/png';
  else if(body&&!(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}
  const response=await fetch(origin+'/api/'+path,{method,headers,body});
  A.equal(response.status,expected,path+' '+response.status);
  if(path==='login')return response.headers.get('set-cookie').split(';')[0];
  if(response.headers.get('content-type').startsWith('image'))return Buffer.from(await response.arrayBuffer());
  return response.json();
 };
 const owner={name:'Учитель',email:'qa@school.test',password:randomUUID()};
 await api('identity/owner',{...owner,token:await issueAccountKey(app.db,'owner')});
 const teacher=await api('login',owner),actor={name:'Ученик',email:'pupil@school.test',password:randomUUID()};
 const invite=await api('identity/students',{email:actor.email,name:actor.name},teacher);
 await api('identity/activate',{...actor,token:invite.token});
 const student=await api('login',actor);
 const work=await api('works',{student:invite.student,title:'Фото',prompt:'Тестовая задача',requires_photo:true},teacher,'POST',201);
 const photo=await sharp({create:{width:52,height:72,channels:3,background:'#537ff0'}}).png().toBuffer();
 const f=new FormData();f.set('photo',new Blob([photo],{type:'image/png'}),'work.png');f.set('version',work.version);
 const posted=await api('works/'+work.id+'/attempts/'+randomUUID(),f,student,'PUT');
 const oldImage=await api('photos/'+posted.photo_id,undefined,teacher);
 await api('courses/oge/enroll',{active:true,studentIds:[invite.student]},teacher);
 const r=await api('courses/oge/start',{setId:'diagnostic',requestId:randomUUID()},student);
 const q=r.tasks.find(t=>t.type==='written');
 const updated=await api('courses/runs/'+r.id+'/photo/'+q.id+'?version='+r.version,photo,student);
 const photo2=updated.photos[q.id];A.ok(photo2);
 const other=await api('courses/photos/'+photo2,undefined,student);
 await issueAccountKey(app.db,'reset',actor.email);
 const pending=await api('identity/students',{email:'unclaimed@school.test',name:'Ожидает'},teacher);
 const result=await run('backup');
 const [,id,sha]=result.match(/^VERIFIED (\S+) ([a-f0-9]{64})$/);
 const info=await api('ops/status',undefined,teacher);
 A.equal(info.backup.outcome,'verified');A.equal(info.backup.photo_count,1);
 A.equal(await run('verify',id,sha),result);
 await A.rejects(run('restore-new',id,sha,live));
 const restoredImages=join(env.RECOVERY_ROOT,dest,'photos');
 A.match(await run('restore-new',id,sha,dest),/^RESTORED/);restored=true;
 await A.rejects(run('restore-new',id,sha,dest));
 const imageFile=join(env.BACKUP_ROOT,id,'photos',posted.photo_id+'.jpg');
 const bad=Buffer.from(await readFile(imageFile));bad[4]^=1;await writeFile(imageFile,bad);
 await A.rejects(run('verify',id,sha));
 A.equal((await api('today',undefined,teacher)).user.email,owner.email);
 await rename(join(files,posted.photo_id+'.jpg'),join(files,posted.photo_id+'.held'));
 await A.rejects(run('backup'));
 A.equal((await api('ops/status',undefined,teacher)).backup.outcome,'failed');
 await app.close();app=await open(dest,restoredImages);
 await api('today',undefined,student,'GET',401);
 const t=await api('login',owner),s=await api('login',actor);
 A.deepEqual(await api('photos/'+posted.photo_id,undefined,t),oldImage);
 A.deepEqual(await api('courses/photos/'+photo2,undefined,s),other);
 A.equal((await app.db.query('SELECT count(*)::int AS n FROM account_keys')).rows[0].n,0);
 A.ok((await app.db.query('SELECT revoked_at FROM invitations WHERE student=$1',[pending.student])).rows[0].revoked_at);
 console.log('Verified PostgreSQL backup, restoration, both photo stores, credentials and corruption detection.');
}finally{
 if(app?.server.listening)await app.close();
 try{
  if(restored)await admin.query('DROP DATABASE '+dest);
  if(created)await admin.query('DROP DATABASE '+live);
 }finally{await admin.end();await rm(folder,{force:true,recursive:true})}
}

