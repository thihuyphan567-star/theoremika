import {icon} from './ui.js';

/** World coordinates, independent of camera, pointer precision and CSS pixels. */
type V=[number,number,number];
type XY=[number,number];
type Axis=0|1|2;
type Cut={vertices:V[];area:number;perimeter:number};
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:V,k:number):V=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=(a:V)=>Math.hypot(...a);
const unit=(a:V)=>mul(a,1/len(a));
const normal=unit([1,1,1]), ex=unit([1,-1,0]),ey=unit([1,1,-2]);
const sigma=(v:V)=>v[0]+v[1]+v[2];
const flat=(v:V):XY=>[dot(v,ex),dot(v,ey)];
const dist2=(a:XY,b:XY)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const corners:Record<string,V>={
  A:[0,0,0],B:[6,0,0],C:[6,6,0],D:[0,6,0],a:[0,0,6],b:[6,0,6],c:[6,6,6],d:[0,6,6]
};
const edges='AB BC CD AD ab bc cd ad Aa Bb Cc Dd'.split(' ');
const points:Record<string,V>={P:[6,3,0],Q:[3,6,0],R:[0,6,3],T:[0,9,0],S:[0,3,6],U:[3,0,6],V:[6,0,3]};
const faceDefs:[string,Axis,number,string][]=[
  ['ABCD',2,0,'Нижняя грань'],['abcd',2,6,'Верхняя грань'],
  ['ADda',0,0,'Левая грань'],['BCcb',0,6,'Правая грань'],
  ['ABba',1,0,'Передняя грань'],['DCcd',1,6,'Задняя грань']
];
const facts=faceDefs.map(([keys,axis,value,title])=>{
  const n:V=[0,0,0];n[axis]=value===0?-1:1;
  return {keys,axis,value,title,n,verts:keys.split('').map(k=>corners[k])};
});
function intersect(a:V,b:V,c:number):V{
  const k=(c-sigma(a))/(sigma(b)-sigma(a));return add(a,mul(sub(b,a),k));
}
/** Clip x+y+z=c against the twelve edges; a vertex shared by three edges occurs once. */
export function clipCube(c:number):Cut{
  const vertices:V[]=[];
  if(!Number.isFinite(c)||c<0||c>18)return {vertices,area:0,perimeter:0};
  for(const key of edges){
    const a=corners[key[0]],b=corners[key[1]],da=sigma(a)-c,db=sigma(b)-c;
    if(da*db>0)continue;
    const p=da===0?[...a] as V:db===0?[...b] as V:intersect(a,b,c);
    if(!vertices.some(q=>q.every((x,i)=>x===p[i])))vertices.push(p);
  }
  const theta=(v:V)=>Math.atan2(dot(v,ey),dot(v,ex));
  vertices.sort((a,b)=>theta(a)-theta(b));
  let double=0,perimeter=0;
  vertices.forEach((v,i)=>{
    const w=vertices[(i+1)%vertices.length],[x,y]=flat(v),[u,z]=flat(w);
    double+=x*z-y*u;perimeter+=len(sub(v,w));
  });
  return {vertices,area:Math.abs(double)/2,perimeter};
}
/** A cube face clipped to one of the two closed solids. */
function halfFace(v:V[],c:number,side:number){
  const out:V[]=[];
  v.forEach((a,i)=>{
    const b=v[(i+1)%v.length],da=sigma(a)-c,db=sigma(b)-c;
    if(da*side>=0)out.push(a);
    if(da*db<0)out.push(intersect(a,b,c));
  });
  return out;
}
const fmt=(x:number)=>String(Math.round(x*100)/100).replace('.',',');
const r=(x:number)=>Math.round(x*100)/100;
const xy=(p:XY)=>r(p[0])+','+r(p[1]);
const display=(key:string)=>key.replace(/[abcd]/g,t=>t.toUpperCase()+'₁');
function polygon(points:XY[],cls:string,other=''){
  return `<polygon points="${points.map(xy).join(' ')}" class="${cls}" ${other}/>`;
}
const line=(a:XY,b:XY,cls:string,more='')=>`<path class="${cls}" d="M${xy(a)}L${xy(b)}" ${more}/>`;
const dotAt=(p:XY,radius:number,cls:string)=>`<circle class="${cls}" cx="${r(p[0])}" cy="${r(p[1])}" r="${radius}"/>`;
const textAt=(p:XY,body:string,cls:string)=>`<text x="${r(p[0])}" y="${r(p[1])}" text-anchor="middle" dominant-baseline="central" class="${cls}">${body}</text>`;
const box=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

