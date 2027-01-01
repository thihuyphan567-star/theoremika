/** A small, intentionally closed content format: no links, HTML, external
 * resources, inline JS or evaluated input. KaTeX runs with trust disabled. */
import {esc,icon,date,type Home} from './ui.js';
export type API=<T=unknown>(path:string,method?:string,body?:unknown)=>Promise<T>;
export interface Environment {
 home:Home; api:API; note:(s:string)=>void; go:(hash:string,replace?:boolean)=>void;
 popup:(s:string,wide?:boolean)=>void; close:()=>void;
}
export interface Exam {year:number;durationMinutes:number;taskCount:number;maxPoints:number;sources:{title:string;url:string}[]}
export type Progress={read:number;completed:number;confirmed:number;xp:number;level:number};
export type Track='oge'|'base'|'profile';
export type Kind='practice'|'homework'|'diagnostic'|'quiz'|'section'|'mock';
export interface Summary {
 id:Track;title:string;subtitle:string;description:string;exam:Exam;
 counts:{weeks:number;lessons:number;skills:number;sets:number;tasks:number;written:number;mocks:number};
 enrolled:boolean;progress:Progress;pending:number;students:number;activeRun:RunSummary|null;assignedDue?:{courseId:string;setId:string;title:string;dueAt:string;kind:Kind}|null;
}
export interface Skill {
 id:string;title:string;strand:string;description:string;prerequisites:string[];
 status:'empty'|'learning'|'independent'|'confirmed';available:boolean;nextDate:string|null;pending?:boolean;needHelp?:boolean;recheck?:boolean;remaining?:number;missing?:string[];
 freshness:'none'|'fresh'|'due'|'overdue';solved:number;attempts:number;reason:string;setIds:string[];
 evidence:{runId:string;taskId:string;date:string;points:number;max:number;kind:'independent'|'assisted'|'mistake'|'pending'|'skipped';familyId:string}[];
}
export interface Lesson {
 id:string;title:string;summary:string;theory:string;examples:{prompt:string;solution:string}[];pitfalls:string[];skillIds:string[];setIds:string[];
}
export type Week={number:number;title:string;summary:string;lessons:Lesson[];setIds:string[]};
export interface CourseSet {id:string;title:string;description:string;kind:Kind;week:number;durationMinutes?:number;taskIds?:string[];instructions?:string}
export interface SetView extends CourseSet {
 skillIds:string[];taskCount:number;possible:number;written:number;available:boolean;timed:boolean;dueAt:string|null;assigned:string[];dueByStudent?:Record<string,string>;run:RunSummary|null;
}
export type Member={id:string;name:string;active:boolean;disabled?:boolean;progress:Progress;attention?:{skillId:string;reason:string}[];countDue?:number;pending?:number};
export interface Course extends Summary {
 weeks:Week[];sets:SetView[];skills:Skill[];readLessons:string[];runs:RunSummary[];roster:Member[];
 recommendations:{skillId:string;setId:string;taskId?:string;reason:string}[];
}
export interface Figure {kind:'line'|'bar';title:string;xLabel?:string;yLabel?:string;series:{label:string;points:{x:number;y:number}[]}[]}
export interface Problem {
 id:string;skillIds:string[];familyId:string;position?:number;difficulty:'foundation'|'standard'|'challenge';
 type:'numeric'|'digits'|'text'|'written';prompt:string;solution?:string;points:number;answers?:string[];
 unorderedDigits?:boolean;rubric?:{points:number;description:string}[];hint?:string;hasHint?:boolean;figure?:Figure;
}
export type RunSummary={id:string;courseId:Track;setId:string;studentId:string;learner:string;title:string;kind:Kind;
 status:'active'|'pending'|'graded';startedAt:string;submittedAt:string|null;expiresAt:string|null;reviewedAt:string|null;
 released:boolean;version:number;answered:number;taskCount:number;score:number;possible:number;pending:number;
 receipt:string|null;timedOut:boolean;late:boolean;ordinal:number;dueAt?:string|null;drillTaskId?:string|null};
