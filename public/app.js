import { reviewQueue } from './course-desk.js';
import { identityRoute, claimScreen, otherSession, changedSession, watchSession, inDemo } from './identity.js';
import { mountCourses, allowCourseExit, unmountCourses, bridgeCourses } from './courses.js';
import { sectionPage, bindSection } from './lab-section.js';
import { setTheme, syncTheme } from './theme.js';
import { labPage, bindLab } from './lab-next.js';
import { graphExample } from './hub.js';
import * as hub from './hub.js';
import * as room from './classroom.js';
import * as studio from './studio.js';
import * as ui from './ui.js';
import { fresh, readDraft, writeDraft, eraseDraft, forgetMemory, sharedMode, isShared, nonempty, keyFor, uuid } from './drafts.js';
const $ = (s) => document.querySelector(s);
const root = $('#app'), modal = $('#dialog'), zoom = $('#zoom');
let home = null, detail = null, local = fresh(), stale = null, otherKey = '', draftKey = '', link = null;
let url = '', otherURL = '', busy = false, loading = false, sequence = 0, toastTimer = 0, received = '';
let page = '', sub = '', routeIntent = '';
const filters = new Map();
let budget = 15, savedWorks = new Set();
let confirmPayload = null;
const memos = new Map();
function clearAccount() { unmountCourses(true); clearTimeout(toastTimer); $('#toast').textContent = ''; $('#toast').classList.remove('visible'); received = ''; forgetMemory(); ui.clearPreferences(); filters.clear(); memos.clear(); budget = 15; confirmPayload = null; savedWorks.clear(); }
function inputValue(form) {
    const data = new FormData(form);
    if (detail?.type === 'matrix') {
        const c = data.getAll('cell').map(x => String(x).trim());
        return c.some(Boolean) ? JSON.stringify([c.slice(0, 2), c.slice(2)]) : '';
    }
    return String(data.get('answer') ?? '');
}
function memo(form, restore) {
    const key = form.dataset.key, question = form.querySelector('[name=question]'), reason = form.querySelector('[name=reason]');
    if (restore) {
        const prior = memos.get(key);
        if (prior) {
            question.value = prior.question;
            if (reason)
                reason.value = prior.reason;
        }
    }
    else
        memos.set(key, { question: question.value, reason: reason?.value || '' });
}
function filterRows() {
    const value = ($('#search')?.value || '').trim().toLowerCase(), state = $('#state')?.value;
    const format = $('#format')?.value;
    filters.set(page + '/' + sub, { query: $('#search')?.value || '', state: state || '', format: format || '' });
    let count = 0;
    for (const row of document.querySelectorAll('[data-search]')) {
        row.hidden = !row.dataset.search?.includes(value) || Boolean(state && !row.dataset.state?.split(' ').includes(state)) || Boolean(format && row.dataset.format !== format);
        if (!row.hidden)
            count++;
    }
    if ($('#no-results'))
        $('#no-results').hidden = !!count;
    if ($('#found'))
        $('#found').textContent = String(count);
}
class ApiError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
async function api(path, method = 'GET', body) {
    const data = body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body);
    const headers = { 'X-Theoremika': '1' };
    if (typeof data === 'string')
        headers['Content-Type'] = 'application/json';
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 90000);
    try {
        const r = await fetch('/api/' + path, { method, headers, body: data, credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
        const payload = await r.json();
        if (!r.ok)
            throw new ApiError(r.status, payload.message || 'Запрос не выполнен.');
        return payload;
    }
    finally {
        clearTimeout(timeout);
    }
}
function note(text) {
    const box = $('#toast');
    box.textContent = text;
    box.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { box.classList.remove('visible'); box.textContent = ''; }, 4200);
}
function report(text) {
    const box = $('dialog[open] #feedback') || $('#feedback');
    if (!box)
        return note(text);
    box.textContent = text;
    box.scrollIntoView({ block: 'nearest' });
}
function warn(err) {
    const text = err instanceof ApiError ? err.message : err instanceof TypeError && /fetch|network|load failed/i.test(err.message) ? 'Нет ответа сервера. Проверь интернет и повтори.' : 'Не удалось выполнить действие. Проверь поля и обнови страницу.';
    if (err instanceof ApiError && err.status === 401 && home) {
        report('Сессия истекла. Чтобы продолжить, войди снова.');
        if (!$('#relogin'))
            $('#content').insertAdjacentHTML('afterbegin', '<button id="relogin" type="button" class="btn" data-do="refresh">Войти снова</button>');
        return;
    }
    report(text);
}
function visibleFocus() {
    $('#content')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
}
function clearURLs() {
    for (const v of [url, otherURL])
        if (v)
            URL.revokeObjectURL(v);
    url = otherURL = '';
}
function popup(html, wide = false) {
    modal.className = wide ? 'wide' : '';
    modal.innerHTML = `<div class="modal"><div class="close-bar">${ui.button('close', ui.icon('close') + ' Закрыть', 'textbtn')}</div>${html}</div>`;
    syncTheme();
    modal.showModal();
}
function enlarge(src) {
    zoom.innerHTML = `<div class="zoom-frame"><div class="line"><strong id="zoom-title">Фото решения</strong><div class="actions">${ui.button('magnify', 'Крупнее')}${ui.button('close-zoom', ui.icon('close') + ' Закрыть')}</div></div><div class="photo-scroll" tabindex="0" aria-label="Увеличенное фото, прокрутка стрелками"><img src="${ui.esc(src)}" alt="Фото решения крупно"></div></div>`;
    zoom.showModal();
}
function go(hash, replace = false) {
    if (replace || location.hash === '#' + hash) {
        history.replaceState(null, '', '#' + hash);
        void render();
    }
    else
        location.hash = hash;
}
function orderedDraftKey(w) { return keyFor(home.user.id, w.version, w.latest); }
async function render() {
    if (busy) {
        routeIntent = location.hash;
        return;
    }
    const turn = ++sequence;
    loading = true;
    if (!await allowCourseExit() || turn !== sequence) {
        if (turn === sequence)
            loading = false;
        return;
    }
    unmountCourses();
    const [route = '', id = ''] = location.hash.slice(1).split('/');
    try {
        const data = await api('today');
        if (turn !== sequence)
            return;
        if (home && data.user.id !== home.user.id) {
            link = null;
            clearAccount();
        }
        home = data;
        if (route !== 'students' || link && !data.students.some(p => p.id === link?.student && p.state === 'waiting' && p.invite === link?.id))
            link = null;
        let html = '', next = null, nextDraft = fresh(), nextKey = '', old = null, oldKey = '';
        const t = data.user.role === 'teacher';
        if (identityRoute(route) && !inDemo())
            html = otherSession();
        else if (route === 'invite' && id)
            html = ui.invitation(data);
        else if (route === 'students' && t)
            html = ui.students(data, link);
        else if (route === 'issue' && t)
            html = ui.issue(data, id);
        else if (route === 'courses')
            html = '<div id="course-space" class="co-space" aria-busy="true"><div class="co-loading" role="status">Открываем курсы…</div></div>';
        else if (route === 'lab')
            html = labPage(data.user.id);
        else if (route === 'section')
            html = sectionPage(id);
        else if (route === 'schedule')
            html = hub.schedule(data, id);
        else if (route === 'lesson')
            html = room.lesson(data, id);
        else if (route === 'person' && t)
            html = room.pupil(data, id);
        else if (route === 'groups' && t)
            html = room.groups(data, id);
        else if (route === 'queue' && t)
            html = !id || id.startsWith('unified~') ? reviewQueue(data, id.split('~').slice(1).join('~') || 'all') : room.queue(data, id);
        else if (route === 'studio' && t)
            html = studio.studio(data);
        else if (route === 'import' && t)
            html = studio.importScreen();
        else if (route === 'editor' && t)
            html = studio.editor(data, id);
        else if (route === 'compose' && t)
            html = studio.compose(data, id);
        else if (route === 'work' && id) {
            next = await api('works/' + encodeURIComponent(id));
            if (turn !== sequence)
                return;
            if (!t) {
                nextKey = orderedDraftKey(next);
                nextDraft = await readDraft(nextKey) || fresh();
                for (const a of next.attempts) {
                    const key = keyFor(data.user.id, next.version, a.previous);
                    const saved = await readDraft(key);
                    if (saved?.attempt === a.id)
                        await eraseDraft(key);
                    else if (saved && nonempty(saved)) {
                        old = saved;
                        oldKey = key;
                    }
                }
            }
            if (turn !== sequence)
                return;
            clearURLs();
            if (nextDraft.photo)
                url = URL.createObjectURL(nextDraft.photo);
            if (old?.photo)
                otherURL = URL.createObjectURL(old.photo);
            html = ui.work(data, next, nextDraft, url, old);
        }
        else {
            const saved = new Set();
            if (!t)
                for (const w of data.works) {
                    if (['issued', 'clarify'].includes(w.status)) {
                        const d = await readDraft(orderedDraftKey(w));
                        if (d && nonempty(d))
                            saved.add(w.id);
                    }
                }
            savedWorks = saved;
            html = route === 'notebook' && !t ? hub.notebook(data, saved) :
                route === 'practice' && !t ? hub.practice(data, saved, id) :
                    route === 'progress' && !t ? hub.progress(data, id) : hub.today(data, saved, budget);
        }
        if (turn !== sequence)
            return;
        if (!next)
            clearURLs();
        detail = next;
        local = nextDraft;
        draftKey = nextKey;
        stale = old;
        otherKey = oldKey;
        page = route || 'today';
        sub = id;
        modal.close();
        zoom.close();
        root.innerHTML = ui.shell(data, page === 'section' ? 'lab' : page, html);
        syncTheme();
        if (route === 'courses')
            void mountCourses({ home: data, api, note, go, popup, close: () => modal.close() });
        else if (['progress', 'practice', 'notebook', 'studio', 'groups', 'person', 'schedule'].includes(page))
            bridgeCourses(data, page, api);
        if ($('#lab-section'))
            bindSection();
        if ($('#lab-next'))
            bindLab(api, note);
        if ($('#editor'))
            studio.livePreview($('#editor'));
        if ($('#search')) {
            const oldFilter = page === 'compose' ? null : filters.get(page + '/' + sub);
            if (oldFilter) {
                $('#search').value = oldFilter.query;
                if ($('#state'))
                    $('#state').value = oldFilter.state;
                if ($('#format'))
                    $('#format').value = oldFilter.format;
            }
            filterRows();
        }
        if ($('#invite-link'))
            $('#invite-link').scrollIntoView({ block: 'center' });
        if ($('#review'))
            memo($('#review'), true);
        if ($('#compose'))
            studio.selections(data, $('#compose'), true);
        confirmPayload = null;
        if (received && next?.attempts.some(a => a.id === received)) {
            received = '';
            note('Получено сервером. Квитанция в истории.');
        }
        if ($('#invite-link'))
            $('#invite-link').focus();
        else
            visibleFocus();
        document.title = ($('#content h1')?.textContent || 'Сегодня') + ' · Теоремика';
    }
    catch (e) {
        if (turn !== sequence)
            return;
        if (e instanceof ApiError && e.status === 401) {
            home = null;
            detail = null;
            link = null;
            clearURLs();
            clearAccount();
            modal.close();
            zoom.close();
            const enrollment = !!identityRoute(route) && !inDemo();
            root.innerHTML = enrollment ? claimScreen(route, id) : ui.login(route === 'invite');
            page = enrollment ? route : 'login';
            sub = id;
            document.title = ($('#content h1')?.textContent || 'Вход') + ' · Теоремика';
            syncTheme();
            visibleFocus();
        }
        else if (!home || !$('#answer')) {
            root.innerHTML = `<main class="wrap"><div class="card blank stack"><h1>${e instanceof ApiError ? ui.esc(e.message) : 'Сервер не ответил'}</h1><p>Проверь соединение и попробуй снова.</p>${ui.button('refresh', 'Повторить', 'btn primary')}<a href="#today">Сегодня</a></div></main>`;
        }
        else
            warn(e);
    }
    finally {
        if (turn === sequence)
            loading = false;
    }
}
function setLocked(form, yes) {
    form.setAttribute('aria-busy', String(yes));
    for (const el of form.querySelectorAll('button, input, textarea, select'))
        el.disabled = yes;
}
const submitLabel = () => local.pending ? 'Повторить отправку' : detail?.latest ? 'Отправить исправление' : 'Отправить решение';
function save() {
    if (!draftKey || !$('#answer'))
        return;
    const key = draftKey, changed = Date.now();
    local.pending = false;
    local.attempt = uuid();
    local.updated = changed;
    $('#submit-answer').textContent = submitLabel();
    $('#feedback').textContent = '';
    $('#draft-tag').textContent = 'Черновик';
    void writeDraft(key, local).then(m => { if (key === draftKey && changed === local.updated && $('#save-status'))
        $('#save-status').textContent = m; });
}
async function choosePhoto(file) {
    if (file.size > 20 * 1024 * 1024 || !file.type.startsWith('image/'))
        throw new ApiError(400, 'Выбери фото до 20 МБ.');
    const form = $('#answer');
    setLocked(form, true);
    $('#progress').textContent = 'Готовим снимок…';
    try {
        const temp = URL.createObjectURL(file), img = new Image();
        try {
            img.src = temp;
            await img.decode();
        }
        catch {
            throw new ApiError(400, 'Браузер не открыл этот снимок. Попробуй JPEG, PNG или WebP.');
        }
        finally {
            URL.revokeObjectURL(temp);
        }
        const canvas = document.createElement('canvas'), s = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
        canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
        const c = canvas.getContext('2d');
        if (!c)
            throw new ApiError(400, 'Не получилось подготовить снимок.');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, canvas.width, canvas.height);
        c.drawImage(img, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .91));
        if (!blob || blob.size > 10 * 1024 * 1024)
            throw new ApiError(400, 'Попробуй фото меньшего размера.');
        if (url)
            URL.revokeObjectURL(url);
        local.photo = blob;
        url = URL.createObjectURL(blob);
        $('#attachment').innerHTML = ui.attach(local, url);
        save();
        $('#attachment button').focus();
    }
    finally {
        setLocked(form, false);
        $('#progress').textContent = '';
        if ($('#file'))
            $('#file').value = '';
    }
}
async function send(form) {
    const w = detail;
    if (local.answer !== inputValue(form)) {
        local.answer = inputValue(form);
        save();
    }
    if (!nonempty(local))
        throw new ApiError(400, 'Напиши решение или прикрепи фото.');
    if (w.requires_photo && !local.photo)
        throw new ApiError(400, 'Прикрепи фото, чтобы сдать эту работу.');
    const state = $('#progress'), label = $('#submit-answer');
    setLocked(form, true);
    $('#feedback').textContent = '';
    label.textContent = 'Отправляется…';
    $('#draft-tag').textContent = 'Отправляется';
    state.textContent = local.photo ? 'Загружаем фото…' : 'Ждём квитанцию…';
    local.pending = true;
    $('#save-status').textContent = await writeDraft(draftKey, local);
    const body = new FormData();
    body.set('answer', local.answer);
    body.set('version', w.version);
    body.set('previous', w.latest || '');
    if (local.photo)
        body.set('photo', local.photo, 'solution.jpg');
    try {
        const receipt = await api('works/' + w.id + '/attempts/' + local.attempt, 'PUT', body);
        if (receipt.id !== local.attempt || !receipt.receipt || receipt.version !== w.version)
            throw Error('Unconfirmed');
        received = receipt.id;
        state.textContent = 'Получено сервером · ' + receipt.receipt;
        $('#draft-tag').textContent = 'Получено сервером';
        await eraseDraft(draftKey);
        label.textContent = 'На проверке';
        return 'reload';
    }
    catch (e) {
        $('#draft-tag').textContent = 'Черновик';
        state.textContent = '';
        setLocked(form, false);
        label.textContent = 'Повторить отправку';
        if (e instanceof ApiError && e.status < 500) {
            warn(e);
            if (e.status === 409)
                state.innerHTML = ui.button('refresh', 'Сверить историю');
        }
        else
            report(local.photo ? 'Загрузка фото не подтверждена. Текст и снимок остались здесь. Повтори отправку.' : 'Квитанция не получена. Ответ остался здесь. Повтори отправку.');
        label.focus();
        return '';
    }
}
async function formAction(f, btn) {
    const formID = f.getAttribute('id') || '';
    if (formID === 'answer')
        return await send(f);
    const body = new FormData(f), value = (k) => String(body.get(k) ?? '').trim();
    const feedback = f.querySelector('#feedback') || $('#feedback');
    if (feedback)
        feedback.textContent = '';
    setLocked(f, true);
    try {
        if (formID === 'claim-account') {
            const endpoint = identityRoute(page);
            if (!endpoint)
                throw new ApiError(400, 'Открой ссылку ещё раз.');
            const password = String(body.get('password') ?? '');
            if (password !== body.get('repeat'))
                throw new ApiError(400, 'Пароли не совпадают.');
            const email = value('email');
            await api('identity/' + endpoint, 'POST', { token: sub, name: value('display_name'), email, password, consentVersion: value('consentVersion') });
            history.replaceState(null, '', '#today');
            try {
                await api('login', 'POST', { email, password });
                sharedMode(body.has('shared'));
                changedSession();
                note('Доступ настроен.');
                return 'today';
            }
            catch {
                note('Пароль сохранён. Войди с новым паролем.');
                return 'reload';
            }
        }
        if (formID === 'new-contact') {
            const v = await api('identity/students', 'POST', { name: value('display_name'), email: value('email'), minutes: Number(value('minutes')) });
            filters.delete('students/');
            link = v;
            note('Ссылка готова. Скопируй её и передай ученику лично.');
            return 'reload';
        }
        if (formID === 'login') {
            await api('login', 'POST', { email: value('email'), password: String(body.get('password') ?? ''), remember: body.has('remember') && !body.has('shared'), shared: body.has('shared') });
            sharedMode(body.has('shared'));
            changedSession();
            return location.hash.startsWith('#invite/') || location.hash.startsWith('#work/') || /^#courses(?:\/|$)/.test(location.hash) ? 'reload' : 'today';
        }
        if (formID === 'manual-link') {
            const raw = value('link').split('#invite/').at(-1);
            if (!/^[A-Za-z0-9_-]{43}$/.test(raw))
                throw new ApiError(400, 'Проверь ссылку от преподавателя.');
            return 'invite/' + raw;
        }
        if (formID.startsWith('invite-')) {
            const student = formID.slice(7);
            if (home?.students.some(p => p.id === student && p.state === 'waiting') && !confirm('Заменить действующую ссылку? Предыдущая перестанет работать.'))
                return;
            const v = await api('invitations', 'POST', { student, minutes: Number(value('minutes')) });
            // A replacement is active even when the previous card was selected via
            // an “expired” filter. Show the new link immediately, before it is lost.
            filters.delete('students/');
            link = { ...v, student };
            note('Приглашение готово. Скопируй ссылку.');
            return 'reload';
        }
        if (formID === 'issue') {
            const w = await api('works', 'POST', { student: sub, title: value('title'), prompt: value('prompt'), requires_photo: body.has('required') });
            note('Задание выдано. Версия сохранена.');
            return 'work/' + w.id;
        }
        if (formID === 'review') {
            const decision = btn?.value;
            if (!decision)
                throw new ApiError(400, 'Выбери, принять решение или вернуть его с вопросом.');
            if (decision === 'clarify' && value('question').length < 3)
                throw new ApiError(400, 'Напиши конкретный вопрос для ученика.');
            const revision = body.has('reason');
            await api('works/' + detail.id + (revision ? '/revisions/' : '/reviews/') + detail.latest, 'POST', { decision, question: value('question'), reason: value('reason'), revision: detail.revision });
            memos.delete(f.dataset.key);
            note(decision === 'accepted' ? 'Решение принято' : 'Вопрос передан ученику');
            return 'reload';
        }
        if (formID === 'credit' && detail) {
            const voided = !detail.voided;
            await api('works/' + detail.id + '/void', 'POST', { voided, reason: value('reason') });
            note(voided ? 'Работа исключена из карты навыков' : 'Зачёт восстановлен');
            return 'reload';
        }
        if (formID === 'group') {
            const r = await api('groups', 'POST', { id: value('record_id'), name: value('name'), goal: value('goal') });
            note('Группа сохранена');
            return 'groups/' + r.id;
        }
        if (formID === 'membership') {
            const group = value('group_id') === 'leave' ? null : value('group_id');
            await api('memberships', 'POST', { group_id: group, student: value('student'), from: value('from') || null });
            note('Состав обновлён. Прошлые выдачи сохранены.');
            return group ? 'groups/' + group : 'groups/' + value('from');
        }
        if (formID === 'lesson') {
            const r = await api('lessons', 'POST', { id: value('record_id'), group_id: value('group_id'), title: value('title'), duration: Number(value('duration')), goal: value('goal'), meeting_url: value('meeting_url'), course_id: value('course_id'), course_week: Number(value('course_week')) || null, starts_at: new Date(value('starts_at')).toISOString() });
            note('Расписание обновлено');
            return 'lesson/' + r.id;
        }
        if (formID === 'deadline') {
            const r = await api('deadlines', 'POST', { set_id: value('set_id'), student: value('student') || null, due_at: new Date(value('due_at')).toISOString() });
            note('Срок обновлён · номеров: ' + r.count);
            return 'reload';
        }
        if (formID === 'notes') {
            await api('notes', 'POST', { student: value('student'), action: value('action'), note: value('note'), deadline: value('deadline') || null });
            note('Личная заметка сохранена');
            return 'reload';
        }
        if (formID === 'editor' || formID === 'import') {
            let pack;
            if (formID === 'editor')
                pack = studio.editPack(body);
            else
                try {
                    pack = JSON.parse(value('json'));
                    if (Array.isArray(pack))
                        pack = { tasks: pack };
                }
                catch {
                    throw new ApiError(400, 'Не удалось прочитать JSON. Проверь запятые, кавычки и скобки.');
                }
            const r = await api('import', 'POST', { pack, confirm: false });
            confirmPayload = { pack, proof: r.proof };
            popup(studio.importPreview(r.items), true);
        }
        if (formID === 'confirm-import' && confirmPayload) {
            const r = await api('import', 'POST', { ...confirmPayload, confirm: true });
            const changed = r.items.filter((q) => q.action !== 'skip').length;
            note(changed ? 'Изменений в банке: ' + changed : 'Банк уже содержит эти версии');
            return 'studio';
        }
        if (formID === 'compose') {
            const spec = studio.bundle(body);
            const r = await api('sets', 'POST', { ...spec, confirm: false });
            confirmPayload = { ...spec, proof: r.proof };
            popup(studio.setPreview(home, r.preview, value('title'), spec.due_at), true);
        }
        if (formID === 'confirm-set' && confirmPayload) {
            const r = await api('sets', 'POST', { ...confirmPayload, confirm: true });
            note('Комплект выдан · номеров: ' + r.count);
            return 'queue/' + r.id;
        }
    }
    finally {
        setLocked(f, false);
    }
}
async function action(name, arg, el) {
    switch (name) {
        case 'theme': {
            setTheme(el.dataset.val || arg);
            break;
        }
        case 'demo': {
            if (!inDemo() || !['teacher', 'sasha'].includes(arg))
                return;
            await api('login', 'POST', { demo: arg });
            sharedMode($('#login [name=shared]').checked);
            changedSession();
            return /^#courses(?:\/|$)/.test(location.hash) ? 'reload' : 'today';
        }
        case 'clear-queue': {
            for (const key of filters.keys())
                if (key.startsWith('queue/'))
                    filters.delete(key);
            return 'queue';
        }
        case 'train':
        case 'challenge': {
            const result = await api('practice', 'POST', { skill_id: arg, challenge: name === 'challenge' });
            return 'work/' + result.id;
        }
        case 'later': {
            await api('later', 'POST', { skill_id: arg });
            note('Рекомендация отложена до завтра. Задание доступно в практике.');
            return 'reload';
        }
        case 'hint': {
            const r = await api('works/' + detail.id + '/hint', 'POST', {});
            detail.hint_used = true;
            const panel = $('#work-hint');
            panel.innerHTML = `<div class="hint-box" tabindex="-1"><strong>${ui.icon('idea', 17)} Подсказка</strong><p class="pre">${ui.math(r.hint)}</p></div>`;
            panel.querySelector('.hint-box').focus();
            break;
        }
        case 'credit':
            popup(ui.creditChange(detail));
            break;
        case 'pin': {
            const set = !ui.hasPin(home, arg);
            ui.preference(home.user.id, 'pin:' + arg, set);
            el.outerHTML = ui.pinButton(home, arg);
            $('.bookmark')?.focus({ preventScroll: true });
            note(set ? (isShared() ? 'Добавлено в закладки до выхода' : 'Добавлено в закладки тетради') : 'Закладка удалена');
            break;
        }
        case 'quiet':
            ui.preference(home.user.id, 'quiet', !ui.preference(home.user.id, 'quiet'));
            return 'reload';
        case 'example-graph': {
            const n = (Number(el.dataset.variant) + 1) % 4;
            el.dataset.variant = String(n);
            $('#home-figure').innerHTML = graphExample(n);
            break;
        }
        case 'suggest': {
            const field = $('#review [name=question]');
            const choices = ['Какой шаг помог тебе перейти от условия к этой записи?', 'Как можно проверить полученный результат на другом примере?', 'Можно ли прийти к тому же ответу другим способом?'];
            field.value = [field.value.trim(), choices[Number(arg)]].filter(Boolean).join(' ');
            field.focus();
            memo(field.form, false);
            break;
        }
        case 'move':
            studio.move(home, $('#compose'), arg);
            break;
        case 'symbol':
            studio.insert($('#editor'), Number(arg));
            break;
        case 'export-bank':
            studio.download(home);
            break;
        case 'budget':
            budget = Number(arg);
            $('#dayplan').innerHTML = hub.plan(home, budget, savedWorks);
            $('[data-do="budget:' + budget + '"]')?.focus({ preventScroll: true });
            break;
        case 'fence':
            popup(hub.fence());
            break;
        case 'measure': {
            const n = Number($('#length').value);
            $('#field-result').textContent = n === 6 ? 'Верно! Квадрат 6 × 6 даёт 36 м². Если отнять метр от одной стороны и добавить его к другой, площадь уменьшится на 1 м².' : 'Получилось ' + n * (12 - n) + ' м². Попробуй сделать стороны ближе друг к другу.';
            break;
        }
        case 'retake': {
            const field = $('#review [name=question]');
            field.value = 'Можешь сфотографировать решение ещё раз, чтобы все строки были видны?';
            field.focus();
            memo(field.form, false);
            break;
        }
        case 'cancel':
            if (confirm('Отменить урок? Сроки уже выданных работ сохранятся.')) {
                await api('lessons', 'POST', { id: arg, cancelled: true });
                note('Урок отменён');
                return 'reload';
            }
            break;
        case 'example-pack': {
            const txt = $('#import textarea');
            if (!txt.value || confirm('Заменить введённый пакет примером?'))
                txt.value = JSON.stringify(studio.example, null, 2);
            break;
        }
        case 'toggle-all': {
            const form = $('#compose'), students = Array.from(form.querySelectorAll('[name=students]'));
            const all = students.every(x => x.checked);
            students.forEach(x => x.checked = !all);
            studio.selections(home, form);
            break;
        }
        case 'group':
        case 'new-group':
        case 'transfer':
        case 'add':
        case 'lesson':
        case 'new-lesson':
        case 'deadline':
            popup(room.dialog(home, name, arg, sub));
            break;
        case 'more':
            popup(ui.moreSections(home));
            break;
        case 'profile':
            popup(ui.profile(home.user));
            break;
        case 'suspend':
        case 'resume-access': {
            const enabled = name === 'resume-access';
            const student = home?.students.find(p => p.id === arg);
            if (!student || !confirm((enabled ? 'Вернуть доступ: ' : 'Закрыть доступ и завершить все сеансы: ') + student.name + '? История сохранится.'))
                break;
            await api('identity/access', 'POST', { student: arg, enabled });
            note(enabled ? 'Вход снова разрешён' : 'Вход закрыт');
            return 'reload';
        }
        case 'logout':
            if (!await allowCourseExit())
                return;
            if (isShared() && draftKey && nonempty(local) && !confirm('Неотправленный черновик исчезнет. Выйти?'))
                return;
            await api('logout', 'POST', {});
            changedSession();
            clearAccount();
            link = null;
            home = null;
            modal.close();
            zoom.close();
            return (page === 'invite' || identityRoute(page)) ? 'reload' : 'today';
        case 'refresh': return 'reload';
        case 'accept-link': {
            const result = await api('accept', 'POST', { token: sub });
            note(result.already ? 'Приглашение уже принято. Открываем кабинет.' : 'Готово. Теперь здесь появятся задания.');
            return 'today';
        }
        case 'copy': {
            const input = $('#invite-link');
            input.select();
            try {
                await navigator.clipboard.writeText(input.value);
                note('Ссылка скопирована.');
            }
            catch {
                note('Ссылка выделена. Скопируй её вручную.');
            }
            break;
        }
        case 'revoke':
            if (confirm('Отозвать ссылку? Ученик не сможет по ней войти.')) {
                await api('invitations/' + arg, 'DELETE');
                link = null;
                return 'reload';
            }
            break;
        case 'example': {
            const title = $('#issue [name=title]'), p = $('#issue textarea');
            if ((title.value || p.value) && !confirm('Заменить введённый текст примером?'))
                return;
            title.value = 'Сложение дробей';
            p.value = 'Вычисли 2/3 + 1/6. Объясни, почему дроби можно привести к знаменателю 6.';
            p.focus();
            break;
        }
        case 'close':
            modal.close();
            break;
        case 'zoom':
            enlarge(el.querySelector('img').src);
            break;
        case 'other-photo':
            enlarge(otherURL);
            break;
        case 'close-zoom':
            zoom.close();
            break;
        case 'magnify': {
            const big = $('.photo-scroll').classList.toggle('big');
            el.textContent = big ? 'По ширине' : 'Крупнее';
            $('.photo-scroll').focus();
            break;
        }
        case 'compare':
            popup(ui.compare(detail), true);
            break;
        case 'clear-other':
            if (stale && confirm('Удалить локальную копию? Сданная работа сохранится.')) {
                await eraseDraft(otherKey);
                return 'reload';
            }
            break;
        case 'select-photo':
            $('#file').click();
            break;
        case 'remove-photo':
            if (url)
                URL.revokeObjectURL(url);
            url = '';
            local.photo = null;
            $('#attachment').innerHTML = ui.attach(local, url);
            save();
            $('#attachment button').focus();
            break;
    }
}
async function run(fn) {
    if (busy || loading)
        return;
    busy = true;
    let next;
    try {
        next = await fn();
    }
    catch (err) {
        warn(err);
    }
    finally {
        busy = false;
    }
    if (routeIntent) {
        routeIntent = '';
        void render();
        return;
    }
    if (next === 'reload')
        void render();
    else if (next)
        go(next, true);
}
document.addEventListener('submit', e => { e.preventDefault(); void run(() => formAction(e.target, e.submitter)); });
document.addEventListener('click', e => {
    const target = e.target;
    if (modal.open && target.closest('a[href]'))
        modal.close();
    if (target.closest('a.skip')) {
        e.preventDefault();
        $('#content')?.focus();
        return;
    }
    if ((busy || loading) && target.closest('a')) {
        e.preventDefault();
        return;
    }
    const el = target.closest('[data-do]');
    if (!el)
        return;
    const [name, arg] = el.dataset.do.split(':');
    void run(() => action(name, arg, el));
});
document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'search')
        filterRows();
    if (el.form?.getAttribute('id') === 'editor')
        studio.livePreview(el.form);
    if (el.id === 'length') {
        $('#field').innerHTML = hub.plot(Number(el.value));
        $('#field-result').textContent = '';
    }
    if (el.form?.getAttribute("id") === 'answer' && el.type !== 'file') {
        local.answer = inputValue(el.form);
        save();
    }
    if (el.form?.getAttribute("id") === 'review')
        memo(el.form, false);
});
document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'state' || el.id === 'format')
        filterRows();
    if (el.id === 'json-file' && el.files?.[0]) {
        const file = el.files[0];
        void run(async () => {
            if (file.size > 1000000)
                throw new ApiError(413, 'Выбери JSON до 1 МБ.');
            $('#import [name=json]').value = await file.text();
        });
    }
    if (el.closest('#desk-filters') && el.matches('select')) {
        const controls = Array.from(document.querySelectorAll('#desk-filters select'));
        go('queue/unified~' + controls.map(s => s.value).join('~'), true);
    }
    if (el.closest('#queue-filters') && el.matches('select')) {
        const controls = Array.from(document.querySelectorAll('#queue-filters select'));
        if (el.name === 'set')
            controls.slice(1).forEach(s => s.value = 'all');
        go('queue/' + controls.map(s => s.value).join('~'), true);
    }
    if (el.classList.contains('attendance')) {
        const mark = el.value, id = el.dataset.student;
        if (busy || loading) {
            el.value = el.dataset.old;
            return;
        }
        void run(async () => {
            el.disabled = true;
            try {
                await api('attendance', 'POST', { lesson_id: sub, student: id, status: mark });
                el.dataset.old = mark;
                note('Посещение сохранено');
            }
            catch (err) {
                el.value = el.dataset.old;
                throw err;
            }
            finally {
                el.disabled = false;
            }
        });
    }
    if (el.matches('#editor [name=type]'))
        $('#task-fields').innerHTML = studio.editFields(el.value);
    if (el.form?.getAttribute('id') === 'editor')
        studio.livePreview(el.form);
    if (el.form?.getAttribute("id") === 'compose') {
        if (el.name === 'group_id') {
            const lessons = home.lessons.filter(l => l.group_id === el.value && !l.cancelled);
            $('#compose [name=lesson_id]').innerHTML = room.option('', 'Без привязки') + lessons.map(l => room.option(l.id, l.title + ' · ' + hub.hours(l))).join('');
            const template = document.createElement('template');
            template.innerHTML = studio.compose(home, el.value);
            $('#people').innerHTML = template.content.querySelector('#people').innerHTML;
        }
        if (['group_id', 'students', 'task'].includes(el.name))
            studio.selections(home, el.form);
    }
    if (el.id === 'file' && el.files?.[0]) {
        const file = el.files[0];
        void run(async () => choosePhoto(file));
    }
});
document.addEventListener('error', e => {
    const img = e.target;
    if (img instanceof HTMLImageElement && img.closest('.snapshot')) {
        img.alt = 'Снимок не загрузился. Обнови страницу.';
    }
}, true);
watchSession();
window.addEventListener('hashchange', () => void render());
window.addEventListener('pageshow', e => { if (e.persisted)
    void render(); });
window.addEventListener('online', () => {
    if (busy || loading)
        return;
    if ($('#answer') && local.pending)
        $('#answer').requestSubmit();
    else if (page !== 'courses' && !$('form') && !modal.open)
        void render();
});
async function update() {
    if (!home || busy || loading || document.hidden || modal.open || zoom.open || !['today', 'work', 'students'].includes(page) || $('#answer') || $('#review') || document.activeElement?.matches('input, textarea, select, button, a'))
        return;
    const turn = sequence;
    try {
        const data = await api('today');
        if (turn !== sequence || busy || loading || modal.open || zoom.open)
            return;
        if (data.user.id !== home?.user.id || JSON.stringify(data.works) !== JSON.stringify(home?.works) || JSON.stringify(data.lessons) !== JSON.stringify(home?.lessons) || (['students', 'today'].includes(page) && JSON.stringify(data.students) !== JSON.stringify(home.students)))
            void render();
    }
    catch (e) {
        if (e instanceof ApiError && e.status === 401)
            void render();
    }
}
setInterval(update, 9000);
document.addEventListener('visibilitychange', () => void update());
void render();
