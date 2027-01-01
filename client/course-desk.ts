import {date,head,esc,icon,initials,href,button,type Home} from './ui.js';
export type DeskKind='homework'|'practice'|'mock'|'diagnostic'|'quiz'|'section';
export type DeskLink={title:string;href:string;courseId:string;setId?:string;learner?:string;studentId?:string;dueAt?:string|null;kind?:DeskKind};
export type DeskReview=DeskLink&{learner:string;studentId:string;submittedAt:string;pending:number};
export type DeskActive=DeskLink&{expiresAt:string|null;taskCount:number;answered:number;drillTaskId?:string};
export type DeskAction=Omit<DeskLink,'kind'>&{kind:'track'|'protocol'|'repair'|'retest'};
export type CourseDesk={enrolled:string[];review:DeskReview[];deadlines:DeskLink[];active:DeskActive[];overdueCount:number;actions?:DeskAction[]};
const titles:Record<string,string>={oge:'ОГЭ',base:'ЕГЭ · База',profile:'ЕГЭ · Профиль'};
const course=(id:string)=>titles[id]||'Курс';
const late=(d:string|null|undefined)=>Boolean(d&&Date.parse(d)<Date.now());
const groupOf=(h:Home,student:string)=>h.memberships.filter(m=>m.student===student&&!m.left_at).map(m=>m.group_id);
type Item={learner:string;student:string;title:string;href:string;date:string;state:'pending'|'clarify';courseId?:string;pending?:number;groups:string[];slot?:number|null};
export function unifiedItems(h:Home){
 const legacy:Item[]=h.works.filter(w=>['pending','clarify'].includes(w.status)).map(w=>({learner:w.learner,student:w.student,title:w.title,href:'#work/'+w.id,
  date:w.received_at||w.issued_at,state:w.status as Item['state'],groups:w.group_id?[w.group_id]:groupOf(h,w.student),slot:w.slot}));
 const courses:Item[]=(h.courseDesk?.review||[]).map(r=>({learner:r.learner,student:r.studentId,title:r.title,href:r.href,date:r.submittedAt,
  state:'pending',courseId:r.courseId,pending:r.pending,groups:groupOf(h,r.studentId)}));
 return [...legacy,...courses].sort((a,b)=>a.state.localeCompare(b.state)==0?Date.parse(a.date)-Date.parse(b.date):a.state==='pending'?-1:1);
}
export function reviewRow(row:Item){
 return `<a class="entry inset desk-row" href="${esc(row.href)}" data-search="${esc([row.learner,row.title,row.courseId&&course(row.courseId)].join(' ').toLowerCase())}">
 <span class="avatar">${esc(initials(row.learner))}</span><span class="grow"><b>${esc(row.learner)}</b><small>${row.slot?'№ '+row.slot+' · ':''}${esc(row.title)}</small></span>
 <span class="desk-label ${row.courseId?'is-course':''}">${row.courseId?esc(course(row.courseId)):'Разовое'}</span><small class="desk-time">${row.state==='clarify'?'Ждёт ответа':row.pending?`На проверке · ${row.pending}`:date(row.date)}</small>${icon('right',16)}</a>`;
}
const pick=(v:string,label:string,sel:string)=>`<option value="${esc(v)}"${v===sel?' selected':''}>${esc(label)}</option>`;
export function reviewQueue(h:Home,filter:string){
 const [type='all',group='all',state='all']=filter.split('~');
 const all=unifiedItems(h);
 const rows=all.filter(r=>(type==='all'||(r.courseId||'legacy')===type)&&(group==='all'||r.groups.includes(group))&&(state==='all'||r.state===state));
 return `<div class="line page-top">${head('Работы учеников','Проверка')}<div class="actions">${href('queue/all','Архив разовых','btn soft')}${button('refresh',icon('refresh')+' Обновить')}</div></div>
 <div class="stack"><div id="desk-filters" class="filters"><label>Источник<select>${Object.entries({all:'Все работы',legacy:'Разовые',...titles}).map(([k,v])=>pick(k,v,type)).join('')}</select></label>
 <label>Группа<select>${pick('all','Все группы',group)}${h.groups.map(g=>pick(g.id,g.name,group)).join('')}</select></label>
 <label>Состояние<select>${pick('all','Все открытые',state)}${pick('pending','На проверке',state)}${pick('clarify','Ждут уточнения ученика',state)}</select></label></div>
 <div class="card flush"><div class="desk-head line"><h2>Открытые · ${rows.length}</h2><small>${all.filter(r=>r.state==='pending').length} на проверке</small></div>
 ${rows.map(reviewRow).join('')||'<p class="empty">В этой очереди сейчас пусто.</p>'}</div>
 ${deskExtras(h)}</div>`;
}
function linkRow(r:Omit<DeskLink,'kind'>,meta:string){
 return `<a class="entry inset desk-row" href="${esc(r.href)}"><span class="tile sky">${icon('courses',19)}</span><span class="grow"><b>${esc(r.title)}</b>
 <small>${esc(course(r.courseId)+(r.learner?' · '+r.learner:''))}</small></span><small class="desk-time">${esc(meta)}</small>${icon('right',16)}</a>`;
}
const actionLabel:Record<string,string>={track:'Разобрать диагностику',protocol:'Разобрать результат',repair:'Работа над ошибками',retest:'Повторный контроль'};
export function deskExtras(h:Home){
 const d=h.courseDesk;
 if(!d)return '';
 const items=(d.actions||[]).slice(0,6);
 const dates=d.deadlines.slice(0,5);
 if(!items.length&&!dates.length)return '';
 return `<section class="card desk-upcoming"><div class="line"><h2>Следующие шаги по курсам</h2>${d.overdueCount?`<span class="desk-label is-late">Просрочено: ${d.overdueCount}</span>`:''}</div>
 ${items.map(r=>linkRow(r,actionLabel[r.kind]||'Следующий шаг')).join('')}${dates.map(r=>linkRow(r,(late(r.dueAt)?'Просрочено · ':'До ')+date(r.dueAt??null))).join('')}</section>`;
}
export function studentCourses(h:Home){
 const d=h.courseDesk;
 if(!d?.enrolled.length)return '';
 const seen=new Set<string>();
 const active=d.active.slice(0,4);
 const due=d.deadlines.filter(r=>!active.some(a=>a.courseId===r.courseId&&!a.drillTaskId&&a.setId===r.setId)).slice(0,4);
 const actions=(d.actions||[]).slice(0,5);
 return `<section class="card desk-today"><div class="line"><h2>Мои курсы</h2>${href('courses','Все курсы '+icon('arrow',15),'textbtn')}</div>
 <div class="actions desk-pills">${d.enrolled.map(cid=>href('courses/'+cid,esc(course(cid)),'btn soft')).join('')}</div>
 ${active.map(r=>linkRow(r,r.expiresAt?'До '+date(r.expiresAt):`Продолжить · ${r.answered} из ${r.taskCount}`)).join('')}
 ${[...actions,...due].filter(r=>{const key=r.href+'|'+r.title;if(seen.has(key))return false;seen.add(key);return true;}).map(r=>linkRow({...r,learner:undefined},(actionLabel[r.kind||'']||'Курсовая работа')+(r.dueAt?' · '+(late(r.dueAt)?'просрочено':'до '+date(r.dueAt??null)):''))).join('')}
 ${!active.length&&!due.length&&!actions.length?'<p class="muted desk-empty">Можно открыть программу или начать с диагностики.</p>':''}</section>`;
}
