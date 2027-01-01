/** A small, progressively enhanced calendar inside the course. Programme
 * dates are Moscow civil dates; explicit local deadlines are real instants. */
import { esc, icon, date } from './ui.js';
import { err, link, status } from './courses-text.js';
const assigned = (s) => !!(s.assignedToMe || s.dueAt);
const required = (s) => assigned(s) || (s.role ? s.role === 'required' : s.kind !== 'practice');
const estimate = (s) => s.estimated_min || s.durationMinutes || Math.max(5, s.taskCount * 4);
const day = (v, year = false) => new Date(v + 'T12:00:00Z').toLocaleDateString('ru-RU', {
    timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {})
});
const range = (start, end) => {
    const cross = start.slice(0, 4) !== end.slice(0, 4);
    return (start.slice(0, 7) === end.slice(0, 7) ? Number(start.slice(8)) : day(start, cross)) + '–' + day(end, cross);
};
const plus = (v, n) => new Date(Date.parse(v + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const startText = (w) => w.start && w.end ? range(w.start, w.end) : '';
const calendarURL = (c) => 'calendar/' + c.id;
export function setTime(s) {
    const role = s.available === false ? '' : assigned(s) ? 'Назначено' : required(s) ? 'Обязательно' : 'По желанию';
    return (role ? ' · ' + role : '') + (s.timed ? '' : ' · ≈' + estimate(s) + ' мин');
}
export function weekInfo(c, w, t) {
    const base = c.sets.filter(s => s.week === w.number && (t || s.available !== false) && required(s));
    const mins = base.reduce((total, s) => total + estimate(s), 0);
    return `<span class="cal-week-text" data-cal-period="${w.number}"></span>` +
        (base.length ? `<small class="cal-required">Обязательные работы · ≈${mins} мин</small>` : '');
}
export function schedulePanel(_c, _t) {
    return '<section class="co-panel cal-card" id="course-calendar" aria-busy="true" aria-label="Календарь курса"><small>Загружаем календарь…</small></section>';
}
export function dateMode() {
    return `<div class="cal-mode"><label class="cal-check"><input id="calendar-auto-due" type="checkbox" disabled>Срок по календарю курса</label>
   <small id="calendar-auto-note">Проверяем дату недели…</small></div>`;
}
function settings(data) {
    const pauses = data.weeks.slice(1).map(w => `<option value="${w.number}">Неделя ${w.number}${w.pause ? ' · пауза ' + w.pause + ' дн.' : ''}</option>`).join('');
    const start = data.startDate ?? data.today;
    return `<details class="cal-settings"><summary>${data.startDate ? 'Настроить даты и каникулы' : 'Задать дату старта'}</summary>
 <div class="cal-form">
 <div class="cal-fields"><label>Старт курса<input type="date" id="cal-start" min="2000-01-01" max="2099-12-31" required value="${esc(start)}"></label>
 ${pauses ? `<label>Перерыв перед<select id="cal-pause-week">${pauses}</select></label>
 <label>Дней перерыва<input id="cal-pause-days" type="number" inputmode="numeric" min="0" max="90" step="1" required value="${data.weeks[1].pause}"></label>` : ''}</div>
 <div class="cal-preview" role="status" id="cal-preview"></div>
 <small>Даты общие для всех твоих групп этого курса. Перерыв сдвигает выбранную и последующие недели. Укажи 0, чтобы убрать перерыв.</small>
 <small>Срок по календарю: 21:00 мск в последний день недели. Сдвинутся только привязанные сроки несданных работ (${data.automatic}). Ручные сроки, созвоны, таймеры и уже сданные работы не изменятся.</small>
 ${data.undated ? `<label class="cal-check"><input id="cal-adopt" type="checkbox">Привязать также ранее назначенные работы без срока (${data.undated})</label>` : ''}
 <div class="actions"><button type="button" class="btn primary" data-cal-save>Сохранить даты</button>
 <button type="button" class="textbtn" data-cal-refresh>Обновить</button></div>
 <div id="cal-error" class="feedback" role="alert"></div></div></details>`;
}
function render(c, data, teacher) {
    const now = data.weeks.find(w => w.current);
    const next = data.weeks.find(w => w.start && w.start > data.today);
    const focus = now || next;
    const periods = data.weeks.filter(w => w.start);
    const period = now ? 'Эта неделя' : next?.number === 1 ? 'Старт курса' : next ? 'Перерыв · дальше' : 'Программа завершена';
    const title = focus ? period + ' · № ' + focus.number + ': ' + startText(focus) : period;
    const titleTag = data.startDate ? focus ? link(c.id + '/week/' + focus.number, esc(title), 'cal-jump') : esc(title) : 'Календарь курса';
    const desc = focus ? c.weeks[focus.number - 1]?.title : data.startDate ?
        'Старт ' + day(data.startDate, true) : teacher ? 'Выбери первый учебный день. Для каждой недели появятся даты.' : 'Пока можно учиться в своём темпе.';
    const nowMs = Date.now();
    const future = data.lessons.filter(l => Date.parse(l.startsAt) + l.duration * 60000 >= nowMs);
    const displayDue = (a) => link(c.id + '/set/' + a.setId, `<span>${esc(a.title)}${teacher ? ' · ' + a.count + ' чел. · ' + (a.autoDue ? 'по календарю' : 'вручную') : ''}</span><small>${a.overdue ? 'Просрочено · ' : 'До '}${esc(date(a.dueAt))}</small>`, 'cal-event' + (a.overdue ? ' is-late' : ''));
    // Do not let a backlog push the next upcoming deadline below the fold.
    const upcoming = data.deadlines.findIndex(d => !d.overdue);
    const deadlines = upcoming > 1 ? [data.deadlines[0], data.deadlines[upcoming],
        ...data.deadlines.slice(1, upcoming), ...data.deadlines.slice(upcoming + 1)] : data.deadlines;
    const lessonRow = (l) => `<a class="cal-event" href="#lesson/${esc(l.id)}"><span>${esc(l.title)}</span><small>${esc(date(l.startsAt))} · Неделя ${l.week}</small></a>`;
    const files = periods.length || data.lessons.length || deadlines.length;
    const later = deadlines.length > 2 || future.length > 1;
    return `<div class="cal-head"><span class="co-glyph co-sky">${icon('calendar')}</span>
  <div class="cal-title"><b>${titleTag}</b><small>${esc(desc)}</small></div>
  ${files ? `<a class="textbtn cal-download" download="theoremika-${c.id}.ics" href="/api/${calendarURL(c)}.ics">Скачать .ics ${icon('down', 15)}</a>` : ''}</div>
  ${deadlines.length || future.length ? `<div class="cal-events">${future.slice(0, 1).map(lessonRow).join('')}${deadlines.slice(0, 2).map(displayDue).join('')}
  ${later ? `<details><summary>Ещё даты · ${Math.max(0, deadlines.length - 2) + Math.max(0, future.length - 1)}</summary>
  ${future.slice(1).map(lessonRow).join('')}${deadlines.slice(2).map(displayDue).join('')}</details>` : ''}</div>` : ''}
  ${files ? '<small class="cal-caption">Недели считаются по Москве, время занятий и сдачи — местное. Файл .ics не обновляется сам.</small>' : ''}
  ${teacher ? settings(data) : ''}`;
}
function showPeriods(root, data) {
    for (const week of data.weeks) {
        const detail = root.querySelector('#co-week-' + week.number);
        if (!detail)
            continue;
        const text = detail.querySelector('[data-cal-period]');
        if (text)
            text.textContent = (week.current ? 'Эта неделя · ' : '') + startText(week);
        detail.classList.toggle('cal-now', week.current);
        detail.querySelector('.cal-meetings')?.remove();
        const linked = data.lessons.filter(l => l.week === week.number);
        if (!linked.length)
            continue;
        const body = detail.querySelector('.co-week-body');
        body?.insertAdjacentHTML('afterbegin', `<div class="cal-meetings">${linked.map(l => `<a class="cal-event" href="#lesson/${esc(l.id)}"><span>${esc(l.title)}</span><small>${esc(date(l.startsAt))} · Открыть урок</small></a>`).join('')}</div>`);
    }
}
function preview(panel, data) {
    const out = panel.querySelector('#cal-preview');
    const start = panel.querySelector('#cal-start');
    const selected = Number(panel.querySelector('#cal-pause-week')?.value || 1);
    const days = panel.querySelector('#cal-pause-days');
    if (!start.validity.valid || !start.value || (days && !days.validity.valid)) {
        out.textContent = 'Укажи дату и целое число дней от 0 до 90.';
        return;
    }
    const diff = data.weeks.slice(0, selected).reduce((n, w) => n + (selected === w.number && days ? Number(days.value) : w.pause), 0);
    const value = plus(start.value, 7 * (selected - 1) + diff);
    const finish = plus(start.value, data.weeks.length * 7 + diff + data.weeks.slice(selected).reduce((n, w) => n + w.pause, 0) - 1);
    out.textContent = 'Неделя ' + selected + ': ' + range(value, plus(value, 6)) + ' · Конец программы: ' + day(finish, true);
}
export function bindSchedule(root, env, c, signal) {
    const panel = root.querySelector('#course-calendar');
    const mode = root.querySelector('#calendar-auto-due');
    if (!panel && !mode)
        return;
    const alive = () => !signal.aborted && root.isConnected;
    const tutor = env.home.user.role === 'teacher';
    let data;
    let saving = false;
    const load = async (body) => {
        if (saving || !alive())
            return;
        saving = true;
        const saveButton = panel?.querySelector('[data-cal-save]');
        if (saveButton)
            saveButton.disabled = true;
        panel?.setAttribute('aria-busy', 'true');
        try {
            const next = await env.api(calendarURL(c), body ? 'POST' : 'GET', body);
            if (!alive())
                return;
            data = next;
            if (panel) {
                panel.innerHTML = render(c, data, tutor);
                showPeriods(root, data);
                if (tutor)
                    preview(panel, data);
                if (body)
                    env.note('Календарь обновлён. Пересчитано сроков: ' + (data.updated || 0));
            }
            if (mode) {
                const set = c.sets.find(s => s.id === location.hash.split('/')[3]);
                const span = set && data.weeks[set.week - 1];
                const label = root.querySelector('#calendar-auto-note');
                mode.disabled = !span?.dueAt;
                if (label)
                    label.innerHTML = span?.dueAt ?
                        'До ' + esc(date(span.dueAt)) + ' по времени устройства. Срок сдвинется вместе с неделей.' :
                        link(c.id, 'Сначала задай дату старта в программе.');
            }
        }
        catch (e) {
            if (!alive())
                return;
            const msg = esc(err(e));
            const target = panel?.querySelector('#cal-error') || root.querySelector('#calendar-auto-note');
            if (target)
                target.innerHTML = msg + (status(e) === 409 ? ' Обнови календарь и проверь даты.' : '');
            else if (panel)
                panel.innerHTML = msg + ' <button type="button" class="textbtn" data-cal-refresh>Повторить</button>';
        }
        finally {
            saving = false;
            if (saveButton)
                saveButton.disabled = false;
            if (alive())
                panel?.setAttribute('aria-busy', 'false');
        }
    };
    if (mode) {
        const input = root.querySelector('#co-deadline');
        let previous = '';
        mode.addEventListener('change', () => {
            if (!input)
                return;
            if (mode.checked) {
                previous = input.value;
                input.value = '';
            }
            else
                input.value = previous;
            input.disabled = mode.checked;
        }, { signal });
    }
    if (panel) {
        if (tutor)
            panel.addEventListener('input', e => {
                if (!data)
                    return;
                const input = e.target;
                if (input.id === 'cal-pause-week') {
                    panel.querySelector('#cal-pause-days').value = String(data.weeks[Number(input.value) - 1].pause);
                }
                preview(panel, data);
            }, { signal });
        panel.addEventListener('click', e => {
            const target = e.target;
            if (target.closest('[data-cal-refresh]')) {
                void load();
                return;
            }
            if (!tutor || !target.closest('[data-cal-save]') || !data)
                return;
            const start = panel.querySelector('#cal-start');
            const week = panel.querySelector('#cal-pause-week');
            const days = panel.querySelector('#cal-pause-days');
            const adopt = !!panel.querySelector('#cal-adopt')?.checked;
            if (!start.reportValidity() || (days && !days.reportValidity()))
                return;
            void load({ version: data.version, startDate: start.value, adoptUndated: adopt,
                ...(week && days ? { week: Number(week.value), pauseDays: Number(days.value) } : {}) });
        }, { signal });
    }
    void load();
}
