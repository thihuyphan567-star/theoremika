/** Dated programmes and privacy-preserving iCalendar export.
 * Never reinterpret a date-only value in a host or browser timezone. All
 * programme arithmetic is on YYYY-MM-DD values; live events are real instants.
 * Week deadlines: 21:00 Moscow (18:00 UTC). A timed paper's clock never moves.
 */
import {assert,one,many,transaction,json,digest} from './common.mjs';
import {requireRole} from './access.mjs';
import {dayOf} from './learning-state.mjs';

const MS_DAY=86400000;
const dayMs=date=>Date.parse(date+'T00:00:00Z');
const isoDay=n=>new Date(n).toISOString().slice(0,10);
const add=(day,n)=>isoDay(dayMs(day)+n*MS_DAY);
const programmeToday=()=>dayOf(Date.now());
const validDay=v=>typeof v==='string' && /^20\d\d-\d\d-\d\d$/.test(v)
  && Number.isFinite(dayMs(v)) && isoDay(dayMs(v))===v;
const moscowClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',hourCycle:'h23'});
function endTime(day){
  const guess=new Date(day+'T18:00:00.000Z');
  // Also keep historical schedules correct when Moscow observed UTC+4.
  return new Date(+guess+(21-Number(moscowClock.format(guess)))*3600000);
}

export function datedWeeks(count,startDate,pauses={},today=programmeToday()) {
  let day=startDate;
  return Array.from({length:count},(_,i)=>{
    const number=i+1, pause=Number(pauses[number]||0);
    if(!day)return {number,pause:0,start:null,end:null,current:false,dueAt:null};
    const start=add(day,pause), end=add(start,6);
    day=add(start,7);
    return {number,pause,start,end,current:start<=today&&today<=end,dueAt:endTime(end)};
  });
}
async function schedule(tx,teacher,courseId){
  return one(tx,`SELECT to_char(start_date,'YYYY-MM-DD') AS "startDate",pauses,version
    FROM course_schedules WHERE teacher=$1 AND course_id=$2`,teacher,courseId);
}
// The shared lock serialises the first timetable creation with assignment and
// cycle writes, too (there may be no row on which to SELECT ... FOR SHARE).
async function scheduleLock(tx,teacher,courseId,write){
  const fn=write?'pg_advisory_xact_lock':'pg_advisory_xact_lock_shared';
  await tx.query(`SELECT ${fn}(hashtextextended($1, 7707))`,[teacher+':'+courseId]);
}
export async function weekDue(tx,teacher,_student,courseId,week){
  await scheduleLock(tx,teacher,courseId,false);
  const rec=await schedule(tx,teacher,courseId);
  if(!rec)return null;
  assert(Number.isInteger(week)&&week>=1&&week<=21,422,'Проверь номер недели.');
  return datedWeeks(week,rec.startDate,rec.pauses)[week-1].dueAt;
}

const activeContact=`i.accepted_at IS NOT NULL AND i.revoked_at IS NULL
  AND e.active AND a.enabled AND a.claimed`;
const unfinished=`NOT EXISTS (SELECT 1 FROM course_runs done
  WHERE done.teacher=ca.teacher AND done.student=ca.student AND done.course_id=ca.course_id
    AND done.set_id=ca.set_id AND done.drill_id=''
    AND (done.status<>'active' OR done.expires_at<=clock_timestamp()))`;
const noCourse='Календарь недоступен. Проверь доступ к курсу.';

