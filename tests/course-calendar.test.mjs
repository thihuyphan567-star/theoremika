import test from 'node:test';
import {strict as A} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import pg from 'pg';
import {service} from '../server/service.mjs';
import {examFixture} from './course-fixture.mjs';
import {calendarFile,datedWeeks} from '../server/course-calendar.mjs';
import {meetingLink} from '../server/groups.mjs';
import {prepareCourse} from '../server/courses-catalog.mjs';

test('Учебный календарь: гражданские даты, високосный февраль, переход года и перерывы',()=>{
 const day=datedWeeks(4,'2028-02-26',{2:7,3:1},'2028-03-10');
 A.deepEqual(day.map(w=>[w.start,w.end]),[
   ['2028-02-26','2028-03-03'],['2028-03-11','2028-03-17'],['2028-03-19','2028-03-25'],['2028-03-26','2028-04-01']]);
 A(!day.some(w=>w.current),'Перерыв не считается учебной неделей.');
 A.equal(day[1].dueAt.toISOString(),'2028-03-17T18:00:00.000Z');
 A.equal(datedWeeks(2,'2026-12-27',{},'2027-01-03')[1].current,true);
 A.equal(datedWeeks(21,null)[0].start,null);
 A.equal(datedWeeks(1,'2012-06-11')[0].dueAt.toISOString(),'2012-06-17T17:00:00.000Z',
   'Московское время в июне 2012 года было UTC+4');
 const pack=examFixture();pack.sets[0].role='optional';pack.sets[0].estimated_min=9;
 const course=prepareCourse(pack);
 A.equal(course.groups.get('practice').role,'optional');
 A.equal(course.groups.get('practice').estimated_min,9);
 pack.sets[0].role='html';A.throws(()=>prepareCourse(pack),/статус комплекта/);
 pack.sets[0].role='optional';pack.sets[0].estimated_min=-9;A.throws(()=>prepareCourse(pack),/расчёт времени/);
});
test('iCalendar: UTF-8 по 75 октетов, границы дня, экранирование; только HTTPS для созвона',()=>{
 const pack=examFixture();pack.weeks[0].title='Повторение, задачи; графики ✏️'.repeat(7);
 const fakeMeeting='Разбор\r\nBEGIN:VEVENT\r\nATTENDEE:bad@example.test';
 const data={weeks:datedWeeks(1,'2027-01-11'),lessons:[{id:'one',title:fakeMeeting,startsAt:'2027-01-16T18:00:00+03:00',duration:55}],deadlines:[]};
 const out=calendarFile(data,prepareCourse(pack),'pupil').toString();
 A.ok(out.endsWith('END:VCALENDAR\r\n'));
 A.ok(out.split('\r\n').every(line=>Buffer.byteLength(line,'utf8')<=75));
 A.equal(out.split('\r\n').filter(l=>l==='BEGIN:VEVENT').length,2);
 A.ok(!out.includes('\r\nATTENDEE'));
 A.ok(!out.includes('�'));
 A.match(out,/DTEND;VALUE=DATE:20270118/);
 A.match(out,/DTEND:20270116T155500Z/);
 A.ok(out.replaceAll('\r\n ','').includes('Повторение\\, задачи\\; графики ✏️'));
 A.equal(meetingLink(undefined),null);A.equal(meetingLink('  '),null);
 A.equal(meetingLink('https://meet.example.test/r?id=1'), 'https://meet.example.test/r?id=1');
 for(const bad of ['mailto:abc@example.test','http://test.example','https://host@site.example/r','javascript:void(0)','https://user:pw@test.invalid','https://a\n.example.org','https://foo bar','https://x\\y']){
   A.throws(()=>meetingLink(bad),e=>e.status===422,bad);
 }
});
test('Календарь HTTP: переносы, ручные сроки, таймер, загрузка .ics и видимость созвона',{timeout:60000},async t=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только временная тестовая база');
 const uri=new URL(process.env.DATABASE_URL);
 const admin=new pg.Client({connectionString:uri.href});
 await admin.connect();
 const scope='qa_calendar_'+randomUUID().replaceAll('-','');
 const files=await mkdtemp(join(tmpdir(),'theoremika-calendar-'));
 let app,base;
 const pack=examFixture();pack.weeks[0].setIds=['diagnostic','practice'];
 pack.weeks.push({number:2,title:'Проверка',summary:'Зачёт',lessons:[],setIds:['quiz','homework']});
 pack.sets.filter(s=>['quiz','homework'].includes(s.id)).forEach(s=>s.week=2);
 try{
  await admin.query('CREATE SCHEMA '+scope);
  uri.searchParams.set('options','-c search_path='+scope);
  app=await service({DATABASE_URL:uri.href,TEST_ACCOUNTS:'1',GROUP_FIXTURE:'1',coursePacks:[pack],FILES_DIR:files});
  A.equal((await app.db.query('SELECT current_schema() AS name')).rows[0].name,scope);
  base=await new Promise(r=>app.server.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+app.server.address().port)));
  async function send(path,cookie=null,body=null,status=200){
   const headers={'x-theoremika':'1',origin:base};
   if(cookie)headers.cookie=cookie;
   if(body)headers['content-type']='application/json';
   const res=await fetch(base+'/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
   if(res.status!==status)A.fail(path+': '+res.status+' ≠ '+status+' '+await res.text());
   return res;
  }
  const login=async(name,password)=>(await send('login',null,{email:name+'@example.test',password})).headers.get('set-cookie').split(';')[0];
  const api=async(...args)=>(await send(...args)).json();
  const teacher=await login('teacher','Mock-Sigma-41'),sasha=await login('sasha','Mock-Group-52'),vera=await login('vera','Mock-Group-52'),other=await login('masha','Mock-Delta-52');
  const user=async cookie=>(await api('today',cookie)).user.id;
  const sid=await user(sasha),vid=await user(vera);
  const cal='calendar/oge';
  const save=(data,n)=>api(cal,teacher,data,n);
  const start='2031-01-13';
  const grant=(student,setId,body={},status)=>api('courses/oge/assign',teacher,{studentIds:[student],active:true,setId,...body},status);
  const begin=async setId=>api('courses/oge/start',sasha,{setId,requestId:randomUUID()});
  await send(cal,null,null,401);await send(cal,other,null,404);
  await send(cal+'.ics',other,null,404);await send(cal,sasha,{version:0,startDate:start},403);
  await save({version:0,startDate:'2027-02-29'},422);
  await save({version:0,startDate:start,week:2,pauseDays:-1},422);
  await save({version:0,startDate:start,week:3,pauseDays:2},422);
  await grant(sid,'quiz',{autoDue:true},409);
  await grant(sid,'quiz',{autoDue:true,dueAt:'2030-01-01T22:00:00Z'},422);
  const v1=await save({version:0,startDate:start});
  A.equal(v1.version,1);A.equal(v1.weeks[0].end,'2031-01-19');A.equal(v1.updated,0);
  A.equal((await api(cal,sasha)).undated,2);
  await save({version:0,startDate:start},409);
  const manual='2031-01-15T20:20:00.000Z';
  await grant(vid,'quiz',{dueAt:manual});
  const scheduled=await grant(sid,'quiz',{autoDue:true});
  A.equal(scheduled.dueAt,'2031-01-26T18:00:00.000Z');
  const quizEvent=async who=>{
   const text=(await (await send(cal+'.ics',who)).text()).replaceAll('\r\n ','');
   const block=text.split('BEGIN:VEVENT').find(part=>part.includes('SUMMARY:Сдать · Контрольный блок'));
   A.ok(block);
   return {id:/UID:([^\r]+)/.exec(block)[1],start:/DTSTART:(\d+T\d+Z)/.exec(block)[1],version:/SEQUENCE:(\d+)/.exec(block)[1]};
  };
  const initialEvent=await quizEvent(sasha);
  A.equal(initialEvent.start,'20310126T180000Z');
  A.notEqual(initialEvent.id,(await quizEvent(vera)).id,'UID принадлежит аккаунту, а не только работе.');
  const timed=await begin('quiz');
  A.equal(timed.dueAt,scheduled.dueAt);
  const v2=await save({version:1,startDate:start,week:2,pauseDays:7,adoptUndated:true});
  A.equal(v2.version,2);A.equal(v2.weeks[1].start,'2031-01-27');
  A(v2.updated>1);A.equal(v2.drafts,1);
  const active=await api('courses/runs/'+timed.id,sasha);
  A.equal(active.expiresAt,timed.expiresAt);A.equal(active.dueAt,'2031-02-02T18:00:00.000Z');
  const shiftedEvent=await quizEvent(sasha);
  A.deepEqual(shiftedEvent,{id:initialEvent.id,start:'20310202T180000Z',version:'2'});
  const studentCalendar=await api(cal,sasha);
  A.equal(studentCalendar.weeks[1].start,'2031-01-27');
  A.equal(studentCalendar.deadlines.find(d=>d.setId==='quiz').dueAt,active.dueAt);
  A(!JSON.stringify(studentCalendar).includes(manual));
  const otherDue=(await api(cal,vera)).deadlines.find(d=>d.setId==='quiz');
  A.equal(otherDue.autoDue,false);A.equal(otherDue.dueAt,manual);
  const sent=await api('courses/runs/'+active.id+'/submit',sasha,{version:active.version,answers:{'test-task':'31'}});
  A.equal(sent.status,'graded');
  await grant(sid,'homework',{autoDue:true});await grant(sid,'homework',{dueAt:manual});
  const concurrent=await Promise.all([0,1].map(async n=>{
   const res=await fetch(base+'/api/'+cal,{method:'POST',headers:{cookie:teacher,'content-type':'application/json','x-theoremika':'1',origin:base},
     body:JSON.stringify({version:2,startDate:start,week:2,pauseDays:n})});
   return res.status;
  }));
  A.deepEqual(concurrent.sort(),[200,409]);
  A.equal((await api('courses/runs/'+active.id,sasha)).dueAt,active.dueAt);
  const final=(await api(cal,sasha)).deadlines;
  A(!final.find(d=>d.setId==='quiz'));A.equal(final.find(d=>d.setId==='homework').dueAt,manual);
  // A concurrent teacher override owns the deadline regardless of write order.
  await grant(sid,'homework',{autoDue:true});
  const draft=await begin('homework');
  const promised='2031-02-14T11:15:00.000Z';
  await Promise.all([
   save({version:3,startDate:start,week:2,pauseDays:10}),
   grant(sid,'homework',{dueAt:promised}),
  ]);
  A.equal((await api('courses/runs/'+draft.id,sasha)).dueAt,promised);
  const post=await save({version:4,startDate:start,week:2,pauseDays:0,adoptUndated:true});
  A.equal(post.weeks[1].start,'2031-01-20');
  A.equal((await api('courses/runs/'+draft.id,sasha)).dueAt,promised);
  A.equal((await api(cal,sasha)).deadlines.find(d=>d.setId==='homework').autoDue,false);
  const g=await api('groups',teacher,{name:'Дневная группа'});
  await api('memberships',teacher,{student:sid,group_id:g.id});
  const valid={group_id:g.id,starts_at:new Date(Date.now()+3600*1000).toISOString(),
    title:'План работы',duration:50,meeting_url:'https://meet.example.test/r?secret=do-not-export',course_id:'oge',course_week:2};
  await api('lessons',teacher,{...valid,course_week:0},422);
  await api('lessons',teacher,{...valid,meeting_url:'javascript:void(0)'},422);
  const lesson=await api('lessons',teacher,valid);
  const scheduledLesson=async who=>(await api('today',who)).lessons.find(l=>l.id===lesson.id);
  A.equal((await scheduledLesson(sasha)).meeting_url,valid.meeting_url);
  A.equal(await scheduledLesson(vera),undefined);
  A(!JSON.stringify(await api(cal,vera)).includes(lesson.id));
  const ics=await send(cal+'.ics',sasha);
  A.match(ics.headers.get('content-type'),/^text\/calendar/);
  A.match(ics.headers.get('content-disposition'),/^attachment;/);
  A.match(ics.headers.get('cache-control'),/no-store/);
  const bytes=await ics.text();
  A.match(bytes,/План работы/);A(!bytes.includes('do-not-export'));A(!bytes.includes('example.test'));
  await api('lessons',teacher,{id:lesson.id,cancelled:true});
  A.equal((await scheduledLesson(sasha)).meeting_url,null);
  A(!(await api(cal,sasha)).lessons.some(l=>l.id===lesson.id));
  await grant(sid,'practice',{autoDue:true});
  const work=await begin('practice');
  A.equal(work.dueAt,'2031-01-19T18:00:00.000Z');
  await api('courses/oge/enroll',teacher,{studentIds:[sid],active:false});
  await send(cal+'.ics',sasha,null,404);
  await save({version:5,startDate:'2031-01-20'});
  const original=await app.db.query('SELECT due_at FROM course_runs WHERE id=$1',[work.id]);
  A.equal(original.rows[0].due_at.toISOString(),work.dueAt,'Пока доступ закрыт, работа не меняется.');
  await api('courses/oge/enroll',teacher,{studentIds:[sid],active:true});
  A.equal((await api('courses/runs/'+work.id,sasha)).dueAt,'2031-01-26T18:00:00.000Z');
  A.equal((await api('courses/runs/'+draft.id,sasha)).dueAt,promised);
  A.equal((await api('courses/runs/'+active.id,sasha)).dueAt,active.dueAt);
 }finally{
  if(app)await app.close();
  await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE');
  await admin.end();
  await rm(files,{recursive:true,force:true});
 }
});
