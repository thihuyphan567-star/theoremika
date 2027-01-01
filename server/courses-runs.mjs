import sharp from 'sharp';
import {makePhotoPDF} from './photo-pdf.mjs';
import { assert, Problem, field, validId, digest, one, many, transaction, readBody } from './common.mjs';
import { requireRole } from './access.mjs';
import { normalise } from './education.mjs';
import { enrolment, accessFor, accepted, canOpen, noRun } from './courses-access.mjs';
import { accepts, controlled, publicSet, publicTask, questionKey } from './courses-catalog.mjs';

const record = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const conflict = 'В другой вкладке есть более новая версия. Обнови работу перед отправкой.';
const finiteVersion = v => Number.isSafeInteger(v) && v>=0;
const expired = (run,time) => run.status==='active' && run.expires_at && +time >= +run.expires_at;
const now = async tx => (await one(tx,'SELECT clock_timestamp() AS ts')).ts;
const sum = grades => Object.values(grades).reduce((p,grade)=>p+(grade.points??0),0);
const missing = grades => Object.values(grades).filter(g=>g.points===null).length;
const recordsEqual = (a,b) => Object.keys(a).length===Object.keys(b).length &&
  Object.entries(a).every(([k,v])=>v===b[k]);

// Training checkpoints are not full examinations. For mocks, show raw
// points only. Geometry in OGE is a subset, never a bonus above 31 points.
export function scoreBreakdown(r) {
  if (r.kind!=='mock'||r.status==='active') return [];
  const groups={
    oge:[['Часть 1',n=>n<=19],['Часть 2',n=>n>=20],
      ['В том числе геометрия',n=>(n>=15&&n<=19)||n>=23]],
    profile:[['Часть 1',n=>n<=12],['Часть 2',n=>n>=13]],
    base:[['№ 1–8',n=>n<=8],['№ 9–13',n=>n>=9&&n<=13],
      ['№ 14–18',n=>n>=14&&n<=18],['№ 19–21',n=>n>=19]]
  };
  return groups[r.course_id].map(([title,included])=>{
    const tasks=r.snapshot.tasks.filter(q=>included(q.position));
    const marks=tasks.map(q=>r.grades[q.id]);
    return {title,score:sum(marks),possible:tasks.reduce((total,t)=>total+t.points,0),pending:missing(marks)};
  });
}

export function runSummary(r) {
  return {id:r.id,courseId:r.course_id,setId:r.set_id,drillTaskId:r.drill_id||null,
    studentId:r.student,learner:r.learner,title:r.title,kind:r.kind,status:r.status,
    startedAt:r.started_at,submittedAt:r.submitted_at,expiresAt:r.expires_at,dueAt:r.due_at,
    reviewedAt:r.reviewed_at,released:r.released,version:r.version,
    answered:r.answered,taskCount:r.task_count,score:r.score,possible:r.possible,pending:r.pending,
    receipt:r.receipt,timedOut:r.timed_out,ordinal:r.ordinal,
    late:Boolean(r.due_at && +(r.submitted_at||new Date()) > +r.due_at)};
}
async function photoIndex(tx,run) {
  const pages=Object.create(null), first=Object.create(null);
  for(const p of await many(tx,'SELECT task_id,id,page_no FROM course_photos WHERE run_id=$1 ORDER BY page_no',run.id)){
    (pages[p.task_id]??=[]).push({id:p.id,page:p.page_no});
    first[p.task_id]??=p.id;
  }
  return {first,pages};
}
const photoMap=async(tx,run)=>(await photoIndex(tx,run)).first;
function response(r,photos,tutor,at,photoPages={}) {
  const practice=!controlled(r.kind);
  const reveal=tutor||r.released;
  const tasks=r.snapshot.tasks.map(q=>{
    const row=publicTask(q,practice && r.status==='active');
    if (!practice&&!reveal) {
      // Method names can amount to an unintended hint in a timed paper.
      delete row.familyId;
      row.skillIds=[];
    }
    if (reveal) {
      row.answers=q.answers;
      row.solution=q.solution;
      row.rubric=q.rubric;
      row.unorderedDigits=q.unorderedDigits;
    }
    return row;
  });
  return {...runSummary(r),serverNow:at,revision:r.revision,set:r.snapshot.set,
    tasks,answers:r.answers,grades:r.grades,photos,photoPages,hints:r.hints,selfCheck:r.self_check,breakdown:scoreBreakdown(r)};
}

