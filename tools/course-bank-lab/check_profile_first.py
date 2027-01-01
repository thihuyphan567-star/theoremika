"""Первые 14 навыков профиля: независимые проверки по предъявленным условиям."""
from fractions import Fraction as F
import math, re

def singleton(xs):
    a,=xs
    return a

def key(f,n,q):
    f=f.removeprefix('p1-')
    a,b,c,d,e,g,h,j,k=(n+[0]*9)[:9]
    if f=='inverse-balance':return a*(F(b,c)-F(d,e))/(F(g,h)+F(j,k))
    if f=='divide-segment':
        x,y,m,p=map(F,re.findall(r'-?\d+(?:\.\d+)?',q['prompt'].replace('{,}', '.')))
        assert x<y and min(m,p)>0
        return (p*x+m*y)/(m+p)
    if f=='domain-root-gap':return sum(x>=a and x!=b and x<c for x in range(c+2))
    if f=='radical-impostor':
        assert b==d
        return singleton([x for x in range(-100,101) if x>=d and (x-d)**2==a*(x-b)+c])
    if f=='conjugate-squares':
        return math.sqrt(a)*(math.sqrt(b+c*math.sqrt(d))-math.sqrt(e-g*math.sqrt(h)))
    if f=='exponent-balance':return b**((c-d+e)/a)
    if f=='log-root-chain':return math.log(b,math.sqrt(a))*math.log(d,c)
    if f=='log-twin-factors':
        assert a==c and d>b
        return singleton([x for x in range(d+1,500) if (x-b)*(x-d)==a**e])
    if f=='two-distances':
        roots=[x for x in range(a-c-1,b+c+2) if abs(x-a)+abs(x-b)==c]
        assert c>b-a and len(roots)==2
        return math.prod(roots)
    if f=='symmetric-system':
        return singleton([x*(a-x) for x in range(-100,101) if x**b-(a-x)**c==d])
    if f=='shifted-root':
        assert a==c
        return singleton([x for x in range(-a,500) if x+a>=d and (x+a-d)**2==b*b*(x+c)])
    if f=='opposite-exponents':
        assert c==2 and b==e
        roots=[x for x in range(-15,16) if a*F(b)**(c*x)-d*F(e)**x+g==h]
        assert len(roots)==2
        return math.prod(roots)
    if f=='tan-double-cos':
        return c*math.cos(d*math.atan(-a/b))
    if f=='symmetric-phases':
        x=math.acos(b/c)/a
        return d*(math.sin(x+math.pi/g)**e+math.sin(x-math.pi/j)**h)
    if f=='angle-bisected-area':
        theta=math.radians(c)
        bisector=2*a*b*math.cos(theta/2)/(a+b)
        return b*bisector*math.sin(theta/2)/2
    if f=='foot-by-difference':
        s=F(a+b+c,2)
        square=s*(s-a)*(s-b)*(s-c)
        return math.sqrt(a*a-4*square/(c*c))
    if f=='incircle-right-trapezoid':
        assert a>b>0
        # The two pieces along each base have lengths r and a-r or b-r.
        return singleton([r for r in range(1,b) if r*r==(a-r)*(b-r)])
    if f=='diagonals-area-synthesis':return (math.sqrt(a)+math.sqrt(b))**2
    if f=='vector-projection':
        assert [[(p['x'],p['y']) for p in line['points']] for line in q['figure']['series']]==[[(0,0),(a,b)],[(0,0),(-c,d)]]
        # Difference between the squared original and perpendicular components.
        return c*c+d*d-F((a*d+b*c)**2,a*a+b*b)
    if f=='vector-median':
        assert [(p['x'],p['y']) for p in q['figure']['series'][0]['points']]==[(a,b),(c,d),(e,g),(a,b)]
        assert (a-c)*(g-d)!=(b-d)*(e-c)
        # Apollonius's theorem gives the same squared median without using the midpoint.
        ab=(a-c)**2+(b-d)**2;bc=(c-e)**2+(d-g)**2;ac=(a-e)**2+(b-g)**2
        return F(2*ab+2*bc-ac,4)
    if f=='cone-frustum':
        assert a>b>0
        # Simpson is exact for the quadratic cross-sectional area.
        return F(c,6)*(a*a+4*F(a+b,2)**2+b*b)
    if f=='cylinder-off-axis':return c*(a*a+F(b,2*c)**2)
    raise LookupError(f)

