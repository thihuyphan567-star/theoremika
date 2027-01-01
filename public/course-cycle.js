/** A small, role-specific bridge from a graded paper to deliberate practice.
 * No draft, explanation, learner name or teacher comment is persisted locally.
 */
import { esc, icon } from './ui.js';
import { uuid } from './drafts.js';
import { link, pill, when, err, numWorks } from './courses-text.js';
const names = { basic: 'Основа', regular: 'Стандарт', more: 'Углубление' };
const reasons = { '?': 'Пока не выяснили', K: 'Понятие', A: 'Способ решения', C: 'Вычисление', R: 'Чтение условия', J: 'Обоснование', T: 'Не хватило времени', M: 'Выбор модели' };
const phaseTitle = { repair: 'Работа над ошибкой', retest: 'Повторный контроль' };
const plus = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const stamp = (date) => new Date(date + 'T12:00:00Z').toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'short' });
const signed = (s) => esc(s).replace(/\n/g, '<br>');
const button = (key, label, primary = true, attrs = '') => `<button type="button" class="btn ${primary ? 'primary' : 'soft'}" data-cycle="${esc(key)}" ${attrs}>${label}</button>`;
const option = (id, label, selected = false, disabled = false) => `<option value="${esc(id)}" ${selected ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(label)}</option>`;
const partsView = (parts) => `<div class="cy-parts">${parts.map(p => `<span>${esc(p.title)} <b>${p.score} / ${p.possible}</b></span>`).join('')}</div>`;
const line = (label, body) => `<div class="cy-message"><b>${esc(label)}</b><p>${signed(body)}</p></div>`;
const meter = (day, today) => day < today ? pill('Просрочено', 'amber') : day === today ? pill('Сегодня', 'sky') : '';
const titleFor = (item) => `<span>${esc(item.title)}</span><small>${when(item.dueAt)}</small>`;
function routePlan(c, track) {
    const p = c.preview;
    if (!p)
        return '';
    const tasks = p.choices[track];
    if (!tasks.length)
        return '<p class="cy-help">На ближайшие недели нет новых наборов. Сохранится только выбор маршрута.</p>';
    const groups = new Map();
    for (const t of tasks) {
        if (!groups.has(t.week))
            groups.set(t.week, []);
        groups.get(t.week).push(t);
    }
    return `<details class="cy-plan"><summary>Недели ${p.from}–${p.through} · ${numWorks(tasks.length)}</summary>
  <div class="cy-timeline">${[...groups].map(([n, items]) => `<div><strong>Неделя ${n}</strong>
    ${items.map(q => `<div class="co-line">${titleFor(q)}</div>`).join('')}</div>`).join('')}</div>
  <small>Полный вариант заменяет обычное ДЗ, а не добавляется к нему. Начатые и выданные вручную работы и сроки сохранятся.</small>
 </details>`;
}
function trackBlock(c, r) {
    const rec = c.recommendation;
    if (!rec)
        return '';
    const history = c.history || [];
    const selected = c.already && c.track ? c.track : rec.track;
    const skillLinks = rec.weak.map(s => link(r.courseId + '/skills/' + s.id + '/' + r.studentId, esc(s.title), 'co-chip'));
    return `<details class="cy-branch" data-cycle-panel="track" ${!c.already && c.canAssign && r.kind !== 'mock' ? 'open' : ''}>
  <summary><span class="cy-icon">${icon('compass', 19)}</span><span>${c.already ? 'Маршрут назначен' : c.track ? 'Пересмотреть маршрут' : 'Маршрут после работы'}
  <small>${c.already || !c.canAssign ? 'Сейчас: ' + (c.track ? names[c.track] : 'не выбран') : 'Предложение: ' + names[rec.track]}</small></span></summary>
  <div class="cy-body">
   <div class="co-line"><h3>${c.track ? 'Текущий маршрут · ' + names[c.track] : (rec.missing ? 'Предварительно · ' : 'Рекомендуем · ') + names[rec.track]}</h3>
   ${c.track && !c.already && c.canAssign ? pill('Рекомендация обновлена', 'sky') : ''}${!rec.entry ? pill('Ориентир курса, не отметка') : ''}</div>
   <p>${c.track ? 'Предложение: «' + names[rec.track] + '». ' : ''}${esc(rec.reason)}</p>
   ${partsView(rec.parts)}
   ${skillLinks.length ? `<div class="cy-help">Проверить отдельно</div><div class="co-chips">${skillLinks.slice(0, 4).join('')}</div>
     ${skillLinks.length > 4 ? `<details><summary>Остальные навыки · ${skillLinks.length - 4}</summary><div class="co-chips">${skillLinks.slice(4).join('')}</div></details>` : ''}` : ''}
   <small>${esc(rec.advice)}</small>
   ${c.canAssign ? `<div class="cy-lanes" role="group" aria-label="Выбор маршрута">${Object.keys(names).map(k => `<label class="cy-lane"><input type="radio" name="cy-lane" value="${k}" ${k === selected ? 'checked' : ''}>
      <span>${names[k]}</span></label>`).join('')}</div>
    <div id="cy-plan">${routePlan(c, selected)}</div>
    ${rec.missing ? `<label class="tick"><input id="cy-supplemented" type="checkbox">Проверил пропущенный блок на равноценном материале</label>` : ''}
    ${rec.needsConfirmation ? `<label class="tick" id="cy-familiar-line" ${selected !== 'more' ? 'hidden' : ''}><input id="cy-familiar" type="checkbox">Ученик знаком с темами углублённого набора</label>` : ''}
    <label class="cy-label">Почему такой маршрут? <small>Только для преподавателя. Обязательно, если меняешь рекомендацию или дополняешь наблюдения.</small>
     <textarea id="cy-why" rows="2" maxlength="600" autocomplete="off" placeholder="Например: ход решения верный, но на проверку не осталось времени."></textarea></label>
    <div class="actions">${button('track', c.already ? 'Обновить маршрут' : 'Назначить маршрут')}</div>` :
        '<small>Маршрут уже пересмотрен по более свежей работе. Её можно открыть в истории.</small>'}
   ${history.length ? `<details class="cy-history"><summary>История решений · ${history.length}</summary>${history.map(x => `<div><div class="co-line"><b>${names[x.track]}</b><small>${when(x.at)}</small></div>
     ${link(r.courseId + '/run/' + x.runId, esc(x.title))}<p>${esc(x.explanation)}</p>
     ${x.reason ? `<p><b>Причина:</b> ${signed(x.reason)}</p>` : ''}
     ${x.familiar ? '<small>Знакомство с темами подтверждено.</small>' : ''}
     ${x.supplemented ? '<small>Пропущенный блок проверен отдельно.</small>' : ''}
     <small>${x.selections.length ? 'Выдано: ' + numWorks(x.selections.length) : 'Без новых работ'}</small></div>`).join('')}</details>` : ''}
  </div>
 </details>`;
}
const targetChoice = (p) => p.taskId + '|' + p.skillId;
function priorityMenu(i, c) {
    const fixed = c.card?.priorities[i], chosen = fixed || c.suggested?.[i];
    const choices = (c.options || []).flatMap(x => x.skills.map(s => option(x.taskId + '|' + s.id, '№ ' + x.number + ' · ' + s.title + ' · −' + x.loss + (x.skipped ? ' · пропуск' : '') + (!s.pool ? ' · нет свободных задач' : s.pool === 1 ? ' · только отработка' : ''), !!chosen && targetChoice(chosen) === x.taskId + '|' + s.id, !s.pool)));
    return `<div class="cy-priority">
  ${fixed ? `<div class="cy-existing"><strong>№ ${fixed.number} · ${esc(fixed.title)}</strong><small>Потеря: ${fixed.loss}${fixed.skipped ? ' · пропуск' : ''}</small></div>` :
        `<label class="cy-label">${i ? 'Второй приоритет' : 'Первый приоритет'}<select id="cy-task-${i}">${option('', i ? 'Не добавлять' : 'Выбрать задание', !chosen)}${choices.join('')}</select></label>`}
  <label class="cy-label">Причина<select id="cy-cause-${i}">${Object.entries(reasons).map(([v, n]) => option(v, n, v === (chosen?.cause || '?'))).join('')}</select></label>
 </div>`;
}
function planEditor(c, r) {
    const card = c.card;
    const fixed = card?.priorities.length || 0;
    const available = c.options?.filter(q => q.skills.some(s => s.pool > 0)) || [];
    const count = fixed || Math.min(2, available.length);
    const empty = !count && !!c.options?.length;
    const parts = card?.parts || c.recommendation?.parts || [];
    return `<div class="cy-editor">
  ${count ? `<p>${fixed ? 'Задачи уже выданы. Можно уточнить причины и комментарий.' : (c.suggested?.length ? 'Предложены номера с наибольшей потерей баллов. ' : '') + 'Отметь до двух ошибок. Не делай вывод о причине по одному ответу.'}</p>
   ${Array.from({ length: count }, (_, i) => priorityMenu(i, c)).join('')}` :
        empty ? '<small>В открытых тренировках нет новых условий из других семейств. Оставь ученику комментарий. Задания можно добавить позднее, когда появится подходящая тренировка.</small>' :
            '<small>Все ответы верны. Запиши, что получилось, не назначая лишнюю отработку.</small>'}
  <details class="cy-numbers"><summary>Время и разбивка · ${card?.minutes ?? c.minutes} мин</summary>
   <div class="cy-inputs"><label class="cy-label">Время, мин<input id="cy-minutes" type="number" min="0" max="${r.set.durationMinutes || 480}" value="${card?.minutes ?? c.minutes}"></label>
    ${parts.map((p, i) => `<label class="cy-label">${esc(p.title)} из ${p.possible}<input id="cy-part-${i}" type="number" min="0" max="${p.possible}" value="${p.score}"></label>`).join('')}
   </div><small>Уточнение в карточке не меняет баллы за работу. Расхождение с исходной разбивкой поясни в комментарии.</small>
  </details>
  <label class="cy-label">Комментарий для ученика<textarea id="cy-note" rows="2" maxlength="1200" autocomplete="off" placeholder="Что стоит проверить в первую очередь?">${esc(card?.note || '')}</textarea></label>
  ${!fixed && count ? `<div class="cy-dates"><span><small>Новое условие</small><strong>Завтра, ${stamp(plus(c.today, 1))}</strong></span>
   <label class="cy-label">Контроль через 5–7 дней<input type="date" id="cy-date" value="${plus(c.today, 6)}" min="${plus(c.today, 5)}" max="${plus(c.today, 7)}"></label></div>
   <label class="tick"><input id="cy-schedule" type="checkbox" ${c.suggested?.length ? 'checked' : ''}>Сразу назначить повторный контроль</label>
   <small>Для повтора без подсказки нужно второе семейство задач. Для пометки «только отработка» сними галочку выше.</small>` : ''}
  <div class="actions">${button('plan', fixed ? 'Сохранить уточнения' : count ? 'Выдать работу над ошибками' : empty ? 'Сохранить разбор без заданий' : 'Сохранить разбор')}</div>
 </div>`;
}
const stepLabels = { closed: 'Доступ закрыт', ready: 'Назначено', passed: 'Самостоятельно', again: 'Нужен разбор', active: 'Начато', pending: 'На проверке' };
function cardBody(c, r, teacher) {
    const card = c.card;
    if (!card)
        return '';
    const retests = card.targets.filter(t => t.phase === 'retest'), repeat = retests.length > 0;
    return `<div class="cy-body">
  <div class="co-line"><h3>Разбор · ${stamp(card.initialDate)}</h3>${pill(card.minutes + ' мин')}</div>
  ${partsView(card.parts)}
  ${card.parts.some(p => p.original !== undefined && p.original !== p.score) ? '<small>Здесь преподаватель уточнил разбивку. Итоговый балл смотри вверху работы.</small>' : ''}
  ${card.renewed ? '<small>После разбора баллы изменились. Карточка сохраняет историю отработки.</small>' : ''}
  ${card.priorities.map(p => `<div class="cy-difficulty"><b>№ ${p.number} · ${esc(p.title)}</b>${pill(reasons[p.cause], 'amber')}</div>`).join('')}
  ${card.note ? line('Комментарий преподавателя', card.note) : ''}
  ${card.needsExercises ? '<small>Новые упражнения к этому разбору пока не назначены.</small>' : ''}
  ${card.targets.length ? `<div class="cy-timeline">${card.targets.map(t => {
        const live = t.status === 'ready' && t.date <= c.today && !teacher;
        const control = t.runId ? link(r.courseId + '/run/' + t.runId, t.status === 'active' ? 'Продолжить' : 'К работе', 'btn soft') :
            teacher && t.status === 'closed' && t.targetSetId ? link(r.courseId + '/set/' + t.targetSetId, 'Проверить доступ', 'btn soft') :
                live ? button('launch', 'Решить', true, 'data-target="' + esc(t.id) + '"') : '';
        return `<div><div class="co-line"><span><strong>${stamp(t.date)} · ${phaseTitle[t.phase]}</strong>
    <small>${esc(t.title)}${t.round > 1 ? ' · повтор ' + t.round : ''}</small></span>
    <div class="co-chips">${['ready', 'active'].includes(t.status) ? meter(t.date, c.today) : ''}
    ${live ? '' : pill(t.status === 'ready' && t.date > c.today ? 'С ' + stamp(t.date) : stepLabels[t.status], t.status === 'passed' ? 'teal' : 'neutral')}
    ${control}</div></div></div>`;
    }).join('')}</div>` : ''}
  ${card.priorities.length && !repeat ? `<small>План следующего контроля: ${stamp(card.recheckDate)}. Задачи пока не выданы.</small>` : ''}
  ${teacher && card.needsRetry ? `<div class="actions">${button('repeat', repeat ? 'Назначить новый контроль через 6 дней' : 'Назначить повторный контроль')}</div>` : ''}
  ${teacher ? `${card.reflection ? line('Что заметил ученик', card.reflection) : '<small>Ученик пока не оставил заметку.</small>'}
    <details ${card.needsExercises ? 'open' : ''}><summary>${card.needsExercises ? 'Подобрать отработку' : 'Уточнить разбор'}</summary>${planEditor(c, r)}</details>` :
        `<label class="cy-label">Что проверю в следующий раз?<textarea id="cy-reflection" rows="2" maxlength="1200" autocomplete="off" placeholder="На каком шаге я остановился? Чем проверю ответ?">${esc(card.reflection)}</textarea></label>
    <div class="actions">${button('reflect', card.reflection ? 'Обновить заметку' : 'Отправить преподавателю', false)}</div>`}
 </div>`;
}
function branch(c, r, teacher) {
    if (!teacher && !c.card && !c.track)
        return '';
    const track = teacher ? trackBlock(c, r) : c.track ?
        `<details class="cy-branch"><summary><span class="cy-icon">${icon('compass', 19)}</span><span>Мой маршрут · ${names[c.track]}
    <small>${c.upcoming?.length ? 'Ближайшие работы · ' + c.upcoming.length : 'Посмотреть программу'}</small></span></summary>
    <div class="cy-body">${c.upcoming?.length ? `<div class="cy-timeline">${c.upcoming.map(u => `<div>${link(r.courseId + '/set/' + u.setId, titleFor(u), 'cy-task')}</div>`).join('')}</div>
      <small>Решай только назначенные работы. Если вариант заменяет обычное ДЗ, второе решение не нужно.</small>` : ''}
      ${link(r.courseId, 'К программе ' + icon('arrow', 15))}</div></details>` : '';
    const panel = c.card || teacher ? `<details class="cy-branch" data-cycle-panel="plan" ${c.card || r.kind === 'mock' ? 'open' : ''}>
  <summary><span class="cy-icon cy-note-icon">${icon('book', 19)}</span><span>${r.kind === 'mock' ? 'Разбор пробника' : 'Работа над ошибками'}
   <small>${c.card ? c.card.targets.length ? 'Заданий по плану: ' + c.card.targets.length : 'Комментарий к решению' : 'Составить план и назначить повтор'}</small></span></summary>
  ${c.card ? cardBody(c, r, teacher) : '<div class="cy-body">' + planEditor(c, r) + '</div>'}
 </details>` : '';
    return `<section class="co-panel cy-panel">${r.kind === 'mock' || !teacher ? panel + track : track + panel}
    <div role="alert" class="cy-alert" hidden></div></section>`;
}
export function hasCycleEdits(root) { return !!root.querySelector('[data-cycle-dirty="yes"],[data-cycle-writing="yes"]'); }
export function cycleCanLeave(root) {
    if (root.querySelector('[data-cycle-writing="yes"]'))
        return false;
    return !hasCycleEdits(root) || window.confirm('В карточке разбора остались несохранённые изменения. Выйти без сохранения?');
}
export async function mountCycle(root, env, r, signal, reviewPending = () => false) {
    const target = root.querySelector('#co-cycle');
    if (!target || r.status !== 'graded' || !['diagnostic', 'quiz', 'section', 'mock'].includes(r.kind))
        return;
    const teacher = env.home.user.role === 'teacher';
    const base = 'courses/runs/' + r.id + '/cycle';
    const alive = () => !signal.aborted && target.isConnected;
    const stats = (key) => target.querySelector('#cy-' + key);
    const lane = () => target.querySelector('[name="cy-lane"]:checked')?.value;
    const value = (key) => stats(key)?.value || '';
    const changes = new Set();
    const dirty = () => { target.dataset.cycleDirty = changes.size ? 'yes' : 'no'; };
    const reset = (c) => {
        target.innerHTML = branch(c, r, teacher);
        current = c;
    };
    const refreshPreview = () => {
        const preview = stats('plan');
        if (!preview || !current || !lane())
            return;
        preview.innerHTML = routePlan(current, lane());
        const familiar = stats('familiar-line');
        if (familiar)
            familiar.hidden = lane() !== 'more';
    };
    const alert = (msg) => {
        const box = target.querySelector('.cy-alert');
        if (!box)
            return;
        box.hidden = false;
        box.textContent = msg;
        box.scrollIntoView({ block: 'nearest' });
    };
    let current, request = '', payload = '', pending = false;
    const get = async () => {
        try {
            const c = await env.api(base);
            if (!alive())
                return;
            if (c.version !== r.version) {
                target.innerHTML = '<div class="co-line cy-panel"><small>Итог работы изменился. Обнови результат перед разбором.</small><button type="button" class="btn soft" data-co="attempt:reload">Обновить работу</button></div>';
                current = undefined;
                return;
            }
            reset(c);
        }
        catch (error) {
            if (alive())
                target.innerHTML = `<div class="co-line cy-panel"><small>${esc(err(error))}</small>${button('reload', 'Повторить', false)}</div>`;
        }
    };
    const controls = () => Array.from(target.querySelectorAll('input,textarea,select'));
    const changed = (node) => node.closest('[data-cycle-panel]')?.dataset.cyclePanel || '';
    const save = async (el) => {
        if (!alive() || pending)
            return;
        const action = el.dataset.cycle;
        if (action === 'reload') {
            await get();
            return;
        }
        const c = current;
        if (!c)
            return;
        if (teacher && reviewPending()) {
            alert('Сначала сохрани оценки и дождись завершения проверки.');
            return;
        }
        if (action === 'launch' && changes.size) {
            alert('Отправь заметку перед переходом к упражнению.');
            return;
        }
        const params = { action, version: c.version, cardVersion: c.card?.version ?? 0 };
        if (action === 'track')
            Object.assign(params, { track: lane(), previousId: c.previousId, reason: value('why'),
                familiar: !!stats('familiar')?.checked, supplemented: !!stats('supplemented')?.checked });
        if (action === 'plan') {
            const priorities = [0, 1].flatMap(i => {
                const item = c.card?.priorities[i];
                const [taskId, skillId] = item ? [item.taskId, item.skillId] : value('task-' + i).split('|');
                if (!taskId || !skillId)
                    return [];
                return [{ taskId, skillId, cause: value('cause-' + i) }];
            });
            const parts = (c.card?.parts || c.recommendation?.parts || []).map((_, i) => value('part-' + i) === '' ? -1 : Number(value('part-' + i)));
            Object.assign(params, { minutes: value('minutes') === '' ? -1 : Number(value('minutes')), parts, note: value('note'),
                priorities, nextDate: value('date') || undefined, schedule: !!stats('schedule')?.checked });
        }
        if (action === 'reflect')
            params.reflection = value('reflection');
        if (action === 'launch')
            params.targetId = el.dataset.target;
        // If the response was lost, replay the identical request without
        // creating a second assignment. Edits generate a fresh operation ID.
        const signature = JSON.stringify(params);
        if (signature !== payload) {
            request = uuid();
            payload = signature;
        }
        pending = true;
        target.inert = true;
        target.dataset.cycleWriting = 'yes';
        target.setAttribute('aria-busy', 'true');
        const old = el.textContent;
        el.textContent = 'Сохраняю…';
        try {
            const result = await env.api(base, 'POST', { ...params, requestId: request });
            if (!alive())
                return;
            if (result.runId) {
                target.dataset.cycleWriting = 'no';
                env.go('courses/' + r.courseId + '/run/' + result.runId);
                return;
            }
            const fresh = await env.api(base);
            if (!alive())
                return;
            if (fresh.version !== r.version) {
                alert('Изменения сохранены. Тем временем оценка обновилась: открой работу заново, чтобы увидеть новый разбор.');
                return;
            }
            const keep = action === 'track' ? 'plan' : action === 'repeat' ? 'both' : 'track';
            const untouched = controls().filter(node => changes.has(changed(node)) && (keep === 'both' || changed(node) === keep)).map(node => ({
                key: node.id, value: node.value, checked: node instanceof HTMLInputElement && node.checked,
                lane: node.getAttribute('name') === 'cy-lane'
            }));
            const opened = Array.from(target.querySelectorAll('[data-cycle-panel][open]')).map(v => v.dataset.cyclePanel);
            if (keep !== 'both')
                changes.delete(keep === 'plan' ? 'track' : 'plan');
            reset(fresh);
            for (const a of untouched) {
                const node = a.lane ? target.querySelector('input[name="cy-lane"][value="' + a.value + '"]') : stats(a.key.slice(3));
                if (node) {
                    node.value = a.value;
                    if (node instanceof HTMLInputElement)
                        node.checked = a.checked;
                }
            }
            if (untouched.length)
                refreshPreview();
            for (const panel of target.querySelectorAll('[data-cycle-panel]')) {
                if (opened.includes(panel.dataset.cyclePanel))
                    panel.open = true;
            }
            dirty();
            payload = '';
            env.note(action === 'track' ? 'Маршрут сохранён' : action === 'reflect' ? 'Заметка отправлена' : action === 'repeat' ? 'Контроль назначен' : 'Разбор сохранён');
        }
        catch (error) {
            if (alive())
                alert(err(error));
        }
        finally {
            pending = false;
            target.inert = false;
            target.dataset.cycleWriting = 'no';
            target.setAttribute('aria-busy', 'false');
            if (el.isConnected)
                el.textContent = old;
        }
    };
    // Listeners belong to the placeholder node, not to the app-wide document.
    target.addEventListener('click', event => {
        const el = event.target.closest('button[data-cycle]');
        if (el && !el.disabled)
            void save(el);
    });
    target.addEventListener('input', event => {
        const node = event.target;
        changes.add(changed(node));
        dirty();
        if (node.name === 'cy-lane')
            refreshPreview();
    });
    await get();
}
function groupGuide(groups) {
    if (!groups.length)
        return '';
    const label = { group: 'Общий разбор', probe: 'Мало данных', pair: 'Работа в парах', one: 'Личная карточка' };
    const advice = { group: 'Возьми один пример на десять минут общего разбора.', probe: 'Сначала дай всем короткий пример.',
        pair: 'Пусть ученики объяснят ход решения друг другу.', one: 'Дай личное упражнение на трудный шаг.' };
    return `<details class="cy-group-guide"><summary>Что разобрать на занятии · ${groups.length}</summary>
   <small>Для общей темы нужно проверить не меньше ¾ группы по одному навыку и отметить содержательную трудность хотя бы у 40% проверенных. Считаем учеников, а не ошибки. Пропуски не входят в расчёт.</small>
   <div class="cy-history">${groups.map(g => `<div>
    <div class="co-line"><b>${esc(g.group)} · ${esc(g.skill)}</b>${pill(label[g.action], g.action === 'group' ? 'sky' : 'neutral')}</div>
    <small>${esc(g.paper)} · ${when(g.at)} · проверено ${g.checked} из ${g.enrolled}</small>
    <p>Трудность у ${g.hits} из ${g.checked}. ${g.action === 'probe' ? '' : 'Порог для группы: ' + g.threshold + '. '}${advice[g.action]}</p>
   </div>`).join('')}</div>
 </details>`;
}
function journalRows(data, cid, teacher) {
    const map = new Map();
    for (const e of data.entries) {
        if (!map.has(e.studentId))
            map.set(e.studentId, []);
        map.get(e.studentId).push(e);
    }
    const entries = [...map.values()].sort((a, b) => a[0].learner.localeCompare(b[0].learner, 'ru'));
    const overdue = (e) => e.steps.filter(x => x.day < data.today).length;
    return `<details class="cy-journal co-panel cy-panel">
  <summary><span class="cy-icon">${icon('book', 18)}</span><span>Журнал ошибок и маршрутов
   <small>${teacher ? 'Учеников: ' + map.size + ' · ' : ''}Разборов: ${data.entries.filter(e => e.planned).length} · Просрочено: ${data.entries.reduce((n, e) => n + overdue(e), 0)}</small></span></summary>
  <div class="cy-body">
   ${teacher ? groupGuide(data.groups || []) : ''}
   ${!entries.length ? '<p>Здесь появятся маршруты, повторяющиеся трудности и даты контроля после проверки диагностики или пробника.</p>' : ''}
   ${entries.map(rows => {
        const x = rows[0], problems = new Map();
        for (const e of rows)
            for (const p of e.priorities) {
                const count = problems.get(p.skillId)?.count || 0;
                problems.set(p.skillId, { title: p.title, count: count + 1 });
            }
        const total = rows.reduce((n, e) => n + overdue(e), 0);
        return `<details class="cy-person" ${entries.length === 1 ? 'open' : ''}><summary><span>${teacher ? esc(x.learner) : 'Мой маршрут'} · ${x.track ? names[x.track] : 'пока не выбран'}
       <small>${x.unresolved ? 'Маршрут требует решения · ' : ''}Просрочено: ${total}</small></span></summary>
      ${problems.size ? `<div class="cy-help">Сколько раз навык попадал в разбор</div><div class="co-chips">${[...problems].sort((a, b) => b[1].count - a[1].count).map(([id, p]) => link(cid + '/skills/' + id + (teacher ? '/' + x.studentId : ''), esc(p.title) + ' · ' + p.count, 'co-chip')).join('')}</div>` : ''}
      ${rows.map(e => {
            const pending = e.steps.slice().sort((a, b) => a.day.localeCompare(b.day));
            const count = overdue(e);
            const label = count ? pill('Просрочено: ' + count, 'amber') : e.retry ? pill('Нужен новый пример', 'amber') :
                e.closed && e.closed === e.priorities.length ? pill('Перенос выполнен', 'teal') : e.planned ? pill('Есть разбор', 'sky') : e.unresolved ? pill('Выбрать маршрут', 'sky') : '';
            const descriptions = pending.map(step => stamp(step.day) + ' · ' + phaseTitle[step.phase] + ': ' + step.skill);
            if (e.planned && e.priorities.length && !e.scheduled && e.recheckDate)
                descriptions.push('Повтор не выдан · ' + stamp(e.recheckDate));
            if (e.priorities.length)
                descriptions.push('Решено на повторе без подсказки: ' + e.closed + ' из ' + e.priorities.length);
            return link(cid + '/run/' + e.runId, `<span class="co-flex"><b>${esc(e.title)} · ${e.score} / ${e.possible}</b><small>${when(e.submittedAt)}</small>
        ${descriptions.map(d => '<small>' + esc(d) + '</small>').join('')}</span>${label}${icon('right', 16)}`, 'co-row');
        }).join('')}
     </details>`;
    }).join('')}
  </div></details>`;
}
export async function mountJournal(root, env, cid, signal) {
    const box = root.querySelector('#co-cycle-journal');
    if (!box)
        return;
    const teacher = env.home.user.role === 'teacher';
    const who = teacher ? location.hash.split('/')[4] || '' : '';
    try {
        const data = await env.api('courses/' + cid + '/cycle' + (who ? '?studentId=' + encodeURIComponent(who) : ''));
        if (!signal.aborted && box.isConnected)
            box.innerHTML = journalRows(data, cid, teacher);
    }
    catch (error) {
        if (!signal.aborted && box.isConnected)
            box.innerHTML = '<small>' + esc(err(error)) + '</small>';
    }
}
