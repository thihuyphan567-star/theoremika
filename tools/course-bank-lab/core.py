"""Авторский резерв Теоремики; библиотека генерации. Не часть веб-клиента."""
from fractions import Fraction as F
from collections import defaultdict, Counter
from decimal import Decimal
from itertools import combinations
from pathlib import Path
from unicodedata import normalize
from hashlib import sha256
import re, json, os

ROOT=Path(__file__).resolve().parents[2]
BASELINE={'oge':(1077,126),'base':(926,170),'profile':(829,144)}
TIMES={'foundation':3,'standard':5,'challenge':8}

def decimal(v):
    x=F(v)
    # И генерация, и сервер используют точные конечные десятичные записи.
    r=format(Decimal(x.numerator)/Decimal(x.denominator),'f')
    assert F(r)==x,('Дробь не имеет конечного представления',v)
    return r
def ru(v):return decimal(v).replace('.',',').replace('-','−')
def tex(v):return decimal(v).replace('.','{,}')
def frac(a,b):return r'\frac{'+str(a)+'}{'+str(b)+'}'
def sqrt(v):return r'\sqrt{'+str(v)+'}'
def add(v):return ('+'+str(v)) if v>0 else str(v) if v<0 else ''
def scale(x,s='x'):return str(x)+s if x not in (-1,0,1) else {-1:'-'+s,0:'0',1:s}[x]
def table(head,rows):
    return '\n\n'+ '\n'.join('| '+' | '.join(str(x)for x in row)+' |' for row in [head,['---']*len(head),*rows])
def fig(title,xy,label='Данные',kind='line',x='x',y='y'):
    return dict(kind=kind,title=title,xLabel=x,yLabel=y,series=[dict(label=label,points=[dict(x=a,y=b)for a,b in xy])])
def points(p):return ', '.join(f'({a}; {b})'for a,b in p)
def norm(s):return ' '.join(normalize('NFKC',s).casefold().replace('−','-').split())
def weight(t):
    return 8+2*t['points'] if t['type']=='written' else TIMES[t['difficulty']]

def replacement(core,original,extra):
    """Сохраняем письменную часть, полный набор навыков и бюджет общего ДЗ.
    Считаем долю освободившегося времени пропорционально трудоёмкости
    исходных вопросов. Заменяем минимально достаточную часть работы.
    """
    required={sid for q in original for sid in q['skillIds']}
    choices=[i for i,q in enumerate(original) if q['type']!='written']
    before=sum(map(weight,original))
    added=sum(map(weight,extra))
    duration=core['durationMinutes']
    candidates=[]
    for n in range(1,min(len(choices),len(original)-1)+1):
        for omit in combinations(choices,n):
            shared=[q for i,q in enumerate(original) if i not in omit]
            available=duration*sum(weight(original[i])for i in omit)//before
            if added>available:continue
            if not required.issubset({sid for q in shared+extra for sid in q['skillIds']}):continue
            if sum(map(weight,shared+extra))>duration:continue
            candidates.append((n,available,omit,shared))
        if candidates:break
    return min(candidates)[-1] if candidates else None

def metadata(c):
    tasks={t['id']:t for t in c['tasks']}
    for row in c['sets']:
        is_extra='track' in row or row['kind']=='practice' or bool(re.search(r'-(?:easy|std|hard|core|standard|deep|alt|extra)$',row['id']))
        mapping={'easy':'basic','std':'regular','hard':'more','core':'basic','standard':'regular','deep':'more','basic':'basic','regular':'regular','more':'more'}
        if row['id'] in {'basic','regular','more'} or row['id'].startswith('hw-') and row['id'].rsplit('-',1)[-1] in mapping:
            row['track']=mapping[row['id'].rsplit('-',1)[-1]]
        row['role']='optional' if is_extra else 'required'
        estimate=sum(weight(tasks[i]) for i in row['taskIds'])
        row['estimated_min']=row.get('durationMinutes') or estimate
        if row['kind']=='mock':
            row.update(variant=row['id'].rsplit('-',1)[-1].upper(),variant_group='exam-2027')
            assert row['variant'] in {'A','C','D'}
    return c

