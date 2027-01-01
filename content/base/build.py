"""Сборка: python3 -B build.py. Только стандартная библиотека Python 3.10+."""
from pathlib import Path
from collections import Counter, defaultdict
from copy import deepcopy
from unicodedata import normalize
from hashlib import sha256
import json,re
import bank, controls, guided, mocks
from lessons import SKILLS,LESSONS,PROMPTS
from editorial import clean,auto
from route import ROUTE,PRACTICE,HOME,HOME_NOTES
from detail import DETAIL
DIR=Path(__file__).parent
STRANDS={'CALC-01':'Арифметика','EST-01':'Оценка величин','READ-01':'Чтение данных','MODEL-01':'Прикладные модели',
    'PROB-01':'Вероятность','FUN-01':'Графики и функции','LOG-01':'Логика','GEO-01':'Планиметрия','GEO-02':'Стереометрия',
    'POWER-01':'Вычисления','TRIG-01':'Тригонометрия','EQ-01':'Уравнения','INEQ-01':'Неравенства','TEXT-01':'Текстовые задачи',
    'METHOD-01':'Выбор метода','DIGITS-01':'Целые числа','BOUND-01':'Целые числа','EXAM-01':'Стратегия экзамена'}
def sid(k):return 'sk-base-'+SKILLS[k][0].lower()+'-'+k
def norm(s):return ' '.join(normalize('NFKC',clean(s)).lower().split())
def md_task(t,fn=clean):
    task=deepcopy(t)
    for k in ('prompt','solution','hint'):
        if k in task:task[k]=fn(task[k])
    return task
def seed(name,i):
    return int(sha256(f'base-course-v3:{name}:{i}'.encode()).hexdigest()[:14],16)
class Vault:
    """Все карточки, включая примеры, расходуются без возвращения. Номер варианта не меняет семейство."""
    def __init__(self):
        self.seen=set();self.turn=Counter();self.stage=Counter()
        self.by_name={f.__name__:f for fs in bank.families.values()for f in fs}
        self.blocked=set()
    def register(self,q):
        s=norm(q['prompt'])
        assert s not in self.seen,q['prompt']
        self.seen.add(s)
        signature=(q['familyId'],tuple(re.findall(r'[0-9]+(?:,[0-9]+)?',q['prompt'])))
        if signature[1]:self.blocked.add(signature)
    def draw(self,k,example=False):
        if k.startswith('@'):fs=[self.by_name[k[1:]]]
        else:
            fs=bank.families[k]
            ix=self.stage[k]%len(fs)
            fs=fs[ix:]+fs[:ix]
            self.stage[k]+=1
        for f in fs:
            fn=f.__name__
            if example and fn in ('approximate','logic_sets','chart','graph_inc','monotone','function_line','extrema','slope','slope_grid'):continue
            for _ in range(500):
                i=self.turn[fn];self.turn[fn]+=1
                task=f(i,bank.Random(seed(fn,i)))
                if not task:
                    if fn in ('approximate','logic_sets'):break
                    continue
                q=md_task(task,auto)
                if example and 'figure' in q:continue
                if norm(q['prompt']) in self.seen:continue
                sig=(q['familyId'],tuple(re.findall(r'[0-9]+(?:,[0-9]+)?',q['prompt'])))
                if sig in self.blocked and fn!='logic_sets':continue
                self.register(q); return q
        if example:return self.draw(k,False)
        raise ValueError(f'Недостаточно новых задач: {k}')