async function rebase(tx,teacher,course,weeks,adopt,students=null){
  const deadlines=[...course.sets.values()].filter(s=>weeks[s.week-1]?.dueAt)
    .map(s=>({id:s.id,due:weeks[s.week-1].dueAt.toISOString()}));
  // Do not touch the assignments or attempts of people whose access ended.
  // Never update a submitted run, its deadline, or the timer of an active run.
  const row=await one(tx,`WITH dates AS (
      SELECT * FROM jsonb_to_recordset($3::jsonb) d(id text,due timestamptz)
    ), moved AS (
      UPDATE course_assignments ca SET due_at=d.due,auto_due=true,changed_at=clock_timestamp()
      FROM dates d,course_enrolments e JOIN invitations i USING(teacher,student)
        JOIN accounts a ON a.id=e.student
      WHERE ca.teacher=$1 AND ca.course_id=$2 AND ca.active AND ca.set_id=d.id
        AND ca.teacher=e.teacher AND ca.student=e.student AND ca.course_id=e.course_id
        AND ($5::uuid[] IS NULL OR ca.student=ANY($5::uuid[]))
        AND ${activeContact} AND ${unfinished}
        AND (ca.auto_due OR ($4::boolean AND ca.due_at IS NULL))
        AND ca.due_at IS DISTINCT FROM d.due
      RETURNING ca.teacher,ca.student,ca.course_id,ca.set_id,ca.due_at
    ), drafts AS (
      UPDATE course_runs r SET due_at=m.due_at FROM moved m
       WHERE r.teacher=m.teacher AND r.student=m.student AND r.course_id=m.course_id
         AND r.set_id=m.set_id AND r.status='active'
         AND (r.expires_at IS NULL OR r.expires_at>clock_timestamp())
         AND NOT EXISTS(SELECT 1 FROM course_recovery_tasks q WHERE q.target_run=r.id) RETURNING r.id
    ) SELECT (SELECT count(*)::int FROM moved) AS updated,(SELECT count(*)::int FROM drafts) AS drafts`,
    teacher,course.id,JSON.stringify(deadlines),adopt,students);
  return row;
}
// Reopening an enrolment must not resurrect stale automatic deadlines from
// the previous timetable. Caller holds the enrolment row locks.
export async function synchroniseEnrolments(tx,teacher,course,students){
 if(!students.length)return;
 await scheduleLock(tx,teacher,course.id,false);
 const rec=await schedule(tx,teacher,course.id);
 if(rec)await rebase(tx,teacher,course,datedWeeks(course.weeks.length,rec.startDate,rec.pauses),false,students);
}
async function save(tx,user,course,b){
  requireRole(user,'teacher');
  // Lock enrolments before touching dates, in the same order used by issue,
  // openRun and track changes. No concurrent draft can copy a pre-shift due.
  await tx.query(`SELECT student FROM course_enrolments WHERE teacher=$1 AND course_id=$2
    AND active ORDER BY student FOR UPDATE`,[user.id,course.id]);
  await scheduleLock(tx,user.id,course.id,true);
  const prev=await schedule(tx,user.id,course.id);
  assert(b.version===(prev?.version??0),409,'Календарь уже изменён. Обнови программу и повтори.');
  assert(validDay(b.startDate),422,'Укажи реальную дату старта: год с 2000 по 2099.');
  assert(b.adoptUndated===undefined||typeof b.adoptUndated==='boolean',422,'Проверь режим сроков.');
  const pauses={...(prev?.pauses||{})};
  if(b.week!=null||b.pauseDays!=null){
    assert(Number.isInteger(b.week)&&b.week>=2&&b.week<=course.weeks.length
      &&Number.isInteger(b.pauseDays)&&b.pauseDays>=0&&b.pauseDays<=90,
      422,'Пауза перед неделей: от 0 до 90 целых дней. Для первой недели измени старт.');
    if(b.pauseDays)pauses[b.week]=b.pauseDays;
    else delete pauses[b.week];
  }
  const dated=datedWeeks(course.weeks.length,b.startDate,pauses);
  await tx.query(`INSERT INTO course_schedules(teacher,course_id,start_date,pauses,version)
     VALUES($1,$2,$3,$4,1)
     ON CONFLICT(teacher,course_id) DO UPDATE SET start_date=EXCLUDED.start_date,pauses=EXCLUDED.pauses,
     version=course_schedules.version+1,changed_at=clock_timestamp()`,[user.id,course.id,b.startDate,JSON.stringify(pauses)]);
  return rebase(tx,user.id,course,dated,b.adoptUndated===true);
}
async function view(tx,user,course){
  const tutor=user.role==='teacher';
  if(!tutor)requireRole(user,'student');
  const teacher=tutor?user.id:(await one(tx,`SELECT e.teacher FROM course_enrolments e
    JOIN invitations i USING(teacher,student) JOIN accounts a ON a.id=e.student
    WHERE e.student=$1 AND e.course_id=$2 AND ${activeContact}`,user.id,course.id))?.teacher;
  assert(teacher,404,noCourse);
  const rec=await schedule(tx,teacher,course.id);
  const today=programmeToday();
  const weeks=datedWeeks(course.weeks.length,rec?.startDate,rec?.pauses,today);
  const lessons=await many(tx,`SELECT l.id,l.title,l.starts_at AS "startsAt",l.duration,l.course_week AS week
    FROM lessons l JOIN teaching_groups g ON l.group_id=g.id
    WHERE g.teacher=$1 AND l.course_id=$2 AND NOT l.cancelled
      AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM memberships m WHERE m.group_id=g.id AND m.student=$3
        AND m.joined_at<=l.starts_at AND (m.left_at IS NULL OR m.left_at>l.starts_at)))
    ORDER BY l.starts_at,l.id`,teacher,course.id,tutor?null:user.id);
  // Only unfinished explicit assignments. No grades, learner names, meeting
  // URLs, keys or invite tokens in the returned calendar or the .ics file.
  const assignments=await many(tx,`SELECT ca.set_id AS "setId",ca.due_at AS "dueAt",ca.auto_due AS "autoDue",
      count(*)::int AS count,
      row_number() OVER (PARTITION BY ca.set_id ORDER BY min(ca.student::text))::int AS series
    FROM course_assignments ca JOIN course_enrolments e USING(teacher,student,course_id)
      JOIN invitations i USING(teacher,student) JOIN accounts a ON a.id=e.student
    WHERE ca.teacher=$1 AND ca.course_id=$2 AND ca.active AND ${activeContact}
      AND ($3::uuid IS NULL OR ca.student=$3) AND ${unfinished}
    GROUP BY ca.set_id,ca.due_at,ca.auto_due ORDER BY ca.due_at,ca.set_id`,
    teacher,course.id,tutor?null:user.id);
  const items=assignments.filter(a=>course.sets.has(a.setId));
  return {courseId:course.id,today,version:rec?.version??0,startDate:rec?.startDate??null,weeks,lessons,
    deadlines:items.filter(a=>a.dueAt).map(a=>({...a,title:course.sets.get(a.setId).title,
      overdue:a.dueAt.getTime()<Date.now()})),
    automatic:items.filter(a=>a.autoDue).reduce((n,a)=>n+a.count,0),
    undated:items.filter(a=>!a.dueAt&&!a.autoDue).reduce((n,a)=>n+a.count,0)};
}

