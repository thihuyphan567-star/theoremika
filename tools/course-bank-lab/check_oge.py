"""Эталонные ключи из чисел предъявляемого условия. Генератор не импортируется."""
from fractions import Fraction as F
import math
def key(f,n,q):
    a,b,c,d,e,g=(n+[0]*6)[:6]
    if f=='midpoint-opposite':return F(a,b)+(F(a,b)-F(-c,d))
    if f=='fraction-chain':return F(a*d-b*c,b*d)*e
    if f=='root-integer-window':return sum(x*x<a for x in range(-a,a+1))
    if f=='half-root-window':return F(next(t for t in range(1,a,2) if t*t>a),2)
    if f=='weighted-votes':return F(a*c+b*d,a+b)
    if f=='percent-point-gap':return next(p for p in range(1,101) if (a*1000+b)*(100+p)*(100-p)==10000*(a*1000+b-c))
    if f=='cut-per-strip':return next(k for k in range(1,b+1) if k*(c//a)>=b)
    if f=='inside-border-area':return 2*c*(a+b)+4*c*c
    if f=='data-observations':
        from statistics import mean
        values=[a]*b+[c]*d+[e]*g
        return F(sum(values),len(values))
    if f=='cumulative-delivery':
        assert [p['y']for p in q['figure']['series'][0]['points']]==n[:-1]
        return next(i for i in range(1,len(n)) if sum(n[:i])>=n[-1])
    if f=='symmetric-squares':return next(x*x+(a-x)**2 for x in range(a+1)if x*(a-x)==b)
    if f=='conjugate-denominator':
        assert b==d==c*c+1
        return round(a/(math.sqrt(b)-c)-math.sqrt(d),7)
    if f=='squared-speed-ratio':return b*c**a
    if f=='parallel-resistance':return 1/(F(1,n[-2])-F(1,n[-1]))
    if f=='side-combination':
        x,y=F(c*e-b*g,a*e-b*d),F(a*g-c*d,a*e-b*d);return x+y
    if f=='root-separation':
        roots=[x for x in range(-b,b+1) if x**a-b*x+c==d]
        assert len(roots)==2;return roots[1]-roots[0]
    if f=='outside-window':return sum(abs(x)>c for x in range(-a,b+1))
    if f=='integer-hole':return sum(F((x-a)**b,x-c)>d for x in range(e,g+1)if x!=c)
    if f=='intersection-disjoint':return F(sum(x%2==0 and x>d for x in range(b,c+1)),a)
    if f=='different-colour':return F(sum((x<a)!=(y<c) for x in range(a+b) for y in range(c+d)),(a+b)*(c+d))
    if f=='tent-level':
        assert [(p['x'],p['y'])for p in q['figure']['series'][0]['points']]==[(-a,b),(c,d),(e,g)]
        l=F(d-b,c+a); r=F(g-d,e-c)
        return c-F(d,2)/l+c-F(d,2)/r
    if f=='shift-even':return next(x for x in range(0,3*a)if x!=d and (x-a)**b+c==(d-a)**b+c)
    if f=='consecutive-difference':return sum(j**b-(j-1)**b for j in [d])*a+c
    if f=='symmetric-geo':return next(x for x in range(1,b+1)if F(x,a)==F(b,x))
    if f=='incenter-angle':return 180-F(180-a,2)
    if f=='median-to-hypotenuse':return F(a,2)
    if f=='rectangle-from-difference':return next(x*(x+b) for x in range(1,a) if 2*(2*x+b)==a)
    if f=='tangent-quad':return 2*(a+b)
    if f=='chords-inside':return F(a*b,c)
    if f=='minor-chord-base':return F(180-a,2)
    if f in {'grid-diamond','grid-reverse'}:
        pts=[(p['x'],p['y']) for p in q['figure']['series'][0]['points']]
        assert [abs(t) for point in pts[:-1]for t in point]==n[:len(pts[:-1])*2]
        area=abs(sum(x*v-u*y for (x,y),(u,v) in zip(pts,pts[1:])))
        return F(area,2 if f=='grid-diamond' else pts[2][1]-pts[0][1])
    if f=='nested-area-gap':return F(c*(a+b)*(b-a),b*b)
    if f=='perimeter-rebuild':return F(c*b,a)
    if f=='rectangle-witness':
        # Неравенство AM–GM даёт единственную вершину при равенстве.
        assert a*a==16*b;return math.isqrt(b)
    if f=='triangle-counter-count':return sum(2*max(a,b,k)>=a+b+k for k in range(c,d+1))
    if f=='safe-second-pass':return max(k for k in range(a+1) if c*k+b<=a)
    if f=='reorder-records':
        mid=len(n)//2
        assert sorted(n[:mid])==sorted(n[mid:])
        return ''.join(str(i+1) for i in range(mid) if n[i]!=n[i+mid])
    raise LookupError(f)

def proof(f,n,q):
    a,b,c,d,e=(n+[0]*5)[:5]
    s=q['solution']
    if f=='rational-two-gaps':
        a,b,c,d,e,g,k=n
        assert d*d==b and c==e and d<e<g and k==0
        for t in range(-4*g,4*g):
            x=F(t,2)
            assert (x not in (d,e,g) and (x**a-b)*(x-c)/((x-d)*(x-e)*(x-g))<=k)==(-d<=x<g and x not in (d,e))
        assert f'[-{d};{d})\\cup({d};{e})\\cup({e};{g})' in s
    elif f=='rational-abs-switch':
        assert a==b==c
        assert [x for x in range(-100,101) if x!=b and abs(x-a)/(x-b)==x-c]==[a-1,a+1]
        assert f'{a-1};\\,{a+1}'in s
    elif f=='horizontal-shelf':
        for k in range(-1,a+b+5):
            count=sum(abs(F(t,2)-a)+abs(F(t,2)+b)==k for t in range(-100,101))
            assert (count==2)==(k>a+b)
        assert f'm>{a+b}' in s
    elif f=='clipped-parabola':
        assert b<c and f'{b*b}<m\\le {c*c}'in s
        assert [x for x in range(-b,c+1) if x**a==0]==[0]
        for x in range(1,c+2):
            assert (sum(1 for t in range(-b,c+1) if t**a==x**a)==1)==(b<x<=c)
    elif f=='production-bonus':
        rate=next(x for x in range(1,a+1) if F(a,x)-F(a,x+b)==1)
        assert f'={rate}$ шт. в день'in s
    elif f=='late-walker':
        t=next(i for i in range(1,a+1) if b*i+(i-1)*c==a)
        assert f'x={t}$'in s
    elif f=='rectangle-projection':
        radius=F(a*a,2*math.isqrt(a*a-(b//2)**2))
        assert f'={str(float(radius)).rstrip("0").rstrip(".").replace(".", "{,}")}$'in s
    elif f=='median-trapezoid-split':
        ratio=F(a+3*b,3*a+b)
        assert f'{ratio.numerator}:{ratio.denominator}'in s
    elif f=='orthic-foot-circle':
        assert 0<a<90 and f'={180-a}^' in s
    elif f=='midpoint-corner':assert a%4==0 and f'BC/4={a//4}' in s
    elif f=='angle-bisector-area':
        assert c==30 and f'\\frac{{{a*a*b}}}{{{4*(a+b)}}}' in s
    elif f=='mirror-line-min':
        m=math.isqrt(c*c+(b+d)**2);assert m*m==c*c+(b+d)**2 and f'={m}$'in s
    else: raise LookupError(f)

