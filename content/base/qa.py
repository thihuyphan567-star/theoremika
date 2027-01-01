"""Независимые регрессионные проверки конечного JSON, не генератор ответов.

Школьные и экзаменационные контрольные проверяются ключом, рассчитанным отдельно.
Ответы вариативной части повторно извлекаются из условия и решаются независимым кодом.
Для порядков величин используется проверенный словарь самих величин, но не индекс перестановки.
"""
from pathlib import Path
from collections import Counter
import json,re,math
from fractions import Fraction as F
from itertools import permutations
from unicodedata import normalize
from bank import offers
from build import construct
DIR=Path(__file__).parent
def fixed_set():
    keys={
    'diagnostic':'12 3124 210 13 0,2 2 -3 14|41 24 30',
    'check-05':'10 3412 3 197 288 7,3 1200',
    'check-16':'17 5 45 35 0,475 3 2',
    'check-19':'13 8 12 21 1,25 -2 7',
    'section-19-21':'1304|1340|3104|3140 8352|8514 15 14,4 10 13',
    'mock-a':'9 3421 4 20 0,825 1410 4132 23|32 228 4,8 7,5 64 23 4,65 2600 9 -4 3421 2350|3025|3250 3 28',
    'mock-c':'16 2341 5 108 0,1625 25|52 3421 13|31 100 14 12 68 105 1,25 2380 3 6 4312 2480|5480 12 13',
    'mock-d':'69 2431 22 0,75 0,91 750 4231 24|42 24 21 7400 120 180 1,575 92,5 5 13 4132 4572 6 15',
    'first-followup':'15 7 5','hw-01':'9,6 2 5 18','hw-02':'8,4 108 8 30 0,35 7 35 90',
    'hw-02-easy':'9 0,3 W 360','hw-02-std':'191 W 600 -1,5','hw-02-hard':'W W 84 46','hw-02-extra':'-4',
    'method-19':'W W','method-20':'W W','method-21':'W W'}
    for n,entry in enumerate(['0,7 W W W','90 630 520 900','6 9 4 4','7 3 15 18','0,4 0,375 0,92 0,25','4 -0,5 0 -3','30 20 21 W','40 27 28 W','4 -2 W W'],1):
        a,b,c,d=entry.split()
        for i,k in enumerate([a,b+' '+c,d],1):keys[f'series-{n:02}-{i}']=k
    return {f'{k}-{j:02}':s.split('|')for k,form in keys.items()for j,s in enumerate(form.split(),1)}
def getnums(s):
    out=[]
    s=re.sub(r'([−+]) +([0-9])',r'\1\2',s.replace('−','-').replace('- ','-'))
    for t in re.findall(r'(?<![0-9])[-+]?[0-9]+(?:,[0-9]+)?',s):
        out.append(F(t.replace(',','.')) if ',' in t else int(t))
    return out
def as_n(s):return F(str(s).replace(',','.'))
def only(args):
    opts=list(args);assert len(opts)==1,opts;return opts[0]
def marked(pos):
    s=''.join(str(j+1)for j,b in enumerate(pos)if b); assert len(s)==2,s
    return {s,s[::-1]}
def power(p):
    z=p.translate(str.maketrans('₀₁₂₃₄₅₆₇₈₉','0123456789'))
    s=re.sub('[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣ]+',lambda m:'^'+m[0].translate(str.maketrans('⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ˣ','0123456789-+x'))+' ',z)
    return getnums(s)
def chart(t):
    return [(int(a['x']),int(a['y']))for a in t['figure']['series'][0]['points']]
