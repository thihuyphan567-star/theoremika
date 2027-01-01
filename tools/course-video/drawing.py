"""Small purpose-built 2D lesson animator. Coordinates in a 640 x 410 unit artboard."""
import os,math
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
from functools import lru_cache
from math import sin,cos,pi,sqrt,hypot
S=2
PAPER='#F8F8F5'; INK='#142342'; MUTED='#495C72'
W='#F8FBFF';D='#101F3D';D2='#1B3354';GRID='#263C5A';G='#62EDCF';Y='#FFD077';R='#FE986F';B='#80ADFF';P='#C7A4FF';L='#B5C9E9';DIM='#526C92';MINT='#244C50';BLUE='#244577';ORANGE='#644637'
COLOR={'oge':'#2949D9','base':'#02765E','profile':'#6440B5'}
THEME={'oge':'#E3E9FD','base':'#DBF2EA','profile':'#EFE7FF'}
EXAM={'oge':'ОГЭ','base':'ЕГЭ · БАЗА','profile':'ЕГЭ · ПРОФИЛЬ'}
FONTS=Path(os.environ.get('MANROPE_DIR','/usr/share/fonts/truetype/artifacts/manrope'))
MATH=Path(os.environ.get('DEJAVU_DIR','/usr/share/fonts/truetype/dejavu'))
@lru_cache(maxsize=240)
def font(size,bold=True,math=False):
    file=MATH/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf') if math else FONTS/('Manrope_700Bold.ttf' if bold else 'Manrope_400Regular.ttf')
    return ImageFont.truetype(str(file),round(size))
def mathfont(s):return any(c in str(s) for c in '∣ˣ′⇒↔∈⋅⃗⊥⊙△⊂⅓∘Δγθ∫αβ∠φΣ₄₅')
@lru_cache(maxsize=2400)
def glyph(s,size,col,bold=True,m=False):
    f=font(size,bold,m or mathfont(s));x,y,a,b=f.getbbox(s)
    im=Image.new('RGBA',(max(1,a-x+4),max(1,b-y+4)))
    ImageDraw.Draw(im).text((2-x,2-y),s,col,font=f)
    return im
def place(im,x,y,s,size,col=INK,bold=True,align='l',m=False,limit=None):
    s=str(s);t=glyph(s,size,col,bold,m)
    while limit and t.width>limit and size>15:
        size-=1;t=glyph(s,size,col,bold,m)
    if limit:assert t.width<=limit,(s,t.width,limit)
    x=round(x-({'l':0,'r':1,'c':.5}[align])*t.width);y=round(y-t.height/2)
    assert x>=-2 and y>=-2 and x+t.width<=im.width+2 and y+t.height<=im.height+2,(s,x,y,t.size,im.size)
    im.paste(t,(x,y),t)
    return t.width
def wrapped(im,x,y,s,width,size,col=INK,bold=False,lh=42):
    f=font(size,bold,mathfont(s)); lines=['']
    for word in s.split():
        trial=(lines[-1]+' '+word).lstrip()
        if f.getlength(trial)>width-3:lines.append(word)
        else:lines[-1]=trial
    for i,line in enumerate(lines):
        imdraw=ImageDraw.Draw(im)
        imdraw.text((x,y+lh*i),line,fill=col,anchor='ls',font=f)
    return len(lines)
def point(q):return tuple(round(S*x) for x in q)
def pts(ps):return [point(p) for p in ps]
def lerp(a,b,t):return a+(b-a)*t
def between(a,b,t):return tuple(lerp(x,y,t) for x,y in zip(a,b))
def clamp(t):return min(1,max(0,t))
def ease(t):t=clamp(t);return t*t*(3-2*t)
def local(t,k,n,ov=.25):return ease((t*(1+(n-1)*(1-ov))-k*(1-ov)))
@lru_cache(maxsize=4)
def panel():
    im=Image.new('RGB',(640*S,410*S),D);d=ImageDraw.Draw(im)
    for i in range(10,640,20):
        for j in range(10,410,20):d.ellipse((i*S-1,j*S-1,i*S+1,j*S+1),fill='#243856')
    return im
class Art:
    def __init__(self):
        self.im=panel().copy();self.d=ImageDraw.Draw(self.im);self.bounds=[]
    def line(self,a,b,col=L,w=3,t=1):
        if t<=0:return
        p,q=pts([a,between(a,b,min(1,t))]);self.d.line([p,q],col,max(1,round(w*S)))
    def polyline(self,ps,col=L,w=3,t=1):
        if t<=0:return
        n=(len(ps)-1)*clamp(t);k=int(n)
        pp=ps[:k+1]+([between(ps[k],ps[k+1],n-k)] if k<len(ps)-1 else [])
        self.d.line(pts(pp),col,max(1,round(w*S)),joint='curve')
    def poly(self,ps,col=BLUE,edge=B,w=3):
        self.d.polygon(pts(ps),fill=col)
        if edge:self.polyline(ps+[ps[0]],edge,w)
    def box(self,x,y,w,h,fill=D2,edge=None,lw=2,r=10):
        if w<1 or h<1:return
        self.d.rounded_rectangle((round(x*S),round(y*S),round((x+w)*S),round((y+h)*S)),round(min(r,w/2,h/2)*S),fill,edge,round(lw*S))
    def dot(self,p,col=G,r=6,edge=D,lw=2):
        x,y=p
        if r<=0:return
        self.d.ellipse(point((x-r,y-r))+point((x+r,y+r)),col,edge,round(lw*S))
    def label(self,x,y,s,size=24,c=W,align='c',bold=True,m=False):
        g=glyph(str(s),size*S,c,bold,m)
        rect=(x-{'c':.5,'l':0,'r':1}[align]*g.width/S,y-.5*g.height/S,g.width/S,g.height/S,str(s))
        self.bounds.append(rect);place(self.im,x*S,y*S,s,size*S,c,bold,align,m)
    def badge(self,x,y,s,c=W,fill=D2,size=23):
        w=glyph(str(s),size*S,c).width/S+26;h=size+17
        self.box(x-w/2,y-h/2,w,h,fill,r=10)
        self.label(x,y,s,size,c)
    def dashed(self,a,b,c=DIM,w=2,d=8,t=1):
        length=hypot(a[0]-b[0],a[1]-b[1])
        if length<1:return
        for n in range(0,round(length*t),2*d):
            self.line(between(a,b,n/length),between(a,b,min(t,(n+d)/length)),c,w)
    def arrow(self,a,b,c=L,w=3,t=1,tip=10):
        if t<.01:return
        self.line(a,b,c,w,t);c0=between(a,b,t);theta=math.atan2(b[1]-a[1],b[0]-a[0])
        self.poly([c0]+[(c0[0]-tip*cos(theta+z),c0[1]-tip*sin(theta+z)) for z in (-.48,.48)],c,None)
    def arc(self,C,r,a,b,c,w=5,t=1):
        self.polyline([(C[0]+r*cos(lerp(a,b,j/100)),C[1]+r*sin(lerp(a,b,j/100))) for j in range(101)],c,w,t)
    def finish(self):
        return self.im.resize((640,410),Image.Resampling.LANCZOS)
