import {assert,one,many,transaction,field,validId} from './common.mjs';
import {requireRole} from './access.mjs';
import {supportedCourses} from './courses-catalog.mjs';

export function instant(v){
 const s=field(v,40);
 assert(/^\d{4}-\d{2}-\d{2}T\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(s)&&Number.isFinite(Date.parse(s))&&
   new Date(s.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)===s.slice(0,10),422,'Укажи дату, время и часовой пояс.');
 return new Date(s).toISOString();
}
export async function ownGroup(tx,user,id){
 requireRole(user,'teacher');
 const g=await one(tx,'SELECT * FROM teaching_groups WHERE teacher=$1 AND id=$2 FOR UPDATE',user.id,validId(id));
 assert(g,404,'Группа не найдена.'); return g;
}
async function linked(tx,user,student){
 assert(await one(tx,'SELECT id FROM invitations WHERE student=$1 AND teacher=$2 AND accepted_at IS NOT NULL AND revoked_at IS NULL FOR SHARE',student,user.id),409,'Ученик должен принять приглашение.');
}
export async function group(tx,user,b){
 requireRole(user,'teacher');
 const name=field(b.name,80),goal=field(b.goal??'',700,true);
 if(!b.id)return one(tx,'INSERT INTO teaching_groups(teacher,name,goal) VALUES ($1,$2,$3) RETURNING *',user.id,name,goal);
 const g=await one(tx,'UPDATE teaching_groups SET name=$3,goal=$4 WHERE teacher=$1 AND id=$2 RETURNING *',user.id,validId(b.id),name,goal);
 assert(g,404,'Группа не найдена.');return g;
}
export async function membership(db,user,b){
 requireRole(user,'teacher');
 const student=validId(b.student),from=b.from?validId(b.from):null,to=b.group_id?validId(b.group_id):null;
 assert(from!==to,422,'Выбери другую группу.');
 return transaction(db,async tx=>{
  for(const id of [from,to].filter(Boolean).sort())await ownGroup(tx,user,id);
  await linked(tx,user,student);
  const active=to&&await one(tx,'SELECT * FROM memberships WHERE group_id=$1 AND student=$2 AND left_at IS NULL',to,student);
  const time=(await one(tx,'SELECT clock_timestamp() AS t')).t;
  if(from){
   const closed=await one(tx,'UPDATE memberships SET left_at=$3 WHERE group_id=$1 AND student=$2 AND left_at IS NULL RETURNING *',from,student,time);
   assert(closed||active,409,'В исходной группе нет такого ученика.');if(!to)return closed;
  }
  return active||one(tx,'INSERT INTO memberships(group_id,student,joined_at) VALUES($1,$2,$3) RETURNING *',to,student,time);
 });
}
// Never fetch or preview the supplied address on the server. Expose only a
// normalised HTTPS link and identify its domain when the learner joins.
export function meetingLink(input){
 const value=field(input??'',2048,true);
 if(!value)return null;
 let url;
 try{url=new URL(value)}catch{}
 assert(/^https:\/\//i.test(value)&&!/[\u0000-\u0020\u007f\\]/.test(value)&&url?.protocol==='https:'&&
   url.hostname&&!url.username&&!url.password&&url.href.length<=2048,
   422,'Добавь полную HTTPS-ссылку на созвон без пробелов, логина и пароля.');
 return url.href;
}
export async function lesson(db,user,b){
 requireRole(user,'teacher');
 return transaction(db,async tx=>{
  const old=b.id&&await one(tx,'SELECT l.* FROM lessons l JOIN teaching_groups g ON l.group_id=g.id WHERE l.id=$1 AND g.teacher=$2 FOR UPDATE',validId(b.id),user.id);
  if(b.id)assert(old,404,'Урок не найден.');
  const g=await ownGroup(tx,user,old?.group_id||b.group_id);
  if(old&&b.cancelled===true)return one(tx,'UPDATE lessons SET cancelled=true WHERE id=$1 RETURNING *',old.id);
  const date=instant(b.starts_at??old?.starts_at?.toISOString()), duration=b.duration??old?.duration??60;
  const title=field(b.title??old?.title,120),goal=field(b.goal??old?.goal??'',700,true);
  assert(Number.isInteger(duration)&&duration>=5&&duration<=480,422,'Укажи длительность от 5 до 480 минут.');
  const meeting=meetingLink(b.meeting_url===undefined?old?.meeting_url:b.meeting_url);
  const course=b.course_id===undefined?(old?.course_id??null):field(b.course_id??'',32,true)||null;
  const week=b.course_week===undefined?(course?old?.course_week??null:null):b.course_week;
  assert((course===null&&week===null)||(supportedCourses.includes(course)&&Number.isInteger(week)&&week>=1&&week<=21),
    422,'Укажи курс и номер недели от 1 до 21 или оставь оба поля пустыми.');
  if(old){
   if(Date.parse(date)!==Number(old.starts_at))assert(!await one(tx,'SELECT 1 FROM attendance WHERE lesson_id=$1',old.id),409,'Урок с отметками посещения нельзя переносить. Создай отдельное занятие.');
   return one(tx,'UPDATE lessons SET title=$2,starts_at=$3,duration=$4,goal=$5,cancelled=false,meeting_url=$6,course_id=$7,course_week=$8 WHERE id=$1 RETURNING *',old.id,title,date,duration,goal,meeting,course,week);
  }
  return one(tx,'INSERT INTO lessons(group_id,title,starts_at,duration,goal,meeting_url,course_id,course_week) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',g.id,title,date,duration,goal,meeting,course,week);
 });
}
const matches='m.group_id=l.group_id AND m.joined_at<=l.starts_at AND (m.left_at IS NULL OR m.left_at>l.starts_at)';
export async function attendance(db,user,b){
 requireRole(user,'teacher');
 const student=validId(b.student),id=validId(b.lesson_id);
 assert(['present','late','absent','excused','clear'].includes(b.status),422,'Выбери отметку посещения.');
 return transaction(db,async tx=>{
  const eligible=await one(tx,`SELECT 1 FROM lessons l JOIN teaching_groups g ON g.id=l.group_id JOIN memberships m ON ${matches}
   WHERE l.id=$1 AND m.student=$2 AND g.teacher=$3 AND NOT l.cancelled FOR UPDATE OF l,m`,id,student,user.id);
  assert(eligible,404,'Ученик не входит в состав на дату занятия или урок отменён.');
  if(b.status==='clear'){await tx.query('DELETE FROM attendance WHERE lesson_id=$1 AND student=$2',[id,student]);return {ok:true}}
  return one(tx,`INSERT INTO attendance(lesson_id,student,status) VALUES($1,$2,$3)
    ON CONFLICT(lesson_id,student) DO UPDATE SET status=EXCLUDED.status,updated_at=clock_timestamp() RETURNING *`,id,student,b.status);
 });
}
export async function mentor(db,user,b){
 requireRole(user,'teacher'); const student=validId(b.student); await linked(db,user,student);
 const deadline=b.deadline?instant(field(b.deadline,10)+'T00:00:00Z').slice(0,10):null;
 return one(db,`INSERT INTO mentor_notes(teacher,student,note,action,deadline) VALUES($1,$2,$3,$4,$5) ON CONFLICT(teacher,student)
  DO UPDATE SET note=EXCLUDED.note,action=EXCLUDED.action,deadline=EXCLUDED.deadline,updated_at=clock_timestamp() RETURNING *`,
 user.id,student,field(b.note??'',3000,true),field(b.action??'',300,true),deadline);
}
export async function classroom(db,user){
 const teacher=user.role==='teacher',id=user.id;
 const groups=teacher?await many(db,'SELECT id,name,goal FROM teaching_groups WHERE teacher=$1 ORDER BY created_at,id',id):
 await many(db,'SELECT g.id,g.name,g.goal FROM teaching_groups g WHERE EXISTS(SELECT 1 FROM memberships m WHERE m.group_id=g.id AND m.student=$1 AND m.left_at IS NULL)',id);
 const lessons=await many(db,`SELECT l.id,l.group_id,l.title,l.starts_at,l.duration,l.goal,l.cancelled,l.course_id,l.course_week,
  ${teacher?'l.meeting_url':`CASE WHEN NOT l.cancelled AND EXISTS (SELECT 1 FROM memberships active
      JOIN invitations i ON i.student=active.student AND i.teacher=g.teacher AND i.revoked_at IS NULL AND i.accepted_at IS NOT NULL
      WHERE active.student=$1 AND active.group_id=g.id AND active.left_at IS NULL AND active.joined_at<=l.starts_at)
    THEN l.meeting_url ELSE NULL END AS meeting_url`},g.name AS group_name FROM lessons l JOIN teaching_groups g ON g.id=l.group_id WHERE ${teacher?'g.teacher=$1':
  'EXISTS (SELECT 1 FROM memberships m WHERE '+matches+' AND m.student=$1)'} ORDER BY l.starts_at,l.id`,id);
 const attendance=await many(db,`SELECT a.* FROM attendance a JOIN lessons l ON l.id=a.lesson_id JOIN teaching_groups g ON g.id=l.group_id
  WHERE ${teacher?'g.teacher':'a.student'}=$1 ORDER BY l.starts_at,a.student`,id);
 const sets=await many(db,`SELECT s.id,s.group_id,s.lesson_id,s.title,s.due_at,s.issued_at FROM homework_sets s
  JOIN teaching_groups g ON g.id=s.group_id WHERE ${teacher?'g.teacher=$1':'EXISTS (SELECT 1 FROM slots v WHERE v.set_id=s.id AND v.student=$1)'}
  ORDER BY s.issued_at DESC,s.id`,id);
 if(!teacher)return {groups,lessons,attendance,sets,memberships:[],notes:[],bank:[]};
 const memberships=await many(db,'SELECT m.* FROM memberships m JOIN teaching_groups g ON g.id=m.group_id WHERE g.teacher=$1 ORDER BY m.joined_at,m.id',id);
 const notes=await many(db,"SELECT student,note,action,to_char(deadline,'YYYY-MM-DD') AS deadline FROM mentor_notes WHERE teacher=$1 ORDER BY student",id);
 return {groups,lessons,attendance,sets,memberships,notes};
}
