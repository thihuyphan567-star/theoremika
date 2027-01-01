/** Four tiny tasks and a quiz for deterministic HTTP tests, never a production course. */
export function examFixture(id='oge') {
 const task = { id:'first',type:'numeric',position:1,skillIds:['measure'],familyId:'length',difficulty:'foundation',
  prompt:'Лента длиной 6 м разрезана на четыре равные части. Сколько метров в каждой части?',
  hint:'Общую длину раздели на число частей.',solution:'6 : 4 = 1,5 м.',answers:['1.5'],points:1 };
 const other = { ...task, id:'second',type:'digits',position:2,skillIds:['units'],familyId:'units-pair',
  prompt:'Что измеряют в метрах? 1) Длину 2) Массу 3) Высоту. Запиши номера выбранных ответов.',
  solution:'Длина и высота выражаются в метрах.',hint:'Отдели длину от массы.',answers:['13'],unorderedDigits:true };
 const written = { id:'third',type:'written',skillIds:['measure','units'],familyId:'pieces',position:23,difficulty:'standard',
  prompt:'Из 8 м ткани сделали четыре одинаковых полотнища. Хватит ли одного на полосу длиной 210 см? Обоснуй ответ.',
  solution:'8 : 4 = 2 м = 200 см. Не хватит 10 см.',points:2,
  rubric:[{points:0,description:'Нет обоснованного шага.'},{points:1,description:'Найден размер, нет сравнения.'},{points:2,description:'Найден размер и сделан верный вывод.'}] };
 const quiz = { ...task, id:'test-task',prompt:'Сколько дециметров в 3,1 м?',familyId:'units-scale',
    solution:'Умножаем длину в метрах на 10. Получаем 31 дм.',answers:['31'] };
 const quizText = { ...task, id:'test-words',type:'text',prompt:'Как называется величина в литрах?',
   answers:['объём','объем'],solution:'Измеряем объём.',familyId:'definition' };
 const paper = { ...written, id:'test-proof',prompt:'Могут ли три бруска по 30 см без зазоров закрыть метровую щель? Обоснуй ответ.',
    solution:'Длина 90 см меньше 100 см. Нет, недостаёт 10 см.' };
 const star = { ...task, id:'full',prompt:'За 2 м платят 210 руб. Сколько рублей стоит метр?',familyId:'budget',
   solution:'210 : 2 = 105 руб.',answers:['105'] };
 const [name,taskCount,durationMinutes,maxPoints] = {oge:['ОГЭ',25,235,31],base:['ЕГЭ · База',21,180,21],profile:['ЕГЭ · Профиль',19,235,32]}[id];
 return {
  id,schemaVersion:1,title:name+' по математике',subtitle:'Проверочная сборка',description:'Рабочая проверка интерфейса',
  exam:{year:2027,taskCount,durationMinutes,maxPoints,sources:[{title:'ФИПИ',url:'https://fipi.ru/'}]},
  skills:[{id:'measure',title:'Нахожу долю',description:'Считаю по целому.',strand:'Числа',prerequisites:[]},
    {id:'units',title:'Выбираю единицы',description:'Сравниваю величины.',strand:'Величины',prerequisites:['measure']}],
  weeks:[{number:1,title:'Первое знакомство',summary:'Доли и величины',lessons:[
   {id:'lengths',title:'Равные части',summary:'Разберём деление',theory:'Чтобы узнать длину части, делим длину целого на число равных частей.\n\nНапример, \\(10:5=2\\).',
    examples:[{prompt:'12 м на три части',solution:'12 : 3 = 4 м.'}],pitfalls:['Проверь единицы измерения.'],skillIds:['measure'],setIds:['practice','homework']}],
    setIds:['practice','homework','quiz','diagnostic']}],
  sets:[{id:'practice',title:'Потренируйся',description:'Равные части',kind:'practice',week:1,taskIds:['first','second']},
    {id:'homework',title:'Решение с обоснованием',description:'Покажи шаги.',kind:'homework',week:1,taskIds:['third']},
    {id:'quiz',title:'Контрольный блок',description:'Без подсказок',kind:'quiz',week:1,durationMinutes:15,taskIds:['test-task','test-words','test-proof']},
    {id:'diagnostic',title:'Начало',description:'Первый шаг',kind:'diagnostic',week:1,durationMinutes:60,taskIds:['full']}],
  tasks:[task,other,written,quiz,quizText,paper,star]
 };
}
