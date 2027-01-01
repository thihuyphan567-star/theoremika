"""Детерминированная сборка. Запуск из каталога курса: python3 -B build.py."""
from pathlib import Path
from collections import Counter
import hashlib
from written import *
from exams import mock_start,mock_middle,written_block
from examples import L,E
from deepen import support
from schedule import drills,homework,labels,reviews,weekly
import starter
assert len(labels)==len(E)==len(L)==41 and len(weekly)==21
assert set(recipes)|set(manual)==S and not set(recipes)&set(manual)
rng.seed(20271212)
pre={
    'mock-a':mock_start('a')+mock_middle('a')+written_block('a'),
    'mock-c':mock_start('c')+mock_middle('c')+written_block('c'),
    'mock-d':mock_start('d')+mock_middle('d')+written_block('d'),
    'written-b':written_block('b'),'diagnostic':starter.diag(),'home-01':starter.home1(),
    'plan':starter.first_map(),'start-a':starter.first_a(),'ticket-a':starter.ticket_a(),
    'start-b':starter.first_b(),'ticket-b':starter.ticket_b(),'home-02':starter.home2(),'substitute':starter.extra2()}
for k,t in zip(['basic','regular','more'],starter.routes()):pre[k]=t
seen=set()
def identity(t):return dedup(t).replace('−','-').replace(' ','')
for key,pool in pre.items():
    for t in pool:
        x=identity(t)
        assert x not in seen,(key,x)
        seen.add(x)
for (prompt,_),data in zip(E,L):
    for p in (prompt,data[6]):
        assert identity({'prompt':p}) not in seen,p
        seen.add(identity({'prompt':p}))
def fresh(name):
    for attempt in range(500):
        task=mk(name) if name in FAM else long(name)
        x=identity(task)
        if x not in seen:
            seen.add(x)
            return task
    raise Exception(f'Нет разных параметров для {name}')
def take(names):return [fresh(n) for n in names.split()]
tasks=[];sets=[];weeks=[];lessons={}
for i,(title,summary) in enumerate(weekly,1):
    units=[]
    for j in range(2*i-1,min(2*i+1,42)):
        name,skill,goal,rule,ex,error,check=L[j-1];prompt,solution=E[j-1]
        assert skill in labels[j-1].split()
        units.append(dict(id=f'l-{j:02d}',title=name,summary=goal,theory=rule+support[j-1][0],
                  examples=[dict(prompt=prompt,solution=ex),dict(prompt=check,solution=solution)],
                  pitfalls=[error,support[j-1][1]],skillIds=labels[j-1].split(),setIds=[]))
        lessons[j]=units[-1]
    weeks.append(dict(number=i,title=title,summary=summary,lessons=units,setIds=[]))
def add(week,lesson,kind,key,title,desc,pool,minutes=None,instructions=None):
    if pool is None:pool=pre[key]
    if type(pool)==str:pool=take(pool)
    assert pool
    ids=[]
    for x in pool:
        task=x.copy()
        if kind not in ['practice','homework']:task.pop('hint',None)
        # Стабильный идентификатор зависит от условия, не выдаёт ключа или роли карточки.
        ident='q-'+hashlib.sha256(identity(task).encode()).hexdigest()[:16]
        task['id']=ident
        tasks.append(task);ids.append(ident)
    item=dict(id=key,title=title,description=desc,kind=kind,week=week,taskIds=ids)
    if minutes is not None:item['durationMinutes']=minutes
    if instructions:item['instructions']=instructions
    sets.append(item)
    weeks[week-1]['setIds'].append(key)
    for l in (lesson if type(lesson)==list else [lesson]):
        assert (l+1)//2==week
        lessons[l]['setIds'].append(key)
def plan(week,lesson,key,title,description,pool=None,minutes=None,extra=None):
    add(week,lesson,'practice',key,title,description,pool,minutes,extra)
def drill(j):
    week=(j+1)//2
    pool=take(drills[j])
    state='После объяснения выбери с учителем одно или два полных решения. Для каждого укажи свойство или ограничение до вычисления.' if any(t['type']=='written' for t in pool) else 'Начни с двух задач без опоры. При затруднении запиши первый вопрос, проверь шаг и возьми ещё одну новую задачу.'
    if j in [10,27,32,38,39]:state='Этот набор для разбора после среза. Он не входит во время контрольной работы.'
    if j==41:state='Только по желанию. Выбери один вопрос в пределах консультации. Домой ничего не задано.'
    plan(week,j,f'practice-{j:02d}',L[j-1][0]+' · практика',state,pool)
