/**
 * The graph is the course's actual prerequisite DAG, never a set of decorative
 * locks. The student can cross any edge, select a goal, or take an open task.
 * No practice, review, recommendations or grading are inferred client-side.
 */
import { esc, icon } from './ui.js';
import { act, empty, link, marks } from './courses-text.js';
const due = (s) => ['due', 'overdue'].includes(s.freshness);
const attention = (s) => !!s.needHelp || !!s.recheck;
const accomplished = (s) => s.status === 'confirmed' || s.status === 'independent';
const state = (s) => s.pending ? 'Ждёт проверки' : attention(s) ? 'Нужен разбор' : due(s) ? 'Повторить' : marks[s.status];
const shade = (s) => s.pending ? 'pending' : attention(s) || due(s) ? 'due' : s.status;
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').trim();
const badge = (s) => s.pending ? 'clock' : attention(s) ? 'idea' : due(s) ? 'refresh' : s.status === 'confirmed' ? 'check' : s.status === 'independent' ? 'badge' : s.status === 'learning' ? 'edit' : '';
const observer = (ctx) => !ctx.staff || !!ctx.who;
const goalKey = (ctx, id) => ctx.course.id + '/skills/' + id + (ctx.who ? '/' + ctx.who.id : '');
const num = (n) => String(n).padStart(2, '0');
const strands = (c) => [...new Set(c.skills.map(s => s.strand))];
const validOption = (s, selected) => `<option value="${esc(s.id)}"${s.id === selected.id ? ' selected' : ''}>${esc(s.title)}</option>`;
const skillIcon = (s) => /геом|треуг|угл|планиметр|стереом/i.test(s.strand) ? 'compass' :
    /граф|данн|функц/i.test(s.strand) ? 'graph' : /вероят|логик/i.test(s.strand) ? 'idea' :
        /стратег|экзамен/i.test(s.strand) ? 'clock' : /алгебр|модел|числ|арифм/i.test(s.strand) ? 'grid' : 'layers';
export const chooseSkill = (c, chosen) => c.skills.find(s => s.id === chosen) ||
    c.skills.find(s => s.id === c.recommendations[0]?.skillId) || c.skills.find(due) ||
    c.skills.find(s => s.status !== 'confirmed' && s.available) || c.skills[0];
export function lineage(skills, id) {
    const key = new Map(skills.map(s => [s.id, s]));
    const visited = new Set(), ordered = [];
    function visit(k) {
        const node = key.get(k);
        if (!node || visited.has(k))
            return;
        visited.add(k);
        node.prerequisites.forEach(visit);
        ordered.push(node);
    }
    visit(id);
    return ordered;
}
export function nextStep(skills, goal) {
    // A demonstrated prerequisite is enough for the recommendation engine;
    // don't send a confident student to the beginning of a long chain.
    const path = lineage(skills, goal.id);
    const needed = new Set([goal.id]);
    for (const s of path.slice().reverse()) {
        if (!needed.has(s.id))
            continue;
        for (const id of s.prerequisites) {
            const dep = skills.find(n => n.id === id);
            if (dep && !accomplished(dep))
                needed.add(id);
        }
    }
    return path.find(s => needed.has(s.id) && !s.pending && s.available) || goal;
}
const glyph = (s, personal) => `<span class="at-status at-${personal ? shade(s) : 'plain'}">${icon((personal && badge(s)) || skillIcon(s), 17)}</span>`;
const stateTag = (s, personal) => personal ? esc(state(s)) : esc(s.strand);
function node(ctx, s, extra = '') {
    const personal = observer(ctx);
    return link(goalKey(ctx, s.id), `${glyph(s, personal)}<span class="at-node-copy"><b>${esc(s.title)}</b><small>${stateTag(s, personal)}</small></span>${icon('right', 14)}`, 'at-node', 'data-at-skill="' + esc(s.id) + '" ' + extra);
}
function picker(ctx, s) {
    const c = ctx.course;
    return `<label class="at-goal">${icon('target', 18)}<span class="sr">Выбрать цель на карте</span><select data-at-select aria-label="Выбрать цель на карте">
 ${strands(c).map(g => `<optgroup label="${esc(g)}">${c.skills.filter(q => q.strand === g).map(n => validOption(n, s)).join('')}</optgroup>`).join('')}
 </select></label>`;
}
const symbol = `<svg class="at-orbit" viewBox="0 0 170 128" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" fill="none" stroke="currentColor">
 ${[0, 26, 52, 78, 104, 130, 156].map(a => `<ellipse cx="92" cy="64" rx="72" ry="25" transform="rotate(${a} 92 64)"/>`).join('')}
 <circle cx="92" cy="64" r="48" stroke-dasharray="2 5"/><circle cx="140" cy="64" r="4" fill="var(--dot)"/><circle cx="20" cy="64" r="3" fill="white"/></svg>`;