type Step='PQ'|'QR'|'T'|'S'|'U'|'V'|'VP';
type Action=Step|'PR';
type Pose='orbit'|'face'|'flat';
type State={
  free:boolean; moves:Action[]; undone:Action[]; pick:string; hint:boolean;
  yaw:number;pitch:number;pose:Pose; offset:number; gap:number;
  samples:number[]; labels:boolean; response:string; warning:boolean;
};
function fresh(free:boolean):State{
  return {free,moves:[],undone:[],pick:'',hint:false,yaw:free?116:142,pitch:free?24:23,
    pose:'orbit',offset:9,gap:0,samples:[],labels:true,response:'',warning:false};
}
const order:Step[]=['PQ','QR','T','S','U','V','VP'];
const next=(m:State)=>order.find(k=>!m.moves.includes(k));
const complete=(m:State)=>!next(m);
const visibleCut=(m:State)=>m.free||complete(m);
const constant=(m:State)=>m.free?m.offset:9;
const count=(m:State)=>m.moves.filter(k=>k!=='PR').length;
const records:Record<Action,string>={
  PQ:'PQ на основании',QR:'QR на задней грани',PR:'PR: вспомогательная диагональ',
  T:'T на продолжениях PQ и AD',S:'S на пересечении TR и A₁D₁',
  U:'SU параллельна PQ',V:'UV параллельна QR',VP:'VP замыкает контур'
};
const steps:Record<Step,{face:number;title:string;task:string;hint:string;tool:string;pair:[string,string]}> = {
  PQ:{face:0,title:'Начни с основания',task:'Выбери две точки сечения, которые лежат на нижней грани.',
    hint:'P лежит на BC, а Q на CD. Обе точки в плоскости ABCD. Соедини их.',tool:'Соединить',pair:['P','Q']},
  QR:{face:5,title:'Найди вторую сторону',task:'Какие две отмеченные точки принадлежат задней грани?',
    hint:'Рёбра CD и DD₁ лежат на одной грани. Выбери Q и R.',tool:'Соединить',pair:['Q','R']},
  T:{face:0,title:'Выйди за пределы куба',task:'Продли сторону сечения на основании и ребро AD за вершину D. Выбери обе прямые.',
    hint:'Выбери PQ и AD. Их продолжения пересекутся в точке T. Она вне куба, но всё ещё в плоскости сечения.',tool:'Продлить',pair:['PQ','AD']},
  S:{face:2,title:'Вернись на грань',task:'Проведи прямую через внешнюю точку и известную точку на ребре DD₁. Где она встретит верхнее ребро?',
    hint:'Соедини T и R. Продолжение TR пересекает A₁D₁ в точке S. В контур войдёт только отрезок RS.',tool:'Провести прямую',pair:['T','R']},
  U:{face:1,title:'Перенеси направление',task:'Выбери точку на верхней грани и отрезок сечения на противоположной грани. Следы на этих гранях параллельны.',
    hint:'Верхняя грань параллельна нижней. Через S проведи прямую параллельно PQ. На ребре A₁B₁ появится U.',tool:'Параллельная',pair:['S','PQ']},
  V:{face:4,title:'Применяй то же свойство',task:'Построй след на передней грани. Выбери здесь точку, а на задней грани отрезок, задающий направление.',
    hint:'Через U проведи прямую параллельно QR. Точка V окажется на ребре BB₁.',tool:'Параллельная',pair:['U','QR']},
  VP:{face:3,title:'Замкни контур',task:'Найди две точки сечения на правой грани и соедини их.',
    hint:'P и V лежат на одной грани BCC₁B₁. Ребро сечения VP замыкает шестиугольник.',tool:'Соединить',pair:['V','P']}
};
function choices(m:State):string[]{
  switch(next(m)){
    case 'PQ':case 'QR':return ['P','Q','R'];
    case 'T':return ['PQ','QR','AD','BC','CD'];
    case 'S':return ['P','Q','R','T'];
    case 'U':return ['R','S','PQ','QR','RS'];
    case 'V':return ['S','U','PQ','QR','RS','SU'];
    case 'VP':return ['P','Q','R','S','U','V'];
    default:return [];
  }
}
function select(m:State,k:string){
  const step=next(m);
  if(!step||m.free||!choices(m).includes(k))return;
  m.warning=false;m.response='';
  if(m.pick===k){m.pick='';return}
  if(!m.pick){m.pick=k;return}
  const a=m.pick;m.pick='';
  const pair=(x:string,y:string)=>a===x&&k===y||a===y&&k===x;
  let move:Action|undefined;
  if((step==='PQ'||step==='QR')&&pair('P','Q'))move='PQ';
  else if((step==='PQ'||step==='QR')&&pair('Q','R'))move='QR';
  else if(pair('P','R'))move='PR';
  else if(pair(...steps[step].pair))move=step;
  if(move&&!m.moves.includes(move)){
    m.moves.push(move);m.undone=[];m.hint=false;
    m.response=move==='PR'?'PR проходит внутри куба. Это диагональ сечения, а не сторона: у P и R нет общей грани.':
      move==='T'?'T лежит за D на расстоянии 3. Через неё можно продолжить построение.':
      move==='S'?'RS на грани, а RT за её пределами. В контур входит только RS.':
      move==='QR'&&step==='PQ'?'QR уже есть на задней грани. Теперь найди отрезок на основании.':records[move]+'.';
    if(complete(m))m.pose='orbit';
  } else {
    m.warning=true;
    m.response=move?'Эта линия уже построена. Попробуй другую пару.':
      step==='T'?'Нужна точка за D на прямой AD в плоскости основания. Попробуй другую пару.':
      step==='S'?'Чтобы найти пересечение с верхним ребром, обе точки должны лежать в плоскости левой грани.':
      step==='U'||step==='V'?'Нужны точка на выбранной грани и отрезок на параллельной ей грани.':
      'Эта пара не замыкает разрез по правой грани. Посмотри, где у контура свободные концы.';
  }
}

