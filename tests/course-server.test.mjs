import test from 'node:test';
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import pg from 'pg';
import sharp from 'sharp';
import {examFixture} from './course-fixture.mjs';
import {service} from '../server/service.mjs';
import {courseLearning,courseAttention} from '../server/courses-skills.mjs';
import {accepts,prepareCourse,questionKey,publicTask} from '../server/courses-catalog.mjs';
import {finishDue,scoreBreakdown} from '../server/courses-runs.mjs';
import {plus} from '../server/learning-state.mjs';

test('Курсы: точное сравнение без округления, порядок цифр, варианты и проверка структуры',()=>{
 const fixture=examFixture();
 const [first,second,written,,text]=fixture.tasks;
 for(const v of ['1,5','1.5000','  +01.5  ','3/2','−3/-2']) A.equal(accepts(first,v,true),true,v);
 for(const v of ['3/2','1.50000000000000000000000001','1e0','NaN','1:0','2/0','1, 5','1,5 см','1,5.0','']) A.equal(accepts(first,v),false,v);
 A(!accepts(first,'0/0',true));
 A(!accepts(first,'9'.repeat(200),true));
 A(accepts({...first,answers:['-0,125']},'−1/8',true));
 A(accepts({...first,answers:['-0,125']},'−,125',true));
 const roots={type:'text',answers:['-0,5;3','3;-0,5']};
 A(accepts(roots,'+3; −0.500'));
 A(!accepts(roots,'−1/2; 3',true));
 A(!accepts(roots,'-0,5; 3; 3'));
 A(!accepts({...roots,answers:['-0,5;3']},'3; -0,5'));
 A(!accepts(written,'2'));
 A(accepts(second,'31'));
 A(!accepts({...second,unorderedDigits:false},'31'));
 A(!accepts(second,'133'));
 A(!accepts(second,'1,3'));
 A(accepts(text,' ОБЪеМ '));
 A(accepts(text,'Объём'));
 A(!accepts(text,'объем ткани'));
 A.equal(questionKey({...first,prompt:'1 - 2'}),questionKey({...first,prompt:'1−2'}));
 A.notEqual(questionKey({...first,prompt:'2²'}),questionKey({...first,prompt:'22'}));
 const publicCopy=publicTask({...first,notes:'Ключ не для выдачи'},true);
 for (const k of ['answers','solution','hint','notes','rubric']) A(!Object.hasOwn(publicCopy,k));
 const bad=fn=>{const c=examFixture();fn(c);A.throws(()=>prepareCourse(c),/Проверка материалов/);};
 bad(c=>c.skills[0].prerequisites.push('units'));
 bad(c=>c.sets[1].taskIds.push('wrong'));
 bad(c=>c.tasks[2].rubric.pop());
 bad(c=>{c.sets[2].durationMinutes=0;});
 bad(c=>c.sets[0].taskIds.push('test-task'));
 bad(c=>c.sets[1].taskIds.push('test-task'));
 bad(c=>{c.tasks[3].prompt=c.tasks[1].prompt;});
 bad(c=>c.tasks.push({...first,id:'missing'}));
 bad(c=>{c.tasks[0].answers=['1.5.0'];});
});

test('Итог из первичных баллов: геометрия входит в 31, ручная очередь не превращается в ноль за ответ',()=>{
 for(const [id,marks,parts] of [
   ['oge',[...Array(19).fill(1),...Array(6).fill(2)],[19,12,11]],
   ['base',Array(21).fill(1),[8,5,5,3]],
   ['profile',[...Array(12).fill(1),2,3,2,2,3,4,4],[12,20]]
 ]){
   const run={kind:'mock',course_id:id,status:'graded',snapshot:{
      tasks:marks.map((points,i)=>({id:String(i),position:i+1,points}))},
      grades:Object.fromEntries(marks.map((points,i)=>[String(i),{points}]))};
   A.deepEqual(scoreBreakdown(run).map(r=>r.score),parts);
   A.deepEqual(scoreBreakdown(run).map(r=>r.possible),parts);
   A.deepEqual(scoreBreakdown({...run,kind:'quiz'}),[]);
   A.deepEqual(scoreBreakdown({...run,status:'active'}),[]);
   if(id==='oge'){
     run.status='pending';run.grades[24].points=null;
     A.deepEqual(scoreBreakdown(run).map(r=>r.pending),[0,1,1]);
     A.deepEqual(scoreBreakdown(run).map(r=>r.score),[19,10,9]);
   }
 }
});

