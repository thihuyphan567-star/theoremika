import { unifiedItems, reviewRow, studentCourses, deskExtras } from './course-desk.js';
import { inDemo } from './identity.js';
import { recommendButton, lessonCards, skillMap } from './learning.js';
import { initials, hasPin, icon, esc, button, href, date, status, manualLink, head } from './ui.js';
/** The atlas sketch is a stand-alone example, never an answer to a student's task.
 * Axis origin, labels, slope triangle and the angle instrument share one coordinate map. */
export function graphExample(index = 0) {
    const variants = [[.5, 1], [-.5, 0], [1, -1], [-1, 1]];
    const [k, b] = variants[index % variants.length];
    const x = (t) => 221 + t * 31, y = (t) => 141 - (k * t + b) * 31;
    const a = Math.abs(k) === 1 ? -1 : -2, other = 2;
    const ax = x(a), ay = y(a), bx = x(other), by = y(other);
    const formula = 'y = ' + (k < 0 ? '−' : '') + (Math.abs(k) === 1 ? '' : '½') + 'x' + (b > 0 ? ' + ' + b : b < 0 ? ' − ' + Math.abs(b) : '');
    const angle = Math.atan(k), radius = 40;
    const endX = ax + radius * Math.cos(angle), endY = ay - radius * Math.sin(angle);
    const shape = `M${ax} ${ay}H${bx}V${by}Z`;
    const xLabel = ay + (k > 0 ? 24 : -14), yLabelX = bx + 13;
    return `<svg viewBox="0 0 442 274" class="live-graph" role="img" aria-label="Пример: ${formula}, точки A (${a}; ${a * k + b}) и B (${other}; ${other * k + b})">
 <defs>
 <pattern id="graph-paper" width="31" height="31" x="4" y="17" patternUnits="userSpaceOnUse"><path d="M31 0H0V31" stroke="#fff" stroke-opacity=".2" stroke-width="1.5" fill="none"/></pattern>
 <pattern id="cross-section" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M3 0V6" stroke="#fff" opacity=".48"/></pattern>
 </defs>
 <rect width="442" height="274" fill="url(#graph-paper)"/>
 <g stroke="#d6e0ff" stroke-width="1.15" fill="none" stroke-linecap="round">
 <path d="M0 141H423l-8-4m8 4-8 4 M221 274V12l4 8m-4-8-4 8"/>
 ${Array.from({ length: 13 }, (_, i) => `<path d="M${x(i - 6)} 138v6"/>`).join('')}
 ${Array.from({ length: 7 }, (_, i) => `<path d="M218 ${141 + (i - 3) * 31}h6"/>`).join('')}
 </g>
 <g fill="#e1e9ff" font-size="17" font-family="Georgia,serif" font-style="italic">
 <text x="414" y="162">x</text><text x="233" y="24">y</text></g>
 <path d="${shape}" fill="url(#cross-section)"/>
 <path d="M${ax} ${ay}H${bx}V${by}" fill="none" stroke="#ffb28f" stroke-width="2.5" stroke-dasharray="5 4"/>
 <path d="M${ax + radius} ${ay} A${radius} ${radius} 0 0 ${k > 0 ? 0 : 1} ${endX} ${endY}" fill="none" stroke="#ffc9b0" stroke-width="3"/>
 <path d="M0 ${y(-221 / 31)} 442 ${y(221 / 31)}" stroke="#fff" stroke-width="3.7" fill="none"/>
 <g fill="#fff" font-size="16" font-weight="700" class="engraved">
 <text x="${ax - 8}" y="${ay + (k > 0 ? -15 : 25)}" text-anchor="end">A</text>
 <text x="${bx + 8}" y="${by + (k > 0 ? -15 : 25)}">B</text>
 <text x="${(ax + bx) / 2 - 11}" text-anchor="end" y="${xLabel}">${other - a}</text>
 <text x="${yLabelX}" y="${(ay + by) / 2 + 5}">${k > 0 ? '' : '−'}${Math.abs(k * (other - a))}</text></g>
 ${[[ax, ay], [bx, by]].map(([px, py]) => `<circle cx="${px}" cy="${py}" r="16" fill="#ffb18d" fill-opacity=".26"/><circle cx="${px}" cy="${py}" r="7" stroke="#fff" stroke-width="2.65" fill="#ff7541"/>`).join('')}
 <g transform="translate(22 22)"><rect width="127" height="44" rx="8" fill="#fff"/><text x="63.5" y="29" text-anchor="middle" fill="#163796" font-size="23" font-style="italic" font-family="Georgia,serif">${formula}</text></g>
 </svg>`;
}
const long = (d, weekday = false) => d.toLocaleDateString('ru-RU', { ...(weekday ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' });
const hm = (d) => d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const now = () => Date.now();
export function dateInput(date) {
    return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export const hours = (l) => long(new Date(l.starts_at)) + ' · ' + hm(new Date(l.starts_at)) + '–' + hm(new Date(Date.parse(l.starts_at) + 60000 * l.duration));
export const roster = (h, group, at = now()) => h.students.filter(a => h.memberships.some(m => m.student === a.id && m.group_id === group && Date.parse(m.joined_at) <= at && (!m.left_at || Date.parse(m.left_at) > at)));
export const isOpen = (w) => w.status === 'issued' || w.status === 'clarify';
const day = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const pending = (h) => h.works.filter(w => w.status === 'pending').sort((a, b) => Date.parse(a.received_at) - Date.parse(b.received_at));
function taskIcon(w) {
    const key = w.status === 'clarify' ? 'chat' : w.type === 'written' ? 'edit' : w.type === 'matrix' ? 'matrix' : 'bolt';
    return `<span class="tile ${w.status === 'clarify' ? 'sand' : w.type === 'written' ? 'lilac' : 'sky'}">${icon(key, 24)}</span>`;
}
function due(w) {
    if (!w.due_at)
        return '';
    const d = new Date(w.due_at);
    if (w.late)
        return ' · Позже срока';
    if (+d < now())
        return !w.latest ? ' · Срок прошёл' : '';
    return ' · ' + (d.toDateString() === day(new Date(), 1).toDateString() ? 'завтра' : d.toDateString() === new Date().toDateString() ? 'сегодня' : long(d));
}
export function line(w, t = false, saved = false) {
    const desc = [w.slot ? '№ ' + w.slot : '', t ? w.title : (w.set_title || (w.practice ? 'Тренировка' : '')), w.type === 'written' ? 'Проверит учитель' : 'Автопроверка', w.minutes + ' мин'].filter(Boolean).join(' · ');
    return `<a class="entry" href="#work/${w.id}" data-search="${esc([w.learner, w.title, w.prompt, w.set_title, w.skill].join(' ').toLowerCase())}" data-state="${w.status}">
 ${taskIcon(w)}<span class="grow"><b>${esc(t ? w.learner : w.title)}</b><small>${esc(desc + due(w))}</small></span>${status(w, saved)}${icon('right', 16)}</a>`;
}
export function fence() {
    return `<div class="stack"><h2 id="modal-title">24 метра ограды</h2><p>Построй прямоугольный участок максимальной площади. Выбирай длину в целых метрах, ширина изменится сама.</p>
 <div id="field">${plot(3)}</div><label>Длина, м<input id="length" type="range" min="1" max="11" step="1" value="3"></label>
 ${button('measure', 'Проверить площадь', 'btn primary')}<div role="status" id="field-result"></div></div>`;
}
export function plot(n) {
    const width = n * 20, height = (12 - n) * 20, x = 160 - width / 2, y = 116 - height / 2;
    return `<svg viewBox="0 0 320 235" class="plot" aria-hidden="true"><defs><pattern id="grass" x="${x}" y="${y}" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#dcf89e" stroke="#9ec94b"/></pattern></defs>
 <rect x="${x}" y="${y}" width="${width}" height="${height}" stroke="#264820" stroke-width="2.5" fill="url(#grass)"/></svg>
 <p class="formula" aria-live="polite">${n} м × ${12 - n} м = <b>${n * (12 - n)} м²</b></p>`;
}
export function progress(h, id = '') {
    const count = (s) => h.works.filter(w => w.status === s).length;
    return skillMap(h, id) + `<div class="stack">
 <h2 class="past-title">Мои результаты</h2><div class="stats">${[['Принято', count('accepted')], ['Нужно уточнить', count('clarify')], ['На проверке', count('pending')]].map(([label, n]) => `<div class="card"><strong>${n}</strong>${label}</div>`).join('')}</div>
 <section class="card stack"><h2>Домашние работы</h2>${h.sets.map(s => { const list = h.works.filter(w => w.set_id === s.id), n = list.filter(w => w.status === 'accepted').length; return `<div><div class="line"><b>${esc(s.title)}</b><span>Принято: ${n} из ${list.length}</span></div><progress max="${list.length}" value="${n}"></progress></div>`; }).join('') || '<p>Комплекты пока не выданы.</p>'}${href('notebook', 'Перейти в тетрадь ' + icon('arrow'), 'textbtn')}</section>
 <section class="card"><div class="line"><h2>Посещения</h2>${href('schedule', 'Расписание', 'textbtn')}</div>${h.lessons.filter(l => !l.cancelled && Date.parse(l.starts_at) < now()).map(l => `<div class="metric">${esc(l.title)} · ${date(l.starts_at)}<b>${mark(h, l.id, h.user.id)}</b></div>`).join('') || '<p>Занятий ещё не было.</p>'}</section></div>`;
}
export const labels = { present: 'На уроке', absent: 'Пропуск', late: 'Опоздание', excused: 'По уважительной причине' };
export function mark(h, l, student) {
    const rec = h.attendance.find(a => a.lesson_id === l && a.student === student);
    return rec ? labels[rec.status] : 'Без отметки';
}
export function schedule(h, week = '') {
    const dayOf = /^\d{4}-\d{2}-\d{2}$/.test(week) ? new Date(week + 'T12:00:00') : new Date();
    if (!Number.isFinite(+dayOf))
        dayOf.setTime(Date.now());
    const monday = day(dayOf, -((dayOf.getDay() + 6) % 7));
    const ref = (n) => 'schedule/' + dateInput(day(monday, n)).slice(0, 10);
    const t = h.user.role === 'teacher', zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const render = (lesson) => href('lesson/' + lesson.id, `<span class="tile lilac">${icon('calendar')}</span><span class="grow"><b>${esc(lesson.title)}</b><small>${esc(lesson.group_name)} · ${hours(lesson)}</small></span><span class="tag ${lesson.cancelled ? 'ask' : ''}">${lesson.cancelled ? 'Отменён' : t ? 'Журнал' : 'Об уроке'}</span>`, 'entry');
    const upcoming = h.lessons.filter(l => Date.parse(l.starts_at) + l.duration * 60000 >= now());
    const past = h.lessons.filter(l => !upcoming.includes(l)).reverse();
    const agenda = Array.from({ length: 7 }, (_, i) => {
        const d = day(monday, i), same = (s) => new Date(s).toDateString() === d.toDateString();
        const lessons = h.lessons.filter(l => same(l.starts_at) && !l.cancelled);
        const due = new Map();
        for (const w of h.works)
            if (w.due_at && same(w.due_at) && w.set_id && !due.has(w.set_id))
                due.set(w.set_id, w);
        const reminders = t ? h.notes.filter(n => n.deadline === dateInput(d).slice(0, 10) && n.action) : [];
        return `<div class="day ${d.toDateString() === new Date().toDateString() ? 'current' : ''}"><b>${d.toLocaleDateString('ru-RU', { weekday: 'short' })} ${d.getDate()}</b>
  ${lessons.map(l => href('lesson/' + l.id, `<time>${hm(new Date(l.starts_at))}</time> ${esc(l.title)}`, 'event')).join('')}
  ${[...due.values()].map(w => href(t ? 'queue/' + w.set_id : 'work/' + w.id, 'Сдать · ' + esc(w.set_title), 'assignment')).join('')}
  ${reminders.map(n => href('person/' + n.student, esc(n.action), 'reminder')).join('')}</div>`;
    }).join('');
    const panel = `<section class="card stack"><div class="line week-nav"><h2>${long(monday)} — ${long(day(monday, 6))}, ${day(monday, 6).getFullYear()}</h2>
 <div class="actions">${href(ref(-7), icon('back', 15) + ' Назад')}${href('schedule', 'Сегодня', 'btn soft')}${href(ref(7), 'Дальше ' + icon('arrow', 15))}</div></div><div class="agenda">${agenda}</div></section>`;
    return head('Календарь', 'Расписание', 'Время на устройстве · ' + esc(zone)) + `<div class="stack">${panel}${t ? href('groups', 'Запланировать урок', 'btn primary fit') : ''}
 <h2>Впереди</h2><div class="card flush">${upcoming.map(render).join('') || '<p class="empty">Уроков пока нет.</p>'}</div><h2>Прошедшие</h2><div class="card flush">${past.map(render).join('') || '<p class="empty">Уроков ещё не было.</p>'}</div></div>`;
}
const dueTime = (w) => w.due_at ? Date.parse(w.due_at) : Infinity;
function active(h, saved) {
    const tomorrow = +day(new Date(), 1);
    const priority = (w) => w.practice ? 4 : dueTime(w) < tomorrow ? 0 : w.status === 'clarify' ? 1 : saved.has(w.id) ? 2 : 3;
    return h.works.filter(isOpen).sort((a, b) => priority(a) - priority(b) || dueTime(a) - dueTime(b) ||
        Number(b.status === 'clarify') - Number(a.status === 'clarify') || Number(saved.has(b.id)) - Number(saved.has(a.id)) ||
        (a.set_id === b.set_id ? (a.slot || 0) - (b.slot || 0) : Date.parse(a.issued_at) - Date.parse(b.issued_at)));
}
const calendar = () => href('schedule', icon('calendar', 18) + `<span>${long(new Date(), true)}</span>`, 'date');
const nextLessons = (h) => h.lessons.filter(l => !l.cancelled && Date.parse(l.starts_at) + l.duration * 60000 >= now()).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
function upcoming(h) {
    const t = h.user.role === 'teacher';
    return `<section class="card upcoming"><div class="line"><h2>Ближайшие уроки</h2>${href('schedule', icon('calendar', 20) + '<span class="sr">Всё расписание</span>', 'square')}</div>
 ${nextLessons(h).slice(0, 2).map(l => {
        const d = new Date(l.starts_at);
        return href('lesson/' + l.id, `<time datetime="${esc(l.starts_at)}"><span>${d.toLocaleDateString('ru-RU', { weekday: 'short' })}</span>${d.getDate()}</time><span class="grow"><b>${esc(l.title)}</b><small>${long(d)} · ${hm(d)}${t ? ' · ' + esc(l.group_name) : ''}</small></span>${icon('right', 16)}`, 'entry inset');
    }).join('') || '<p class="empty flat">Здесь появится следующее занятие.</p>'}
 ${href('schedule', 'Расписание ' + icon('arrow', 16), 'textbtn')}</section>`;
}
function compassPrint() {
    // A transparent set of construction lines. Buttons above it are the actual assignment.
    return `<svg class="compass-print" aria-hidden="true" viewBox="0 0 442 274" fill="none">
 <g stroke="currentColor">
 ${Array.from({ length: 11 }, (_, i) => `<ellipse cx="221" cy="137" rx="${135 + i * 10}" ry="${51 + i * 8}" transform="rotate(${-5 - i * 3} 221 137)"/>`).join('')}
 <path d="M221 0V274M0 137H442M25 251 417 23" stroke-dasharray="4 4"/>
 </g>
 <g fill="#ff8959" stroke="#fff" stroke-width="2"><circle cx="75" cy="222" r="6"/><circle cx="367" cy="52" r="6"/></g>
 </svg>`;
}
function paperStack() {
    return `<svg viewBox="0 0 146 136" fill="none" class="review-print" aria-hidden="true">
 <g stroke="#d4dfff" stroke-width="1.25">
 <path d="m12 39 61-28 47 74-61 30Z" transform="rotate(-8 70 70)"/>
 <path d="m27 26 73-15 22 96-73 15Z"/>
 <path d="m39 12 77-1 1 98-77 1Z"/>
 </g>
 <g transform="rotate(12 75 78)">
 <rect x="51" y="12" width="72" height="96" rx="4" fill="#fff"/>
 <path d="M61 27h31M61 35h49M61 42h46M61 49h17" stroke="#2649d5" stroke-width="2"/>
 <path d="M61 88 104 60v28Z" fill="#e9edff" stroke="#2747c9" stroke-width="2"/>
 <path d="M62 88h50M104 60v35" stroke="#ff8050" stroke-dasharray="3 3"/>
 <circle cx="104" cy="60" r="3" fill="#ff7049"/>
 </g></svg>`;
}
function spotlight(h, saved) {
    const outstanding = active(h, saved).filter(w => !w.practice || !h.learning?.skills.some(s => s.id === w.skill_id && s.postponed)), hw = outstanding.find(w => !w.practice);
    const urgent = hw && (dueTime(hw) < +day(new Date(), 1) || hw.status === 'clarify' || saved.has(hw.id));
    const rec = h.learning?.recommendations[0], pickRec = rec && !urgent && (rec.due || rec.work_id || !hw);
    if (pickRec) {
        return { hasRecommendation: true, html: `<section class="focus-study atlas-cover">
  <div class="focus-text"><div class="focus-kind">${icon(rec.due ? 'refresh' : 'target', 17)} ${rec.due ? 'Время повторить' : 'Новый навык'}<i></i>${rec.minutes} мин</div>
  <h2>${esc(rec.title)}</h2><p>${esc(rec.reason)}</p>
  <div class="actions">${recommendButton(rec)}${button('later:' + rec.skill_id, 'На завтра', 'textbtn later')}</div></div>
  <div class="graph-wrap"><div id="home-figure" aria-live="polite">${graphExample()}</div>
  <button type="button" class="change-line" data-do="example-graph" data-variant="0">${icon('refresh', 15)} Ещё пример</button></div></section>` };
    }
    const w = hw || outstanding[0];
    const total = w?.set_id ? h.works.filter(x => x.set_id === w.set_id).sort((a, b) => (a.slot || 0) - (b.slot || 0)) : w ? [w] : [];
    const accepted = total.filter(q => q.latest).length;
    const welcome = !inDemo() && !h.works.length;
    const kind = welcome ? 'Лаборатория' : w ? w.status === 'clarify' ? 'Вернуться к решению' : saved.has(w.id) ? 'Черновик' : w.practice ? 'Тренировка' : 'Домашняя работа' : 'Мои результаты';
    const title = welcome ? 'Как разрезать куб?' : w ? w.title : h.works.some(x => x.status === 'pending') ? 'Ждём проверку' : h.works.some(isOpen) ? 'На сегодня всё' : h.works.length ? 'Всё решено' : 'С чего начать?';
    const desc = welcome ? 'Здесь появится первое задание от преподавателя. Пока попробуй построить сечение куба по трём точкам.' : w ? w.status === 'clarify' ? (w.automatic ? 'Сверь вычисления и попробуй снова.' : 'Внутри есть вопрос преподавателя.') : (w.set_id ? `${esc(w.set_title)} · № ${w.slot}` : w.type === 'written' ? 'Понадобится развёрнутое решение.' : 'Короткая задача с автопроверкой.') : h.works.length ? 'Загляни в тетрадь или проверь идею в лаборатории.' : 'Прими приглашение преподавателя в тетради.';
    const name = w?.due_at ? (dueTime(w) < now() ? 'Срок прошёл, сдать можно' : 'До ' + date(w.due_at)) : '';
    return { hasRecommendation: false, html: `<section class="focus-study set-focus"><div class="focus-text">
 <div class="focus-kind">${icon(w?.status === 'clarify' ? 'chat' : 'book', 17)} ${kind}${w ? `<i></i>${w.minutes} мин` : ''}</div><h2>${esc(title)}</h2><p>${desc}</p>
 <div class="actions">${href(welcome ? 'lab' : w ? 'work/' + w.id : 'notebook', (welcome ? 'Открыть лабораторию' : w ? saved.has(w.id) ? 'Продолжить' : 'Открыть задание' : 'Открыть тетрадь') + icon('arrow', 18), 'btn primary')}${name ? `<small>${name}</small>` : ''}</div></div>
 <div class="set-ribbon">${total.length ? compassPrint() : ''}${total.length ? `<div class="step-tiles">${total.slice(0, 8).map((q, i) => href('work/' + q.id, `<span class="sr">${esc(q.title)}</span>${q.status === 'accepted' ? icon('check', 28) : q.slot || i + 1}`, 'step ' + q.status + (q === w ? ' selected' : ''))).join('')}</div><small>${total.length > 8 ? 'Первые 8 номеров · ' : ''}Сдано ${accepted} из ${total.length}</small>` : `<div class="mini-graph">${graphExample()}</div>`}</div></section>` };
}
export function plan(h, budget, saved) {
    const all = active(h, saved).filter(w => !w.practice);
    let remaining = budget;
    const subset = all.filter(w => { if (remaining >= w.minutes) {
        remaining -= w.minutes;
        return true;
    } return false; });
    const first = all[0], items = first ? h.works.filter(w => first.set_id ? w.set_id === first.set_id : w.id === first.id) : [];
    const completed = items.filter(w => w.latest).length;
    const rows = subset.map(w => `<a class="entry inset" href="#work/${w.id}">${taskIcon(w)}<span class="grow"><b>${esc(w.title)}</b>
 <small>${esc([w.slot ? '№ ' + w.slot : '', w.type === 'written' ? 'Решение с пояснением' : 'Автопроверка', w.minutes + ' мин'].filter(Boolean).join(' · '))}</small></span>
 ${saved.has(w.id) || w.status === 'clarify' ? `<span class="tag">${saved.has(w.id) ? 'Черновик' : 'Исправить'}</span>` : ''}${icon('right', 17)}</a>`).join('');
    return `<div class="line"><h2>Домашняя работа</h2>
 <div class="segments" role="group" aria-label="Сколько минут есть на домашнюю работу?">${[5, 15, 30].map(m => `<button data-do="budget:${m}" class="${budget === m ? 'selected' : ''}" aria-pressed="${budget === m}">${m} мин</button>`).join('')}</div></div>
 ${first ? `<div class="assignment-progress"><div class="line"><b>${esc(first.set_title || first.title)}</b><span>${first.due_at ? (dueTime(first) < now() ? 'Срок прошёл' : 'До ' + date(first.due_at)) : ''}</span></div>
 <div class="bar-count"><progress max="${items.length}" value="${completed}" aria-label="Сдано в ближайшей работе"></progress><small>${completed} из ${items.length}</small></div></div>` : ''}
 ${rows || `<p class="empty flat">${all.length ? `Ни один номер не помещается в ${budget} минут. Выбери больше времени или открой все задания.` : 'Новых заданий от преподавателя нет.'}</p>`}
 ${href('practice/assigned', 'Все задания' + (all.length ? ' · осталось ' + all.length : '') + icon('arrow', 17), 'textbtn')}`;
}
function teacherToday(h) {
    const all = unifiedItems(h), waiting = all.filter(w => w.state === 'pending'), first = waiting[0];
    const experienced = h.students.filter(p => p.state === 'connected' && p.enabled !== false);
    const firstStep = !inDemo() && !h.works.length && !h.students.some(p => p.state === 'connected');
    const guideTitle = !h.students.length ? 'Пригласи первого ученика' : h.students.some(p => p.state === 'waiting') ?
        'Ждём первого входа ученика' : 'Проверь доступ учеников';
    const lastWeek = Date.now() - 604800000;
    const pendingStudents = new Set(waiting.map(w => w.student));
    const dateToday = dateInput(new Date()).slice(0, 10);
    const actions = experienced.map(p => {
        const note = h.notes.find(n => n.student === p.id), works = h.works.filter(w => w.student === p.id);
        const human = works.some(w => !w.automatic && w.reviewed_at && Date.parse(w.reviewed_at) >= lastWeek);
        const submitted = works.some(w => w.received_at && Date.parse(w.received_at) >= lastWeek);
        const need = h.class_learning?.[p.id]?.skills.find(s => s.need_help);
        const due = note?.deadline && note.deadline <= dateToday;
        return { p, priority: due ? 0 : need ? 1 : note?.action ? 2 : pendingStudents.has(p.id) ? 3 : !human && submitted ? 4 : !submitted ? 5 : 6,
            text: note?.action ? note.action + (note.deadline ? ' · ' + new Date(note.deadline + 'T12:00:00').toLocaleDateString('ru-RU') : '') : need ? 'Разобрать: ' + need.title : pendingStudents.has(p.id) ? 'Решение ждёт ответа' : submitted ? 'Без личного отклика за неделю' : 'Без сдач за неделю' };
    }).filter(a => a.priority < 6).sort((a, b) => a.priority - b.priority);
    return `<div class="line title teacher-title"><div>${calendar()}<h1>Рабочий стол</h1></div><div class="actions">${href('studio', 'Банк заданий')}${href('compose', icon('plus') + ' Собрать комплект', 'btn primary')}</div></div>
 <div class="teacher-board"><section class="card inbox">
 ${firstStep ? `<div class="line"><h2>С чего начать</h2>${href('courses', 'Курсы ' + icon('arrow', 16), 'textbtn')}</div>` :
        `<div class="line"><h2>На проверке <span class="count">${waiting.length}</span></h2>${href('queue', 'Все работы ' + icon('arrow', 16), 'textbtn')}</div>`}
 ${firstStep ? `<div class="review-focus">${paperStack()}<h3>${guideTitle}</h3>
 <div class="actions">${href('students', h.students.length ? 'Открыть доступ' : 'Создать приглашение', 'btn primary')}</div></div>
 <p>Когда ученик войдёт по личной ссылке, открой курс и добавь его в разделе «Группа».</p>` :
        first ? `<div class="review-focus">${paperStack()}<div class="line"><span class="focus-kind">${icon('edit', 17)} ${first.courseId ? 'Курс' : 'Разовое'} · ${esc(first.title)}</span><small>${date(first.date)}</small></div>
 <h3>${esc(first.learner)}</h3><div class="actions">${href(first.href.slice(1), 'Проверить ' + icon('arrow', 18), 'btn primary')} ${href('queue', 'Вся очередь', 'textbtn')}</div></div>` : `<div class="review-focus">${paperStack()}<h3>Все решения проверены</h3>${href('editor', 'Создать задачу', 'btn primary')}</div>`}
 ${all.filter(w => w !== first).slice(0, 5).map(reviewRow).join('')}
 </section>
 <div class="teacher-schedule">${upcoming(h)}</div>
 <section class="card monitor"><div class="line"><h2>Кому помочь</h2>${href('groups', 'Все группы ' + icon('arrow', 16), 'textbtn')}</div>
 ${actions.slice(0, 5).map(({ p, text }) => href('person/' + p.id, `<span class="avatar">${initials(p.name)}</span><span class="grow"><b>${esc(p.name)}</b><small>${esc(text)}</small></span>${icon('right', 17)}`, 'entry inset')).join('') || '<p class="empty flat">Нет открытых вопросов.</p>'}</section>
 <aside class="card cohort"><h2>Мои группы</h2>
 ${h.groups.map(g => href('groups/' + g.id, `<span class="tile lilac">${icon('people', 22)}</span><span class="grow"><b>${esc(g.name)}</b><small>Участников: ${roster(h, g.id).length}</small></span>${icon('right', 16)}`, 'entry inset')).join('')}
 <div class="actions">${button('new-group', icon('plus', 17) + ' Новая группа', 'btn soft')}${href('students', 'Доступ', 'textbtn')}</div></aside></div>${deskExtras(h)}`;
}
export function today(h, saved, budget = 15) {
    if (h.user.role === 'teacher')
        return teacherToday(h);
    const student = esc(h.user.name.split(' ')[0]), main = spotlight(h, saved);
    const rec = h.learning?.recommendations[main.hasRecommendation ? 1 : 0];
    return `<div class="line title student-title"><h1>Твой день, <span>${student}</span></h1>${calendar()}</div>
 ${main.html}
 ${studentCourses(h)}
 <div class="student-board"><section class="card plan" id="dayplan">${plan(h, budget, saved)}</section>
 <aside class="stack">${upcoming(h)}${rec ? `<section class="card starter"><span class="tile sky">${icon('bolt', 22)}</span><div class="grow"><small>Ещё ${rec.minutes} мин</small><b>${esc(rec.title)}</b></div>${recommendButton(rec, 'textbtn')}</section>` : ''}</aside>
 </div>
 ${inDemo() && !h.works.length ? `<details class="card invite-extra" open><summary>У меня есть приглашение</summary>${manualLink()}</details>` : ''}`;
}
export const find = (label) => `<label class="find"><span class="sr">${esc(label)}</span>${icon('search', 18)}<input id="search" type="search" placeholder="${esc(label)}"></label>`;
const filter = (label, options) => `<select id="state" class="fit" aria-label="${label}">${Object.entries(options).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>`;
export function practice(h, saved, id = '') {
    const assigned = id === 'assigned';
    const sorted = [...active(h, saved), ...h.works.filter(w => !isOpen(w))].filter(w => !assigned || !w.practice);
    return `<div class="line page-top">${head('Математика', 'Практика')}<div class="actions">${href('practice', 'Тренировки', 'btn ' + (!assigned ? 'primary' : ''))}${href('practice/assigned', 'Домашние работы', 'btn ' + (assigned ? 'primary' : ''))}</div></div>
 <div class="stack">${assigned ? '' : lessonCards(h)}
 <div class="line library-heading"><h2>${assigned ? 'Выдано учителем' : 'Мои задания'}</h2>${find('Поиск по теме или условию')}${filter('Статус', { '': 'Все статусы', issued: 'Ещё не сдано', clarify: 'Исправить', pending: 'На проверке', accepted: 'Принято' })}</div>
 <div class="card flush">${sorted.map(w => line(w, false, saved.has(w.id))).join('')}<p class="empty" id="no-results" ${sorted.length ? 'hidden' : ''}>Нет подходящих заданий.</p></div></div>`;
}
export function notebook(h, saved) {
    const rows = [...h.works].sort((a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)) || Date.parse(b.received_at || b.issued_at) - Date.parse(a.received_at || a.issued_at));
    return `<div class="line page-top">${head('Попытки и комментарии', 'Тетрадь')}${href('lab/saved', icon('flask') + ' Мои опыты', 'btn soft')}</div>
 <div class="stack"><div class="line">${find('Поиск по задаче или теме')}${filter('Содержимое тетради', { '': 'Все записи', pinned: 'Закладки', draft: 'Черновики', clarify: 'Исправить', pending: 'На проверке', accepted: 'Принято' })}</div>
 <div class="card flush">${rows.map(w => {
        const savedHere = saved.has(w.id), pinned = hasPin(h, w.id);
        return `<a class="entry note-row" href="#work/${w.id}" data-state="${w.status}${savedHere ? ' draft' : ''}${pinned ? ' pinned' : ''}" data-search="${esc([w.title, w.prompt, w.set_title, w.skill, w.tutor].join(' ').toLowerCase())}">
   ${taskIcon(w)}<span class="grow"><b>${pinned ? icon('bookmark', 16) : ''} ${esc(w.title)}</b><small>${w.ordinal ? 'Попыток: ' + w.ordinal + ' · ' : ''}${date(w.received_at || w.issued_at)}${savedHere ? ' · Черновик' : ''}</small></span>${status(w, savedHere)}${icon('right', 16)}</a>`;
    }).join('')}<p id="no-results" class="empty" ${rows.length ? 'hidden' : ''}>Таких записей пока нет.</p></div></div>
 ${inDemo() ? `<details class="card invite-extra"><summary>У меня есть приглашение</summary>${manualLink()}</details>` : ''}`;
}
