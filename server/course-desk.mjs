import {many} from './common.mjs';
import {cycleToday} from './course-cycle.mjs';

// Minimal, account-scoped list projection: no draft answers, keys or media.
const activeInvite = 'i.accepted_at IS NOT NULL AND i.revoked_at IS NULL';
const running=(cid,id)=>'#courses/'+cid+'/run/'+id;
const kit=(cid,id)=>'#courses/'+cid+'/set/'+id;
export async function courseDesk(tx,user,courses){
 if(!courses?.size)return {enrolled:[],review:[],deadlines:[],active:[],overdueCount:0};
 const ids=[...courses.keys()], teacher=user.role==='teacher';
 const who=teacher?'e.teacher=$1':'e.student=$1';
 const enrolled=teacher?[]:(await many(tx,`SELECT DISTINCT e.course_id
  FROM course_enrolments e JOIN invitations i USING(teacher,student)
  WHERE ${who} AND e.active AND ${activeInvite} AND e.course_id=ANY($2::text[]) ORDER BY e.course_id`,user.id,ids)).map(p=>p.course_id);
 const review=teacher?(await many(tx,`SELECT r.course_id AS "courseId",r.student AS "studentId",r.id AS "runId",r.title,
   a.display_name AS learner,r.submitted_at AS "submittedAt",r.pending,r.kind,r.due_at AS "dueAt"
   FROM course_runs r JOIN invitations i USING(teacher,student)
   JOIN accounts a ON a.id=r.student
   WHERE r.teacher=$1 AND ${activeInvite} AND r.status='pending' AND r.course_id=ANY($2::text[])
   ORDER BY r.submitted_at,r.id`,user.id,ids)).map(r=>({...r,href:running(r.courseId,r.runId)})):[];
 const active=teacher?[]:(await many(tx,`SELECT r.course_id AS "courseId",r.student AS "studentId",r.id AS "runId",r.set_id AS "setId",r.drill_id AS "drillTaskId",
  r.title,r.kind,r.expires_at AS "expiresAt",r.due_at AS "dueAt",r.task_count AS "taskCount",r.answered
  FROM course_runs r JOIN course_enrolments e USING(teacher,student,course_id) JOIN invitations i USING(teacher,student)
  LEFT JOIN course_assignments ca ON (ca.teacher,ca.student,ca.course_id,ca.set_id)=(r.teacher,r.student,r.course_id,r.set_id)
  WHERE r.student=$1 AND ${activeInvite} AND e.active AND r.status='active' AND r.course_id=ANY($2::text[])
   AND coalesce(ca.active, r.kind IN ('homework','practice','diagnostic')) AND (r.expires_at IS NULL OR r.expires_at>now())
  ORDER BY r.expires_at NULLS LAST,r.due_at NULLS LAST,r.started_at DESC LIMIT 25`,user.id,ids))
   .map(r=>({...r,href:running(r.courseId,r.runId)}));
 const rows=await many(tx,`SELECT distinct ca.course_id AS "courseId",ca.student AS "studentId",ca.set_id AS "setId",
     a.display_name AS learner,ca.due_at AS "dueAt"
   FROM course_assignments ca JOIN course_enrolments e USING(teacher,student,course_id)
   JOIN invitations i USING(teacher,student) JOIN accounts a ON a.id=e.student AND a.enabled AND a.claimed
   WHERE ${who} AND ${activeInvite} AND e.active AND ca.active AND ca.due_at IS NOT NULL AND ca.course_id=ANY($2::text[])
     AND NOT EXISTS(SELECT 1 FROM course_runs r WHERE (r.teacher,r.student,r.course_id,r.set_id)=(ca.teacher,ca.student,ca.course_id,ca.set_id)
       AND r.drill_id='' AND (r.submitted_at IS NOT NULL OR r.expires_at<=now()))
   ORDER BY ca.due_at,ca.course_id,ca.student,ca.set_id`,user.id,ids);
 const deadlines=rows.flatMap(r=>{
   const set=courses.get(r.courseId)?.sets.get(r.setId);
   return set?[{...r,title:set.title,kind:set.kind,href:teacher?'#courses/'+r.courseId+'/roster':kit(r.courseId,r.setId)}]:[];
 });
 return {enrolled,review,deadlines:deadlines.slice(0,40),active,actions:await cycleToday(tx,user,ids),
  overdueCount:deadlines.filter(r=>+r.dueAt<Date.now()).length};
}