const d='2026-12-01';
function observation(n,family='length',patch={}) {
 const id=randomUUID();
 return {id,status:'graded',set_id:'practice',drill_id:'first',released:true,submitted_at:plus(d,n)+'T12:00:00Z',
  evidence:[{taskId:id,skillIds:['measure'],familyId:family,hash:id,points:1,max:1,
    written:false,help:false,skipped:false,...patch}]};
}
test('Курсы: подтверждение по датам и переносу, разные навыки у одного задания, без накрутки',()=>{
 const course=prepareCourse(examFixture());
 const state=(rows,n=0)=>courseLearning(course,rows,[],course.sets.keys(),plus(d,n));
 const skill=(rows,n)=>state(rows,n).skills[0];
 A.equal(state([]).skills[1].available,false);
 A.equal(state([]).recommendations[0].taskId,'first');
 A.equal(skill([observation(0,'n',{help:true})]).status,'learning');
 A.equal(skill([observation(0,'n',{skipped:true,points:0})]).status,'empty');
 A.equal(skill([observation(0,'n',{points:null,written:true})]).pending,true);
 const first=observation(0), part=observation(2,'length',{points:0}), follow=observation(3), last=observation(5,'different');
 A.equal(state([first]).skills[1].available,true);
 A.equal(skill([first]).nextDate,plus(d,2));
 A.equal(skill([first,part,follow,observation(5)]).status,'independent');
 A.equal(skill([first,part,follow,observation(4,'different')]).status,'independent');
 A.equal(skill([first,part,follow,observation(5,'different',{help:true})]).status,'independent');
 A.equal(skill([first,part,follow,observation(5,'different',{hash:first.evidence[0].hash})]).status,'independent');
 A.equal(skill([first,observation(0),observation(0),last]).status,'independent');
 const group=[first,part,follow,last];
 A.equal(skill(group).status,'confirmed');
 A.equal(skill(group,12).freshness,'due');
 A.equal(skill(group,13).freshness,'overdue');
 A.equal(skill([...group,observation(12)]).nextDate,plus(d,33));
 A.equal(skill([...group,observation(12),observation(33)]).nextDate,plus(d,93));
 A.equal(skill([...group,observation(12,'aa',{points:0})]).recheck,true);
 A.equal(skill([...group,observation(12,'aa',{points:0}),observation(14,'bb',{points:0})]).needHelp,true);
 A.equal(state(group).progress.xp,40);
 A.equal(state(group).progress.completed,0);
 const proof=(n,family,points=2)=>observation(n,family,{points,max:2,written:true,skillIds:['measure','units']});
 A.equal(skill([proof(0,'a'),proof(0,'b')]).status,'independent');
 A.equal(skill([proof(0,'a'),proof(2,'b',1)]).status,'independent');
 A.equal(skill([proof(0,'a'),proof(2,'a')]).status,'independent');
 A.deepEqual(state([proof(0,'a'),proof(2,'b')]).skills.map(s=>s.status),['confirmed','confirmed']);
 A.equal(state([proof(0,'a'),proof(2,'b')]).progress.confirmed,2);
 A.equal(state([first,observation(2,'new',{hash:first.evidence[0].hash})]).progress.xp,10);
 const skipped=observation(0,'first',{points:0,skipped:true,hash:'recognisable'});
 skipped.reviewed_at=plus(d,3)+'T12:00:00Z';
 A.equal(state([skipped,observation(1,'first',{hash:'recognisable'})]).progress.xp,10);
 A.equal(state([skipped,observation(4,'first',{hash:'recognisable'})]).progress.xp,0);
});

test('Рекомендатель откладывает перенос до четвёртой проверки, не дублирует активное и выделяет трудный шаг',()=>{
 const fixture=examFixture();
 // The transfer is deliberately the first task in file order.
 fixture.tasks[0].familyId='inverse';
 for (const n of [1,2,3]) {
   const task={...fixture.tasks[0],id:'easy-'+n,familyId:'direct',prompt:'В ленте '+n*4+' метров. Найди четверть длины.'};
   fixture.tasks.push(task);fixture.sets[0].taskIds.push(task.id);
 }
 const course=prepareCourse(fixture);
 const done=[];
 const state=(rows,n)=>courseLearning(course,rows,[],course.sets.keys(),plus(d,n));
 for (const [i,n] of [0,2,3,5].entries()) {
   const current=state(done,n),step=current.recommendations.find(r=>r.skillId==='measure');
   A.equal(step.taskId,i===3?'first':'easy-'+(i+1));
   const item=course.tasks.get(step.taskId);
   done.push(observation(n,item.familyId,{hash:course.hashes.get(item.id),taskId:item.id}));
 }
 A.equal(state(done,5).skills[0].status,'confirmed');
 const active={status:'active',drill_id:'',set_id:'practice'};
 A.equal(state([active],0).recommendations.length,0);
 const confident=observation(0,'first',{points:0,selfCheck:'3'});
 const unknown=observation(0,'first',{points:0,selfCheck:'?',skipped:true});
 const timed=observation(0,'first',{points:0,selfCheck:'В',skipped:true});
 const attention=(rows,n=0)=>courseAttention({learning:state(rows,n),runs:[{status:'pending'}]});
 A.equal(attention([confident]).attention[0].skillId,'measure');
 A.equal(attention([unknown]).attention[0].skillId,'measure');
 A.equal(attention([timed]).attention.length,0);
 A.equal(attention([timed],1).countDue,1);
 A.equal(attention([timed],1).pending,1);
 A.equal(state([unknown],0).skills[0].attempts,0);
 A.equal(attention([confident,observation(1,'first')]).attention.length,0);
});