// First authorise the immutable row identity, then acquire locks: always
// enrolment before run. A second check after waiting sees revocations.
async function lockRun(tx,user,id,exclusive=false) {
  const tutor=user.role==='teacher';
  const base=await one(tx,`
    SELECT r.teacher,r.student,r.course_id,r.set_id,r.kind FROM course_runs r
    JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student
    WHERE r.id=$1 AND ${tutor?"r.teacher=$2 AND r.status<>'active'":'r.student=$2'} AND ${accepted}`,
    validId(id),user.id);
  assert(base,404,noRun);
  if (!tutor) {
    const e=await enrolment(tx,user.id,base.course_id,exclusive,base.teacher);
    assert(canOpen(await accessFor(tx,e,base.set_id),base.kind),404,noRun);
  }
  const r=await one(tx,`
    SELECT r.*,a.display_name AS learner FROM course_runs r JOIN accounts a ON a.id=r.student
    WHERE r.id=$1 FOR UPDATE OF r`,id);
  assert(r,404,noRun);
  return r;
}

async function evidence(tx,r,grades,answers,photos,at) {
  const hashes=r.snapshot.tasks.map(questionKey);
  const help=new Set((await many(tx,`SELECT condition_hash FROM course_seen_hints
    WHERE teacher=$1 AND student=$2 AND course_id=$3 AND condition_hash=ANY($4::text[])
      AND first_seen<=$5`,r.teacher,r.student,r.course_id,hashes,at)).map(h=>h.condition_hash));
  return r.snapshot.tasks.map((q,i)=>({
    taskId:q.id,skillIds:q.skillIds,hash:hashes[i],familyId:q.familyId,points:grades[q.id].points,max:q.points,
    help:Object.hasOwn(r.hints,q.id)||help.has(hashes[i]),skipped:!answers[q.id]?.trim()&&!photos[q.id],
    written:q.type==='written',selfCheck:r.self_check[q.id]||undefined
  }));
}
function markAuto(r,answers,photos) {
  const practice = !controlled(r.kind);
  return Object.fromEntries(r.snapshot.tasks.map(q=>{
    const a=answers[q.id]??'';
    const blank=!a.trim()&&!photos[q.id];
    const pending=q.type==='written'&&!blank;
    const pass=!blank&&!pending&&accepts(q,a,practice);
    return [q.id,{points:pending?null:pass?q.points:0,automatic:!pending,
      feedback:pending?'':blank?'Ответ не отправлен.':pass?'Верно.':'Ответ не совпал с ключом.'}];
  }));
}
const numAnswered=(r,a,p)=>r.snapshot.tasks.filter(q=>a[q.id]?.trim()||p[q.id]).length;

async function finish(tx,r,answers,photos,at,timedOut,writeId=null) {
  const grades=markAuto(r,answers,photos), pending=missing(grades);
  const release=!controlled(r.kind)&&!pending;
  const calculated=await evidence(tx,r,grades,answers,photos,timedOut?r.expires_at:at);
  const next=await one(tx,`UPDATE course_runs SET
    answers=$2,answered=$3,grades=$4,pending=$5,status=$6,
    submitted_at=$7,reviewed_at=CASE WHEN $5::integer=0 THEN $7::timestamptz ELSE NULL END,
    score=$8,receipt=gen_random_uuid(),timed_out=$9,version=version+1,released=$10,
    evidence=$11,last_write=$12,self_check=$13
    WHERE id=$1 AND status='active' RETURNING *`,
    r.id,answers,numAnswered(r,answers,photos),grades,pending,pending?'pending':'graded',
    timedOut?r.expires_at:at,sum(grades),timedOut,release,JSON.stringify(calculated),writeId,r.self_check);
  assert(next,409,conflict);
  return {...next,learner:r.learner};
}

/** Expiration never trusts the client clock. A limited, non-blocking batch
 * persists timed-out work even if its owner goes offline or closes a tab. */
export async function finishDue(db,user=null) {
  return transaction(db, async tx=>{
    const expiredRuns=await many(tx,`SELECT * FROM course_runs
      WHERE status='active' AND expires_at<=clock_timestamp()
        AND ($1::uuid IS NULL OR student=$1 OR teacher=$1)
      ORDER BY expires_at,id LIMIT 100 FOR UPDATE SKIP LOCKED`,user?.id??null);
    for(const run of expiredRuns)
      await finish(tx,run,run.answers,await photoMap(tx,run),run.expires_at,true);
    return expiredRuns.length;
  });
}

