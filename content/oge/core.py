"""Данные передаются только через сервер. Построение курса: python3 build.py."""
from fractions import Fraction as F
from decimal import Decimal
from math import isqrt, ceil, sqrt, prod
import re, json, random, itertools, unicodedata
rng = random.Random(20271212)
skills=[]
def add(s,title,strand,desc,pr=''):
    skills.append(dict(id=s,title=title,strand=strand,description=desc,prerequisites=pr.split()))
N='Числа и данные'; A='Алгебра'; G='Геометрия'; M='Модели и графики'; E='Стратегия'
add('num','Дроби и знаки',N,'Вычисляю с дробями, выбираю порядок действий и контролирую знак.')
add('roots','Корни и числовая прямая',N,'Оцениваю квадратный корень, сравниваю числа и проверяю знак модуля.','num')
add('percent','Процент и его база',N,'Отличаю новую стоимость от размера изменения и восстанавливаю исходное значение.','num')
add('data','Чтение таблиц и диаграмм',N,'Нахожу данные по двум условиям, учитываю подписи и цену деления.','num')
add('pr','План, единицы и расчёт покупки',M,'Различаю длину и площадь, масштабирую размеры и считаю целые упаковки.','num')
add('alg','Тождества и степени',A,'Работаю со степенями и радикалами, раскрываю скобки и раскладываю на множители.','roots')
add('formula','Прямая и обратная формула',A,'Подставляю данные, выражаю неизвестную величину, проверяю размерность.','num')
add('eq','Уравнения и системы',A,'Решаю линейные и квадратные уравнения, использую второе условие системы, не теряю корни.','num')
add('ineq','Неравенства и границы',A,'Выбираю знак, пересекаю промежутки и сверяю концы на прямой.','eq')
add('rational','Область определения и знаки дроби',A,'Обосновываю ограничения, выбор корней и интервалы рационального выражения.','alg ineq')
add('prob','Вероятность',N,'Отбираю благоприятные равновозможные исходы, применяю дополнение и исключаю двойной счёт.','num')
add('fun','Формула и график',M,'Читаю абсциссу, ординату, нуль и знак функции, узнаю график по опорным точкам.','eq')
add('piece','Ветви графика и параметр',M,'Строю график с ограничениями и считаю пересечения на каждом критическом уровне.','fun rational')
add('seq','Последовательности',M,'Выбираю между отдельным членом и суммой арифметической или геометрической прогрессии.','num')
add('word','Текстовая модель с проверкой',M,'Строю уравнение для движения, работы или смеси, проверяю физический смысл ответа.','eq percent')
add('tri','Треугольник: углы, высота и стороны',G,'Использую сумму углов, площадь, теорему Пифагора и отношения в прямоугольном треугольнике.','num')
add('quad','Четырёхугольники и трапеция',G,'Выбираю среднюю линию, высоту или проекцию, использую свойства диагоналей.','tri')
add('circle','Окружность и касательная',G,'Нахожу дуги, углы, длину хорды и отрезки касательной.','tri')
add('grid','Координаты и клетка',G,'Вычисляю расстояние, прямоугольные проекции и площадь по координатам.','tri')
add('geom','Геометрический расчёт с обоснованием',G,'Обосновываю выбор свойства и довожу цепочку вычислений до ответа.','tri')
add('similar','Подобие и отношение площадей',G,'Устанавливаю соответствие сторон и отличаю коэффициент подобия от его квадрата.','tri')
add('logic','Утверждения и контрпримеры',G,'Проверяю общность свойства и подбираю пример, опровергающий ложное утверждение.','tri')
add('proof','Построение доказательства',G,'Вывожу требуемое утверждение из условий без ссылки на вид рисунка.','logic geom')
add('aux','Вспомогательное построение',G,'Свожу сложную конфигурацию к известной через продолжение, проекцию или подобие.','similar geom')
add('exam','Время и запись ответа',E,'Различаю номер варианта и значение, распределяю время и проверяю перенос в бланк.')
S={s['id'] for s in skills}
def f(v):
    if isinstance(v,str): return v
    x=F(str(v)) if isinstance(v,float) else F(v)
    y=x.denominator
    for p in (2,5):
        while y%p==0:y//=p
    assert y==1, x
    return format(Decimal(x.numerator)/Decimal(x.denominator),'f').replace('.',',')
def shown(v):return f(v).replace('-','−')
def fig(title,xy,kind='line',x='x',y='y'):
    return dict(kind=kind,title=title,xLabel=x,yLabel=y,series=[dict(label=k,points=[dict(x=a,y=b) for a,b in ps]) for k,ps in xy.items()])
def q(pos,skill,family,prompt,answer,solution,hint=None,diff='standard',kind='numeric',unordered=False,figure=None):
    assert set(skill.split())<=S,(skill,prompt)
    if kind=='numeric':
        if isinstance(answer,(list,tuple)):ans=list(map(f,answer))
        else:ans=[f(answer)]
    elif kind=='written': ans=[]
    else: ans=[answer] if type(answer)==str else list(answer)
    t=dict(skillIds=skill.split(),familyId=family,difficulty=diff,type=kind,prompt=prompt.strip(),solution=solution.strip(),points=1)
    if pos:t['position']=pos
    if ans:t['answers']=ans
    if hint:t['hint']=hint.strip()
    if unordered:t['unorderedDigits']=True
    if figure:t['figure']=figure
    return t
def w(pos,skill,family,prompt,solution,one,two,hint=None,diff='challenge',pts=2,fig=None):
    t=q(pos,skill,family,prompt,None,solution,hint,diff,'written',figure=fig)
    t['points']=pts
    levels=['Не выполнены условия для частичного балла или записан только ответ без обоснования.']
    if pts==2:levels+=[one]
    levels+=[two+' Допускается другой корректный способ.']
    t['rubric']=[dict(points=i,description=d) for i,d in enumerate(levels)]
    return t
def choose(pos,skill,family,stem,opts,idx,sol,hint=None,diff='standard'):
    assert len(set(opts))==len(opts)==4,opts
    prompt=stem+' Запиши номер ответа.\n\n'+'\n'.join(f'{i+1}) {x}' for i,x in enumerate(opts))
    return q(pos,skill,family,prompt,str(idx),sol+f' Верна запись {idx}.',hint,diff,'digits')
def opt(pos,skill,family,stem,correct,wrong,sol,hint=None,diff='standard'):
    opts=[correct]+wrong
    rng.shuffle(opts)
    return choose(pos,skill,family,stem,opts,opts.index(correct)+1,sol,hint,diff)
def signed(k,x=''):
    return f' + {k}{x}' if k>0 else (f' − {-k}{x}' if k<0 else '')
def coef(k,x='x'):
    return ('' if k==1 else ('−' if k==-1 else shown(k)))+x
def polynomial(r,s):
    a=-(r+s)
    return 'x²'+signed(a,'x').replace(' 1x',' x')+signed(r*s)
def binom(r):return 'x'+signed(-r)
def dedup(t):
    return ' '.join(unicodedata.normalize('NFKC',t['prompt']).lower().split())
