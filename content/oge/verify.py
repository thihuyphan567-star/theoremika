"""Проверка того, что отдано движку: без импортов сборщика и его генераторов.
Применяется к готовому course.json,  Python 3.10+ без сторонних библиотек."""
from __future__ import annotations
from pathlib import Path
from fractions import Fraction as F
import re, json, math, collections, itertools
C=json.loads(Path(__file__).with_name('course.json').read_text(encoding='utf8'))
T={t['id']:t for t in C['tasks']}
U={s['id']:s for s in C['sets']}
assert len(T)==len(C['tasks']) and len(U)==len(C['sets'])
def value(s):
    v=F(str(s).replace(',','.').replace('−','-'))
    return v.numerator if v.denominator==1 else v
def nums(s):return [value(z) for z in re.findall(r'[-−]?[0-9]+(?:,[0-9]+)?',s)]
def root(n):
    k=math.isqrt(int(n))
    assert k*k==n,n
    return k
def only(a):
    s=list(a);assert len(s)==1,s
    return s[0]
def option(lines,predicate):
    return str(only(i for i,t in enumerate(lines,1) if predicate(t)))
def poly_roots(text):
    coeff=re.search(r'x²(?: *([+−-]) *(\d*)x)?(?: *([+−-]) *(\d+))?',text).groups()
    s,b,t,c=coeff
    b=(1 if s=='+' else -1)*int(b or 1) if s else 0
    c=(1 if t=='+' else -1)*int(c) if t else 0
    disc=root(b*b-4*c)
    return [F(-b-disc,2),F(-b+disc,2)]
def line(formula):
    formula=formula.replace('−','-').replace(' ','').strip('.')
    a,b=formula.split('x')
    return int(a+'1' if a in ('','-') else a),int(b or 0)
def lval(p,x):return p[0]*x+p[1]
def area(coordinates):
    pts=list(zip(coordinates[::2],coordinates[1::2]))
    return F(abs(sum(a*d-b*c for (a,b),(c,d) in zip(pts,pts[1:]+pts[:1]))),2)
def distance(ns):
    a,b,c,d=ns
    return root((a-c)**2+(b-d)**2)
def tariff(n,k):return next(i for i in range(1,1000) if i*k>=n)
def union(n,a,b):return F(sum(1 for i in range(1,n+1) if not i%a or not i%b),n)
def normal(t):return t.replace('−','-').replace(' ','')
def rational_answer(t):return value(t['answers'][0])
def curve_number(graphlist,formulas):
    return ''.join(str(only(i for i,p in enumerate(formulas,1) if all(lval(p,x)==y for x,y in gr))) for gr in graphlist)