const calendarStamp=value=>new Date(value).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
const dayStamp=value=>value.replaceAll('-','');
const safeText=t=>String(t).replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n')
  .replace(/[\x00-\x1f\x7f]/g,' ').replaceAll(',','\\,').replaceAll(';','\\;');
function foldLine(line){
  let bytes=0,out='';
  for(const char of line){
    const len=Buffer.byteLength(char,'utf8');
    if(bytes+len>75){out+='\r\n ';bytes=1}
    bytes+=len;out+=char;
  }
  return out;
}
export function calendarFile(data,course,owner,now=new Date()){
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Theoremika//Course Calendar//RU',
    'CALSCALE:GREGORIAN','X-WR-CALNAME:'+safeText(course.intro.title)];
  const event=(id,title,start,end)=>{
    const uid=digest(owner+':'+course.id+':'+id);
    lines.push('BEGIN:VEVENT','UID:'+uid+'@theoremika.local','DTSTAMP:'+calendarStamp(now),
       'SEQUENCE:'+String(data.version||0),start,end,'SUMMARY:'+safeText(title),'CLASS:PRIVATE','TRANSP:TRANSPARENT','END:VEVENT');
  };
  for(const w of data.weeks){
    if(w.start)event('w'+w.number,'Неделя '+w.number+' · '+course.weeks[w.number-1].title,
      'DTSTART;VALUE=DATE:'+dayStamp(w.start),'DTEND;VALUE=DATE:'+dayStamp(add(w.end,1)));
  }
  for(const l of data.lessons)event('l'+l.id,l.title,
    'DTSTART:'+calendarStamp(l.startsAt),'DTEND:'+calendarStamp(+new Date(l.startsAt)+l.duration*60000));
  // A pupil has one calendar event per set. For the teacher it is one per
  // deadline cohort, ordered by learner rather than time. Moving the due
  // date never changes an event's UID within the same list of recipients.
  for(const d of data.deadlines)event('a'+d.setId+':'+(d.series||1),
    'Сдать · '+d.title,'DTSTART:'+calendarStamp(d.dueAt),'DURATION:PT1M');
  lines.push('END:VCALENDAR');
  return Buffer.from(lines.map(foldLine).join('\r\n')+'\r\n','utf8');
}
export async function calendarRoute(db,user,courses,req,url){
  const found=/^\/api\/calendar\/([a-z0-9-]+)(\.ics)?$/.exec(url.pathname);
  const c=found&&courses.get(found[1]);
  assert(c&&['GET','POST'].includes(req.method)&&!(found[2]&&req.method!=='GET'),404,noCourse);
  const edit=req.method==='POST';
  if(edit)requireRole(user,'teacher');
  const body=edit?await json(req):null;
  return transaction(db,async tx=>{
    if(!edit)await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const changes=edit?await save(tx,user,c,body):null;
    const result=await view(tx,user,c);
    if(found[2])return calendarFile(result,c,user.id);
    return changes?{...result,...changes}:result;
  });
}
