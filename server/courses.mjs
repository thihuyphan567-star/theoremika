import { cycleAction, cycleJournal, replacedHomes } from './course-cycle.mjs';
import { assert, Problem, transaction, many, json, validId, field } from './common.mjs';
import { requireRole } from './access.mjs';
import { changeAccess, markRead, noAccess, accepted, canOpen } from './courses-access.mjs';
import { publicTask, publicSet } from './courses-catalog.mjs';
import { runAction, photoBytes, openRun, runSummary, finishDue, solutionPDF } from './courses-runs.mjs';
import { courseLearning, blankProgress, courseAttention } from './courses-skills.mjs';

const notFound = 'Раздел курса не найден.';
const authorised = (user,teacher,pupil) => user.role==='teacher' ? teacher : pupil;

// One consistent DB snapshot per page. Never SELECT the submissions, snapshots
// or JPEG blobs for an index page, and don't read active drafts on behalf of a tutor.
async function records(db,user,ids,overview) {
  const tutor=user.role==='teacher';
  await finishDue(db,user);
  return transaction(db, async tx=>{
    await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const members=await many(tx,`SELECT a.id,a.display_name AS name, NOT a.enabled AS disabled, e.course_id,e.active
      FROM accounts a JOIN invitations i ON i.student=a.id AND ${accepted}
      LEFT JOIN course_enrolments e ON e.teacher=i.teacher AND e.student=a.id AND e.course_id=ANY($2::text[])
      WHERE a.role='student' AND a.claimed AND ${authorised(user,'i.teacher=$1','a.id=$1 AND e.active')}
      ORDER BY a.display_name,a.id`,user.id,ids);
    if (tutor&&overview) {
      const counts=await many(tx,`SELECT r.course_id,count(*)::int AS count
        FROM course_runs r JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student
        WHERE r.teacher=$1 AND ${accepted} AND r.status='pending' AND r.course_id=ANY($2::text[])
        GROUP BY r.course_id`,user.id,ids);
      return {members,counts};
    }
    const assignments=await many(tx,`SELECT ca.student,ca.course_id,ca.set_id,ca.active,ca.due_at
      FROM course_assignments ca JOIN course_enrolments e USING(teacher,student,course_id)
      JOIN invitations i ON i.teacher=ca.teacher AND i.student=ca.student
      WHERE ${authorised(user,'ca.teacher=$1','ca.student=$1 AND e.active')}
        AND ${accepted} AND ca.course_id=ANY($2::text[])`,user.id,ids);
    const read=await many(tx,`SELECT cr.student,cr.course_id,cr.lesson_id FROM course_reading cr
      JOIN course_enrolments e USING(teacher,student,course_id)
      JOIN invitations i ON i.teacher=cr.teacher AND i.student=cr.student
      WHERE ${authorised(user,'cr.teacher=$1','cr.student=$1 AND e.active')}
        AND ${accepted} AND cr.course_id=ANY($2::text[])`,user.id,ids);
    const hints=await many(tx,`SELECT h.student,h.course_id,h.condition_hash FROM course_seen_hints h
      JOIN course_enrolments e USING(teacher,student,course_id)
      JOIN invitations i ON i.teacher=h.teacher AND i.student=h.student
      WHERE ${authorised(user,'h.teacher=$1','h.student=$1 AND e.active')}
        AND ${accepted} AND h.course_id=ANY($2::text[])`,user.id,ids);
    const rows=await many(tx,`SELECT r.id,r.student,r.course_id,r.set_id,r.drill_id,r.ordinal,
      r.title,r.kind,r.status,r.version,r.started_at,r.expires_at,r.due_at,r.submitted_at,r.reviewed_at,
      r.receipt,r.timed_out,r.released,r.task_count,r.answered,r.pending,r.score,r.possible,r.evidence,
      a.display_name AS learner
      FROM course_runs r JOIN course_enrolments e USING(teacher,student,course_id)
      JOIN accounts a ON r.student=a.id
      JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student
      WHERE ${authorised(user,"r.teacher=$1 AND r.status<>'active'",'r.student=$1 AND e.active')}
        AND ${accepted} AND r.course_id=ANY($2::text[])
      ORDER BY r.started_at DESC,r.id`,user.id,ids);
    return {members,assignments,read,rows,hints};
  });
}

function card(course,enrolled) {
  return {...course.intro,enrolled,students:0,pending:0,progress:blankProgress(),activeRun:null,assignedDue:null};
}
const dateFirst=(a,b)=>a&&b?a-b:a?-1:b?1:0;
const priorityRun=runs=>runs.filter(r=>r.status==='active').sort((a,b)=>
  dateFirst(a.expiresAt,b.expiresAt)||dateFirst(a.dueAt,b.dueAt)||b.startedAt-a.startedAt)[0]||null;
