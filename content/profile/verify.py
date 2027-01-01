"""Независимая сверка числовых ответов из текста, не из генератора. Python 3.10+ без пакетов."""
from pathlib import Path
from fractions import Fraction as F
import re, json, math
from collections import Counter
R=range(-100,101)
def expected(t):
    name,p=t['familyId'],t['prompt']
    p=re.sub(r'[₀-₉]+',lambda m:' '+m[0].translate(str.maketrans('₀₁₂₃₄₅₆₇₈₉','0123456789'))+' ',p)
    if name.startswith('alg-power'):
        p=re.sub(r'[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+',lambda m:' '+m[0].translate(str.maketrans('⁻⁰¹²³⁴⁵⁶⁷⁸⁹','-0123456789'))+' ',p)
    N=[F(s.replace(',','.')) for s in re.findall(r'-?[0-9]+(?:,[0-9]+)?',p)]
    a,b,c,d,e,f,g=(N+[0]*7)[:7]
    if name=='fraction-common-denominator':return a/b+c/d
    if name=='fraction-cancel':return (a/b)/(c/d)
    if name=='decimal-percent-base':return 100*a/b
    if name=='integer-sign-priority':return -a*a+b*b+c
    if name=='protocol-reserve':return a-b-c-d
    if name=='protocol-sum-points':return c+sum(N[5:])
    if name=='eq-linear-both':return (b+d)/(a-c)
    if name=='protocol-exact-transfer':return -a/b
    if name=='eq-quadratic-vieta':return min(x for x in R if x*x-a*x+b==0)
    if name=='eq-zero-root':
        roots=[x for x in R if x*x+(-1 if '−' in p else 1)*a*x==0]
        return sum(roots) if 'сумм' in p else max(roots)
    if name=='eq-factor-sides':return sum(x for x in R if x*(x-a)==b*(x-c))
    if name=='eq-cancel':return next(x for x in R if x*x==a and x+b)
    if name=='model-average-speed':return (a+c)/(a/b+c/d)
    if name=='alg-root-modulus':return abs(a-b)-c
    if name=='domain-log-interval':return sum(x+b>0 and d-x>0 for x in R)
    if name=='eq-rational-half':return next(x for x in R if x+b and (x-a)/(x+b)==c/d)
    if name=='eq-exp-linear':
        m=re.search(r'([0-9]+)\^\{([0-9]+)x-([0-9]+)\}=([0-9]+)',p)
        a,b,c,d=map(int,m.groups())
        return next(x for x in R if F(a)**(b*x-c)==d)
    if name=='alg-power-add':return a**b*c**d
    if name=='alg-surd-product':return math.sqrt(a*c)-math.sqrt(b*c)
    if name=='log-product':return math.log(b,a)+math.log(d/e,c)
    if name=='domain-root-denominator':return min(x for x in R if b*x>c)
    if name=='alg-power-power':return (a**b)**c/d**e
    if name=='alg-surd-conjugate':return (math.sqrt(a)-b)*(math.sqrt(c)+d)
    if name=='alg-log-power':return a**(b+math.log(d,c))
    if name=='domain-cancel-restriction':return -b
    if name=='eq-root-square':return next(x for x in R if x>=b and (x-b)**2==x+a)
    if name=='eq-rational-inverse':return b+a/c
    if name=='alg-power-common-base':return a**b/c**d
    if name=='alg-root-variable':return abs(a-b)+a
    if name=='alg-power-rational':return math.pow(a,b/c)
    if name=='log-power-base':return math.log(b,a)
    if name=='log-quotient':return math.log(b,a)-math.log(d,c)
    if name=='domain-root-bound':return sum(x>=0 and x*x<=a for x in R)
    if name=='eq-log-linear':return (a**d+c)/b
    if name=='eq-log-both':return next(x for x in R if x>d and (x+b)==(x-d)*a**e)
    if name=='eq-exp-substitution':return max(x for x in R if a**x-b*c**x+d==0)
    if name=='ineq-ratio-integers':return sum((x-a)/(x+b)<=0 for x in R if x+b)
    if name=='ineq-sign-bound':return min(x for x in R if (x-a)*(x-b)<0)
    if name=='ineq-square-separate':return sum((x+c)**2*(x-d)>=0 for x in range(-int(a),int(b)+1))
    if name=='ineq-system-count':return sum(a*x>b and c*x<=d for x in R)
    if name=='formula-linear-units':return (c-a)/b
    if name=='model-work-together':return 1/(1/a+1/b)
    if name=='formula-kinetic':return math.sqrt(a*d/c)
    if name=='model-mixture':return a*b/c-a
    if name=='formula-travel-window':return math.sqrt(a*a-4*d)
    if name=='model-price-chain':return a*(100-b)*(100+c)/10000
    if name=='formula-inverse':return 60*a/b
    if name=='model-river':return (a/b-a/c)/2
    if name=='formula-exponential':return math.log(d/a,b)*c
    if name=='protocol-value-not-argument':return -b
    if name=='prob-complement':return (a-c)/a
    if name=='prob-seat':return (b+1)/a
    if name=='prob-equal-count':return F(sum(x%c==0 for x in range(int(a),int(b)+1)),b-a+1)
    if name=='prob-coin-block':return F(1,2)**a
    if name=='prob-frequency':return b/a
    if name=='tree-total':return a*b+(1-a)*c
    if name=='tree-at-least-one':return a+b-a*b
    if name=='tree-union':return a+b-c
    if name=='tree-repeated-exact':return 3*(1-a)*a*a
    if name=='tree-two-draws':return F(math.floor(100*math.comb(int(b),2)/math.comb(int(a),2)+0.5),100)
    if name=='protocol-recheck-unit':return 60*a+b
    if name=='finance-compound-interest':return a*(1+b/100)**2-a
    if name=='finance-balance-recurrence':return a*(1+b/100)**2-c*(2+b/100)
    if name=='finance-simple-comparison':return abs(a*(1+c/100)-a*(1+d/100)**b)
    if name=='finance-discrete-revenues':return max(range(int(c),int(d)+1),key=lambda p:p*(a-b*p))
    if name=='finance-principal-equal':return sum(a*j/b*e/100 for j in range(1,int(b)+1))
    return None

