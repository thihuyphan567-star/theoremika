import type {CourseDesk} from './course-desk.js';
import {inDemo,localNotice,provisionForm,profileActions,teacherActions,studentActions} from './identity.js';
import type {Draft} from './drafts.js';
import {nonempty,isShared} from './drafts.js';

export type SkillID='coordinates'|'slope'|'intercept';
export type Evidence={work_id:string;attempt_id:string;title:string;family:string;day:string;kind:'independent'|'assisted'|'mistake'|'void';reason:string};
export type Skill={open_id:string|null;challenge:{title:string;minutes:number;work_id:string|null}|null;pending:boolean;postponed:boolean;id:SkillID;title:string;description:string;prerequisites:SkillID[];status:'empty'|'learning'|'independent'|'confirmed';freshness:'none'|'fresh'|'due'|'overdue';next_date:string|null;reason:string;available:boolean;need_help:boolean;remaining:number;evidence:Evidence[]};
export type Recommendation={skill_id:SkillID;title:string;reason:string;minutes:number;work_id:string|null;due:boolean};
export type Learning={skills:Skill[];recommendations:Recommendation[];xp:number;level:number;achievements:string[];as_of:string};
export type User={id:string;name:string;email:string;role:'teacher'|'student'};
export type Status='issued'|'pending'|'clarify'|'accepted';
export type Person={id:string;name:string;email:string;enabled?:boolean;claimed?:boolean;state:'new'|'waiting'|'expired'|'connected';invite:string|null;expires_at:string|null};
export type TaskType='written'|'number'|'choice'|'matrix';
export type BankItem={challenge?:boolean;skill_id:SkillID|null;familyId:string;practice:boolean;version:string;ordinal:number;sourceId:string;externalId:string;title:string;prompt:string;type:TaskType;options?:string[];answer?:string|string[][];criterion:string;minutes:number;hint:string;skill:string;requires_photo:boolean};
export type Group={id:string;name:string;goal:string};
export type Member={group_id:string;student:string;joined_at:string;left_at:string|null};
export type Lesson={meeting_url?:string|null;course_id?:string|null;course_week?:number|null;id:string;group_id:string;group_name:string;title:string;goal:string;duration:number;starts_at:string;cancelled:boolean};
export type Mark={lesson_id:string;student:string;status:'present'|'absent'|'late'|'excused'};
export type Work={challenge?:boolean;skill_id:SkillID|null;familyId:string;practice:boolean;has_hint:boolean;hint_used:boolean;voided:boolean;id:string;version:string;title:string;prompt:string;student:string;learner:string;tutor:string;issued_at:string;requires_photo:boolean;
 group_id:string|null;set_id:string|null;set_title:string|null;slot:number|null;type:TaskType;options:string[]|null;skill:string|null;minutes:number;due_at:string|null;late:boolean;automatic:boolean;revision:number;bank_ordinal:number|null;
 status:Status;latest:string|null;ordinal:number|null;received_at:string|null;reviewed_at:string|null};
export type Review={decision:'accepted'|'clarify';question:string;reason:string;reviewed_at:string;automatic:boolean;author:string;revision:number};
export type Attempt={id:string;history:Review[];automatic:boolean;ordinal:number;receipt:string;received_at:string;decision:'accepted'|'clarify'|null;version:string;previous:string|null;question:string|null;reviewed_at:string|null;photo_id:string|null;answer:string};
export type Detail=Work&{credit_history?:{voided:boolean;reason:string;recorded_at:string}[];attempts:Attempt[];criterion?:string;key?:string|string[][]};
export type Home={courseDesk?:CourseDesk;learning?:Learning;class_learning?:Record<string,Learning>;user:User;works:Work[];students:Person[];groups:Group[];memberships:Member[];lessons:Lesson[];attendance:Mark[];bank:BankItem[];
 sets:{id:string;title:string;group_id:string;lesson_id:string|null;due_at:string;issued_at:string}[];
 notes:{student:string;note:string;action:string;deadline:string|null}[]};
export type Link={id:string;token:string;expires_at:string;student:string};

