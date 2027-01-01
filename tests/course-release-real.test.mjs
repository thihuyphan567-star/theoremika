import test from 'node:test';
import {strict as A} from 'node:assert';
import {mkdtemp, rm, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import {service} from '../server/service.mjs';

const exam = {oge:[25,31,235],base:[21,21,180],profile:[19,32,235]};
const dataReady = (await Promise.all(Object.keys(exam).map(id=>access(new URL('../content/'+id+'/course.json',import.meta.url)).then(()=>true,()=>false)))).every(Boolean);
test('Релиз: реальный проход полного пробника на каждом из трёх курсов', {skip:!dataReady&&process.env.COURSES_REQUIRED!=='1',timeout:45000}, async t=>{
 A(dataReady,'Для релиза нужны все три настоящих набора контента');
 A.equal(process.env.TEST_ACCOUNTS,'1','Только отдельная тестовая БД');
 const source=new URL(process.env.DATABASE_URL);
 const admin=new pg.Client({connectionString:source.href});
 await admin.connect();
 const scope='qa_courses_real_'+randomUUID().replaceAll('-','');
 const directory=await mkdtemp(join(tmpdir(),'theoremika-course-real-'));
 let app;
 try {
  await admin.query('CREATE SCHEMA '+scope);
  source.searchParams.set('options','-c search_path='+scope);
  app=await service({DATABASE_URL:source.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',COURSES_REQUIRED:'1',FILES_DIR:directory});
  const address=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r(app.server.address())));
  const root='http://127.0.0.1:'+address.port;
  async function send(method,path,body,cookie,status=[200,201]){
   const headers={'x-theoremika':'1',origin:root};
   if(cookie) headers.cookie=cookie;
   if(Buffer.isBuffer(body))headers['content-type']='image/png';
   else if(body!=null){headers['content-type']='application/json';body=JSON.stringify(body);}
   const res=await fetch(root+path,{method,headers,body});
   A(status.includes(res.status),method+' '+path+' '+res.status+' '+(!status.includes(res.status)?await res.clone().text():''));
   return res;
  }
  const login=async(name,pw)=>(await send('POST','/api/login',{email:name+'@example.test',password:pw})).headers.get('set-cookie').split(';')[0];
  const tc=await login('teacher','Mock-Sigma-41');
  const sc=await login('sasha','Mock-Group-52');
  const vc=await login('vera','Mock-Group-52');
  const get=(p,c,status)=>send('GET',p,null,c,status).then(r=>r.json());
  const post=(p,b,c,status)=>send('POST',p,b,c,status).then(r=>r.json());
  const {courses}=await get('/api/courses',sc);
  A.deepEqual(new Set(courses.map(c=>c.id)),new Set(Object.keys(exam)));
  await send('GET','/api/courses',null,null,[401]);
  if(process.env.COURSE_MEDIA_REQUIRED==='1'){
   const manifest='/course-media/manifest.json';
   await send('GET',manifest,null,null,[401]);
   const media=(await get(manifest,sc)).items;
   A(media.length>=12);
   const item=media[0];
   A.match((await send('GET',item.captions,null,sc)).headers.get('content-type'),/^text\/vtt/);
   A.match((await send('GET',item.poster,null,sc)).headers.get('content-type'),/^image\/jpeg/);
   const head=await send('HEAD',item.src,null,sc);
   const size=+head.headers.get('content-length');A(size>1000);
   A.equal(head.headers.get('accept-ranges'),'bytes');
   A.equal((await head.arrayBuffer()).byteLength,0);
   const piece=await fetch(root+item.src,{headers:{cookie:sc,range:'bytes=0-63'}});
   A.equal(piece.status,206);
   A.equal(piece.headers.get('content-range'),'bytes 0-63/'+size);
   A.match(Buffer.from(await piece.arrayBuffer()).toString('latin1'),/ftyp/);
   const end=await fetch(root+item.src,{headers:{cookie:sc,range:'bytes='+size+'-'}});
   A.equal(end.status,416);
   await send('GET',item.src,null,null,[401]);
   const args=[item.courseId,'vera@example.test'];
   await app.db.query("UPDATE course_enrolments e SET active=false FROM accounts a WHERE e.student=a.id AND e.course_id=$1 AND a.email=$2",args);
   try{
    await send('GET',item.src,null,vc,[404]);
    A(!(await get(manifest,vc)).items.some(f=>f.courseId===item.courseId));
   }finally{
    await app.db.query("UPDATE course_enrolments e SET active=true FROM accounts a WHERE e.student=a.id AND e.course_id=$1 AND a.email=$2",args);
   }
  }

  const image=await sharp({create:{width:82,height:62,channels:3,background:'#2b4677'}}).png().toBuffer();
  let addedPhoto=false;
  for(const [id,[count,max,minutes]] of Object.entries(exam)){
   const api='/api/courses/'+id;
   const course=await get(api,sc);
   A.equal(course.weeks.length,21,id);
   A(course.weeks.slice(0,20).every(w=>w.lessons.length>=2),id);
   A.equal(course.exam.durationMinutes,minutes,id);
   const mock=course.sets.find(s=>s.kind==='mock'&&s.available);
   A(mock,id+' demo cannot start a real mock');
   const keys=(await get(api+'/sets/'+mock.id,tc)).tasks;
   A.equal(keys.length,count,id);
   await send('GET',api+'/sets/'+mock.id,null,sc,[403,404]);
   const catalog=(await get(api+'/practice?limit=100',sc)).tasks;
   A(catalog.length>=1,id+' practice bank empty');
   A(catalog.every(x=>!Object.hasOwn(x,'answers')&&!Object.hasOwn(x,'solution')&&!Object.hasOwn(x,'rubric')),id+' practice secrets');
   A(catalog.every(x=>!keys.some(k=>k.id===x.id)),id+' mock exposed through practice');
   const req={setId:mock.id,requestId:randomUUID()};
   let run=await post(api+'/start',req,sc);
   const route='/api/courses/runs/'+run.id;
   const restarted=await post(api+'/start',req,sc);
   A.equal(restarted.id,run.id);
   A.equal(run.status,'active');
   A.equal(run.tasks.length,count);
   A(run.expiresAt&&Number.isFinite(Date.parse(run.serverNow)));
   A(Math.abs(Date.parse(run.expiresAt)-Date.parse(run.startedAt)-minutes*60000)<=5000,id+' incorrect timer');
   function clean(tasks){A(tasks.every(q=>!Object.hasOwn(q,'answers')&&!Object.hasOwn(q,'solution')&&!Object.hasOwn(q,'rubric')&&!Object.hasOwn(q,'hint')),id+' unreleased keys');}
   clean(run.tasks);
   await send('GET',route,null,vc,[403,404]);
   await send('GET',route,null,tc,[403,404]);
   const written=keys.filter(k=>k.type==='written');
   const answers=Object.fromEntries(keys.map(k=>[k.id,k.type==='written'?'Тестовый черновик для очереди ручной проверки.':k.answers[0]]));
   const oneKey=keys.find(k=>k.type!=='written');
   A(oneKey,id);
   run=await post(route+'/draft',{version:run.version,answers:{[oneKey.id]:answers[oneKey.id]}},sc);
   A.equal((await get(route,sc)).answers[oneKey.id],answers[oneKey.id]);
   let photoURL='';
   if(written.length&&!addedPhoto){
    addedPhoto=true;
    run=await send('POST',route+'/photo/'+written[0].id+'?version='+run.version,image,sc).then(r=>r.json());
    const photoId=run.photos[written[0].id]; A(photoId);
    photoURL='/api/courses/photos/'+photoId;
    await send('GET',photoURL,null,vc,[403,404]);
    await send('GET',photoURL,null,sc);
    const photoPath=route+'/photo/'+written[0].id+'?page=2&version='+run.version;
    run=await send('POST',photoPath,image,sc).then(r=>r.json());
    const pages=run.photoPages[written[0].id];
    A.deepEqual(pages.map(p=>p.page),[1,2]);
    A.equal(run.photos[written[0].id],photoId);
    A.equal(run.answered,2,'two photos count as one answer');
    const before=pages[1].id;
    const rotated=route+'/photo/'+written[0].id+'?page=2&version='+run.version;
    run=await send('PATCH',rotated,null,sc).then(r=>r.json());
    const fresh=run.photoPages[written[0].id][1].id;
    A.notEqual(fresh,before);
    const jpg=Buffer.from(await (await send('GET','/api/courses/photos/'+fresh,null,sc)).arrayBuffer());
    const dims=await sharp(jpg).metadata();
    A.deepEqual([dims.width,dims.height],[62,82]);
    await send('GET',route+'/pdf/'+written[0].id,null,tc,[403,404]);
   }
   const finalBody={version:run.version,answers};
   run=await post(route+'/submit',finalBody,sc);
   if(photoURL){
    await send('GET',photoURL,null,tc);
    const path=route+'/pdf/'+written[0].id;
    await send('GET',path,null,sc,[403,404]);
    const pdf=await send('GET',path,null,tc);
    A.equal(pdf.headers.get('content-type'),'application/pdf');
    A.match(Buffer.from(await pdf.arrayBuffer()).toString('latin1'),/%PDF-1.4[\s\S]*\/Count 2/);
    await send('DELETE',route+'/photo/'+written[0].id+'?page=2&version='+run.version,null,sc,[409]);
   }
   const desk=(await get('/api/today',tc)).courseDesk;
   if(written.length){
    const row=desk.review.find(r=>r.runId===run.id);
    A.equal(row?.href,'#courses/'+id+'/run/'+run.id);
    A.equal(row.pending,written.length);
    A(!JSON.stringify(row).includes('черновик'));
   }
   A.equal((await get('/api/today',vc)).courseDesk.review.length,0);
   clean(run.tasks);
   A.equal(run.possible,max,id);
   A(run.receipt,id+' no receipt');
   const retried=await post(route+'/submit',finalBody,sc);
   A.equal(retried.receipt,run.receipt,id+' duplicated submit');
   const stored=await get(route,tc);
   A.equal(stored.status,written.length?'pending':'graded',id);
   A.equal(stored.score,max-written.reduce((p,k)=>p+k.points,0),id+' valid answer not accepted');
   const grades=Object.fromEntries(written.map(k=>[k.id,{points:k.points,feedback:'Ручная проверка в тестовом аккаунте.'}]));
   await send('POST',route+'/review',{version:stored.version,grades,release:true},sc,[403,404]);
   await post(route+'/review',{version:stored.version,grades,release:true},tc);
   const result=await get(route,sc);
   A.equal(result.status,'graded'); A.equal(result.score,max,id);
   A.ok(!(await get('/api/today',tc)).courseDesk.review.some(r=>r.runId===run.id),'graded work disappeared from unified queue');
   A(result.tasks.some(k=>typeof k.solution==='string'));
   A.equal((await post(api+'/start',{setId:mock.id,requestId:randomUUID()},sc)).id,run.id,id+' timed retake unexpectedly permitted');
   t.diagnostic(id+' '+count+' задач, '+max+' баллов; закрытые ключи, черновик, таймер, отправка и отзыв');
  }
  A(addedPhoto);
 }finally{
  if(app)await app.close();
  try{await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE')}finally{await admin.end();await rm(directory,{force:true,recursive:true});}
 }
});