function studentState(course,data,id) {
  const entries = list=>list.filter(r=>r.course_id===course.id && r.student===id);
  const links=new Map(entries(data.assignments).map(row=>[row.set_id,row]));
  const readLessons=entries(data.read).map(r=>r.lesson_id).filter(k=>course.lessons.has(k));
  const rows=entries(data.rows);
  const available=new Set([...course.groups.values()].filter(s=>!id||canOpen(links.get(s.id),s.kind)).map(s=>s.id));
  const learning=courseLearning(course,rows,readLessons,available,undefined,entries(data.hints).map(h=>h.condition_hash));
  const runs=rows.map(runSummary);
  const current=new Map();
  for (const r of runs) if (!r.drillTaskId && !current.has(r.setId)) current.set(r.setId,r);
  const assigned=[...links.values()].filter(a=>a.active && a.due_at && available.has(a.set_id)
    && (!current.has(a.set_id)||current.get(a.set_id).status==='active')).sort((a,b)=>a.due_at-b.due_at)[0];
  const next=assigned && course.groups.get(assigned.set_id);
  const assignedDue = next ?
    {courseId:course.id,setId:next.id,title:next.title,kind:next.kind,dueAt:assigned.due_at} : null;
  return {learning,links,readLessons,available,runs,current,assignedDue};
}

async function catalog(db,user,courses) {
  const data=await records(db,user,[...courses.keys()],true);
  const result=[];
  for (const [cid,course] of courses) {
    const members=data.members.filter(r=>r.course_id===cid&&r.active&&!r.disabled);
    const tutor=user.role==='teacher';
    const item=card(course,tutor||!!members.length);
    if (tutor) {
      item.students=members.length;
      item.pending=data.counts.find(r=>r.course_id===cid)?.count||0;
    } else if (item.enrolled) {
      const state=studentState(course,data,user.id);
      item.progress=state.learning.progress;
      const visible=state.runs.filter(r=>state.available.has(r.setId));
      item.activeRun=priorityRun(visible);
      item.assignedDue=state.assignedDue;
      item.pending=visible.filter(r=>r.status==='pending').length;
    }
    result.push(item);
  }
  return {courses:result};
}

const fold=text=>text.toLocaleLowerCase('ru').replaceAll('ё','е').replace(/\s+/gu,' ').trim();
const integer=(query,key,fallback,min,max)=>{
  if (!query.has(key)) return fallback;
  const raw=query.get(key),v=Number(raw);
  assert(/^\d{1,9}$/.test(raw) && v>=min && v<=max,422,'Проверь размер и начало страницы.');
  return v;
};
function bank(course,state,query) {
  const skill=field(query.get('skillId')||'',160,true);
  assert(!skill || course.skills.has(skill),404,'Навык не найден.');
  const q=fold(field(query.get('q')||'',240,true));
  const position=integer(query,'position',0,1,course.intro.exam.taskCount);
  const difficulty=query.get('difficulty')||'', type=query.get('type')||'', status=query.get('state')||'';
  assert(['','foundation','standard','challenge'].includes(difficulty)
    && ['','numeric','digits','text','written'].includes(type)
    && ['','fresh','solved','unsolved','transfer'].includes(status),422,'Проверь выбранные фильтры банка.');
  const offset=integer(query,'offset',0,0,100000000);
  const limit=integer(query,'limit',50,1,100);
  const tasks=[];
  let total=0;
  const {known,correct,prior}=state.learning;
  for (const {task,setIds,hash} of skill ? course.questionsBySkill.get(skill) : course.practice) {
    if ((position&&task.position!==position)||(difficulty&&task.difficulty!==difficulty)||(type&&task.type!==type)) continue;
    const visible=setIds.filter(k=>state.available.has(k));
    if (!visible.length) continue;
    if (q && !fold([task.prompt,task.id,task.position,...task.skillIds.map(k=>course.skills.get(k).title),
      ...visible.map(k=>course.groups.get(k).title)].join(' ')).includes(q)) continue;
    const used=known.has(hash), solved=correct.has(hash);
    const transfer=!used && (skill ? [skill]:task.skillIds).some(k=>prior.get(k)?.size && !prior.get(k).has(task.familyId));
    if ((status==='fresh'&&used)||(status==='solved'&&!solved)||
      (status==='unsolved'&&(!used||solved))||(status==='transfer'&&!transfer)) continue;
    total++;
    if (total<=offset||tasks.length>=limit) continue;
    tasks.push({...publicTask(task,true),setIds:visible,used,solved,readyForTransfer:transfer});
  }
  return {tasks,total,offset,limit};
}

