"""База: независимое чтение чисел, координат и таблиц готовой карточки."""
from fractions import Fraction as F
import math,re,statistics,itertools
def key(f,n,q):
    a,b,c,d,e,g,h=(n+[0]*7)[:7]
    p=q['prompt']
    if q.get('figure'):
        xy=[(t['x'],t['y']) for t in q['figure']['series'][0]['points']]
        yy=[pt[1] for pt in xy]
        if f in ('median-temperatures','max-day-rise'):assert yy==n
        else:
            assert xy[:len(xy)-int(xy[-1]==xy[0])]==[tuple(map(int,m))for m in re.findall(r'\((-?\d+); (-?\d+)\)',p)]
    if f=='shop-bonus':return next(x for x in range(b+1) if x+x//a>=b)
    if f=='parallel-oven':return next(k*c for k in range(d+1) if k*a*b>=d)
    if f=='fraction-lost-part':return F(b*d-a*c,b*c)
    if f=='complex-reciprocal':return F(a*e*d,g*(b*d+c))
    if f=='film-units':return F(10*a*b,100)
    if f=='water-volume':return sum([F(b,1000)]*a)
    if f=='median-temperatures':return statistics.median(n)
    if f=='max-day-rise':return max(y-x for x,y in zip(yy,yy[1:]))
    if f=='billing-included':
        return min(j+sum([r for t in range(a) if t>=k]) for j,k,r in (n[1:4],n[4:7],n[7:]))
    if f=='delivery-limit':return min(a*b+c*(a*b<d),a*e+g*(a*e<h))
    if f=='cooling-per-step':
        assert a==c and h%e==0
        T=g
        for _ in range(h//e):T=a+F(T-c,d)
        return T
    if f=='travel-wheel':return F(a,100)*b
    if f=='participation-shift':return F((b+c)*100,a)-F(b*100,a)
    if f=='compare-base':return 100*(F(b,a)-1)
    if f=='cartesian-grid':return F(sum(x<c and y<d for x in range(a)for y in range(b)),a*b)
    if f=='two-figure-code':return F(sum(c<=x<=d for x in range(a,b+1)),b-a+1)
    if f=='missing-graph-coordinate':return next(Y for Y in range(-100,101)if F(Y-d,e-c)==b)
    if f=='difference-in-slopes':return F(d-b,c-a)-F(xy[-1][1]-d,e-c)
    if f=='positive-derivative-length':return sum(not d<=x<e for x in range(a,b))
    if f=='constant-platform':
        ans=[]
        for (x1,y1),(x2,y2) in zip(xy,xy[1:]):
            ans += [F(y1)+F(y2-y1,x2-x1)*(x-x1)for x in range(x1,x2)]
        ans.append(yy[-1])
        return ans.count(max(ans))
    if f=='exclusive-membership':return len(set(range(a)) ^ set(range(a-c,a-c+b)))
    if f=='filter-not-condition':return sum(x>c and x%d!=0 for x in range(a,b+1))
    if f=='grid-route':return h*sum(math.dist(x,y)for x,y in zip(xy,xy[1:]))
    if f=='grid-shear':return F(n[-1]**2*abs(sum(x*v-u*y for (x,y),(u,v)in zip(xy,xy[1:]))),2)
    if f=='tri-midparallel':return F(a-b,2)
    if f=='right-triangle-feet':
        # Высота из уравнения окружности с диаметром на гипотенузе
        return math.sqrt(((a+b)/2)**2-((a-b)/2)**2)
    if f=='quad-inverse-midline':return next(x for x in range(1,a+1)if (2*x+c)*b==2*a)
    if f=='quad-midpoint-area':return a*b-4*F(a*b,8)
    if f=='tangent-intersection':return 360-2*90-a
    if f=='chord-radius-from-mid':return math.hypot(a/2,b)
    if f=='solid-recast':return F(a**3,b**3)
    if f=='solid-through-hole':return a*b*c-c*d*d
    if f=='surface-glue':return 2*(a*a+a*a*b+a*a*b)
    if f=='surface-unfold':return a*b
    if f=='cone-pour':return F(a,3)
    if f=='sphere-shell':return c*F(d,g)*(a**e-b**e)
    if f=='root-square-split':return math.sqrt(a**b-c)+math.sqrt(d)
    if f=='reciprocal-power':return F(a,b)**(-c)/d**e
    if f=='nested-log':return math.log(math.log(c,b),a)+math.log(e/g,d)
    if f=='log-identity-order':return a**math.log(c,b)+d
    if f=='trig-complement':
        angle=int(re.search(r'cos\((-?\d+)',p)[1])
        return a*math.sin(math.radians(b))-c*math.cos(math.radians(angle))+e
    if f=='trig-angle-add':
        angle=[int(t)for t in re.findall(r'\((-?\d+)\^',p)]
        return a*(math.cos(math.radians(b))*math.cos(math.radians(angle[0]))-math.sin(math.radians(d))*math.sin(math.radians(angle[1])))
    if f=='line-double-root':return next(p for p in range(b*b+1) if b*b-4*p==0)
    if f=='line-average-roots':return F(sum(x for x in range(-b,a+1) if (x-a)*(x+b)==0),2)
    if f=='two-root-domain':return sum(x for x in range(-100,101)if x-a>=0 and c-x>0)
    if f=='radical-square-domain':return sum(math.sqrt((x-a)**b)==c-x for x in range(d,e+1))
    if f=='exp-factor-common':return next(x for x in range(0,20) if a**(x+b)+c**x==d)
    if f=='equal-logs':return next(F(x,2)for x in range(-2*b+1,2*d) if 2*b+x==2*d-x)
    if f=='tan-largest':return max(x for x in range(c,d+1)if abs(math.sin(math.radians(x-a)))<1e-8)
    if f=='cos-first-negative':return next(x for x in range(b+1,b+361) if abs(math.cos(math.radians(x)))<1e-8)
    if f=='interval-strict-band':return sum(a<abs(x)<=b for x in range(-b,b+1))
    if f=='interval-touch':return sum(x for x in range(-100,101) if (x-a)**b*(x-c)*(x-d)<=e)
    if f=='mono-shift-base':return max(x for x in range(-50,51)if F(a)**(x-b)<c**d)
    if f=='mono-compare-log':return next(x for x in range(c+1,200) if math.log(x-c,a/b)<math.log(g,d/e))
    if f=='word-tables':return a*d-(a*b+c)
    if f=='age-model':return b-a-c-a
    if f=='mix-add-solute':
        v=F(a*(c-b),100-c)
        assert F(a*b,100)+v==F(c,100)*(a+v)
        return v
    if f=='replace-water':return F((a-c)*b,a-c+d)
    if f=='find-stop':return next(x for x in range(c+1)if (c-x)*b==a*60)
    if f=='timed-average':return statistics.mean([b]*a+[d]*c)
    if f=='work-shift-size':return next(h for h in range(b+1)if c*h==a*b)
    if f=='work-pump-leak':return next(h for h in range(1,1000) if F(h,a)-F(min(h,c),b)==1)
    if f=='lcm-two-cycles':return next(t for t in range(1,a*b+1) if t%a==t%b==0)
    if f=='reverse-remove':return next(x for x in range(c) if 2*(x*a+b)==c)
    if f=='complete-by-seven':return min(x for x in range(b,c+1)if x%a==0)
    if f=='largest-middle':return max(x for x in range(10)if (100*a+10*x+b)%c==0)
    if f=='neighbours-line':return len(range(0,a,b+1))
    if f=='strict-sum':return 2*max(k for k in range(c+1)if k*a+k*b<c)
    if f=='unit-blank':return a*60+b
    if f=='answer-index':return str(next(j for j,k in zip(n[1::2],n[2::2])if k==a))
    raise LookupError(f)

