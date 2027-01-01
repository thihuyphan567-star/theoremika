// Read projections and operational actions. No secret, draft, solution key,
// unpublished rubric or contact list is exported from a course snapshot.
import {assert,one,many,transaction,field,digest,validId,json,Problem} from './common.mjs';
import {ownGroup,instant} from './groups.mjs';
import {requireRole} from './access.mjs';
import {accepted} from './courses-access.mjs';

export const csvCell=value=>{
 const v=(value instanceof Date?value.toISOString():String(value??'')).replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ');
 return '"'+(/^[\s\u200B-\u200F\uFEFF]*[=+\-@＝＋－＠]/u.test(v)?"'":'')+v.replaceAll('"','""')+'"';
};
export const asCSV=rows=>'\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';

async function journal(pool,user,courses,info){
 requireRole(user,'teacher');
 const student=info.get('student')?validId(info.get('student')):null;
 const courseId=info.get('course')||null;
 assert(!courseId||courses.has(courseId),422,'Выбери программу из каталога.');
 const columns=['Ученик','Код ученика','Тип','Курс','Название','Номер попытки','Состояние',
  'Назначено / начато (UTC)','Срок (UTC)','Сдано (UTC)','Проверено (UTC)','Балл','Максимум','Проверяемые навыки','Идентификатор'];
 const rows=[columns];
 await transaction(pool,async db=>{
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if(student)assert(await one(db,`SELECT 1 FROM invitations i WHERE i.student=$1 AND i.teacher=$2 AND ${accepted}`,student,user.id),404,'Ученик не найден.');
  if(!courseId){
   const works=await many(db,`SELECT a.display_name AS learner,w.student,w.title,w.id,w.issued_at,
    w.received_at,w.reviewed_at,w.status,w.ordinal,s.active_due,v.item->>'skill' AS skill
    FROM work_status w JOIN accounts a ON a.id=w.student
    JOIN invitations i ON i.teacher=w.teacher AND i.student=w.student AND ${accepted}
    LEFT JOIN slot_summary s ON s.work_id=w.id LEFT JOIN work_material v ON v.work_id=w.id
    WHERE w.teacher=$1 AND ($2::uuid IS NULL OR w.student=$2) ORDER BY a.display_name,w.issued_at,w.id`,user.id,student);
   for(const w of works)rows.push([w.learner,w.student,'Разовое','',w.title,w.ordinal,
    {pending:'На проверке',accepted:'Принято',clarify:'Уточнение',issued:'Выдано'}[w.status],
    w.issued_at,w.active_due,w.received_at,w.reviewed_at,'','',w.skill,w.id]);
  }
  const graded=await many(db,`SELECT r.student,a.display_name AS learner,r.id,r.course_id,r.title,r.kind,r.ordinal,
    r.status,r.started_at,r.due_at,r.submitted_at,r.reviewed_at,r.score,r.possible,r.evidence
    FROM course_runs r JOIN accounts a ON a.id=r.student
    JOIN invitations i ON i.teacher=r.teacher AND i.student=r.student AND ${accepted}
    WHERE r.teacher=$1 AND r.status<>'active' AND ($2::uuid IS NULL OR r.student=$2) AND ($3::text IS NULL OR r.course_id=$3)
    ORDER BY a.display_name,r.submitted_at,r.id`,user.id,student,courseId);
  for(const r of graded){
   const c=courses.get(r.course_id),skills=new Set(r.evidence.flatMap(q=>q.skillIds));
   rows.push([r.learner,r.student,'Курс',c?.intro.title||r.course_id,r.title,r.ordinal,r.status==='graded'?'Проверено':'На проверке',
    r.started_at,r.due_at,r.submitted_at,r.reviewed_at,r.status==='graded'?r.score:'',r.possible,
    [...skills].map(id=>c?.skills.get(id)?.title||id).join(' · '),r.id]);
  }
  const due=await many(db,`SELECT a.display_name AS learner,ca.student,ca.course_id,ca.set_id,ca.changed_at,ca.due_at
    FROM course_assignments ca JOIN accounts a ON a.id=ca.student
    JOIN course_enrolments e USING(teacher,student,course_id)
    JOIN invitations i ON i.student=ca.student AND i.teacher=ca.teacher AND ${accepted}
    WHERE ca.teacher=$1 AND ca.active AND e.active AND ($2::uuid IS NULL OR ca.student=$2) AND ($3::text IS NULL OR ca.course_id=$3)
    AND NOT EXISTS(SELECT 1 FROM course_runs r WHERE r.teacher=ca.teacher AND r.student=ca.student AND r.course_id=ca.course_id
     AND r.set_id=ca.set_id AND r.drill_id='' AND r.status<>'active')
    ORDER BY a.display_name,ca.changed_at,ca.set_id`,user.id,student,courseId);
  for(const a of due){
   const c=courses.get(a.course_id),s=c?.groups.get(a.set_id);
   rows.push([a.learner,a.student,'Курс',c?.intro.title||a.course_id,s?.title||a.set_id,'','Выдано',
    a.changed_at,a.due_at,'','','',s?.possible,(s?.skillIds||[]).map(id=>c?.skills.get(id)?.title||id).join(' · '),a.set_id]);
  }
 });
 return {name:'theoremika-journal.csv',count:rows.length-1,csv:asCSV(rows)};
}