fixed={
'diagnostic':'2 -11 7 0.25 19 4 -2 2304',
'mock-a':'58 97 24 0.375 0.4 9 15 -2 15 10 6 -4',
'mock-c':'36 21 240 0.74 0.53 4 -24 3 6 4.8 4 3',
'mock-d':'15 7 400 0.26 0.2592 5 22 -1.5 45 3 -3 20',
'hw-02-all':'5 7 _ 1 10 4 _ 4', 'hw-02-core':'2','hw-02-standard':'_ 4.5 3',
'bank-fractions':'0.5 18 3 235 1400 2.68 0.25 3 0.3 -0.34375 72 38 1200 7',
'bank-algebra':'7 110 2 3 -1 3 23 301 3 5 -2 5',
'bank-situations':'15 4 12 120 8 400 20 5 15 150 10 500',
'bank-events':'0.5 0.76 0.46 0.104',
'bank-vector-chart':'0 2 11 1 30 10'
}
def verify():
    c=json.loads(Path(__file__).with_name('course.json').read_text(encoding='utf-8'))
    fixed_answers={f'{key}-{i+1:02}':s for key,v in fixed.items() for i,s in enumerate(v.split()) if s!='_'}
    by_id={q['id']:q for q in c['tasks']}
    checks=Counter();relations=[]
    for q in c['tasks']:
        if q['type']!='numeric':
            assert list(range(q['points']+1))==[row['points'] for row in q['rubric']]
            checks['Письменные с полной шкалой']+=1
            continue
        v=F(q['answers'][0])
        if q['id'] in fixed_answers:
            assert v==F(fixed_answers[q['id']]),q
            checks['Независимые ключи']+=1
            continue
        y=expected(q)
        if y is None:
            assert q['familyId'].split('-')[0] in 'solid tri quad vec circle der func int extr trig'.split(),q
            checks['Отдельный verify_geometry.py']+=1
            continue
        assert math.isclose(y,v,rel_tol=0,abs_tol=1e-8),(q,y,v)
        checks['Пересчитано из условий']+=1
    for s in c['skills']:
        practice=[by_id[a] for row in c['sets'] if row['kind']=='practice' for a in row['taskIds'] if by_id[a]['skillIds'][0]==s['id']]
        valid=False
        for kind,n in [('written',2),('numeric',4)]:
            active=[q for q in practice if q['type']==kind]
            valid|=len(active)>=n and len({q['familyId'] for q in active})>=2
        assert valid,s
        checks['Навыки с достаточной практикой']+=1
    assert {s['week'] for s in c['sets'] if s['kind']=='homework'}==set(range(1,21))-{9,13,16,18}
    assert [s['week'] for s in c['sets'] if s['kind']=='mock']==[9,16,18]
    assert len({q['prompt'] for q in c['tasks']})==len(c['tasks'])
    print(dict(checks))
if __name__=='__main__':verify()