def expect(t):
    name=t['familyId'];p=t['prompt'];s=p.splitlines()[0];n=nums(s)
    opts=[x.split(') ',1)[1] for x in p.splitlines()[2:] if ') ' in x]
    if name=='decimal-bracket':
        a,b,c=n;return F(a-b,c)
    if name=='fraction-divide':
        a,b,c,d,e,g=n;return (F(a,b)+F(c,d))/F(e,g)
    if name=='signed-expression':
        a,b,c=n;return a*b-c
    if name=='fraction-order':
        a,b,c,d,e=n;return F(a,b)-F(c,d)*e
    if name=='fractions-mixed':
        a,b,c,d,e=n;return a-F(b,c)-F(d,e)
    if name=='negative-number':
        a,b,c,d=n;return a-b*c-d
    if name=='root-interval':
        k=-math.sqrt(n[0]);return option(opts,lambda u:nums(u)[0]<k<nums(u)[1])
    if name=='root-compare':
        a,b=n;return option(opts,lambda u:'−' not in u and a<math.sqrt(nums(u)[0])<b)
    if name=='abs-root':
        a,b,c=n;return abs(a-b)+c
    if name=='root-nearest':return round(math.sqrt(n[0]))
    if name=='part-whole':
        a,b=n; assert type(b)==int and 0<=b<=a;return F(b,a)*100
    if name=='percent-change':
        a,b=n;return 100*(1-F(b,a))
    if name=='reverse-discount':
        a,b=n;return F(100*b,100-a)
    if name=='net-percent':
        a,b=n;return (100+a)-F((100+a)*b,100)
    if name=='discount':
        a,b=n;return a-F(a*b,100)
    if name=='rub-growth':
        a,b=n;return F(a*b,100)
    if name=='outer-fence':
        a,b,c=n;return a+b+a+b-c
    if name=='net-area':
        a,b,c,d=n;assert a>c and b>d;return a*(b-d)+d*(a-c)
    if name=='scale-length':
        one,a,b=n;return F(a*b,one*100)
    if name=='round-up':return tariff(*n)
    if name=='wall-paint':
        a,b,c,d=n;return 2*a*c+2*b*c-d
    if name=='scale-area':
        a,b,c=n;return a*c*(b*c)
    if name=='units-package':
        a,b=n;return F(a*b,1000)
    if name=='order-compare':
        a,b,c,d,e,g,h=nums(p)
        return min(tariff(a,b)*c+d,tariff(a,e)*g+h)
    if name=='read-chart':
        sales=n[2:7]
        assert [x['y'] for x in t['figure']['series'][0]['points']]==sales
        return max(sales)-sales[n[-1]-1]
    if name=='choose-rate':
        length,_,a,b,c,_,d,e,f=nums(p)
        return min(a+tariff(length,b)*c,d+tariff(length,e)*f)
    if name=='compare-table':
        a,b,c,d=nums(p);return a+c
    if name=='scale-bars':
        lines=p.splitlines();return n[0]*(lines[-1]+lines[-3]).count('●')
    if name=='power-cancel':
        a,b,c,x=n;return F((x**a)**b,x**c)
    if name=='radical-product':
        a,b,c=n;return root(a*c)-root(b*c)
    if name=='identity-difference':
        a,b,c,x=n;return (x+a)**2-x*(x+b)+c*x
    if name=='negative-power':
        a,b,c,d=n;return F(a)**b*c**d
    if name=='square-double':
        x,a,b=n;return (x+a)**2-(x-b)**2
    if name=='square-ratio':
        a,b,x=n;return F(x*x-a,x-b)
    if name=='reverse-formula':
        d,s,a,h=n;return F(s*d,h)-a
    if name=='isolated-cost':
        a,b,t=n;return F(t-a,b)
    if name=='linear-substitute':
        c,h,m=n;return c*h+m
    if name=='reverse-volume':
        a,b,v=n;return F(v,a*b)
    if name=='linear-bracket':
        a,b,c=n;return F(c,a)-b
    if name=='quadratic-root':return poly_roots(s)[1 if 'больший' in s else 0]
    if name=='zero-root':
        a,b=n;return sum(x for x in range(-50,51) if a*x*x==b*x)
    if name=='linear-pair':
        a,b,c,d,e,g=n;return F(d*c-a*g,d*b+a*e)
    if name=='known-root':
        roots=poly_roots(s);roots.remove(n[-1]);return only(roots)
    if name=='reciprocal-equation':
        a,b,c=n;return only(x for x in range(-25,26) if x!=-b and F(a,x+b)==c)
    if name=='negative-divide':
        a,b,c=n
        return option(opts,lambda u: u.startswith('x ≤') and nums(u)[0]==F(a-c,b))
    if name=='double-interval':return option(opts,lambda u:normal(u)==f'[-{n[0]};{F(n[3],n[2])})')
    if name=='quad-select':
        a,b=poly_roots(s);return option(opts,lambda u:normal(u)==f'[{a};{b}]')
    if name=='strict-endpoint':
        a,b=n;return option(opts,lambda u:value(u)==max(x for x in range(-25,26) if a*x<b))
    if name=='system-intersection':
        a,b=n;return option(opts,lambda u:value(u)==len([x for x in range(-40,41) if a<x<=b]))
    if name=='complement':
        a,b=n;return F(a-b,a)
    if name=='classic-urn':
        a,b=n;return F(a,a+b)
    if name=='union-events':return union(*n[1:])
    if name=='two-dice':
        a,b,c,d=n;pool=list(itertools.product(range(a,b+1),repeat=2));return F(sum(x>=c and y>=d for x,y in pool),len(pool))
    if name=='event-prob':return 1-sum(n)
    if name=='last-slot':
        a,b=n;return F(sum(i>a-b for i in range(1,a+1)),a)
    if name=='line-zero':
        a,b=line(s.split('y = ')[1].split(' с осью')[0]);return F(-b,a)
    if name=='line-two-points':
        a,b,c,d=n;return F(d-b,c-a)
    if name=='function-value':
        a,b,c=n;return b*a*a-c
    if name=='parabola-vertex':
        span=s.split('y = (')[1].split(')')[0];return -line(span.replace('x','1x'))[1]
    if name=='graph-read':
        xs=n[:-1:2];ys=n[1:-1:2]
        assert [x['x'] for x in t['figure']['series'][0]['points']]==xs
        assert [x['y'] for x in t['figure']['series'][0]['points']]==ys
        i=only(i for i in range(4) if xs[i]<n[-1]<xs[i+1])
        return ys[i]+F((n[-1]-xs[i])*(ys[i+1]-ys[i]),xs[i+1]-xs[i])
    if name=='graph-system':
        a,b=line(s.split('y = ')[1].split(' и ')[0]);c,d=line(s.split('y = ')[2].split(' пересек')[0])
        return F(a*d-b*c,a-c)
    if name=='hyperbola-point':
        a,b,x=n;return F(a*b,x)
    if name=='arithmetic-sum':
        a,d,k=n;return sum(range(a,a+k*d,d))
    if name=='arithmetic-reverse':
        second,k,last=n;return F(second*(k-1)-last,k-2)
    if name=='geometric-term':
        a,b,c=n
        for _ in range(1,c):a*=b
        return a
    if name=='arith-nth':
        a,b,c=n;return list(range(a,a-b*c,-b))[-1]
    if name=='geo-sum':
        a,b,c=n;return F(a*(b**c-1),b-1)
    if name=='end-day':
        a,b,c=n;return only(i for i in range(1,100) if a+(i-1)*b==c)
    if name=='angle-ratio':
        a,r=n;return only(x for x in range(1,180) if x+a+F(x,r)==180)
    if name=='sine-side':
        c,a,b=n;return root(c*c-F(c*a,b)**2)
    if name=='isos-angle':return 2*n[0]-180
    if name=='triangle-height':
        a,b=n;return F(2*a,b)
    if name=='pyth-side':
        a,b=n;return root(a*a+b*b)
    if name=='trig-angle':
        a,b,c=n;return F(a*c,b)
    if name=='exterior-angle':return sum(n)
    if name=='trapezoid-mid':return F(sum(n),2)
    if name=='trapezoid-inverse':
        s,h,b=n;return F(2*s,h)-b
    if name=='rhombus-area':
        a,b=n;return area([-a,0,0,b,a,0,0,-b])/4
    if name=='parallelogram-height':return math.prod(n)
    if name=='square-diameter':
        c,a=n;return 2*(a+root(c*c-a*a))
    if name=='quad-angles':return max(n[0],180-n[0])
    if name=='chord':
        r,h=n;return root(4*(r*r-h*h))
    if name=='inscribed-angle':return F(n[0],2)
    if name=='tangent-length':
        r,d=n;return root(d*d-r*r)
    if name=='tangent-angle':return 360-90-90-n[0]
    if name=='square-circle':return (2*n[0])**2
    if name=='grid-distance':return distance(n)
    if name=='grid-midpoint':return F(distance(n),2)
    if name in ['grid-trapezoid','grid-height']:return area(n)
    if name=='grid-perimeter':
        a,b,c,d=n;return 2*(abs(a-c)+abs(b-d))
    if name=='scale-triangle':
        a,b,h=n;return F(h*b,a)
    if name=='similar-area':
        a,b,s=n;return F(s*b*b,a*a)
    if name=='divided-segment':
        a,b,x=n;return x-F(x*b,a+b)
    if name=='shadow-ratio':
        a,b,d=n;return F(a*d,b)
    if name=='geometry-truth':
        yes=('Если точка равноудалена','Все квадраты','Радиус,','Две равные хорды','Диагонали ромба','У любого треугольника','Вписанный угол','Если треугольник прямоугольный')
        no=('Биссектриса любого','Все ромбы','Если диагонали','Диагонали любого','Весь треугольник','При удвоении','При равных','Длина любой')
        assert len(opts)==3 and all(z.startswith(yes+no) for z in opts)
        return ''.join(str(i) for i,v in enumerate(opts,1) if v.startswith(yes))
    if name=='geometry-counter':return option(opts,lambda u:2*max(nums(u))>=sum(nums(u)))
    if name=='geometry-test':
        a,b,c=n[:3];assert a+b>c>=b>a
        cos=F(a*a+b*b-c*c,2*a*b)
        return str(1 if cos>0 else 3 if cos<0 else 2)
    if name=='time-budget':return n[0]-sum(n[1:])
    if name=='transfer-digits':return ''.join(map(str,n[2:]+n[:2]))
    if name=='score-count':
        a,x,b,y,c,z,k=n;return a*x+b*y+c*z+k
    if name=='seconds-clock':
        k,a,b=n;return sum(60*a+b for _ in range(k))
    if name=='finished-time':
        from datetime import datetime,timedelta
        a,b,m=n;return (datetime(2027,1,1,a,b)+timedelta(minutes=m)).strftime('%H%M')
    raise ValueError(name)