const privateTask=t=>{for(const key of ['answers','solution','rubric','hint','key'])A(!Object.hasOwn(t,key),key);};
const noKeys=run=>{run.tasks.forEach(privateTask);A(!Object.hasOwn(run,'evidence'));A(!Object.hasOwn(run,'snapshot'));};
const start=(setId,taskId)=>({setId,taskId,requestId:randomUUID()});
const path=r=>'/courses/runs/'+r.id;
test('Курсы HTTP × PostgreSQL: выдача, права, сохранение, попытки, проверка, таймеры и восстановление',
 {timeout:65000},async t=>{
  A.equal(process.env.TEST_ACCOUNTS,'1','Только временная тестовая база');
  const source=new URL(process.env.DATABASE_URL);
  const admin=new pg.Client({connectionString:source.href});
  await admin.connect();
  const scope='qa_course_engine_'+randomUUID().replaceAll('-','');
  const files=await mkdtemp(join(tmpdir(),'theoremika-course-engine-'));
  let app,base;
  const packs=['oge','base','profile'].map(examFixture);
  // A deliberately long in-memory text isolates the transport threshold
  // from the size or contents of any real syllabus supplied in the release.
  packs[0].weeks[0].lessons[0].theory+='\nПроверяем передачу большой страницы курса.'.repeat(600);
  const launch=async()=>{
    app=await service({DATABASE_URL:source.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',coursePacks:packs,FILES_DIR:files});
    A.equal((await app.db.query('SELECT current_schema() AS name')).rows[0].name,scope);
    base=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+app.server.address().port)));
  };
  async function send(method,route,body,cookie,status=200) {
    const headers={'x-theoremika':'1',origin:base};
    if (cookie) headers.cookie=cookie;
    if (Buffer.isBuffer(body)) headers['content-type']='image/png';
    else if (body && !(body instanceof FormData)) {headers['content-type']='application/json';body=JSON.stringify(body);}
    const res=await fetch(base+'/api'+route,{method,headers,body});
    if (status!=null && res.status!==status) A.fail(method+' '+route+': ожидался '+status+', получен '+res.status+' '+(await res.text()).slice(0,200));
    return res;
  }
  const login=async(name,password='Mock-Group-52')=>(await send('POST','/login',{email:name+'@example.test',password})).headers.get('set-cookie').split(';')[0];
  const get=(route,cookie,status)=>send('GET',route,null,cookie,status).then(r=>r.json());
  const post=(route,b,cookie,status)=>send('POST',route,b,cookie,status).then(r=>r.json());
  const beginning=(set,cookie,task)=>post('/courses/oge/start',start(set,task),cookie);
  try{
    await admin.query('CREATE SCHEMA '+scope);
    source.searchParams.set('options','-c search_path='+scope);
    await launch();
    const tutor=await login('teacher','Mock-Sigma-41'),sasha=await login('sasha'),vera=await login('vera');
    const masha=await login('masha','Mock-Delta-52'),nina=await login('nina');
    const idOf=async cookie=>(await get('/today',cookie)).user.id;
    const sid=await idOf(sasha),vid=await idOf(vera),mid=await idOf(masha),nid=await idOf(nina);
    const open=(studentIds,active=true,status)=>post('/courses/oge/enroll',{studentIds,active},tutor,status);
    const permit=(studentIds,setId,active=true,dueAt=null,status)=>post('/courses/oge/assign',{studentIds,setId,active,dueAt},tutor,status);
    await t.test('Нет обхода через каталог, хранилище материалов, другую роль или поиск',async()=>{
      await get('/courses',null,401);
      const courses=(await get('/courses',sasha)).courses;
      A.deepEqual(courses.map(c=>c.id),['oge','base','profile']);
      A(courses.every(c=>c.enrolled && !c.students));
      const own=await get('/courses/oge',sasha);
      const page=async encoding=>fetch(base+'/api/courses/oge',{headers:{cookie:sasha,'accept-encoding':encoding}});
      const compressed=await page('gzip');
      A.equal(compressed.headers.get('content-encoding'),'gzip');
      A.equal(compressed.headers.get('vary'),'Accept-Encoding');
      A.match(compressed.headers.get('cache-control'),/no-store/);
      const identity=await page('gzip;q=0, *;q=1');
      A.equal(identity.headers.get('content-encoding'),null);
      A.equal(identity.headers.get('vary'),'Accept-Encoding');
      A(+compressed.headers.get('content-length')<+identity.headers.get('content-length'));
      A.equal(await compressed.text(),await identity.text());
      const plain=await send('GET','/courses/base',null,sasha);
      A.equal(plain.headers.get('content-encoding'),null);
      A.equal(own.roster.length,0);
      A(!JSON.stringify(own).includes(vid));
      A(own.sets.every(s=>!s.assigned.length));
      A(own.sets.every(s=>!Object.hasOwn(s,'dueByStudent')));
      A(own.sets.filter(s=>s.timed).every(s=>!s.taskIds.length));
      A(own.sets.every(s=>s.available));
      const lesson=own.weeks[0].lessons[0];
      A(lesson.theory.includes('делим'));
      A.equal(own.skills[0].status,'empty');
      const marker=await send('POST','/courses/oge/read',{lessonId:lesson.id,read:true},sasha);
      A.equal(marker.headers.get('content-encoding'),null);
      await post('/courses/oge/read',{lessonId:lesson.id,read:true},sasha);
      const after=await get('/courses/oge',sasha);
      A.equal(after.progress.read,1);A.equal(after.progress.xp,0);
      await post('/courses/oge/read',{lessonId:lesson.id,read:false},sasha);
      A.equal((await get('/courses/oge',sasha)).progress.read,0);
      await post('/courses/oge/read',{lessonId:lesson.id,read:true},tutor,403);
      await post('/courses/oge/read',{lessonId:'missing',read:true},sasha,422);
      await post('/courses/oge/enroll',{studentIds:[vid],active:true},sasha,403);
      await post('/courses/oge/assign',{studentIds:[vid],active:true,setId:'quiz'},sasha,403);
      await get('/courses/oge?studentId='+vid,sasha,403);
      await get('/courses/oge?studentId='+randomUUID(),tutor,404);
      await get('/courses/oge/sets/quiz',sasha,403);
      await get('/courses/oge/sets/homework',masha,403);
      A.equal((await get('/courses/oge/sets/quiz',tutor)).tasks[0].answers[0],'31');
      await post('/courses/oge/start',start('quiz'),tutor,403);
      await post('/courses/oge/start',start('practice','test-task'),sasha,422);
      const bank=await get('/courses/oge/practice?limit=1&offset=1',sasha);
      A.equal(bank.total,2);A.equal(bank.tasks[0].id,'second');privateTask(bank.tasks[0]);
      const bySkill=await get('/courses/oge/practice?skillId=measure&q='+encodeURIComponent('ЛЕНТА'),sasha);
      A.equal(bySkill.total,1);privateTask(bySkill.tasks[0]);
      const combo=await get('/courses/oge/practice?position=2&difficulty=foundation&type=digits&state=fresh&skillId=units',sasha);
      A.equal(combo.total,1);A.equal(combo.tasks[0].id,'second');
      A.equal((await get('/courses/oge/practice?type=written',sasha)).total,0);
      A.equal((await get('/courses/oge/practice?state=unsolved',sasha)).total,0);
      A.equal((await get('/courses/oge/practice?state=transfer',sasha)).total,0);
      await get('/courses/base/practice?position=22',sasha,422);
      await get('/courses/profile/practice?position=20',sasha,422);
      await get('/courses/oge/practice?difficulty=invalid',sasha,422);
      await get('/courses/oge/practice?state=unknown',sasha,422);
      await get('/courses/oge/practice?type=essay',sasha,422);
      A.equal((await get('/courses/oge/practice?q='+encodeURIComponent('дециметров'),sasha)).total,0);
      await get('/courses/oge/practice?offset=-1',sasha,422);
      await get('/courses/oge/practice?limit=101',sasha,422);
      await get('/courses/oge/practice?skillId=invented',sasha,404);
      for(const url of ['/content/oge/course.json','/db/004.sql','/server/courses-catalog.mjs','/tests/course-fixture.mjs']){
        A.equal((await fetch(base+url,{headers:{cookie:sasha}})).status,404);
      }
    });
    let issued;
    await t.test('Только приглашённые, атомарная выдача, даты, отзыв и восстановление',async()=>{
      A((await get('/courses',masha)).courses.every(c=>!c.enrolled));
      await get('/courses/oge',masha,404);
      await get('/courses/oge/practice',masha,404);
      await post('/courses/oge/start',start('practice'),masha,404);
      await open([mid],true,409);
      const invite=await post('/invitations',{student:mid,minutes:60},tutor,201);
      await post('/accept',{token:invite.token},masha);
      await open([mid,mid],true,422);
      await open([mid,randomUUID()],true,409);
      await get('/courses/oge',masha,404);
      await permit([mid],'quiz',true,null,409);
      A.equal((await open([mid])).count,1);
      A.equal((await open([mid])).count,1);
      A.deepEqual((await get('/courses/oge',masha)).sets.filter(s=>s.available).map(s=>s.kind),['practice','homework','diagnostic']);
      await post('/courses/oge/start',start('quiz'),masha,404);
      await permit([mid],'quiz',true,'2026-02-31T12:00:00Z',422);
      const deadline=new Date(Date.now()+3600000).toISOString();
      A.equal((await permit([mid],'quiz',true,deadline)).dueAt,deadline);
      const card=(await get('/courses',masha)).courses.find(c=>c.id==='oge');
      A.equal(card.assignedDue.setId,'quiz');A.equal(card.assignedDue.dueAt,deadline);
      const teacher=await get('/courses/oge',tutor);
      A.equal(teacher.students,11);
      A(teacher.roster.every(m=>Array.isArray(m.attention)&&m.pending===0&&Number.isInteger(m.countDue)));
      A(teacher.sets.find(s=>s.id==='quiz').assigned.includes(mid));
      A.equal(teacher.sets.find(s=>s.id==='quiz').dueByStudent[mid],deadline);
      const req=start('quiz');
      const [a,b,c]=await Promise.all([post('/courses/oge/start',req,masha),post('/courses/oge/start',req,masha),beginning('quiz',masha)]);
      A.equal(a.id,b.id);A.equal(a.id,c.id);noKeys(a);
      issued=a;
      A.equal(a.dueAt,deadline);
      A.equal(Date.parse(a.expiresAt)-Date.parse(a.startedAt),900000);
      A(a.tasks.every(q=>!q.hasHint&&!q.familyId&&!q.skillIds.length));
      await post('/courses/oge/start',{...req,setId:'practice'},masha,409);
      await get(path(a),sasha,404);await get(path(a),tutor,404);
      A(!(await get('/courses/oge',tutor)).runs.some(r=>r.id===a.id));
      A.equal((await get('/courses',masha)).courses[0].activeRun.id,a.id);
      const practice=await beginning('practice',masha);
      A.notEqual(practice.id,a.id);
      A.equal((await get('/courses',masha)).courses[0].activeRun.id,a.id);
      A.equal((await get('/courses/oge',masha)).activeRun.id,a.id);
      await permit([mid],'quiz',false);
      A(!Object.hasOwn((await get('/courses/oge',tutor)).sets.find(s=>s.id==='quiz').dueByStudent,mid));
      await get(path(a),masha,404);
      A(!(await get('/courses/oge',masha)).runs.some(r=>r.id===a.id));
      await permit([mid],'quiz',true,new Date(Date.now()-60000).toISOString());
      A.equal((await get(path(a),masha)).late,true);
      await open([mid],false);
      await get('/courses/oge',masha,404);
      await get(path(a),masha,404);
      await open([mid]);
      A.equal((await beginning('quiz',masha)).expiresAt,a.expiresAt);
    });
    await t.test('Конфликт вкладок, одна квитанция и отложенные ключи контрольной',async()=>{
      const r=issued,p=path(r),target=p+'/draft';
      await post(p+'/hint',{version:0,taskId:'test-task'},masha,404);
      await post(target,{version:0,answers:{first:'подмена'}},masha,422);
      await post(target,{version:0,answers:{'test-task':'x'.repeat(257)}},masha,422);
      await post(target,{version:0,answers:{'test-proof':'x'.repeat(12001)}},masha,422);
      const writes=await Promise.all(['31','34'].map(value=>
        send('POST',target,{version:0,answers:{'test-task':value}},masha,null)));
      A.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
      const old=await writes.find(r=>r.status===200).json();
      A.equal(old.version,1);A.equal(old.answered,1);noKeys(old);
      const retry=await post(target,{version:0,answers:old.answers},masha);
      A.equal(retry.version,1);
      const reset=await post(target,{version:1,answers:{'test-task':''}},masha);
      A.equal(reset.answered,0);
      const answers={'test-task':'31','test-words':'ОБЪЕМ','test-proof':'Длина 90 см.'};
      const final={version:reset.version,answers,score:400,released:true,grades:{'test-proof':{points:2}}};
      const [a,b]=await Promise.all([post(p+'/submit',final,masha),post(p+'/submit',final,masha)]);
      A.equal(a.receipt,b.receipt);A(a.receipt);A.equal(a.status,'pending');
      A.equal(a.released,false);A.equal(a.score,2);A.equal(a.pending,1);A.equal(a.late,true);
      noKeys(a);
      await post(p+'/submit',{version:a.version,answers:{'test-task':'41'}},masha,409);
      await post(p+'/draft',{version:a.version,answers:{}},masha,409);
      await post(p+'/review',{version:a.version,grades:{}},masha,403);
      await get(p,vera,404);
      A.equal((await get('/courses',tutor)).courses[0].pending,1);
      A.equal((await get('/courses/oge',tutor)).roster.find(m=>m.id===mid).pending,1);
      A.equal((await get('/courses',masha)).courses[0].assignedDue,null);
      A.equal((await get('/courses/oge?studentId='+mid,tutor)).runs[0].id,a.id);
      const teacher=await get(p,tutor);
      A.equal(teacher.tasks[2].rubric.length,3);A.equal(teacher.history.length,0);
      await post(p+'/review',{version:a.version,grades:{},release:true},tutor,409);
      const mark=(key,points,feedback='')=>({version:a.version,grades:{[key]:{points,feedback}}});
      await post(p+'/review',mark('test-task',0,'Нет'),tutor,422);
      await post(p+'/review',mark('test-proof',3),tutor,422);
      await post(p+'/review',mark('test-proof',0.5,'Вопрос'),tutor,422);
      await post(p+'/review',mark('test-proof',1),tutor,422);
      const feedback=mark('test-proof',1,'Сравни метры и сантиметры.');
      const partial=await post(p+'/review',feedback,tutor);
      A.equal(partial.status,'graded');A.equal(partial.released,false);
      A.equal(partial.score,3);A.equal(partial.pending,0);
      A.equal((await post(p+'/review',feedback,tutor)).version,partial.version);
      const hidden=await get(p,masha);noKeys(hidden);
      A.equal(hidden.grades['test-proof'].feedback,'Сравни метры и сантиметры.');
      await post(p+'/review',mark('test-proof',2),tutor,409);
      const release=await post(p+'/review',{version:partial.version,grades:{},release:true},tutor);
      const shown=await get(p,masha);
      A(shown.released&&shown.tasks[2].rubric&&shown.tasks[2].solution);
      A.equal((await post(p+'/submit',final,masha)).receipt,a.receipt);
      const revised=await post(p+'/review',{version:release.version,grades:{'test-proof':{points:2}},release:false},tutor);
      A.equal(revised.score,4);A.equal(revised.released,true);
      A.equal((await get(p,tutor)).history.length,3);
      A(!Object.hasOwn(await get(p,masha),'history'));
      A.equal((await beginning('quiz',masha)).id,a.id);
      await open([mid],false);
      await get(p,masha,404);
      A.equal((await get(p,tutor)).score,4);
      A.equal((await get('/courses',tutor)).courses[0].pending,0);
      await open([mid]);
    });
    await t.test('Фотография: проверка типа, замена, удаление, доступ и фиксация после отправки',async()=>{
      const a=await beginning('homework',sasha),p=path(a);
      const image=await sharp({create:{width:50,height:42,channels:3,background:'#124783'}}).png().toBuffer();
      const upload=(version,bytes=image,status=200)=>post(p+'/photo/third?version='+version,bytes,sasha,status);
      const imagePath=r=>'/courses/photos/'+r.photos.third;
      await post(p+'/photo/third',image,sasha,422);
      await post(p+'/photo/third?version=0',image,tutor,403);
      await post(p+'/photo/third?version=0',image,vera,404);
      await upload(0,Buffer.from('not a photo'),422);
      await post(p+'/photo/first?version=0',image,sasha,422);
      let photo=await upload(0);
      A.equal(photo.answered,1);A(photo.photos.third);A.equal(photo.version,1);
      A.equal((await upload(0)).photos.third,photo.photos.third);
      await get(imagePath(photo),tutor,404);
      await get(imagePath(photo),masha,404);
      const preview=await send('GET',imagePath(photo),null,sasha);
      A.equal(preview.headers.get('content-type'),'image/jpeg');
      A.equal((await sharp(Buffer.from(await preview.arrayBuffer())).metadata()).format,'jpeg');
      const form=new FormData();
      form.append('photo',new Blob([image],{type:'image/png'}),'work.png');
      const changed=await upload(1,form);
      A.notEqual(changed.photos.third,photo.photos.third);
      await get(imagePath(photo),sasha,404);
      const deleted=await (await send('DELETE',p+'/photo/third?version=2',null,sasha)).json();
      A.equal(deleted.answered,0);A.equal(deleted.version,3);
      await get(imagePath(changed),sasha,404);
      await post(p+'/submit',{version:3,answers:{}},sasha,422);
      photo=await upload(3);
      const receipt=await post(p+'/submit',{version:4,answers:{}},sasha);
      A.equal(receipt.pending,1);A.equal(receipt.status,'pending');
      A.equal((await beginning('homework',sasha)).id,a.id);
      await upload(receipt.version,image,409);
      await send('DELETE',p+'/photo/third?version='+receipt.version,null,sasha,409);
      await send('GET',imagePath(photo),null,tutor);
      const graded=await post(p+'/review',{version:receipt.version,grades:{third:{points:2,feedback:'Обосновано.'}}},tutor);
      A.equal(graded.released,true);
      const pupil=await get(p,sasha);
      A(pupil.tasks[0].solution);A.equal(pupil.score,2);
      const detail=await get('/courses/oge',sasha);
      A.equal(detail.progress.xp,20);
      A(detail.skills.every(s=>s.evidence[0].kind==='independent'));
      await permit([sid],'homework',false);
      await get(imagePath(photo),sasha,404);await get(p,sasha,404);
      await send('GET',imagePath(photo),null,tutor);
      await permit([sid],'homework');
      A.equal((await beginning('homework',sasha)).ordinal,2);
      const locked=await app.db.query('SELECT id FROM course_photos WHERE id=$1',[photo.photos.third]);
      A.equal(locked.rowCount,1);
    });
    await t.test('Практика: подсказка между вкладками и попытками, без XP за готовый ответ',async()=>{
      const req=start('practice','first');
      const drill=await post('/courses/oge/start',req,vera);
      A.equal(drill.drillTaskId,'first');A.equal(drill.taskCount,1);
      const full=await beginning('practice',vera);
      A.notEqual(full.id,drill.id);A.equal(full.drillTaskId,null);
      const hinted=await post(path(drill)+'/hint',{version:0,taskId:'first'},vera);
      noKeys(hinted);A(hinted.hints.first);
      const afterHint=await get('/courses/oge/practice',vera);
      A.equal(afterHint.tasks[0].used,true);
      A.equal((await get('/courses/oge/practice?state=unsolved',vera)).total,1);
      A.equal((await get('/courses/oge/practice?state=fresh',vera)).total,1);
      const done=await post(path(full)+'/submit',{version:0,answers:{first:'3/2',second:'31'}},vera);
      A.equal(done.score,2);A(done.released&&done.tasks[0].solution);
      A.equal((await get('/courses/oge',vera)).progress.xp,10);
      await post(path(drill)+'/submit',{version:hinted.version,answers:{first:'1.50'}},vera);
      A.equal((await post('/courses/oge/start',req,vera)).id,drill.id);
      const again=await beginning('practice',vera,'first');
      A.equal(again.ordinal,2);A.notEqual(again.id,drill.id);
      await post(path(again)+'/submit',{version:0,answers:{first:'1,5'}},vera);
      const state=await get('/courses/oge',vera);
      A.equal(state.progress.xp,10);A.equal(state.progress.completed,1);
      A.equal(state.skills[0].attempts,0);
      A.equal(state.skills[1].attempts,1);
      A((await get('/courses/oge/practice',vera)).tasks.every(t=>t.used&&t.solved));
      A.equal((await get('/courses/oge/practice?state=solved&limit=1',vera)).total,2);
      A.equal((await get('/courses/oge/practice?state=fresh',vera)).total,0);
      A(!state.recommendations.length);
      const second=await beginning('practice',vera,'second');
      await post(path(second)+'/hint',{version:0,taskId:'second'},vera);
      A.equal((await get('/courses/oge',vera)).progress.xp,10);
      await permit([vid],'practice',false);
      await get(path(again),vera,404);
      A.equal((await get('/courses/oge/practice',vera)).total,0);
      await post('/courses/oge/start',start('practice','first'),vera,404);
      await permit([vid],'practice');
    });
    await t.test('Самооценка диагностики хранится отдельно от баллов',async()=>{
      const r=await beginning('diagnostic',masha),p=path(r);
      A.equal(Date.parse(r.expiresAt)-Date.parse(r.startedAt),3600000);
      await post(p+'/draft',{version:0,answers:{},selfCheck:{full:'9'}},masha,422);
      await post(p+'/draft',{version:0,answers:{},selfCheck:{wrong:'2'}},masha,422);
      const a=await post(p+'/draft',{version:0,answers:{},selfCheck:{full:'?'}},masha);
      A.deepEqual(a.selfCheck,{full:'?'});A.equal(a.answered,0);
      const b=await post(p+'/draft',{version:a.version,answers:{full:'105'},selfCheck:{full:''}},masha);
      A.deepEqual(b.selfCheck,{});
      const c=await post(p+'/submit',{version:b.version,answers:{},selfCheck:{full:'1'}},masha);
      A.equal(c.score,1);A.deepEqual(c.selfCheck,{full:'1'});noKeys(c);
      A.deepEqual((await get(p,tutor)).selfCheck,{full:'1'});
      const oleg=await login('oleg'), diagnostic=await beginning('diagnostic',oleg);
      const failure=await post(path(diagnostic)+'/submit',{version:0,answers:{full:'95'},selfCheck:{full:'3'}},oleg);
      A.equal(failure.score,0);
      const report=(await get('/courses/oge',tutor)).roster.find(m=>m.id===failure.studentId);
      A.equal(report.attention[0].skillId,'measure');
      A.match(report.attention[0].reason,/уверенность/);
    });
    await t.test('Истёкшее время: только записанный черновик, даже если продолжить после выключения',async()=>{
      const reference=await beginning('diagnostic',sasha);
      const seed=async(id,value)=> (await app.db.query(`INSERT INTO course_runs
        (teacher,student,course_id,set_id,ordinal,title,kind,snapshot,revision,started_at,expires_at,answers,answered,task_count,possible)
        SELECT teacher,$1,course_id,set_id,1,title,kind,snapshot,revision,clock_timestamp()-interval '61 minutes',
        clock_timestamp()-interval '1 minute',$2,1,task_count,possible FROM course_runs WHERE id=$3 RETURNING id`,
        [id,{full:value},reference.id])).rows[0];
      const past=await seed(vid,'104');
      const refused=await post(path(past)+'/submit',{version:0,answers:{full:'105'}},vera);
      A.equal(refused.score,0);A.equal(refused.timedOut,true);
      A.equal(refused.answers.full,'104');A.equal(refused.submittedAt,refused.expiresAt);
      A.equal((await get(path(past),vera)).receipt,refused.receipt);
      const other=await seed(nid,'105');
      await Promise.all([finishDue(app.db),finishDue(app.db)]);
      const closed=await get(path(other),nina);
      A.equal(closed.timedOut,true);A.equal(closed.status,'graded');A.equal(closed.score,1);
      noKeys(closed);
      A.equal((await post(path(other)+'/draft',{version:0,answers:{full:'1'}},nina)).answers.full,'105');
    });
    await t.test('Версия курса сохраняется: перезапуск не меняет выданное и не открывает отозванное',async()=>{
      const a=await beginning('practice',nina);
      await post(path(a)+'/draft',{version:0,answers:{first:'1,5'}},nina);
      await permit([sid],'quiz',false);
      const snapshotCount=async()=>Number((await app.db.query('SELECT count(*) FROM course_runs')).rows[0].count);
      const before=await snapshotCount();
      await app.close();app=null;
      packs[0].tasks[0].answers=['2'];packs[0].tasks[0].prompt='Длина 8 м. Разделили поровну на 4 части. Сколько метров в каждой?';
      await launch();
      A.equal(await snapshotCount(),before);
      A.equal((await get('/courses/oge',sasha)).sets.find(s=>s.id==='quiz').available,false);
      A.equal((await get('/courses/oge',tutor)).students,11);
      const after=await beginning('practice',nina);
      A.equal(after.id,a.id);A.equal(after.revision,a.revision);A.equal(after.answers.first,'1,5');
      const answer=await post(path(a)+'/submit',{version:after.version,answers:{}},nina);
      A.equal(answer.score,1);
      const fresh=await beginning('practice',nina);
      A.notEqual(fresh.id,a.id);A.notEqual(fresh.revision,a.revision);
      A.equal(fresh.tasks[0].prompt,packs[0].tasks[0].prompt);
      A.equal((await post(path(fresh)+'/submit',{version:0,answers:{first:'2'}},nina)).score,1);
      A.equal((await get('/courses/oge',nina)).skills[0].evidence.filter(e=>e.kind==='independent').length,3);
    });
  }finally{
    if(app)await app.close();
    try { await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE'); }
    finally {await admin.end();await rm(files,{force:true,recursive:true});}
  }
});
