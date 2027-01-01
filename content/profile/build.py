"""Воспроизводимая сборка профиля. Запуск python3 -B build.py из этой папки."""
from common import *
from advanced import draw
from lessons import WEEKS, BANK
from finals import diagnosis, shorts, written
from week2 import H
from transfer import rational,warmup,algbank,formulas,geometry_transfer,event_transfer
from pathlib import Path
from copy import deepcopy
from unicodedata import normalize
import json

# Отдельные задания, не сумма всех трёх траекторий.
HOME={
1:('frac frac frac eq exam','frac frac eq eq frac','frac eq rat model root','dom rat exp frac'),
3:('exp exp log rat tri eq frac','eq root tri exp pow','exp rat tri tri log','exp rat dom tri area'),
4:('ineq ineq area tri area rat','ineq eq area tri frac','ineq area dom tri circle','rineq area tri'),
5:('formula model formula model eq frac ineq','formula frac model eq area','model formula model rat area','rineq model formula'),
6:('func func der tri der model formula','func der eq tri frac','der func tri model area','func der exp tri rat'),
7:('extr int der prob prob circle func','prob circle der int func','int extr circle prob der','extr int func ineq model'),
8:('tree tree vec vec prob circle int','prob vec tree frac circle','vec tree tree int tri','tree vec vec extr func'),
10:('rot rot solid tri circle area frac','tri solid circle rot area','rot tri vec area circle','proof rot tri'),
11:('vec tri circle solid area rot','tri area circle solid vec','proof tri vec','space proof'),
12:('trig trig finance finance log circle','trig trig finance model frac','select finance trig','credit select'),
14:('ineq finance trig log vec','ineq eq trig finance exp','advineq credit','par num'),
15:('finance finance solid tri circle vec','finance model solid tri area','credit space','proof credit'),
17:('tree rat func trig finance der','rat frac formula tri vec','select advineq','credit proof'),
19:('dom func tree vec formula extr','frac rat log area prob','ineq trig finance int model','space select'),
20:('frac eq circle prob formula','root frac tri eq dom','trig vec der tree finance','credit ineq')
}
# Проверяемые учителем срезы: отдельные комплекты, без повторного использования условий.
QUIZ={
5: ('b',45,'Первые темы','Числа, уравнения, неравенства, геометрия и две прикладные модели. Срез не является полным пробником.','root log rat exp ineq tri area formula model formula model dom'),
13:('b',45,'Срез 13, 15, 16','Три развёрнутых решения. Сохрани в тетради все ограничения, отбор и обозначения финансовой модели.','select advineq credit'),
16:('a',60,'Первая часть целиком','Ровно по одной задаче на каждую позицию 1–12. Запиши время первого прохода, затем проверь перенос.','circle vec rot prob tree exp trig der formula model func extr'),
17:('a',38,'Срез после C','Отличи ошибку способа от ошибки в записи. После сдачи оставь 22 минуты на разбор ключевого шага.','vec tree rat pow int formula func extr'),
19:('b',42,'Смешанная проверка','Проверь область, условную вероятность и вопрос о точке или значении функции. В последнем задании обоснуй все переходы.','area solid tree log formula der extr advineq'),
20:('b',45,'Короткая симуляция','Решай без конспекта. Оставшиеся после среза 15 минут используй для сравнения черновика и перенесённых ответов.','circle vec rot prob exp root der model func select')
}
# Это резерв примеров для повторения навыка, не ещё одна обязательная домашняя работа.
REPEAT={
2:('a','Знаки и область','pow root pow root log log dom dom'),
3:('a','Обратные действия','exp rat exp eq pow log dom root'),
4:('b','Высота и подобие','tri area tri area tri area'),
5:('a','Модели в разных единицах','model formula model formula model formula model formula'),
6:('b','Угол и наклон','func der func der vec tri'),
7:('a','От производной к площади','int der extr int der extr'),
8:('a','События в несколько шагов','prob tree tree prob tree tree'),
8.5:('b','Вектор на рисунке','vec vec vec vec vec'),
9:('a','Объём и поверхность','solid solid solid solid solid'),
10:('a','Фигуры вращения','rot rot rot rot rot'),
11:('a','Проекция и плоскость','space space space'),
11.5:('b','Окружность и доказательство','circle circle proof proof'),
12:('a','Окружность и серии','trig trig trig select select'),
12.5:('b','Выплаты по периодам','finance finance credit credit'),
13:('a','Монотонность и знаки','exp ineq advineq advineq'),
14:('b','Границы параметра','par par par'),
14.5:('c','Достижимость оценки','num num num'),
15:('b','Геометрия с обоснованием','space proof'),
17:('b','Письменная алгебра','select advineq credit'),
18:('a','Перепроверка формата','exam frac dom pow root log'),
19:('a','Повтор через новую форму','rat tree trig formula int extr'),
20:('a','Один номер на выбор','select space advineq credit proof par num')
}
EXAM={
    'year':2027,'durationMinutes':235,'taskCount':19,'maxPoints':32,
    'sources':[
      dict(title='ФИПИ · демонстрационные варианты, спецификации и кодификаторы ЕГЭ',url='https://fipi.ru/ege/demoversii-specifikacii-kodifikatory'),
      dict(title='ФИПИ · математика, материалы 2027 года',url='https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/ma_11_2027.zip'),
      dict(title='ФИПИ · открытый банк заданий ЕГЭ',url='https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege')
    ]}
