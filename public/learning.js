import { esc, icon, href, button, preference } from './ui.js';
const statusLabel = { empty: 'Ещё не пробовал', learning: 'В процессе', independent: 'Решил сам', confirmed: 'Подтверждён' };
const kindLabel = { independent: 'Самостоятельно', mistake: 'Есть ошибка', assisted: 'Без зачёта навыка', void: 'Исключено' };
export const titles = { coordinates: 'Координаты', slope: 'Наклон прямой', intercept: 'Свободный член' };
const displayDate = (s) => new Date(s + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
export function practiceButton(skill, cls = 'btn soft') {
    if (skill.pending)
        return '<span class="pill pending">На проверке</span>';
    if (skill.open_id)
        return href('work/' + skill.open_id, 'Продолжить ' + icon('arrow', 17), cls);
    if (!skill.remaining)
        return '<small>Все доступные примеры открыты.</small>';
    return button('train:' + skill.id, (skill.available ? 'Решать' : 'Проверить себя') + icon('arrow', 17), cls);
}
export function recommendButton(r, cls = 'btn primary') {
    return r.work_id ? href('work/' + r.work_id, 'Продолжить ' + icon('arrow', 18), cls) :
        button('train:' + r.skill_id, (r.due ? 'Повторить' : 'Решить задачу') + icon('arrow', 18), cls);
}
export function smallDiagram(id) {
    const mode = id === 'coordinates' ? 0 : id === 'slope' ? 1 : 2;
    const inside = [
        '<path d="M29 12v17H12" fill="none" stroke="currentColor" stroke-dasharray="2 2"/><circle cx="29" cy="12" r="4" fill="#f27447"/>',
        '<path d="m6 33 32-27" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="29" cy="13.6" r="4" fill="#f27447"/>',
        '<path d="m5 10 34 21" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="14" r="4" fill="#f27447"/>'
    ][mode];
    return `<svg aria-hidden="true" width="42" height="42" viewBox="0 0 44 44"><path d="M4 29H40M12 4v36" stroke="currentColor" stroke-width="1.5" opacity=".55"/>${inside}</svg>`;
}
export function lessonCards(h) {
    const record = h.learning;
    if (!record)
        return '';
    const { skills } = record;
    const challenge = skills.find(s => s.challenge);
    return `<div class="practice-list">${skills.map(s => `<article class="card practice-card">
  <div class="line"><span class="mini-chart ${s.id}">${smallDiagram(s.id)}</span>${skillFlag(s)}</div>
  <h3>${titles[s.id]}</h3><p>${esc(s.description)}</p>
  <div class="line">${practiceButton(s)}${href('progress/' + s.id, 'Разбор', 'textbtn')}</div>
 </article>`).join('')}</div>
 <div class="experiments">
 ${challenge?.challenge ? `<div class="challenge"><span class="tile">${icon('star', 24)}</span><div class="grow"><small>Задача со звёздочкой · ${challenge.challenge.minutes} мин</small><h3>${esc(challenge.challenge.title)}</h3><p>${challenge.challenge.title === 'Параллель с параметром' ? 'Подбери параметр так, чтобы две прямые были параллельны.' : 'Дополнительная задача · ' + titles[challenge.id]}</p></div>
 ${challenge.challenge.work_id ? href('work/' + challenge.challenge.work_id, 'Продолжить') : button('challenge:' + challenge.id, 'Принять вызов')}</div>` : ''}
 <a class="explore" href="#lab"><span class="tile">${icon('flask', 24)}</span><div class="grow"><small>Лаборатория</small><h3>Что меняет наклон?</h3><p>Двигай точки, сравнивай прямые и проверяй свои догадки.</p></div>${icon('arrow')}</a></div>`;
}
function skillFlag(s) {
    return `<span class="skill-state ${s.status}">${s.status === 'confirmed' ? icon('check', 15) : ''} ${statusLabel[s.status]}</span>`;
}
function nextDate(s) {
    if (s.pending)
        return 'Ждём проверку';
    if (s.postponed)
        return 'Отложено до завтра';
    if (s.freshness === 'due')
        return 'Повтор сегодня';
    if (s.freshness === 'overdue')
        return 'Пора повторить';
    if (s.open_id)
        return 'Начато';
    return s.next_date ? 'Повтор ' + displayDate(s.next_date) : s.available ? 'Можно начать' : 'Сначала основа';
}
function evidence(s) {
    if (!s.evidence.length)
        return `<p class="at-empty">${s.pending ? 'Здесь появится результат проверки.' : 'Здесь появятся проверенные решения и пояснения к ним.'}</p>`;
    const eventIcon = { independent: 'check', mistake: 'edit', assisted: 'chat', void: 'close' };
    const rows = s.evidence.map(e => href('work/' + esc(e.work_id), `<span class="at-mark">${icon(eventIcon[e.kind], 16)}</span>
  <span class="at-entry-text"><span class="at-meta"><strong>${kindLabel[e.kind]}</strong><time datetime="${esc(e.day)}">${displayDate(e.day)}</time></span>
  <b>${esc(e.title)}</b><small>${esc(e.reason)}</small></span>${icon('right', 17)}`, 'at-entry at-' + e.kind));
    return `<div class="at-events">${rows.slice(0, 3).join('')}${rows.length > 3 ? `<details class="at-more"><summary>Предыдущие попытки · ${rows.length - 3}</summary>${rows.slice(3).join('')}</details>` : ''}</div>`;
}
export function pupilMap(record) {
    if (!record)
        return '';
    return `<section class="card stack slim tutor-map"><h2>Карта навыков</h2>${record.skills.map(s => `<details><summary><span>${titles[s.id]}</span> ${skillFlag(s)}</summary><p>${esc(s.reason)}</p><small>${nextDate(s)}</small>${evidence(s)}</details>`).join('')}</section>`;
}
function prize(record) {
    const score = record.xp % 50;
    return `<section class="card stack slim rewards"><div class="line"><h2>${icon('badge', 23)} Уровень ${record.level}</h2><b>${record.xp} XP</b></div>
 <progress max="50" value="${score}" aria-label="Опыт на этом уровне"></progress><small>До следующего уровня · ${50 - score} XP</small>
 ${record.achievements.length ? `<div class="rewards-list">${record.achievements.map(a => `<span>${icon('spark', 16)}${esc(a)}</span>`).join('')}</div>` : ''}
 <details><summary>Как считается опыт</summary><p>10 XP за первое самостоятельное решение в каждом семействе задач, 20 за подтверждённый навык и 5 за первое принятое исправление в нём. Каждые 50 XP открывают новый уровень.</p><small>Опыт и награды можно скрыть в профиле.</small></details></section>`;
}
// The URL identifies a skill first. An optional suffix only changes the
// representation, so a saved #progress/slope link always opens the map.
const filters = {
    list: { label: 'Все', match: (_) => true },
    due: { label: 'Пора повторить', match: (s) => !s.pending && !s.postponed && ['due', 'overdue'].includes(s.freshness) },
    open: { label: 'В работе', match: (s) => s.pending || !!s.open_id || s.status === 'learning' || s.status === 'independent' },
    confirmed: { label: 'Подтверждены', match: (s) => s.status === 'confirmed' },
    new: { label: 'Новые', match: (s) => s.status === 'empty' && !s.open_id && !s.pending }
};
const filterNames = Object.keys(filters);
const path = (s, mode = 'map') => 'progress/' + s.id + (mode === 'map' ? '' : '~' + mode);
const current = (on) => on ? ' aria-current="true"' : '';
const ready = (s) => s.status === 'confirmed' || s.status === 'independent';
const stateIcon = { empty: 'plus', learning: 'edit', independent: 'bolt', confirmed: 'check' };
function marker(s) {
    const state = s.pending ? 'pending' : s.status;
    const label = s.pending ? 'На проверке' : s.status === 'empty' && s.open_id ? 'Начато' : statusLabel[s.status];
    return `<span class="at-state at-state-${state}">${icon(s.pending ? 'clock' : stateIcon[s.status], 14)}${label}</span>`;
}
function formula(id) {
    const mark = (key, t) => id === key ? `<strong>${t}</strong>` : t;
    return `<span class="at-formula" role="math" aria-label="Игрек равно ка икс плюс бэ">${mark('coordinates', 'y')} = ${mark('slope', 'k')}${mark('coordinates', 'x')} + ${mark('intercept', 'b')}</span>`;
}
/** One geometric seal per action. Shape and illustration identify what is
 * being practised; the text under it, not colour alone, identifies progress. */
function seal(id) {
    const point = (x, y) => `<circle cx="${x}" cy="${y}" r="5.6" class="at-seal-pin"/>`;
    const outline = {
        coordinates: 'M50 5a45 45 0 1 1 0 90a45 45 0 1 1 0-90',
        slope: 'M50 5C85 5 95 15 95 50S85 95 50 95 5 85 5 50 15 5 50 5Z',
        intercept: 'M43 7a14 14 0 0 1 14 0l28 16q7 4 7 12v30q0 8-7 12L57 93a14 14 0 0 1-14 0L15 77Q8 73 8 65V35q0-8 7-12Z'
    };
    const shapes = {
        coordinates: `<path class="at-seal-axis" d="M22 64H79l-5-3m5 3-5 3M35 78V20l-3 5m3-5 3 5"/>
   <path d="M35 35H64V64H35Z" fill="currentColor" fill-opacity=".08" stroke="none"/>
   <path stroke-dasharray="3 4" d="M35 35H64V64"/>${point(64, 35)}`,
        slope: `<path class="at-seal-axis" d="M17 63H83M30 81V18"/>
   <path d="M30 61H70V37Z" fill="currentColor" opacity=".14" stroke="none"/>
   <path stroke-dasharray="3 4" d="M30 61H70V37"/>
   <path d="M15 70L85 28" stroke-width="3.7"/>${point(30, 61)}${point(70, 37)}`,
        intercept: `<path class="at-seal-axis" d="M21 63H80M42 77V22l-3 5m3-5 3 5"/>
   <path d="M24 28L78 55" stroke-width="3.6"/><path d="M42 37V63" stroke-width="3"/>
   ${point(42, 37)}<text x="50" y="58" fill="currentColor" stroke="none">b</text>`
    };
    return `<svg class="at-seal" viewBox="0 0 100 100" aria-hidden="true" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round">
 <path class="at-seal-base" d="${outline[id]}"/>${shapes[id]}</svg>`;
}
const lines = {
    subject: 'Математика', unit: 'Линейная функция', notation: formula, diagram: seal, explore: example,
    lab: { slope: { path: 'lab', label: 'Исследовать наклон в лаборатории' } }
};
function course(record) {
    return record.skills.every(s => Object.hasOwn(titles, s.id)) ? lines : { subject: '', unit: 'Навыки курса' };
}
const skillName = (s) => Object.hasOwn(titles, s.id) ? titles[s.id] : esc(s.title);
function diagram(s, module) {
    return module.diagram?.(s.id) || `<span class="at-plain">${icon('layers', 24)}</span>`;
}
function tree(record, selected, module) {
    const nodes = record.skills, root = nodes.find(s => !s.prerequisites.length);
    const branches = nodes.filter(s => s !== root);
    const fork = root && branches.length === 2 && branches.every(s => s.prerequisites.length === 1 && s.prerequisites[0] === root.id);
    const ordered = fork ? [root, ...branches] : nodes;
    const node = (s, index) => {
        const deps = nodes.filter(n => s.prerequisites.includes(n.id)).map(skillName);
        return `<a href="#${path(s)}" class="at-node at-order-${index} at-is-${s.status}"${current(s === selected)}>
   <span class="at-plate">${diagram(s, module)}${filters.due.match(s) ? `<span class="at-reminder" title="Пора повторить">${icon('refresh', 15)}<span class="sr">Пора повторить</span></span>` : ''}</span>
   <span class="at-node-label"><b>${skillName(s)}</b>${marker(s)}</span>
   ${deps.length ? `<span class="${fork ? 'sr' : 'at-base'}">Основа: ${deps.join(', ')}</span>` : ''}
   ${icon('right', 17)}</a>`;
    };
    // Only draw this fork when the prerequisites really form it. For more
    // complex curricula list the actual bases instead of inventing edges.
    if (!fork)
        return `<div class="at-fallback">${ordered.map(node).join('')}</div>`;
    const branch = (to, d, y) => `<g class="at-branch ${selected === to || selected === root ? 'at-path-active' : ''} ${ready(root) ? '' : 'at-path-later'}">
   <path d="${d}"/><path d="M62 ${y - 2}L64 ${y}L62 ${y + 2}"/></g>`;
    return `<div class="at-tree at-show-${ordered.indexOf(selected)} ${ready(root) ? '' : 'at-waiting'}" role="group" aria-label="Связи навыков. Основа: ${skillName(root)}">
   <svg class="at-roads" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${branch(branches[1], 'M25 50H39C54 50 45 75 58 75H75', 75)}
    ${branch(branches[0], 'M25 50H39C54 50 45 25 58 25H75', 25)}
    <path d="M25 50H39" stroke="var(--blue)"/>
   </svg>
   ${ordered.map(node).join('')}
 </div>`;
}
function skillList(record, selected, mode, module) {
    const tabs = filterNames.map(key => {
        const group = record.skills.filter(filters[key].match);
        if (!group.length)
            return '';
        const pick = group.includes(selected) ? selected : group[0];
        return `<a class="at-filter" href="#${path(pick, key)}"${current(mode === key)}>${filters[key].label} <span>${group.length}</span></a>`;
    }).join('');
    const rows = record.skills.filter(filters[mode].match).map(s => `<a class="at-row at-is-${s.status}" href="#${path(s, mode)}"${current(selected === s)}>
   ${diagram(s, module)}<span><b>${skillName(s)}</b>${marker(s)}</span>
   <small>${nextDate(s)}</small>${icon('right', 17)}</a>`).join('');
    return `<div class="at-list"><div role="group" aria-label="Фильтр навыков" class="at-filters">${tabs}</div>${rows}</div>`;
}
function directions(s, record) {
    const prev = record.skills.filter(n => s.prerequisites.includes(n.id));
    const next = record.skills.filter(n => n.prerequisites.includes(s.id));
    const block = (label, list) => list.length ? `<div class="at-related"><span>${label}</span>${list.map(n => href(path(n), skillName(n) + icon('arrow', 15), 'at-tie')).join('')}</div>` : '';
    return block('Основа', prev) + block('Дальше', next);
}
function keyPanel(record) {
    const total = record.skills.length, done = record.skills.filter(s => s.status === 'confirmed').length;
    return `<div class="at-key">
  <span class="at-count"><span class="at-beads" aria-hidden="true">${record.skills.map(s => `<i class="at-is-${s.status}"></i>`).join('')}</span>Подтверждено: ${done} из ${total}</span>
  <details><summary>${icon('info', 16)} Как читать карту</summary>
   <p>Линия ведёт от базового навыка к тому, где он пригодится. После первого самостоятельного решения откроются рекомендации по следующим навыкам. Попробовать их можно и раньше.</p>
   <p>Чтобы подтвердить навык, реши две разные задачи на него с интервалом от трёх дней. Нужны разные способы решения и верные ответы с первой попытки без подсказок.</p>
   <p>Оранжевый значок ${icon('refresh', 14)} означает, что пора повторить. Ошибка не отменяет прежний результат.</p>
  </details></div>`;
}
// Independent illustrations, not copies of a learner's work. Presets use
// actual coordinates to derive every point and label; no API/XP side effects.
function sketch(id, index) {
    const x = (t) => 156 + t * 18, y = (t) => 72 - t * 18;
    const pin = (a, b, hot = false) => `<circle cx="${x(a)}" cy="${y(b)}" r="5.6" class="at-pin ${hot ? 'at-pin-accent' : ''}"/>`;
    const label = (px, py, t, end = false) => `<text x="${px}" y="${py}" text-anchor="${end ? 'end' : 'start'}">${t}</text>`;
    const signed = (n) => String(n).replace('-', '−');
    const line = (k, b, cls = 'at-line') => `<path d="M${x(-7.3)} ${y(-7.3 * k + b)}L${x(7.3)} ${y(7.3 * k + b)}" class="${cls}"/>`;
    let graph = '', legend = '', caption = '';
    if (id === 'coordinates') {
        const [a, b] = [[3, 2], [-3, 2], [-3, -2]][index];
        legend = `(${signed(a)}; ${signed(b)})`;
        caption = ['Три шага вправо и два вверх.', 'Три шага влево и два вверх.', 'Три шага влево и два вниз.'][index];
        graph = `<path class="at-delta" d="M156 ${y(b)}H${x(a)}V72"/><path class="at-line" d="M156 72H${x(a)}"/>
   ${label(x(a) + (a > 0 ? 12 : -12), y(b) + 5, 'A', a < 0)}${pin(a, b)}
   ${label(x(a) - 4, 72 + (b > 0 ? 22 : -12), signed(a))}${label(156 + (a > 0 ? -10 : 11), y(b) + 5, signed(b), a > 0)}`;
    }
    else if (id === 'slope') {
        const k = [.5, 0, -.5][index];
        legend = 'k = ' + ['½', '0', '−½'][index];
        caption = ['За 4 шага вправо прямая поднимается на 2.', 'При любом x высота остаётся прежней.', 'За 4 шага вправо прямая опускается на 2.'][index];
        const a = -3, b = 3;
        // Four units along x; a non-zero intercept keeps the flat line off the axis.
        const lo = -2, hi = 2, offset = 1;
        graph = `<path class="at-delta" d="M${x(lo)} ${y(k * lo + offset)}H${x(hi)}V${y(k * hi + offset)}"/>
   ${line(k, offset)}${pin(lo, k * lo + offset)}${pin(hi, k * hi + offset)}
   ${label(x(a), y(k * lo + offset) + (k >= 0 ? -13 : 19), 'A')}${label(x(b), y(k * hi + offset) + (k > 0 ? 19 : -13), 'B')}`;
    }
    else {
        const b = [2, 0, -2][index];
        legend = 'b = ' + signed(b);
        caption = `При x = 0 прямая проходит через (0; ${signed(b)}).`;
        graph = `${b ? line(.5, 0, 'at-guide') : ''}<path class="at-delta" d="M156 72V${y(b)}"/>${line(.5, b)}
   ${pin(0, b, true)}${label(169, y(b) + 20, '(0; ' + signed(b) + ')')}`;
    }
    return { legend, svg: `<figure class="at-sketch">
  <svg viewBox="0 0 312 144" role="img" aria-label="${legend}. ${caption}" stroke-linecap="round" fill="none">
   <defs><pattern id="at-grid-${index}" width="18" height="18" patternUnits="userSpaceOnUse" x="3" y="9"><circle cx="9" cy="9" r="1.15" fill="var(--muted)" opacity=".32"/></pattern></defs>
   <rect width="312" height="144" fill="url(#at-grid-${index})"/>
   <path d="M15 72H297l-6-3m6 3-6 3M156 132V10l-3 6m3-6 3 6" stroke="var(--muted)" stroke-width="1.2"/>
   <g class="at-axis">${label(291, 92, 'x')}${label(167, 20, 'y')}</g>${graph}
  </svg>
  <figcaption>${caption}</figcaption></figure>` };
}
function example(id) {
    const choices = [0, 1, 2].map(n => sketch(id, n));
    const legends = { coordinates: 'Поставь точку', slope: 'Измени наклон', intercept: 'Сдвинь прямую' };
    return `<fieldset class="at-experiment">
   <legend class="sr">${legends[id]}. Это пример, он не влияет на прогресс.</legend>
   ${choices.map((v, i) => `<input type="radio" name="at-example" id="at-choice-${i}"${i === 0 ? ' checked' : ''}>
    <label for="at-choice-${i}">${v.legend}</label>`).join('')}
   <div class="at-plots" aria-live="polite">${choices.map(v => v.svg).join('')}</div>
 </fieldset>`;
}
function nextStep(s, h) {
    const r = h.learning?.recommendations.find(q => q.skill_id === s.id);
    const work = h.works.find(w => w.skill_id === s.id && !w.voided && (s.pending ? w.status === 'pending' : (!w.practice || w.status === 'clarify') && ['issued', 'clarify'].includes(w.status) && !w.challenge));
    if (work) {
        const task = s.pending ? 'Открыть работу' : work.status === 'clarify' ? 'Уточнить решение' : 'К домашней работе';
        const why = s.pending ? s.reason : work.status === 'clarify' ? 'Открой проверку и уточни своё решение.' : 'По этому навыку есть задание от преподавателя.';
        return `<p>${esc(why)}</p><div class="at-actions">${href('work/' + esc(work.id), task + icon('arrow', 17), 'btn primary')}</div>`;
    }
    if (r) {
        const action = r.work_id ? 'Продолжить' : r.due ? 'Повторить' : 'Решить задачу';
        const title = action + ' · ' + r.minutes + ' мин' + icon('arrow', 17);
        const cta = r.work_id ? href('work/' + esc(r.work_id), title, 'btn primary') : button('train:' + s.id, title, 'btn primary');
        return `<p>${esc(r.reason)}</p><div class="at-actions">${cta}${button('later:' + s.id, 'На завтра', 'textbtn')}</div>`;
    }
    const why = s.pending || s.need_help || (!s.available && s.status === 'empty') ? s.reason :
        s.postponed ? 'Рекомендация вернётся завтра. Можно потренироваться и сейчас.' :
            !s.remaining && !s.open_id ? 'Новых примеров пока нет. Можно разобрать прежние решения в тетради.' :
                s.open_id ? 'Ты уже начал задачу. Продолжи с того места, где остановился.' : s.description;
    const cta = (!s.pending && !s.remaining && !s.open_id) ? href('notebook', 'В тетрадь ' + icon('arrow', 17), 'btn soft') : practiceButton(s, 'btn primary');
    return `<p>${esc(why)}</p><div class="at-actions">${cta}</div>`;
}
function focusSkill(s, h, module) {
    const due = filters.due.match(s);
    return `<section class="at-focus" aria-labelledby="at-chosen">
   <div class="at-focus-title"><div class="at-step"><span class="at-overline">Следующий шаг</span><span class="at-when ${due ? 'at-due' : ''}">${icon(s.pending ? 'clock' : due ? 'refresh' : 'calendar', 16)}${nextDate(s)}</span></div>
    <h2 id="at-chosen">${skillName(s)}</h2></div>
   <div class="at-next">${nextStep(s, h)}</div>${module.explore?.(s.id) || ''}
 </section>`;
}
function detail(s, record, module) {
    const lab = module.lab?.[s.id];
    const challenge = s.challenge;
    const star = challenge ? `<div class="at-challenge">${icon('star', 21)}
   <span><small>Со звёздочкой · ${challenge.minutes} мин</small><b>${esc(challenge.title)}</b></span>
   ${challenge.work_id ? href('work/' + esc(challenge.work_id), 'Продолжить', 'btn') : button('challenge:' + s.id, 'Решить', 'btn')}</div>` : '';
    return `<section class="card at-detail" aria-labelledby="at-evidence">
   <div class="at-detail-title"><h2 id="at-evidence">${esc(s.title)}</h2>${marker(s)}</div>
   <p>${esc(s.description)}</p>${directions(s, record)}
   <h3>История попыток <span>${s.evidence.length}</span></h3>
   <p>${esc(s.reason)}</p>${evidence(s)}
   ${star}${lab ? href(lab.path, icon('flask', 19) + ' ' + esc(lab.label) + ' ' + icon('arrow', 16), 'textbtn at-lab') : ''}
 </section>`;
}
function reviewPlan(record) {
    const rows = record.skills.filter(s => s.next_date || s.postponed).sort((a, b) => (a.next_date || '9999').localeCompare(b.next_date || '9999'));
    return `<section class="card at-review"><h2>План повторений</h2>
  ${rows.map(s => href(path(s), `${icon(s.pending ? 'clock' : filters.due.match(s) ? 'refresh' : 'calendar', 18)}
    <span>${skillName(s)}</span><b>${s.postponed ? 'Отложено' : s.pending ? 'На проверке' : s.freshness === 'due' ? 'Сегодня' : s.freshness === 'overdue' ? 'Пора повторить' : s.next_date ? displayDate(s.next_date) : ''}</b>${icon('right', 15)}`, 'at-repeat' + (filters.due.match(s) ? ' at-due' : ''))).join('') || '<p class="at-empty">Первые даты появятся после проверки решений.</p>'}
  <details><summary>Когда повторять?</summary><p>После разбора вернись к навыку на следующий день, после первого самостоятельного решения — через три дня. После подтверждения интервалы растут: 7, 21 и 60 дней. Даты по Москве.</p></details>
 </section>`;
}
export function skillMap(h, id) {
    const record = h.learning;
    if (!record?.skills.length)
        return '<h1>Карта навыков</h1><p class="at-empty">Когда появятся навыки курса, здесь будут связи между ними и план повторений.</p>';
    const module = course(record);
    const [key, requested] = id.split('~');
    const mode = filterNames.find(name => name === requested && record.skills.some(filters[name].match)) || 'map';
    const visible = mode === 'map' ? record.skills : record.skills.filter(filters[mode].match);
    const selected = visible.find(s => s.id === key) || visible.find(s => s.id === record.recommendations[0]?.skill_id) || visible.find(filters.due.match) || visible[0];
    return `<div class="atlas">
   <header class="at-heading"><h1>Карта навыков</h1>
    <div class="at-views" role="group" aria-label="Вид навыков">
     <a href="#${path(selected)}"${current(mode === 'map')}>${icon('tree', 17)} Карта</a>
     <a href="#${path(selected, 'list')}"${current(mode !== 'map')}>${icon('layers', 17)} Список</a>
    </div>
   </header>
   <div class="at-main">
    <section class="at-field" aria-labelledby="at-subject">
     <div class="at-subject"><div>${module.subject ? `<span class="at-overline">${esc(module.subject)}</span>` : ''}<h2 id="at-subject">${esc(module.unit)}</h2></div>${module.notation?.(selected.id) || ''}</div>
     ${mode === 'map' ? tree(record, selected, module) : skillList(record, selected, mode, module)}
     ${keyPanel(record)}
    </section>
    ${focusSkill(selected, h, module)}
   </div>
   <div class="at-follow">${detail(selected, record, module)}
    <aside class="stack">${reviewPlan(record)}${!preference(h.user.id, 'quiet') ? prize(record) : ''}</aside>
   </div>
 </div>`;
}