export async function openRun(db,user,course,b) {
  requireRole(user,'student');
  const sid=field(b.setId,160),request=validId(b.requestId);
  const drill=b.taskId==null?'':field(b.taskId,160),source=course.sets.get(sid);
  assert(source,404,'Не удалось найти выбранную работу.');
  assert(!drill || (source.kind==='practice' && source.taskIds.includes(drill)),422,
    'Для отдельного упражнения выбери задание из тренировки.');
  return transaction(db, async tx=>{
    const e=await enrolment(tx,user.id,course.id,true);
    const rights=await accessFor(tx,e,sid);
    assert(canOpen(rights,source.kind),404,'Преподаватель ещё не открыл эту работу.');
    const signature=digest(JSON.stringify([e.teacher,course.id,sid,drill]));
    const repeat=await one(tx,'SELECT * FROM course_start_requests WHERE student=$1 AND request_id=$2',user.id,request);
    assert(!repeat || repeat.signature===signature,409,'Этот запрос уже использован для другой работы.');
    const last=repeat ?
      await one(tx,'SELECT * FROM course_runs WHERE id=$1 AND student=$2 AND teacher=$3 FOR UPDATE',repeat.run_id,user.id,e.teacher) :
      await one(tx,`SELECT * FROM course_runs WHERE student=$1 AND teacher=$2 AND course_id=$3 AND set_id=$4 AND drill_id=$5
        ORDER BY ordinal DESC LIMIT 1 FOR UPDATE`,user.id,e.teacher,course.id,sid,drill);
    let r=last;
    const at=await now(tx);
    if (!r || (!repeat && r.status==='graded' && !controlled(r.kind))) {
      const set=publicSet(source);
      if (drill) set.taskIds=[drill];
      const tasks=set.taskIds.map(k=>course.tasks.get(k));
      const snapshot={set,tasks}, possible=tasks.reduce((n,t)=>n+t.points,0);
      const expires=controlled(set.kind)?new Date(+at+set.durationMinutes*60000):null;
      r=await one(tx,`INSERT INTO course_runs(teacher,student,course_id,set_id,drill_id,ordinal,
        title,kind,snapshot,revision,started_at,expires_at,due_at,task_count,possible)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        e.teacher,user.id,course.id,sid,drill,(last?.ordinal||0)+1,set.title,set.kind,
        snapshot,digest(JSON.stringify(snapshot)),at,expires,rights?.due_at??null,tasks.length,possible);
    }
    if (!repeat) await tx.query(`INSERT INTO course_start_requests(student,request_id,signature,run_id)
      VALUES($1,$2,$3,$4)`,[user.id,request,signature,r.id]);
    const {first:photos,pages}=await photoIndex(tx,r);
    if (expired(r,at)) r=await finish(tx,r,r.answers,photos,at,true);
    return response({...r,learner:user.name},photos,false,at,pages);
  });
}

function mergedAnswers(r,patch) {
  assert(record(patch),422,'Нужен список ответов.');
  const result={...r.answers};
  const known=new Map(r.snapshot.tasks.map(q=>[q.id,q]));
  for (const [k,v] of Object.entries(patch)) {
    const task=known.get(k);
    assert(task,422,'Этот номер не входит в текущую работу.');
    const max=task.type==='written'?12000:256;
    // Keep trailing whitespace while a pupil is still typing.
    assert(typeof v==='string' && v.length<=max && !v.includes('\0') &&
      (typeof v.isWellFormed!=='function'||v.isWellFormed()),422,'Проверь формат и длину ответа: не более '+max+' символов.');
    if (v.length) result[k]=v;
    else delete result[k];
  }
  return result;
}

function mergedSelfCheck(r,patch) {
  if (patch===undefined) return r.self_check;
  assert(record(patch),422,'Нужен список отметок уверенности.');
  const result={...r.self_check};
  for (const [k,v] of Object.entries(patch)) {
    assert(r.kind==='diagnostic' && r.snapshot.set.taskIds.includes(k) && ['','1','2','3','В','?'].includes(v),
      422,'В диагностике отметь 1, 2, 3, В или ?.');
    if (v) result[k]=v;
    else delete result[k];
  }
  return result;
}

async function reviewRun(tx,r,b,writeId,user) {
  assert(r.status!=='active',409,'Ученик ещё не закончил работу.');
  assert(record(b.grades) && (b.release===undefined||typeof b.release==='boolean'),422,'Проверь оценки и комментарии.');
  const grades=structuredClone(r.grades), audit={};
  let changed=false;
  for (const [key,mark] of Object.entries(b.grades)) {
    const q=r.snapshot.tasks.find(t=>t.id===key);
    assert(q?.type==='written' && !grades[key].automatic && record(mark),422,'Оценивать можно только сданные письменные решения.');
    const points=mark.points;
    assert(Number.isInteger(points)&&points>=0&&points<=q.points,422,'Баллы должны соответствовать критериям задания.');
    const feedback=field(mark.feedback??'',3000,true);
    assert(feedback.isWellFormed?.()!==false && (points===q.points || feedback.length>=3),
      422,'Добавь вопрос или комментарий для неполного решения.');
    if (grades[key].points!==points || grades[key].feedback!==feedback) changed=true;
    grades[key]=audit[key]={points,feedback,automatic:false};
  }
  const pending=missing(grades), finished=pending===0;
  assert(finished || !b.release,409,'Сначала проверь все письменные решения.');
  const released = r.released || (finished && (!controlled(r.kind)||b.release===true));
  if (!changed && released===r.released) return r;
  const next=await one(tx,`UPDATE course_runs SET grades=$2,score=$3,version=version+1,pending=$4,status=$5,
    released=$6,reviewed_at=CASE WHEN $4::integer=0 THEN COALESCE(reviewed_at,clock_timestamp()) ELSE NULL END,
    evidence=$7,last_write=$8 WHERE id=$1 RETURNING *`,
    r.id,grades,sum(grades),pending,finished?'graded':'pending',released,
    JSON.stringify(r.evidence.map(item=>({...item,points:grades[item.taskId].points}))),writeId);
  await tx.query(`INSERT INTO course_review_log(run_id,version,teacher,marks,released)
    VALUES($1,$2,$3,$4,$5)`,[r.id,next.version,user.id,audit,released]);
  return {...next,learner:r.learner};
}

// Authentication and support for the selected run are checked before using
// sharp on an uploaded file. No request parameter is ever a filesystem path.
const limit=10*1024*1024;
async function imageBody(req) {
  const type=req.headers['content-type']||'';
  const bytes=await readBody(req,limit+100000);
  let file=bytes;
  if (/^multipart\/form-data;/i.test(type)) {
    let data;
    try { data=await new Response(bytes,{headers:{'Content-Type':type}}).formData(); }
    catch { throw new Problem(400,'Не удалось прочитать фотографию.'); }
    const photo=data.get('photo');
    assert(data.getAll('photo').length===1 && photo && typeof photo!=='string',422,'Нужна одна фотография решения.');
    file=Buffer.from(await photo.arrayBuffer());
  } else assert(/^image\/(?:png|jpeg|webp)(?:;|$)/i.test(type),415,'Выбери JPEG, PNG или WebP.');
  assert(file.length && file.length<=limit,413,'Допустим размер фото до 10 МБ.');
  const image=await normalise(file);
  assert(image.length<=limit,413,'Попробуй фотографию меньшего размера.');
  return image;
}

export async function runAction(db,user,id,op,b={},req=null) {
  const teacher=user.role==='teacher';
  if (op!=='get') {
    requireRole(user,op==='review'?'teacher':'student');
    assert(finiteVersion(b.version),422,'Укажи версию попытки.');
  }
  let image;
  if (op==='photo') {
    await transaction(db, async tx=>{
      const r=await lockRun(tx,user,id);
      assert(r.snapshot.tasks.some(t=>t.id===b.taskId&&t.type==='written'),422,'Фотография нужна только для письменного номера.');
    });
    image=await imageBody(req);
  }
  return transaction(db, async tx=>{
    let r=await lockRun(tx,user,id,op==='hint'||op==='submit');
    let {first:photos,pages}=await photoIndex(tx,r);
    const at=await now(tx);
    const present=state=>response(state,photos,teacher,at,pages);
    if (expired(r,at)) {
      r=await finish(tx,r,r.answers,photos,at,true);
      // Crucial: commit finalisation, not a rollback caused by a late write.
      return present(r);
    }
    if (op==='get') {
      const out=present(r);
      if (teacher) out.history=await many(tx,`SELECT version,marks,released,marked_at AS "markedAt"
        FROM course_review_log WHERE run_id=$1 ORDER BY version`,r.id);
      return out;
    }
    const writeId=digest(JSON.stringify([user.id,op,b,image?digest(image):null]));
    if (r.last_write===writeId) return present(r);
    if (op==='submit' && r.status!=='active') {
      const submitted=mergedAnswers(r,b.answers);
      assert(r.timed_out||(recordsEqual(submitted,r.answers)&&recordsEqual(mergedSelfCheck(r,b.selfCheck),r.self_check)),
        409,'Работа уже сдана. Новые ответы не были сохранены.');
      return present(r);
    }
    if (r.timed_out && !teacher) return present(r);
    assert(r.version===b.version,409,conflict);
    if (op==='review') return present(await reviewRun(tx,r,b,writeId,user));
    assert(r.status==='active',409,'Ответы уже переданы на проверку.');
    let answers=r.answers;
    if (op==='draft'||op==='submit') {
      answers=mergedAnswers(r,b.answers);
      const check=mergedSelfCheck(r,b.selfCheck);
      if (op==='submit') {
        assert(controlled(r.kind)||numAnswered(r,answers,photos)>0,422,'Добавь хотя бы один ответ или снимок.');
        return present(await finish(tx,{...r,self_check:check},answers,photos,at,false,writeId));
      }
      if (recordsEqual(answers,r.answers)&&recordsEqual(check,r.self_check)) return present(r);
      r.self_check=check;
    } else if (op==='hint') {
      const task=r.snapshot.tasks.find(t=>t.id===b.taskId);
      assert(!controlled(r.kind) && task?.hint,404,'Для этого задания подсказка недоступна.');
      if (Object.hasOwn(r.hints,task.id)) return present(r);
      await tx.query(`INSERT INTO course_seen_hints(teacher,student,course_id,condition_hash,run_id,first_seen)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,[r.teacher,r.student,r.course_id,questionKey(task),r.id,at]);
      r.hints[task.id]=task.hint;
    } else if (['photo','remove','rotate'].includes(op)) {
      const task=r.snapshot.tasks.find(t=>t.id===b.taskId);
      assert(task?.type==='written',422,'Фотография доступна только для письменного задания.');
      const page=b.page??1;
      assert(Number.isInteger(page)&&page>=1&&page<=4,422,'Выбери страницу с 1 по 4.');
      if (op==='photo') {
        await tx.query(`INSERT INTO course_photos(run_id,task_id,page_no,picture)
          VALUES($1,$2,$3,$4) ON CONFLICT(run_id,task_id,page_no) DO UPDATE SET picture=EXCLUDED.picture,
          id=EXCLUDED.id,uploaded_at=EXCLUDED.uploaded_at`,[id,task.id,page,image]);
      } else if(op==='remove'){
        await tx.query('DELETE FROM course_photos WHERE run_id=$1 AND task_id=$2 AND page_no=$3',[id,task.id,page]);
      } else {
        const original=await one(tx,'SELECT picture FROM course_photos WHERE run_id=$1 AND task_id=$2 AND page_no=$3',id,task.id,page);
        assert(original,404,'Снимок недоступен.');
        const turned=await sharp(original.picture).rotate(90).jpeg({quality:90,mozjpeg:true}).toBuffer();
        await tx.query('UPDATE course_photos SET id=gen_random_uuid(),picture=$4 WHERE run_id=$1 AND task_id=$2 AND page_no=$3',[id,task.id,page,turned]);
      }
      ({first:photos,pages}=await photoIndex(tx,r));
    } else throw new Problem(404,noRun);
    const updated=await one(tx,`UPDATE course_runs SET answers=$2,answered=$3,hints=$4,
      version=version+1,last_write=$5,self_check=$6 WHERE id=$1 RETURNING *`,
      r.id,answers,numAnswered(r,answers,photos),r.hints,writeId,r.self_check);
    return present({...updated,learner:r.learner});
  });
}