const symbols:Record<string,string>={
 courses:'M2 5Q8 3 12 6Q16 3 22 5V20Q16 18 12 21Q8 18 2 20ZM12 6V21M5 9Q7 8.5 9 9.5M5 13Q7 12.5 9 13.5',
 menu:'M4 6h16M4 12h16M4 18h16', 
 sun:'M12 7a5 5 0 1 1-.01 0M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
 moon:'M20.96 13.09A9 9 0 1 1 10.91 3.04a7.7 7.7 0 0 0 10.05 10.05Z',
 screen:'M2.5 4h19v13h-19zM12 17v3M8 20h8',
 dial:'M12 3a9 9 0 1 1-9 9M12 7a5 5 0 1 1-5 5M3 5l2 2 4-5',
 
 compass:'M12 3a1.7 1.7 0 1 1-.1 0m-1 3-7 15M13 6l7 15M5 11c0 5 10 7 15 1',
 flask:'M9 3h6M10 3v6L3.5 18a2 2 0 0 0 1.7 3h13.6a2 2 0 0 0 1.7-3L14 9V3M7 14c5-2 6 2 10 0',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 target:'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12 22 2m-5 0v5h5',
 graph:'M4 3v17h17M7 14l4-5 4 2 6-7',
 tree:'M10 3h4v4h-4zM3 16h6v5H3zM15 16h6v5h-6zM12 7v5H6v4m6-4h6v4',
 bookmark:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
 badge:'M8 15 6 22l6-3 6 3-2-7M12 2a7 7 0 1 0 .1 0',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 search:'M11 3a8 8 0 1 0 .01 0M17 17l4 4',
 star:'m12 2 3 6.4 7 .9-5 5 .9 7-5.9-3.1-6 3.1 1-7-5-5 7-.9z',
 up:'M6 15l6-6 6 6',right:'M9 5l7 7-7 7',info:'M12 2a10 10 0 1 0 .01 0M12 11v5m0-9v.1',
 idea:'M10 21h4m-5-4v-1a7 7 0 1 1 6 0v1Zm3-1v-5m-2-1 2 2 2-2',

 bolt:'M13 2 4 14h7l-1 8 10-13h-8z',matrix:'M8 3H4v18h4M16 3h4v18h-4M9 9h.1M15 9h.1M9 15h.1M15 15h.1',
 spark:'M11 3c0 6 3 9 9 9-6 0-9 3-9 9 0-6-3-9-9-9 6 0 9-3 9-9ZM19 2v5M16.5 4.5h5',
 down:'m6 9 6 6 6-6',chart:'M4 20h17M6 16v-4M12 16V4M18 16V8',
 arrow:'M4 12h16M14 6l6 6-6 6',
 'home':'M3 11 12 3l9 8v9H3z M9 20v-7h6v7',people:'M9 3a4 4 0 1 1-.1 0M2 21v-2a7 5 0 0 1 14 0v2M16 4q6 3 0 7M18 15q4 1 4 6',
 book:'M4 5q0-2 2-2h14v18H6q-2 0-2-2z M8 3v18M12 8h4M12 12h3',
 edit:'M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4M12 21h9',
 check:'M4 12l5 5L20 6',
 calendar:'M5 5h14q2 0 2 2v13H3V7q0-2 2-2M7 3v4M17 3v4M3 10h18',
 image:'M3 5h18v15H3ZM3 17l5-5 5 5 3-3 5 5M16 8a1.6 1.6 0 1 1-.1 0',
 close:'M5 5l14 14M5 19 19 5',copy:'M9 8h11v13H9zM5 16H3V3h11v2',
 plus:'M4 12h16M12 4v16',zoom:'M10 3a7 7 0 1 1-.1 0M15 15l6 6M7 10h6M10 7v6',
 clock:'M12 2a10 10 0 1 1-.1 0M12 6v6l4 2',
 chat:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',logout:'M9 4H4v16h5M10 12h11M16 7l5 5-5 5',
 refresh:'M4 8a9 9 0 1 1 0 8M4 3v6h6',back:'M15 5l-7 7 7 7',key:'M9 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10M14 10h8v4M18 10v3'
};
export const icon=(key:string,n=19)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[key]}"/></svg>`;
export const esc=(v:unknown)=>String(v??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]!));
const dates=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
export const date=(v:string|null)=>v?dates.format(new Date(v)):'';
export const button=(action:string,label:string,cls='btn')=>`<button type="button" class="${cls}" data-do="${action}">${label}</button>`;
export const href=(hash:string,label:string,cls='btn')=>`<a href="#${hash}" class="${cls}">${label}</a>`;
export const submit=(label:string,cls='btn primary')=>`<button class="${cls}" type="submit">${label}</button>`;
export const message=()=>'<div class="feedback" role="alert" id="feedback"></div>';
const brand=()=>`<a href="#today" aria-label="Теоремика, сегодня" class="brand"><img width="40" height="40" alt="" src="/mark.svg"><span>Теоремика</span></a>`;
export const back=(place='today',label='Сегодня')=>href(place,icon('back',15)+label,'crumb');
const quote=(txt:string)=>`<div class="question"><strong>${icon('chat')} Вопрос преподавателя</strong><p class="pre">${esc(txt)}</p></div>`;
export const head=(tag:string,h:string,desc='')=>`<div class="page-title"><div class="kicker">${tag}</div><h1>${h}</h1>${desc?`<p>${desc}</p>`:''}</div>`;
const nav=(key:string,l:string,i:string,current:string,count=0,secondary=false)=>`<a class="navbtn ${secondary?'secondary':''}" href="#${key}" ${current===key?'aria-current="page"':''}>${icon(i,21)}${key==='lab'?'<span class="full-lab">Лаборатория</span><span class="short-lab">Опыты</span>':`<span>${l}</span>`}${count?`<em>${count}</em>`:''}</a>`;
export const initials=(n:string)=>esc(n.split(' ').map(w=>w[0]).slice(0,2).join(''));
const roleText=(u:User)=>u.role==='teacher'?'Преподаватель':'Ученик';
const preferences=new Map<string,boolean>();
export function preference(user:string,name:string,on?:boolean){
 const key='theoremika:'+user+':'+name;
 if(on!==undefined){preferences.set(key,on);if(!isShared())try{localStorage.setItem(key,on?'1':'0')}catch{}}
 if(preferences.has(key))return !!preferences.get(key);
 if(!isShared())try{return localStorage.getItem(key)==='1'}catch{}
 return false;
}
export function clearPreferences(){preferences.clear()}
export const hasPin=(h:Home,id:string)=>preference(h.user.id,'pin:'+id);
export const pinButton=(h:Home,id:string)=>`<button data-do="pin:${id}" aria-pressed="${hasPin(h,id)}" class="bookmark btn" type="button">${icon('bookmark',17)} ${hasPin(h,id)?'В закладках':'В закладки'}</button>`;
/** Full selector in profile/sign-in; a one-tap night mode in the compact header. */
function appearance(placement=''){
 const current=typeof document==='undefined'?'auto':document.documentElement?.dataset?.theme||'auto';
 const choices=[['light','Светлая','sun'],['dark','Тёмная','moon'],['auto','Авто','screen']];
 return `<div class="appearance ${placement}" role="group" aria-label="Оформление">
 ${choices.map(([value,name,shape])=>`<button type="button" data-do="theme" data-val="${value}" aria-pressed="${value===current}" aria-label="${value==='auto'?'Как на устройстве':name+' тема'}" title="${value==='auto'?'Как на устройстве':name+' тема'}">${icon(shape,17)}<span>${name}</span></button>`).join('')}</div>`;
}
export function shell(h:Home,route:string,html:string){
 const t=h.user.role==='teacher',tab=route==='section'?'lab':['issue','person'].includes(route)?'groups':route==='lesson'?'schedule':route==='work'?(t?'queue':'practice'):['compose','import','editor'].includes(route)?'studio':route;
 const count=h.works.filter(w=>t?w.status==='pending':w.status==='clarify').length+(t?(h.courseDesk?.review.length||0):0);
 const xp=route!=='courses'&&!t&&h.learning&&!preference(h.user.id,'quiet')?href('progress',icon('badge',20)+`<span class="grow">Уровень ${h.learning.level}</span><b>${h.learning.xp} XP</b>`,'xp-mini'):'';
 return `<header class="rail">${brand()}
 <nav aria-label="Разделы">${nav('today','Сегодня','grid',tab)}${nav('courses','Курсы','courses',tab)}${t?
 nav('groups','Группы','people',tab)+nav('queue','Проверка','check',tab,count)+nav('studio','Студия','edit',tab):
 nav('practice','Практика','layers',tab,count)+nav('progress','Навыки','tree',tab)+nav('notebook','Тетрадь','book',tab)}
 ${nav('lab','Лаборатория','flask',tab)}${nav('schedule','Расписание','calendar',tab,0,true)}${t?nav('students','Доступ','key',tab,0,true):''}
 <button type="button" class="navbtn nav-more ${['notebook','lab','schedule','studio','students'].includes(tab)?'is-active':''}" data-do="more" aria-haspopup="dialog">${icon('menu',21)}<span>Ещё</span></button></nav>
 <div class="me">${xp}${appearance('sidebar-theme')}${href('schedule',icon('calendar',22)+'<span class="sr">Расписание</span>','mobile-date square')}
 <button type="button" class="user" aria-label="Профиль и выход" data-do="profile"><span class="avatar">${initials(h.user.name)}</span><span class="user-name">${esc(h.user.name.split(' ')[0])}<small>${roleText(h.user)}</small></span>${icon('down',15)}</button></div></header>
 <div class="stage"><main id="content" class="wrap" tabindex="-1">${html}</main>
 <footer class="wrap foot">${inDemo()?'<span>Теоремика · Тестовый кабинет</span><span>Только вымышленные данные</span>':'<span>Теоремика · Личный кабинет</span>'}</footer></div>`;
}
export function moreSections(h:Home){
 const t=h.user.role==='teacher';
 const links=t?[['studio','Студия заданий','edit'],['students','Ученики и доступ','key']]:[['notebook','Тетрадь','book']];
 links.push(['lab','Лаборатория','flask'],['schedule','Расписание','calendar']);
 return `<h2 id="modal-title">Все разделы</h2><div class="co-extra">${links.map(([route,name,shape])=>href(route,icon(shape,20)+'<span class="grow">'+name+'</span>'+icon('right',16),'entry inset')).join('')}</div>`;
}
export function profile(u:User){
 const quiet=preference(u.id,'quiet');
 return `<h2 id="modal-title">${esc(u.name)}</h2><p>${roleText(u)} · ${esc(u.email)}</p><div class="theme-field"><strong>Оформление</strong>${appearance()}</div>${u.role==='student'?`<p>${isShared()?'На общем устройстве черновики разовых заданий исчезнут при выходе.':'Черновики разовых заданий и закладки хранятся в этом браузере для этого аккаунта.'} Черновики в курсах сохраняются на сервере.</p>${button('quiet',icon('badge')+(quiet?' Показывать опыт':' Скрыть опыт и награды'),'btn soft')}${href('notebook',inDemo()?'Приглашения и тетрадь':'Тетрадь','textbtn')}`:href('students','Ученики и приглашения','textbtn')}${profileActions(u.role)}${button('logout',icon('logout')+' Выйти из аккаунта','btn')}`;
}
export function login(link=false){
 return `<div class="gate"><main class="signin" id="content" tabindex="-1">
 <div class="intro">${brand()}<img class="login-art" width="448" height="360" src="/surface.svg" alt=""><div class="introtext"><span class="kicker">Атлас знаний</span><h2>От вопроса<br>до открытия.</h2></div></div>
 <form id="login" class="stack">${appearance('login-theme')}<div><h1>${link?'У тебя приглашение':'Вход в кабинет'}</h1><p>${link?'Войди с адресом, который указал преподаватель.':inDemo()?'Войди с тестовыми данными.':'Введи адрес и пароль своего аккаунта.'}</p></div>
 ${inDemo()&&!link?`<div class="quick-login">${button('demo:sasha',icon('book')+' Ученик')}${button('demo:teacher',icon('edit')+' Учитель')}</div>`:''}
 <label>Электронная почта<input type="email" name="email" autocomplete="username" placeholder="name@example.test" required></label>
 <label>Пароль<input type="password" name="password" autocomplete="current-password" maxlength="200" required></label>
 <label class="tick"><input name="shared" type="checkbox">Общее устройство</label>
 ${inDemo()?'':'<label class="tick"><input name="remember" type="checkbox">Запомнить на 30 дней · только личное устройство</label>'}
 <small>Ответы в курсах автоматически сохраняются на сервере. На общем устройстве черновики обычных заданий останутся только в этой вкладке до выхода.</small>
 ${message()}${submit('Войти')}<small>${inDemo()?'Используй только вымышленные данные.':'Впервые на сайте? Открой личную ссылку от преподавателя. Для сброса пароля обратись к владельцу установки.'}</small></form>
 </main></div>`;
}
export const statusText={issued:'Выдано',pending:'На проверке',clarify:'Нужно уточнить',accepted:'Принято'};
export const status=(w:Work,draft=false)=>`<span class="pill ${w.status}">${draft&&w.status==='issued'?'Черновик':statusText[w.status]}</span>`;
const who=(w:Work,t:boolean)=>esc(t?w.learner:w.practice?'Самостоятельная практика':w.tutor);
export const manualLink=()=>`<form id="manual-link" class="stack"><label>Ссылка от преподавателя<input name="link" autocomplete="off" required placeholder="Вставь ссылку или код"></label>${submit('Открыть приглашение')}${message()}</form>`;
function inviteForm(p:Person,renew=false){
 return `<form id="invite-${p.id}" class="stack slim">
  <label>Срок действия<select name="minutes"><option value="15">15 минут</option><option value="60" selected>1 час</option><option value="1440">24 часа</option></select></label>
  ${submit(renew?'Заменить ссылку':'Создать приглашение',renew?'btn':'btn primary')}</form>`;
}
export function students(h:Home,link:Link|null){
 const filter=h.students.length>=4?`<div class="line"><label class="find"><span class="sr">Поиск по имени или почте</span>${icon('search',18)}
 <input id="search" type="search" placeholder="Поиск по имени или почте"></label>
 <select id="state" class="fit" aria-label="Статус доступа">
 <option value="">Все статусы</option><option value="connected">Присоединились</option><option value="waiting">Ждут входа</option>
 <option value="expired">Ссылка истекла</option><option value="new">Без ссылки</option><option value="paused">Вход закрыт</option></select></div>
 <p class="empty" id="no-results" hidden>Никого не нашли. Проверь имя или измени фильтр.</p>`:'';
 const sorted=[...h.students].sort((a,b)=>Number(b.id===link?.student)-Number(a.id===link?.student)||
  Number(a.state==='connected')-Number(b.state==='connected')||a.name.localeCompare(b.name,'ru'));
 return back('groups','Группы')+head('Доступ','Ученики','Приглашение можно принять только с указанным адресом.')+`<div class="stack">
 ${teacherActions(h.groups,h.students.filter(p=>p.state==='connected'))}${inDemo()?'':provisionForm()}${message()}${filter}<div class="person-grid">${sorted.map(p=>{
 const pending=p.state==='waiting',joined=p.state==='connected',paused=p.enabled===false,shown=link?.student===p.id&&pending&&link.id===p.invite;
 return `<section class="card person stack" data-search="${esc((p.name+' '+p.email).toLowerCase())}" data-state="${paused?'paused':p.state}">
 <div class="line"><span class="avatar">${initials(p.name)}</span><span class="pill ${joined&&!paused?'accepted':'issued'}">${paused?'Вход закрыт':joined?'Присоединился':pending?'Ждёт входа':p.state==='expired'?'Срок истёк':'Нет приглашения'}</span></div>
 <div><h2>${esc(p.name)}</h2><p>${esc(p.email)}</p></div>
 ${joined?(paused?'':studentActions(p.id,p.name)+href('issue/'+p.id,'Разовое задание','btn'))+(inDemo()?'':button((paused?'resume-access:':'suspend:')+p.id,paused?'Вернуть доступ':'Приостановить доступ','textbtn')):pending?`<p>Ссылка действует до ${date(p.expires_at)}.</p>
 ${shown?`<label>Ссылка для ученика<input id="invite-link" readonly value="${esc(location.origin)}/#${p.claimed===false?'activate':'invite'}/${esc(link.token)}"></label>${button('copy',icon('copy')+' Скопировать ссылку','btn primary')}${localNotice()}`:
 `<details><summary>Нужна новая ссылка?</summary><p>Предыдущая ссылка сразу перестанет работать.</p>${inviteForm(p,true)}</details>`}
 ${href('issue/'+p.id,'Разовое задание')}${button('revoke:'+p.invite,'Отозвать ссылку','textbtn')}`:inviteForm(p)}</section>`;
 }).join('')}</div></div>`;
}
export function invitation(h:Home){
 const t=h.user.role==='teacher';
 return `<section class="card blank stack"><span class="icon-box">${icon('key',25)}</span><h1>Приглашение</h1><p>Вход: ${esc(h.user.email)}.</p>
 ${t?'<p>Это приглашение для ученика. Войди под его аккаунтом.</p>':button('accept-link','Принять приглашение','btn primary')}${message()}
 ${button('logout','Войти с другим адресом')}${href('today','Вернуться в кабинет','textbtn')}</section>`;
}
export function issue(h:Home,id:string){
 const p=h.students.find(p=>p.id===id);
 if(p?.enabled===false)return back('students','Ученики')+'<p>Вход ученика приостановлен. Сначала верни доступ в карточке ученика.</p>';
 if(!p||!['waiting','connected'].includes(p.state))return back('students','Ученики')+'<p>Создай новое приглашение для ученика.</p>';
 return `<div class="narrow">${back('students','Ученики')}${head('Одно задание','Выдать работу')}
 <form id="issue" class="card stack"><div class="recipient"><span class="avatar">${initials(p.name)}</span><div><strong>${esc(p.name)}</strong><small>${esc(p.email)}</small></div></div>
 <label>Название<input name="title" maxlength="120" placeholder="Например, наклон прямой" required></label>
 <label>Условие<textarea name="prompt" rows="6" maxlength="5000" placeholder="Напиши условие и объясни, что важно показать в решении." required></textarea></label>
 ${button('example','Вставить пример с дробью','textbtn')}
 <label class="tick"><input type="checkbox" name="required">Обязательно приложить фото решения</label>
 <small>После выдачи эта версия условия сохранится вместе со всеми ответами.</small>${message()}
 <div class="actions">${submit('Выдать задание')}${href('students','Отмена','textbtn')}</div></form></div>`;
}


