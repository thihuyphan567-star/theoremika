"""Unique animated explanations per lesson. The last two frames of each check form a question/answer pair."""
from drawing import *

def grid(a,i,t):
    # Four columns and three rows, scale recorded for the model's real side.
    x,y,k=132,60,95
    for j in range(12):
        q=x+j%4*k;z=y+(j//4)*k
        on=local(t,j,12) if i==0 else 1
        a.box(q,z,k,k,D2 if i in (0,1,2) and j!=0 else BLUE,DIM,2,0)
        if i==0:a.box(q+4,z+4,(k-8)*on,k-8,BLUE,r=0)
        if i in (1,2) and j==0:a.box(q,z,k,k,MINT,G,3,0)
        if i>=2 and (j==0 or i>=3):
            n=3 if i>=4 else 2
            on=t if i==2 or i==4 else local(t,j,12) if i in (3,5) else 1
            if i>=5 or i==3 or i==2:
                for m in range(1,n):
                    a.line((q+m*k/n,z),(q+m*k/n,z+k),G if j==0 else B,2.4,clamp(2*on))
                    a.line((q,z+m*k/n),(q+k,z+m*k/n),G if j==0 else B,2.4,clamp(2*on-1))
        if i==0 and on>.6:a.label(q+k/2,z+k/2,str(j+1),28,W)
    if i in (1,2):
        a.line((x,y-8),(x+k,y-8),Y,4,t if i==1 else 1); a.label(x+k/2,26,'2 м',24,Y)
        a.line((x-8,y),(x-8,y+k),Y,4,t if i==1 else 1);a.label(x-49,y+k/2,'2 м',24,Y)
    elif i>=3:
        a.label(320,29,'8 м' if i==3 else '12 м',25,Y);a.label(81,205,'6 м' if i==3 else '9 м',25,Y)
    if i==4:a.badge(320,200,'1 клетка = ? м²',Y)
    if i==5 and t>.9:a.badge(320,201,'108 м²',W,D,29)

def square(a,i,t):
    p=graph(a,(313,333),(39,9.3),(-7,7),(-3,33),[-5,5],[25])
    fn(a,p,lambda x:x*x,-5.58,5.58,B,t if i==0 else 1)
    if i==0:
        a.badge(315,110,'y = x²',B);return
    level=25*t if i==1 else (25*(1-t)) if i==4 else 0 if i==5 else 25
    a.line(p(-6.7,level),p(6.7,level),Y,3)
    r=sqrt(level)
    for x in (-r,r):
        if i==3 and x<0:a.dot(p(x,level),DIM,7);continue
        if i>=2:a.dashed(p(x,level),p(x,0),G,2,8,t if i==2 else 1)
        a.dot(p(x,level),G,9)
    if i==3:
        a.arc(p(5,25),20,-pi/2,1.5*pi,G,3,t);a.badge(404,180,'√25 = 5',G)
    if i==5:
        a.badge(170,170,'x = 0',G);a.arc(p(0,0),21,0,2*pi,G,3,t)

def height(a,i,t):
    L0=(187,314);E=(491,314);points=[(339,124),(339,124),(187,124),(73,124),(559,200),(559,200)]
    v=between(points[max(i-1,0)],points[i],t) if i!=0 else points[0]
    h=(v[0],314);a.line((30,314),(608,314),DIM,2)
    a.line((31,124),(613,124),DIM,1)
    a.poly([L0,v,E],BLUE,B,3)
    a.line(L0,E,G,5,t if i==0 else 1)
    a.label(339,355,'8',28,G);a.label(183,352,'A',24,L);a.label(493,352,'B',24,L)
    if i:
        a.dashed(v,h,Y,4,8,t if i==1 else 1)
        sign=1 if v[0]<490 else -1
        a.polyline([(h[0],298),(h[0]+sign*16,298),(h[0]+sign*16,314)],Y,2)
        a.badge(v[0]-sign*35 if v[0]>106 else v[0]+31,(v[1]+314)/2,'5' if i<4 else '3' if t>.99 or i==5 else 'h',Y,D,23)
        if i==5:a.badge(350,112,'S = 12',G,D2,28)
    a.dot(v,Y,7);a.dot(E,G,7);a.dot(L0,G,7);a.label(v[0],v[1]-29,'C',24,Y)

def circle(a,i,t):
    C=(320,205);r=151
    def pos(theta,k=r):return (C[0]+k*cos(math.radians(theta)),C[1]+k*sin(math.radians(theta)))
    a.dot(C,D2,r,B,3);A0=pos(-140);E=pos(-40)
    sel=(64 if i<=2 else lerp(64,145,t) if i==3 else -94)
    V=pos(sel);a.line(A0,E,DIM,2)
    for P0 in (A0,E):a.line(V,P0,W,3,t if i==1 else 1)
    lo,hi=(-140,-40) if i<4 else (-40,220)
    a.arc(C,r,math.radians(lo),math.radians(hi),G,8,t if i in [0,2,4] else 1)
    a.label(320,25 if i<4 else 383,'100°' if i<4 else '260°',25,G)
    if i>=2 and i!=4:
        start,end=sorted([math.atan2(z[1]-V[1],z[0]-V[0]) for z in [A0,E]])
        if end-start>pi:start,end=end,start+2*pi
        a.arc(V,42,start,end,Y,4,t if i in [2,5] else 1)
        radius=81
        a.label(V[0]+radius*cos((start+end)/2),V[1]+radius*sin((start+end)/2),'50°' if i<4 else '130°',23,Y)
    for s,angle,z in [('A',-140,A0),('B',-40,E),('C',sel,V)]:
        a.dot(z,G if s!='C' else Y,7);a.label(*pos(angle,r+30),s,22,W)

def signs(a,i,t):
    a.label(317,47,'(x − 2) / (x + 1)',32,W)
    left,right=227,440;y=263
    a.arrow((47,y),(597,y),L,2)
    a.label(596,y+26,'x',22,L)
    if not i:return
    for j,x in enumerate((left,right)):
        if j==1 and i<2:continue
        a.dashed((x,94),(x,y),DIM,2,6,t if i==j+1 else 1)
        a.label(x,y+39,'−1' if j==0 else '2',24,R if j==0 or i==5 else G)
        if i==1 or i==2:
            a.badge(x,147,'0 внизу' if j==0 else '0 вверху',R if j==0 else G,D2,22)
    if i>=3:
        for j,(xx,sign,trial) in enumerate([(156,'+','−2'),(298,'−','0'),(511,'+','3')]):
            if i==3 and t<(j+.1)/3:continue
            a.line((xx,256),(xx,270),L,2)
            a.label(xx,124,'x = '+trial,22,L);a.badge(xx,190,sign,G if j!=1 else R,MINT if j!=1 else ORANGE,34)
    if i>=4:
        a.line((left,y),(51,y),G,7,t if i==4 else 1);a.line((right,y),(580,y),G,7,t if i==4 else 1)
    a.dot((left,y),D,10,R,4)
    if i>=2:a.dot((right,y),D if i==5 else G,10,R if i==5 else G,4)
    a.label(319,369,['','Знаменатель не равен нулю','Ноль дроби допустим','Пробные значения','Дробь ≥ 0','Дробь > 0'][i],24,L)

def hole(a,i,t):
    p=graph(a,(258,282),(59,54),(-3.2,5.4),(-1.6,4.7),[-2,1,2,4],[2,3])
    fn(a,p,lambda x:x+1,-2.36,3.54,B,t if i==0 else 1)
    a.dashed(p(1,0),p(1,2),R,2,6,t if i==1 else 1)
    if i>=3:
        y=(3 if i==3 else lerp(3,2,t) if i==4 else 2)
        a.line(p(-3,y),p(4.95,y),G,3,t if i==3 else 1)
        if abs(y-2)>.12:a.dot(p(y-1,y),G,8)
        a.badge(509,78,'y = '+num(y),G,D2,22)
    if i>=1:a.dot(p(1,2),D,10,R,4)
    if i==5:a.arc(p(1,2),24,0,2*pi,R,3,t)
    if i<3:a.label(502,218,'y = x + 1',25,B)
    if i==2:
        a.line(p(1,2),(413,218),R,2,t); a.badge(469,264,'(1; 2)',R,D2,24)

def series(a,i,t):
    values=[100+j*50 for j in range(6)]
    for j,v in enumerate(values):
        x=68+j*82
        h=0.76*v*(local(t,j,6) if i==0 else 1)
        c=[B,G,Y,Y,G,B][j] if i>=3 else Y if j==5 and i>=2 else B
        a.box(x,343-h,62,h,BLUE if i<3 else [BLUE,MINT,ORANGE,ORANGE,MINT,BLUE][j],c,3,8)
        if i>0 or h>.6*v:a.label(x+31,321-h,v,21,c)
        a.label(x+31,366,j+1,19,L)
        if i==1 and j>0:a.arrow((x-29,310-h+32),(x,310-h+12),G,3,local(t,j-1,5),10)
    a.line((51,344),(575,344),L,2)
    if i>=3:
        for j in range(3):
            a.line((99+j*82,343-.76*values[j]),(99+(5-j)*82,343-.76*values[5-j]),[B,G,Y][j],2,local(t,j,3) if i==3 else 1)
        a.badge(165,69,'450 × 3' if i<5 else '1 350 ₽',G,D2,27)

def discount(a,i,t):
    x=62;w=515
    a.label(64,66,'До скидки',23,L,'l');a.label(575,66,'3 000 ₽' if i>=3 else '100%',25,W,'r')
    for j in range(10):
        c=B if j<8 else Y if i>=1 else B
        a.box(x+j*w/10,95,w/10-4,56,BLUE if c==B else ORANGE,c,2,5)
    a.label(64,200,'После скидки',23,L,'l');a.label(575,200,'2 400 ₽',25,W,'r')
    limit=10-2*t if i==0 else 8
    for j in range(10):
        width=clamp(limit-j)*(w/10-4)
        if width>0:a.box(x+j*w/10,229,width,56,MINT if i>=2 and j==0 else BLUE,G if i>=2 and j==0 else B,2,5)
    if i in (1,2,3):
        q=x+w*.8;a.dashed((q,93),(q,316),Y,2,6);a.label(525,260,'20%',23,Y)
    if i==2:
        a.line((85,290),(85,337),G,3,t);a.label(141,354,'300 ₽',23,G)
    if i==3:a.badge(315,352,'2 400 ₽ + 600 ₽',G)
    if i>=4:
        r=1.6*t if i==4 else 1.6+.4*t
        a.box(x+w*.8,229,r*w/10-3,56,ORANGE,Y,2,5)
        a.label(323,338,'+ 480 ₽' if i==4 else '+ 600 ₽',24,Y)

def diagram(slug,i,t):
    a=Art();globals()[slug](a,i,t);return a

def mixture(a,i,t):
    # Constant mass of solute; lengths proportional to mass, not to liquid volume.
    m=[200,200,300,300,300,600]
    now=lerp(m[max(i-1,0)],m[i],t)
    a.label(48,50,'Масса раствора',23,L,'l')
    a.label(590,50,str(int(round(now)))+' г',27,W,'r')
    width=now*.9
    a.box(50,102,540,95,D2,DIM,1,7)
    a.box(50,102,width,95,BLUE,B,3,7)
    a.box(50,102,27,95,ORANGE,Y,3,7)
    a.dashed((50+width,95),(50+width,234),G,2,7)
    for n in (0,200,400,600):
        px=50+n*.9;a.line((px,197),(px,209),L,2)
        a.label(px,229,n,20,L)
    a.line((64,172),(64,281),Y,2,t if i==1 else 1);a.line((64,281),(115,281),Y,2)
    a.label(124,281,'соль  ·  15%' if i==0 else 'соль  ·  30 г',24,Y,'l')
    labels=['15 г на 100 г','30 г соли + 170 г воды','+ 100 г воды','30 из 300  ·  10%','5% от какой массы?','30 из 600  ·  5%']
    if i!=0 or t>.5:a.badge(319,351,labels[i],G,D2,25)

def slope(a,i,t):
    p=graph(a,(87,330),(45,60),(-.8,11.4),(-.5,5),(2,4,6,8,10),(1,2,3,4))
    A=p(2,1);E=p(8,4);b=p(8,1)
    fn(a,p,lambda x:x*.5,-.35,9.7,B,t if not i else 1)
    if i in (0,1,2,3):
        if i>=1:a.arrow(A,b,G,4,t if i==1 else 1,13);a.label(312,294,'+6',23,G)
        if i>=2:a.arrow(b,E,Y,4,t if i==2 else 1,13);a.label(481,180,'+3',23,Y)
    else:
        a.arrow(E,b,Y,4,clamp(t*2) if i==4 else 1,13);a.label(481,180,'−3',23,Y)
        a.arrow(b,A,G,4,clamp(2*t-1) if i==4 else 1,13);a.label(312,294,'−6',23,G)
    for name,q in [('A',A),('B',E)]:
        a.dot(q,W,7);a.label(q[0]-18,q[1]-25,name,23,W)
    if i==3 or i==5:a.badge(224,74,'k = 0,5',G,D2,24)

def tank(a,i,t):
    if i<=2:
        def p(x,y,z):return 270+65*x-52*y,244+10*x+23*y-40*z
        panels=lambda w:[p(0,0,w),p(4,0,w),p(4,3,w),p(0,3,w)]
        a.poly(panels(0),BLUE,B)
        for q in range(1,4):a.line(p(q,0,0),p(q,3,0),B,2)
        for q in range(1,3):a.line(p(0,q,0),p(4,q,0),B,2)
        for x,y in [(0,0),(0,3),(4,3),(4,0)]:a.line(p(x,y,0),p(x,y,5),DIM,2)
        r=(0,t,1+4*t)[i]
        if i>0 and r>.02:
            a.poly([p(0,3,0),p(4,3,0),p(4,3,r),p(0,3,r)],BLUE,B)
            a.poly([p(4,0,0),p(4,3,0),p(4,3,r),p(4,0,r)],'#233F69',B)
            a.poly(panels(r),MINT,G)
            for q in range(1,int(r)+1):
                a.polyline([p(0,3,q),p(4,3,q),p(4,0,q)],B,2)
            a.label(309,301-40*r,'12 дм²',23,G)
        a.polyline(panels(5)+[p(0,0,5)],L,2.4,t if i==0 else 1)
        a.label(242,366,'4 дм',22,W);a.label(499,341,'3 дм',22,W);a.label(69,210,'5 дм',22,W)
    else:
        unit=25;cx,cy=320,205
        boxes=[(-2,-1.5,4,3,'12',MINT,G),(-2,-6.5,4,5,'20',BLUE,B),(-2,1.5,4,5,'20',BLUE,B),(-7,-1.5,5,3,'15',ORANGE,Y),(2,-1.5,5,3,'15',ORANGE,Y)]
        for j,(x,y,w,h,tile,c,edge) in enumerate(boxes):
            if i==3 and j>0 and t<j/5:continue
            filled=(i>=4 and j>0 and (t>j/5 or i==5)) or (i==5 and j==0 and t>.3)
            a.box(cx+x*unit,cy+y*unit,w*unit,h*unit,c if filled else D2,edge if filled or i==3 else DIM,3,1)
            if filled:a.label(cx+(x+w/2)*unit,cy+(y+h/2)*unit,tile,27,edge)
        a.label(320,25,'4',18,L);a.label(514,205,'3',21,L);a.label(392,103,'5',21,L)
        if i==5:a.badge(520,329,'82 дм²',G,D2,24)

def tariffs(a,i,t):
    p=graph(a,(97,348),(13.65,.62),(-1.6,37.5),(-40,525),[10,20,30],[120,280,420],False)
    a.label(93,20,'₽',20,L);a.label(588,369,'км',20,L)
    cost=lambda x:120+8*x;costb=lambda x:14*x
    fn(a,p,cost,0,35,B,t if i==0 else 1)
    a.label(591,99,'А',23,B)
    if i>=1:fn(a,p,costb,0,35,G,t if i==1 else 1);a.label(592,44,'Б',23,G)
    if i==1:a.dot(p(0,120),B,8);a.dot(p(0,0),G,8)
    if i>=2:
        x=15*t if i==2 else lerp(15,20,t) if i==3 else lerp(20,30,t) if i==4 else 30
        l=p(x,cost(x));q=p(x,costb(x))
        a.dashed(q,p(x,0),DIM,2,7);a.line(l,q,Y,4)
        a.dot(l,B,8);a.dot(q,G,8)
        if i==3 and t>.95:a.dot(q,Y,9);a.badge(255,73,'20 км  ·  280 ₽',Y,D2,23)
        if i==5:
            a.label(460,72,'420',24,G)
            a.label(485,158,'360',24,B)
            a.badge(254,79,'Разница 60 ₽',Y,D2,23)

def volume(a,i,t):
    ext=[(1,1,1),(2,1,1),(2,2,1),(2,2,2),(2,2,1),(2,2,.25)]
    X,Y0,Z=between(ext[max(i-1,0)],ext[i],t)
    def p(x,y,z):return 320+100*(x-X/2)-90*(y-Y0/2),208+36*(x-X/2)+37*(y-Y0/2)-101*(z-Z/2)
    for z in range(math.ceil(Z)):
        for y in range(math.ceil(Y0)):
            for x in range(math.ceil(X)):
                h=min(z+1,Z);b=min(y+1,Y0);u=min(x+1,X)
                emph=(i==1 and x==1) or (i==2 and y==1) or (i==3 and z==1) or i==5
                co=G if emph else B
                a.poly([p(x,b,z),p(u,b,z),p(u,b,h),p(x,b,h)],MINT if emph else BLUE,co,2)
                a.poly([p(u,y,z),p(u,b,z),p(u,b,h),p(u,y,h)],'#1B3A43' if emph else '#172F56',co,2)
                a.poly([p(x,y,h),p(u,y,h),p(u,b,h),p(x,b,h)],'#316D70' if emph else '#416899',co,2)
    a.label(327,17,['1 куб','Длина × 2','Ширина × 2','Высота × 2','Какой высоты?','Высота × 0,25'][i],21,L)
    if t>.35:a.badge(549,356,['1','2','4','8','?','1'][i],Y,D2,29)

def speed(a,i,t):
    for j in range(2):
        x1,x2=(74,555) if j==0 else (555,74);y=(117,255)[j]
        end=between((x1,y),(x2,y),.5 if i==5 and j==1 else 1)
        r=1
        if i==0:r=t*.5 if j==1 else t
        if i==1 and j==0:r=t
        if i==1 and j==1:r=0
        if i==2 and j==1:r=t
        if i==5:r=t
        c=G if j==0 else Y
        a.line((x1,y),(x2,y),DIM,3)
        a.dot((x1,y),D,7,DIM,3);a.dot((x2,y),D,7,DIM,3)
        if i!=0 or j!=1:a.arrow((x1,y),end,c,5,r,16)
        else:a.arrow((x1,y),end,c,5,t,16)
        a.label(72,y-52,'Туда' if j==0 else 'Обратно',22,L,'l')
        a.label(557,y-52,'60 км/ч' if j==0 else '30 км/ч',23,c,'r')
        if i!=0 and (i>=2 or j==0):
            a.label(316 if i!=5 or j!=1 else 435,y+32,'30 км' if i==5 and j else '60 км',22,c)
    if i>=3:
        for j in range(2 if i==5 else 3):
            x=92+155*j
            if i!=3 or t>j/3:
                a.box(x,325,146,48,MINT if j==0 else ORANGE,None,r=8)
                a.label(x+73,349,'1 ч',23,G if j==0 else Y)

def digits(a,i,t):
    if i==0:
        a.box(162,96,123,144,BLUE,B);a.box(348,96,123,144,MINT,G)
        a.label(224,167,'a',53,B);a.label(410,167,'b',53,G);a.label(318,299,'a + b = 11',30,L)
        return
    for j in range(8):
        x,y=88+(j%4)*120,75+(j//4)*114;v=29+9*j
        if i==1:
            if t<j/8:continue
            text=str(j+2)+'_'
        else:text=str(v) if i>2 or t>=j/8 else str(j+2)+'_'
        even=v%2==0;good=v%4==0
        hidden=not even and i>=3 and (i>3 or t>=j/8)
        high=good and ((i==4 and v==56) or (i==5 and t>.26))
        if i==5 and good and v==56:high=True
        a.box(x,y,105,93,MINT if high else D2 if hidden else BLUE,G if high else DIM if hidden else B,2,12)
        a.label(x+52,y+46,text,36,G if high else DIM if hidden else W)
        if hidden:a.line((x+19,y+73),(x+84,y+17),R,3)
        if i==5 and t>.7 and even and not good:a.line((x+19,y+73),(x+84,y+17),R,3)
    a.label(320,348,['','Десятки: от 2 до 9','Сумма цифр = 11','Проверяем чётность','56 = 4 · 14','92 = 4 · 23'][i],25,L)

def packs(a,i,t):
    count=26 if i<=3 else 24
    for j in range(30):
        x=150+j%6*56;y=44+j//6*63
        on=(j<count and i==0 and t>j/count) or (j<24 and i==1 and t>j/24) or (i>=2 and j<24) or (j>=24 and j<count and ((i==2 and t>.25) or i==3))
        spare=j>=count and i in (2,3) and (i==3 or t>.25)
        if j>=count and not spare:continue
        a.box(x,y,47,47,BLUE if on else ORANGE if spare else D2,B if on else Y if spare else DIM,2,6)
        if on:a.dot((x+23,y+23),G,4,G)
        if spare:a.label(x+23,y+23,'+',22,Y)
        if j%6==0 and (i>=1):
            a.label(114,y+22,j//6+1,19,L)
        if j%6==5 and on and i>=1 and (i<5 or t>=j/24):
            a.label(524,y+22,j+1,21,G)
    if i==1:a.label(352,318,'Не хватает двух',21,Y)
    if i>=4:a.badge(320,333,'Остаток?' if i==4 else 'Остаток 0',G)

def absolute(a,i,t):
    if i<3:
        a.arrow((47,254),(599,254),L,2)
        for k in range(-4,5):
            x=320+k*62;a.line((x,247),(x,261),L,1.8);a.label(x,286,str(k).replace('-','−'),19,L)
        a.dot((134,254),Y,8)
        if i==0:
            a.arrow((319,207),(134,207),Y,4,t,13);a.label(225,174,'3',25,Y);a.badge(320,82,'x = −3',Y,D2,28)
        if i==1:
            a.dot((506,254),G,8)
            a.arrow((134,237),(302,115),Y,3,t);a.arrow((506,237),(338,115),G,3,t)
            a.badge(320,87,'9',W,D2,31)
            a.label(133,181,'(−3)²',24,Y);a.label(517,181,'3²',24,G)
        if i==2:
            a.arrow((320,207),(506,207),G,4,t,13);a.label(413,174,'3',25,G);a.badge(320,82,'√9 = 3',G,D2,28)
            a.dot((506,254),G,8)
        return
    p=graph(a,(240,325),(58,45),(-3.3,6.15),(-1.1,6.1),[-2,1,2,4,5],[1,3,5])
    k=0 if i==3 else 2*t if i==4 else 2
    a.line(p(k,0),p(k+min(5.4,6-k),min(5.4,6-k)),B,5,t if i==3 else 1)
    leftlimit=min(3+k,5.4)
    a.line(p(k,0),p(k-leftlimit,leftlimit),Y,5,t if i==3 else 1)
    a.dot(p(k,0),W,7)
    if i==3:a.label(352,89,'y = ∣x∣',27,W)
    if i==4:a.badge(406,69,'y = ∣x − 2∣',W,D2,23)
    if i==5:
        a.dashed(p(1,0),p(1,1),G,3,6,t);a.dot(p(1,1),G,8)
        a.badge(115,89,'y = 2 − x',Y,D2,23)
        a.badge(450,136,'(1; 1)',G,D2,23)

def power(a,i,t):
    if i<=1:
        a.label(320,64,'4ˣ = (2²)ˣ',32,W)
        a.arrow((320,98),(320,144),Y,3,t if i==0 else 1,13)
        a.badge(320,180,'(2ˣ)²',G,MINT,37)
        if i==1:
            a.arrow((320,231),(320,275),Y,3,t,13);a.badge(320,320,'t²',Y,ORANGE,36)
            a.label(486,180,'2ˣ = t',24,L)
    elif i in (2,3):
        p=graph(a,(105,224),(85,45),(-.66,5.86),(-3.3,4.35),[1,2,3,4],[-2,2],False)
        fn(a,p,lambda v:v*v-5*v+4,.08,4.92,B,t if i==2 else 1)
        a.label(586,247,'t',22,L)
        a.label(330,40,'t² − 5t + 4',22,W)
        if i==3:
            for j,x in enumerate((1,4)):
                if t>=j*.4:a.dot(p(x,0),G,9);a.arc(p(x,0),12,0,2*pi,G,2,local(t,j,2))
    else:
        p=graph(a,(245,337),(107,54),(-1.7,3.35),(-.66,5.5),[-1,1,2,3],[1,4])
        fn(a,p,lambda x:2**x,-1.7,2.4,B)
        for j,h in enumerate((1,4)):
            x=2*j;u=local(t,j,2) if i==4 else 1
            a.line(p(0,h),p(3.2,h),G if j else Y,3,u)
            if u>.6:a.dot(p(x,h),G if j else Y,8)
            if i==5:a.dashed(p(x,h),p(x,0),G if j else Y,2,6,t)
        if i==5:a.label(242,362,'0',18,Y)
        a.badge(130,87,'y = 2ˣ',B,D2,24)

def tangent(a,i,t):
    p=graph(a,(182,297),(134,51),(-1,3.06),(-1.63,5.2),[1,2],[1,4])
    fn(a,p,lambda x:x*x,-.95,2.23,B,t if i==0 else 1)
    A=p(1,1)
    if i==0:
        a.dot(A,Y,8);a.badge(255,131,'A(1; 1)',Y)
        return
    h=[1,1,lerp(1,.5,t),.5,lerp(.5,0,t),0][i]
    E=p(1+h,(1+h)**2);U=p(1+h,1)
    k=2+h;b=1+h
    low=max(-.9,(-1.37+b)/k);high=min(3.01,(4.95+b)/k)
    a.line(p(low,k*low-b),p(high,k*high-b),G,4,t if i==1 else 1)
    a.dot(A,Y,8);a.label(302,216,'A',22,Y)
    if i<5 and h>.05:
        a.dot(E,G,8);a.dashed(A,U,G,2,6);a.dashed(U,E,G,2,6)
        if h>.24:
            a.label(E[0]+39,E[1]+13,'B',22,G)
            a.label((A[0]+U[0])/2,A[1]+24,'h' if i==3 else num(h,2),19,G)
    if i<5:a.badge(266,60,('k ≈ ' if i in (2,4) and .00001<t<.99999 else 'k = ')+num(k,2),G,D2,21)
    if i==5:
        a.arrow(A,p(2,1),Y,3,clamp(t*2),12);a.arrow(p(2,1),p(2,3),Y,3,clamp(t*2-1),12)
        a.label(384,266,'+1',20,Y);a.label(480,195,'+2',20,Y)
        a.badge(293,62,'y = 2x − 1',G,D2,23)

def integral(a,i,t):
    p=graph(a,(87,226),(74,55),(-.56,6.94),(-2.7,3.74),[2,4,5,6],[-2,3],False)
    a.label(128,26,'f(x)',20,L);a.label(608,251,'x',21,L)
    pos=[p(0,0),p(2,3),p(4,0)];neg=[p(4,0),p(5,-2),p(6,0)]
    if i>=1:
        h=t if i==1 else 1;a.poly([p(0,0),p(2,3*h),p(4,0)],MINT,None)
    if i>=3:
        h=t if i==3 else 1;a.poly([p(4,0),p(5,-2*h),p(6,0)],ORANGE,None)
    a.polyline(pos+neg[1:],W,4,t if i==0 else 1)
    a.dashed(p(2,0),p(2,3),G if i>=1 else DIM,2,7)
    a.dashed(p(5,0),p(5,-2),Y if i>=3 else DIM,2,7)
    if i>=2:a.badge(267,182,'+6',G,D2,25)
    if i>=4:a.badge(458,269,'−2',Y,D2,23)
    a.badge(461,78,'F(0) = 5' if i!=5 else 'F(6) = 9',G,D2,24)

def tree(a,i,t):
    if i==0:
        for j in range(5):
            a.dot((130+j*94,174),B if j<3 else R,35*local(t,j,5),W,2)
        a.label(320,281,'Два шара. Два разных цвета.',25,W)
        return
    a.label(74,38,'Старт',20,L);a.label(287,38,'1-й шар',20,L);a.label(497,38,'2-й шар',20,L)
    s=(73,218);a.dot(s,D2,23,L,3)
    for j in range(2):
        zone=(287,125+177*j)
        a.line(s,zone,L,3,local(t,j,2) if i==1 else 1)
        a.dot(zone,B if j==0 else R,18,D)
        a.badge(165,154 if j==0 else 273,'3/5' if j==0 else '2/5',B if j==0 else R,D,22)
        if i<j+2:continue
        for k in range(2):
            end=(502,zone[1]+(-41 if k==0 else 41))
            hit=(k!=j) if i!=5 else k==j
            if i==5 and t<.24:hit=k!=j
            a.line(zone,end,G if hit else DIM,4 if hit else 2,t if i==j+2 else 1)
            a.badge(392,zone[1]+(-27 if k==0 else 29),[['2/4','2/4'],['3/4','1/4']][j][k],G if hit else L,D,19)
            a.dot(end,B if k==0 else R,16,G if hit else D,3)
            if hit:a.label(567,end[1],['3/10','3/10'][j] if j!=k else ['3/10','1/10'][j],22,G)
    a.dot(s,D2,17,L,2)
    a.dot((287,125),B,18,D)
    a.dot((287,302),R,18,D)

def parameter(a,i,t):
    p=graph(a,(229,252),(81,43),(-2,4.31),(-2.9,5.09),[-1,1,3],[-1,3])
    fn(a,p,lambda x:(x-1)**2-1,-1.43,3.43,B,t if i==0 else 1)
    V=p(1,-1)
    if i==1:
        a.dashed(p(1,0),V,Y,2,5,t);a.dashed(p(0,-1),V,Y,2,5,t)
        a.dot(V,Y,8);a.badge(450,336,'(1; −1)',Y,D2,23)
    if i>=2:
        # The equality and worked example open on the exact value; motion is a highlighted point,
        # not a misleading intermediate value while the final equation is already visible.
        h=lerp(-2.45,-1.6,t) if i==2 else -1 if i==3 else lerp(-.92,2,t) if i==4 else 3
        a.line(p(-1.94,h),p(4.04,h),G,3)
        if h>=-1:
            for x in (1-sqrt(h+1),1+sqrt(h+1)):
                a.dot(p(x,h),Y,8)
                if i==5:a.dashed(p(x,h),p(x,0),Y,2,6,t)
            if i==3:a.arc(V,19,0,2*pi,G,3,t)
        a.badge(323,64,'a = '+num(h,2),G,D2,23)

def trig(a,i,t):
    C=(219,197);r=140
    def p(v):return (C[0]+r*cos(v),C[1]-r*sin(v))
    a.arc(C,r,0,2*pi,B,3,t if i==0 else 1)
    a.arrow((42,197),(405,197),L,2)
    a.arrow((219,361),(219,21),L,2)
    a.line((61,127),(386,127),G,3,t if i==0 else 1)
    a.label(399,112,'½',22,G)
    if i>=1:
        for j,u in enumerate((pi/6,5*pi/6)):
            a.line(C,p(u),Y,3,local(t,j,2) if i==1 else 1)
            a.dot(p(u),Y,8)
        if i==2:
            a.arc(C,112,0,-2*pi,G,4,t);a.dot(p(t*2*pi),G,7)
        if i==3:
            a.arc(C,112,0,-pi,G,4,t);a.dot(p(t*pi),G,7)
        if i==4:
            for k in [0,pi]:a.dot(p(k),R,8)
        for j,val in enumerate(('π/6','5π/6','13π/6','17π/6')):
            if (j>=2 and i<3) or (i==3 and j>=2 and t<(j-2.8)*.5):continue
            a.badge(517,89+j*72,val,Y if j<2 else G,D2,25)
    a.label(219,386,'sin x = 1/2',20,L)

def loan(a,i,t):
    # Identical width scale throughout: 1k = 4 px of bar length.
    x=84;unit=4
    def row(y,base,extra,label,c=G,pct=1):
        a.label(x,y-38,label,21,L,'l')
        a.box(x,y,base*unit,40,BLUE,B,2,5)
        if extra:a.box(x+base*unit,y,extra*unit*pct,40,ORANGE,Y,2,4)
        a.label(588,y+21,round(base+extra*pct),24,c,'r')
    row(81,100,10 if i>=1 else 0,'Начало первого года' if i==0 else 'Первый год · начисление',W,t if i==1 else 1)
    if i>=2:
        k=50+60*(1-t) if i==2 else 50
        row(212,k,5 if i>=3 else 0,'После платежа' if i==2 else 'Второй год · начисление',W,t if i==3 else 1)
    if i==0:
        a.badge(324,235,'Основной долг  ·  100',B,D2,25)
    if i==1:
        a.badge(324,235,'Проценты  ·  10',Y,D2,25)
    if i>=2:
        a.badge(301,339,['','','Остаток: 50','Проценты: 10 + 5','После платежа: 0','Переплата: 15'][i],Y if i in (3,5) else G,D2,23)
        if i==4 or i==5:a.line((86,228),(302,228),G,5,t if i==4 else 1)