def reset(c):
    """Только собственные карточки. Другой контент, контрольные и сценарии не меняем."""
    c['tasks']=[t for t in c['tasks'] if not t['id'].startswith('x41-')]
    c['sets']=[s for s in c['sets'] if not s['id'].startswith(('bank-x-','route-x-'))]
    for w in c['weeks']:
        w['setIds']=[k for k in w['setIds'] if not k.startswith(('bank-x-','route-x-'))]
        for lesson in w['lessons']:
            lesson['setIds']=[k for k in lesson['setIds'] if not k.startswith(('bank-x-','route-x-'))]
    return c

def store(course, dest=None):
    target=(dest or ROOT/'content')/course['id']/'course.json'
    target.parent.mkdir(parents=True,exist_ok=True)
    data=json.dumps(course,ensure_ascii=False,indent=2)+'\n'
    tmp=target.with_name('course.json.bank-tmp')
    tmp.write_text(data,encoding='utf-8')
    tmp.replace(target)

class Vault:
    def __init__(self,c):
        self.c=c
        self.id=c['id']
        self.skills={s['id'].split('-')[-1] if self.id=='base' else s['id']:s for s in c['skills']}
        assert len(self.skills)==len(c['skills'])
        self.refs=defaultdict(list)
        self.pool={norm(q['prompt']) for q in c['tasks']}
        self.pool.update(norm(ex['prompt']) for w in c['weeks'] for l in w['lessons'] for ex in l['examples'])
        self.new=[]
    def create(self,sk,family,pos,level,prompt,hint,solution,figure,**body):
        sid=self.skills[sk]['id']
        f='x-'+family
        key='x41-'+sha256((self.id+'@'+norm(prompt)).encode('utf-8')).hexdigest()[:16]
        assert norm(prompt) not in self.pool,(sk,f,prompt)
        self.pool.add(norm(prompt))
        assert len(solution)>30 and len(hint)>15 and len(prompt)>25,(family,prompt,hint,solution)
        task=dict(id=key,familyId=f,skillIds=[sid],difficulty={'f':'foundation','s':'standard','c':'challenge'}[level],prompt=prompt,hint=hint,solution=solution,**body)
        if pos:task.update(position=pos)
        if figure:task.update(figure=figure)
        self.refs[sk].append(task)
        self.new.append(task)
    def ask(self,sk,family,pos,level,prompt,result,hint,solution,figure=None):
        digits=isinstance(result,str)
        answer=result if digits else decimal(result)
        if digits: assert answer.isdigit()
        self.create(sk,family,pos,level,prompt,hint,solution,figure,type='digits' if digits else 'numeric',points=1,answers=[answer])
    def paper(self,sk,family,pos,level,prompt,hint,solution,criteria,figure=None):
        # Рекомендуемая оценка именно этой тренировочной задачи, а не КИМ.
        assert 2<=len(criteria)<=4
        rubric=[dict(points=i,description=x) for i,x in enumerate(['Нет верного обоснованного шага, соответствующего критериям этой задачи.']+criteria)]
        self.create(sk,family,pos,level,prompt,hint,solution,figure,type='written',points=len(criteria),rubric=rubric)
    def routes(self):
        # Входная работа и недели, когда контроль заменяет ДЗ, не получают лишней нагрузки.
        # Три коротких адресных замены на каждую обычную неделю без готового трека.
        from routes import TARGETS
        route_keys=[n for n in range(3,21) if any(s['week']==n and s['kind']=='homework' for s in self.c['sets'])]
        assert set(route_keys)==set(TARGETS[self.id])
        for n in route_keys:
            w=self.c['weeks'][n-1]
            core=next(s for s in self.c['sets'] if s['week']==n and s['kind']=='homework')
            index={q['id']:q for q in self.c['tasks']}
            original=[index[k] for k in core['taskIds']]
            for label,content,track,plan in zip(('Основа','Стандарт','Углубление'),TARGETS[self.id][n],('basic','regular','more'),(
                'Начни с опорного действия. Перед вычислением выпиши, что именно нужно найти, а в конце проверь ответ.',
                'Сравни две задачи: по какому признаку ты выбираешь первый шаг? Проверь вычисление другим действием.',
                'Объясни, почему твой способ работает. Проверь один пограничный случай или предложи второй способ.')):
                order={'basic':'fsc','regular':'sfc','more':'csf'}[track]
                level=[{'f':'foundation','s':'standard','c':'challenge'}[v] for v in order]
                selected=[]
                for key in content.split():
                    a=self.refs[key]
                    # Никогда не опустошаем тренировочный банк ради домашней работы.
                    cc=Counter(t['familyId'] for t in a)
                    options=[q for q in a if cc[q['familyId']]>4]
                    assert options,(self.id,n,track,key,cc)
                    chosen=min(reversed(options),key=lambda q: (level.index(q['difficulty']),-cc[q['familyId']]))
                    selected.append(chosen)
                    a.remove(chosen)
                assert len(selected)>=2
                id=f'route-x-{n:02}-{track}'
                desc='По желанию после общего задания. Это дополнительная практика, а не обязательный второй комплект.'
                task_ids=[q['id'] for q in selected]
                row=dict(id=id,week=n,title=f'По желанию · Неделя {n} · {label}',kind='homework',track=track,role='optional',
                    description=desc,instructions=plan+' Если застрял, опиши последний верный шаг для разбора.',taskIds=task_ids)
                shared=replacement(core,original,selected)
                if shared:
                    row.update(replaces=core['id'],taskIds=[q['id'] for q in shared]+task_ids,
                       durationMinutes=core['durationMinutes'],title=f'Неделя {n} · {label}',
                       description='Полный вариант вместо общей домашней работы. Выполни только этот комплект: общие вопросы уже включены.')
                self.c['sets'].append(row)
                w['setIds'].append(id)
    def package(self,when=None):
        c=self.c
        assert set(self.refs)==set(self.skills),set(self.skills)^set(self.refs)
        if self.id!='profile':
            self.routes()
        for key,problems in self.refs.items():
            s=self.skills[key];sid=s['id']
            taught=[w['number'] for w in c['weeks'] if any(sid in l['skillIds'] for l in w['lessons'])]
            first=(when or {}).get(key,min(taught))
            assert 1<=first<=20
            second=min(first+5,20)
            # Интерливинг: в каждой из двух подборок встречаются разные способы.
            families=defaultdict(list)
            for q in problems:families[q['familyId']].append(q)
            assert len(families)>=2,(key,list(families))
            for p,n in enumerate([first,second]):
                pool=[]
                for i in range(p,max(map(len,families.values())),2):
                    for family in families.values():
                        if len(family)>i:pool.append(family[i])
                assert len(pool)>=2 and len(set(t['familyId']for t in pool))>=2
                written=any(t['type']=='written'for t in pool)
                title=('Практикум' if not p else 'Вернись к теме')+' · '+s['title']
                description=('Дополнительная подборка. Выбери один вопрос по теме и обоснуй каждый переход.' if written else 'Необязательная подборка. Выбери две задачи с разными вопросами. Решать всю подборку сразу не нужно.')
                if p:description+=' Сначала попробуй без конспекта. Сравни способ с тем, который использовал в прошлый раз.'
                ins=('Отправь фотографию или текст решения. Оценку выставит преподаватель. Важен ход рассуждений, другой верный способ тоже подходит.' if written else 'Проверь, что ответ относится к вопросу. Краткий числовой ответ запиши без единиц; если нужен код из цифр, сохрани их порядок.')
                id=f'bank-x-{key}-{p+1}'
                row=dict(id=id,week=n,title=title,kind='practice',description=description,instructions=ins,usage='reserve',taskIds=[t['id'] for t in pool])
                c['sets'].append(row)
                c['weeks'][n-1]['setIds'].append(id)
        c['tasks'].extend(self.new)
        metadata(c)
        return c