async function detail(db,user,course,query,practice) {
  const tutor=user.role==='teacher';
  const studentId=query.get('studentId');
  if (studentId) requireRole(user,'teacher');
  const data=await records(db,user,[course.id],false);
  if (!tutor) assert(data.members.some(m=>m.id===user.id && m.active),404,noAccess);
  const selected=tutor ? (studentId ? validId(studentId) : null) : user.id;
  if (selected) assert(data.members.some(m=>m.id===selected),404,noAccess);
  const state=studentState(course,data,selected);
  if (practice) return bank(course,state,query);
  const {learning,readLessons,available,links,current,assignedDue}=state;
  const availableByStudent=new Map();
  const dueBySet=new Map(),explicitBySet=new Map();
  const roster=tutor ? data.members.map(m=>{
    const learner=m.id===selected?state:studentState(course,data,m.id);
    if (m.active&&!m.disabled) {
      availableByStudent.set(m.id,learner.available);
      for (const [sid,a] of learner.links) {
        if (!a.active||!learner.available.has(sid)) continue;
        if (!explicitBySet.has(sid)) explicitBySet.set(sid,[]);
        explicitBySet.get(sid).push(m.id);
        if (!a.due_at) continue;
        if (!dueBySet.has(sid)) dueBySet.set(sid,{});
        dueBySet.get(sid)[m.id]=a.due_at;
      }
    }
    return {id:m.id,name:m.name,active:Boolean(m.active),disabled:m.disabled,
      progress:learner.learning.progress,...courseAttention(learner)};
  }) : [];
  const optionalHomes=replacedHomes(course,links);
  const sets=[...course.groups.values()].map(s=>{
    const open=available.has(s.id);
    const assigned=tutor ? [...availableByStudent.keys()].filter(k=>availableByStudent.get(k).has(s.id)) : [];
    return {...s,...(optionalHomes.has(s.id)?{role:'optional'}:{}),taskIds:!tutor&&s.timed?[]:s.taskIds,available:open,assigned,
      ...(tutor?{dueByStudent:dueBySet.get(s.id)||{},explicitlyAssigned:explicitBySet.get(s.id)||[]}:{assignedToMe:!!links.get(s.id)?.active}),dueAt:open ? links.get(s.id)?.due_at??null : null,
      run:open||tutor ? current.get(s.id)??null : null};
  });
  const runs=!selected ? data.rows.map(runSummary) : state.runs.filter(r=>tutor||available.has(r.setId));
  // Hide links to withdrawn assessments, but keep first-exposure history intact:
  // a fresh drill cannot give duplicate XP when an earlier task is withdrawn.
  const allowed=new Set(runs.map(r=>r.id));
  const skills=tutor ? learning.skills : learning.skills.map(s=>({...s,evidence:s.evidence.filter(e=>allowed.has(e.runId))}));
  return {...card(course,true),weeks:course.weeks,sets,skills,readLessons,roster,runs,
    students:availableByStudent.size,pending:runs.filter(r=>r.status==='pending').length,assignedDue,
    progress:learning.progress,activeRun:priorityRun(runs),
    recommendations:learning.recommendations};
}

export async function courseRoute(db,user,courses,req,url) {
  const path=url.pathname.slice('/api/courses'.length).replace(/\/$/,'');
  const method=req.method;
  if (!path && method==='GET') return catalog(db,user,courses);
  const [,first,second,third,fourth,extra]=path.split('/');
  if (extra!==undefined) throw new Problem(404,notFound);
  if (first==='photos' && second && !third && method==='GET') return photoBytes(db,user,second);
  if (first==='runs' && second) {
    if (third==='cycle' && !fourth && (method==='GET'||method==='POST'))
      return cycleAction(db,user,courses,second,method==='POST'?await json(req):null);
    if (!third && method==='GET') return runAction(db,user,second,'get');
    if (!fourth && method==='POST' && ['draft','hint','submit','review'].includes(third))
      return runAction(db,user,second,third,await json(req));
    if (third==='pdf' && fourth && method==='GET') return solutionPDF(db,user,second,fourth);
    if (third==='photo' && fourth && (method==='POST'||method==='DELETE'||method==='PATCH')) {
      const version=integer(url.searchParams,'version',null,0,999999999);
      const page=integer(url.searchParams,'page',1,1,4);
      return runAction(db,user,second,method==='POST'?'photo':method==='PATCH'?'rotate':'remove',{taskId:fourth,version,page},req);
    }
    throw new Problem(404,notFound);
  }
  const course=courses.get(first);
  assert(course,404,noAccess);
  if (method==='GET' && second==='cycle' && !third) return cycleJournal(db,user,course,url.searchParams.get('studentId'));
  if (method==='GET' && (!second||second==='practice') && !third)
    return detail(db,user,course,url.searchParams,second==='practice');
  if (method==='GET' && second==='sets' && third && !fourth) {
    requireRole(user,'teacher');
    const set=course.sets.get(third);
    assert(set,404,notFound);
    return {set:publicSet(set),tasks:set.taskIds.map(k=>course.tasks.get(k))};
  }
  if (method==='POST' && !third) {
    if (second==='assign'||second==='enroll') return changeAccess(db,user,course,second,await json(req));
    if (second==='read') return markRead(db,user,course,await json(req));
    if (second==='start') return openRun(db,user,course,await json(req));
  }
  throw new Problem(404,notFound);
}