type Draw=(v:V)=>XY;
function projection(m:State,w:number,h:number){
  const face=m.pose==='face'&&!visibleCut(m)?facts[steps[next(m)!].face]:null;
  const yaw=m.yaw*Math.PI/180,alt=m.pitch*Math.PI/180;
  const view:V=[Math.sin(yaw)*Math.cos(alt),-Math.cos(yaw)*Math.cos(alt),Math.sin(alt)];
  const right:V=[Math.cos(yaw),Math.sin(yaw),0];
  const up:V=[-Math.sin(yaw)*Math.sin(alt),Math.cos(yaw)*Math.sin(alt),Math.cos(alt)];
  const project=(v:V):XY=>face?
    (face.axis===2?[v[0],-v[1]]:face.axis===0?[v[1],-v[2]]:[v[0],-v[2]])
    :[dot(v,right),-dot(v,up)];
  const include=(p:V)=>!face||p[face.axis]===face.value;
  const showingT=!visibleCut(m)&&m.moves.includes('T');
  const pts=Object.values(corners).filter(include);
  if(showingT&&include(points.T))pts.push(points.T);
  const vectors=m.gap>0?pts.flatMap(v=>[add(v,mul(normal,m.gap)),sub(v,mul(normal,m.gap))]):pts;
  const all=vectors.map(project);
  const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
  const x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys);
  const pad=m.gap>0?24:w<430?38:46;
  const scale=Math.min((w-2*pad)/(x2-x1),(h-2*pad)/(y2-y1));
  const map:Draw=v=>{
    const [x,y]=project(v);
    return [w/2+scale*(x-(x2+x1)/2),h/2+scale*(y-(y2+y1)/2)];
  };
  return {map,view,face,include};
}

function cutName(c:number){
  return c===0||c===18?'Точка':c<=6||c>=12?'Треугольник':c===9?'Правильный шестиугольник':'Шестиугольник';
}
function cutPaint(ps:XY[]){
  if(ps.length<3)return ps.length?dotAt(ps[0],6,'gs-spot'):'';
  return polygon(ps,'gs-cut')+polygon(ps,'gs-stripes');
}
function splitSolid(m:State,cut:Cut,map:Draw,view:V){
  const far=dot(normal,view)>0?-1:1;
  const part=(side:number)=>{
    const offset=mul(normal,m.gap*side);
    const pos=(v:V)=>map(add(v,offset));
    const planes=facts.map(f=>({vertices:halfFace(f.verts,constant(m),side),lit:dot(f.n,view),axis:f.axis}));
    const faces=(front:boolean)=>planes.filter(p=>p.vertices.length>=3&&(p.lit>0)===front)
      .map(p=>polygon(p.vertices.map(pos),front?'gs-solid gs-wall'+p.axis:'gs-hidden')).join('');
    const cap=cut.vertices.map(pos);
    return faces(false)+(side===far?cutPaint(cap):polygon(cap,'gs-cut gs-rear'))+faces(true);
  };
  return part(far)+part(-far);
}

function silhouette(c:number,width:number,height:number,mini=false){
  const cut=clipCube(c),v=cut.vertices;
  const s=Math.min(width-(mini?5:95),height-(mini?5:92))/(6*Math.sqrt(8/3));
  const map:Draw=p=>[width/2+dot(p,ex)*s,height/2+dot(p,ey)*s];
  const center:XY=[width/2,height/2],pts=v.map(map);
  if(mini)return v.length>1?polygon(pts,'gs-mini-cut'):dotAt(center,2,'gs-spot');
  if(v.length===1)return dotAt(center,7,'gs-spot')+textAt([center[0],center[1]+28],c===0?'A':'C₁','gs-letter');
  let art=dotAt(center,dist2(center,pts[0]),'gs-circle')+cutPaint(pts);
  const lengths=pts.map((p,i)=>len(sub(v[i],v[(i+1)%v.length])));
  const outside=(a:XY,pixels:number):XY=>{
    const k=1+pixels/Math.max(1,dist2(center,a));
    return [center[0]+k*(a[0]-center[0]),center[1]+k*(a[1]-center[1])];
  };
  if(dist2(center,pts[0])>38){
    pts.forEach((v,i)=>{
      art+=line(center,v,'gs-guide');
      art+=dotAt(v,4,'gs-spot');
      if(c===9){
        const id=Object.keys(points).find(k=>dist2(map(points[k]),v)<.001&&k!=='T');
        art+=textAt(outside(v,20),id||'','gs-letter');
      }
      if(i<2&&(i===0||Math.abs(lengths[0]-lengths[1])>.001)&&dist2(pts[i],pts[i+1])>48){
        const mid:XY=[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2];
        art+=textAt(outside(mid,21),c===9?'3√2':fmt(lengths[i]),'gs-measure');
      }
    });
  }
  return art;
}