// One deterministic preview per roster, set of open attempts and deadline.
// Never reassign a seen variant, hide a started run, or overwrite a dated
// assignment. Do not silently include pupils who have not joined the course.
async function variants(pool,user,courses,b){
 requireRole(user,'teacher');
 const c=courses.get(field(b.courseId,40)), due=instant(b.dueAt),exclusive=b.exclusive===true;
 assert(c,404,'Не удалось найти программу.');
 const forms=[...c.groups.values()].filter(s=>s.kind==='mock').sort((a,b)=>a.week-b.week||a.id.localeCompare(b.id));
 assert(forms.length>=2,409,'Для распределения нужны минимум два полных пробника.');
 const fids=forms.map(s=>s.id);
 return transaction(pool,async db=>{
  const g=await ownGroup(db,user,b.groupId);
  if(b.confirm===true){
   const prior=await one(db,'SELECT assigned FROM ops_variants WHERE teacher=$1 AND group_id=$2 AND course_id=$3 AND proof=$4',
     user.id,g.id,c.id,field(b.proof,64));
   if(prior)return {assigned:prior.assigned,already:true};
  }
  assert(Date.parse(due)>Date.now(),422,'Срок пробника должен быть в будущем.');
  const members=await many(db,`SELECT a.id,a.display_name AS name,a.claimed,a.enabled,
     EXISTS(SELECT 1 FROM invitations i WHERE i.student=a.id AND i.teacher=$1 AND ${accepted}) AS joined
    FROM memberships m JOIN accounts a ON a.id=m.student
    WHERE m.group_id=$2 AND m.left_at IS NULL AND a.role='student'
    ORDER BY a.display_name,a.id FOR SHARE OF m,a`,user.id,g.id);
  assert(members.length>0&&members.length<=100,422,'В группе должно быть от 1 до 100 учеников.');
  const ids=members.map(m=>m.id);
  const enrolled=new Set((await many(db,`SELECT e.student FROM course_enrolments e WHERE e.teacher=$1
    AND e.course_id=$2 AND e.active AND e.student=ANY($3::uuid[]) ORDER BY e.student FOR UPDATE`,user.id,c.id,ids)).map(e=>e.student));
  const assignments=await many(db,`SELECT student,set_id,due_at,changed_at FROM course_assignments
    WHERE teacher=$1 AND course_id=$2 AND student=ANY($3::uuid[]) AND set_id=ANY($4::text[]) AND active
    ORDER BY student,set_id FOR UPDATE`,user.id,c.id,ids,fids);
  const runs=await many(db,`SELECT student,set_id,status FROM course_runs
    WHERE teacher=$1 AND course_id=$2 AND student=ANY($3::uuid[]) AND set_id=ANY($4::text[])
    ORDER BY student,set_id,id`,user.id,c.id,ids,fids);
  const list=[],skip=[],load=new Map(fids.map(id=>[id,0]));
  for(const m of members){
   const attempted=runs.filter(r=>r.student===m.id),open=assignments.filter(a=>a.student===m.id&&
    !attempted.some(r=>r.set_id===a.set_id));
   const candidates=forms.filter(s=>!attempted.some(r=>r.set_id===s.id));
   const reason=!m.claimed||!m.enabled||!m.joined||!enrolled.has(m.id)?'Нет активного доступа к курсу':
    attempted.some(r=>r.status==='active')?'Есть незавершённый пробник':
    open.some(a=>a.due_at)?'Уже есть пробник со сроком':!candidates.length?'Не осталось новых вариантов':'';
   if(reason){skip.push({name:m.name,reason});continue}
   const chosen=candidates.sort((a,b)=>load.get(a.id)-load.get(b.id))[0];
   load.set(chosen.id,load.get(chosen.id)+1);
   const other=open.filter(a=>a.set_id!==chosen.id).map(a=>a.set_id);
   list.push({student:m.id,name:m.name,setId:chosen.id,title:chosen.title,other});
  }
  const proof=digest(JSON.stringify([user.id,g.id,c.id,due,exclusive,assignments,runs,list,skip]));
  if(b.confirm!==true)return {proof,list,skip,group:g.name,course:c.intro.title,due,exclusive};
  assert(proof===b.proof&&list.length,409,'Состав или доступ изменился. Проверь распределение заново.');
  for(const item of list){
   if(exclusive&&item.other.length)await db.query(`UPDATE course_assignments SET active=false,changed_at=clock_timestamp()
     WHERE teacher=$1 AND student=$2 AND course_id=$3 AND set_id=ANY($4::text[]) AND due_at IS NULL`,[user.id,item.student,c.id,item.other]);
   await db.query(`INSERT INTO course_assignments(teacher,student,course_id,set_id,active,due_at,auto_due)
    VALUES($1,$2,$3,$4,true,$5,false)
    ON CONFLICT(teacher,student,course_id,set_id) DO UPDATE SET active=true,due_at=EXCLUDED.due_at,
    auto_due=false,cycle_id=NULL,changed_at=clock_timestamp()`,[user.id,item.student,c.id,item.setId,due]);
  }
  await db.query('INSERT INTO ops_variants(teacher,group_id,course_id,proof,assigned) VALUES($1,$2,$3,$4,$5)',[user.id,g.id,c.id,proof,list.length]);
  return {assigned:list.length,already:false};
 });
}


