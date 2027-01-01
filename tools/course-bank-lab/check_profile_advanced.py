"""Независимая проверка по самому условию. Генератор и его ключи не импортируются."""
from fractions import Fraction as F
from itertools import combinations
from math import isqrt, comb, sqrt, prod, isclose
import re

def rational(value):
    v=F(value)
    return str(v) if v.denominator==1 else r'\frac{'+str(v.numerator)+'}{'+str(v.denominator)+'}'

def check_plot(q,n):
    pts=[(x['x'],x['y']) for x in q['figure']['series'][0]['points']]
    assert n[:2*len(pts)]==[abs(value) for pt in pts for value in pt]
    assert all(x<y for (x,a),(y,b) in zip(pts,pts[1:]))
    return pts

def key(f,n,q):
    f=f.removeprefix('pro-')
    k=n+[0]*8
    a,b,c,d,e,g=k[:6]
    if f=='union':
        return F(sum(i%c==0 or i%d==0 for i in range(a,b+1)),b-a+1)
    if f=='both-faces':
        stop=a if 'обе стороны' in q['prompt'] else a+1
        start=2 if 'не менее двух' in q['prompt'] else 1
        return 100*F(sum(comb(a,k) for k in range(start,stop)),2**a)
    if f=='ordered-draw':
        pairs=[(x<a,y<a)for x,y in combinations(range(a+b),2) if min(x,y)<a]
        return F(sum(x!=y for x,y in pairs),len(pairs))
    if f=='posterior':
        population=[line<a for line in range(a+b+c) for result in range(100)
                    if result<(d if line<a else e if line<a+b else g)]
        return F(sum(population),len(population))
    if f=='line-level':
        (x,y),(w,z)=check_plot(q,n)
        return next(v for v in range(x,w+1) if (v-x)*(z-y)==(e-y)*(w-x))
    if f=='exp-differences':
        # Independently fit all three coefficients to the tabulated points.
        _,zero,y0,one,y1,two,y2,x=n
        fits=[(A,B,y0-A) for A in range(1,100)for B in range(2,20)
              if A*B**one+y0-A==y1 and A*B**two+y0-A==y2]
        assert len(fits)==1
        A,B,C=fits[0];return A*B**x+C
    if f=='derivative-negative':
        pts=check_plot(q,n)
        return sum(next(y+F(v-x,z-x)*(w-y) for (x,y),(z,w) in zip(pts,pts[1:]) if x<=v<=z)<0
            for v in range(n[-3]+1,n[-2]))
    if f=='reflected-tangent':
        assert g-d==a
        tangent=lambda x:e*(b*(g-x)+c)
        return tangent(d+1)-tangent(d)
    if f=='reciprocal-min':
        m=isqrt(a)
        assert m*m==a and c<m<d
        return min(F(x*x+b*x+a,x)for x in range(c,d+1))
    if f=='cubic-competition':
        m=isqrt(b//3)
        assert 3*m*m==b and -d<-m<m<e
        # Both endpoints and stationary points are integers; compare a finer mesh.
        return max((F(i,8)**a-b*F(i,8)+c) for i in range(-8*d,8*e+1))
    if f=='signed-primitive':
        pts=check_plot(q,n)
        assert pts[-1][0]==n[-3]
        return n[-2]-sum(F((z-x)*(y+w),2) for (x,y),(z,w) in zip(pts,pts[1:]))
    if f=='between-curves':
        A,B,C,H,p,D,E,lo,hi=n
        assert A==D and B==E and p==2 and lo<H<hi
        y=lambda x:C*(x-H)**p+D*x+E-A*x-B
        # Simpson is exact for a quadratic.
        return F(hi-lo,6)*(y(lo)+4*y(F(lo+hi,2))+y(hi))
    if f=='speed-cap':
        return max(v for v in range(100) if F(b*v**a,c)<=d)
    if f=='log-scale':
        return next(10**i for i in range(12) if c+a*i==d)
    if f=='pump-reverse':
        return next(x for x in range(1,100) if F(x*(x+a),2*x+a)==F(b,c))
    if f=='replace-twice':
        end=F(re.search(r'равна ([0-9,]+)%',q['prompt'])[1].replace(',','.'))
        def salt(x):
            mass=F(a*b,100)
            for _ in range(2):mass-=mass*F(x,a)
            return 100*mass/a
        return next(x for x in range(a) if salt(x)==end)
    raise LookupError(f)

def proof(f,n,q):
    f=f.removeprefix('pro-')
    a,b,c,d,e=(n+[0]*5)[:5]
    s=q['solution']
    assert [r['points'] for r in q['rubric']]==list(range(q['points']+1))
    if f=='orthocentre':
        # Find H by solving three independent geometric conditions:
        # H lies in the face, BH is perpendicular to CD, CH perpendicular to BD.
        den=(a*b)**2+(b*c)**2+(a*c)**2
        x=F(a*(b*c)**2,den);y=F(b*(a*c)**2,den);z=F(c*(a*b)**2,den)
        assert x/a+y/b+z/c==1 and y*b==z*c==x*a
        assert rational(x*x+y*y+z*z)+'$' in s
    elif f=='prism-foot':
        # Parametrise MK by t. Orthogonality to MK gives t below.
        m2=3*F(a*a,4)
        t=m2/(m2+b*b)
        assert 0<t<1 and t*b*b==(1-t)*m2
        assert rational((1-t)**2*m2+t*t*b*b)+'$' in s
    elif f=='arc-bisector':
        # Distance IB to M checked in coordinates with AB on the x-axis.
        assert c==60
        side=sqrt(a*a+b*b-a*b)
        # Incentre barycentric weights opposite the respective vertices.
        ix=1.5*a*b/(a+b+side);iy=sqrt(3)*a*b/(2*(a+b+side))
        # Circumcentre O=(a/2,(2b-a)/(2sqrt3)); second intersection along bisector.
        ray=(a+b)/sqrt(3)
        mx=ray*sqrt(3)/2;my=ray/2
        sq=F(a*a+b*b-a*b,3)
        assert isclose((mx-a)**2+my**2,sq) and isclose((mx-ix)**2+(my-iy)**2,sq)
        assert 'MI^2='+rational(sq)+'$' in s
    elif f=='trapezoid-chord':
        # Use a right trapezoid as coordinate normalisation (shear preserves areas).
        u=F(c*isqrt(a),isqrt(a)+isqrt(b));v=c-u
        top=2*a/u;bottom=2*b/v
        chord=top+(bottom-top)*u/c
        assert top*v/c==bottom*u/c==chord/2
        assert '='+rational(chord)+'$' in s
    elif f=='debt-gap':
        gap,total=[F(x.replace('{,}', '.')) for x in re.findall(r'\$([0-9]+(?:\{,\}[0-9]+)?)\$ тыс',q['prompt'])]
        principal,rate=map(int,re.search(r'Ответ: (\d+) тыс\. руб\., (\d+)%',s).groups())
        debt=F(principal);instalments=[]
        for _ in range(a):
            instalments.append(debt*F(rate,100)+F(principal,a))
            debt-=F(principal,a)
        assert not debt and sum(instalments)==total and instalments[0]-instalments[-1]==gap
    elif f=='two-shops':
        if len(n)==5:n.append(1)
        x,y,cost=map(int,re.search(r'отдадим (\d+) дет\., второму (\d+) дет\. Минимум: (\d+) руб',s).groups())
        scores=[100*(b*i**c+d*(a-i)**e+n[-1]*(a-i)) for i in range(a+1)]
        assert x+y==a and [i for i,r in enumerate(scores) if r==min(scores)]==[x]
        assert min(scores)==cost
    elif f=='bounded-pair':
        h,exp,t,h2,square,_,left,right=n
        L=right-h;m=isqrt(square)
        assert h==h2 and h+left==L and t==exp==2 and m*m==square and m<L
        cutoff=F(square+L**2,2*L)
        assert f'${m}<a\\le {rational(cutoff)}$' in s
        for p in (0,-m,m,F(m+cutoff,2),cutoff,cutoff+F(1,100),cutoff- F(1,100)):
            roots=set()
            discr=p*p-square
            if discr>=0:
                for y in (p+sqrt(discr),p-sqrt(discr)):
                    if y>=0 and y<L+1e-8: roots.update([h+y,h-y])
            assert (len(roots)==4)==(m<p<=cutoff)
    elif f=='v-circle':
        assert a==b and c==e==2
        peak=F(d*d,2)
        assert f'$p={rational(peak)}$ или $p>{d*d}$' in s
        for i in range(-1,4*d*d+3):
            p=F(i,4);pts=set()
            if 2*p>=d*d:
                for y in ((d+sqrt(2*p-d*d))/2,(d-sqrt(2*p-d*d))/2):
                    if y>=0:pts.update([a+y,a-y])
            assert (len(pts)==2)==(p==peak or p>d*d)
    elif f=='two-denominations':
        reach={a*x+b*y for x in range(d//a+2) for y in range(d//b+2)}
        assert c in reach and all(v in reach for v in range(d,d+a))
        largest=max(v for v in range(1,d) if v not in reach)
        assert f'Ответ: {largest}.' in s
    elif f=='odd-chains':
        # Enumerate conflicts directly, then count choices by component.
        unused=set(range(a,b+1));sizes=[]
        while unused:
            z=min(unused)
            group={v for v in unused if v%z==0 and (v//z)&(v//z-1)==0}
            assert group
            unused-=group;sizes.append(len(group))
        assert len(sizes)==c==d-1
        assert ', '.join(map(str,sizes)) in s and f'Ответ: {prod(sizes)} наборов.' in s
    elif f=='audit-cancel':
        roots=[i for i in range(-100,101) if (i-a)*(i-b)==c*(i-d)]
        assert roots==[a,n[-1]] and f'Корни: ${a}$ и ${n[-1]}$' in s
    elif f=='audit-squaring':
        if len(n)==3:a,b,c,d=1,a,b,c
        roots=[i for i in range(-100,101) if a*i+b==i*i]
        assert roots==[-c,d] and f'Ответ: $x={d}$' in s
    else: raise LookupError(f)