def construct():
    assert len(ROUTE)==21 and len(PRACTICE)==len(LESSONS)==len(PROMPTS)==len(DETAIL)==41
    skills=[dict(id=sid(k),title=title,strand=STRANDS[tag],description=desc,prerequisites=[sid(x) for x in deps])for k,(tag,title,desc,deps)in SKILLS.items()]
    weeks=[];sets=[];tasks=[];vault=Vault()
    for week,(title,summary,review) in enumerate(ROUTE,1):
        weeks.append(dict(number=week,title=title,summary=summary+'\n\nРазбор с группой. '+review,lessons=[],setIds=[]))
    for j,(title,codes,goal,rule,steps,solution,trap,question) in enumerate(LESSONS):
        week=j//2+1
        technique,explain=DETAIL[j]
        lesson=dict(id=f'w{week:02}-'+('a' if j%2==0 else 'b'),title=title,summary=goal,
            theory=clean(rule+'\n\n**Как действовать**\n\n'+steps+'\n\n**'+technique+'**\n\n'+explain+'\n\n**Вопрос для самопроверки**\n\n'+question),
            examples=[{'prompt':clean(PROMPTS[j]),'solution':clean(solution)}],pitfalls=[clean(trap)],skillIds=[sid(k)for k in codes],setIds=[])
        vault.register({'prompt':PROMPTS[j],'familyId':'worked'})
        weeks[week-1]['lessons'].append(lesson)
    def put(id,week,lesson,kind,title,desc,instr,items,minutes=None,frombank=False):
        ids=[]
        for i,raw in enumerate(items,1):
            t=md_task(raw)
            if not frombank:vault.register(t)
            t['id']=f'{id}-{i:02}';t['skillIds']=[sid(s) for s in t['skillIds']]
            ids.append(t['id']); tasks.append(t)
        st=dict(id=id,week=week,kind=kind,title=title,description=desc,instructions=instr,taskIds=ids)
        if minutes:st['durationMinutes']=minutes
        sets.append(st);week0=weeks[week-1];week0['setIds'].append(id)
        if lesson is not None:week0['lessons'][lesson]['setIds'].append(id)
    put('diagnostic',1,0,'diagnostic','Входная работа · 10 заданий','Без формульного листа и подсказок. Это отправная точка, не прогноз отметки.','2 минуты на инструкцию, 50 на работу и 8 на проверку. Используй черновик и линейку. Рядом с номером укажи уверенность от 1 до 3. Не знаешь, как начать, отметь «?». Не дошёл до условия, отметь «В». Отправь работу до разбора. Ответы без единиц; в соответствиях сохраняй порядок, в выборе выводов допустима перестановка.',controls.diagnostic(),60)
    for week,lesson,title,fn in [(5,1,'Срез 1 · Вычисления и данные',controls.check5),(16,0,'Срез 2 · Смена темы',controls.check16),(19,0,'Срез 3 · Точность бланка',controls.check19)]:
        put(f'check-{week:02}',week,lesson,'quiz',title,'Семь коротких заданий в начале занятия, 15 минут на разбор после сдачи.','Работай 45 минут самостоятельно, без подсказок. На отдельном листе отметь номера, к которым нужно вернуться. До отправки один раз сверь номер, знак и формат каждого ответа. После сдачи отличи техническую ошибку от непонимания способа.',fn(),45)
    put('section-19-21',15,1,'section','Срез №19–21 · Цифры, модели и ограничения','По два новых условия на каждую из трёх линий. Отдельное окно вне уроков.','90 минут без подсказок. Запиши по одному краткому ответу на каждое задание. В черновике подпиши способ: делимость, уравнение, оценка границ или собственный метод. Отдельно проверь ограничения. В срезе каждый верный ответ даёт один балл, а способ разбирается после сдачи. На журнал оставь до 30 минут вне среза.',controls.week15(),90)
    for week,letter,fn in [(8,'A',mocks.mock_a),(12,'C',mocks.mock_c),(17,'D',mocks.mock_d)]:
        put('mock-'+letter.lower(),week,1,'mock',f'Полный пробник {letter} · 21 задание','Самостоятельная авторская форма по структуре базового ЕГЭ. Ровно 180 минут, максимум 21 первичный балл.','Один непрерывный сеанс без калькулятора, интернета и подсказок. Можно пользоваться линейкой и справочными материалами из официального комплекта. Вариант темпа: 10 минут на обзор, 150 на два прохода, 20 на сверку. Запиши целое число, конечную десятичную дробь или последовательность цифр без единиц. Не меняй порядок в соответствии. Если просят один пример, достаточно одного подходящего числа. За каждое верное задание один балл, за неверное или пустое ноль. После отправки заполни журнал, на следующем занятии разберём причины.',fn(),180)
    put('first-followup',1,1,'practice','После разбора · Три свежие проверки','Новый сигнал для второй недели, а не дополнительные баллы за диагностику.','После обсуждения ошибок реши три задачи за 10 минут. Во второй объясни смысл остатка, в третьей проверь результат подстановкой.',guided.day_one_check(),10)
    put('hw-01',1,1,'homework','ДЗ 1 · Четыре новых условия','Сначала исправь один шаг из входной работы.','До 20 минут на исправление, 30 на эти четыре задания и 10 на проверку и вопрос учителю. Если аналог стал понятен только после объяснения, так и запиши в журнале.',guided.h1(),60)
    put('hw-02',2,1,'homework','ДЗ 2 · Общая часть','Начни здесь. Затем выбери только один из трёх наборов по рекомендации учителя.','Выполни восемь заданий. В уравнениях проверяй подстановкой. После выбранного набора оставь 15 минут на запись: «Сначала я… Проверил так… При следующем решении проверю…».',guided.h2(),30)
    for name,title,fn,note in [('easy','Основа',guided.h2_easy,'При необходимости пользуйся конспектом и отмечай это. Проверь подстановкой хотя бы одно уравнение.'),('std','Стандарт',guided.h2_std,'Для каждого номера объясни, от какого условия зависит вычисление. Не потеряй второй корень.'),('hard','Углубление',guided.h2_hard,'Выбирай, если уже знаком с методом интервалов и формулой Герона. Иначе начни со «Стандарта». Дай обоснование границ.')]:
        put('hw-02-'+name,2,1,'homework','ДЗ 2 · '+title,'Одна дорожка на выбор после общей части. Остальные проходить не требуется.',note+' Не более 35 минут на набор. Последние 15 минут недельного бюджета оставь для проверки и журнала.',fn(),35)
    put('hw-02-extra',2,1,'practice','После ДЗ 2 · Две перемены цены','Необязательное расширение на 10 минут.','Предложи исходную цену сам и проверь, зависит ли вывод от твоего выбора.',guided.h2_extra(),10)
    for index,(week,topic,items) in enumerate(guided.series(),1):
        for part,(start,end,when,instr) in enumerate([(0,1,'Старт','Реши одно новое условие после занятия. Не сверяй с разобранным примером.'),(1,3,'Через 2–3 дня','Реши оба задания подряд, не открывая предыдущего решения. Оставь на листе оба расчёта.'),(3,4,'Через 5–7 дней','Выбери метод без опоры на образец. Отдельно объясни ключевой шаг и отметь, чем изменилось условие.')],1):
            put(f'series-{index:02}-{part}',week,None,'practice',topic+' · '+when,'Серия по выбору учителя. Дни отсчитываются от первой попытки, а не от даты начала недели.',instr+' Одновременно бери не больше двух серий. Они заменяют часть разминки или ДЗ, а не добавляются к ним.',items[start:end],5 if part==1 else 10)
    manual=guided.methods()
    for n,(week,lesson,label) in enumerate([(7,0,'№19 · Обоснуй выбор цифр'),(13,1,'№20 · Объясни модель'),(15,0,'№21 · Докажи границу')]):
        put(f'method-{n+19}',week,lesson,'practice',label,'Два письменных разбора. Учитель отдельно проверит способ.','Для учебного зачёта покажи ключевой шаг, объясни ограничения и проверь ответ. На полном пробнике при этом нужен только краткий ответ. Вместо части практики, не дополнительное домашнее задание.',manual[2*n:2*n+2],20)
    # Не используем задачи контроля как обучающие примеры.
    for j,(title,codes,*_) in enumerate(LESSONS):
        wk=j//2+1;li=j%2; lesson=weeks[wk-1]['lessons'][li]
        p=PRACTICE[j].split();assert all(k in codes for k in p),(title,p,codes)
        if j>0:
            focus=next((k for k in p if k not in ('exam','shape','slope','read')),'exam')
            extra=vault.draw(focus,example=True)
            if j==20:
                extra=dict(prompt='Прямая y = −2x + 6 задана в двух задачах. В первой это график f, во второй — график f′. Что можно сказать о функции f возле x = 3?',
                    solution='Если f(x) = −2x + 6, график пересекает ось в точке (3; 0) и продолжает убывать, экстремума нет. Если f′(x) = −2x + 6, производная меняет знак с плюса на минус, значит, при x = 3 есть локальный максимум. Значение самой функции во второй задаче неизвестно.')
            lesson['examples'].append(dict(prompt=extra['prompt'],solution=extra['solution']))
        items=[vault.draw(k)for k in p]
        put('practice-'+lesson['id'],wk,li,'practice',('После входной · Тренировка бланка' if j==0 else 'Практика · '+title),'Новые условия по занятию. Выбери подходящие номера; весь банк за один урок проходить не нужно.','На каждый пример сначала запиши первый шаг в черновике. Подсказка допустима в тренировке, но такую попытку нельзя считать самостоятельной. Сохрани для разбора один вопрос по месту, где остановился.',items,frombank=True)
    for wk,(title,plan,minutes) in HOME.items():
        put(f'hw-{wk:02}',wk,1,'homework',f'ДЗ {wk} · '+title,'Работа на неделю. Освоенные типы не повторяй до усталости.',HOME_NOTES[wk]+' Если время вышло, зафиксируй последнее действие и закончи. Принеси на разбор один вопрос.',[vault.draw(k)for k in plan.split()],minutes,True)
    # Две сменяемые подборки на каждый навык. Первую выдаём на тематической неделе, вторую — позже.
    taught='count:2 frac:2 est:2 read:2 cost:2 plug:2 pct:2 prob:5 slope:5 shape:5 logic:7 grid:3 tri:3 quad:6 circle:6 solid:6 surface:6 round:6 power:3 log:3 trig:12 line:2 domain:4 expo:8 teq:14 interval:4 mono:8 word:2 mix:4 speed:13 work:13 method:7 digits:7 bound:7 exam:1'
    for pair in taught.split():
        k,week=pair.split(':');week=int(week);n=SKILLS[k][1]
        for j in range(2):
            w=week if j==0 else min(20,week+6)
            items=[vault.draw(k)for _ in range(6)]
            label='Тренажёр' if j==0 else 'Возврат'
            put(('bank-' if not j else 'again-')+k,w,None,'practice',label+' · '+n,'Необязательный резерв для адресной работы. '+SKILLS[k][2],('После занятия выбери 1–2 новых задания по этому навыку. ' if j==0 else 'Сначала восстанови правило без конспекта. ')+('Назови выбранный способ и оставь в черновике проверку ограничений. 'if k in ('method','digits','bound','word','speed','work','mix') else '')+'Если это контрольная неделя, замени частью этой подборки разминку, но не добавляй ещё одно ДЗ.',items,frombank=True)
    rank={'diagnostic':0,'practice':2,'quiz':3,'section':3,'mock':3,'homework':4}
    def order(st):
        n=st['id']
        r=rank[st['kind']]
        if n.startswith('practice-'):r=1
        elif n.startswith('hw-02-extra'):r=5
        elif n.startswith('series-'):r=6
        elif n.startswith(('bank-','again-')):r=7
        return st['week'],r
    sets.sort(key=order)
    positions={s['id']:n for n,s in enumerate(sets)}
    for w in weeks:
        w['setIds'].sort(key=positions.get)
        for l in w['lessons']:l['setIds'].sort(key=positions.get)
    course=dict(schemaVersion=1,id='base',title='ЕГЭ · Математика, базовый уровень',subtitle='2027 · 20 недель и резерв · 21 задание за 180 минут',
        description='Сначала выполни входную работу, затем двигайся по двум занятиям в неделю и выбирай вместе с учителем один-два приоритета. Зачёт на повторении требует новой задачи с изменённым вопросом. В курсе три независимых пробника A, C и D. Тренажёры и возвраты служат материалом для выбора, а не списком обязательных работ. В контрольные недели обычное ДЗ заменяет пробник или отдельный срез №19–21.',
        exam=dict(year=2027,durationMinutes=180,taskCount=21,maxPoints=21,sources=[
            dict(title='ФИПИ · Демонстрационные варианты, спецификации и кодификаторы ЕГЭ',url='https://fipi.ru/ege/demoversii-specifikacii-kodifikatory'),
            dict(title='ФИПИ · Комплект материалов по математике 2027, включая базовый уровень и справочный лист',url='https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/ma_11_2027.zip')]),
        skills=skills,weeks=weeks,sets=sets,tasks=tasks)
    return course
if __name__=='__main__':
    c=construct(); data=json.dumps(c,ensure_ascii=False,indent=2)+'\n'
    path=DIR/'course.json';tmp=DIR/'course.json.next';tmp.write_text(data,encoding='utf-8');tmp.replace(path)
    print('base',len(c['tasks']),len(c['sets']),len(set(x['familyId'] for x in c['tasks'])),Counter(s['kind']for s in c['sets']))