add(1,1,'diagnostic','diagnostic','Входная работа · 8 + 4','Сначала выполни все доступные задания самостоятельно. Сумма служит для выбора маршрута, это не школьная отметка и не прогноз ОГЭ.',None,60,
'2 минуты на инструкцию, 34 на восемь коротких заданий, 20 на два письменных, 4 на проверку. Без калькулятора, опор и подсказок. Можно пользоваться линейкой и черновиком. Для пар корней разделитель «;». Числа вводи без единиц. На черновике отмечай уверенность от 1 до 3, «В» при нехватке времени, «?» при затруднении. Сохрани первую запись.')
drill(2)
add(1,2,'homework','home-01','Домой · исправление и четыре задачи','20 минут на одно исправление или второй способ, 25 минут на четыре задачи, 15 минут на сверку и вопрос учителю.',None,60)
plan(2,3,'plan','План двора · пять связанных вопросов','В парах: один ищет данные, другой следит за вопросом и единицами. После второго вопроса смените роли. В каждой задаче дан весь план.',None,15)
plan(2,3,'start-a','Самостоятельно · стоимость и единицы','Запиши, что именно надо округлить. Для цены после скидки отдельно отметь исходную величину.',None,12)
add(2,3,'quiz','ticket-a','Билет А · план и скидка','Две короткие задачи перед завершением занятия. Сдай ответы до разбора.',None,6)
plan(2,4,'start-b','В парах и самостоятельно · числа и высота','Первые четыре задачи решайте в паре, затем работай самостоятельно. В последней задаче сделай чертёж и запиши обоснование.',None,30)
add(2,4,'quiz','ticket-b','Билет Б · корни','В первом уравнении найди оба корня. Во втором проверь, все ли они допустимы.',None,6)
add(2,[3,4],'homework','home-02','Домой · восемь общих задач','Выполни общий блок, затем один маршрут из трёх по указанию учителя. Оставь 20 минут на самопроверку и журнал.',None,30)
for key,title,desc in [('basic','Основа','Можно свериться с формулой, если отметить помощь. Одно уравнение проверь подстановкой.'),('regular','Стандарт','Покажи, как проверял ответ. В покупке сравни число целых упаковок для каждого вида.'),('more','Углубление','Обоснуй все случаи, ограничения и способ проверки площади.')]:
    plan(2,4,key,'Маршрут · '+title,'Выбери только один маршрут. '+desc,None,40)
plan(2,4,'substitute','Вместо четвёртой · уравнение с параметром','Не дополнительная домашняя задача. По согласованию с учителем замени ею последнюю карточку маршрута, не выходя за 40 минут.',None,10)
for week in range(3,21):
    j=week*2
    for index in (j-1,j):
        if week in reviews and index==j-(1 if week in [14,20] else 0):
            title,duration,pool=reviews[week]
            add(week,index,'quiz',f'check-{week:02d}',title,'Отдельная работа по изученным темам. Сверка после сдачи не входит в таймер.',pool,duration,
               'Работай самостоятельно, без калькулятора. Отметь пропуски на черновике. В конце проверь, где требовался номер, а где число.')
        drill(index)
    if week in homework:
        title,pool,minutes=homework[week]
        kind='section' if week==5 else 'homework'
        desc={5:'По одному заданию №6–9, 12, 13, 15 и 17. После этой работы оставь полчаса на журнал.',9:'Четыре коротких задачи и одна письменная. После сдачи отметь, какой шаг отличается от неудачной попытки в A.',11:'Основной маршрут. По согласованию замени расчёт письменным доказательством из соседней серии.',12:'Основной маршрут. Если уже работаешь с параметром, замени первую задачу карточкой «График с выколом».',15:'Основной маршрут: на этой неделе только границы и знаки дроби. По рекомендации преподавателя можно выбрать другой маршрут вместо этого.',17:'Два развёрнутых решения. Оставь журнал на отдельные 30 минут.',19:'Только если задания относятся к твоим слабым местам. По согласованию с учителем можно выбрать вместо них карточки из другой серии.',20:'Спокойное повторение знакомых действий. Прервись через полчаса; новую тему не начинай.'}.get(week,'Реши без подсказки, затем проверь одно решение другим способом. В указанное время уже входит запись в журнал: первый сбой, как проверил, что повторишь.')
        add(week,[j-1,j],kind,f'home-{week:02d}','Домой · '+title,desc,pool,minutes)
    if week==11:plan(11,21,'route-proof','Вместо расчёта · доказательство','Выбери один вариант с преподавателем. При замене не решай последнюю задачу основного набора.','cyclic-opposite',30)
    if week==12:plan(12,23,'route-piece','Вместо короткой задачи · график с выколом','Покажи и график, и разбор горизонталей. Карточка заменяет первую задачу основного набора.','module-hole',35)
    if week==15:plan(15,30,'route-geom','Вместо основного · подобие и площади','Альтернативный маршрут целиком: два коротких вопроса, одно обоснование и самостоятельная проверка.','scale-triangle similar-area intersecting-diags',75)
    if week==13:
        add(week,j,'section','written-b','Блок B · только №20–25','Шесть письменных решений за 120 минут. Максимум 12 баллов. Блок не сравнивают по общей сумме с полным вариантом.',None,120,
            'Сначала прочитай все шесть условий. Распредели время, начни с доступных доказательств и расчётов. Для графика отметь концы ветвей. В каждом решении укажи обоснование и ответ. Прикрепляя снимок, проверь, что видны все строки.')
    if week in [8,14,18]:
        key={8:'a',14:'c',18:'d'}[week]
        add(week,j,'mock','mock-'+key,'Пробник '+key.upper()+' · 25 заданий','Авторский вариант по модели ОГЭ. Самостоятельная работа в один сеанс вместо обычной домашней работы. Максимум 31 первичный балл.',None,235,
            '235 минут, без калькулятора и подсказок. Можно использовать линейку и разрешённые справочные материалы. №1–19: ответ числом или последовательностью цифр по инструкции, без единиц. Для №20–25 требуются полное решение и обоснование. При необходимости приложи фото чертежа. Отведи время на сверку ввода. Пропущенное задание приносит 0 баллов, но не доказывает незнание.')