def graph(a,origin,units,xs,ys,xticks,yticks,letters=True):
    ox,oy=origin;dx,dy=units
    def p(x,y):return ox+x*dx,oy-y*dy
    for x in xticks:
        a.line(p(x,ys[0]),p(x,ys[1]),GRID,1.5)
        if x!=0:a.label(p(x,0)[0],oy+21,str(x).replace('-','−'),19,L)
    for y in yticks:
        a.line(p(xs[0],y),p(xs[1],y),GRID,1.5)
        if y!=0:a.label(ox-12,p(0,y)[1]-(13 if (origin in [(313,333),(258,282),(229,252)]) else 0),str(y).replace('-','−'),18,L,'r')
    a.arrow(p(xs[0],0),p(xs[1],0),L,2)
    a.arrow(p(0,ys[0]),p(0,ys[1]),L,2)
    if letters:
        a.label(p(xs[1],0)[0]-8,oy+23,'x',21,L)
        a.label(ox+20,p(0,ys[1])[1]+6,'y',21,L)
    return p
def fn(a,p,f,lo,hi,col=B,t=1,w=5):
    a.polyline([p(x,f(x)) for x in (lerp(lo,hi,j/160) for j in range(161))],col,w,t)
def num(x,prec=1):return ('%.*f'%(prec,x)).rstrip('0').rstrip('.').replace('.',',').replace('-','−')
@lru_cache(maxsize=1)
def mask():
    m=Image.new('L',(640*S,410*S),0);ImageDraw.Draw(m).rounded_rectangle((0,0,640*S-1,410*S-1),radius=S*25,fill=255)
    return m.resize((640,410),Image.Resampling.LANCZOS)
def board(film,i):
    stage=film.stages[i];accent=COLOR[film.course];lite=THEME[film.course]
    im=Image.new('RGB',(1280,720),PAPER);d=ImageDraw.Draw(im)
    d.rounded_rectangle((50,33,92,75),12,'#2949DC')
    d.polygon([(56,47),(81,40),(86,44),(86,49),(76,52),(76,65),(69,67),(69,54),(61,56),(61,52)],W)
    d.ellipse((79,57,86,64),fill='#FF9666')
    place(im,103,54,'Теоремика',27)
    d.line([(282,40),(282,69)],'#BAC4D2',2)
    place(im,306,54,EXAM[film.course],21,accent)
    place(im,1231,54,'0'+str(i+1)+' / 06',23,MUTED,True,'r')
    place(im,47,117,film.title,47,INK,limit=1170)
    for j in range(6):
        x=51+j*198;d.rounded_rectangle((x,160,x+186,166),3,accent if j<i else '#DDE2EC')
    d.rounded_rectangle((738,198,888,234),13,lite)
    place(im,813,216,['ВОПРОС','ШАГ 1','ШАГ 2','ШАГ 3','ТВОЙ ХОД','ПРОВЕРКА'][i],19,accent,True,'c')
    place(im,738,272,stage.title,36,INK,limit=497)
    d.rounded_rectangle((739,314,1230,407),18,lite)
    place(im,984,359,stage.equation,39,accent,True,'c',True,470)
    size=29
    while True:
        copy=im.copy();n=wrapped(copy,740,454,stage.note,490,size,INK,False,size+10)
        if n<=4:im=copy;break
        size-=1;assert size>=23,stage
    d=ImageDraw.Draw(im);d.line((50,628,1230,628),'#D6DEE8',2)
    if i==4:
        d.rounded_rectangle((51,655,60,679),2,accent);d.rounded_rectangle((67,655,76,679),2,accent)
        place(im,92,667,'Можно остановить видео и проверить себя',22,MUTED)
    elif i==5:
        place(im,49,667,'Следующий шаг: реши похожую задачу без подсказки',22,MUTED)
    else:
        place(im,49,667,'Дальше: '+film.stages[i+1].title,22,MUTED)
    return im
def frame(template,art,i,t):
    im=template.copy();im.paste(art,(51,195),mask());d=ImageDraw.Draw(im)
    x=51+198*i
    if t>0:d.rounded_rectangle((x,160,x+round(186*t),166),3,INK)
    return im