def angle(s):
    """Exact coefficient of pi as displayed (also handles 0 and negatives)."""
    if s=='0':return F(0)
    m=re.fullmatch(r'(-?)(?:\\frac\{(\d*)\\pi\}\{(\d+)\}|(\d*)\\pi)',s)
    assert m,s
    sign,top,bot,integer=m.groups()
    return (-1 if sign else 1)*F(int(top or integer or '1'),int(bot or '1'))

def proof(f,n,q):
    f=f.removeprefix('p1-')
    s=q['solution'];p=q['prompt']
    assert q['points']==2
    if f.startswith('select-'):
        lo,hi=map(angle,p.split('$[')[-1].split(']$')[0].split(';'))
        roots=[angle(item) for item in s.split('Ответ к б): $')[-1].split('$')[0].split(r';\,')]
        # Enumerate on the finer 1/(12p) grid. Check the original functions,
        # including every denominator zero and both endpoints.
        if f=='select-denominator':
            t=n[1];assert n[0]==2*t
            assert fr'x=\frac{{\pi k}}{{{t}}}' in s
            def satisfies(x):
                return abs(math.cos(t*x))>1e-8 and abs(math.sin(n[0]*x))<1e-8
        else:
            assert f=='select-shift' and n[1]==n[2]
            t=n[1];assert fr'x=\frac{{\pi j}}{{{3*t}}}' in s
            def satisfies(x):
                return abs(math.sqrt(n[0])*math.sin(t*x)+math.cos(t*x)-n[3])<1e-8
        g=12*t
        assert (lo*g).denominator==(hi*g).denominator==1
        assert roots==[F(j,g) for j in range(int(lo*g),int(hi*g)+1) if satisfies(math.pi*j/g)]
        assert roots
        return
    a,b,c,d,e,g,h=(n+[0]*7)[:7]
    probes=[F(t,2) for t in range(-200,201)]
    if f=='interval-isolated':
        assert a<c<d and b==2 and a==g
        for x in probes:
            assert (x!=d and ((x-a)**b)*(x-c)/(x-d)<=e)==(x==a or c<=x<d)
        assert fr'\{{{a}\}}\cup[{c};{d})' in s
    elif f=='interval-double-gap':
        assert a<b==d<e<c
        for x in probes:
            assert (x not in (d,e) and (x-a)*(x-b)*(x-c)/((x-d)*(x-e)**g)<=h)==(a<=x<b or b<x<e or e<x<=c)
        assert fr'[{a};{b})\cup({b};{e})\cup({e};{c}]' in s
    elif f=='log-decreasing-ratio':
        assert a==e==1 and b==g and b>1 and h>1 and c>d
        t=F(h*d-c,h-1);assert t.denominator==1
        for x in probes:
            arg=(x-c)/(x-d) if x!=d else F(0)
            assert (arg>0 and math.log(arg,a/b)>=math.log(h,e/g)-1e-9)==(x<=t or x>c)
        assert fr'(-\infty;{t}]\cup({c};+\infty)' in s
    elif f=='exp-decreasing-square':
        assert b==e and b>a==1 and c==2
        roots=[x for x in range(-100,101) if x**c-d*x==g]
        lo,hi=roots
        for x in probes:
            # Compare the original sides in log space, avoiding over/underflow.
            yes=(x**c-d*x)*math.log(a/b)<-g*math.log(e)-1e-9
            assert yes==(x<lo or x>hi)
        assert fr'(-\infty;{lo})\cup({hi};+\infty)' in s
    else:raise LookupError(f)