export type Grade={points:number|null;feedback:string;automatic:boolean};
export interface Run extends RunSummary {
 serverNow:string;set:CourseSet;tasks:Problem[];answers:Record<string,string>;grades:Record<string,Grade>;
 photos:Record<string,string>;photoPages?:Record<string,{id:string;page:number}[]>;hints:Record<string,string>;selfCheck?:Record<string,string>;breakdown?:{title:string;score:number;possible:number;pending:number}[];
}
export type TrainProblem=Problem&{setIds:string[];solved:boolean;used:boolean;readyForTransfer:boolean};
export const labels:Record<Kind,string>={practice:'Практика',homework:'Домашняя работа',diagnostic:'Диагностика',quiz:'Тест',section:'Контрольная',mock:'Пробник'};
export const marks={empty:'Ещё не начато',learning:'В работе',independent:'Самостоятельно',confirmed:'Подтверждено'};
export const levels={foundation:'Основы',standard:'Стандарт',challenge:'Со звёздочкой'};
export const shortTitle:Record<Track,string>={oge:'ОГЭ',base:'ЕГЭ · База',profile:'ЕГЭ · Профиль'};
export const link=(to:string,label:string,cls='textbtn',extra='')=>`<a href="#courses${esc(to?'/'+to:'')}" class="${cls}" ${extra}>${label}</a>`;
export const act=(action:string,label:string,cls='btn',extra='')=>`<button type="button" class="${cls}" data-co="${esc(action)}" ${extra}>${label}</button>`;
export const back=(to:string,text:string)=>link(to,icon('back',15)+esc(text),'crumb');
export const pill=(text:string,theme='neutral')=>`<span class="co-badge co-${theme}">${esc(text)}</span>`;
export const number=(n:number)=>n.toLocaleString('ru-RU');
export const numeric=(n:number,t:[string,string,string])=>number(n)+' '+t[n%100>10&&n%100<15?2:n%10===1?0:n%10>=2&&n%10<=4?1:2];
export const numLessons=(n:number)=>numeric(n,['урок','урока','уроков']);
export const numTasks=(n:number)=>numeric(n,['задание','задания','заданий']);
export const numStudents=(n:number)=>numeric(n,['ученик','ученика','учеников']);
export const numWorks=(n:number)=>numeric(n,['работа','работы','работ']);
export const numMarks=(n:number)=>numeric(n,['балл','балла','баллов']);
export const urgentFirst=(a:RunSummary,b:RunSummary)=>(a.expiresAt||'9999').localeCompare(b.expiresAt||'9999')||(a.dueAt||'9999').localeCompare(b.dueAt||'9999');
export const runBadge=(r:RunSummary)=>r.status==='active'?pill('В работе','sky'):r.status==='pending'?pill('На проверке','amber'):pill(`${r.score} из ${r.possible}`,r.score===r.possible?'teal':'sky');
export const when=(value:string|null)=>value&&Number.isFinite(Date.parse(value))?date(value):'';
export const pct=(n:number,total:number)=>total>0?Math.round(n*100/total):0;
export const err=(e:unknown)=>e instanceof Error&&'status' in e?e.message:'Сервер не ответил. Проверь соединение и попробуй снова.';
export const status=(e:unknown)=>e instanceof Error&&'status' in e?Number(e.status):0;
export const empty=(text:string)=>`<p class="co-empty">${esc(text)}</p>`;
export const tip=(text:string,theme='sky')=>`<div class="co-tip co-${theme}">${icon('info',18)}<div>${text}</div></div>`;
export const progress=(val:number,total:number,label:string)=>`<progress value="${val}" max="${Math.max(1,total)}" aria-label="${esc(label)}"></progress>`;
export const startLink=(s:SetView,course:string,classic=false)=>s.run?.status==='active'?
 link(course+'/run/'+s.run.id,'Продолжить '+icon('arrow',17),'btn primary'):
 link(course+'/set/'+s.id,(s.run?'Результат':classic?'К заданиям':'Открыть')+' '+icon('arrow',17),'btn primary');