const definitions=`<defs>
  <linearGradient id="gs-glass" x1="0%" y1="0%" x2="95%" y2="100%"><stop class="gs-light"/><stop offset="1" class="gs-shade"/></linearGradient>
  <linearGradient id="gs-slice" x1="0%" y1="0%" x2="40%" y2="100%"><stop class="gs-yellow"/><stop offset="1" class="gs-red"/></linearGradient>
  <pattern id="gs-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V8" class="gs-stripe"/></pattern>
</defs>`;
function scene(m:State,w:number,h:number){
  if(m.pose==='flat')return definitions+silhouette(constant(m),w,h);
  const {map,view,face,include}=projection(m,w,h);
  const cut=clipCube(constant(m)),finished=visibleCut(m);
  if(finished&&m.gap>0&&cut.vertices.length>=3)return definitions+splitSolid(m,cut,map,view);
  const tokens=finished?[]:choices(m);
  const faceVisible=(key:string)=>!!face||facts.some(f=>f.keys.includes(key[0])&&f.keys.includes(key[1])&&dot(f.n,view)>0);
  const segment=(a:V,b:V,key:string,cls:string)=>{
    if(!include(a)||!include(b))return '';
    const p=map(a),q=map(b);
    const pick=tokens.includes(key);
    const tag=pick?` data-gs-pick="${key}"`:'';
    return `<g${tag}>${line(p,q,cls+(m.pick===key?' gs-mark':'')+(m.hint&&next(m)&&steps[next(m)!].pair.includes(key)?' gs-lit':''))}${pick?line(p,q,'gs-hotline'):''}</g>`;
  };
  let art=definitions;
  const wire=(visible:boolean)=>edges.filter(k=>faceVisible(k)===visible).map(k=>
    segment(corners[k[0]],corners[k[1]],k,visible?'gs-edge':'gs-edge gs-back')).join('');
  art+=wire(false);
  if(finished)art+=cutPaint(cut.vertices.map(map));
  for(const f of facts){
    if(face?f===face:dot(f.n,view)>0)art+=polygon(f.verts.map(map),'gs-plane gs-wall'+f.axis+(finished?' gs-clear':''));
  }
  art+=wire(true);

  const placed:{name:string;position:XY;special:boolean}[]=[];
  if(m.labels)for(const [k,v] of Object.entries(corners)){
    if(include(v))placed.push({name:k,position:map(v),special:false});
  }
  if(!finished){
    const traces:[Action,string][]=[['PQ','PQ'],['QR','QR'],['S','RS'],['U','SU'],['V','UV']];
    if(m.moves.includes('PR'))art+=segment(points.P,points.R,'PR','gs-guide');
    if(m.moves.includes('T')){
      art+=segment(corners.D,points.T,'DT','gs-trace')+segment(points.Q,points.T,'QT','gs-trace');
    }
    if(m.moves.includes('S'))art+=segment(points.T,points.R,'TR','gs-trace');
    for(const [done,key] of traces)if(m.moves.includes(done)){
      art+=segment(points[key[0]],points[key[1]],key,'gs-stroke');
    }
  }else if(!m.free){
    for(const k of ['PQ','QR','RS','SU','UV','VP'])art+=segment(points[k[0]],points[k[1]],k,'gs-contour');
  }
  const names=!finished?['P','Q','R',...['T','S','U','V'].filter(k=>m.moves.includes(k as Action))]
    :!m.free?['P','Q','R','S','U','V']:[];
  for(const name of names)if(include(points[name]))placed.push({name,position:map(points[name]),special:true});
  if(m.free)for(const p of cut.vertices)art+=dotAt(map(p),5,'gs-spot');
  // Labels sit off their points and avoid each other, even after turning the cube.
  const occupied=placed.map(p=>p.position),labels:XY[]=[];
  const strokes=[...edges.map(k=>[corners[k[0]],corners[k[1]]]),
    ...(!finished&&m.moves.includes('T')?[[points.Q,points.T],[corners.D,points.T]]:[])]
    .filter(([a,b])=>include(a)&&include(b)).map(([a,b])=>[map(a),map(b)]);
  const nearSegment=(p:XY,[a,b]:XY[])=>{
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const t=box(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
    return dist2(p,[a[0]+dx*t,a[1]+dy*t]);
  };
  let writing='';
  for(const {name,position:p,special} of placed.sort((a,b)=>+b.special-+a.special)){
    const selected=m.pick===name,hinted=!finished&&m.hint&&steps[next(m)!].pair.includes(name);
    const enabled=tokens.includes(name);
    const tag=enabled?` data-gs-pick="${name}"`:'';
    if(special){
      art+=`<g${tag}>${dotAt(p,18,'gs-tap')+dotAt(p,selected||hinted?15:12,selected||hinted?'gs-ring active':'gs-ring')+dotAt(p,selected?9:7,name==='T'?'gs-spot':'gs-point')}</g>`;
    }else art+=dotAt(p,2.4,'gs-corner');
    if(!m.labels&&!enabled)continue;
    let choice:XY|undefined,best=1e9;
    const theta=Math.atan2(p[1]-h/2,p[0]-w/2);
    for(let i=0;i<16;i++){
      const a=theta+Math.PI*i/8;
      const d=special?23:17;
      const q:XY=[p[0]+d*Math.cos(a),p[1]+d*Math.sin(a)];
      let cost=(q[0]<14||q[0]>w-14||q[1]<13||q[1]>h-13?200:0)+Math.min(i,16-i);
      for(const other of occupied)if(other!==p&&dist2(q,other)<18)cost+=42;
      for(const v of labels)if(dist2(q,v)<21)cost+=55;
      for(const edge of strokes)if(nearSegment(q,edge)<8)cost+=13;
      if(cost<best){best=cost;choice=q}
      if(!cost)break;
    }
    labels.push(choice!);
    writing+=`<g${tag}>${textAt(choice!,display(name),special?'gs-letter':'gs-label')}</g>`;
  }
  // Nearby points must remain tappable over any label.
  return art+writing;
}

const glyphs:Record<string,string>={
  cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  shape:'M7 3h10l5 9-5 9H7l-5-9zM2 12h20',
  undo:'M4 10h10a5 5 0 0 1 0 10h-3M9 5l-5 5 5 5',
  redo:'M20 10H10a5 5 0 0 0 0 10h3M15 5l5 5-5 5',
  plane:'M3 4h18v16H3zM3 15 16 4M8 20 21 9',
  type:'M4 19 10 5h1l6 14M6 14h9M19 11l2-2v7',
  spin:'M12 4c5 0 10 3 10 8s-5 8-10 8S2 17 2 12c0-2 1-4 3-5m1 4L5 7H1M12 2v20',
  split:'M3 11 15 3l6 3-12 8ZM3 17l6 4 12-8M3 14l6 4 12-8',
  lines:'M2 17 10 5M14 19l8-12M6 20l10-16',
  reset:'M4 4v6h6M5 10a8 8 0 1 1 0 5',
  dots:'M4 16 16 4M9 20l11-11M8 12a2 2 0 1 0 0 .1'
};
function glyph(key:string,size=18){
  return glyphs[key]?`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[key]}"/></svg>`:icon(key,size);
}
const button=(id:string,label:string,cl='',attrs='')=>`<button type="button" class="gs-btn ${cl}" data-gs="${id}" ${attrs}>${label}</button>`;
const press=(on:boolean)=>`aria-pressed="${on}"`;
const title=(label:string)=>`aria-label="${label}" title="${label}"`;
const tools=(m:State)=>{
  const done=visibleCut(m);
  return `<div class="gs-tools" role="group" aria-label="Вид чертежа">
    ${button('orbit',glyph('cube')+'Куб','gs-tool',press(m.pose==='orbit'&&!m.gap))}
    ${done?
      button('split',glyph('split')+(m.gap?'Собрать':'Раздвинуть'),'gs-tool',press(m.gap>0)+
        (clipCube(constant(m)).vertices.length<3?' disabled':'')+' '+title(m.gap?'Собрать куб':'Раздвинуть части'))+
      button('flat',glyph('shape')+'Срез','gs-tool',press(m.pose==='flat')+' '+title('Срез перпендикулярно плоскости')):
      button('face',glyph('plane')+'К грани','gs-tool',press(m.pose==='face')+' '+title('Посмотреть выбранную грань'))+
      button('labels',glyph('type'),'gs-square',press(m.labels)+' '+title('Подписи вершин'))}
    ${button('reset',glyph('reset'),'gs-square',title('Исходный ракурс'))}
  </div>`;
};
function caption(m:State){
  if(m.pose==='face')return facts[steps[next(m)!].face].title+' · '+display(facts[steps[next(m)!].face].keys);
  if(m.pose==='flat')return 'Сечение в натуральной форме';
  return `${glyph('spin',17)}Поверни куб пальцем, мышью или стрелками`;
}
const descriptor=(m:State)=>m.free?'Координаты от 0 до 6. Плоскость x + y + z = c всегда перпендикулярна диагонали AC₁.':
  'Проведи сечение через середины рёбер: P на BC, Q на CD и R на DD₁.';
function tabs(m:State){
  return button('guided','Построение','',press(!m.free))+button('free','Свободный срез','',press(m.free));
}
export function sectionPage(mode=''){
  const m=fresh(mode==='free');
  return `<section id="lab-section" data-mode="${m.free?'free':'guided'}">
    <a class="gs-backlink" href="#lab">${glyph('flask')} Лаборатория</a>
    <div class="gs-heading"><h1>Разрежь куб</h1><div class="gs-tabs" role="group" aria-label="Режим опыта">${tabs(m)}</div></div>
    <p class="gs-intro">${descriptor(m)}</p>
    <div class="gs-work">
      <div class="gs-paper">
        <div class="gs-bar">${tools(m)}</div>
        <div class="gs-canvas">
          <svg id="gs-model" role="img" aria-label="Куб с ребром 6" tabindex="0" aria-describedby="gs-caption" xmlns="http://www.w3.org/2000/svg"></svg>
        </div>
        <div class="gs-footer"><span id="gs-caption">${caption(m)}</span><span class="gs-unit">Ребро 6</span></div>
      </div>
      <div class="gs-side"></div>
    </div>
    <div id="gs-log"></div>
    <p class="gs-local">${glyph('info',16)}<span>Построения и замеры хранятся до ухода из лаборатории. Опыт не влияет на оценку.</span></p>
  </section>`;
}
function trail(m:State){
  if(m.free||!m.moves.length)return '';
  return `<details class="gs-trail"><summary>Ход построения · ${m.moves.length}</summary>
    <ol>${m.moves.map(a=>`<li>${records[a]}</li>`).join('')}</ol></details>`;
}
function historyBar(m:State){
  return `<div class="gs-history">
    ${button('undo',glyph('undo')+'Отменить','',m.moves.length?'':'disabled')}
    ${button('redo',glyph('redo'),'gs-square',title('Вернуть действие')+(m.undone.length?'':' disabled'))}
    ${button('clear','Сначала','gs-reset',m.moves.length?'':'disabled')}
  </div>`;
}
function activity(m:State){
  const step=next(m)!,s=steps[step];
  return `<div class="gs-progress"><span>Построение</span><strong>${count(m)+1} / 7</strong></div>
    <div class="gs-track" aria-hidden="true">${order.map((_,i)=>`<i class="${i<count(m)?'is-past':i===count(m)?'is-current':''}"></i>`).join('')}</div>
    <h2>${s.title}</h2><p class="gs-task">${s.task}</p>
    <div class="gs-tool-name">${glyph(step==='U'||step==='V'?'lines':'compass')}${s.tool}</div>
    <div class="gs-choices" role="group" aria-label="Выбери два объекта">
      ${choices(m).map(id=>button('choose:'+id,display(id),'gs-choice'+(m.hint&&s.pair.includes(id)?' gs-callout':''),press(m.pick===id))).join('')}
    </div>
    <div class="gs-message${m.warning?' is-info':''}" role="status">${m.pick?'Выбрано: '+display(m.pick)+'. Укажи второй объект.':m.response||'Выбирай на чертеже или кнопками.'}</div>
    ${button('hint',glyph('idea')+(m.hint?'Скрыть подсказку':'Подсказка'),'gs-hint',`aria-expanded="${m.hint}"`)}
    ${m.hint?`<p class="gs-advice">${s.hint}</p>`:''}
    ${historyBar(m)}${trail(m)}`;
}
function report(c:number){
  const data=clipCube(c),middle=c===9;
  return `<div class="gs-report">
    <svg viewBox="0 0 74 68" width="74" height="68" aria-hidden="true">${silhouette(c,74,68,true)}</svg>
    <div><h3>${cutName(c)}</h3><span>${data.vertices.length===1?'Касание в '+(c===0?'A':'C₁'):data.vertices.length===3?'3 стороны':'6 сторон'}</span></div>
    </div>
    <dl class="gs-metrics"><div><dt>Площадь</dt><dd>${middle?'27√3':fmt(data.area)}</dd></div><div><dt>Периметр</dt><dd>${c>=6&&c<=12?'18√2':fmt(data.perimeter)}</dd></div></dl>`;
}
function solutionPanel(m:State){
  return `<div class="gs-finished">${glyph('check')}Контур замкнут</div>
    <h2>Сечение построено</h2>${report(9)}
    <p class="gs-task">Каждая сторона соединяет середины двух соседних рёбер одной грани. Её длина равна 3√2. Все шесть вершин равноудалены от центра куба.</p>
    ${button('open-cut',glyph(m.gap?'shape':'split')+(m.gap?'Посмотреть срез':'Раздвинуть части'),'gs-primary')}
    ${button('free','Сдвинуть плоскость','gs-wide')}
    ${historyBar(m)}${trail(m)}`;
}
function freePanel(m:State){
  return `<div class="gs-progress"><span>Параллельные срезы</span></div>
    <h2>Сдвигай плоскость</h2>
    <label class="gs-equation" for="gs-offset">x + y + z = <output id="gs-c">${fmt(m.offset)}</output></label>
    <div class="gs-range">${button('minus','−','gs-square',title('Уменьшить c на 0,1'))}
      <input type="range" min="0" max="18" step="0.1" value="${m.offset}" id="gs-offset" aria-label="Положение плоскости, c">
      ${button('plus','+','gs-square',title('Увеличить c на 0,1'))}</div>
    <div class="gs-stops" aria-label="Срезы для сравнения">${[3,6,9,12,15].map(c=>button('jump:'+c,''+c,'',press(c===m.offset))).join('')}</div>
    <div id="gs-stats">${report(m.offset)}</div>
    <p class="gs-task">Сравни срезы при c = 6, 9 и 12. Что меняется, а что остаётся постоянным?</p>
    ${button('save',glyph('plus')+'Записать замер','gs-primary')}
    <div class="gs-message" role="status"></div>`;
}
function logPanel(m:State){
  if(!m.free||!m.samples.length)return '';
  const xs=m.samples;
  const centrallySymmetric=xs.some(x=>x!==9&&xs.includes(18-x));
  const distinct=new Set(xs.filter(c=>c>=6&&c<=12).map(c=>Math.abs(c-9))).size>1;
  return `<div class="gs-log-head"><h2>Твои замеры</h2>${button('clear-log','Очистить','gs-reset')}</div>
    <div class="gs-cards">${xs.map(c=>{const cut=clipCube(c);return button('jump:'+c,
      `<svg width="65" height="62" viewBox="0 0 65 62" aria-hidden="true">${silhouette(c,65,62,true)}</svg>
       <span><b>c = ${fmt(c)}</b><span>Площадь: ${fmt(cut.area)}</span><span>Периметр: ${fmt(cut.perimeter)}</span></span>`,
      'gs-card',press(c===m.offset));}).join('')}</div>
    ${distinct||centrallySymmetric?`<p class="gs-find">${distinct?'С 6 до 12 периметр равен 18√2. У шестиугольника чередуются стороны (c − 6)√2 и (12 − c)√2. Их сумма постоянна, хотя площадь меняется.':'Срезы c и 18 − c симметричны относительно центра куба. У них одинаковые площадь и периметр.'}</p>`:''}`;
}

export function bindSection(){
  const root=document.querySelector<HTMLElement>('#lab-section');
  if(!root||root.dataset.bound)return;
  root.dataset.bound='1';
  const page=root,m=fresh(root.dataset.mode==='free');
  const $=<T extends Element=HTMLElement>(s:string)=>page.querySelector<T>(s)!;
  const svg=$<SVGSVGElement>('#gs-model');
  const exploded=[2.68,67,18] as const;
  let frame=0,tween=0,targetGap=0;
  let pointer:{id:number;x:number;y:number;yaw:number;pitch:number;moving:boolean;token:string}|undefined;
  const motion=()=>typeof matchMedia!=='undefined'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  function paint(){
    if(!page.isConnected)return;
    const rect=svg.getBoundingClientRect();
    const w=Math.max(230,Math.round(rect.width)||640),h=Math.max(230,Math.round(rect.height)||480);
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.setAttribute('aria-label',visibleCut(m)?
      `Куб. ${cutName(constant(m))}. x + y + z = ${fmt(constant(m))}.`:
      `Куб. ${steps[next(m)!].task} Элементы для выбора: ${choices(m).join(', ')}.`);
    svg.setAttribute('data-pose',m.pose);
    svg.innerHTML=scene(m,w,h);
  }
  function queue(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()});
  }
  function toolsOnly(){
    $('.gs-bar').innerHTML=tools(m);
    $('#gs-caption').innerHTML=caption(m);
  }
  function refresh(){
    toolsOnly();
    $('.gs-tabs').innerHTML=tabs(m);
    $('.gs-intro').textContent=descriptor(m);
    $('.gs-side').innerHTML=m.free?freePanel(m):complete(m)?solutionPanel(m):activity(m);
    $('#gs-log').innerHTML=logPanel(m);
    if(m.free)live();
    paint();
  }
  function stop(){
    if(tween){cancelAnimationFrame(tween);tween=0;m.gap=targetGap}
  }
  function animate(gap:number,yaw:number,pitch:number){
    stop();
    const before={...m},t0=performance.now();
    const targetYaw=before.yaw+((yaw-before.yaw+180)%360+360)%360-180;
    targetGap=gap;m.pose='orbit';m.gap=gap;m.yaw=targetYaw;m.pitch=pitch;
    toolsOnly();
    if(complete(m)&&!m.free)$('.gs-side').innerHTML=solutionPanel(m);
    if(!motion()||before.pose!=='orbit'){paint();return}
    const run=(time:number)=>{
      if(!page.isConnected)return;
      const t=1-(1-box((time-t0)/420,0,1))**3;
      m.gap=before.gap+(gap-before.gap)*t;
      m.yaw=before.yaw+(targetYaw-before.yaw)*t;
      m.pitch=before.pitch+(pitch-before.pitch)*t;
      paint();
      if(t<1)tween=requestAnimationFrame(run);
      else tween=0;
    };
    tween=requestAnimationFrame(run);
  }
  function home(){animate(0,m.free?116:142,m.free?24:23)}
  function mode(free:boolean){
    stop();m.free=free;m.pose='orbit';m.gap=0;m.pick='';m.response='';m.warning=false;
    m.yaw=free?116:142;m.pitch=free?24:23;
    history.replaceState(history.state,'',free?'#section/free':'#section');
    refresh();
  }
  function flatView(){
    stop();m.gap=0;m.pose='flat';toolsOnly();paint();
    if(!m.free&&complete(m))$('.gs-side').innerHTML=solutionPanel(m);
  }
  function live(){
    $('#gs-c').textContent=fmt(m.offset);
    $<HTMLInputElement>('#gs-offset').value=String(m.offset);
    $<HTMLInputElement>('#gs-offset').setAttribute('aria-valuetext',`${fmt(m.offset)}: ${cutName(m.offset)}`);
    $('#gs-stats').innerHTML=report(m.offset);
    const already=m.samples.includes(m.offset);
    const btn=$<HTMLButtonElement>('[data-gs="save"]');
    btn.disabled=already;
    btn.innerHTML=already?glyph('check')+'Замер записан':glyph('plus')+'Записать замер';
    $<HTMLButtonElement>('[data-gs="minus"]').disabled=m.offset===0;
    $<HTMLButtonElement>('[data-gs="plus"]').disabled=m.offset===18;
    const split=$<HTMLButtonElement>('[data-gs="split"]');
    if(split)split.disabled=m.offset===0||m.offset===18;
    for(const el of page.querySelectorAll<HTMLElement>('[data-gs^="jump:"]'))
      el.setAttribute('aria-pressed',String(Number(el.dataset.gs!.split(':')[1])===m.offset));
  }
  function offset(c:number){
    if(!m.free||!Number.isFinite(c))return;
    m.offset=box(Math.round(c*10)/10,0,18);
    if((m.offset===0||m.offset===18)&&m.gap){stop();m.gap=0;toolsOnly()}
    $('.gs-message').textContent='';
    live();queue();
  }
  function newAction(id:string){
    stop();select(m,id);refresh();
  }
  function revise(){
    stop();m.pick='';m.warning=false;m.response='';m.hint=false;m.gap=0;
    if(m.pose==='flat'||complete(m))m.pose='orbit';
    refresh();
  }
  function centerArt(){
    if(svg.getBoundingClientRect().top<40)svg.scrollIntoView({block:'center'});
  }
  function command(name:string,id:string){
    switch(name){
      case 'free':case 'guided':if(m.free!==(name==='free'))mode(name==='free');break;
      case 'choose':newAction(id);break;
      case 'undo':if(m.moves.length){m.undone.push(m.moves.pop()!);revise()}break;
      case 'redo':if(m.undone.length){m.moves.push(m.undone.pop()!);revise()}break;
      case 'clear':m.undone.push(...m.moves.reverse());m.moves=[];revise();break;
      case 'hint':m.hint=!m.hint;refresh();break;
      case 'face':stop();m.pose='face';toolsOnly();paint();break;
      case 'labels':m.labels=!m.labels;toolsOnly();paint();break;
      case 'orbit':if(m.gap)animate(0,m.yaw,m.pitch);else {m.pose='orbit';toolsOnly();paint()}break;
      case 'reset':home();break;
      case 'flat':flatView();break;
      case 'split':
        if(m.gap>0)animate(0,m.free?116:142,m.free?24:23);
        else animate(...exploded);
        break;
      case 'open-cut':
        if(m.gap>0)flatView();else animate(...exploded);
        centerArt();break;
      case 'jump':offset(Number(id));centerArt();break;
      case 'plus':offset(m.offset+.1);break;
      case 'minus':offset(m.offset-.1);break;
      case 'save':{
        if(m.samples.includes(m.offset))break;
        m.samples=[...m.samples.slice(-5),m.offset];
        $('#gs-log').innerHTML=logPanel(m);live();
        $('.gs-message').textContent='Замер в таблице ниже. Сохраняются последние шесть.';
        break;
      }
      case 'clear-log':m.samples=[];$('#gs-log').innerHTML='';$('.gs-message').textContent='';live();break;
    }
  }
  page.addEventListener('click',e=>{
    const button=(e.target as Element).closest<HTMLElement>('[data-gs]');
    if(!button)return;
    const original=button.dataset.gs!;
    const [name,id]=original.split(':');
    command(name,id);
    if(e.detail===0&&!button.isConnected){
      const target=$<HTMLElement>('[data-gs="'+original+'"]:not(:disabled)')||$('.gs-choice')||$('.gs-primary')||svg;
      target.focus({preventScroll:true});
    }
  });
  page.addEventListener('input',e=>{
    const input=e.target as HTMLInputElement;
    if(input.id==='gs-offset')offset(Number(input.value));
  });
  page.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&m.pick){m.pick='';refresh();svg.focus({preventScroll:true});return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!m.free){
      e.preventDefault();command(e.shiftKey?'redo':'undo','');return;
    }
    if(e.target!==svg)return;
    const delta=e.shiftKey?30:8;
    if(e.key==='Home'){e.preventDefault();home();return}
    if(m.free&&(e.key==='-'||e.key==='+')){e.preventDefault();offset(m.offset+(e.key==='+'?.1:-.1));return}
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();stop();
    if(m.pose!=='orbit'){m.pose='orbit';toolsOnly()}
    if(e.key==='ArrowLeft')m.yaw-=delta;
    if(e.key==='ArrowRight')m.yaw+=delta;
    if(e.key==='ArrowUp')m.pitch=box(m.pitch+delta,-89,89);
    if(e.key==='ArrowDown')m.pitch=box(m.pitch-delta,-89,89);
    queue();
  });
  svg.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||pointer)return;
    stop();
    const token=(e.target as Element).closest<SVGElement>('[data-gs-pick]')?.dataset.gsPick||'';
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:m.yaw,pitch:m.pitch,moving:false,token};
    svg.setPointerCapture(e.pointerId);
    if(m.pose==='orbit')svg.classList.add('is-spinning');
  });
  svg.addEventListener('pointermove',e=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(!pointer.moving&&Math.hypot(dx,dy)<6)return;
    pointer.moving=true;
    if(m.pose==='orbit'){
      m.yaw=pointer.yaw-dx*.48;m.pitch=box(pointer.pitch+dy*.43,-89,89);
      queue();
    }
  });
  const end=(e:PointerEvent)=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    const op=pointer;pointer=undefined;svg.classList.remove('is-spinning');
    if(e.type==='pointerup'&&!op.moving&&op.token)newAction(op.token);
  };
  svg.addEventListener('pointerup',end);
  svg.addEventListener('pointercancel',end);
  svg.addEventListener('lostpointercapture',end);
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(()=>{if(!page.isConnected)observer.disconnect();else queue()});
    observer.observe(svg);
  }
  refresh();
}