export function preview(photo:string){
 return `<button type="button" class="snapshot" data-do="zoom" aria-label="Увеличить фотографию решения"><img src="${esc(photo)}" alt="Фотография решения"><span>${icon('zoom')} Увеличить</span></button>`;
}
export const math=(prompt:string)=>esc(prompt).replace(/\[\s*([−\-\d./]+)\s*,\s*([−\-\d./]+)\s*;\s*([−\-\d./]+)\s*,\s*([−\-\d./]+)\s*\]/g,
 (_m,a,b,c,d)=>`<span class="matrix" role="math"><span><i>${a}</i><i>${b}</i></span><span><i>${c}</i><i>${d}</i></span></span>`).replace(/(^|[\s(=+−-])([−-]?\d{1,5})\/([1-9]\d{0,4})(?=[\s,.!?)=]|$)/g,
 (_m,l,a,b)=>`${l}<span class="frac" role="math" aria-label="${a} делить на ${b}"><span>${a}</span><span>${b}</span></span>`);
const receipt=(a:Attempt)=>`<div class="receipt"><span>${icon('check',16)} Получено сервером</span>${date(a.received_at)}
 <details><summary>Квитанция</summary><code>${a.receipt}</code><small>Версия задания: ${a.version}</small></details></div>`;
function renderAnswer(answer:string){
 if(answer.startsWith('[[')){
  try{const x=JSON.parse(answer);if(Array.isArray(x)&&x.length===2&&x.every(y=>Array.isArray(y)&&y.length===2))return math(`[${x[0].join(', ')}; ${x[1].join(', ')}]`)}catch{}
 }
 return math(answer);
}
function record(a:Attempt){
 return `<article class="card record stack">
 <div class="line"><h3>Попытка ${a.ordinal}</h3><span class="pill ${a.decision||'pending'}">${statusText[a.decision||'pending']}</span></div>
 ${a.answer?`<div class="pre answer">${renderAnswer(a.answer)}</div>`:''}${a.photo_id?preview('/api/photos/'+a.photo_id):''}
 ${a.automatic?`<div class="notice ${a.decision==='accepted'?'good':''}">${icon('bolt')} ${a.decision==='accepted'?'Автопроверка: верно.':esc(a.question)}</div>`:a.decision==='clarify'?quote(a.question||''):a.decision==='accepted'&&a.question?`<div class="question"><strong>Комментарий преподавателя</strong><p class="pre">${esc(a.question)}</p></div>`:''}
 ${a.history.length>1?`<details class="record-log" open><summary>Пересмотр · ${a.history.length-1}</summary>${a.history.map(r=>`<p><b>${statusText[r.decision]}</b> · ${esc(r.author)}, ${date(r.reviewed_at)}</p>${r.reason?`<p>Причина: ${esc(r.reason)}</p>`:''}${r.question?`<p>${esc(r.question)}</p>`:''}`).join('')}</details>`:''}
 ${receipt(a)}${a.reviewed_at?`<small>Проверено · ${date(a.reviewed_at)}</small>`:''}</article>`;
}
export function attach(d:Draft,url:string){
 return `${d.photo?preview(url):''}<div class="actions attach">${button('select-photo',icon('image')+(d.photo?' Заменить снимок':' Прикрепить фото'))}${d.photo?button('remove-photo','Убрать','textbtn'):''}</div><input hidden type="file" id="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"><small>JPEG, PNG или WebP. Для теста используй вымышленное решение.</small>`;
}
const retryText=(d:Draft)=>d.photo?'Не удалось подтвердить загрузку фото. Ответ и снимок остались на устройстве.':'Подтверждения сервера нет. Повтори отправку: вторая копия не появится.';
export function shortAnswer(w:Pick<Work,'type'|'options'>,answer=''){
 if(w.type==='number')return `<label>Ответ<input name="answer" value="${esc(answer)}" maxlength="95" required placeholder="Например, −0,5 или −1/2" autocomplete="off"></label>`;
 if(w.type==='choice')return `<fieldset class="choices"><legend>Выбери один вариант</legend>${w.options!.map(o=>`<label class="tick"><input type="radio" name="answer" required value="${esc(o)}" ${o===answer?'checked':''}>${esc(o)}</label>`).join('')}</fieldset>`;
 let values:string[]=[];try{values=JSON.parse(answer).flat()}catch{}
 return `<fieldset class="choices"><legend>Заполни матрицу</legend><div class="inputgrid">${[0,1,2,3].map(i=>`<input name="cell" aria-label="Строка ${1+Math.floor(i/2)}, столбец ${1+i%2}" placeholder="a${['₁₁','₁₂','₂₁','₂₂'][i]}" value="${esc(values[i])}" maxlength="95" autocomplete="off" required>`).join('')}</div></fieldset>`;
}
function editor(w:Detail,d:Draft,url:string){
 return `<form id="answer" class="card stack"><div class="line"><h2>${w.latest?'Уточни решение':'Твоё решение'}</h2><span id="draft-tag" class="pill issued">Черновик</span></div>
 ${w.type!=='written'?shortAnswer(w,d.answer):`<label>${w.latest?'Ответ на вопрос':'Текст решения'}<textarea maxlength="12000" name="answer" rows="6" placeholder="Напиши ответ или приложи снимок тетради.">${esc(d.answer)}</textarea></label>`}
 <div id="save-status" class="small">${isShared()?'Общее устройство. Не закрывай вкладку до сдачи.':nonempty(d)?'Черновик восстановлен на этом устройстве.':'До отправки ответ виден только тебе.'}</div>
 ${w.type==='written'?`<div class="stack photo-box"><strong>Фото решения${w.requires_photo?' · обязательно':''}</strong><div id="attachment" class="stack slim">${attach(d,url)}</div></div>`:'<small>Ответ проверяется автоматически. Проверка не оценивает ход решения.</small>'}
 <div class="progress" role="status" id="progress"></div><div class="feedback" role="alert" id="feedback">${d.pending?retryText(d):''}</div>
 <button id="submit-answer" type="submit" class="btn primary">${d.pending?'Повторить отправку':w.latest?'Отправить исправление':'Отправить решение'}</button>
 <small>${d.pending?'При повторе сервер сверит квитанцию.':'После отправки дождись квитанции.'}</small></form>`;
}
function reviewForm(w:Detail,revisit=false){
 const a=w.attempts.at(-1)!;
 const reviewKey=w.id+':'+w.latest+':'+w.revision;
 return `<form class="card stack" id="review" data-key="${reviewKey}">
 <h2>${revisit?'Пересмотр':'Проверка'}</h2>
 ${w.key?`<p><b>Ключ:</b> ${renderAnswer(typeof w.key==='string'?w.key:JSON.stringify(w.key))}</p>`:''}
 ${w.criterion?`<p class="pre"><b>Критерий:</b> ${esc(w.criterion)}</p>`:''}
 ${revisit?`<small>Текущее решение: ${statusText[a.decision!]}. Предыдущая запись сохранится. Причину увидит ученик.</small>
 <label>Причина пересмотра<input name="reason" minlength="3" maxlength="800" required></label>`:''}
 ${!revisit?`<div class="question-prompts">${['Первый шаг','Проверка','Иной способ'].map((l,i)=>button('suggest:'+i,l,'tag')).join('')}</div>`:''}
 <label>Вопрос или комментарий<textarea name="question" maxlength="3000" rows="4" placeholder="Например: что произойдёт, если поменять множители местами?"></textarea></label>
 <small>Для возврата задай вопрос. При принятии комментарий необязателен.</small>
 ${!revisit&&a.photo_id?button('retake','Попросить новый снимок','textbtn'):''}
 ${message()}<div class="stack slim"><button class="btn primary" type="submit" value="accepted">${icon('check')} Принять решение</button><button type="submit" value="clarify" class="btn">${icon('chat')} Вернуть с вопросом</button></div></form>`;
}
export function work(h:Home,w:Detail,d:Draft,url:string,other:Draft|null){
 const t=h.user.role==='teacher',attempts=[...w.attempts].reverse(),editing=!t&&['issued','clarify'].includes(w.status),rating=t&&w.status==='pending';
 const queue=h.works.filter(q=>q.id!==w.id&&q.status==='pending'&&q.set_id===w.set_id&&q.slot===w.slot).sort((a,b)=>Date.parse(a.received_at!)-Date.parse(b.received_at!));
 const next=h.works.filter(q=>q.id!==w.id&&['issued','clarify'].includes(q.status)&&q.set_id===w.set_id&&q.practice===w.practice).sort((a,b)=>(a.slot||0)-(b.slot||0))[0];
 const canRevise=t&&['clarify','accepted'].includes(w.status);
 const notes=editing?'':w.status==='pending'&&!t?'Работу получил сервер. Теперь ход преподавателя.':w.status==='accepted'?'Решение принято. Обе стороны видят историю работы.':t&&w.status==='clarify'?'Вопрос доставлен в кабинет ученика. Ждём исправление.':t&&w.status==='issued'?'Ожидаем решение ученика. Черновики видны только ему.':'';
 const stale=other?`<aside class="card stack"><strong>На этом устройстве остался другой черновик</strong><p>В истории уже есть новая попытка. Этот текст не заменит её.</p>${other.answer?`<p class="pre">${esc(other.answer)}</p>`:''}${other.photo?button('other-photo','Посмотреть снимок'):''}${button('clear-other','Удалить этот черновик','textbtn')}</aside>`:'';
 const facts=t?h.class_learning?.[w.student]:h.learning;
 const skill=facts?.skills.find(s=>s.id===w.skill_id),fact=skill?.evidence.find(e=>e.work_id===w.id&&e.attempt_id===w.latest);
 const hint=!t&&w.has_hint&&(editing||w.hint_used)?`<div id="work-hint" class="work-hint">${button('hint',icon('idea',17)+(w.hint_used?' Показать подсказку снова':' Взять подсказку'),'btn soft')}${w.skill_id&&!w.hint_used?'<small>С подсказкой можно сдать работу, но решение не будет самостоятельным.</small>':''}</div>`:'';
 const trace=skill?`<section class="card skill-trace stack slim"><div class="line"><strong>${esc(skill.title)}</strong>${href(t?'person/'+w.student:'progress/'+skill.id,'К навыкам '+icon('arrow',15),'textbtn')}</div>
 ${fact?`<p>${esc(fact.reason)}</p>`:''}
 ${w.credit_history?.length?`<details><summary>Изменения зачёта · ${w.credit_history.length}</summary>${w.credit_history.map(c=>`<small>${c.voided?'Исключено':'Восстановлено'} · ${date(c.recorded_at)}</small><p>${esc(c.reason)}</p>`).join('')}</details>`:''}
 ${t&&canRevise?button('credit',w.voided?'Вернуть в карту навыков':'Исключить из карты навыков','textbtn'):''}</section>`:'';
 const version=`<section class="task card"><div class="line"><strong class="accent">Условие задания</strong>${status(w)}</div>${w.set_id?`<small>№ ${w.slot} · ${esc(w.set_title)} · ${w.minutes} мин</small>`:w.practice?`<small>${w.challenge?'Задача со звёздочкой':'Тренировка'} · ${w.minutes} мин</small>`:''}<p class="pre prompt">${math(w.prompt)}</p>
 <small>${w.practice?'Открыто':'Выдано'} ${date(w.issued_at)} · Версия ${w.version.slice(0,8)}${w.requires_photo?' · Фото обязательно':''}</small>${w.due_at?`<small>До ${date(w.due_at)}${w.late?' · Сдано позже срока':!w.latest&&Date.parse(w.due_at)<Date.now()?' · Срок прошёл, ответ всё ещё можно отправить':''}</small>`:''}
 ${hint}${w.options&&!editing?`<small>Варианты: ${w.options.map(esc).join(' · ')}</small>`:''}</section>`;
 const out=t?back('queue/'+(w.set_id||'all')+'~'+(w.slot||'all'),'Проверка'):back('practice','Практика');
 return `<div class="line">${out}${t&&queue.length?href('work/'+queue[0].id,'Дальше · '+esc(queue[0].learner)+icon('arrow'),'textbtn'):!t&&!editing&&next?href('work/'+next.id,'Следующее задание '+icon('arrow'),'textbtn'):''}</div><div class="line page-top">${head(who(w,t),esc(w.title))}<div class="actions">${!t?pinButton(h,w.id):''}${!editing?button('refresh',icon('refresh')+' Обновить'):''}</div></div>
 ${notes?`<div class="notice ${w.status==='accepted'?'good':''}">${icon(w.status==='accepted'?'check':'clock')}${notes}</div>`:''}
 <div class="workspace ${editing||rating||canRevise?'split':''}">
 <div class="stack">${version}${stale}
 ${attempts.length?`<section class="stack">
 ${attempts.length>1?`<div class="line"><h2>История решения</h2>${button('compare','Сравнить попытки')}</div>`:''}
 ${record(attempts[0])}${attempts.length>1?`<details class="past" ${rating?'open':''}><summary>Предыдущие попытки · ${attempts.length-1}</summary><div class="stack">${attempts.slice(1).map(record).join('')}</div></details>`:''}</section>`:''}${trace}</div>
 ${editing?editor(w,d,url):rating?reviewForm(w):canRevise?`<details class="past"><summary>Пересмотреть решение</summary>${reviewForm(w,true)}</details>`:''}</div>`;
}
export function compare(w:Detail){
 const [a,b]=w.attempts.slice(-2);
 return `<h2 id="modal-title">Сравнение попыток</h2><div class="comparison">${record(a)}${record(b)}</div>`;
}


export function creditChange(w:Detail){
 return `<form id="credit" class="stack"><h2 id="modal-title">${w.voided?'Вернуть в карту навыков?':'Исключить из карты навыков?'}</h2><p>Изменится зачёт работы «${esc(w.title)}». Попытки и решение преподавателя останутся на месте.</p>
 <label>Причина · видна ученику<textarea name="reason" minlength="3" maxlength="800" required></textarea></label>
 ${message()}${submit(w.voided?'Восстановить':'Исключить')}</form>`;
}
