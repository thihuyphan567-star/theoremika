/** Course workspace. The server alone controls access, graded answers and timers. */
import { esc, icon, initials, preference } from './ui.js';
import { uuid } from './drafts.js';
import { act, back, calcStatus, empty, err, figure, inline, keyForProblem, labels, levels, link, marks, numLessons, numMarks, numStudents, numTasks, numWorks, number, pill, progress, questionSheet, rich, runRow, shortTitle, status, tip, urgentFirst, when } from './courses-text.js';
import { RunPanel } from './courses-run.js';
import { weekInfo, schedulePanel, bindSchedule, setTime, dateMode } from './course-calendar.js';
import { mountJournal } from './course-cycle.js';
import { atlas, bindAtlas } from './course-atlas.js';
import { bindFilms, bindFilmShelf, clearFilms } from './course-media.js';
import { illustration, bindIllustration } from './course-illustrations.js';
const teacher = (env) => env.home.user.role === 'teacher';
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').trim();
const listIndex = (s) => s.replace(/^\s*(курс|математика|подготовка к|по математике)\s*[·:]?\s*/i, '');
const skillName = (c, id) => c.skills.find(s => s.id === id)?.title || 'Навык';
const title = (c) => shortTitle[c.id] || c.title;
const setIcon = { practice: 'bolt', homework: 'book', diagnostic: 'target', quiz: 'check', section: 'edit', mock: 'clock' };
const setTint = (k) => k === 'practice' ? 'teal' : k === 'mock' || k === 'section' ? 'amber' : 'sky';
const setMeta = (s) => [labels[s.kind], numTasks(s.taskCount), s.timed ? s.durationMinutes + ' мин' : null].filter(Boolean).join(' · ');
const getSkill = (c, s) => c.skills.find(x => x.id === s);
const safeID = (s) => /^[a-z0-9][a-z0-9-]{0,180}$/.test(s) ? s : '';
const epochDate = (day) => new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const option = (value, label, sel = '') => `<option value="${esc(value)}"${value === sel ? ' selected' : ''}>${esc(label)}</option>`;
const field = (key, ph) => `<label class="co-find">${icon('search', 17)}<span class="sr">${esc(ph)}</span><input id="${key}" maxlength="240" type="search" autocapitalize="off" placeholder="${esc(ph)}"></label>`;
const safeSource = (src) => {
    try {
        const u = new URL(src.url);
        if (u.protocol === 'https:' && !u.username && !u.password && /^(?:[\w-]+\.)*(?:fipi\.ru|edu\.gov\.ru|obrnadzor\.gov\.ru|publication\.pravo\.gov\.ru|pravo\.gov\.ru)$/.test(u.hostname))
            return `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">${esc(src.title)} ↗</a>`;
    }
    catch { }
    return esc(src.title);
};
function cover(id) {
    // Original compass constructions, three different families of curves.
    const p = (n) => String(parseFloat(n.toFixed(2)));
    const trace = (n, f) => Array.from({ length: n + 1 }, (_, i) => (i ? 'L' : 'M') + f(i / n).map(p).join(' ')).join('');
    let ink = '';
    if (id === 'oge') {
        ink = Array.from({ length: 14 }, (_, i) => `<path d="M${44 + i * 9},170A${148 - i * 3} ${148 - i * 3} 0 0 1 ${192 + i * 6},${22 + i * 3}L${192 + i * 6},170Z"/>`).join('') +
            '<circle cx="192" cy="170" r="118"/><path d="M42 170L192 20L342 170M192 20H350M0 87H354" stroke-dasharray="4 5"/><path d="M76 90L191 21L267 88L76 90" stroke="white" stroke-width="2"/><circle class="co-dot" cx="76" cy="90" r="6"/><circle class="co-dot" cx="267" cy="88" r="6"/>';
    }
    else if (id === 'base') {
        const cube = (x, y, d) => `<g transform="translate(${x} ${y}) scale(${d})"><path d="M0 -46L75 -4L0 38L-75 -4Z M0 38V124M75 -4V82L0 124L-75 82V-4 M0 -46V40 M-75 82L0 40L75 82" stroke-width="1.5"/><path d="M-75 -4L0 38V124L-75 82Z" fill="white" fill-opacity=".09"/></g>`;
        ink = '<path d="M0 141L253 -1M42 170L345 0M-25 110L179 -4 M20 0L337 177 M94 -1L373 155 M-43 7L258 176" stroke-dasharray="4 4"/>' + cube(123, 94, 1) + cube(273, 94, 1) + cube(198, 53, 1) + '<path d="M123 49L198 7L273 49L198 91Z" stroke="white" stroke-width="2"/><circle class="co-dot" cx="198" cy="91" r="6"/><circle class="co-dot" cx="273" cy="49" r="6"/>';
    }
    else {
        ink = Array.from({ length: 21 }, (_, i) => `<path opacity="${p(.3 + .025 * i)}" d="${trace(72, t => [t * 366 - 4, 85 + Math.sin(6.7 * t + .055 * i) * 45 + (i - 10) * (3.1 - 1.6 * Math.cos(8 * t))])}"/>`).join('') +
            '<path d="M40 143L296 33 M207 -3V171" stroke-dasharray="4 5"/>' +
            `<path d="${trace(84, t => [t * 366 - 4, 85 + Math.sin(6.7 * t + .55) * 45])}" stroke="#fff" stroke-width="2.1"/><circle cx="207" cy="${p(85 + Math.sin(6.7 * (211 / 366) + .55) * 45)}" r="6" class="co-dot"/>`;
    }
    return `<svg class="co-illustration" aria-hidden="true" viewBox="0 0 360 170" fill="none" preserveAspectRatio="xMidYMid slice"><g stroke="currentColor" stroke-opacity=".76" stroke-linejoin="round" stroke-width="1.1">${ink}</g></svg>`;
}
function catalog(cs, t) {
    const active = cs.filter(c => t ? c.pending : c.activeRun).sort((a, b) => t ? b.pending - a.pending : urgentFirst(a.activeRun, b.activeRun));
    const cards = cs.map(c => {
        const unlocked = t || c.enrolled;
        const destination = t ? c.id + '/roster' : c.id;
        const statusText = t ? numStudents(c.students) : c.enrolled ? c.progress.read || c.progress.confirmed ? 'Продолжить' : 'Начать обучение' : 'Нужен доступ';
        const subtitle = c.id === 'oge' ? '9 класс · Математика' : c.id === 'profile' ? '11 класс · Профильный уровень' : '11 класс · Базовый уровень';
        return `<article class="co-book co-${c.id}">
  <a class="co-book-link" href="#courses/${esc(c.id)}${unlocked ? '' : '/about'}" aria-label="${esc(title(c))}: ${esc(c.title)}">
  <div class="co-cover">${cover(c.id)}<span class="co-year">${c.exam.year}</span></div>
  <div class="co-binding"><div><small>${subtitle}</small><h2>${esc(title(c))}</h2></div>
  <div class="co-card-info"><span>${numLessons(c.counts.lessons)}</span><i></i><span>${numTasks(c.counts.tasks)}</span></div>
  ${!t && c.enrolled ? `<div class="co-card-skill">Подтверждено навыков: ${c.progress.confirmed} из ${c.counts.skills}</div>
  ${progress(c.progress.confirmed, c.counts.skills, 'Подтверждённые навыки')}
  <div class="co-card-read">Прочитано уроков: <strong>${c.progress.read} из ${c.counts.lessons}</strong></div>` : ''}
  <div class="co-card-cta"><span>${esc(statusText)}</span>${icon(unlocked ? 'arrow' : 'key', 19)}</div></div></a>
  ${t ? `<div class="co-book-tail">${link(destination, 'Управлять доступом')}${link(c.id + '/runs', c.pending ? 'Проверить · ' + c.pending : 'Журнал')}</div>` : ''}
  </article>`;
    }).join('');
    const totalTasks = cs.reduce((n, c) => n + c.counts.tasks, 0), mocks = cs.reduce((n, c) => n + c.counts.mocks, 0);
    return `<div class="co-heading"><div><span class="co-eyebrow">${t ? 'Кабинет преподавателя' : 'Моя библиотека'}</span><h1>Курсы</h1></div>
 <div class="co-stats"><div><b>${number(totalTasks)}</b><small>заданий</small></div><div><b>${mocks}</b><small>пробников</small></div></div></div>
 ${active.length ? `<section class="co-current"><strong>${t ? 'На проверке' : 'Продолжить решение'}</strong>${active.map(c => link(t ? c.id + '/runs/pending' : c.id + '/run/' + c.activeRun.id, esc(title(c)) + ' · ' + (t ? numWorks(c.pending) : esc(c.activeRun.title)) + ' ' + icon('arrow', 16))).join('')}</section>` : ''}
 ${cards ? `<div class="co-catalog">${cards}</div>` : empty('Курсов пока нет.')}
 <section id="cine-catalog" class="cine-shelf" hidden></section>
 <div class="co-catalog-foot"><span>${icon('courses', 23)}</span><div><h3>${t ? 'Как начать с группой' : 'С чего начать'}</h3>
 <p>${t ? 'Открой курс и добавь учеников в разделе «Группа». После записи им будут доступны теория, диагностика и тренировки. Сроки и контрольные назначаются отдельно.' : 'Выбери свой экзамен и пройди входную диагностику. Внутри курса можно перейти к любому уроку или найти одну задачу по нужному навыку.'}</p></div></div>`;
}
function about(c) {
    return `<div class="co-bread">${back('', 'Курсы')}${pill('Нужен доступ', 'amber')}</div>
  <section class="co-next co-${c.id}"><div><div class="co-eyebrow">Математика · ${c.exam.year}</div><h1>${esc(c.title)}</h1>
   <p>${numLessons(c.counts.lessons)} · ${numTasks(c.counts.tasks)}</p></div><div class="co-next-art">${cover(c.id)}</div></section>
  <section class="co-panel co-inset"><h2>О программе</h2>${rich(c.description)}
   ${tip('Попроси своего преподавателя открыть курс для твоего аккаунта. После этого обнови страницу.')}
   ${act('reload', 'Проверить доступ', 'btn primary')}</section>`;
}
function courseHeader(c, t, tab, who) {
    const tabs = [['program', 'Программа'], ['sets', 'Задания'], ['skills', 'Навыки'], ['runs', t ? 'Журнал' : 'Результаты']];
    if (t)
        tabs.push(['roster', 'Группа']);
    tabs.push(['videos', 'Видео']);
    const titleText = c.title.length > 60 ? title(c) : c.title;
    return `<div class="co-course-head co-${c.id}">
 <div class="co-bread">${back('', 'Курсы')}<span>${c.exam.year} · Математика</span></div>
 <div class="co-heading"><h1>${esc(titleText)}</h1>${!t && c.progress && !preferenceForReadOnly(c) ? `<div class="co-xp">${icon('badge', 18)}<b>${c.progress.xp} XP</b> <span>Уровень ${c.progress.level}</span></div>` : ''}</div>
 <div class="co-tabs" role="navigation" aria-label="Разделы курса">${tabs.map(([k, n]) => link(c.id + (k === 'program' ? '' : '/' + k) + (who && ['skills', 'runs'].includes(k) ? '/all/' + who.id : ''), n + (t && k === 'runs' && c.pending ? ` <em>${c.pending}</em>` : ''), 'co-tab', (k === (tab === 'practice' ? 'sets' : tab) ? 'aria-current="page"' : '') + (k === 'videos' ? ' data-cine-tab hidden' : ''))).join('')}</div>
 ${who ? `<div class="co-selected"><span class="avatar">${initials(who.name)}</span><b>${esc(who.name)}</b>${link(c.id + '/roster', 'К группе ' + icon('people', 16))}</div>` : ''}</div>`;
}
let omitBadges = false;
const preferenceForReadOnly = (_c) => omitBadges;
// Availability is broader than an assignment: most materials are open on enrolment.
const explicit = (s) => s.explicitlyAssigned ?? [];
const workBadge = (s, t) => t ? (explicit(s).length ? pill('Назначено: ' + explicit(s).length, 'sky') : '') : calcStatus(s);
function oneSet(c, s, t) {
    return link(c.id + '/set/' + s.id, `<span class="co-glyph co-${setTint(s.kind)}">${icon(setIcon[s.kind])}</span><span class="co-flex"><b>${esc(s.title)}</b><small>${esc(setMeta(s))}${esc(setTime(s))}</small></span>${workBadge(s, t)}${icon('right', 16)}`, 'co-row');
}
function lessonRow(c, l, t, n) {
    const read = !t && c.readLessons.includes(l.id);
    return link(c.id + '/lesson/' + l.id, `<span class="co-glyph co-${read ? 'teal' : 'neutral'}">${icon(read ? 'check' : 'courses')}</span><span class="co-flex"><small>Урок ${n}${read ? ' · Прочитано' : ''}<span data-cine-lesson="${esc(l.id)}"></span></small><b>${esc(l.title)}</b></span>${icon('right', 16)}`, 'co-row co-lesson-row');
}
function oneWeek(c, w, t, open) {
    const sets = c.sets.filter(s => s.week === w.number);
    const lessons = c.weeks.flatMap(w => w.lessons);
    const search = norm([w.number, w.title, w.summary, ...w.lessons.flatMap(l => [l.title, l.summary, ...l.skillIds.map(id => skillName(c, id))]), ...sets.map(s => s.title)].join(' '));
    const read = w.lessons.filter(l => c.readLessons.includes(l.id)).length;
    const count = sets.filter(s => s.run?.status === 'graded').length;
    return `<details class="co-week" id="co-week-${w.number}" data-week-search="${esc(search)}" ${open ? 'open' : ''}>
 <summary><span class="co-week-no">${String(w.number).padStart(2, '0')}</span><span class="co-flex"><b>${esc(w.title)}</b>${weekInfo(c, w, t)}
 <small>${[w.lessons.length ? (t ? numLessons(w.lessons.length) : 'Уроки: ' + read + '/' + w.lessons.length) : null, sets.length ? (t ? 'Работ: ' + sets.length : 'Работы: ' + count + '/' + sets.length) : null].filter(Boolean).join(' · ')}</small></span>
 ${!t && w.lessons.length > 0 && read === w.lessons.length && count === sets.length ? pill('Готово', 'teal') : ''}${icon('down', 17)}</summary>
 <div class="co-week-body">${rich(w.summary)}
 ${w.lessons.map(l => lessonRow(c, l, t, lessons.indexOf(l) + 1)).join('')}
 ${sets.length ? `<div class="co-rule">Задания недели</div>${sets.slice().sort((a, b) => Number(b.kind === 'diagnostic') - Number(a.kind === 'diagnostic')).map(s => oneSet(c, s, t)).join('')}` : ''}</div></details>`;
}
function skillTags(c, ids, who = '') {
    return `<div class="co-chips">${ids.map(id => link(c.id + '/skills/' + id + (who ? '/' + who : ''), esc(skillName(c, id)), 'co-chip')).join('')}</div>`;
}
function recommended(c) {
    const [rec, other] = c.recommendations.filter(r => getSkill(c, r.skillId));
    if (!rec || c.runs.some(r => r.status === 'active' && r.expiresAt) || (!c.runs.length && !c.readLessons.length && c.sets.some(s => s.kind === 'diagnostic' && s.available)))
        return '';
    const skill = getSkill(c, rec.skillId);
    return `<div class="co-recommend"><div class="co-eyebrow">${icon('target', 16)} ${['due', 'overdue'].includes(skill.freshness) ? 'Пора повторить' : c.runs.length ? 'По твоим результатам' : 'С чего начать'}</div>
 <h3>${esc(skill.title)}</h3><div>${rich(isDue(skill) ? skill.reason : skill.description)}</div><div class="actions">
 ${rec.taskId && rec.setId ? act('start:' + rec.setId + ':' + rec.taskId, 'Решить пример', 'btn soft') : rec.setId ? link(c.id + '/set/' + rec.setId, 'Перейти к работе', 'btn soft') : ''}
 ${link(c.id + '/skills/' + skill.id, 'Навык ' + icon('arrow', 15))}</div>
 ${other ? `<details><summary>Ещё один навык</summary>
  <b>${esc(skillName(c, other.skillId))}</b><div class="actions">
  ${other.taskId && other.setId ? act('start:' + other.setId + ':' + other.taskId, 'Решить пример', 'btn soft') : ''}
  ${link(c.id + '/skills/' + other.skillId, 'Навык ' + icon('arrow', 15))}</div></details>` : ''}</div>`;
}
function courseHero(c, t) {
    const focus = c.runs.filter(r => r.status === 'active').sort(urgentFirst)[0] || c.activeRun, diagnosis = c.sets.find(s => s.kind === 'diagnostic' && s.available && !s.run);
    const due = c.sets.filter(s => s.dueAt && s.available && !s.run).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))[0];
    const nextLesson = c.weeks.flatMap(w => w.lessons).find(l => !c.readLessons.includes(l.id));
    const nextSet = due || diagnosis;
    const dest = t ? c.pending ? c.id + '/runs/pending' : c.id + '/roster' :
        focus ? c.id + '/run/' + focus.id : nextSet ? c.id + '/set/' + nextSet.id : nextLesson ? c.id + '/lesson/' + nextLesson.id : c.id + '/skills';
    const text = t ? c.pending ? 'Перейти к проверке' : 'Управлять группой' : focus ? 'Продолжить' : nextSet ? 'К работе' : nextLesson ? 'Открыть урок' : 'Открыть карту';
    const name = t ? c.pending ? 'Проверка решений' : numStudents(c.students) + ' на курсе' : focus?.title || nextSet?.title || nextLesson?.title || 'Все уроки прочитаны';
    const summary = t ? c.pending ? 'Ожидают проверки: ' + c.pending : 'Выдавай задания из программы курса и следи за результатами каждого ученика.' : focus ? 'Введено ответов: ' + focus.answered + ' из ' + focus.taskCount + (focus.expiresAt ? ' · Завершится ' + when(focus.expiresAt) : '') : nextSet ? setMeta(nextSet) + (nextSet.dueAt ? ' · До ' + when(nextSet.dueAt) : '') : nextLesson?.summary || 'Выбери навык и проверь его на новом условии.';
    return `<section class="co-next co-${c.id}"><div><span class="co-eyebrow">${t ? 'Преподаватель' : focus ? 'Незавершённая работа' : nextSet?.dueAt ? 'Ближайший срок' : diagnosis ? 'Первый шаг' : 'Следующий шаг'}</span>
 <h2>${esc(name)}</h2><p>${inline(summary)}</p>${link(dest, text + ' ' + icon('arrow', 18), 'btn primary')}</div><div class="co-next-art">${cover(c.id)}</div></section>`;
}
function overview(c, t, focus = '') {
    const index = c.weeks.find(w => w.lessons.some(l => !c.readLessons.includes(l.id)))?.number || 1;
    const visible = Number(focus) || index;
    const xp = c.progress;
    return `${courseHeader(c, t, 'program')}${courseHero(c, t)}${schedulePanel(c, t)}
 <div class="co-split co-program-layout"><section><div class="co-line"><h2>План курса</h2>${field('co-weeks-q', 'Тема или неделя')}</div>
 <div id="co-weeks" class="co-panel co-weeks" data-cine-host>${c.weeks.map(w => oneWeek(c, w, t, w.number === visible)).join('')}<div id="co-weeks-empty" hidden>${empty('Такой темы нет. Попробуй другое слово.')}</div></div></section>
 <aside class="co-side"><div class="co-line"><h2>${t ? 'О курсе' : 'Мой прогресс'}</h2></div>
 ${!t ? `<div class="co-panel co-inset co-meter"><div class="co-line"><b>Подтверждено навыков</b><span>${xp.confirmed} из ${c.counts.skills}</span></div>${progress(xp.confirmed, c.counts.skills, 'Навыки подтверждены')}
 <div class="co-line"><b>Прочитано уроков</b><span>${xp.read} из ${c.counts.lessons}</span></div>${progress(xp.read, c.counts.lessons, 'Уроки прочитаны')}
 ${link(c.id + '/skills', 'Карта навыков ' + icon('arrow', 15))}
 ${omitBadges ? '' : `<details class="co-level"><summary>Уровень ${xp.level} · ${xp.xp} XP</summary>
 ${progress(xp.xp % 50, 50, 'Опыт на этом уровне')}<small>До следующего уровня: ${50 - xp.xp % 50} XP. За самостоятельное решение нового типа по навыку начисляется 10 XP, за подтверждение навыка ещё 20 XP. Опыт и баллы на пробнике считаются отдельно.</small></details>`}
 </div>${recommended(c)}` : ''}
 <div class="co-panel co-inset co-spec"><h3>Формат экзамена</h3>
 <div><b>${c.exam.taskCount}</b>${c.exam.taskCount === 21 ? 'задание' : 'заданий'}</div><div><b>${c.exam.durationMinutes}</b>минут</div><div><b>${c.exam.maxPoints}</b>макс. балл</div>
 <details><summary>О программе и источники</summary>${rich(c.description)}
 ${c.exam.sources.map(s => '<p>' + safeSource(s) + '</p>').join('')}</details></div>
 ${t ? `<p>${numTasks(c.counts.tasks)} · ${numLessons(c.counts.lessons)}. Письменных заданий: ${c.counts.written}.</p>` : ''}</aside></div>`;
}
function lessonPage(c, l, t) {
    const all = c.weeks.flatMap(w => w.lessons), i = all.indexOf(l), next = all[i + 1], before = all[i - 1];
    const week = c.weeks.find(w => w.lessons.includes(l)), read = c.readLessons.includes(l.id);
    const sets = c.sets.filter(s => l.setIds.includes(s.id));
    const extras = c.sets.filter(s => s.week === week.number && !l.setIds.includes(s.id));
    const readAction = () => act('read:' + l.id, icon(read ? 'check' : 'book', 17) + (read ? 'Прочитано' : 'Отметить прочитанным'), read ? 'btn soft' : 'btn primary', 'aria-pressed="' + read + '"');
    return `<div class="co-bread">${back(c.id + '/week/' + week.number, title(c) + ' · Неделя ' + week.number)}<small>Урок ${i + 1} из ${all.length}</small></div>
 <div class="co-reader"><article class="co-panel co-article">
 <div class="co-line"><div class="co-eyebrow">Урок ${i + 1} · ${esc(title(c))}</div>${t ? act('copy-material', icon('copy', 16) + ' Ссылка на урок', 'textbtn') : ''}</div>
 <h1>${esc(l.title)}</h1>${rich(l.summary)}
 <div class="cine-lesson" data-cine-host></div>${illustration(c.id, l.id)}
 <div class="co-rule">Теория</div>${rich(l.theory)}
 ${l.examples.length ? `<h2>Разбор примеров</h2>${l.examples.map((e, j) => `<section class="co-example">
 <strong>Пример ${j + 1}</strong>${rich(e.prompt)}<details><summary>Показать решение</summary>${rich(e.solution)}</details></section>`).join('')}` : ''}
 ${l.pitfalls.length ? `<h2>Где можно ошибиться</h2><ul class="co-traps">${l.pitfalls.map(p => '<li>' + rich(p) + '</li>').join('')}</ul>` : ''}
 <div class="actions co-finish">${!t ? readAction() : ''}${next ? link(c.id + '/lesson/' + next.id, 'Следующий урок ' + icon('arrow', 16)) : link(c.id + '/skills', 'Карта навыков')}</div>
 ${before ? link(c.id + '/lesson/' + before.id, icon('back', 15) + ' Предыдущий урок', 'textbtn') : ''}
 </article><aside class="co-side co-sticky">
 ${!t ? `<div class="co-panel co-inset co-read-state">${readAction()}<small>Отметка сохраняет место в программе. Навыки подтверждаются решениями.</small></div>` : ''}
 <div class="co-panel co-inset"><h3>Задания к уроку</h3>${(sets.length ? sets : extras).map(s => oneSet(c, s, t)).join('') || empty('Для этой темы достаточно повторения.')}
 ${sets.length && extras.length ? `<details><summary>Другие работы недели</summary>${extras.map(s => oneSet(c, s, t)).join('')}</details>` : ''}</div>
 <div class="co-panel co-inset"><h3>Навыки урока</h3>${skillTags(c, l.skillIds)}</div></aside></div>`;
}
function setsMenu(c, t, bank) {
    return `<div class="co-line co-set-tabs"><h2>${bank ? 'Банк практики' : 'Работы курса'}</h2><div class="co-switch">${link(c.id + '/sets', 'Комплекты', '', !bank ? 'aria-current="page"' : '')}
 ${link(c.id + '/practice', 'По одной задаче', '', bank ? 'aria-current="page"' : '')}</div></div>`;
}
function setsPage(c, t, preset) {
    const kinds = [...new Set(c.sets.map(s => s.kind))];
    const filter = kinds.includes(preset) ? preset : '';
    return `${courseHeader(c, t, 'sets')}${setsMenu(c, t, false)}
 <section class="co-panel co-inset">
 <div class="co-filters">${field('co-sets-q', 'Тема, номер или навык')}
 <select aria-label="Вид работы" id="co-kind">${option('', 'Все виды')}${kinds.map(k => option(k, labels[k], filter)).join('')}</select>
 <select aria-label="Неделя" id="co-week">${option('', 'Все недели')}${c.weeks.filter(w => c.sets.some(s => s.week === w.number)).map(w => option('' + w.number, 'Неделя ' + w.number)).join('')}</select>
 <select aria-label="Состояние работы" id="co-open">${option('', 'Все состояния')}${(t ? [['linked', 'Назначено'], ['unlinked', 'Не назначено']] : [['new', 'Можно начать'], ['active', 'В работе'], ['pending', 'На проверке'], ['graded', 'Проверено'], ['due', 'Есть срок'], ['locked', 'По назначению']]).map(([v, n]) => option(v, n)).join('')}</select>
 </div><div class="co-line co-results-note"><small id="co-sets-n" role="status"></small>${act('reset-sets', 'Сбросить фильтры', 'textbtn')}</div>
 <div id="co-sets-list">${c.weeks.map(w => {
        const sets = c.sets.filter(s => s.week === w.number);
        return sets.length ? `<section class="co-filter-week"><div class="co-rule">Неделя ${w.number} · ${esc(w.title)}</div>
  ${sets.map(s => `<div data-work-kind="${esc(s.kind)}" data-work-week="${s.week}" data-work-search="${esc(norm([s.title, s.id, 'Неделя ' + s.week, w.title, s.description, ...s.skillIds.map(id => skillName(c, id))].join(' ')))}" data-work-state="${t ? explicit(s).length ? 'linked' : 'unlinked' : (s.run?.status || (s.available ? 'new' : 'locked')) + (s.dueAt ? ' due' : '')}">${oneSet(c, s, t)}</div>`).join('')}</section>` : '';
    }).join('')}</div>
 <div id="co-sets-empty" hidden>${empty('Ничего не найдено. Измени условия поиска.')}</div></section>`;
}
function bankPage(c, t, sid) {
    return `${courseHeader(c, t, 'practice')}${setsMenu(c, t, true)}
 <div class="co-panel co-inset"><div class="co-filters co-bank-filters">
 ${field('co-practice-q', 'Поиск по тексту условия')}
 <select id="co-practice-skill" aria-label="Выбери навык">${option('', 'Все навыки')}${c.skills.map(s => option(s.id, s.title, sid)).join('')}</select></div>
 <details class="co-bank-more"><summary>Фильтры задач <span id="co-filter-count"></span></summary>
 <div class="co-bank-extra">
 <select id="co-practice-position" aria-label="Номер КИМ">${option('', 'Любой номер') + Array.from({ length: c.exam.taskCount }, (_, i) => option(String(i + 1), '№ ' + (i + 1))).join('')}</select>
 <select id="co-practice-difficulty" aria-label="Сложность">${option('', 'Любая сложность') + Object.entries(levels).map(([v, n]) => option(v, n)).join('')}</select>
 <select id="co-practice-type" aria-label="Форма ответа">${option('', 'Любой ответ') + option('numeric', 'Число') + option('digits', 'Цифры') + option('text', 'Краткий текст') + option('written', 'Письменное решение')}</select>
 ${t ? '' : `<select id="co-practice-state" aria-label="Состояние задачи">${option('', 'Весь банк') + option('fresh', 'Ещё не решал') + option('unsolved', 'Пробовал без успеха') + option('solved', 'Решённые') + option('transfer', 'Новый способ')}</select>`}
 </div></details>
 <div class="co-line co-results-note"><small role="status" id="co-bank-count">Ищем задания…</small>${act('reset-practice', 'Сбросить фильтры', 'textbtn')}</div>
 <div id="co-problems" aria-busy="true"></div>
 <div id="co-pagination" class="co-pagination"></div></div>`;
}
function trainingTile(t, c, staff) {
    const linked = t.setIds[0], lbl = t.solved ? 'Решено' : t.used ? 'Уже встречалось' : t.readyForTransfer ? 'Новый способ' : '';
    return `<article class="co-train"><div class="co-line"><div class="co-chips">
 ${t.position ? pill('№ ' + t.position, 'sky') : ''}${pill(levels[t.difficulty])}${t.type === 'written' ? pill('Проверит учитель', 'amber') : ''}
 ${lbl && !staff ? pill(lbl, t.solved ? 'teal' : 'sky') : ''}</div></div>
 ${rich(t.prompt)}${figure(t.figure)}
 <div class="co-line">${skillTags(c, t.skillIds)}
 ${linked ? staff ? link(c.id + '/set/' + linked, 'Открыть комплект ' + icon('arrow', 15), 'btn soft') : act('start:' + linked + ':' + t.id, 'Решить ' + icon('arrow', 15), 'btn soft') : ''}</div></article>`;
}
function assignmentPanel(c, h, s) {
    const all = c.roster.filter(m => !m.disabled && (!s || m.active));
    if (!all.length)
        return `<div class="co-panel co-inset"><h3>${s ? 'Назначить работу' : 'Запись на курс'}</h3>
 <p>${s ? 'Сначала добавь учеников в группу курса.' : 'Здесь появятся ученики, принявшие приглашение.'}</p>
 ${s ? link(c.id + '/roster', 'Управление группой') : `<a href="#students" class="textbtn">Ученики и доступ ${icon('arrow', 15)}</a>`}</div>`;
    const groups = h.groups.filter(g => h.memberships.some(m => m.group_id === g.id && !m.left_at && all.some(a => a.id === m.student)));
    const active = (m) => s ? explicit(s).includes(m.id) : m.active;
    const latest = new Map();
    if (s)
        for (const run of c.runs) {
            if (run.status === 'active' || run.setId !== s.id || run.drillTaskId)
                continue;
            const previous = latest.get(run.studentId);
            if (!previous || Date.parse(run.submittedAt) > Date.parse(previous.submittedAt))
                latest.set(run.studentId, run);
        }
    const opened = all.filter(active), submitted = opened.filter(m => latest.has(m.id));
    const missing = opened.length - submitted.length;
    const pupilState = (m) => {
        const submission = latest.get(m.id);
        if (!s || !submission)
            return active(m) ? pill(s ? 'Назначено' : 'На курсе', 'teal') : '';
        return submission.status === 'pending' ? pill('Проверить', 'amber') : pill(submission.score + ' / ' + submission.possible, 'teal');
    };
    return `<section class="co-panel co-inset co-assign">
 <h3>${s ? 'Назначение работы' : 'Запись на курс'}</h3>
 <p>${s ? 'Выбери учеников и задай срок. После срока система отметит опоздание, но примет работу. Отзыв закроет доступ.' : 'Выбери учеников или группу. Программа, диагностика, домашние работы и практика откроются сразу.'}</p>
 ${s && opened.length ? `<div class="co-statnote"><b>Сдали: ${submitted.length} из ${opened.length}</b>
 <small>Считаем только учеников с назначением. Черновики видны только им.</small>
 ${missing ? act('pick-missing', 'Выбрать несдавших', 'textbtn') : ''}</div>` : ''}
 ${groups.length ? `<label>Состав группы<select id="co-group-select" aria-label="Выбрать группу">${option('', 'Личный выбор')}${groups.map(g => option(g.id, g.name)).join('')}</select></label>` : ''}
 <div class="co-line"><small id="co-selected-n">Выбрано: 0</small>${act('pick-all', 'Выбрать всех', 'textbtn')}</div>
 <fieldset id="co-people"><legend class="sr">Участники</legend>
 ${all.map(m => `<label class="co-pick"><input type="checkbox" name="co-pupil" value="${esc(m.id)}" ${s && active(m) && !latest.has(m.id) ? 'data-needs-submit="1"' : ''}><span>${esc(m.name)}${s?.dueByStudent?.[m.id] ? '<small>До ' + when(s.dueByStudent[m.id]) + '</small>' : ''}</span>${pupilState(m)}</label>`).join('')}</fieldset>
 ${s ? `<label>Срок сдачи · по желанию<input type="datetime-local" id="co-deadline"><small>Время устройства: ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Пустое поле при назначении снимает прежний срок.</small></label>${dateMode()}` : ''}
 <div class="co-action-grid">${act(s ? 'assign' : 'enroll', s ? 'Назначить' : 'Добавить на курс', 'btn primary')}
 ${act(s ? 'unassign' : 'revoke', s ? 'Отозвать работу' : 'Закрыть доступ', 'textbtn')}</div>
 <div id="co-assign-error" class="feedback" role="alert"></div></section>`;
}
function setPage(c, s, env, preview) {
    const t = teacher(env);
    const active = s.run?.status === 'active', retry = s.run?.status === 'graded' && !s.timed;
    const attempts = c.runs.filter(r => r.setId === s.id && !r.drillTaskId);
    const canOpen = !t && s.available;
    const primary = canOpen ? (s.run ? link(c.id + '/run/' + s.run.id, (active ? 'Продолжить' : s.run.status === 'graded' ? 'Посмотреть результат' : 'Открыть попытку') + icon('arrow', 17), 'btn primary') : act('start:' + s.id, (s.timed ? 'Начать работу' : 'К заданиям') + icon('arrow', 17), 'btn primary')) : '';
    const desc = s.timed ? 'Время отсчитывается с момента старта, даже если закрыть вкладку. Когда отсчёт закончится, сервер проверит сохранённые ответы. Попытка одна.' : 'Без таймера. Ответы сохраняются на сервере. Можно прерваться и продолжить с другого устройства.';
    return `<div class="co-bread">${back(c.id + '/sets', title(c) + ' · Задания')}${link(c.id + '/week/' + s.week, 'Неделя ' + s.week)}</div>
 <div class="co-split co-set-head"><section class="co-panel co-inset">
 <div class="co-line"><div class="co-eyebrow">${labels[s.kind]}</div>${workBadge(s, t)}</div>
 <h1>${esc(s.title)}</h1>${rich(s.description)}
 <div class="co-facts">
 <div>${icon('layers', 19)}${numTasks(s.taskCount)}</div>
 <div>${icon('badge', 19)}${numMarks(s.possible)}</div>
 <div>${icon('clock', 19)}${s.timed ? s.durationMinutes + ' мин' : 'Без таймера'}</div>
 </div>${s.instructions ? rich(s.instructions) : ''}
 ${s.written ? `<p>Письменных заданий: ${s.written}. Преподаватель проверит ход решения. Можно отправить текст или прикрепить фотографию.</p>` : ''}
 ${t ? '' : tip(s.available ? desc : 'Эта работа доступна только по назначению преподавателя.', s.timed ? 'amber' : 'sky')}
 ${!t && s.dueAt ? `<p>Срок сдачи: ${when(s.dueAt)}. После срока работу тоже можно отправить.</p>` : ''}
 ${t ? explicit(s).length ? act('copy-material', icon('copy', 16) + ' Ссылка ученику', 'btn soft') : '<small>Ссылка появится после назначения работы. Сама по себе она не даёт доступ.</small>' : ''}${primary ? `<div class="actions">${primary}${retry ? act('start:' + s.id, 'Новая попытка') : ''}</div>` : ''}
 ${retry ? '<small>Повтор уже знакомых условий не подтверждает навык заново.</small>' : ''}
 <div id="co-start-error" class="feedback" role="alert"></div>
 </section>
 <aside class="co-side">${t ? assignmentPanel(c, env.home, s) : ''}
 ${s.skillIds.length && !s.timed ? `<div class="co-panel co-inset"><h3>Навыки работы</h3>${skillTags(c, s.skillIds)}</div>` : ''}</aside></div>
 ${attempts.length ? `<section class="co-below"><h2>${t ? 'Сданные работы' : 'Мои попытки'}</h2><div class="co-panel co-inset">${attempts.map(r => runRow(r, t)).join('')}</div></section>` : ''}
 ${t && preview ? `<section class="co-below"><div class="co-line"><h2>Задания и ключи</h2>${act('print-blank', icon('book', 16) + ' Печать условий', 'btn')}</div><small>Ключи и критерии видны только преподавателю.</small>
 <div class="co-panel co-inset co-preview-list"><h2 class="co-print-only">${esc(s.title)}</h2>
 ${preview.map((q, i) => `<article class="co-train"><div class="co-chips"><strong>${i + 1}.</strong>${q.position ? pill('КИМ № ' + q.position, 'sky') : ''}${pill(numMarks(q.points))}</div>
 ${rich(q.prompt)}${figure(q.figure)}
 <details class="co-key-details"><summary>Ключ и разбор</summary>${keyForProblem(q)}${q.hint ? rich('Подсказка: ' + q.hint) : ''}${skillTags(c, q.skillIds)}</details></article>`).join('')}</div></section>` : ''}`;
}
function summaryStudent(m, c) {
    const p = m.progress, care = m.attention || [];
    const state = [care.length ? 'help' : '', m.pending ? 'pending' : '', m.countDue ? 'due' : ''].filter(Boolean).join(' ');
    return `<article class="co-student" data-learner="${esc(m.id)}" data-learner-name="${esc(norm(m.name))}" data-learner-state="${state}"><div class="co-line"><span class="avatar">${initials(m.name)}</span><div class="co-flex">
 <b>${esc(m.name)}</b><small>${p ? 'Уроков: ' + p.read + ' · Работ: ' + p.completed + ' · Навыков: ' + p.confirmed + ' из ' + c.counts.skills : 'Нет данных'}</small>
 </div></div>${progress(p?.confirmed || 0, c.counts.skills, 'Подтверждённые навыки')}
 ${m.pending || m.countDue ? `<div class="co-chips">
  ${m.pending ? link(c.id + '/runs/pending/' + m.id, 'Проверить работ: ' + m.pending, 'co-chip') : ''}
  ${m.countDue ? link(c.id + '/skills/all/' + m.id, 'Повторить навыков: ' + m.countDue, 'co-chip') : ''}</div>` : ''}
 ${care.map(a => link(c.id + '/skills/' + a.skillId + '/' + m.id, `${icon('idea', 17)}<span class="co-flex"><b>${esc(skillName(c, a.skillId))}</b><small>${esc(a.reason)}</small></span>${icon('right', 15)}`, 'co-attention')).join('')}
 <div class="actions">${link(c.id + '/skills/all/' + m.id, 'Карта навыков')}${link(c.id + '/runs/all/' + m.id, 'Работы')}
 <a class="textbtn" href="#person/${esc(m.id)}">Карточка ${icon('arrow', 14)}</a></div></article>`;
}
function roster(c, env) {
    const active = c.roster.filter(m => m.active && !m.disabled);
    const flags = active.filter(m => m.attention?.length).length, waiting = active.filter(m => m.pending).length, due = active.filter(m => m.countDue).length;
    const groups = env.home.groups.filter(g => env.home.memberships.some(m => m.group_id === g.id && !m.left_at && active.some(a => a.id === m.student)));
    return `${courseHeader(c, true, 'roster')}<div class="co-split"><section>
 <div class="co-line"><h2>На курсе · ${active.length}</h2>${link(c.id + '/sets', 'Назначить работу ' + icon('arrow', 16))}</div>
 <div class="co-panel co-inset">${active.length ? `<div class="co-roster-find"><div class="co-filters co-bank-filters">
 ${field('co-learners-q', 'Найти ученика')}
 <select id="co-learners" aria-label="По вниманию преподавателя">${option('', 'Все ученики') + option('help', 'Нужен разбор · ' + flags) + option('pending', 'Ждут проверки · ' + waiting) + option('due', 'Пора повторить · ' + due)}</select></div>
 ${groups.length ? `<select id="co-learners-group" aria-label="Состав группы на курсе">${option('', 'Все группы и личные ученики') + groups.map(g => option(g.id, g.name)).join('')}</select>` : ''}</div>` : ''}
 ${active.map(m => summaryStudent(m, c)).join('') || empty('Добавь учеников в курс или отправь им приглашение.')}
 ${active.length ? `<div id="co-learners-empty" hidden>${empty('Подходящих учеников нет.')}</div>` : ''}</div></section>
 <aside class="co-side">${assignmentPanel(c, env.home)}<a class="textbtn" href="#students">Пригласить ученика ${icon('arrow', 16)}</a></aside></div>`;
}
function runs(c, t, state, who) {
    const list = c.runs.slice().sort((a, b) => Date.parse(b.submittedAt || b.startedAt) - Date.parse(a.submittedAt || a.startedAt));
    const options = [['all', 'Все'], ...(t ? [] : [['active', 'В работе']]), ['pending', 'На проверке'], ['graded', 'Проверено'], ['closed', 'Разбор не открыт'], ['late', 'Позже срока']];
    return `${courseHeader(c, t, 'runs', who)}<section id="co-cycle-journal"></section><div class="co-line"><h2>${t ? 'Работы учеников' : 'История решений'}</h2>
 ${act('reload', icon('refresh', 16) + ' Обновить', 'btn')}</div>
 <div class="co-panel co-inset"><div class="co-filters co-bank-filters">${field('co-runs-q', t ? 'Ученик или работа' : 'Поиск по работе')}
 <select id="co-runs-state" aria-label="Статус работы">${options.map(([v, n]) => option(v, n, state)).join('')}</select></div>
 <div class="co-line co-results-note"><small role="status" id="co-runs-n"></small>${t && !who ? link(c.id + '/roster', 'По ученикам ' + icon('people', 15)) : ''}</div>
 <div id="co-history">${list.map(r => runRow(r, t, `data-co-status="${r.status}${r.status === 'graded' && !r.released ? ' closed' : ''}${r.late ? ' late' : ''}" data-co-match="${esc(norm([r.learner, r.title, labels[r.kind]].join(' ')))}"`)).join('')}</div>
 <div id="co-runs-empty" hidden>${empty(list.length ? 'Нет подходящих работ.' : t ? 'Первые сданные работы появятся здесь. Черновики видны только ученику.' : 'Пока нет попыток. Открой задания курса.')}</div>
 </div>`;
}
const isDue = (s) => ['due', 'overdue'].includes(s.freshness);
const skillState = (s) => s.pending ? 'Ждёт проверки' : s.needHelp || s.recheck ? 'Разобрать ошибку' : isDue(s) ? 'Повторить' : marks[s.status];
function skillFocus(c, skill, t, who) {
    const person = who?.id || '', learner = !t || !!person;
    const supports = c.weeks.flatMap(w => w.lessons).filter(l => l.skillIds.includes(skill.id));
    const related = c.sets.filter(s => s.skillIds.includes(skill.id));
    const msgs = { independent: 'Самостоятельно', assisted: 'Повтор или подсказка', pending: 'На проверке', mistake: 'Есть ошибка', skipped: 'Пропуск' };
    const events = skill.evidence || [];
    const rec = !t && c.recommendations.find(x => x.skillId === skill.id && x.taskId);
    const relatedTraining = related.some(s => s.kind === 'practice' && (t || s.available));
    return `<article id="co-focus" class="co-focus co-panel co-inset" tabindex="-1">
 <div class="co-line"><div class="co-eyebrow">${esc(skill.strand)}</div>${learner ? pill(skillState(skill), isDue(skill) ? 'amber' : skill.status === 'confirmed' ? 'teal' : 'sky') : ''}</div>
 <h2>${esc(skill.title)}</h2>${rich(skill.description)}
 ${learner ? `<div class="co-how"><b>${esc(skill.reason || 'Ещё нет самостоятельных решений.')}</b><small>Самостоятельно: ${skill.solved} из ${skill.attempts}${Number.isInteger(skill.remaining) ? ' · Новых задач: ' + skill.remaining : ''}${skill.nextDate ? ' · Повтор: ' + epochDate(skill.nextDate) : ''}</small></div>
` : ''}
 <div class="actions">${rec ? act('start:' + rec.setId + ':' + rec.taskId, 'Решить новую задачу', 'btn primary') : ''}${relatedTraining ? link(c.id + '/practice/' + skill.id, t ? 'Найти задания' : rec ? 'Все задания' : 'Тренировать навык', rec ? 'btn soft' : 'btn primary') : ''}
 ${supports.length ? link(c.id + '/lesson/' + supports[0].id, 'К теории ' + icon('arrow', 15), 'btn soft') : ''}</div>
 ${learner ? `<details class="co-fold"><summary>История навыка · ${events.length}</summary>${events.map(e => {
        const row = c.runs.find(a => a.id === e.runId);
        return link(c.id + '/run/' + e.runId + '/' + e.taskId, `<span class="co-flex"><b>${esc(row?.title || 'Работа курса')}</b><small>${epochDate(e.date)} · ${msgs[e.kind]}</small></span><strong>${e.kind === 'pending' ? '…' : e.points + ' / ' + e.max}</strong>${icon('right', 14)}`, 'co-row');
    }).join('') || empty('После проверки здесь появится история попыток.')}</details>` : ''}
 ${supports.length ? `<details class="co-fold"><summary>Уроки · ${supports.length}</summary>${supports.map(l => lessonRow(c, l, t, c.weeks.flatMap(w => w.lessons).indexOf(l) + 1)).join('')}</details>` : ''}
 <button type="button" class="textbtn at-to-list" data-at-action="list">Выбрать другой навык ${icon('up', 15)}</button>${related.length ? `<details class="co-fold"><summary>Связанные работы · ${related.length}</summary>${related.map(s => oneSet(c, s, t)).join('')}</details>` : ''}
 </article>`;
}
const mapContext = (c, t, who) => ({ course: c, staff: t, who, detail: s => skillFocus(c, s, t, who) });
function mapPage(c, t, chosen, who) {
    return courseHeader(c, t, 'skills', who) + atlas(mapContext(c, t, who), chosen);
}
let active;
// Filters are ephemeral and scoped to the signed-in user. No contacts,
// answers, teacher keys or grades are written to shared browser storage.
const listState = new Map();
let stateUser = '';
export async function allowCourseExit() {
    const current = active;
    if (!current)
        return true;
    if (current.action)
        await current.action;
    if (current.panel && !await current.panel.leave()) {
        if (current === active && location.hash !== current.hash)
            history.replaceState(null, '', current.hash);
        return false;
    }
    return true;
}
export function unmountCourses(forget = false) {
    active?.guard.abort();
    if (active)
        active.root.inert = true;
    active = undefined;
    if (forget) {
        stateUser = '';
        listState.clear();
        clearFilms();
    }
}
const reload = (env) => env.go(location.hash.slice(1), true);
function notFound() {
    return back('', 'К курсам') + empty('Здесь пока нет материала. Выбери курс или проверь ссылку.');
}
export async function mountCourses(env) {
    const root = document.getElementById('course-space');
    if (!root)
        return;
    root.inert = false;
    const record = active = { guard: new AbortController(), env, root, hash: location.hash };
    const signal = record.guard.signal, t = teacher(env);
    if (stateUser !== env.home.user.id) {
        listState.clear();
        stateUser = env.home.user.id;
    }
    const [, id = '', view = '', item = '', sub = ''] = location.hash.slice(1).split('/').map(safeID);
    const ok = () => !signal.aborted && root.isConnected && record === active && record.hash === location.hash;
    omitBadges = preference(env.home.user.id, 'quiet');
    root.addEventListener('click', e => {
        if (e.target.closest('[data-co=reload]'))
            reload(env);
    }, { signal });
    try {
        if (!id) {
            const data = await env.api('courses');
            if (ok()) {
                root.innerHTML = catalog(data.courses, t);
                void bindFilmShelf(root, data.courses, t, signal);
            }
            return;
        }
        if (!['oge', 'base', 'profile'].includes(id)) {
            root.innerHTML = notFound();
            return;
        }
        if (view === 'about') {
            const data = await env.api('courses');
            if (!ok())
                return;
            const card = data.courses.find(x => x.id === id);
            if (t || card?.enrolled) {
                env.go('courses/' + id, true);
                return;
            }
            root.innerHTML = card ? about(card) : notFound();
            return;
        }
        if (view === 'run' && item) {
            const run = await env.api('courses/runs/' + item);
            if (ok()) {
                if (id !== run.courseId) {
                    root.innerHTML = notFound();
                    return;
                }
                record.panel = new RunPanel(root, env, run, signal, sub);
            }
            return;
        }
        const whoID = t && ['skills', 'runs'].includes(view) && sub ? sub : '';
        const c = await env.api('courses/' + id + (whoID ? '?studentId=' + whoID : ''));
        if (!ok())
            return;
        const who = c.roster?.find(m => m.id === whoID);
        const set = c.sets.find(s => s.id === item);
        const lesson = c.weeks.flatMap(w => w.lessons).find(l => l.id === item);
        const preview = t && view === 'set' && set ? await env.api('courses/' + id + '/sets/' + set.id) : null;
        if (!ok())
            return;
        root.innerHTML = which();
        bindSchedule(root, env, c, signal);
        void bindFilms(root, c, view, lesson, sub, signal);
        if (view === 'runs' && (!whoID || who))
            void mountJournal(root, env, c.id, signal);
        if (view === 'lesson' && lesson)
            bindIllustration(root, c.id, lesson.id, signal);
        if (view === 'skills')
            bindAtlas(root, mapContext(c, t, who), item, signal, href => {
                if (ok() && href !== record.hash) {
                    history.pushState(null, '', href);
                    record.hash = href;
                }
            });
        function which() {
            if (whoID && !who)
                return notFound();
            switch (view) {
                case '':
                case 'week': return overview(c, t, item);
                case 'videos': return courseHeader(c, t, 'videos') + '<section data-cine-host class="cine-library"><p class="co-empty" role="status">Загружаем разборы…</p></section>';
                case 'lesson': return lesson ? lessonPage(c, lesson, t) : notFound();
                case 'set': return set ? setPage(c, set, env, preview?.tasks) : notFound();
                case 'sets': return setsPage(c, t, item);
                case 'practice': return bankPage(c, t, item);
                case 'runs': return runs(c, t, item, who);
                case 'skills': return mapPage(c, t, item, who);
                case 'roster': return t ? roster(c, env) : notFound();
                default: return notFound();
            }
        }
        const find = (s) => root.querySelector(s);
        const items = (s) => Array.from(root.querySelectorAll(s));
        const value = (id) => find('#co-' + id)?.value || '';
        const fill = (id, text) => { const a = find('#co-' + id); if (a)
            a.textContent = text; };
        function filter() {
            const w = norm(value('weeks-q')), q = norm(value('sets-q')), k = value('kind'), week = value('week'), o = value('open');
            const name = norm(value('learners-q')), needed = value('learners'), group = value('learners-group');
            const r = norm(value('runs-q')), st = value('runs-state');
            const show = (attr, group, matcher) => {
                const rows = items('[' + attr + ']');
                let n = 0;
                for (const row of rows) {
                    row.hidden = !matcher(row.dataset);
                    if (!row.hidden)
                        n++;
                }
                const no = find('#co-' + group + '-empty');
                if (no)
                    no.hidden = !!n;
                fill(group + '-n', 'Найдено: ' + n + ' из ' + rows.length);
            };
            show('data-learner', 'learners', d => !!d.learnerName?.includes(name) && (!needed || !!d.learnerState?.split(' ').includes(needed))
                && (!group || env.home.memberships.some(m => m.group_id === group && !m.left_at && m.student === d.learner)));
            show('data-week-search', 'weeks', d => !!d.weekSearch?.includes(w));
            show('data-co-status', 'runs', d => !!d.coMatch?.includes(r) && (!st || st === 'all' || !!d.coStatus?.split(' ').includes(st)));
            show('data-work-kind', 'sets', d => !!d.workSearch?.includes(q) && (!k || k === d.workKind) && (!week || week === d.workWeek) && (!o || !!d.workState?.split(' ').includes(o)));
            for (const g of items('.co-filter-week'))
                g.hidden = !g.querySelector('[data-work-kind]:not([hidden])');
        }
        if (view === 'week' && item)
            requestAnimationFrame(() => find('#co-week-' + Number(item))?.scrollIntoView({ block: 'start' }));
        const tab = find('.co-tab[aria-current]');
        if (tab && tab.parentElement)
            tab.parentElement.scrollLeft = Math.max(0, tab.offsetLeft - tab.parentElement.offsetLeft - 30);
        const picks = () => items('[name="co-pupil"]');
        const currentPicks = () => picks().filter(el => el.checked).map(el => el.value);
        const visiblePicks = () => picks().filter(el => !el.closest('[hidden]'));
        function pickSummary() {
            const n = currentPicks().length, count = visiblePicks().length;
            fill('selected-n', 'Выбрано: ' + n + ' из ' + count);
            const p = find('[data-co=pick-all]');
            if (p)
                p.textContent = n === count ? 'Снять все' : 'Выбрать всех';
            fill('assign-error', '');
        }
        function changeGroup() {
            const group = value('group-select');
            const groupStudents = env.home.memberships.filter(m => m.group_id === group && !m.left_at);
            for (const choice of picks()) {
                const member = !!group && groupStudents.some(m => m.student === choice.value);
                choice.closest('label').hidden = !!group && !member;
                choice.checked = member;
            }
            pickSummary();
        }
        let bankTimer = 0, bankSeq = 0, bankOffset = 0, returnScroll = 0;
        const keep = ['practice', 'sets', 'runs', 'roster'].includes(view);
        const snapshot = keep ? listState.get(record.hash) : undefined;
        const restore = () => {
            if (!snapshot?.scroll || !ok())
                return;
            requestAnimationFrame(() => { if (ok())
                window.scrollTo(0, snapshot.scroll); });
            listState.delete(record.hash);
        };
        if (keep) {
            if (snapshot) {
                for (const [key, val] of snapshot.values) {
                    const f = find('#' + key);
                    if (f && (f.tagName !== 'SELECT' || Array.from(f.options).some(o => o.value === val)))
                        f.value = val;
                }
                const advanced = find('.co-bank-more');
                if (advanced)
                    advanced.open = snapshot.advanced;
                if (view !== 'practice')
                    restore();
            }
            root.addEventListener('click', e => {
                if (e.target.closest('a[href^="#courses/"],button[data-co^="start:"]'))
                    returnScroll = window.scrollY;
            }, { capture: true, signal });
            signal.addEventListener('abort', () => {
                const fields = items('.co-filters input[id],.co-filters select[id],.co-bank-extra select[id],#co-learners-group');
                const values = fields.map(f => [f.id, f.value]);
                if (listState.size > 32)
                    listState.delete(listState.keys().next().value);
                listState.set(record.hash, { values, offset: bankOffset, advanced: !!find('.co-bank-more')?.open, scroll: returnScroll });
            }, { once: true });
        }
        signal.addEventListener('abort', () => clearTimeout(bankTimer), { once: true });
        async function bank(offset = 0, scroll = false, initial = false) {
            const box = find('#co-problems'), pager = find('#co-pagination');
            if (!box || !pager)
                return;
            const seq = ++bankSeq;
            const args = new URLSearchParams({ offset: String(offset), limit: '16' });
            if (value('practice-skill'))
                args.set('skillId', value('practice-skill'));
            const query = value('practice-q').trim();
            if (query)
                args.set('q', query);
            let count = 0;
            for (const k of ['position', 'difficulty', 'type', 'state']) {
                const v = value('practice-' + k);
                if (v) {
                    count++;
                    args.set(k, v);
                }
            }
            fill('filter-count', count ? '· ' + count : '');
            box.setAttribute('aria-busy', 'true');
            fill('bank-count', 'Ищем задания…');
            try {
                const page = await env.api('courses/' + id + '/practice?' + args);
                if (!ok() || seq !== bankSeq)
                    return;
                if (page.offset >= page.total && page.offset) {
                    void bank(0);
                    return;
                }
                bankOffset = page.offset;
                const end = page.offset + page.tasks.length;
                box.innerHTML = page.tasks.map(p => trainingTile(p, c, t)).join('') || empty('Нет задач по этому запросу. Можно сменить навык или очистить строку поиска.');
                fill('bank-count', page.total ? 'Задачи ' + (page.offset + 1) + '–' + end + ' из ' + number(page.total) : 'Нет результатов');
                pager.innerHTML = page.total > page.limit ?
                    act('bank:' + Math.max(0, page.offset - page.limit), icon('back', 15) + ' Назад', 'btn', page.offset ? '' : 'disabled') +
                        '<span>' + String(Math.floor(page.offset / page.limit) + 1) + ' / ' + Math.ceil(page.total / page.limit) + '</span>' +
                        act('bank:' + end, 'Дальше ' + icon('arrow', 15), 'btn', end < page.total ? '' : 'disabled') : '';
                if (scroll)
                    box.scrollIntoView({ block: 'start' });
                if (initial)
                    restore();
            }
            catch (e) {
                if (!ok() || seq !== bankSeq)
                    return;
                fill('bank-count', 'Не получилось загрузить задания');
                box.innerHTML = tip(esc(err(e)), 'amber') + act('bank:' + offset, 'Ещё раз');
                pager.innerHTML = '';
            }
            finally {
                if (seq === bankSeq)
                    box.setAttribute('aria-busy', 'false');
            }
        }
        filter();
        pickSummary();
        if (view === 'practice')
            void bank(snapshot?.offset || 0, false, true);
        root.addEventListener('input', e => {
            const el = e.target;
            if (el.id === 'co-practice-q') {
                ++bankSeq;
                clearTimeout(bankTimer);
                bankTimer = window.setTimeout(() => void bank(), 270);
            }
            else if (el.id === 'co-group-select')
                changeGroup();
            else if (el.id.startsWith('co-practice-')) {
                clearTimeout(bankTimer);
                void bank();
            }
            else if (el.name === 'co-pupil')
                pickSummary();
            else
                filter();
        }, { signal });
        const requests = new Map();
        async function perform(button) {
            const [action, arg, task] = button.dataset.co.split(':');
            switch (action) {
                case 'bank':
                    await bank(Number(arg) || 0, true);
                    return;
                case 'reset-sets':
                    for (const el of items('.co-filters input,.co-filters select'))
                        el.value = '';
                    filter();
                    return;
                case 'reset-practice':
                    for (const el of items('.co-filters input,.co-filters select,.co-bank-extra select'))
                        el.value = '';
                    clearTimeout(bankTimer);
                    await bank();
                    return;
                case 'print-blank': {
                    if (!t || !preview || !set)
                        return;
                    // Keep the printable tree separate even on browsers without :has().
                    document.getElementById('co-print-copy')?.remove();
                    const page = document.createElement('section');
                    page.id = 'co-print-copy';
                    page.className = 'co-space co-preview-list';
                    page.innerHTML = questionSheet(set, preview.tasks);
                    document.body.append(page);
                    document.body.classList.add('co-printing');
                    const cleanup = () => {
                        if (page.isConnected) {
                            page.remove();
                            document.body.classList.remove('co-printing');
                        }
                        window.removeEventListener('afterprint', cleanup);
                        signal.removeEventListener('abort', cleanup);
                    };
                    signal.addEventListener('abort', cleanup, { once: true });
                    window.addEventListener('afterprint', cleanup, { once: true });
                    try {
                        if (document.fonts)
                            await document.fonts.ready;
                        if (ok())
                            window.print();
                        else
                            cleanup();
                    }
                    catch {
                        cleanup();
                        env.note('Не удалось открыть печать. Проверь настройки браузера.');
                    }
                    return;
                }
                case 'copy-material': {
                    if (!t || !['set', 'lesson'].includes(view) || !item)
                        return;
                    if (view === 'set' && (!set || !explicit(set).length)) {
                        env.note('Сначала назначь работу хотя бы одному ученику.');
                        return;
                    }
                    // Never include a run, selected learner, query parameter or invite token.
                    const path = location.origin + location.pathname + '#courses/' + id + '/' + view + '/' + item;
                    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
                    const notice = local ? 'Локальная ссылка откроется только на этом устройстве.' : 'Ссылка не выдаёт доступ. Сначала добавь ученика на курс и открой работу.';
                    try {
                        await navigator.clipboard.writeText(path);
                        if (ok())
                            env.note('Ссылка скопирована. ' + notice);
                    }
                    catch {
                        if (!ok())
                            return;
                        env.popup(`<h2 id="modal-title">Ссылка на материал</h2><p>${esc(notice)}</p><input id="co-copy-link" readonly aria-label="Ссылка на материал" value="${esc(path)}">`);
                        document.querySelector('#co-copy-link')?.select();
                    }
                    return;
                }
                case 'pick-missing': {
                    for (const p of picks())
                        p.checked = !p.closest('[hidden]') && p.dataset.needsSubmit === '1';
                    pickSummary();
                    if (!currentPicks().length)
                        env.note('В выбранной группе нет несдавших с открытым доступом.');
                    return;
                }
                case 'pick-all': {
                    const options = visiblePicks(), on = !options.every(p => p.checked);
                    for (const p of options)
                        p.checked = on;
                    pickSummary();
                    return;
                }
                case 'read': {
                    if (!lesson || lesson.id !== arg)
                        return;
                    const read = !c.readLessons.includes(arg);
                    await env.api('courses/' + id + '/read', 'POST', { lessonId: arg, read });
                    if (!ok())
                        return;
                    c.readLessons = read ? [...c.readLessons, arg] : c.readLessons.filter(q => q !== arg);
                    for (const btn of items('[data-co^="read:"]')) {
                        btn.innerHTML = icon(read ? 'check' : 'book', 17) + (read ? 'Прочитано' : 'Отметить прочитанным');
                        btn.className = 'btn ' + (read ? 'soft' : 'primary');
                        btn.setAttribute('aria-pressed', String(read));
                    }
                    env.note(read ? 'Урок отмечен как прочитанный' : 'Отметка снята');
                    return;
                }
                case 'start': {
                    const key = button.dataset.co, requestId = requests.get(key) || uuid();
                    requests.set(key, requestId);
                    fill('start-error', '');
                    const run = await env.api('courses/' + id + '/start', 'POST', { setId: arg, requestId, taskId: task });
                    if (ok())
                        env.go('courses/' + id + '/run/' + run.id);
                    return;
                }
                case 'enroll':
                case 'revoke':
                case 'assign':
                case 'unassign': {
                    const studentIds = currentPicks();
                    if (!studentIds.length) {
                        fill('assign-error', 'Сначала выбери учеников.');
                        return;
                    }
                    if (studentIds.length > 100) {
                        fill('assign-error', 'Можно выбрать до 100 учеников за раз.');
                        return;
                    }
                    const assign = action === 'assign' || action === 'unassign', on = action === 'assign' || action === 'enroll';
                    const due = value('deadline');
                    if (due && on && assign && !Number.isFinite(Date.parse(due))) {
                        fill('assign-error', 'Укажи точную дату и время.');
                        return;
                    }
                    if (on && assign && !due && !find('#calendar-auto-due')?.checked && studentIds.some(member => set?.dueByStudent?.[member]) && !window.confirm('Снять прежний срок у выбранных учеников? Чтобы сохранить или изменить его, нажми «Отмена» и заполни поле.'))
                        return;
                    if (!on && !window.confirm((assign ? 'Закрыть доступ к этой работе?' : 'Закрыть доступ к курсу?') + ' Выбрано: ' + studentIds.length + '. Сохранённые ответы останутся на сервере.'))
                        return;
                    const data = await env.api('courses/' + id + (assign ? '/assign' : '/enroll'), 'POST', {
                        studentIds, active: on, setId: assign ? set?.id : undefined, autoDue: assign && on ? !!find('#calendar-auto-due')?.checked : undefined,
                        dueAt: on && assign ? (due ? new Date(due).toISOString() : null) : undefined
                    });
                    if (ok()) {
                        env.note((assign ? on ? 'Работа назначена' : 'Доступ к работе закрыт' : on ? 'Доступ открыт' : 'Доступ закрыт') + ' · ' + numStudents(data.count));
                        window.setTimeout(() => { if (ok())
                            reload(env); }, 0);
                    }
                    return;
                }
            }
        }
        root.addEventListener('click', e => {
            const button = e.target.closest('button[data-co]');
            if (!button || button.disabled || record.action || button.dataset.co === 'reload')
                return;
            button.disabled = true;
            record.action = perform(button).catch(e => {
                if (!ok())
                    return;
                const box = find('#co-assign-error') || find('#co-start-error');
                if (box)
                    box.textContent = err(e);
                else
                    env.note(err(e));
            }).finally(() => { button.disabled = false; record.action = undefined; });
        }, { signal });
    }
    catch (e) {
        if (!ok())
            return;
        const msg = [403, 404].includes(status(e)) && !t ? 'Если у тебя ещё нет доступа, обратись к преподавателю.' : status(e) === 401 ? 'Чтобы продолжить, войди снова.' : '';
        root.innerHTML = back('', 'К курсам') + '<section class="co-panel co-inset"><h2>Не удалось открыть раздел</h2>' + tip(esc(err(e)), 'amber') + (msg ? '<p>' + esc(msg) + '</p>' : '') + act('reload', 'Обновить', 'btn primary') + '</section>';
    }
    finally {
        if (ok()) {
            root.setAttribute('aria-busy', 'false');
            document.title = (root.querySelector('h1')?.textContent || 'Курсы') + ' · Теоремика';
        }
    }
}
/** Connect course activities to the existing classroom. Never substitute course
 * XP for live-lesson XP, or merge their separate grading/assignment rules. */