function emphasis(ctx, s) {
    const c = ctx.course, personal = observer(ctx);
    const trainings = c.sets.some(q => q.kind === 'practice' && q.skillIds.includes(s.id) && (q.available || ctx.staff));
    const lesson = c.weeks.flatMap(w => w.lessons).find(l => l.skillIds.includes(s.id));
    const rec = !ctx.staff && c.recommendations.find(r => r.skillId === s.id && r.taskId);
    return `<article class="at-focus-node co-${c.id}" data-at-id="${esc(s.id)}">
 ${symbol}<div class="at-label">${icon(skillIcon(s), 17)} ${esc(s.strand)}</div>
 <h3 id="at-title" tabindex="-1">${esc(s.title)}</h3>
 ${personal ? `<span class="at-state">${icon(badge(s) || 'target', 16)}${esc(state(s))}</span>` : ''}
 <div class="at-go">
 ${rec ? act('start:' + rec.setId + ':' + rec.taskId, 'Решить пример ' + icon('arrow', 16), 'at-cta') :
        trainings ? link(c.id + '/practice/' + s.id, (ctx.staff ? 'Банк задач' : 'К практике') + ' ' + icon('arrow', 16), 'at-cta') : ''}
 ${lesson ? link(c.id + '/lesson/' + lesson.id, icon('courses', 16) + ' Теория', 'at-read') : ''}
 </div></article>`;
}
function branches(ctx, s, dir, offset) {
    const c = ctx.course, key = new Map(c.skills.map(n => [n.id, n]));
    const all = dir === 'before' ? s.prerequisites.map(q => key.get(q)).filter((q) => !!q) :
        c.skills.filter(n => n.prerequisites.includes(s.id));
    if (!all.length)
        return dir === 'before' ? `<div class="at-boundary">${icon('spark', 16)} Стартовая тема</div>` :
            `<div class="at-boundary">${icon('badge', 16)} Конец этой ветви</div>`;
    const page = all.slice(offset, offset + 3);
    const caption = dir === 'before' ? 'На что опирается' : 'Что откроется дальше';
    const head = `<div class="at-subhead"><b>${caption}</b>
 ${all.length > 3 ? `<div class="at-turn"><button type="button" data-at-page="${dir}:-3" aria-label="Предыдущие связи" ${!offset ? 'disabled' : ''}>${icon('back', 15)}</button>
 <small>${offset + 1}–${offset + page.length} из ${all.length}</small>
 <button type="button" data-at-page="${dir}:3" aria-label="Следующие связи" ${offset + 3 >= all.length ? 'disabled' : ''}>${icon('right', 15)}</button></div>` : ''}</div>`;
    return `<div class="at-band at-${dir}" data-band="${dir}">${head}<div class="at-row at-cols-${page.length}">
 ${page.map(n => node(ctx, n)).join('')}</div></div>`;
}
function tree(ctx, s, offset) {
    return `<div class="at-diagram">
  <svg class="at-edges" aria-hidden="true"></svg>
  ${branches(ctx, s, 'before', offset.before)}
  ${emphasis(ctx, s)}
  ${branches(ctx, s, 'after', offset.after)}
 </div>`;
}
function steps(ctx, s) {
    const c = ctx.course, chain = lineage(c.skills, s.id);
    const suggested = observer(ctx) ? nextStep(c.skills, s) : undefined;
    const total = chain.length - 1, ready = chain.filter(q => q !== s && accomplished(q)).length;
    const key = new Map(chain.map((n, i) => [n.id, num(i + 1)]));
    return `<div class="at-steps">
  <div class="at-label">${icon('target', 17)} Цель</div>
  <h3>${esc(s.title)}</h3>
  <p>${!total ? 'Можно начинать без предварительных тем.' : observer(ctx) ? 'Есть самостоятельное решение по ' + ready + ' из ' + total + ' опорных навыков.' : 'Опорных навыков: ' + total + '.'}</p>
  ${total ? `<small>Один из возможных порядков. Независимые шаги можно менять местами.</small>` : ''}
  <ol>${chain.map((q, i) => {
        const parents = q.prerequisites.map(v => key.get(v)).filter(Boolean);
        return `<li class="${q === s ? 'at-goal-step' : ''} ${suggested === q ? 'at-next-step' : ''}">
      <span class="at-count">${num(i + 1)}</span><div>
      ${q === suggested ? '<b class="at-suggest">' + (accomplished(q) ? 'Текущая цель' : 'Можно начать здесь') + '</b>' : ''}
      ${node(ctx, q)}
      ${parents.length ? '<small>Опора: ' + parents.join(' · ') + '</small>' : ''}</div>
    </li>`;
    }).join('')}</ol>
 </div>`;
}
function directory(ctx, chosen) {
    const c = ctx.course, personal = observer(ctx);
    const options = [['', 'Все статусы'], ['repeat', 'Пора повторить'], ['pending', 'Ждут проверки'], ['help', 'Нужен разбор'], ...Object.entries(marks)];
    return `<section class="co-panel at-index" id="at-index" hidden>
 <div class="at-find">
  <label class="co-find">${icon('search', 17)}<span class="sr">Поиск по навыкам</span><input id="co-skills-q" maxlength="160" type="search" autocapitalize="off" placeholder="Найти навык или действие"></label>
  <select id="at-strand" aria-label="Раздел навыков"><option value="">Все разделы</option>${strands(c).map(g => '<option>' + esc(g) + '</option>').join('')}</select>
  ${personal ? `<select id="co-skills-state" aria-label="Состояние навыка">${options.map(([v, n]) => '<option value="' + esc(v) + '">' + esc(n) + '</option>').join('')}</select>` : ''}
 </div>
 <div class="at-found"><small id="at-total" role="status">Навыков: ${c.skills.length}</small>
 <button type="button" class="textbtn" data-at-action="clear">Сбросить</button></div>
 ${strands(c).map(g => {
        const list = c.skills.filter(s => s.strand === g);
        return `<section class="at-group"><h3>${esc(g)}<span>${personal ? list.filter(s => s.status === 'confirmed').length + ' / ' : ''}${list.length}</span></h3>
    <div class="at-index-row">${list.map(s => node(ctx, s, `data-at-group="${esc(g)}" data-at-tag="${s.status}${due(s) ? ' repeat' : ''}${s.pending ? ' pending' : ''}${attention(s) ? ' help' : ''}" data-at-query="${esc(norm([s.strand, s.title, s.description].join(' ')))}"${s.id === chosen.id ? ' aria-current="true"' : ''}`)).join('')}</div></section>`;
    }).join('')}
 <div id="at-no-matches" hidden>${empty('Такого навыка нет. Попробуй другое слово или сбрось фильтры.')}</div>
 </section>`;
}
function summary(ctx, s) {
    const personal = observer(ctx), p = nextStep(ctx.course.skills, s);
    const note = personal && p !== s ? `<div class="at-first"><span>Можно начать с опоры</span>${node(ctx, p)}</div>` : '';
    return `<div class="at-side">${note}${ctx.detail(s)}</div>`;
}
export function atlas(ctx, chosen) {
    const c = ctx.course, selected = chooseSkill(c, chosen), personal = observer(ctx);
    if (!selected)
        return empty('Нет навыков для показа.');
    const confirmed = c.skills.filter(s => s.status === 'confirmed').length, repeat = c.skills.filter(due).length;
    return `<section class="at-map" aria-label="Карта связей">
 <div class="at-head">
  <div class="at-intro"><h2>Древо навыков</h2>
  ${personal ? `<span class="at-total">${icon('check', 15)} Подтверждено: ${confirmed} / ${c.skills.length}</span>
   ${repeat ? `<button type="button" class="at-repeat" data-at-action="repeat">${icon('refresh', 15)} Повторить · ${repeat}</button>` : ''}` : link(c.id + '/roster', 'Выбрать ученика ' + icon('people', 16))}</div>
  <div class="at-switch" role="group" aria-label="Вид карты">
   <button type="button" data-at-mode="branch" aria-pressed="true">${icon('tree', 17)} Связи</button>
   <button type="button" data-at-mode="path" aria-pressed="false">${icon('target', 17)} Путь к цели</button>
   <button type="button" data-at-mode="list" aria-pressed="false">${icon('search', 17)} Все ${c.skills.length}</button>
  </div>
 </div>
 <div class="at-content">
  <section class="at-field co-panel">
   <div class="at-bar">
    ${picker(ctx, selected)}
    <div class="at-travel">
    <button type="button" data-at-action="prev" aria-label="Предыдущий навык">${icon('back', 17)}</button>
    <button type="button" data-at-action="next" aria-label="Следующий навык">${icon('right', 17)}</button>
    </div>
   </div>
   <div class="at-scene">${tree(ctx, selected, { before: 0, after: 0 })}</div>
  </section>
  <div class="at-inspector">${summary(ctx, selected)}</div>
 </div>
 ${directory(ctx, selected)}
 <span class="sr" role="status" id="at-selected"></span>
 <details class="co-fold co-scoring"><summary>Как подтверждается навык</summary>
 <p>Для коротких заданий нужны четыре независимые попытки. В последних четырёх должно быть не меньше трёх верных решений, не меньше трёх дат и пяти дней от первой до последней попытки. Последняя задача должна быть решена верно и относиться к другому семейству, чем три предыдущие.</p>
 <p>Для письменного навыка нужны две полные самостоятельные работы разных типов в разные дни. Чтение, просмотр видео, подсказки и повтор того же примера не подтверждают навык. Карта показывает рекомендуемый порядок, а не запрет на следующую тему.</p></details>
 </section>`;
}
/** One shared bus, with an endpoint on every visible card. Each edge means
 * exactly one direct dependency. No hand-coded coordinates, no fake links. */
