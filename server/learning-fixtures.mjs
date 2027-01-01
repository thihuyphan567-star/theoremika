// Deliberately small test library. A new pair of numbers does not create
// a new family. Families encode what the learner must extract or infer.
import {randomUUID} from 'node:crypto';
import {one,digest} from './common.mjs';
import {importItems} from './studio.mjs';
import {skillBook,dayOf,plus} from './learning-state.mjs';
import {createPractice} from './learning.mjs';

export const examples=[];
function add(skill_id,familyId,tasks){
 const skill=skillBook.find(s=>s.id===skill_id).title;
 for(const [index,[title,prompt,answer,hint,minutes=3]] of tasks.entries()){
  const externalId=skill_id+'-'+String(examples.length+1).padStart(2,'0')+'-'+(index+1);
  examples.push({externalId,type:'number',skill_id,skill,familyId,title,prompt,answer,hint,minutes,practice:true});
 }
}
add('coordinates','coordinate-pair',[
 ['Абсцисса точки','Точка A имеет координаты (−3; 5). Чему равна её абсцисса?',-3,'Абсцисса стоит в паре на первом месте.',2],
 ['Ордината точки','Точка M имеет координаты (7; −4). Чему равна её ордината?',-4,'Ордината — вторая координата.',2]
]);
add('coordinates','grid-scale',[
 ['Масштаб сетки','На оси x одно деление равно 2. Точка отмечена на три деления левее нуля. Найди x.',-6,'Сначала найди расстояние до нуля, потом учти направление.',2],
 ['Мелкая сетка','По вертикали одно деление соответствует 0,5. Точка находится на пять делений ниже оси x. Найди y.','-5/2','Ниже оси x значения y отрицательны.',3]
]);
add('coordinates','movement',[
 ['Маршрут по клеткам','Из точки (−4; 2) прошли 9 единиц вправо, затем 3 вверх. Найди конечную координату x.',5,'Движение вверх не меняет x.'],
 ['Координата финиша','Из точки (3; −2) прошли 5 единиц вверх и 7 вправо. Найди координату y на финише.',3,'Какая часть пути меняет y?']
]);
add('slope','two-points',[
 ['Наклон по двум точкам','Прямая проходит через C(0; −1) и D(4; 7). Найди угловой коэффициент k.',2,'Раздели изменение y на изменение x, сохраняя порядок точек.',4],
 ['Отрицательный наклон','Прямая проходит через A(−1; 5) и B(2; −1). Найди k.',-2,'Как изменился y, когда x вырос?',4]
]);
add('slope','rate-table',[
 ['Наклон по таблице','Для одной прямой известна таблица:\n\nx:   1     3     5\ny:   7     4     1\n\nНайди угловой коэффициент k.','-3/2','На сколько меняется y, когда x увеличивается на 2?',4],
 ['Шаг таблицы','Три значения линейной функции:\n\nx:   −3     1     5\ny:     2     5     8\n\nНайди коэффициент k.','3/4','При переходе на соседний столбец учти изменения обеих строк.',4]
]);
add('slope','axis-scale',[
 ['График в другом масштабе','Вправо на 2 клетки и вверх на 3 клетки — такой шаг соединяет две точки прямой. Клетка по x означает 2 единицы, по y — 1. Найди k.','3/4','Посчитай изменения в единицах, а не в клетках.',4],
 ['Два масштаба','От первой точки до второй нужно пройти вправо на 4 клетки и вниз на 3. Одна клетка по x равна 1, по y равна 2. Найди k.','-3/2','Изменение y отрицательно. Не забудь про цену деления.',4]
]);
add('intercept','substitute',[
 ['Свободный член','Прямая y = 3x + b проходит через A(2; 11). Найди b.',5,'Замени x на 2, а y на 11.',3],
 ['Через известную точку','Прямая y = −2x + b проходит через точку (−3; 4). Найди b.',-2,'Помни, что произведение отрицательных чисел положительно.',3]
]);
add('intercept','intercept-scale',[
 ['Пересечение с осью y','Прямая пересекает ось y на три деления ниже начала координат. Цена деления 2. Найди свободный член b.',-6,'В точке пересечения x = 0.',3],
 ['Где начинается прямая?','Прямая пересекает вертикальную ось на 5 делений выше нуля. Каждое деление по y равно 0,5. Чему равен b?','5/2','При x = 0 значение функции равно b.',3]
]);
add('intercept','fixed-fee',[
 ['Тариф такси','Поездка стоит 18 рублей за километр плюс фиксированная плата. За 8 км взяли 254 рубля. Найди фиксированную плату.',110,'Убери из общей стоимости плату за километры.',4],
 ['Аренда велосипеда','Цена состоит из разового взноса и 140 рублей за каждый час. За три часа заплатили 495 рублей. Найди разовый взнос.',75,'Какой была бы стоимость при нулевом времени катания?',4]
]);
add('slope','parallel-parameter',[
 ['Параллель с параметром','Первая прямая проходит через A(−2; 3) и B(4; −6), вторая — через C(t; 1) и D(5; 2t). При каком t прямые параллельны? Укажи числовой ответ.',-13,'Приравняй угловые коэффициенты. Для второй прямой проверь ограничение t ≠ 5.',9]
]);
Object.assign(examples.at(-1),{challenge:true,difficulty:5});

export async function learningFixtures(tx){
 if(!await one(tx,"INSERT INTO fixture_history VALUES('learning-v3') ON CONFLICT DO NOTHING RETURNING name"))return;
 const teacher=await one(tx,"SELECT id,role FROM accounts WHERE email='teacher@example.test' AND role='teacher'");
 const student=await one(tx,"SELECT id FROM accounts WHERE email='sasha@example.test' AND role='student'");
 const items=await importItems(tx,teacher,{schemaVersion:2,sourceId:'theoremika-lines',tasks:examples},true);
 // Seed real attempts and reviews, not precomputed levels or fake client counters.
 // Use the previous school days, never a future timestamp.
 const today=dayOf(Date.now());
 for(const [index,offset] of [[0,-8],[2,-5],[6,-3]]){
  const q=items[index],at=new Date(plus(today,offset)+'T14:00:00+03:00');
  const w=await createPractice(tx,student.id,{...q,teacher:teacher.id},offset===-5?'review':'practice',new Date(+at-180000));
  const attempt=randomUUID(),answer=q.item.answer;
  await tx.query(`INSERT INTO attempts(id,work_id,version,student,ordinal,answer,digest,received_at)
   VALUES($1,$2,$3,$4,1,$5,$6,$7)`,[attempt,w.id,w.version,student.id,answer,digest(JSON.stringify([w.id,w.version,null,answer,null])),at]);
  await tx.query("INSERT INTO reviews(attempt_id,teacher,decision,reviewed_at) VALUES($1,$2,'accepted',$3)",[attempt,teacher.id,at]);
  await tx.query('INSERT INTO automated VALUES($1)',[attempt]);
 }
}