def fixed():
    # Статические единичные шаблоны проверены по исходным числам.
    court=18*14-8*6
    od=48*F(3,2)+12
    water_min=min(tariff(od,6)*276+200,tariff(od,6)*294,tariff(od,9)*420+100)
    time=int((F(6,12)+F(9,15))*60+24)
    costs=[180*tariff(time,60),70*tariff(time,20),325]
    return {
     'mock-a':[F(1800,200),2*(18+14)-3,court,tariff(court,8),abs(tariff(court,6)*960+900-tariff(court,8)*1270),
       (F(425,100)-F(25,10))/F(7,10)+F(9,100),'2',F(((-4)**4)**3,(-4)**10),F(11-root(121-40),4),1-F(14,80),
       curve_number([[(0,1),(3,4)],[(0,-3),(3,3)],[(0,4),(3,1)]],[(2,-3),(-1,4),(1,1)]),F(2700,15**2),'3',
       sum(900+i*150 for i in range(8)),F(2*(180-57),3),2*root(17**2-8**2),F(32*3,4),area([-2,1,4,1,5,6]),'23'],
     'mock-c':[od,6*1500,12*tariff(od,6),F(71,10),water_min,
       (F(7,12)+F(5,8))/F(29,18),'3',root(45*80)-root(45*20),F(12-5-24,2+8),union(40,4,5),
       '231',root(F(147*2,6)),'1',F(640,2**5),root(35**2-21**2),F(360*7,20),10*root(13**2-5**2),distance([-4,7,8,-2]),'13'],
     'mock-d':[12*F(1,2),F(18*100,30),F(9*60,15),time,max(costs)-min(costs),
       F(-24,10)*(F(15,10)-F(375,100))-F(84,100),'4',(F(-11,4)+6)**2-F(-11,4)*(F(-11,4)+12),F(23+7,6),
       F(sum(sum(xs)==2 for xs in itertools.product((0,1),repeat=3)),8),'312',F(4396,628),'4',34+(34-19),2*117-180,
       root(25**2-7**2),F(2*154,11)-9,F(distance([-1,-2,7,4]),2),'2'],
     'diagnostic':[20*30-8*10,2*(20+30),'78',root(100)-root(36),'-2;2',F(4,20),F(7-3,2),F(14*6,2)],
     'home-01':[12*18-4*5,2*(12+18)-3,'-6;6',F(500*100,2500)],
     'plan':[2*(10+6)*2,4*3*4,4*(60-12),tariff(192,8),abs(tariff(192,8)*800+600-tariff(192,12)*1260)],
     'start-a':[2*(5+4)*3-2-3,tariff(50,7),min(tariff(300,100)*350,tariff(300,200)*450,tariff(300,400)*600),1200*F(75,100)],
     'ticket-a':[7*4*9,1500*F(88,100)],
     'start-b':[root(64)-root(16),'0;5',None,None,F(2**5,4),abs(-3),'-0.5;3',-3],
     'ticket-b':[root(100)-root(25),'-2;2',-2],
     'home-02':[18*25-7*9,2*(18+25),600*F(15,100),900*F(8,10),F(8+7,3),'0;6',None,F(6,25)],
     'basic':[F(2**7,8),abs(-11)],
     'regular':[root(75*3)-root(12*3),'0.5;3',min(tariff(31,4)*640,tariff(31,6)*850)]
    }
def automatic():
    reference=fixed()
    classes=collections.Counter()
    count=0
    for s in U.values():
        for i,k in enumerate(s['taskIds']):
            t=T[k]
            if t['type']=='written':continue
            try:
                if s['id'] in reference:
                    answer=reference[s['id']][i]; src='заданные условия'
                else:
                    answer=expect(t);src='повторный расчёт по тексту карточки'
                if t['type']=='digits':assert t['answers']==[answer],(t['answers'],answer)
                elif t['type']=='text':
                    norm=lambda z:sorted(value(x.strip()) for x in z.split(';'))
                    assert all(norm(k)==norm(answer) for k in t['answers']),t['answers']
                    assert answer in t['answers']
                else: assert len(t['answers'])==1 and value(t['answers'][0])==answer,(t['answers'],answer)
                classes[src]+=1
            except Exception:
                print(s['id'],i+1,t['familyId'],t['prompt'])
                raise
            count+=1
    print(count,'автоматических:',dict(classes))
    assert count==sum(t['type']!='written' for t in T.values())
if __name__=='__main__':automatic()