export function calcStatus(s:SetView,teacher=false){
 if(teacher)return s.assigned?.length?pill('Открыто: '+s.assigned.length,'sky'):'';
 if(s.run)return runBadge(s.run);
 if(!s.available)return pill('По назначению');
 if(s.dueAt)return pill('До '+when(s.dueAt),Date.parse(s.dueAt)<Date.now()?'amber':'sky');
 return '';
}
export function runRow(r:RunSummary,teacher:boolean,extra=''){
 const words=[teacher?r.learner:'',r.drillTaskId?'Тренировка':labels[r.kind],when(r.submittedAt||r.startedAt),r.status==='active'&&r.expiresAt?'Закончится '+when(r.expiresAt):'',r.late?'Позже срока':'',r.timedOut?'Время истекло':''].filter(Boolean).join(' · ');
 return link(r.courseId+'/run/'+r.id,`<span class="co-glyph ${r.status==='pending'?'co-amber':'co-sky'}">${icon(r.status==='pending'?'clock':r.status==='active'?'edit':'check')}</span><span class="co-flex"><b>${esc(r.title)}</b><small>${esc(words)}</small></span>${runBadge(r)}${icon('right',16)}`,'co-row',extra);
}
declare global { interface Window { katex?:{renderToString(source:string,opts:Record<string,unknown>):string} } }
const texCache=new Map<string,string>();
function math(source:string,display:boolean){
 const tex=source.trim();const key=(display?'B':'I')+tex;
 if(texCache.has(key))return texCache.get(key)!;
 // No raw authored HTML; only locally generated KaTeX with disallowed URL/HTML extensions.
 if(typeof window==='undefined'||!window.katex||tex.length>8000)return `<span class="co-raw-math">${esc(tex)}</span>`;
 try{
  const rendered=window.katex.renderToString(tex,{displayMode:display,throwOnError:true,trust:false,strict:'ignore',maxExpand:500,maxSize:30,output:'htmlAndMathml'});
  const result=`<span class="co-math${display?' co-display':''}" aria-label="${esc(tex)}">${rendered}</span>`;
  if(texCache.size>640)texCache.delete(texCache.keys().next().value!);
  texCache.set(key,result);return result;
 }catch{return `<span class="co-raw-math">${esc(tex)}</span>`}
}
function plain(s:string){return esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(^|\s)\*([^*\n]+)\*(?=\s|$|[.,])/g,'$1<em>$2</em>')}
const mathRE=/\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|\$([^$\n]+)\$|`([^`\n]+)`/g;
export function inline(source:string=''){
 // Stash trusted renderer output, escape the prose as one string, then
 // insert fragments. This also handles **bold with \(a+b\) inside**.
 const fragments:string[]=[];
 const text=source.replaceAll('\ue001','').replace(mathRE,(_m,a,b,c,d,code)=>{
  fragments.push(code!==undefined?'<code>'+esc(code)+'</code>':math(a??b??c??d,a!==undefined||c!==undefined));
  return '\ue001'+(fragments.length-1)+'\ue001';
 });
 return plain(text).replace(/\ue001(\d+)\ue001/g,(_,n)=>fragments[Number(n)]);
}
const pipeLine=(s:string)=>/^\s*\|.*\|\s*$/.test(s);
function cells(s:string){
 const parts:string[]=[];
 const protectedLine=s.trim().replaceAll('\ue000','').replace(mathRE,m=>{parts.push(m);return '\ue000'+(parts.length-1)+'\ue000'});
 return protectedLine.slice(1,-1).split(/(?<!\\)\|/).map(x=>x.trim().replace(/\ue000(\d+)\ue000/g,(_,n)=>parts[Number(n)]).replaceAll('\\|','|'));
}
export function rich(text:string=''){
 const lines=text.replace(/\r/g,'').split('\n'),out:string[]=[];
 for(let i=0;i<lines.length;){
  const line=lines[i++],s=line.trim();
  if(!s)continue;
  if(s.startsWith('~~~')||s.startsWith('```')){
   const stop=s.slice(0,3),code:string[]=[];
   while(i<lines.length&&!lines[i].trim().startsWith(stop))code.push(lines[i++]);
   i++;out.push('<pre tabindex="0">'+esc(code.join('\n'))+'</pre>');continue;
  }
  if(pipeLine(s)&&pipeLine(lines[i]??'')){
   const rows=[cells(s)];while(i<lines.length&&pipeLine(lines[i]))rows.push(cells(lines[i++]));
   out.push('<div class="co-table" role="region" aria-label="Таблица" tabindex="0"><table>'+rows.filter(c=>!c.every(a=>/^:?-{2,}:?$/.test(a))).map((r,row)=>'<tr>'+r.map(a=>row?'<td>'+inline(a)+'</td>':'<th scope="col">'+inline(a)+'</th>').join('')+'</tr>').join('')+'</table></div>');continue;
  }
  if(/^#{1,6}\s+/.test(s)){out.push('<h3>'+inline(s.replace(/^#+\s+/,''))+'</h3>');continue}
  if(/^[-*•] /.test(s)||/^\d+[.)]\s/.test(s)){
   const ordered=/^\d/.test(s),rx=ordered?/^\d+[.)]\s+/:/^[-*•]\s+/;
   const body=[s];while(i<lines.length&&rx.test(lines[i].trim()))body.push(lines[i++].trim());
   const tag=ordered?'ol':'ul';
   out.push('<'+tag+(ordered?' start="'+parseInt(s,10)+'"':'')+'>'+body.map(a=>'<li'+(ordered?' value="'+parseInt(a,10)+'"':'')+'>'+inline(a.replace(rx,''))+'</li>').join('')+'</'+tag+'>');continue;
  }
  if(s.startsWith('> ')){out.push('<blockquote>'+inline(s.slice(2))+'</blockquote>');continue}
  let para=line;
  if((s.includes('\\[')&&!s.includes('\\]'))||(s.startsWith('$$')&&!s.slice(2).includes('$$'))){
   const end=s.startsWith('$$')?'$$':'\\]';
   while(i<lines.length){const ln=lines[i++];para+='\n'+ln;if(ln.includes(end))break}
  }
  out.push('<p>'+inline(para)+'</p>');
 }
 return '<div class="co-prose">'+out.join('')+'</div>';
}
/** Coordinate geometry needs square cells: stretching a right angle changes
 * what the learner sees. Charts of observations retain independent axes. */