export function bridgeCourses(h, page, api) {
    const frame = document.getElementById('content'), first = frame?.firstElementChild;
    if (!frame || !first)
        return;
    const t = h.user.role === 'teacher';
    void api('courses').then(({ courses }) => {
        if (!first.isConnected || frame.querySelector('.co-bridge'))
            return;
        const mine = courses.filter(c => t || c.enrolled);
        if (!mine.length)
            return;
        const ongoing = mine.filter(c => c.activeRun).sort((a, b) => urgentFirst(a.activeRun, b.activeRun))[0];
        const due = mine.filter(c => c.assignedDue).sort((a, b) => Date.parse(a.assignedDue.dueAt) - Date.parse(b.assignedDue.dueAt))[0];
        const pending = mine.filter(c => c.pending);
        if (t && pending.length) {
            const tab = document.querySelector('header.rail a[href="#courses"]');
            if (tab && !tab.querySelector('em'))
                tab.insertAdjacentHTML('beforeend', '<em>' + pending.reduce((n, c) => n + c.pending, 0) + '</em>');
        }
        let name = 'Курсы', txt = '', items = '';
        if (page === 'today' && !t) {
            const extra = frame.querySelector('.focus-study');
            const urgent = h.works.some(w => !w.practice && ['issued', 'clarify'].includes(w.status));
            if (extra && !urgent && (ongoing || due || !h.works.length)) {
                const focus = ongoing || due || mine[0], r = focus.activeRun, d = focus.assignedDue;
                const headline = r?.title || d?.title || title(focus);
                const status = r ? (r.expiresAt ? 'Закончится ' + when(r.expiresAt) : 'Ответов: ' + r.answered + ' из ' + r.taskCount) : d ? 'Сдать до ' + when(d.dueAt) :
                    focus.progress.read ? 'Прочитано уроков: ' + focus.progress.read + ' из ' + focus.counts.lessons + '.' : 'Начни с диагностики или открой первую тему.';
                const dest = focus.id + (r ? '/run/' + r.id : d ? '/set/' + d.setId : '');
                extra.outerHTML = `<div class="co-space"><section class="co-next co-${focus.id}">
     <div><span class="co-eyebrow">${r ? 'Продолжить · ' + esc(title(focus)) : d ? 'Ближайшая работа · ' + esc(title(focus)) : 'Мой курс'}</span>
     <h2>${esc(headline)}</h2><p>${esc(status)}</p>
     ${link(dest, (r ? 'Продолжить' : d ? 'Перейти к работе' : 'Открыть программу') + ' ' + icon('arrow', 18), 'btn primary')}</div>
     <div class="co-next-art">${cover(focus.id)}</div></section></div>`;
                const day = frame.querySelector('#dayplan');
                if (day)
                    day.innerHTML = `<div class="line"><h2>Курсы</h2>${link('', 'Все курсы ' + icon('arrow', 15))}</div>
     ${mine.map(c => link(c.id, `<span class="tile sky">${icon('courses')}</span><span class="grow"><b>${esc(title(c))}</b><small>Уроки: ${c.progress.read}/${c.counts.lessons} · Навыки: ${c.progress.confirmed}/${c.counts.skills}${c.pending ? ' · На проверке: ' + c.pending : ''}</small></span>${icon('right', 17)}`, 'entry inset')).join('')}
     ${link(focus.id + '/sets/homework', 'Домашние работы ' + icon('arrow', 15))}`;
                return;
            }
            name = ongoing ? 'Продолжить курс' : due ? 'Ближайший срок' : 'Мои курсы';
            if (ongoing || due) {
                const focus = ongoing || due, r = focus.activeRun, d = focus.assignedDue;
                items = link(focus.id + (r ? '/run/' + r.id : '/set/' + d.setId), esc(title(focus)) + ': ' + esc(r?.title || d.title) + ' ' + icon('arrow', 15), 'co-bridge-action');
                txt = r ? (r.expiresAt ? 'Закончится ' + when(r.expiresAt) : 'Ответов: ' + r.answered + ' из ' + r.taskCount) : 'До ' + when(d.dueAt);
            }
            else
                items = mine.map(c => link(c.id, esc(title(c)) + ' ' + icon('arrow', 14), 'co-chip')).join('');
        }
        else if (page === 'today' && t && !h.students.some(p => p.state === 'connected')) {
            name = 'Программы';
            items = mine.map(c => link(c.id, esc(title(c)) + ' ' + icon('arrow', 14), 'co-chip')).join('');
        }
        else if (page === 'today' || page === 'queue') {
            name = pending.length ? 'Проверить в курсах' : 'Журналы курсов';
            items = (pending.length ? pending : mine).map(c => link(c.id + (c.pending ? '/runs/pending' : '/runs'), esc(title(c)) + (c.pending ? ' · ' + c.pending : '') + icon('arrow', 14), 'co-chip')).join('');
            const heading = frame.querySelector('.review-focus h3');
            if (heading?.textContent === 'Все решения проверены')
                heading.textContent = 'Работы из студии проверены';
        }
        else if (page === 'schedule') {
            if (!due || t)
                return;
            name = 'Сроки по курсам';
            items = mine.filter(c => c.assignedDue).map(c => link(c.id + '/set/' + c.assignedDue.setId, esc(title(c)) + ' · ' + esc(when(c.assignedDue.dueAt)), 'co-chip')).join('');
        }
        else if (page === 'person') {
            const person = safeID(location.hash.split('/')[1] || '');
            if (!person || !h.students.some(s => s.id === person && s.state === 'connected' && s.enabled !== false))
                return;
            name = 'Работы по курсам';
            items = mine.map(c => link(c.id + '/runs/all/' + person, esc(title(c)) + ' ' + icon('arrow', 14), 'co-chip')).join('');
        }
        else {
            const homework = page === 'practice' && location.hash === '#practice/assigned';
            const section = { progress: 'skills', notebook: 'runs', studio: 'sets', groups: 'roster', practice: homework ? 'sets/homework' : 'practice' }[page];
            if (!section)
                return;
            name = { progress: 'Карты курсов', notebook: 'Результаты курсов', studio: 'Готовые работы', groups: 'Запись на курсы', practice: homework ? 'Домашние работы курсов' : 'Банк задач курсов' }[page];
            items = mine.map(c => link(c.id + '/' + section, esc(title(c)) + (page === 'progress' ? ' · ' + c.progress.confirmed + '/' + c.counts.skills : '') + icon('arrow', 14), 'co-chip')).join('');
        }
        const header = frame.querySelector(':scope > .page-top,:scope > .title,:scope > .page-title');
        const html = `<aside class="co-bridge"><div class="co-bridge-label">${icon('courses', 21)}<div><b>${esc(name)}</b>${txt ? '<small>' + esc(txt) + '</small>' : ''}</div></div><div class="co-chips">${items}</div></aside>`;
        if (header)
            header.insertAdjacentHTML('afterend', html);
        else
            frame.insertAdjacentHTML('afterbegin', html);
    }).catch(() => { });
}