// Events are derived from currently visible records. Closing access removes
// those notices too. The acknowledgement store contains only opaque digests.
export async function notificationFeed(db,user,courses){
 const notices=[],teacher=user.role==='teacher';
 const put=(kind,at,href,title,more='')=>{
  if(!at)return;
  const stamp=at.toISOString(),key=digest(JSON.stringify([user.id,kind,href,stamp]));
  notices.push({kind,at:stamp,href,title,more,key,read:false});
 };
 const lessons=await many(db,`SELECT w.id,w.status,w.title,w.received_at,w.reviewed_at,a.display_name AS learner,s.active_due
   FROM work_status w JOIN accounts a ON a.id=w.student
   JOIN invitations i ON i.teacher=w.teacher AND i.student=w.student AND ${accepted}
   LEFT JOIN slot_summary s ON s.work_id=w.id
   WHERE ${teacher?"w.teacher=$1 AND w.status='pending'":
    "(w.student=$1 AND (w.status='clarify' OR w.reviewed_at>now()-interval '30 days' OR (w.status='issued' AND s.active_due BETWEEN now() AND now()+interval '24 hours')))"}
   ORDER BY COALESCE(w.reviewed_at,w.received_at,s.active_due) DESC LIMIT 100`,user.id);
 for(const w of lessons){
  if(teacher)put('Сдана работа',w.received_at,'#work/'+w.id,w.title,w.learner);
  else if(w.status==='issued')put('До срока меньше суток',w.active_due,'#work/'+w.id,w.title);
  else put(w.status==='clarify'?'Нужно уточнение':'Работа проверена',w.reviewed_at,'#work/'+w.id,w.title);
 }
 const rows=await many(db,`SELECT r.id,r.title,r.course_id,r.submitted_at,r.reviewed_at,a.display_name AS learner
   FROM course_runs r JOIN accounts a ON a.id=r.student
   JOIN invitations i ON i.student=r.student AND i.teacher=r.teacher AND ${accepted}
   JOIN course_enrolments e ON e.student=r.student AND e.teacher=r.teacher AND e.course_id=r.course_id
   LEFT JOIN course_assignments ca ON ca.student=r.student AND ca.teacher=r.teacher AND ca.course_id=r.course_id AND ca.set_id=r.set_id
   WHERE ${teacher?"r.teacher=$1 AND r.status='pending'":
    "r.student=$1 AND e.active AND r.status='graded' AND COALESCE(ca.active,r.kind IN ('diagnostic','practice','homework')) AND r.reviewed_at>now()-interval '30 days'"}
   ORDER BY COALESCE(r.reviewed_at,r.submitted_at) DESC LIMIT 100`,user.id);
 for(const r of rows)if(courses.has(r.course_id))
  put(teacher?'Нужна проверка':'Работа проверена',teacher?r.submitted_at:r.reviewed_at,
   '#courses/'+r.course_id+'/run/'+r.id,r.title,teacher?r.learner:courses.get(r.course_id).intro.title);
 if(!teacher){
  const issued=await many(db,`SELECT ca.course_id,ca.set_id,ca.changed_at,ca.due_at,
    ca.due_at BETWEEN now() AND now()+interval '24 hours' AS soon
    FROM course_assignments ca JOIN course_enrolments e USING(teacher,student,course_id)
    JOIN invitations i ON i.student=ca.student AND i.teacher=ca.teacher AND ${accepted}
    WHERE ca.student=$1 AND ca.active AND e.active
    AND (ca.changed_at>now()-interval '21 days' OR ca.due_at BETWEEN now() AND now()+interval '24 hours')
    AND NOT EXISTS(SELECT 1 FROM course_runs r WHERE r.teacher=ca.teacher AND r.student=ca.student AND r.course_id=ca.course_id
     AND r.set_id=ca.set_id AND r.drill_id='' AND r.status<>'active')
    ORDER BY soon DESC NULLS LAST,ca.changed_at DESC,ca.set_id LIMIT 100`,user.id);
  for(const a of issued){
   const c=courses.get(a.course_id),s=c?.groups.get(a.set_id);if(!s)continue;
   if(!a.soon&&s.kind!=='mock'&&!a.due_at)continue;
   put(a.soon?'До срока меньше суток':s.kind==='mock'?'Назначен пробник':'Назначена работа',
    a.soon?a.due_at:a.changed_at,'#courses/'+c.id+'/set/'+s.id,s.title,c.intro.title);
  }
 }
 const reads=new Set((await many(db,'SELECT event_key FROM ops_read WHERE actor=$1 AND event_key=ANY($2::text[])',user.id,notices.map(n=>n.key))).map(r=>r.event_key));
 for(const n of notices)n.read=reads.has(n.key);
 notices.sort((a,b)=>Number(a.read)-Number(b.read)||b.at.localeCompare(a.at));
 return {unread:notices.filter(n=>!n.read).length,items:notices.slice(0,40)};
}