export async function photoBytes(db,user,id) {
  const tutor=user.role==='teacher';
  const row=await one(db,`SELECT p.picture FROM course_photos p
    JOIN course_runs r ON r.id=p.run_id
    JOIN course_enrolments e ON e.teacher=r.teacher AND e.student=r.student AND e.course_id=r.course_id
    JOIN invitations i ON i.teacher=e.teacher AND i.student=e.student
    LEFT JOIN course_assignments a ON a.student=r.student AND a.teacher=r.teacher AND a.course_id=r.course_id AND a.set_id=r.set_id
    WHERE p.id=$1 AND ${accepted}
      AND ${tutor?"r.teacher=$2 AND r.status<>'active'":
        "r.student=$2 AND e.active AND COALESCE(a.active,r.kind IN ('practice','homework','diagnostic'))"}`,
    validId(id),user.id);
  assert(row,404,'Снимок недоступен.');
  return row.picture;
}

export async function solutionPDF(db,user,id,taskId) {
  requireRole(user,'teacher');
  const bytes=await transaction(db,async tx=>{
    const run=await lockRun(tx,user,id);
    assert(run.snapshot.tasks.some(t=>t.id===taskId&&t.type==='written'),404,'Снимки недоступны.');
    const pages=await many(tx,'SELECT picture FROM course_photos WHERE run_id=$1 AND task_id=$2 ORDER BY page_no',run.id,taskId);
    assert(pages.length,404,'Снимки недоступны.');
    return pages.map(p=>p.picture);
  });
  return makePhotoPDF(bytes);
}