def plain(prompt):return ' '.join(normalize('NFKC',prompt).lower().split())
def make():
    weeks=deepcopy(WEEKS)
    sets=[];tasks=[];seen={};count=Counter();log=[]
    def add(week,slot,key,title,kind,desc,questions,duration=None,instructions='',front=False):
        weekdata=weeks[week-1]
        set_=dict(id=key,title=title,kind=kind,week=week,description=desc,taskIds=[],instructions=instructions)
        if duration:set_['durationMinutes']=duration
        if not instructions:del set_['instructions']
        for idx,q in enumerate(questions):
            token=plain(q['prompt'])
            assert token not in seen,(q['prompt'],seen.get(token),key)
            seen[token]=key
            task=dict(id=f'{key}-{idx+1:02}',**q)
            set_['taskIds'].append(task['id'])
            tasks.append(task)
        sets.append(set_)
        weekdata['setIds'].append(key)
        for letter in slot:
            ls=weekdata['lessons']['abc'.index(letter)]
            if front:ls['setIds'].insert(0,key)
            else:ls['setIds'].append(key)
    def take(tags):
        if isinstance(tags,str):tags=tags.split()
        out=[]
        for tag in tags:
            while True:
                n=count[tag];count[tag]+=1
                assert n<80,(tag,count)
                # Условия совпали бы по сути с отдельными материалами диагностики и домашки недели 2.
                if (tag,n) in {('tri',0),('rat',8),('finance',0)}:continue
                q=rational(n) if tag=="rineq" else draw(tag,n)
                if plain(q['prompt']) in seen:continue
                out.append(q);log.append((tag,n,q));break
        return out
    short=shorts();long=written();second=H()
    add(1,'a','diagnostic','Входная диагностика','diagnostic','8 коротких ответов и 2 письменных решения. Максимум 12 первичных баллов по учебной шкале.',diagnosis(),60,
        'Начни с этой работы. Решай самостоятельно. Сохрани ход двух последних решений и отметь, в каких ответах пока не уверен. Эта диагностика не предсказывает экзаменационный балл.')
    for w in weeks:
        no=w['number']
        for l in w['lessons']:
            key=l['id'];slot=key[-1]
            if no in QUIZ and slot==QUIZ[no][0]:
                ss,d,title,desc,tags=QUIZ[no]
                add(no,ss,f'quiz-{no:02}',title,'quiz',desc,take(tags),d,'Выполни самостоятельно без подсказок. Письменные решения оцениваются преподавателем, числовые ответы проверяются отдельно.',True)
            if BANK[key]:
                opt='Это резерв коротких задач для урока и повторения, не добавочная домашняя работа.' if no in [9,13,16,18] else 'Начни без подсказки. Если понадобился образец, сохрани это в заметке и повтори приём на другом условии.'
                name=l['title'].replace('Станция 1. ','').replace('Станция 2. ','')
                add(no,slot,key+'-practice',name,'practice','Задачи к занятию. Выбери нужные с преподавателем, необязательно решать все за один раз.',take(BANK[key]),instructions=opt)
        if no in [9,16,18]:
            var={9:'a',16:'c',18:'d'}[no]
            add(no,'b','mock-'+var,f'Полный пробник {var.upper()}','mock','19 заданий, 235 минут, 32 первичных балла. Независимый авторский вариант по структуре ЕГЭ.',
               short[var]+long[var],235,'Работай без подсказок и конспекта. №1–12: запиши целое число или конечную десятичную дробь. №13–19: представь полное обоснование. Не забудь подписать пункты. После сдачи ещё 30 минут на журнал вместо обычного ДЗ.')
        elif no==13:
            add(no,'b','block-b','Письменный блок B','section','Только задания 13–17. Максимум 12 баллов за пять письменных решений. Не полный пробник.',long['b'],120,
                'Запиши обоснования и ответы ко всем выполненным пунктам. После сдачи оставь 30 минут для журнала. Этот блок заменяет обычное ДЗ.')
        elif no==21:pass
        else:
            assert no==2 or no in HOME
            for index,(code,label) in enumerate([('all','Общий блок'),('core','Основа'),('standard','Стандарт'),('deep','Углубление')]):
                qs=second[index] if no==2 else take(HOME[no][index])
                desc=['Общая часть. Затем выполни один назначенный маршрут, не все три.','По назначению. Восстанови опорные действия и проверь одно решение подстановкой.','По назначению. Поясни, почему допустим каждый ключевой переход.','По назначению. Обоснуй все случаи, ограничения и полноту ответа.'][index]
                if no==1 and index==0:desc='Сначала исправь одно решение диагностики. Остальные примеры выбирай по пробелам, не выходи за 30 минут.'
                if no==14 and index==3:desc='Выбери одно задание: параметр или целые числа. Для максимума нужны и граница, и её достижение.'
                inst='За неделю: до 30 минут на общий блок, до 40 минут на один маршрут, до 20 на самопроверку. Запиши: «Сначала я… Проверил так… В следующий раз проверю…».'
                if no==2 and index>0:inst+=' Если назначена геометрическая замена, выполни её вместо заданий 3 и 4.'
                if no==14 and index==3:inst='Вместе с учителем выбери только один из двух номеров на 40 минут. В журнале отметь, что удалось доказать без подсказки.'
                add(no,'b',f'hw-{no:02}-{code}',f'ДЗ {no} · {label}','homework',desc,qs,30 if index==0 else 40,inst)
            if no==2:add(2,'b','hw-02-alt','Геометрическая замена','homework','Вместо заданий 3 и 4 выбранного набора, только по назначению преподавателя.',second[4],20,'Покажи чертёж и укажи, почему центр окружности лежит на высоте.')
        bonus = {
            1:('b','fractions','Дроби и запись ответа',warmup),
            3:('a','algebra','Тождества и замены',lambda: algbank(1)+algbank(2)),
            5:('a','situations','Движение, работа, проценты',lambda: formulas(1)+formulas(2)),
            8:('a','events','Источники и условная вероятность',event_transfer),
            8.5:('b','vector-chart','Векторы на координатной сетке',geometry_transfer)}
        for wnum,(slot,key,title,make_bonus) in bonus.items():
            if int(wnum)==no:
                add(no,slot,'bank-'+key,'Ещё практика · '+title,'practice','Дополнительные условия для точечного повторения. Не входят в обязательные задания этой недели.',make_bonus(),instructions='Выбери одно или два действия для проверки без подсказок. На следующей попытке смени форму вопроса.')
        for when,(slot,title,tags) in REPEAT.items():
            if int(when)!=no:continue
            add(no,slot,f'again-{no:02}-{slot}',f'Перенос · {title}','practice',
                'Необязательный банк на другой день. Выбери один письменный номер или несколько коротких, не весь список.',
                take(tags),instructions='Через 2–3 дня проверь тот же шаг без конспекта. Через 5–7 дней выбери иную форму задания. В контрольные недели используй время урока, не увеличивай домашнюю нагрузку.')
    data=dict(schemaVersion=1,id='profile',title='ЕГЭ · профильная математика',
         subtitle='20 недель + резерв · все 19 позиций · 3 полных пробника',
         description='От входной диагностики до самостоятельных решений второй части. Два занятия и час разбора в неделю. В обычную неделю выбери один маршрут после общего ДЗ, в контрольную работай над вариантом и журналом. Пробники авторские, критерии для учебной проверки. Баллы не переводятся автоматически в тестовую шкалу.',
         exam=EXAM,skills=SK,weeks=weeks,sets=sets,tasks=tasks)
    return data,count,log
if __name__=='__main__':
    data,count,log=make()
    target=Path(__file__).with_name('course.json')
    tmp=target.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    tmp.replace(target)
    print('Задачи:',len(data['tasks']),'; работы:',len(data['sets']),'; вариативные шаблоны:',len(set(q['familyId'] for _,_,q in log)))
    print('Пределы счётчиков:',count)