async function selfExport(db,user){
 // Own data only. No raw SQL *, credentials, comments kept in mentor_notes,
 // grading keys, other accounts, token hashes or drafts of other pupils.
 const consents=await many(db,'SELECT version,policy_url,consent_text,accepted_at FROM ops_consent WHERE actor=$1',user.id);
 const requests=await many(db,'SELECT requested_at,closed_at,outcome FROM ops_privacy_requests WHERE actor=$1 ORDER BY requested_at DESC',user.id);
 const profile={id:user.id,name:user.name,email:user.email,role:user.role};
 const record={profile,exportedAt:new Date(),consents,requests};
 if(user.role==='student'){
  record.courses=await many(db,'SELECT course_id,active,changed_at FROM course_enrolments WHERE student=$1',user.id);
  record.works=await many(db,`SELECT id,work_id,ordinal,received_at,answer,photo_id FROM attempts WHERE student=$1 ORDER BY received_at`,user.id);
  record.courseAnswers=await many(db,`SELECT id,course_id,set_id,ordinal,started_at,submitted_at,reviewed_at,answers,
    CASE WHEN status='graded' THEN score ELSE NULL END AS score,possible
    FROM course_runs WHERE student=$1 ORDER BY started_at`,user.id);
  record.experiments=await many(db,'SELECT experiment,ax,ay,bx,by,prediction,reflection,created_at FROM lab_snapshots WHERE owner=$1',user.id);
  record.reading=await many(db,'SELECT course_id,lesson_id,read_at FROM course_reading WHERE student=$1',user.id);
  record.attendance=await many(db,'SELECT lesson_id,status,updated_at FROM attendance WHERE student=$1',user.id);
  record.photoReferences=await many(db,'SELECT p.id,p.run_id,p.task_id,p.uploaded_at FROM course_photos p JOIN course_runs r ON r.id=p.run_id WHERE r.student=$1',user.id);
 }
 return record;
}