function coordinatePlane(f:Figure,caption:string,description:string){
 if(f.kind!=='line'||!f.series.length)return '';
 const arrows=f.series.every(s=>/^[A-Z] → [A-Z]$/.test(s.label)&&s.points.length===2);
 const shape=f.series.length===1&&['AB','ABC','Контур'].includes(f.series[0].label);
 if(!arrows&&!shape)return '';
 const pts=f.series.flatMap(s=>s.points);
 if(!pts.length||!pts.every(p=>[p.x,p.y].every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=25)))return '';
 const xmin=Math.min(0,...pts.map(p=>p.x))-1,xmax=Math.max(0,...pts.map(p=>p.x))+1;
 const ymin=Math.min(0,...pts.map(p=>p.y))-1,ymax=Math.max(0,...pts.map(p=>p.y))+1;
 const unit=Math.min(41,Math.floor(460/(xmax-xmin)),Math.floor(301/(ymax-ymin)));
 if(unit<12)return '';
 const left=(550-unit*(xmax-xmin))/2,right=550-left,top=23,bottom=top+(ymax-ymin)*unit;
 const x=(k:number)=>left+(k-xmin)*unit,y=(k:number)=>top+(ymax-k)*unit;
 const step=unit<23?2:1,grid:string[]=[];
 for(let i=xmin;i<=xmax;i++){
  grid.push(`<path d="M${x(i)} ${top}V${bottom}" stroke="var(--${i?'line':'muted'})"/>`);
  if(!(i%step))grid.push(`<text x="${x(i)}" y="${bottom+19}" text-anchor="middle">${i}</text>`);
 }
 for(let i=ymin;i<=ymax;i++){
  grid.push(`<path d="M${left} ${y(i)}H${right}" stroke="var(--${i?'line':'muted'})"/>`);
  if(!(i%step))grid.push(`<text x="${left-7}" y="${y(i)+5}" text-anchor="end">${i}</text>`);
 }
 const labels=new Map<string,string>();
 const drawing=f.series.map((s,i)=>{
  const color=i?'var(--accent)':'var(--blue)';
  const names=arrows?s.label.split(' → '):[...(s.label==='Контур'?'ABCD':s.label)];
  const coords=s.points.map(p=>x(p.x)+','+y(p.y));
  const circles=s.points.map((p,j)=>{
   const px=x(p.x),py=y(p.y),name=names[j];
   if(name)labels.set(name,`<text x="${px+8}" y="${py-7}">${name}</text>`);
   return `<circle cx="${px}" cy="${py}" r="3.5"/>`;
  }).join('');
  let head='';
  if(arrows){
   const [a,b]=s.points;
   const angle=Math.atan2(a.y-b.y,b.x-a.x)*180/Math.PI;
   head=`<path d="M0 0L-12 -5L-9 0L-12 5Z" transform="translate(${x(b.x)} ${y(b.y)}) rotate(${angle})"/>`;
  }
  return `<g fill="${color}" stroke="${color}"><polyline points="${coords.join(' ')}" fill="none" stroke-width="2.6" stroke-linejoin="round"/>${circles}${head}</g>`;
 }).join('');
 return `<svg viewBox="0 0 550 ${bottom+32}" data-square-grid="${unit}" role="img" aria-label="${caption}: ${description}">
 <g fill="currentColor" font-family="system-ui,sans-serif" font-size="14">${grid.join('')}
 <text x="${right+11}" y="${y(0)+4}">x</text><text x="${x(0)-4}" y="14">y</text></g>
 ${drawing}<g fill="currentColor" stroke="var(--paper)" stroke-width="4" paint-order="stroke" font-family="system-ui,sans-serif" font-size="16" font-weight="700">${[...labels.values()].join('')}</g></svg>`;
}
export function figure(f?:Figure){
 if(!f)return '';
 const points=f.series.flatMap(s=>s.points).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
 if(!points.length)return '';
 const vals=[...new Set(points.map(p=>p.x))].sort((a,b)=>a-b);
 const gap=vals.length>1?Math.min(...vals.slice(1).map((v,i)=>v-vals[i])):1;
 const span=Math.max(1e-8,vals[vals.length-1]-vals[0]);
 const xmin=vals[0]-gap*.55,xmax=vals[vals.length-1]+gap*.55;
 const lo=Math.min(0,...points.map(p=>p.y)),hi=Math.max(0,...points.map(p=>p.y));
 const ymax=hi===lo?lo+1:hi,ymin=lo;
 const x=(v:number)=>58+(v-xmin)/(xmax-xmin)*465,y=(v:number)=>234-(v-ymin)/(ymax-ymin)*198;
 const fmt=(n:number)=>Number(n.toPrecision(5)).toLocaleString('ru-RU',{maximumFractionDigits:5});
 const yTicks=Array.from({length:5},(_,i)=>ymin+(ymax-ymin)*i/4);
 const bars=Math.min(50,465*gap/(span+gap)*.7)/f.series.length;
 const items=f.series.map((s,i)=>{
  const color=['var(--blue)','var(--accent)','var(--green)','var(--muted)'][i%4];
  return `<g stroke="${color}" fill="${color}">${f.kind==='bar'?s.points.map(p=>`<rect x="${x(p.x)+(i-f.series.length/2)*bars}" y="${Math.min(y(p.y),y(0))}" width="${bars}" height="${Math.abs(y(p.y)-y(0))}" rx="2"/>`).join(''):
  `<polyline points="${s.points.map(p=>x(p.x)+','+y(p.y)).join(' ')}" fill="none" stroke-width="2.3"/>`+s.points.map(p=>`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="3.6"/>`).join('')}</g>`;
 }).join('');
 const origin=xmin<=0&&xmax>=0?x(0):58;
 const caption=esc(f.title),series=f.series.map(s=>esc(s.label)+': '+s.points.map(p=>'('+fmt(p.x)+'; '+fmt(p.y)+')').join(', ')).join('. ');
 return `<figure class="co-chart"><figcaption>${caption}</figcaption><div tabindex="0" role="region" aria-label="График">${coordinatePlane(f,caption,series)||`<svg viewBox="0 0 550 294" role="img" aria-label="${caption}: ${series}">
 <g fill="currentColor" font-family="system-ui,sans-serif" font-size="13">
 ${yTicks.map(v=>`<path d="M58,${y(v)}H523" stroke="var(--line)"/><text x="50" y="${y(v)+4}" text-anchor="end">${fmt(v)}</text>`).join('')}
 ${vals.filter((_,i)=>!(i%Math.max(1,Math.ceil(vals.length/10)))).map(v=>`<text x="${x(v)}" y="255" text-anchor="middle">${fmt(v)}</text>`).join('')}
 <path d="M${origin},36V234M58,${y(0)}H523" stroke="var(--muted)" fill="none"/>
 <text x="55" y="20">${esc(f.yLabel??'')}</text><text x="523" y="282" text-anchor="end">${esc(f.xLabel??'')}</text></g>
 ${items}</svg>`}</div>
 ${f.series.length>1?`<p>${f.series.map((s,i)=>`<span class="co-series co-col${i%4}">${esc(s.label)}</span>`).join(' ')}</p>`:''}
 <details><summary>Данные по точкам</summary><p>${series}</p></details></figure>`;
}
/** Build the student handout from public fields alone. Never clone the
 * teacher's DOM: it may contain an expanded solution, grade or pupil name. */