function connectors(scene) {
    const graph = scene.querySelector('.at-diagram');
    const focus = graph?.querySelector('.at-focus-node');
    const svg = graph?.querySelector('.at-edges');
    if (!graph || !svg || !focus)
        return;
    const rect = graph.getBoundingClientRect();
    const axis = focus.getBoundingClientRect();
    if (!rect.width || !rect.height)
        return;
    const center = axis.left - rect.left + axis.width / 2;
    const paths = [];
    for (const side of ['before', 'after']) {
        const band = graph.querySelector('.at-' + side);
        if (!band)
            continue;
        const nodes = [...band.querySelectorAll('.at-node')];
        const upper = side === 'before';
        const y0 = (upper ? axis.top : axis.bottom) - rect.top;
        for (const n of nodes) {
            const b = n.getBoundingClientRect();
            const target = b.left - rect.left + b.width / 2, end = (upper ? b.bottom : b.top) - rect.top;
            const halfway = y0 + (end - y0) * .53;
            paths.push(`<path d="M${center} ${y0} C${center} ${halfway} ${target} ${halfway} ${target} ${end}"/><circle cx="${target}" cy="${end}" r="3.3"/>`);
        }
    }
    svg.setAttribute('viewBox', '0 0 ' + rect.width + ' ' + rect.height);
    svg.innerHTML = paths.join('');
}
export function bindAtlas(root, ctx, chosen, signal, change) {
    const map = root.querySelector('.at-map');
    if (!map)
        return;
    const c = ctx.course, look = (s) => map.querySelector(s);
    const scene = look('.at-scene'), inspector = look('.at-inspector'), directory = look('#at-index'), content = look('.at-content');
    const query = look('#co-skills-q'), status = look('#co-skills-state'), group = look('#at-strand');
    const select = look('[data-at-select]');
    const offset = { before: 0, after: 0 };
    let selected = chooseSkill(c, chosen), mode = 'branch', frame = 0;
    const paint = () => {
        if (frame)
            cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { if (!signal.aborted && scene.isConnected)
            connectors(scene); });
    };
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(paint) : undefined;
    resize?.observe(scene);
    window.addEventListener('resize', paint, { signal });
    signal.addEventListener('abort', () => { resize?.disconnect(); if (frame)
        cancelAnimationFrame(frame); }, { once: true });
    if (document.fonts)
        void document.fonts.ready.then(() => { if (!signal.aborted)
            paint(); });
    function filter() {
        const q = norm(query.value), v = status?.value || '', strand = group.value;
        let found = 0;
        for (const el of directory.querySelectorAll('[data-at-query]')) {
            const match = !!el.dataset.atQuery?.includes(q) && (!v || !!el.dataset.atTag?.split(' ').includes(v)) && (!strand || el.dataset.atGroup === strand);
            el.hidden = !match;
            if (match)
                found++;
        }
        for (const section of directory.querySelectorAll('.at-group'))
            section.hidden = !section.querySelector('[data-at-query]:not([hidden])');
        look('#at-total').textContent = 'Найдено: ' + found + ' из ' + c.skills.length;
        look('#at-no-matches').hidden = found > 0;
    }
    function draw() {
        content.hidden = mode === 'list';
        directory.hidden = mode !== 'list';
        for (const button of map.querySelectorAll('[data-at-mode]'))
            button.setAttribute('aria-pressed', String(button.dataset.atMode === mode));
        select.value = selected.id;
        for (const n of directory.querySelectorAll('[data-at-skill]')) {
            if (n.dataset.atSkill === selected.id)
                n.setAttribute('aria-current', 'true');
            else
                n.removeAttribute('aria-current');
        }
        if (mode === 'list') {
            filter();
            return;
        }
        scene.innerHTML = mode === 'path' ? steps(ctx, selected) : tree(ctx, selected, offset);
        inspector.innerHTML = summary(ctx, selected);
        paint();
    }
    function choose(s, trigger = 'node') {
        const same = s.id === selected.id, wasList = mode === 'list';
        selected = s;
        offset.before = offset.after = 0;
        if (trigger === 'node')
            mode = 'branch';
        if (!same)
            change('#courses/' + goalKey(ctx, s.id));
        draw();
        look('#at-selected').textContent = selected.title;
        if (trigger === 'node') {
            const label = look('#at-title');
            label?.focus({ preventScroll: true });
            const box = map.getBoundingClientRect();
            if (wasList || box.top < 0 || box.top > innerHeight * .38)
                map.scrollIntoView({ block: 'start' });
        }
    }
    function showList(search = false) {
        mode = 'list';
        draw();
        if (search) {
            query.focus({ preventScroll: true });
            if (map.getBoundingClientRect().top < 0)
                map.scrollIntoView({ block: 'start' });
        }
    }
    map.addEventListener('input', e => { if (directory.contains(e.target))
        filter(); }, { signal });
    select.addEventListener('change', () => {
        const s = c.skills.find(n => n.id === select.value);
        if (s)
            choose(s, 'bar');
    }, { signal });
    map.addEventListener('click', e => {
        if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey || e.button !== 0)
            return;
        const target = e.target.closest('[data-at-mode],[data-at-skill],[data-at-action],[data-at-page]');
        if (!target)
            return;
        const data = target.dataset;
        if (data.atSkill) {
            const s = c.skills.find(n => n.id === data.atSkill);
            if (s) {
                e.preventDefault();
                choose(s);
            }
            return;
        }
        if (data.atMode) {
            if (data.atMode === 'list') {
                showList();
                return;
            }
            mode = data.atMode === 'path' ? 'path' : 'branch';
            draw();
            return;
        }
        if (data.atPage) {
            const [key, amt] = data.atPage.split(':'), dir = key === 'before' ? 'before' : 'after';
            offset[dir] = Math.max(0, offset[dir] + Number(amt));
            const previousY = target.getBoundingClientRect().top;
            draw();
            const bar = look('.at-' + dir + ' .at-turn');
            const btn = bar?.querySelector('[data-at-page="' + data.atPage + '"]:not([disabled])') || bar?.querySelector('button:not([disabled])');
            if (btn) {
                btn.focus({ preventScroll: true });
                const delta = btn.getBoundingClientRect().top - previousY;
                if (Math.abs(delta) > 20)
                    window.scrollBy(0, delta);
            }
            return;
        }
        if (data.atAction === 'prev' || data.atAction === 'next') {
            const index = c.skills.indexOf(selected);
            const target = c.skills[(c.skills.length + index + (data.atAction === 'next' ? 1 : -1)) % c.skills.length];
            if (target)
                choose(target, 'bar');
        }
        if (data.atAction === 'clear' || data.atAction === 'repeat') {
            query.value = '';
            if (status)
                status.value = data.atAction === 'repeat' ? 'repeat' : '';
            group.value = '';
            showList(true);
        }
        if (data.atAction === 'list')
            showList(true);
    }, { signal });
    paint();
}