drill(41)
# Два небольших банка на каждое действие вместо одной длинной обязательной ленты.
optional={'num':5,'roots':5,'percent':3,'pr':3,'data':11,'alg':7,'formula':7,'eq':6,'ineq':9,'prob':14,
          'fun':11,'seq':13,'tri':8,'quad':12,'circle':12,'grid':15,'similar':8,'logic':16,'exam':27,
          'rational':18,'word':19,'piece':23,'geom':20,'proof':21,'aux':22}
for s in skills:
    key=s['id'];lesson=optional[key];week=(lesson+1)//2
    written=key in manual
    bank=manual if written else recipes
    forms=bank[key].split()
    count=(len(forms) if written else 14)
    for i,phase in enumerate(['Закрепление','Новый подход']):
        seq=[forms[(k+i*count)%len(forms)] for k in range(count)]
        if i:rng.shuffle(seq)
        if written:desc='Необязательная подборка. Выбери одно новое решение для проверки учителем. Не нужно сдавать все задачи сразу.'
        else:desc='Карточки на выбор, не дополнительная домашняя работа. Начни с 2–3 задач без подсказок. Через несколько дней попробуй другие условия по тому же навыку.'
        if key=='exam':desc='Техническая тренировка времени и переноса. Такие вопросы не входят в пробник и не заменяют математические задания.'
        plan(week,lesson,'bank-'+key+'-'+str(i+1),s['title']+' · '+phase,desc,' '.join(seq))
sets.sort(key=lambda t:t['week'])
course=dict(schemaVersion=1,id='oge',title='ОГЭ · Математика',subtitle='9 класс · 2027 · 20 недель и резерв',
    description='Сначала выясни, что уже умеешь без подсказок. На двух занятиях в неделю разбирай методы, затем проверь их на новой задаче. Отдельный час разбора нужен для вопросов, а не для ещё одной лекции. Основная работа указана в плане недели. Карточки «Закрепление» и «Новый подход» предназначены для выбора, решать все подряд не нужно. Пробники и критерии авторские, а не материалы реального экзамена.',
    exam=dict(year=2027,durationMinutes=235,taskCount=25,maxPoints=31,sources=[
       dict(title='ФИПИ · ОГЭ: демонстрационные варианты, спецификации, кодификаторы',url='https://fipi.ru/oge/demoversii-specifikacii-kodifikatory'),
       dict(title='ФИПИ · математика, ОГЭ 2027: комплект документов (ZIP)',url='https://doc.fipi.ru/oge/demoversii-specifikacii-kodifikatory/2027/ma_9_2027.zip')]),
    skills=skills,weeks=weeks,sets=sets,tasks=tasks)
assert len(tasks)==len({t['id'] for t in tasks})==len({dedup(t) for t in tasks})
assert len(sets)==len({t['id'] for t in sets})
assert len([t for t in sets if t['kind']=='mock'])==3
assert len(pre['diagnostic'])==10 and sum(t['points'] for t in pre['diagnostic'])==12
assert [t['position'] for t in pre['written-b']]==list(range(20,26))
assert set(k for l in lessons.values() for k in l['skillIds'])==S
practice={tid for a in sets if a['kind']=='practice' for tid in a['taskIds']}
for sk in S:
    pool=[t for t in tasks if sk in t['skillIds'] and t['id'] in practice]
    assert len(pool)>=4 and len({t['familyId'] for t in pool})>=2,sk
for t in tasks:
    assert len(t['prompt'])>=12 and len(t['solution'])>=12,t
out=Path(__file__).with_name('course.json')
out.write_text(json.dumps(course,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(len(tasks),'упражнений,',len(sets),'наборов;',Counter(t['type'] for t in tasks))
