import { mountCycle, cycleCanLeave, hasCycleEdits } from './course-cycle.js';
/** A single attempt, used on phones and desktop. No answer or comment ever
 * goes to local storage: versioned server saves are the only durable draft. */
import { esc, icon, preview } from './ui.js';
import { act, back, err, figure, keyForProblem, labels, levels, link, numMarks, pill, progress, rich, rubric, shortTitle, status, tip, when } from './courses-text.js';
const button = (id, label, cls = 'btn', attrs = '') => act('attempt:' + id, label, cls, attrs);
const fill = (id, v) => { const a = document.getElementById('co-' + id); if (a)
    a.textContent = v; };
const specialKeys = (task, timed) => {
    if (task.type !== 'numeric')
        return '';
    return '<div class="co-symbols" role="group" aria-label="Ввод числа">' +
        button('minus', '−', 'btn soft', 'aria-label="Поменять знак"') +
        button('comma', ',', 'btn soft', 'aria-label="Десятичная запятая"') +
        (!timed ? button('slash', '/', 'btn soft', 'aria-label="Черта дроби"') : '') + '</div>';
};
/** Format only. Never infer or calculate the correct answer on this side. */
export function formatWarning(task, value, timed) {
    const answer = value.trim().replaceAll('−', '-');
    if (!answer)
        return '';
    if (task.type === 'digits')
        return /^\d+$/.test(answer) ? '' : 'Нужны только цифры подряд, без пробелов и запятых.';
    if (task.type !== 'numeric' || /^[+-]?\d{1,72}(?:[.,]\d{1,72})?$/.test(answer))
        return '';
    const fraction = /^[+-]?\d{1,72}\s*\/\s*([+-]?\d{1,72})$/.exec(answer);
    if (fraction && !timed)
        return /^[+-]?0+$/.test(fraction[1]) ? 'Знаменатель не может быть нулём.' : '';
    return timed ? 'Нужно целое число или десятичная дробь без единиц измерения.' : 'Укажи число или дробь. Единицы измерения в поле не нужны.';
}
const duration = (ms) => {
    const n = Math.max(0, Math.ceil(ms / 1000)), hours = Math.floor(n / 3600), minutes = Math.floor(n / 60) % 60;
    return [hours ? String(hours) : '', String(minutes).padStart(2, '0'), String(n % 60).padStart(2, '0')].filter(Boolean).join(':');
};
const confidence = { '1': 'Не уверен', '2': 'Сомневаюсь в одном шаге', '3': 'Могу объяснить', 'В': 'Не успел дойти', '?': 'Не знаю, как начать' };
const describeConfidence = (code) => confidence[code] ? code + ' · ' + confidence[code] : 'Без отметки';
export class RunPanel {
    root;
    env;
    run;
    signal;
    current = 0;
    teacher;
    answers;
    self = {};
    copies = {};
    edits = new Map();
    flags = new Set();
    dirty = false;
    unsentPhoto;
    selectedPhotoPage = 1;
    transferring = false;
    action;
    saveDelay = 0;
    clock = 0;
    expiry = 0;
    frozen = false;
    afterExpiry = 0;
    hasConflict = false;
    closing = false;
    badLink = false;
    url;
    paper;
    history;
    constructor(root, env, run, signal, taskId) {
        this.root = root;
        this.env = env;
        this.run = run;
        this.signal = signal;
        this.teacher = env.home.user.role === 'teacher';
        this.answers = { ...run.answers };
        this.self = { ...run.selfCheck };
        this.url = 'courses/runs/' + run.id;
        this.paper = run.courseId + '/run/' + run.id;
        this.history = run.history || [];
        const chosen = run.tasks.findIndex(q => q.id === taskId);
        this.current = chosen >= 0 ? chosen : Math.max(0, run.tasks.findIndex(q => this.active ? !this.hasAnswer(q) : this.teacher ? run.grades[q.id]?.points === null : run.grades[q.id]?.points !== q.points));
        this.resetClock();
        this.draw();
        document.addEventListener('click', e => {
            const el = e.target.closest('button[data-co^="attempt:"]');
            if (!el || el.disabled || (!root.contains(el) && !el.closest('#co-modal')))
                return;
            const [, cmd, arg] = el.dataset.co.split(':');
            this.command(cmd, arg);
        }, { signal });
        root.addEventListener('input', e => this.onEdit(e.target), { signal });
        root.addEventListener('change', e => {
            const el = e.target;
            if (['co-photo', 'co-camera'].includes(el.id) && el.files?.[0]) {
                const file = el.files[0];
                el.value = '';
                void this.photo(file, this.task.id, this.selectedPhotoPage);
            }
        }, { signal });
        root.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.isComposing && e.target.id === 'co-response' && (e.ctrlKey || this.task.type !== 'written')) {
                e.preventDefault();
                if (this.current < this.run.tasks.length - 1)
                    this.jump(this.current + 1, true);
                else
                    this.confirmSubmit();
            }
        }, { signal });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                this.tick();
                if (this.active && this.dirty)
                    this.scheduleSave(30);
            }
            else if (this.active && this.dirty)
                void this.save();
        }, { signal });
        window.addEventListener('online', () => {
            if (this.active) {
                if (this.frozen) {
                    this.afterExpiry = 0;
                    this.tick();
                }
                else if (this.dirty)
                    void this.save();
            }
        }, { signal });
        window.addEventListener('beforeunload', event => {
            if (this.alive && (this.dirty || hasCycleEdits(this.root) || this.edits.size || this.action || this.unsentPhoto)) {
                event.preventDefault();
                event.returnValue = true;
            }
        }, { signal });
        signal.addEventListener('abort', () => { clearTimeout(this.saveDelay); clearInterval(this.clock); }, { once: true });
    }
    get active() { return this.run.status === 'active' && !this.teacher; }
    get task() { return this.run.tasks[this.current]; }
    get alive() { return !this.signal.aborted && this.root.isConnected; }
    el(id) { return this.root.querySelector('#co-' + id); }
    hasAnswer(q) { return !!(this.answers[q.id]?.trim() || this.run.photos[q.id]); }
    count() { return this.run.tasks.filter(q => this.hasAnswer(q)).length; }
    get timed() { return !['practice', 'homework'].includes(this.run.kind); }
    localAnswers() {
        return Object.fromEntries(this.run.tasks.filter(q => this.answers[q.id] !== undefined && this.answers[q.id] !== this.run.answers[q.id]).map(q => [q.id, this.answers[q.id]]));
    }
    localChecks() {
        const platform = this.run.selfCheck || {};
        return Object.fromEntries(this.run.tasks.filter(p => this.self[p.id] !== undefined && this.self[p.id] !== platform[p.id]).map(p => [p.id, this.self[p.id]]));
    }
    checkOverview() {
        const r = this.run;
        if (r.kind !== 'diagnostic' || !r.selfCheck)
            return '';
        const count = Object.keys(r.selfCheck).length;
        if (!count)
            return '';
        const groups = [
            ['Не хватило времени', r.tasks.filter(q => this.self[q.id] === 'В')],
            ['Непонятно, как начать', r.tasks.filter(q => this.self[q.id] === '?')],
            ['Уверенность высокая, но есть ошибка', r.tasks.filter(q => this.self[q.id] === '3' && r.grades[q.id]?.points != null && Number(r.grades[q.id]?.points) < q.points)],
            ['Верно, но есть сомнения', r.tasks.filter(q => ['1', '2'].includes(this.self[q.id]) && r.grades[q.id]?.points === q.points)],
        ];
        return `<details class="co-confidence-summary"><summary>Уверенность · ${count} из ${r.tasks.length}</summary>
   <small>Личные отметки помогают выбрать, что разобрать с преподавателем. На баллы они не влияют.</small>
   ${groups.filter(([, problems]) => problems.length).map(([name, problems]) => `<div class="co-chips"><b>${esc(name)}</b>${problems.map(p => { const i = r.tasks.indexOf(p); return button('jump:' + i, '№ ' + (i + 1), 'co-chip'); }).join('')}</div>`).join('')}</details>`;
    }
    renderMarks() {
        return this.run.tasks.map((q, i) => {
            const grade = this.run.grades[q.id], checked = this.hasAnswer(q), flag = this.flags.has(q.id), editing = this.edits.has(q.id);
            const name = this.active ? checked ? 'answered' : 'blank' : grade?.points == null ? 'pending' : grade.points === q.points ? 'correct' : 'wrong';
            const label = this.active ? checked ? 'Есть ответ' : 'Без ответа' : grade?.points == null ? 'На проверке' : numMarks(grade.points) + ' из ' + q.points;
            return button('jump:' + i, String(i + 1), 'co-num co-' + name + (flag || editing ? ' co-flagged' : ''), `aria-label="Задание ${i + 1}. ${label}${flag ? '. Отмечено' : ''}${editing ? '. Оценка не сохранена' : ''}" ${i === this.current ? 'aria-current="step"' : ''}`);
        }).join('');
    }
    draw() {
        if (!this.alive)
            return;
        const r = this.run, t = this.teacher, live = this.active;
        const title = shortTitle[r.courseId];
        const control = live ? `<div class="co-saved" role="status" id="co-saved">${this.dirty ? 'Есть изменения' : 'Сохранено на сервере'}</div>` : '';
        const previous = r.drillTaskId ? r.courseId + '/practice' : r.courseId + '/set/' + r.setId;
        this.root.innerHTML = `<div class="co-bread">${t ? back(r.courseId + '/runs', title + ' · Журнал') : back(previous, title + ' · ' + (r.drillTaskId ? 'Практика' : labels[r.kind]))}
  ${!live ? button('reload', icon('refresh', 16) + ' Обновить', 'textbtn') : control}</div>
  <div class="co-run-title"><span class="co-eyebrow">${t ? esc(r.learner) + ' · ' : ''}${r.drillTaskId ? 'Одна задача' : labels[r.kind]} · Попытка ${r.ordinal}</span><h1>${esc(r.title)}</h1></div>
  ${!live ? this.resultHeader() : ''}
  ${r.status === 'graded' ? '<div id="co-cycle"></div>' : ''}
  <div class="co-progress-strip">
   <div><b id="co-answered">${live ? 'Ответов: ' + this.count() + ' из ' + r.tasks.length : 'Задание ' + (this.current + 1) + ' из ' + r.tasks.length}</b>
   ${progress(live ? this.count() : this.current + 1, r.tasks.length, live ? 'Введено ответов' : 'Просмотрено')}</div>
   ${live && r.expiresAt ? `<div class="co-time" id="co-time">${icon('clock', 18)}<span role="timer" aria-label="Осталось времени" id="co-timer">${duration(this.expiry - Date.now())}</span></div>` : ''}
   ${live ? button('confirm', 'Сдать работу', 'btn primary') : t && r.pending ? button('pending', 'К проверке', 'btn soft') : !t ? link(r.courseId + '/skills', 'К навыкам ' + icon('arrow', 15), 'btn soft') : link(r.courseId + '/runs', 'Журнал ' + icon('arrow', 15), 'btn soft')}
  </div>
  <div class="co-run-wrap">
   <aside class="co-navigator co-panel co-inset">
    <div class="co-line"><h3>Задания</h3>${live ? button('blank', 'К пропуску', 'textbtn') : !t ? button('wrong', 'К ошибке', 'textbtn') : ''}</div>
    <div class="co-numbers" role="group" aria-label="Перейти к номеру" id="co-numbers">${this.renderMarks()}</div>
    <div class="co-legend">${live ? 'Синий цвет означает, что есть ответ. Точка отмечает закладку в этой вкладке.' : t ? 'Зелёный: полный балл. Оранжевый: не все баллы. Точка: правки ещё не сохранены.' : 'Зелёный: полный балл. Оранжевый: не все баллы. Пунктир: ждёт проверки.'}</div>
    ${live && r.dueAt ? `<small class="co-due-note">Срок сдачи: ${when(r.dueAt)}. После срока можно сдать с опозданием.</small>` : ''}
    ${r.set.instructions ? `<details><summary>Инструкция</summary>${rich(r.set.instructions)}</details>` : ''}
   </aside>
   <div><div id="co-problem" class="co-panel co-inset co-problem" tabindex="-1">${this.problem()}</div>
    <div id="co-attempt-error" class="co-attempt-error" role="alert"></div>
    ${live ? `<div class="co-line co-save-actions">
     ${button('save', 'Сохранить сейчас', 'textbtn')}${link(r.courseId + '/runs', 'Выйти из работы ' + icon('arrow', 15))}</div>` : ''}
   </div>
  </div>`;
        if (r.status === 'graded')
            void mountCycle(this.root, this.env, r, this.signal, () => this.edits.size > 0 || !!this.action);
        this.tick();
    }
    resultHeader() {
        const r = this.run, waiting = r.status === 'pending', t = this.teacher;
        const badge = waiting ? pill('На проверке', 'amber') : pill('Проверено', 'teal');
        const message = waiting ? (t ? 'Осталось проверить: ' + r.pending + '.' : 'Нужно дождаться проверки письменных решений. Их осталось: ' + r.pending + '.') :
            r.released ? 'Разбор доступен ' + (t ? 'ученику.' : 'под каждым заданием.') :
                t ? 'Ученик видит баллы. Решения пока скрыты.' : 'Баллы уже выставлены. Преподаватель откроет разбор отдельно.';
        const skipped = r.taskCount - r.answered;
        const noMarks = waiting && Object.values(r.grades).every(g => g.points === null);
        const recovery = Object.entries(this.copies);
        return `<section class="co-panel co-inset co-result">
    <div class="co-points"><strong>${noMarks ? '…' : r.score} <span>/ ${r.possible}</span></strong><small>${noMarks ? 'баллов пока нет' : waiting ? 'пока начислено' : r.kind === 'mock' ? 'первичные баллы' : 'баллы за работу'}</small></div>
    <div class="co-result-meta"><div class="co-chips">${badge}${r.timedOut ? pill('Время истекло', 'amber') : ''}${r.late ? pill('Позже срока', 'amber') : ''}</div>
    <p>${message}</p><small>${when(r.submittedAt)} · Ответов: ${r.answered} из ${r.taskCount}${skipped ? ' · Пропущено: ' + skipped : ''}</small>
    ${r.receipt ? `<details class="co-receipt"><summary>Квитанция</summary><code>${esc(r.receipt)}</code></details>` : ''}
    </div>
    ${t && !waiting && !r.released ? button('release', 'Открыть разбор', 'btn primary') : !t && r.drillTaskId ? link(r.courseId + '/practice/' + (this.task.skillIds[0] || ''), 'Ещё задача', 'btn primary') : ''}
    ${r.breakdown?.length ? `<div class="co-breakdown"><div>${r.breakdown.map(b => `<span>${esc(b.title)}<strong>${b.score} / ${b.possible}</strong>${b.pending ? '<small>На проверке: ' + b.pending + '</small>' : ''}</span>`).join('')}</div>
    <small>Первичные баллы за этот вариант. Это не официальная отметка за экзамен.</small></div>` : ''}
    ${this.checkOverview()}${recovery.length ? `<details class="co-recovery"><summary>Ответы, которые не попали в работу</summary><p>Скопируй сейчас: эти изменения остались только во вкладке.</p>${recovery.map(([id, text]) => '<b>№ ' + (r.tasks.findIndex(p => p.id === id) + 1) + '</b><pre>' + esc(text) + '</pre>').join('')}</details>` : ''}
   </section>`;
    }
    problem() {
        const q = this.task, r = this.run, live = this.active, assist = r.hints[q.id];
        const flag = this.flags.has(q.id), photo = r.photos[q.id];
        return `<div class="co-line co-prompt-top"><div class="co-chips"><strong>№ ${this.current + 1}</strong>
   ${q.position ? pill('КИМ № ' + q.position, 'sky') : ''}${!this.timed ? pill(levels[q.difficulty]) : ''}${pill(numMarks(q.points))}${q.type === 'written' ? pill('Письменно', 'amber') : ''}
   </div>${live ? button('flag', icon('bookmark', 16) + '<span>' + (flag ? 'Отмечено' : 'Отложить') + '</span>', 'textbtn co-flag', 'aria-label="Пометить для проверки" aria-pressed="' + flag + '"') : ''}</div>
  <div class="co-question">${rich(q.prompt)}${figure(q.figure)}</div>
  ${assist ? `<div class="co-assist">${icon('idea', 19)}<div><b>Подсказка открыта</b>${rich(assist)}</div></div>` : live && q.hasHint ? button('hint', icon('idea', 16) + ' Нужна подсказка', 'textbtn co-want-hint') : ''}
  ${live ? this.entry(q, photo) : this.evaluation(q, photo)}
  <div class="co-move">${button('jump:' + (this.current - 1), icon('back', 15) + ' Назад', 'btn', !this.current ? 'disabled' : '')}
  ${this.current + 1 < r.tasks.length ? button('jump:' + (this.current + 1), 'Дальше ' + icon('arrow', 16), 'btn ' + (live ? 'primary' : 'soft')) : live ? button('confirm', 'Сдать работу', 'btn primary') : link(r.courseId + '/runs', this.teacher ? 'К журналу' : 'Все результаты', 'btn soft')}</div>`;
    }
    entry(q, photo) {
        const text = esc(this.answers[q.id] || ''), written = q.type === 'written';
        const warning = formatWarning(q, this.answers[q.id] || '', this.timed);
        const help = written ? 'Запиши ход решения или прикрепи фото. Проверит преподаватель.' :
            q.type === 'digits' ? 'Только цифры подряд, без пробелов.' : q.type === 'numeric' ? 'Без единиц измерения. Десятичный разделитель: запятая или точка.' + (!this.timed ? ' Можно ввести дробь, например 2/5.' : '') : 'Введи краткий ответ, как указано в условии.';
        return `<div class="co-answer"><label for="co-response">${written ? 'Решение' : 'Ответ'}</label>
   <div class="co-response">${written ? `<textarea id="co-response" maxlength="12000" rows="7" placeholder="Напиши решение по шагам…" autocomplete="off" aria-describedby="co-answer-help">${text}</textarea>` :
            `<input id="co-response" maxlength="256" type="text" inputmode="${q.type === 'digits' ? 'numeric' : q.type === 'numeric' ? 'decimal' : 'text'}" enterkeyhint="${this.current === this.run.tasks.length - 1 ? 'done' : 'next'}" value="${text}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="co-answer-help co-format">${specialKeys(q, this.timed)}`}</div>
    <small id="co-answer-help">${help}</small><small id="co-format" role="status">${esc(warning)}</small>
    ${this.run.kind === 'diagnostic' ? `<label class="co-confidence">Уверенность · по желанию
     <select id="co-confidence"><option value="">Не отмечено</option>${Object.keys(confidence).map(key => `<option value="${key}" ${this.self[q.id] === key ? 'selected' : ''}>${describeConfidence(key)}</option>`).join('')}</select>
     <small>Для разбора с преподавателем, не влияет на баллы.</small></label>` : ''}
    ${written ? this.photoShelf(q, photo, true) : ''}
   </div>`;
    }
    photosFor(task, first) {
        return this.run.photoPages?.[task] || (first ? [{ id: first, page: 1 }] : []);
    }
    photoShelf(q, first, editing) {
        const pages = this.photosFor(q.id, first), next = [1, 2, 3, 4].find(n => !pages.some(p => p.page === n));
        if (!editing && !pages.length)
            return '';
        return `<section class="co-photo co-photo-pages" aria-label="Страницы решения"><b>Фото решения ${pages.length ? '· ' + pages.length + ' из 4' : ''}</b>
  <div class="co-photo-grid">${pages.map(p => `<figure><figcaption>Страница ${p.page}</figcaption>${preview('/api/courses/photos/' + p.id)}
   ${editing ? `<div class="actions">${button('choose-photo:' + p.page, 'Заменить', 'textbtn')}${button('rotate-photo:' + p.page, 'Повернуть', 'textbtn')}${button('remove-photo:' + p.page, 'Удалить', 'textbtn')}</div>` : ''}</figure>`).join('')}</div>
  ${editing ? `<div class="actions">${next ? button('choose-photo:' + next, icon('image', 17) + (pages.length ? ' Добавить страницу' : ' Добавить фото'), 'btn soft') + button('camera-photo:' + next, 'Снять камерой', 'textbtn co-camera-button') : '<small>Четыре страницы. Если нужно, замени или удали снимок.</small>'}</div>
  <small>JPG, PNG или WebP, до 10 МБ на страницу. Снимки сжимаются при сохранении; их можно повернуть.</small>
  <input type="file" id="co-photo" hidden accept="image/jpeg,image/png,image/webp" aria-label="Фотография решения">
  <input type="file" id="co-camera" hidden accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Съёмка решения">` :
            this.teacher ? `<a class="btn soft" download="solution.pdf" href="/api/courses/runs/${esc(this.run.id)}/pdf/${esc(q.id)}">Скачать страницы в PDF</a>` : ''}
  </section>`;
    }
    evaluation(q, photo) {
        const r = this.run, g = r.grades[q.id], response = r.answers[q.id], mark = g?.points, t = this.teacher;
        const comments = g?.feedback?.trim(), written = q.type === 'written' && !g?.automatic;
        const chip = mark == null ? pill('На проверке', 'amber') : pill(mark + ' из ' + q.points, mark === q.points ? 'teal' : 'amber');
        const feedback = comments ? `<div class="co-feedback"><b>${g.automatic ? 'Автопроверка' : 'Комментарий преподавателя'}</b><p>${esc(comments)}</p></div>` : '';
        const sid = q.skillIds?.[0], history = this.history.filter(x => x.marks[q.id]);
        let area = '';
        if (t && written) {
            const memo = this.edits.get(q.id) || { points: mark == null ? '' : String(mark), feedback: comments || '' };
            area = `<div class="co-grade">
    <h3>Проверка решения</h3>${q.rubric?.length ? rubric(q) : ''}
    <fieldset><legend>Баллы</legend><div class="co-rating">${Array.from({ length: q.points + 1 }, (_, i) => `<label><input type="radio" name="co-grade" value="${i}" ${memo.points === String(i) ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div></fieldset>
    <label>Комментарий к решению<textarea id="co-feedback" rows="3" maxlength="3000" placeholder="Какой шаг помог бы ученику?" autocomplete="off">${esc(memo.feedback)}</textarea></label>
    <small>При неполном балле оставь комментарий не короче трёх символов. Сохранённая оценка сразу появится у ученика.</small>
    <div class="actions">${button('mark', 'Сохранить оценку', 'btn primary')}${button('save-all', 'Сохранить правки', 'btn soft', this.edits.size > 1 ? '' : 'hidden')}</div>
    <small id="co-edits-count">${this.edits.size ? 'Изменено оценок: ' + this.edits.size + '. Сохрани, прежде чем выйти.' : ''}</small>
   </div>`;
        }
        return `<div class="co-response-result">
   <div class="co-line"><b>${t ? 'Ответ ученика' : 'Мой ответ'}</b>${chip}</div>
   ${response?.trim() ? `<div class="co-response-text">${esc(response)}</div>` : !photo ? '<small>Ответа нет.</small>' : ''}
   ${this.photoShelf(q, photo, false)}${r.kind === 'diagnostic' ? '<small>Уверенность: ' + esc(describeConfidence(this.self[q.id])) + '</small>' : ''}${feedback}
   ${(t || r.released) && (q.solution || q.answers?.length) ? `<details class="co-key-details" ${!t && mark != null && mark < q.points ? 'open' : ''}><summary>${t ? 'Ключ и разбор' : 'Показать разбор'}</summary>${keyForProblem(q, !t)}</details>` : ''}
   ${area}${history.length ? `<details class="co-grade-log"><summary>История проверки</summary>${history.map(e => '<p><b>' + when(e.markedAt) + ' · ' + numMarks(e.marks[q.id].points) + '</b><br>' + esc(e.marks[q.id].feedback) + '</p>').join('')}</details>` : ''}
   ${sid && r.released ? link(r.courseId + '/skills/' + sid + (t ? '/' + r.studentId : ''), icon('tree', 17) + ' Связанный навык') : ''}
  </div>`;
    }
    updateNumbers() {
        const nodes = this.el('numbers');
        if (nodes)
            nodes.innerHTML = this.renderMarks();
        const bar = this.root.querySelector('.co-progress-strip progress');
        if (bar)
            bar.value = this.active ? this.count() : this.current + 1;
        fill('answered', (this.active ? 'Ответов: ' + this.count() : 'Задание ' + (this.current + 1)) + ' из ' + this.run.tasks.length);
    }
    jump(n, keyboard = false) {
        if (!(n >= 0 && n < this.run.tasks.length) || !this.alive)
            return;
        this.current = n;
        this.updateNumbers();
        const problem = this.el('problem');
        if (!problem)
            return;
        problem.innerHTML = this.problem();
        const focus = keyboard ? this.el('response') || problem : problem;
        focus.focus({ preventScroll: true });
        if (!this.hasConflict && !this.unsentPhoto)
            this.clearError();
        if (problem.getBoundingClientRect().top < 40 || innerWidth < 760)
            problem.scrollIntoView({ block: 'start' });
        if (this.dirty)
            this.scheduleSave(40);
    }
    loop(find, message) {
        const list = this.run.tasks;
        for (let n = 1; n <= list.length; n++) {
            const index = (this.current + n) % list.length;
            if (find(list[index])) {
                this.jump(index);
                return;
            }
        }
        this.env.note(message);
    }
    updateEdit() {
        const task = this.task, g = this.run.grades[task.id];
        const points = this.root.querySelector('[name=co-grade]:checked')?.value ?? '';
        const feedback = this.el('feedback')?.value || '';
        if (points === String(g?.points ?? '') && feedback === (g?.feedback ?? ''))
            this.edits.delete(task.id);
        else
            this.edits.set(task.id, { points, feedback });
        this.updateNumbers();
        const save = this.root.querySelector('[data-co="attempt:save-all"]');
        if (save)
            save.hidden = this.edits.size <= 1;
        fill('edits-count', this.edits.size ? 'Изменено оценок: ' + this.edits.size + '. Сохрани, прежде чем выйти.' : '');
    }
    onEdit(el) {
        if (this.teacher && (el.name === 'co-grade' || el.id === 'co-feedback')) {
            this.updateEdit();
            return;
        }
        if (!this.active || !['co-response', 'co-confidence'].includes(el.id) || this.frozen || this.closing)
            return;
        const before = this.hasAnswer(this.task);
        if (el.id === 'co-confidence')
            this.self[this.task.id] = el.value;
        else {
            this.answers[this.task.id] = el.value;
            fill('format', formatWarning(this.task, el.value, this.timed));
            if (before !== this.hasAnswer(this.task))
                this.updateNumbers();
        }
        this.dirty = true;
        if (!this.hasConflict)
            fill('saved', 'Есть изменения');
        this.scheduleSave(this.expiry && this.expiry - Date.now() < 15000 ? 100 : 500);
    }
    command(cmd, arg) {
        if (!this.alive)
            return;
        if (['mark', 'save-all', 'publish', 'merge'].includes(cmd) && !cycleCanLeave(this.root))
            return;
        if (cmd === 'reload') {
            this.env.go('courses/' + this.paper + '/' + this.task.id, true);
            return;
        }
        if (cmd === 'jump') {
            if (!this.closing && !this.frozen)
                this.jump(Number(arg));
            return;
        }
        if (cmd === 'pending') {
            this.loop(p => this.run.grades[p.id]?.points == null, 'Все решения проверены.');
            return;
        }
        if (cmd === 'wrong') {
            this.loop(p => { const x = this.run.grades[p.id]; return !!x && x.points != null && x.points < p.points; }, 'Ошибок в проверенных заданиях нет.');
            return;
        }
        if (cmd === 'compare') {
            void this.resolveConflict();
            return;
        }
        if (cmd === 'discard') {
            if ((this.edits.size || this.dirty || this.unsentPhoto) && !window.confirm('Открыть сохранённую версию? Изменения в этой вкладке будут потеряны.'))
                return;
            this.env.close();
            this.edits.clear();
            this.dirty = false;
            this.unsentPhoto = undefined;
            this.env.go('courses/' + this.paper + '/' + this.task.id, true);
            return;
        }
        if (cmd === 'dismiss') {
            this.env.close();
            return;
        }
        if (cmd === 'merge') {
            this.env.close();
            void this.merge();
            return;
        }
        if (this.teacher) {
            if (cmd === 'mark' || cmd === 'save-all')
                void this.review(cmd === 'save-all');
            if (cmd === 'release' && !this.edits.size && !this.run.released)
                this.modal('Открыть решения?', tip('Разбор станет доступен этому ученику. Отменить публикацию уже нельзя.', 'amber'), button('publish', 'Открыть разбор', 'btn primary'));
            else if (cmd === 'release' && this.edits.size)
                this.error('Сначала сохрани изменённые оценки.');
            if (cmd === 'publish') {
                this.env.close();
                void this.review(true, true);
            }
            return;
        }
        if (!this.active || this.frozen || this.closing)
            return;
        if (this.transferring && ['choose-photo', 'camera-photo', 'retry-photo', 'cancel-photo', 'remove-photo', 'rotate-photo', 'confirm', 'submit'].includes(cmd)) {
            this.env.note('Дождись завершения загрузки снимка.');
            return;
        }
        const q = this.task;
        switch (cmd) {
            case 'choose-photo':
            case 'camera-photo':
                if (this.unsentPhoto)
                    this.photoWarning();
                else {
                    this.selectedPhotoPage = Number(arg) || 1;
                    this.el(cmd === 'camera-photo' ? 'camera' : 'photo')?.click();
                }
                break;
            case 'retry-photo':
                if (this.unsentPhoto)
                    void this.photo(this.unsentPhoto.file, this.unsentPhoto.task, this.unsentPhoto.page, this.unsentPhoto.rotate);
                break;
            case 'cancel-photo':
                this.unsentPhoto = undefined;
                this.clearError();
                fill('saved', this.dirty ? 'Есть изменения' : 'Сохранено на сервере');
                break;
            case 'rotate-photo':
                if (!this.unsentPhoto)
                    void this.photo(undefined, q.id, Number(arg) || 1, true);
                else
                    this.photoWarning();
                break;
            case 'remove-photo':
                if (this.unsentPhoto)
                    this.photoWarning();
                else if (window.confirm('Удалить этот снимок?'))
                    void this.photo(undefined, q.id, Number(arg) || 1);
                break;
            case 'save':
                void this.save(true);
                break;
            case 'flag': {
                const label = this.root.querySelector('.co-flag');
                if (this.flags.has(q.id))
                    this.flags.delete(q.id);
                else
                    this.flags.add(q.id);
                if (label) {
                    label.setAttribute('aria-pressed', String(this.flags.has(q.id)));
                    label.innerHTML = icon('bookmark', 16) + '<span>' + (this.flags.has(q.id) ? 'Отмечено' : 'Отложить') + '</span>';
                }
                this.updateNumbers();
                break;
            }
            case 'hint':
                this.modal('Открыть подсказку?', tip('Это решение не будет считаться самостоятельным. Подсказка останется в работе.', 'amber'), button('reveal:' + q.id, 'Показать подсказку', 'btn primary'));
                break;
            case 'reveal':
                this.env.close();
                if (q.id === arg)
                    void this.hint(q);
                break;
            case 'minus':
            case 'comma':
            case 'slash': {
                const input = this.el('response');
                if (!input || q.type !== 'numeric')
                    break;
                input.focus();
                if (cmd === 'minus') {
                    if (input.value.startsWith('-'))
                        input.value = input.value.slice(1);
                    else if (input.value.length < 256)
                        input.value = '-' + input.value;
                }
                else if (input.value.length < 256)
                    input.setRangeText(cmd === 'comma' ? ',' : '/', input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length, 'end');
                this.onEdit(input);
                break;
            }
            case 'confirm':
                this.confirmSubmit();
                break;
            case 'submit':
                this.env.close();
                void this.submit();
                break;
            case 'blank':
                this.loop(p => !this.hasAnswer(p), 'Ответ есть в каждом задании.');
                break;
            case 'fix':
                this.env.close();
                this.jump(Number(arg));
                break;
        }
    }
    modal(title, html, actions) {
        this.env.popup(`<section class="co-modal" id="co-modal"><h2 id="modal-title">${esc(title)}</h2>${html}<div class="actions">${actions}${button('dismiss', 'Вернуться', 'btn')}</div></section>`);
    }
    confirmSubmit() {
        if (!this.active || this.closing || this.frozen)
            return;
        if (this.hasConflict) {
            void this.resolveConflict();
            return;
        }
        if (this.transferring) {
            this.env.note('Дождись завершения загрузки снимка.');
            return;
        }
        if (this.unsentPhoto) {
            this.photoWarning();
            return;
        }
        const invalid = this.run.tasks.filter(p => formatWarning(p, this.answers[p.id] || '', this.timed));
        const diff = this.run.tasks.filter(p => !this.hasAnswer(p));
        const unanswered = (q) => this.run.tasks.indexOf(q) + 1;
        const flag = this.run.tasks.filter(q => this.flags.has(q.id));
        const ask = invalid[0] || diff[0] || flag[0];
        const allow = this.timed || this.count() > 0;
        this.modal('Сдать работу?', `<p>Заполнено: <b>${this.count()} из ${this.run.tasks.length}</b>.</p>
  ${invalid.length ? tip('Проверь формат ответа: № ' + invalid.map(unanswered).join(', ') + '. В таком виде система их не засчитает.', 'amber') : ''}
  ${diff.length ? tip('Без ответа: № ' + diff.map(unanswered).join(', ') + '. За пропуски будет 0 баллов.', 'amber') : ''}
  ${flag.length ? '<p>Отмечены для проверки: № ' + flag.map(unanswered).join(', ') + '.</p>' : ''}
  <p>${!allow ? 'Для сдачи нужен хотя бы один ответ или снимок.' : this.timed ? 'После отправки изменить ответы или сделать вторую попытку не получится.' : 'После отправки эту попытку изменить нельзя.'}</p>`, (allow ? button('submit', 'Отправить', 'btn primary') : '') + (ask ? button('fix:' + (unanswered(ask) - 1), 'К № ' + unanswered(ask), 'btn soft') : ''));
    }
    clearError() { const box = this.el('attempt-error'); if (box)
        box.innerHTML = ''; }
    error(message, actions = '') {
        if (!this.alive)
            return;
        const box = this.el('attempt-error');
        if (box) {
            box.innerHTML = tip(esc(message), 'amber') + (actions ? '<div class="actions">' + actions + '</div>' : '');
            if (box.getBoundingClientRect().top > innerHeight - 90)
                this.env.note(message);
        }
        if (this.active)
            fill('saved', this.dirty ? 'Не сохранено' : 'Нужна проверка');
    }
    resetClock() {
        clearInterval(this.clock);
        if (!this.active || !this.run.expiresAt)
            return;
        this.expiry = Date.now() + Date.parse(this.run.expiresAt) - Date.parse(this.run.serverNow);
        this.clock = window.setInterval(() => this.tick(), 500);
    }
    tick() {
        if (!this.active || !this.expiry || !this.alive)
            return;
        const left = this.expiry - Date.now();
        fill('timer', duration(left));
        this.el('time')?.classList.toggle('co-ending', left < 300000);
        if (left > 0)
            return;
        this.frozen = true;
        this.lock(true);
        if (this.action || this.afterExpiry > Date.now())
            return;
        this.afterExpiry = Date.now() + 5000;
        if (document.getElementById('co-modal')?.closest('dialog[open]'))
            this.env.close();
        clearTimeout(this.saveDelay);
        fill('saved', 'Получаем результат…');
        void this.perform(async () => {
            const fresh = await this.env.api(this.url);
            this.accept(fresh);
            if (this.active) {
                this.frozen = false;
                this.lock(false);
                this.afterExpiry = 0;
            }
        });
    }
    lock(on) {
        for (const el of this.root.querySelectorAll('#co-response,#co-confidence,#co-photo,#co-camera,[data-co="attempt:confirm"],[data-co="attempt:hint"],[data-co^="attempt:choose-photo"],[data-co^="attempt:camera-photo"],[data-co^="attempt:remove-photo"],[data-co^="attempt:rotate-photo"],[data-co="attempt:save"]'))
            el.disabled = on;
    }
    accept(next) {
        if (!this.alive)
            return;
        const submitted = this.active && next.status !== 'active';
        if (submitted && next.timedOut) {
            const missed = this.run.tasks.filter(p => this.answers[p.id] !== undefined && this.answers[p.id] !== next.answers[p.id]);
            for (const p of missed)
                this.copies[p.id] = this.answers[p.id];
        }
        this.run = next;
        this.resetClock();
        this.clearError();
        this.hasConflict = false;
        this.badLink = false;
        if (submitted) {
            this.unsentPhoto = undefined;
            this.answers = { ...next.answers };
            this.self = { ...next.selfCheck };
            this.dirty = false;
            this.closing = false;
            this.frozen = false;
            clearTimeout(this.saveDelay);
            if (document.getElementById('co-modal')?.closest('dialog[open]'))
                this.env.close();
            this.current = Math.max(0, next.tasks.findIndex(p => next.grades[p.id]?.points !== p.points));
            this.draw();
            window.scrollTo(0, 0);
        }
        else if (this.active) {
            this.dirty = Object.keys(this.localAnswers()).length !== 0 || Object.keys(this.localChecks()).length !== 0;
            fill('saved', this.dirty ? 'Есть изменения' : 'Сохранено на сервере');
        }
    }
    /** Every mutating request waits for the preceding version to arrive. An
     * answer typed during the request is kept in memory and saved on the next
     * pass, rather than replaced by the older response. */
    async perform(work) {
        while (this.action)
            await this.action;
        if (!this.alive)
            return false;
        const attempt = async () => {
            try {
                await work();
                return true;
            }
            catch (e) {
                if (!this.alive)
                    return false;
                this.hasConflict = status(e) === 409;
                this.badLink = [401, 403, 404].includes(status(e));
                const message = this.frozen ? 'Время вышло. Сервер проверит последние сохранённые ответы. Попробуем получить результат ещё раз.' : err(e);
                const recovery = this.hasConflict ? button('compare', 'Сверить изменения', 'btn soft') :
                    this.badLink ? button('discard', 'Открыть заново', 'btn soft') : this.active && !this.frozen ? button('save', 'Повторить сохранение', 'btn soft') : '';
                this.error(message, recovery);
                return false;
            }
        };
        this.action = attempt();
        const result = await this.action;
        this.action = undefined;
        return result;
    }
    scheduleSave(delay) {
        clearTimeout(this.saveDelay);
        if (this.hasConflict || this.badLink || this.frozen || this.closing || !this.active)
            return;
        this.saveDelay = window.setTimeout(() => void this.save(), delay);
    }
    async save(manual = false) {
        clearTimeout(this.saveDelay);
        return this.perform(async () => {
            if (!this.active || this.frozen || this.closing || this.hasConflict || this.badLink)
                return;
            if (this.dirty) {
                fill('saved', 'Сохраняем…');
                const before = { ...this.answers }, selfCheck = { ...this.self };
                const next = await this.env.api(this.url + '/draft', 'POST', { version: this.run.version, answers: before, selfCheck });
                if (!this.alive)
                    return;
                for (const id of Object.keys(before))
                    if (this.answers[id] === before[id] && !next.answers[id] && !before[id])
                        delete this.answers[id];
                for (const id of Object.keys(selfCheck))
                    if (this.self[id] === selfCheck[id] && !next.selfCheck?.[id] && !selfCheck[id])
                        delete this.self[id];
                this.accept(next);
                if (this.dirty)
                    this.scheduleSave(120);
            }
            if (this.unsentPhoto)
                this.photoWarning();
            else if (manual && this.alive && this.active)
                this.env.note('Ответы сохранены на сервере');
        });
    }
    async hint(q) {
        if (this.hasConflict) {
            await this.resolveConflict();
            return;
        }
        await this.perform(async () => {
            if (!this.active || this.closing || this.frozen)
                return;
            const next = await this.env.api(this.url + '/hint', 'POST', { version: this.run.version, taskId: q.id });
            if (!this.alive)
                return;
            this.accept(next);
            if (this.active && q.id === this.task.id)
                this.jump(this.current);
            if (this.unsentPhoto)
                this.photoWarning();
        });
    }
    photoWarning() {
        if (!this.unsentPhoto)
            return;
        const n = this.run.tasks.findIndex(p => p.id === this.unsentPhoto?.task) + 1;
        this.error('Задание № ' + n + '. ' + (this.unsentPhoto.rotate ? 'Поворот' : this.unsentPhoto.file ? 'Загрузка' : 'Удаление') + ' фото не подтверждено. Повтори или отмени изменение снимка.', button('retry-photo', 'Повторить', 'btn primary') + button('cancel-photo', 'Отменить', 'btn'));
        fill('saved', 'Фото не сохранено');
        this.el('attempt-error')?.scrollIntoView({ block: 'nearest' });
    }
    async photo(file, task = this.task.id, page = 1, rotate = false) {
        if (this.hasConflict) {
            await this.resolveConflict();
            return;
        }
        if (file && (file.size > 10 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) {
            this.error('Выбери одно изображение JPG, PNG или WebP не больше 10 МБ.');
            return;
        }
        const success = await this.perform(async () => {
            if (!this.active || this.closing || this.frozen)
                return;
            this.unsentPhoto = { task, file, page, rotate };
            this.transferring = true;
            fill('saved', rotate ? 'Поворачиваем фото…' : file ? 'Загружаем фото…' : 'Удаляем фото…');
            let body;
            if (file) {
                body = new FormData();
                body.append('photo', file);
            }
            const next = await this.env.api(this.url + '/photo/' + task + '?version=' + this.run.version + (page > 1 ? '&page=' + page : ''), rotate ? 'PATCH' : file ? 'POST' : 'DELETE', body);
            if (!this.alive)
                return;
            this.unsentPhoto = undefined;
            this.accept(next);
            if (this.active) {
                if (task === this.task.id)
                    this.jump(this.current);
                else
                    this.updateNumbers();
                this.env.note(rotate ? 'Фото повёрнуто' : file ? 'Страница сохранена' : 'Страница удалена');
            }
        });
        this.transferring = false;
        if (!success && this.alive && this.active && !this.hasConflict && !this.badLink && !this.frozen)
            this.photoWarning();
    }
    async submit() {
        if (this.hasConflict || this.closing || this.frozen || !this.active)
            return;
        clearTimeout(this.saveDelay);
        this.closing = true;
        this.lock(true);
        await this.perform(async () => {
            if (!this.active || this.hasConflict || this.frozen)
                return;
            fill('saved', 'Отправляем…');
            const next = await this.env.api(this.url + '/submit', 'POST', { version: this.run.version, answers: { ...this.answers }, selfCheck: { ...this.self } });
            if (!this.alive)
                return;
            this.accept(next);
            this.env.note(next.timedOut ? 'Время вышло. Ответы приняты.' : 'Работа принята');
        });
        this.closing = false;
        if (this.active && this.alive && !this.frozen)
            this.lock(false);
    }
    async review(all, release = false) {
        if (this.hasConflict) {
            await this.resolveConflict();
            return;
        }
        if (this.action)
            return;
        const targets = release ? [] : all ? [...this.edits.keys()] : [this.task.id];
        const grades = {};
        for (const id of targets) {
            const e = this.edits.get(id), prior = this.run.grades[id], points = e?.points ?? String(prior.points ?? ''), feedback = (e?.feedback ?? prior.feedback ?? '').trim();
            const index = this.run.tasks.findIndex(p => p.id === id);
            if (points === '' || (+points < this.run.tasks[index].points && feedback.length < 3)) {
                this.jump(index);
                this.error(points === '' ? 'Выбери балл по критериям.' : 'Добавь короткий комментарий: за что сняты баллы?');
                return;
            }
            grades[id] = { points: Number(points), feedback };
        }
        const old = new Map(this.edits);
        const oldId = this.task.id, previousVersion = this.run.version;
        await this.perform(async () => {
            const next = await this.env.api(this.url + '/review', 'POST', { version: previousVersion, grades, release });
            if (!this.alive)
                return;
            if (next.version !== previousVersion)
                this.history.push({ marks: grades, version: next.version, markedAt: new Date().toISOString(), released: next.released });
            for (const id of targets)
                if (old.get(id) === this.edits.get(id))
                    this.edits.delete(id);
            this.accept(next);
            if (next.pending && this.task.id === oldId && !this.edits.size)
                this.current = Math.max(0, next.tasks.findIndex(q => next.grades[q.id]?.points == null));
            this.draw();
            this.env.note(release ? 'Разбор открыт ученику' : 'Оценка сохранена');
            if (!release && !this.edits.size)
                this.el('problem')?.scrollIntoView({ block: 'start' });
        });
    }
    async resolveConflict() {
        await this.perform(async () => {
            const other = await this.env.api(this.url);
            if (!this.alive)
                return;
            const numbers = this.run.tasks.map((q, i) => {
                const edit = this.edits.get(q.id), mark = other.grades[q.id];
                const change = !this.teacher ? this.answers[q.id] !== undefined && this.answers[q.id] !== this.run.answers[q.id] || this.self[q.id] !== undefined && this.self[q.id] !== this.run.selfCheck?.[q.id] : !!edit;
                if (!change)
                    return '';
                const mine = edit ? edit.points + ': ' + edit.feedback : (this.answers[q.id] || 'Пусто') + (this.run.kind === 'diagnostic' ? ' · ' + describeConfidence(this.self[q.id]) : '');
                const server = edit ? (mark?.points ?? '—') + ': ' + (mark?.feedback || '') : (other.answers[q.id] || 'Пусто') + (this.run.kind === 'diagnostic' ? ' · ' + describeConfidence(other.selfCheck?.[q.id] || '') : '');
                return `<div class="co-diff"><b>№ ${i + 1}</b><p>Здесь</p><pre>${esc(mine || 'Пусто')}</pre><p>На сервере</p><pre>${esc(server || 'Пусто')}</pre></div>`;
            }).join('');
            const label = this.teacher ? 'Оставить мои правки' : 'Перенести мои ответы';
            this.recent = other;
            this.modal('Работа изменилась', tip('Сравни две версии. Можно взять серверную копию целиком или перенести только свои правки. Снимки не переносятся.', 'amber') + numbers, (this.teacher || other.status === 'active' ? button('merge', label, 'btn primary') : '') + button('discard', 'Загрузить с сервера', 'btn'));
        });
    }
    recent;
    async merge() {
        if (!this.recent)
            return;
        const changed = this.localAnswers(), check = this.localChecks();
        this.self = { ...this.recent.selfCheck, ...check };
        this.answers = { ...this.recent.answers, ...changed };
        this.accept(this.recent);
        this.recent = undefined;
        this.draw();
        if (this.active && this.dirty)
            await this.save();
        if (this.unsentPhoto)
            this.photoWarning();
    }
    async leave() {
        clearTimeout(this.saveDelay);
        while (this.action)
            await this.action;
        if (!this.alive)
            return true;
        if (!cycleCanLeave(this.root))
            return false;
        if (this.teacher && this.edits.size)
            return window.confirm('Остались несохранённые оценки. Выйти без сохранения?');
        if (this.active && this.dirty && !this.hasConflict && !this.frozen && !this.badLink)
            await this.save();
        if (this.dirty || this.unsentPhoto) {
            const allowed = window.confirm('Часть ответов не сохранилась. Оставить их в этой вкладке и попробовать ещё раз можно, нажав «Отмена». Выйти без сохранения?');
            if (!allowed && this.hasConflict)
                this.el('attempt-error')?.scrollIntoView({ block: 'nearest' });
            return allowed;
        }
        return true;
    }
}
