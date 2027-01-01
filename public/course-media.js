/**
 * Locally hosted video. A missing media pack must never block the lesson,
 * and watching a chapter must never be treated as evidence of mastery.
 */
import { esc, icon } from './ui.js';
import { link, numLessons, shortTitle } from './courses-text.js';
const validId = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,159}$/.test(v);
const validAsset = (v, extension) => typeof v === 'string' &&
    /^\/course-media\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(v) && v.endsWith('.' + extension);
const validText = (v) => typeof v === 'string' && !!v.trim();
/** The pack manifest is data, never a source of HTML, CSS, or remote URLs. */
export function parseFilms(raw) {
    const input = raw;
    if (!input || input.version !== 1 || !Array.isArray(input.items))
        return [];
    const done = new Set();
    return input.items.filter(f => {
        if (!f || !validId(f.id) || done.has(f.id) || !['oge', 'base', 'profile'].includes(f.courseId) || !validId(f.lessonId)
            || !validText(f.title) || !Number.isFinite(f.duration) || f.duration <= 0 || !validAsset(f.src, 'mp4')
            || !validAsset(f.poster, 'jpg') || !validAsset(f.captions, 'vtt') || !validText(f.transcript)
            || !Array.isArray(f.chapters) || !f.chapters.every((ch, i) => ch && validText(ch.title) && Number.isFinite(ch.start)
            && ch.start >= 0 && ch.start < f.duration && (!i || ch.start > f.chapters[i - 1].start)))
            return false;
        done.add(f.id);
        return true;
    });
}
let cache;
export function clearFilms() { cache = undefined; }
async function load(signal) {
    if (cache)
        return cache;
    if (typeof window === 'undefined' || !window.fetch)
        return [];
    try {
        const res = await window.fetch('/course-media/manifest.json', { credentials: 'same-origin', mode: 'same-origin', signal });
        if (!res.ok)
            return [];
        const result = parseFilms(await res.json());
        if (!signal.aborted && result.length)
            cache = result;
        return result;
    }
    catch {
        return [];
    }
}
const time = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const play = (size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.7v14.6a1 1 0 0 0 1.53.85l11.7-7.3a1 1 0 0 0 0-1.7L8.53 3.85A1 1 0 0 0 7 4.7Z"/></svg>`;
const filmUrl = (f) => f.courseId + '/lesson/' + f.lessonId + '/' + f.id;
const galleryTag = (f) => `<span class="cine-course co-${f.courseId}">${shortTitle[f.courseId]}</span>`;
export function filmCard(f, course) {
    const companion = course?.weeks.flatMap(w => w.lessons).find(l => l.id === f.lessonId);
    const week = course?.weeks.find(w => w.lessons.some(l => l.id === f.lessonId));
    const footer = companion && week ? `<small>Неделя ${week.number} · ${esc(companion.title)}</small>` : galleryTag(f);
    return link(filmUrl(f), `<span class="cine-still"><img src="${esc(f.poster)}" alt="" width="1280" height="720" loading="lazy"><span class="cine-start">${play(22)}</span><time>${time(f.duration)}</time></span>
 <span class="cine-info"><b>${esc(f.title)}</b>${footer}</span>`, 'cine-card', 'data-film-course="' + f.courseId + '"');
}
function companion(f) {
    const q = f.check;
    if (!q || ![q.question, q.answer, q.explanation].every(validText))
        return '';
    return `<section class="cine-transfer"><b>Теперь попробуй сам</b><p>${esc(q.question)}</p>
 <label><span class="sr">Твой ответ, только для себя</span>
 <input type="text" maxlength="160" placeholder="Ответ для самопроверки" autocomplete="off"></label>
 <details><summary>Сверить решение</summary><p><strong>Ответ: ${esc(q.answer)}</strong></p><p>${esc(q.explanation)}</p></details>
 <small>Без оценки. Запись видна только тебе и не сохраняется.</small></section>`;
}
export function filmPlayer(f, expanded = false) {
    return `<details class="cine-watch"${expanded ? ' open' : ''} data-film-id="${esc(f.id)}">
 <summary><span class="cine-tab">${play(21)}</span><span class="co-flex"><small>Видео · ${time(f.duration)}</small><b>${esc(f.title)}</b></span>${icon('down', 18)}</summary>
 <div class="cine-stage">
 <video controls playsinline preload="none" poster="${esc(f.poster)}" width="1280" height="720" aria-label="${esc(f.title)}">
  <source src="${esc(f.src)}" type="video/mp4"><track kind="captions" src="${esc(f.captions)}" srclang="ru" label="Русский">
  Для просмотра нужен браузер с поддержкой MP4. Ниже есть текст разбора.
 </video>
 <small class="cine-error" hidden>Не удалось открыть ролик. Проверь подключение или прочитай текст ниже.</small>
 <small class="cine-credit">Синтезированная озвучка · русские субтитры</small>
 ${f.chapters.length ? `<div class="cine-chapters" role="group" aria-label="Перейти к главе">${f.chapters.map((ch, i) => `<button type="button" data-film-seek="${i}"><time>${time(ch.start)}</time><span>${esc(ch.title)}</span></button>`).join('')}</div>` : ''}
 ${companion(f)}
 <details class="cine-caption"><summary>Текст разбора</summary>${f.transcript.trim().split(/\n+/).filter(Boolean).map(p => '<p>' + esc(p) + '</p>').join('')}</details>
 </div></details>`;
}
const goto = (el) => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' }); };
function wirePlayer(section, f, signal) {
    const player = section.querySelector('video');
    const buttons = [...section.querySelectorAll('[data-film-seek]')];
    const failure = section.querySelector('.cine-error');
    let pending;
    const seek = () => { if (pending !== undefined && player.readyState > 0) {
        player.currentTime = pending;
        pending = undefined;
    } };
    const update = () => {
        let current = -1;
        f.chapters.forEach((c, i) => { if (player.currentTime >= c.start)
            current = i; });
        buttons.forEach((b, i) => { if (current === i)
            b.setAttribute('aria-current', 'true');
        else
            b.removeAttribute('aria-current'); });
    };
    const failed = () => { failure.hidden = false; };
    const opts = { signal };
    player.addEventListener('loadedmetadata', seek, opts);
    player.addEventListener('timeupdate', update, opts);
    player.addEventListener('error', failed, opts);
    player.querySelector('source')?.addEventListener('error', failed, opts);
    player.addEventListener('play', () => {
        failure.hidden = true;
        const region = section.closest('.cine-lesson');
        region?.querySelectorAll('video').forEach(v => { if (v !== player)
            v.pause(); });
    }, opts);
    section.addEventListener('toggle', () => { if (!section.open)
        player.pause(); }, opts);
    for (const [i, b] of buttons.entries())
        b.addEventListener('click', () => {
            pending = f.chapters[i].start;
            seek();
            void player.play().catch(() => { if (player.error)
                failed(); });
        }, opts);
    signal.addEventListener('abort', () => { player.pause(); pending = undefined; }, { once: true });
    update();
}
export async function bindFilmShelf(root, cs, teacher, signal) {
    const shelf = root.querySelector('#cine-catalog');
    if (!shelf)
        return;
    const all = await load(signal);
    if (signal.aborted || !shelf.isConnected)
        return;
    const courses = cs.filter(c => (teacher || c.enrolled) && all.some(f => f.courseId === c.id));
    if (!courses.length)
        return;
    const list = all.filter(f => courses.some(c => f.courseId === c.id));
    const header = `<div class="cine-head"><h2>Видеоразборы <span>${list.length}</span></h2>
  ${courses.length > 1 ? `<div class="cine-selector" role="group" aria-label="Видео по курсам">
   <button type="button" data-films="all" aria-pressed="true">Все</button>
   ${courses.map(c => `<button type="button" data-films="${c.id}" aria-pressed="false">${shortTitle[c.id]}</button>`).join('')}</div>` : ''}</div>`;
    shelf.innerHTML = header + '<div class="cine-gallery"></div><div class="cine-tail"></div>';
    const gallery = shelf.querySelector('.cine-gallery'), tail = shelf.querySelector('.cine-tail');
    const tabs = [...shelf.querySelectorAll('[data-films]')];
    // Interleave the three subject tracks rather than burying one below the fold.
    const lanes = courses.map(c => list.filter(f => f.courseId === c.id)), mixed = [];
    for (let i = 0; i < Math.max(...lanes.map(l => l.length)); i++)
        for (const lane of lanes)
            if (lane[i])
                mixed.push(lane[i]);
    let key = 'all', expanded = false;
    function draw() {
        const films = key === 'all' ? mixed : list.filter(f => f.courseId === key);
        for (const tab of tabs)
            tab.setAttribute('aria-pressed', String(tab.dataset.films === key));
        gallery.innerHTML = films.slice(0, expanded ? films.length : 3).map(f => filmCard(f)).join('');
        tail.innerHTML = films.length > 3 ? `<button type="button" data-film-all class="textbtn" aria-expanded="${expanded}">${expanded ? 'Свернуть' : 'Все разборы · ' + films.length} ${icon(expanded ? 'up' : 'down', 16)}</button>` : '';
    }
    shelf.addEventListener('click', e => {
        const target = e.target.closest('button');
        if (!target)
            return;
        if (target.dataset.films) {
            key = target.dataset.films;
            expanded = false;
            draw();
        }
        if (target.hasAttribute('data-film-all')) {
            expanded = !expanded;
            draw();
            if (expanded)
                gallery.querySelectorAll('.cine-card')[3]?.focus();
            else {
                target.blur();
                shelf.scrollIntoView({ block: 'start' });
                tail.querySelector('button')?.focus({ preventScroll: true });
            }
        }
    }, { signal });
    draw();
    shelf.hidden = false;
}
export async function bindFilms(root, c, view, lesson, sub, signal) {
    const holder = root.querySelector('[data-cine-host]');
    const tab = root.querySelector('[data-cine-tab]');
    if (!holder && !tab)
        return;
    const all = await load(signal);
    if (signal.aborted || !root.isConnected)
        return;
    const lessons = c.weeks.flatMap(w => w.lessons);
    const films = all.filter(f => f.courseId === c.id && lessons.some(l => l.id === f.lessonId));
    if (tab && films.length)
        tab.hidden = false;
    if (!holder)
        return;
    if (view === 'videos') {
        holder.innerHTML = films.length ? `<div class="cine-head"><h2>Видеоразборы <span>${films.length}</span></h2><small>${numLessons(new Set(films.map(f => f.lessonId)).size)} с видео</small></div>
  <div class="cine-gallery">${films.map(f => filmCard(f, c)).join('')}</div>` :
            '<p class="co-empty">Не удалось загрузить видеоразборы. Все уроки и задания доступны в программе.</p>';
        return;
    }
    if (view === 'lesson' && lesson) {
        const found = films.filter(f => f.lessonId === lesson.id);
        if (!found.length) {
            if (sub)
                holder.innerHTML = '<small>Видео недоступно. Ниже можно прочитать разбор.</small>';
            return;
        }
        holder.innerHTML = found.map(f => filmPlayer(f, sub === f.id)).join('');
        const sections = [...holder.querySelectorAll('[data-film-id]')];
        sections.forEach((el, i) => {
            wirePlayer(el, found[i], signal);
            if (sub === found[i].id)
                requestAnimationFrame(() => {
                    if (!signal.aborted)
                        goto(el.querySelector('summary'));
                });
        });
        return;
    }
    // Keep the programme light. Video links are separate from "mark read".
    for (const el of root.querySelectorAll('[data-cine-lesson]')) {
        const f = films.find(f => f.lessonId === el.dataset.cineLesson);
        if (f)
            el.innerHTML = `<span class="cine-small">${play(14)} Видео · ${time(f.duration)}</span>`;
    }
}
