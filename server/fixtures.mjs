// Local rehearsal only. Never runs without TEST_ACCOUNTS=1. The marker is
// transactional; starting the app again never resets classroom work.
import {randomUUID} from 'node:crypto';
import {one,token,digest} from './common.mjs';
import {importItems,issueSet} from './studio.mjs';

const learners=[
 ['sasha','Саша Крылов'],['vera','Вера Павлова'],['oleg','Олег Миронов'],['yana','Яна Седова'],['ilya','Илья Мельников'],
 ['sofya','Софья Котова'],['artem','Артём Лавров'],['nina','Нина Власова'],['dima','Дима Грачёв'],['rita','Рита Лукина']
];
export const sample={schemaVersion:2,sourceId:'matrix-kit',tasks:[
 {externalId:'shape',title:'Размер произведения',prompt:'В матрице A две строки и три столбца. В матрице B три строки и четыре столбца. Какой размер у произведения AB?',type:'choice',options:['2 × 4','3 × 3','4 × 2','2 × 3'],answer:'2 × 4',hint:'Посчитай строки A и столбцы B.',minutes:2},
 {externalId:'first',title:'Элемент произведения',prompt:'Первая строка A равна (2, −1). Первый столбец B равен (3, 4). Найди элемент в первой строке и первом столбце AB.',type:'number',answer:'2',hint:'Умножь элементы строки на соответствующие элементы столбца и сложи.',minutes:4},
 {externalId:'multiply',title:'Вычисли AB',prompt:'Перемножь матрицы в указанном порядке.\n\nA = [ 2, −1 ; 0, 3 ]\nB = [ 3, 1 ; 4, 2 ]\n\nТочка с запятой отделяет строки.',type:'matrix',answer:[[2,0],[12,6]],hint:'Начни с левого верхнего элемента: 2 · 3 − 1 · 4.',minutes:8},
 {externalId:'explain',title:'Порядок множителей',prompt:'Всегда ли AB = BA? Придумай пример с двумя матрицами размера 2 × 2. Покажи вычисления и объясни свой вывод.',type:'written',criterion:'Для контрпримера достаточно одного отличающегося элемента AB и BA. Проверь порядок умножения и вывод.',minutes:10},
 {externalId:'variation',title:'Диагональная матрица',prompt:'Умножь матрицу [ 1, 0 ; 0, 2 ] слева на [ 2, 0 ; 0, 3 ]. Запиши результат.',type:'matrix',answer:[[2,0],[0,6]],minutes:5},
 {externalId:'warm',title:'Разминка с дробями',prompt:'Какое число нужно прибавить к 1/2, чтобы получить 1/4?',type:'number',answer:'-1/4',minutes:3,hint:'Вычти известное слагаемое из суммы.'}
]};
function appointment(offset,hour){
 const d=new Date(Date.now()+10800000);
 d.setUTCDate(d.getUTCDate()+offset);d.setUTCHours(hour-3,0,0,0);return d.toISOString();
}
export async function fixtures(tx,credential){
 if(!await one(tx,"INSERT INTO fixture_history VALUES('class-v2') ON CONFLICT DO NOTHING RETURNING name"))return;
 const teacher=await one(tx,"SELECT id,role FROM accounts WHERE email='teacher@example.test' AND role='teacher'");
 const g=await one(tx,`INSERT INTO teaching_groups(teacher,name,goal) VALUES ($1,'Матрицы · 10 класс','Проверяем размер произведения и объясняем, почему важен порядок множителей.') RETURNING id`,teacher.id);
 const students=[];
 for(const [key,name] of learners){
  const u=await one(tx,`INSERT INTO accounts(email,display_name,role,credential) VALUES($1,$2,'student',$3) RETURNING id`,key+'@example.test',name,await credential('Mock-Group-52'));
  students.push(u.id);
  await tx.query(`INSERT INTO invitations(teacher,student,token_hash,issued_at,accepted_at,expires_at) VALUES($1,$2,$3,now()-interval '10 days',now()-interval '10 days',now()-interval '9 days')`,[teacher.id,u.id,digest(token())]);
  await tx.query("INSERT INTO memberships(group_id,student,joined_at) VALUES($1,$2,now()-interval '9 days')",[g.id,u.id]);
 }
 const first=await one(tx,"INSERT INTO lessons(group_id,title,starts_at,duration,goal) VALUES($1,'Умножение матриц',$2,60,'Сопоставить строки и столбцы.') RETURNING id",g.id,appointment(-1,17));
 await tx.query(`INSERT INTO lessons(group_id,title,starts_at,duration,goal) VALUES
  ($1,'Обратная матрица',$2,60,'Повтори умножение матриц. Подумай, на что можно умножить матрицу, чтобы получить единичную.'),
  ($1,'Метод Гаусса',$3,60,'Вспомни, как решать систему двух уравнений методом сложения.')`,[g.id,appointment(3,17),appointment(5,17)]);
 for(const [i,s] of students.entries())await tx.query('INSERT INTO attendance VALUES($1,$2,$3)',[first.id,s,i===4?'late':i===7?'excused':'present']);
 const versions=await importItems(tx,teacher,sample,true);
 const issued=await issueSet(tx,teacher,{id:randomUUID(),title:'Умножение матриц',group_id:g.id,due_at:appointment(1,21),lesson_id:first.id,
  students,tasks:versions.slice(0,4).map(q=>q.version),replacements:[{student:students[4],slot:3,version:versions[4].version}],confirm:true});
 for(const [index,response] of ['2 × 4','AB не равно BA: в первом произведении у меня слева сверху 2, а во втором 6.','Если взять две диагональные матрицы, получилось одно и то же. Значит, верно всегда?','A = [1, 1; 0, 0], B = [0, 0; 1, 0]. В левом верхнем углу AB единица, а в BA ноль. Равенство выполняется не всегда.'].entries()){
  const w=await one(tx,'SELECT w.* FROM slots s JOIN works w ON w.id=s.work_id WHERE s.set_id=$1 AND s.student=$2 AND s.slot=$3',issued.id,students[index],index===0?1:4);
  const a=await one(tx,'INSERT INTO attempts(id,work_id,version,student,ordinal,answer,digest) VALUES($1,$2,$3,$4,1,$5,$6) RETURNING id',randomUUID(),w.id,w.version,w.student,response,digest(JSON.stringify([w.id,w.version,null,response,null])));
  if(!index){
   await tx.query("INSERT INTO reviews(attempt_id,teacher,decision) VALUES($1,$2,'accepted')",[a.id,teacher.id]);
   await tx.query('INSERT INTO automated VALUES($1)',[a.id]);
  }
 }
}