async function operationsStatus(db,user){
 const teacher=user.role==='teacher';
 const request=await one(db,'SELECT id,requested_at,outcome FROM ops_privacy_requests WHERE actor=$1 AND closed_at IS NULL',user.id);
 if(!teacher)return {request};
 const privacy=await many(db,`SELECT r.id,r.requested_at,r.outcome,a.display_name AS name FROM ops_privacy_requests r
  JOIN accounts a ON a.id=r.actor WHERE owner_id=$1 AND r.closed_at IS NULL ORDER BY r.requested_at`,user.id);
 const backup=await one(db,'SELECT finished_at,outcome,photo_count,bytes FROM ops_backup_log ORDER BY finished_at DESC LIMIT 1');
 const verified=await one(db,"SELECT finished_at FROM ops_backup_log WHERE outcome='verified' ORDER BY finished_at DESC LIMIT 1");
 return {request,privacy,backup,verified};
}

async function privacyAction(db,user,body){
 if(body.action==='request'){
  // Keep the account open: the owner must verify the requester, available
  // exports, authorised representative and any retention duties separately.
  await db.query(`INSERT INTO ops_privacy_requests(actor,owner_id)
   SELECT id,COALESCE(manager_id,id) FROM accounts WHERE id=$1 ON CONFLICT DO NOTHING`,[user.id]);
 }else if(body.action==='cancel'){
  await db.query("UPDATE ops_privacy_requests SET closed_at=clock_timestamp(),outcome='cancelled' WHERE actor=$1 AND closed_at IS NULL",[user.id]);
 }else{
  requireRole(user,'teacher');
  assert(['received','processed'].includes(body.action),422,'Выбери действие по обращению.');
  assert(await one(db,`UPDATE ops_privacy_requests SET outcome=$3,closed_at=CASE WHEN $3='processed' THEN clock_timestamp() ELSE NULL END
    WHERE owner_id=$1 AND id=$2 AND closed_at IS NULL RETURNING id`,user.id,validId(body.id),body.action),404,'Запрос не найден.');
 }
 return operationsStatus(db,user);
}
export async function opsRoute(db,user,req,url,courses,config){
 const route=req.method+' '+url.pathname.slice('/api/ops/'.length);
 switch(route){
  case 'GET journal':return journal(db,user,courses,url.searchParams);
  case 'POST variants':return variants(db,user,courses,await json(req));
  case 'GET updates':return notificationFeed(db,user,courses);
  case 'POST read':{
   const {keys}=await json(req);
   assert(Array.isArray(keys)&&keys.length<=40&&keys.every(k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k)),422,'Обнови список событий.');
   const feed=await notificationFeed(db,user,courses);
   const seen=feed.items.filter(x=>keys.includes(x.key)).map(x=>x.key);
   await db.query('INSERT INTO ops_read(actor,event_key) SELECT $1,id FROM unnest($2::text[]) id ON CONFLICT DO NOTHING',[user.id,seen]);
   return notificationFeed(db,user,courses);
  }
  case 'GET self':return selfExport(db,user);
  case 'GET status':return operationsStatus(db,user);
  case 'POST privacy':
   assert(config.TEST_ACCOUNTS!=='1',403,'В демонстрации нет личных данных.');
   return privacyAction(db,user,await json(req));
  default:throw new Problem(404,'Раздел недоступен.');
 }
}