def match(f,p):
    rows=[[s.strip() for s in x.strip('|').split('|')]for x in p.splitlines() if x.startswith('|')][2:]
    assert len(rows)==4,rows
    labels=[l[3:]for l,v in rows];choices=[v[3:]for l,v in rows]
    if f=='physical-match':
        data=only(tbl for tbl in offers if [l[3:] for l,v in tbl]==labels);matched=[v for l,v in data]
    if f=='units-match':
        def measure(s):
            a,b=s.split();return int(a)*{'мм':1,'см':10,'дм':100,'м':1000,'км':1000000}[b]
        matched=[only(z for z in choices if measure(z)==measure(l)) for l in labels]
    if f=='linear-interval-match':
        def inequality(s,x):
            a,b=getnums(s)
            return a*x>b if '>' in s else a*x<=b
        def inside(interval,x):
            b=getnums(interval)[0]
            if '−∞'in interval:return x<=b if ']'in interval else x<b
            return x>=b if '[' in interval else x>b
        matched=[only(i for i in choices if all(inequality(l,x)==inside(i,x)for x in range(-100,101)))for l in labels]
    return {''.join(str(choices.index(s)+1)for s in matched)}
def nums_from_prompt(t):
    f=t['familyId'];p=t['prompt'];n=getnums(p)
    if f=='format-decimal':return F(n[0],100)
    if f=='format-order':return {''.join(re.search(l+r' → ([0-9])',p)[1]for l in 'АБВГ')}
    if f=='time-budget':return n[0]-sum(n[1:])
    if f=='bar-range':
        pts=chart(t);assert n==[b for a,b in pts];return max(n)-min(n)
    if f=='pack-floor':return n[1]//n[0]
    if f=='pack-ceil':return next(z for z in range(n[0]+1)if z*n[1]>=n[0])
    if f=='linear-both':
        m=re.search(r'([0-9]+)x \+ ([0-9]+) = ([0-9]+)x(?: ([+−]) ([0-9]+))?',p);a,b,c=map(int,m.groups()[:3]);d=(int(m[5]) if m[5] else 0)*(-1 if m[4]=='−' else 1);return only(x for x in range(-130,131)if a*x+b==c*x+d)
    if f=='line-change':
        pts=dict(chart(t));assert [pts[i]for i in range(8,14)]==n[6:12];return pts[n[-1]]-pts[n[-2]]
    if f=='pack-range':return n[0]*n[1]-n[0]+1
    if f=='quadratic-select':
        n=n if len(n)==3 else [0]+n;a,b,k=n;assert k==0
        roots=[i for i in range(-100,101) if i*i+a*i+b==0]
        return (min if 'меньший'in p else max)(roots)
    if f=='fraction-add':return F(n[0],n[1])+F(n[2],n[3])
    if f=='percent-part':return F(n[0]*n[1],100)
    if f=='budget-floor':return (n[0]-n[1])//n[2]
    if f in ['physical-match','units-match','linear-interval-match']:return match(f,p)
    if f=='linear-price':return n[0]+n[1]*n[2]
    if f=='table-ratio':return F(n[1],n[0])
    if f in ['tariff-packs','offers-pair','offers-capacity']:
        rows=[getnums(x) for x in p.splitlines()if re.match(r'\| [0-9]',x)];m=n[0]
        if f=='tariff-packs':return min(min(k*b+c for k in range(m+1)if k*a>=m)for i,a,b,c in rows)
        if f=='offers-capacity':return min(m*b+c for i,a,b,c in rows if a>=m)
        costs=sorted((m*a+b,i)for i,a,b in rows);assert costs[1][0]<costs[2][0]
        return {''.join(map(str,z))for z in permutations([costs[0][1],costs[1][1]])}
    if f=='fraction-divide':return F(n[0],n[1])/F(n[2],n[3])
    if f=='rational-cancel':
        a,b,_=n
        return only(x for x in range(-100,101)if x*x==-a and x+b!=0)
    if f=='tickets-system':
        m,a,b,s,y=n;assert y==b
        return only(z for z in range(m+1) if z*b+(m-z)*a==s)
    if f=='zero-factor':
        a,b=n;roots=[i for i in range(-100,101)if a*i*i==b*i];return (min if 'меньший'in p else max)(roots)
    if f=='sum-difference':return F(sum(n),2)
    if f=='decimal-product':return n[0]*n[1]
    if f=='power-sum':
        a,b,c,d,e,g=power(p);return F(a**b*c**d,e**g)
    if f=='root-abs':return math.isqrt((n[0]+n[1])**2)+n[2]
    if f=='log-definition':
        d,a,b=power(p);return d+only(k for k in range(10)if a**k==b)
    if f=='log-quotient':
        a,b,c,d=power(p);assert a==c;return only(k for k in range(-9,10) if F(a)**k==F(b,d))
    if f=='radical-factor':
        a,b,c=n;return math.isqrt(a*c)-math.isqrt(b*c)
    if f=='coordinate-triangle':
        x,y,u,v,a,b=n;return F(abs((u-x)*(b-y)-(a-x)*(v-y)),2)
    if f=='triangle-inverse-height':return F(n[0]*2,n[1])
    if f=='grid-removed':
        a,b,u,v,t=n;return sum(1 for x in range(a)for y in range(b)if x>=u or y>=v)*t*t
    if f in ('pythagoras-leg','radius-tangent'):
        a,b=n;h=math.isqrt(a*a-b*b);assert h*h+b*b==a*a;return h
    if f=='unit-convert':
        a,b=re.search(r' ([а-я²³]+) в ([а-я²³]+)\.',p).groups()
        scale={'м³':1000000,'м²':10000,'дм²':100,'см²':1,'км':100000,'м':100,'см':1,'л':1000,'мл':1,'га':100000000,'кг':1000,'г':1}
        return F(n[0]*scale[a],scale[b])
    if f=='isosceles-area':
        a,b=n;q=F(2*a+b,2);return math.isqrt(int(q*(q-a)**2*(q-b)))
    if f=='rational-isolate':
        a,b,c=n;return only(x for x in range(-100,101)if x+b!=0 and a==(x+b)*c)
    if f in ('rational-count','quadratic-count'):
        a,b,_=n;count=0
        for x in range(-1000,1001):
            if f=='rational-count'and x+b==0:continue
            val=(x+a)*(x+b) if f=='quadratic-count' else F(x+a,x+b)
            count+= int(val<0 or ('≤' in p and val==0))
        return count
    if f=='root-check':
        a,b=n;return only(x for x in range(-300,301)if x+b>=0 and x+a==(x+b)**2)
    if f=='percent-chain':return F((100+n[0])*(100-n[1]),100)-100
    if f=='parts-ratio':
        a,b,m=n;return F(m*b,a+b)
    if f=='perimeter-model':
        a,b=n;w=F(a-2*b,4);return w*(w+b)
    if f=='dilute-water':
        a,b,c=n;return F(a*b,a+c)
    if f=='evaporate':
        a,b,c=n;return a-F(a*b,c)
    if f=='tangent-two-points':
        _,a,b,c,d,_=n;return F(d-b,c-a)
    if f=='prob-divisors':
        a,b,c=n;return F(sum(i%c==0 for i in range(a,b+1)),b-a+1)
    if f=='tangent-grid':
        a,b,c,d=n;return F(b*d,a*c)*(-1 if 'вниз'in p else 1)
    if f=='derivative-sign-changes':
        ys=[b for a,b in chart(t)];assert ys==n[7:14];direction=1 if 'максимума'in p else -1
        return sum(y*direction>0 and z*direction<0 for y,z in zip(ys,ys[1:]))
    if f=='data-threshold':return sum(i>=n[-1] for i in n[:-1])
    if f=='prob-independent':
        a,b,c,d=n;return F(b*d,a*c)
    if f=='function-linear-interpolation':
        pts=dict(chart(t));assert list(pts.values())==n[2:9];x=n[-1]
        left=math.floor(x);return pts[left]+(pts[left+1]-pts[left])*(x-left)
    if f=='order-brackets':
        a,b,c,d,e=n;return (a+b)*c+F(d,e)
    if f=='inverse-linear':return F(n[2]-n[0],n[1])
    if f=='map-scale':return F(2*n[1]*sum(n[2:]),100)
    if f=='percent-inverse':return F(n[1]*100,100-n[0])
    if f=='rhombus-side':return 2*math.isqrt(n[0]**2+n[1]**2)
    if f=='similar-shadows':return F(n[0]*n[2],n[1])
    if f=='inscribed-angle':return F(n[0],2)
    if f=='parallelogram-height':return F(n[2]*n[3],n[4])
    if f=='pyramid-volume':return F(math.prod(n),6)
    if f=='prism-volume':return math.prod(n)
    if f=='open-surface':
        a,b,c=n;return 2*(a*b+b*c+a*c)-a*b
    if f=='box-section':return n[2]*math.isqrt(n[0]**2+n[1]**2)
    if f=='cylinder-volume':return F(n[0]**2*n[1],4)
    if f=='rotation-scale':return F(n[0]*n[0])*F(n[1])**(-1 if 'уменьшили'in p else 1)
    if f in ('digits-remove','digits-permute','max-divisible','digits-unknown'):
        div=n[-1]
        if f=='digits-remove':
            def keep(seq,val):
                it=iter(seq)
                return all(c in it for c in val)
            ok=lambda val:keep(str(n[0]),val)
        elif f=='digits-unknown':
            patt=re.search('[0-9□]{4}',p)[0];ok=lambda val:all(x==y or y=='□' for x,y in zip(val,patt))
        else:
            digits=sorted(str(x) for x in n[:-1]);ok=lambda val:sorted(val)==digits
        vals={str(i)for i in range(1000,10000) if i%div==0 and ok(str(i))}
        return vals if f!='max-divisible' else {max(vals)}
    if f=='contest-discrete':
        m,a,b,_,v=n;return only(z for z in range(m+1)for y in range(1,m+1-z)if z*a-y*b==v)
    if f in ('sets-bounds','logic-race-order','negation-all','inclusion-overlap'):
        li=[re.sub('^[0-9][)] ','',l)for l in p.splitlines()if re.match(r'^[1-4]\)',l)]
        assert len(li)==4
        if f=='sets-bounds':
            m,a,b=n[:3];lb=a+b-m;ub=min(a,b)
            return marked([l.endswith(f'не меньше {lb}.')or l.endswith(f'не больше {ub}.')for l in li])
        if f=='logic-race-order':
            a,b=n[:2];return marked([l.endswith(f'на {a+b} с.')or l.startswith('Когда ')for l in li])
        if f=='negation-all':
            a=n[2];return marked([l.startswith('Хотя бы одному') or l.endswith(f'равен {a-1}.')for l in li])
        return marked([l.startswith(('Среди участников','Если нет'))for l in li])
    if f=='decreasing-integer':
        _,a,b,w=power(p)
        return max(i for i in range(-50,51)if F(1,a)**(i+b)>w or ('≥'in p and F(1,a)**(i+b)==w))
    if f=='log-min-integer':
        a,b,c=power(p);return next(x for x in range(1,10000)if x+b>a**c or ('≥'in p and x+b==a**c))
    if f=='power-rebase':
        a,b,c,d=power(p);return F(a)**b*F(c)**d
    if f=='exponential-eq':
        a,b,c,w=power(p);return only(F(x,20)for x in range(-500,501) if (b*x)%20==0 and F(a)**(b*x//20+c)==w)
    if f=='log-inverse-base':
        a,_,b=n;return only(x for x in range(-20,21)if F(1,b)**x==a)
    if f=='log-count':
        a,b,c=power(p);return sum(1 for x in range(1,10000)if 0<x+b<a**c or ('≤'in p and x+b==a**c))
    if f=='exp-inverted':
        _,a,b,w=power(p);return only(x for x in range(-50,51)if F(1,a)**(x+b)==w)
    if f=='log-eq':
        a,b,c=power(p);return a**c-b
    if f=='prob-complement':return 1-F(n[1],n[0])
    if f=='rectangle-invariant':return n[0]-n[1]+n[2]
    if f=='square-formula':return F(n[1]**2,n[0])
    if f=='cone-axial':return F(n[0],n[1])
    if f=='cube-surface':return F(n[0]**2,24)
    if f=='trapezoid-area':return F((n[0]+n[1])*n[2],2)
    if f=='function-extreme':
        pts=dict(chart(t));assert list(pts.values())==n[2:11];a,b=n[-2:];idx=range(a,b+1)
        return (min if 'наименьшее' in p else max)(idx,key=lambda x:pts[x])
    if f=='slope-coefficient':
        s=re.search('y = ([−0-9]*)x',p)[1].replace('−','-');return -1 if s=='-'else int(s or '1')
    if f=='remainder-units':
        a,b,t=n;return only(x for x in range(1,t//b+1) if (t-b*x)%a==0 and (t-b*x)>0)
    if f=='trig-identity':
        a,b,c,d,e=n;v=a*math.sin(math.radians(b))**2+c*math.cos(math.radians(d))**2+e
        return round(v,6)
    if f=='trig-quadrant':
        a,b,c=n;return F(-math.isqrt(b*b-a*a)*c,b)
    if f=='trig-period':
        a,b=n;return round(a*(math.sin if 'sin' in p else math.cos)(math.radians(b)),6)
    if f=='power-energy':return F(n[0]*n[1],60)
    if f=='speed-average':
        a,b,c,d=n;return F(a+c)/(F(a,b)+F(c,d))
    if f=='work-add':return 1/(F(1,n[0])+F(1,n[1]))
    if f=='speed-catch':return F(n[0]*n[1],n[2]-n[0])
    if f=='work-subtract':return 1/(F(1,n[0])-F(1,n[1]))
    if f=='grid-rectangle':return n[0]*n[1]*n[2]*n[2]
    if f=='arc-length':return F(n[0]*n[1],180)
    if f=='sin-interval':
        a,b,c=n;roots=[x for x in range(b,c+1) if abs(math.sin(math.radians(x))-a)<1e-8];return (min if 'наименьший'in p else max)(roots)
    if f=='cos-boundaries':
        _,b,c=n;return sum(abs(math.cos(math.radians(x))-1)<1e-8 for x in range(b,c+int(']'in p)))
    if f=='combine-salt':
        a,b,c,d=n;return F(a*b+c*d,a+c)
    if f=='work-stages':
        a,b,t,g=n;return F(g-a*t,a+b)
    if f=='speed-meet':return F(n[0],n[2])-n[1]
    if f=='frequency':return F(n[1],n[0])
    if f=='tank-level':return F(n[2]*1000,n[0]*n[1])
    if f=='rows-bound':
        a,b,t=n;return only(k for k in range(1,t)if k*a<=t<=k*b)
    if f=='pigeonhole':
        a,b=n;return next(k for k in range(1,b+1)if a*k>=b)
    raise NotImplementedError(f)
def verify(t):
    expect=nums_from_prompt(t)
    keys=t['answers']
    if isinstance(expect,set):
        assert set(keys)==expect,(t['id'],expect,keys)
    else:
        assert len(keys)==1 and as_n(keys[0])==as_n(expect),(t['id'],expect,keys)
def report():
    import build
    course=json.loads((DIR/'course.json').read_text(encoding='utf-8'));keys=fixed_set()
    # Пересобираем в памяти и проверяем дополнительные задачи из конспектов отдельно.
    original=build.Vault.draw
    seen_examples={}
    def track(self,k,example=False):
        task=original(self,k,example)
        if example:seen_examples[task['prompt']]=task
        return task
    build.Vault.draw=track
    try:
        assert course==construct(),'JSON не соответствует воспроизводимой сборке'
    finally:build.Vault.draw=original
    tasks={t['id']:t for t in course['tasks']}; assert set(keys)<=set(tasks)
    # Уникальность и отдельный контрольный пул.
    def normalized(q):return ' '.join(normalize('NFKC',q).lower().split())
    pool={normalized(t['prompt'])for t in tasks.values()};assert len(pool)==len(tasks)
    lessons=[l for w in course['weeks']for l in w['lessons']]
    examples=[ex for l in lessons for ex in l['examples']]
    assert len({normalized(e['prompt'])for e in examples})==len(examples)
    assert not pool.intersection(normalized(e['prompt'])for e in examples)
    assert all(len(l['theory'])>=650 and l['examples']and len(l['pitfalls'][0])>=40 for l in lessons)
    checked_examples=0
    for ex in examples:
        if ex['prompt'] in seen_examples:
            t=seen_examples[ex['prompt']];verify(t);assert ex['solution']==t['solution'];checked_examples+=1
    assert checked_examples==39
    written=0;variable=0;found=set();numkeys=0;grammar=[]
    assigned=Counter(tid for s in course['sets']for tid in s['taskIds'])
    assert assigned==Counter(tasks.keys()),'Не все задачи однократны'
    for k,t in tasks.items():
        if k in keys:
            if keys[k]==['W']:
                assert 'answers'not in t and t['type']=='written' and {z['points']for z in t['rubric']}=={0,1}
                assert len(t['rubric'][1]['description'])>30
                written+=1
            else:
                assert set(t['answers'])==set(keys[k]),k
        else:
            verify(t);variable+=1;found.add(t['familyId'])
        if t.get('unorderedDigits'):
            assert len(t['answers'][0])==2 and set(t['answers'])=={t['answers'][0],t['answers'][0][::-1]},k
        if t.get('figure'):
            assert t['figure']['kind'] in {'line','bar'}
            for g in t['figure']['series']:
                xx=[point['x'] for point in g['points']]
                assert len(xx)>1 and xx==sorted(set(xx))
        numkeys+=len(t.get('answers',[]))
        for s in (t['prompt'],t['solution']):
            assert not re.search(r'[a-zA-Z]_\d|\^|\bundefined\b|\bNaN\b|Sₒₛₙ',re.sub(r'\$[^$]+\$','',s)),(k,s)
    assert written==17
    by_kind=Counter()
    for s in course['sets']:by_kind[s['kind']]+=len(s['taskIds'])
    practice=[tasks[k]for s in course['sets']if s['kind']=='practice'for k in s['taskIds']if tasks[k]['type']!='written']
    nodes={s['id']:Counter(t['familyId']for t in practice if s['id']in t['skillIds'])for s in course['skills']}
    # Отложенная задача должна иметь семейство, отличное от первых трёх.
    assert all(len(counts)>=2 and sum(counts.values())-min(counts.values())>=3 for counts in nodes.values())
    mocks=[s for s in course['sets'] if s['kind']=='mock']
    assert [m['week']for m in mocks]==[8,12,17]
    for m in mocks:
        assert [tasks[k]['position']for k in m['taskIds']]==list(range(1,22)) and m['durationMinutes']==180
        assert all(tasks[k]['type'] in ('numeric','digits') and tasks[k]['points']==1 for k in m['taskIds'])
    assert not any(s['week']in (8,12,15,17) and s['kind']=='homework'for s in course['sets'])
    assert [tasks[k]['position']for k in next(s for s in course['sets'] if s['id']=='section-19-21')['taskIds']]==[19,19,20,20,21,21]
    assert set(range(1,22))<=set(t.get('position') for t in practice)
    print(f"OK: {len(tasks)} distinct prompts, {len(course['sets'])} sets, {len(lessons)} lessons, {len(examples)} worked examples; {len(nodes)} skills")
    print(f"Independent reconstruction: {variable} bank items ({len(found)} families), {checked_examples} supplementary lesson examples")
    print(f"Fixed reference keys: {len(keys)-written}; written/rubrics: {written}. Accepted auto-key strings: {numkeys}")
    print(f"Tasks by kind: {dict(by_kind)}. Figures: {sum('figure'in t for t in tasks.values())}; tables: {sum('|---'in t['prompt']for t in tasks.values())}")
    print("Min. automatic practice conditions/skill:",min(sum(c.values())for c in nodes.values()),'min. families:',min(len(c) for c in nodes.values()))
    print("Position coverage:",sorted(Counter(t.get('position',0)for t in tasks.values()).items()))
if __name__=='__main__':report()
