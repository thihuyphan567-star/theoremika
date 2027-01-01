import { assert, field, many, one, transaction, validId } from './common.mjs';
import { instant } from './groups.mjs';
import { weekDue, synchroniseEnrolments } from './course-calendar.mjs';
import { requireRole } from './access.mjs';
import { byDefault, controlled } from './courses-catalog.mjs';

export const accepted = 'i.accepted_at IS NOT NULL AND i.revoked_at IS NULL';
export const noAccess = 'Курс недоступен. Проверь аккаунт или попроси преподавателя открыть доступ.';
export const noRun = 'Работа не найдена или нет доступа.';
export const canOpen = (row,kind) => row ? row.active : byDefault(kind);

export async function enrolment(tx,studentId,courseId,exclusive=false,teacherId=null) {
  const e=await one(tx,`
    SELECT e.* FROM course_enrolments e
    JOIN invitations i ON i.student=e.student AND i.teacher=e.teacher
    JOIN accounts a ON a.id=e.student AND a.enabled AND a.claimed
    WHERE e.student=$1 AND e.course_id=$2 AND e.active AND ${accepted}
      AND ($3::uuid IS NULL OR e.teacher=$3)
    FOR ${exclusive?'UPDATE':'SHARE'} OF e`,studentId,courseId,teacherId);
  assert(e,404,noAccess);
  return e;
}

export async function accessFor(tx,e,setId) {
  return one(tx,`SELECT active,due_at FROM course_assignments
    WHERE teacher=$1 AND student=$2 AND course_id=$3 AND set_id=$4`,e.teacher,e.student,e.course_id,setId);
}

export async function courseFixtures(db,courses) {
  if (!courses.size) return;
  await transaction(db, async tx=>{
    await tx.query('SELECT pg_advisory_xact_lock(6310814)');
    for (const [cid,course] of courses) {
      // One marker per course: server restarts cannot restore a withdrawn assignment.
      const seeded=await one(tx,`INSERT INTO fixture_history(name) VALUES($1)
        ON CONFLICT DO NOTHING RETURNING name`, 'courses-v4-'+cid);
      if (!seeded) continue;
      await tx.query(`INSERT INTO course_enrolments(teacher,student,course_id)
        SELECT i.teacher,i.student,$1 FROM invitations i JOIN accounts t ON t.id=i.teacher
        JOIN accounts a ON a.id=i.student
        WHERE t.email='teacher@example.test' AND ${accepted}
          AND a.email=ANY($2::text[]) ON CONFLICT DO NOTHING`,
        [cid,['sasha','vera','oleg','yana','ilya','sofya','artem','nina','dima','rita'].map(x=>x+'@example.test')]);
      const sets=[...course.sets.values()].filter(s=>controlled(s.kind)).map(s=>s.id);
      if (sets.length) await tx.query(`INSERT INTO course_assignments(teacher,student,course_id,set_id,active)
        SELECT e.teacher,e.student,e.course_id,unnest($2::text[]),true FROM course_enrolments e
        JOIN accounts a ON a.id=e.teacher WHERE a.email='teacher@example.test' AND e.course_id=$1 AND e.active
        ON CONFLICT DO NOTHING`,[cid,sets]);
    }
  });
}

function selected(body) {
  const ids = body.studentIds;
  assert(Array.isArray(ids) && ids.length>0 && ids.length<=100 && new Set(ids).size===ids.length,422,
    'Выбери от 1 до 100 разных учеников.');
  assert(typeof body.active==='boolean',422,'Укажи, открыть или закрыть доступ.');
  return ids.map(validId).sort();
}

export async function changeAccess(db,user,course,op,body) {
  requireRole(user,'teacher');
  const ids=selected(body), assign=op==='assign';
  const sid=assign ? field(body.setId,160) : null;
  if (assign) assert(course.sets.has(sid),404,'Работа не найдена.');
  const auto=assign && body.active && body.autoDue===true;
  assert(body.autoDue===undefined||typeof body.autoDue==='boolean',422,'Проверь режим срока.');
  assert(!auto||!body.dueAt,422,'Выбери один срок: по календарю или вручную.');
  let due=assign && body.dueAt ? instant(body.dueAt) : null;
  return transaction(db,async tx=>{
    const connected=await many(tx,`SELECT i.student FROM invitations i JOIN accounts a ON a.id=i.student
      WHERE ${accepted} AND i.teacher=$1 AND i.student=ANY($2::uuid[]) AND a.role='student'
        AND a.claimed AND (a.enabled OR NOT $3::boolean)
      ORDER BY i.student FOR SHARE OF i`,user.id,ids,body.active);
    assert(connected.length===ids.length,409,'Выбери учеников, которые уже приняли личное приглашение.');
    if (!assign) {
      await tx.query(`INSERT INTO course_enrolments(teacher,student,course_id,active)
        SELECT $1,id,$3,$4 FROM unnest($2::uuid[]) id ORDER BY id
        ON CONFLICT(teacher,student,course_id) DO UPDATE SET active=EXCLUDED.active,
        changed_at=clock_timestamp() WHERE course_enrolments.active<>EXCLUDED.active`,
        [user.id,ids,course.id,body.active]);
      if(body.active)await synchroniseEnrolments(tx,user.id,course,ids);
    } else {
      const current=await many(tx,`SELECT student FROM course_enrolments
        WHERE teacher=$1 AND student=ANY($2::uuid[]) AND course_id=$3 AND active ORDER BY student FOR UPDATE`,
        user.id,ids,course.id);
      assert(current.length===ids.length,409,'Сначала открой курс всем выбранным ученикам.');
      if(auto) {
        const planned=await weekDue(tx,user.id,ids[0],course.id,course.sets.get(sid).week);
        assert(planned,409,'На странице программы задай дату старта курса или укажи срок вручную.');
        due=planned.toISOString();
      }
      await tx.query(`INSERT INTO course_assignments(teacher,student,course_id,set_id,active,due_at,auto_due)
        SELECT $1,id,$3,$4,$5,$6,$7 FROM unnest($2::uuid[]) id
        ON CONFLICT(teacher,student,course_id,set_id) DO UPDATE SET active=EXCLUDED.active,
        due_at=EXCLUDED.due_at,auto_due=EXCLUDED.auto_due,cycle_id=NULL,changed_at=clock_timestamp()`,[user.id,ids,course.id,sid,body.active,due,auto]);
      if (body.active) await tx.query(`UPDATE course_runs SET due_at=$5
        WHERE teacher=$1 AND student=ANY($2::uuid[]) AND course_id=$3 AND set_id=$4 AND status='active'
        AND (expires_at IS NULL OR expires_at>clock_timestamp())
        AND NOT EXISTS(SELECT 1 FROM course_recovery_tasks q WHERE q.target_run=course_runs.id)`,[user.id,ids,course.id,sid,due]);
    }
    return {ok:true,count:ids.length,...(assign?{dueAt:due}:{})};
  });
}

export async function markRead(db,user,course,b) {
  requireRole(user,'student');
  const key=field(b.lessonId,160);
  assert(course.lessons.has(key)&&typeof b.read==='boolean',422,'Проверь выбранный урок.');
  return transaction(db, async tx=>{
    const e=await enrolment(tx,user.id,course.id);
    const values=[e.teacher,user.id,course.id,key];
    if (b.read) await tx.query(`INSERT INTO course_reading(teacher,student,course_id,lesson_id)
      VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,values);
    else await tx.query(`DELETE FROM course_reading WHERE teacher=$1 AND student=$2 AND course_id=$3 AND lesson_id=$4`,values);
    return {ok:true};
  });
}