export function questionSheet(set:CourseSet,questions:Problem[]){
 return `<h2>${esc(set.title)}</h2>${set.instructions?rich(set.instructions):''}
  ${questions.map((q,i)=>`<article class="co-train">
   <strong>${i+1}.</strong> ${esc(numMarks(q.points))}${rich(q.prompt)}${figure(q.figure)}
  </article>`).join('')}`;
}
export function keyForProblem(t:Problem,showRubric=true){
 let keys=t.answers||[];
 // The server accepts several technical spellings. Do not list the same
 // mathematical pair sixteen times just because a space or decimal changed.
 if(t.type==='text'&&keys.every(a=>/^\s*[+−-]?\d+(?:[.,]\d+)?\s*;\s*[+−-]?\d+(?:[.,]\d+)?\s*$/.test(a))){
  keys=[...new Set(keys.map(a=>a.replace(/\s/g,'').replaceAll('.',',').replaceAll('−','-')))];
 }
 const free=t.type==='digits'&&t.unorderedDigits&&keys.some(k=>k.length>1);
 if(free){
  const distinct=new Map<string,string>();
  for(const a of keys){const k=[...a].sort().join('');if(!distinct.has(k))distinct.set(k,a)}
  keys=[...distinct.values()];
 }
 return `${keys.length?`<div class="co-key"><b>${keys.length>1?'Допустимые ответы':'Ответ'}:</b> ${keys.map(a=>'<code>'+esc(a)+'</code>').join(' · ')}${free?'<small>Порядок цифр не важен.</small>':''}</div>`:''}
 ${t.solution?rich(t.solution):''}${showRubric&&t.rubric?.length?rubric(t):''}`;
}
export function rubric(t:Problem){
 return `<div class="co-rubric">${(t.rubric||[]).slice().sort((a,b)=>b.points-a.points).map(r=>`<div><b>${r.points}</b><span>${inline(r.description)}</span></div>`).join('')}</div>`;
}
