import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {strict as A} from 'node:assert';
import test from 'node:test';
import pg from 'pg';
import sharp from 'sharp';
import {migrate} from '../server/access.mjs';

test('Переход с 4.0 сохраняет старую квитанцию и фото, которое становится страницей 1',async()=>{
 A.equal(process.env.TEST_ACCOUNTS,'1','Только тестовая база');
 const uri=new URL(process.env.DATABASE_URL);
 const admin=new pg.Client({connectionString:uri.href});await admin.connect();
 const scope='qa_course_41_'+randomUUID().replaceAll('-','');
 let pool;
 try{
  await admin.query('CREATE SCHEMA '+scope);
  uri.searchParams.set('options','-c search_path='+scope);
  pool=new pg.Pool({connectionString:uri.href});
  for(let i=1;i<=5;i++)await pool.query(await readFile(new URL('../db/00'+i+'.sql',import.meta.url),'utf8'));
  await pool.query("INSERT INTO installation_mode(mode) VALUES('private')");
  const teacher=randomUUID(),student=randomUUID(),run=randomUUID(),photo=randomUUID(),receipt=randomUUID();
  await pool.query(`INSERT INTO accounts(id,email,display_name,role,credential)
     VALUES($1,'t@example.test','Учитель','teacher','qa'),($2,'s@example.test','Ученик','student','qa')`,[teacher,student]);
  await pool.query("INSERT INTO course_enrolments(teacher,student,course_id) VALUES($1,$2,'oge')",[teacher,student]);
  await pool.query(`INSERT INTO course_runs(id,teacher,student,course_id,set_id,ordinal,title,kind,snapshot,revision,started_at,task_count,possible)
    VALUES($1,$2,$3,'oge','home-01',1,'Старая работа','homework',$4,'v4-test','2026-03-01T10:00:00Z',1,2)`,
    [run,teacher,student,JSON.stringify({tasks:[{id:'p',points:2,type:'written'}]})]);
  const image=await sharp({create:{width:72,height:90,channels:3,background:'#3455a0'}}).jpeg().toBuffer();
  await pool.query("INSERT INTO course_photos(id,run_id,task_id,picture) VALUES($1,$2,'p',$3)",[photo,run,image]);
  await pool.query(`UPDATE course_runs SET status='pending',pending=1,answered=1,receipt=$1,submitted_at='2026-03-01T10:13:00Z',
     grades='{"p":{"points":null}}'::jsonb WHERE id=$2`,[receipt,run]);
  await migrate(pool,false,false);
  await migrate(pool,false,false);
  const m=(await pool.query('SELECT p.id,p.page_no,p.picture,r.receipt,r.status FROM course_photos p JOIN course_runs r ON r.id=p.run_id WHERE p.id=$1',[photo])).rows[0];
  A.equal(m.id,photo);A.equal(m.page_no,1);A.deepEqual(m.picture,image);A.equal(m.receipt,receipt);A.equal(m.status,'pending');
  await A.rejects(pool.query('DELETE FROM course_photos WHERE id=$1',[photo]),/immutable/);
 }finally{
  if(pool)await pool.end();
  await admin.query('DROP SCHEMA IF EXISTS '+scope+' CASCADE');await admin.end();
 }
});
