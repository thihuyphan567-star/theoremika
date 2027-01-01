// Access tokens stay in URL fragments. No tokens or personal data in storage.
const routes = { setup: 'owner', activate: 'activate', reset: 'reset' };
export function identityRoute(route) { return Object.hasOwn(routes, route) ? routes[route] : null; }
export function inDemo() { return typeof document !== 'undefined' && document.body?.dataset.fixtures === 'yes'; }
export function claimScreen(route, token) {
    const owner = route === 'setup', invite = route === 'activate';
    const good = /^[a-zA-Z0-9_-]{43}$/.test(token);
    const needsPolicy = good && (owner || invite) && typeof window !== 'undefined';
    if (needsPolicy)
        queueMicrotask(() => void showPolicy());
    const title = owner ? 'Кабинет преподавателя' : invite ? 'Приглашение ученику' : 'Новый пароль';
    const instruction = owner ? 'Задай имя и адрес для своего первого входа. Придумай пароль, которого нет на других сайтах.' :
        invite ? 'Введи адрес, который указал преподаватель. Придумай свой пароль, его никому не нужно сообщать.' :
            'Введи адрес действующего аккаунта. После смены пароля старые сеансы завершатся на всех устройствах.';
    const login = '<a class="textbtn" href="#today">К обычному входу</a>';
    return `<div class="gate"><main class="signin" id="content" tabindex="-1">
  <div class="intro"><a class="brand" href="#today"><img width="40" height="40" alt="" src="/mark.svg">Теоремика</a>
  <img class="login-art" width="448" height="360" src="/surface.svg" alt="">
  <div class="introtext"><span class="kicker">Закрытый доступ</span><h2>${owner ? 'Первый вход' : invite ? 'Начнём учиться' : 'Вернуться к занятиям'}</h2></div></div>
  <form class="stack slim" id="claim-account"><div><h1>${title}</h1>
   <p>${good ? instruction : 'Для продолжения нужна полная одноразовая ссылка. Если срок истёк, попроси новую.'}</p></div>
   ${good ? `${owner ? '<label>Как тебя называть<input maxlength="80" name="display_name" autocomplete="name" required></label>' : ''}
   <label>Электронная почта<input type="email" name="email" maxlength="254" autocomplete="username" required></label>
   <label>Пароль · от 12 символов<input name="password" type="password" minlength="12" maxlength="200" autocomplete="new-password" required></label>
   <label>Ещё раз<input name="repeat" type="password" minlength="12" maxlength="200" autocomplete="new-password" required></label>
   <label class="tick"><input name="shared" type="checkbox">Общее устройство</label>
   <small>На общем устройстве не сохраняй пароль. После занятия выйди из аккаунта.</small>
   ${needsPolicy ? '<div id="registration-policy" role="status">Загружаем условия регистрации…</div>' : ''}
   <div id="feedback" role="alert" class="feedback"></div>
   <button class="btn primary" type="submit" ${needsPolicy ? 'disabled' : ''}>${owner ? 'Создать кабинет' : invite ? 'Принять приглашение' : 'Сохранить пароль'}</button>` : ''}
   ${login}
  </form></main></div>`;
}
export function otherSession() {
    return `<section class="card blank stack"><h1>Сначала выйди из кабинета</h1>
 <p>Открыта одноразовая ссылка. Выйди из текущего аккаунта, чтобы продолжить, или открой ссылку в другом браузере.</p>
 <button type="button" class="btn primary" data-do="logout">Выйти и продолжить</button>
 <a href="#today" class="textbtn">Остаться в кабинете</a><div id="feedback" role="alert" class="feedback"></div></section>`;
}
export function provisionForm() {
    return `<details class="card"><summary><strong>Добавить ученика</strong></summary>
  <form id="new-contact" class="stack slim">
   <p>Передай ссылку лично ученику. При первом входе ему понадобится адрес, который ты укажешь ниже. Пароль он придумает сам. Письма не отправляются.</p>
   <div class="person-grid">
    <label>Имя или псевдоним<input name="display_name" maxlength="80" autocomplete="off" required></label>
    <label>Электронная почта<input name="email" type="email" maxlength="254" autocomplete="off" required></label>
   </div>
   <label>Срок ссылки<select name="minutes"><option value="15">15 минут</option><option value="60">1 час</option><option value="1440" selected>24 часа</option></select></label>
   <div class="actions"><button type="submit" class="btn primary">Создать приглашение</button></div>
   <small>После первого входа ученика открой «Курсы», выбери программу и добавь его в разделе «Группа».</small>
  </form></details>`;
}
export function localNotice() {
    return ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) ?
        '<small>Сейчас адрес локальный. На другом устройстве ссылка не откроется без отдельной настройки доступа.</small>' : '';
}
// A previous browser tab must not keep showing the old teacher's work after
// another person signs in, including on screens without periodic data polling.
const changeKey = 'theoremika:session-change:v1';
export function changedSession() {
    try {
        localStorage.setItem(changeKey, String(Date.now()) + '-' + Math.random().toString(36).slice(2));
    }
    catch { }
}
export function watchSession() {
    bindOps();
    window.addEventListener('storage', e => {
        if (e.key === changeKey) {
            document.body.replaceChildren();
            location.reload();
        }
    });
}
// Operational actions deliberately share the existing private session. A
// dialog owns its own transient state: uploaded CSV and URLs never enter the
// application store, URL, browser history or local storage.
const esc = (x) => String(x ?? '').replace(/[<>"'&]/g, c => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' }[c]));
const date = (v) => v ? new Date(v).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const small = (msg) => `<small>${esc(msg)}</small>`;
const opButton = (action, label, cl = 'btn', extra = '') => `<button type="button" class="${cl}" data-ops="${action}" ${extra}>${esc(label)}</button>`;
const options = (items) => items.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
async function opsAPI(path, body) {
    const response = await fetch('/api/' + path, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'X-Theoremika': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const value = await response.json();
    if (!response.ok)
        throw new Error(value.message || 'Запрос не выполнен.');
    return value;
}
const showError = (e) => e instanceof Error && !(e instanceof TypeError) ? e.message : 'Нет ответа сервера. Попробуй ещё раз.';
async function showPolicy() {
    const block = document.getElementById('registration-policy');
    if (!block)
        return;
    try {
        const { policy } = await opsAPI('identity/policy');
        if (!block.isConnected)
            return;
        block.innerHTML = policy ? `<a class="textbtn" href="${esc(policy.url)}" target="_blank" rel="noopener noreferrer">Политика обработки данных · ${esc(policy.version)}</a>
   <label class="tick"><input name="consentVersion" type="checkbox" required value="${esc(policy.version)}">${esc(policy.text)}</label>` : '';
        const btn = block.closest('form')?.querySelector('[type=submit]');
        if (btn)
            btn.disabled = false;
    }
    catch (e) {
        block.textContent = showError(e) + ' Обнови страницу перед регистрацией.';
    }
}
export function profileActions(role) {
    return `<div class="stack slim">${opButton('feed', 'Уведомления', 'btn soft')}
 ${inDemo() ? '' : opButton('password', 'Сменить пароль') + opButton('privacy', 'Мои данные и обращения', 'textbtn')}
 ${role === 'teacher' ? opButton('ops-status', 'Резервные копии и обращения', 'textbtn') : ''}</div>`;
}
export function teacherActions(groups = [], students = []) {
    return `<div class="actions">
  ${inDemo() ? '' : opButton('batch', 'Импорт CSV')}
  ${opButton('journal', 'Скачать журнал')}
  ${opButton('variants', 'Распределить пробники', 'btn soft')}
  ${opButton('ops-status', 'Состояние и обращения', 'textbtn')}
 </div>
 <template id="ops-groups"><select>${options(groups)}</select></template>
 <template id="ops-students"><select>${options(students)}</select></template>`;
}
export function studentActions(id, name) {
    const target = `data-learner="${esc(id)}" data-name="${esc(name)}"`;
    return opButton('enroll', 'Записать на курс', 'btn primary', target) + (inDemo() ? '' : opButton('reset', 'Ссылка для сброса пароля', 'textbtn', target));
}
function download(name, data, type) {
    const href = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export function invitationTable(rows, origin) {
    const csv = (v) => {
        const raw = String(v ?? '').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ');
        return '"' + (/^[\s\u200B-\u200F\uFEFF]*[=+\-@＝＋－＠]/u.test(raw) ? "'" : '') + raw.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + [['Имя', 'Email', 'Класс', 'Ссылка', 'Истекает (UTC)'], ...rows.map(x => [x.name, x.email, x.group, origin + '/#activate/' + x.token, x.expires_at])].map(r => r.map(csv).join(';')).join('\r\n') + '\r\n';
}
const secretLink = (kind, token) => `<input readonly autocomplete="off" aria-label="Одноразовая ссылка" value="${esc(location.origin)}/#${kind}/${esc(token)}">`;
function bindOps() {
    document.addEventListener('change', ev => {
        const el = ev.target;
        if (!(el instanceof HTMLInputElement) || !el.matches('#login [name=shared]'))
            return;
        const remember = el.form?.querySelector('[name=remember]');
        if (remember) {
            remember.disabled = el.checked;
            if (el.checked)
                remember.checked = false;
        }
    });
    document.addEventListener('click', ev => {
        const el = ev.target?.closest('[data-ops]');
        if (!el || document.getElementById('ops-box'))
            return;
        ev.preventDefault();
        void openOps(el);
    });
}
async function openOps(el) {
    const action = el.dataset.ops, student = el.dataset.learner, name = el.dataset.name;
    const box = document.createElement('dialog');
    box.id = 'ops-box';
    box.setAttribute('aria-labelledby', 'ops-title');
    let refresh = false, locked = false;
    const profile = document.querySelector('#dialog[open]');
    if (profile && profile.contains(el))
        profile.close();
    document.body.append(box);
    box.innerHTML = `<div class="modal"><div class="close-bar"><button type="button" class="textbtn" data-end>Закрыть</button></div>
 <div class="stack" data-panel></div><div class="feedback" data-error role="alert"></div></div>`;
    const panel = box.querySelector('[data-panel]'), error = box.querySelector('[data-error]');
    const show = (title, html) => {
        if (!box.isConnected)
            return;
        panel.innerHTML = `<h2 id="ops-title" tabindex="-1">${esc(title)}</h2>` + html;
        box.scrollTop = 0;
        error.textContent = '';
        if (box.open)
            panel.querySelector('h2').focus({ preventScroll: true });
    };
    const closed = () => { box.replaceChildren(); box.remove(); if (refresh)
        window.dispatchEvent(new HashChangeEvent('hashchange')); };
    box.addEventListener('close', closed, { once: true });
    box.addEventListener('cancel', e => { if (locked)
        e.preventDefault(); });
    box.querySelector('[data-end]').onclick = () => { if (!locked)
        box.close(); };
    box.addEventListener('click', e => {
        if (e.target.closest('a[href^="#"]'))
            box.close();
    });
    const invoke = async (fn) => {
        if (locked)
            return;
        error.textContent = '';
        locked = true;
        box.setAttribute('aria-busy', 'true');
        const controls = Array.from(box.querySelectorAll('button:not(:disabled)'));
        for (const btn of controls)
            btn.disabled = true;
        try {
            await fn();
        }
        catch (e) {
            if (box.isConnected) {
                error.textContent = showError(e);
                error.scrollIntoView({ block: 'nearest' });
            }
        }
        finally {
            locked = false;
            box.removeAttribute('aria-busy');
            for (const btn of controls)
                btn.disabled = false;
        }
    };
    const handle = (btn, fn) => {
        const button = panel.querySelector('button[data-act="' + btn + '"]');
        if (button)
            button.onclick = () => void invoke(fn);
    };
    const option = (btn, label, cls = 'btn') => `<button type="button" data-act="${btn}" class="${cls}">${esc(label)}</button>`;
    const form = (title, html, label, fn) => {
        show(title, `<form class="stack slim">${html}<button type="submit" class="btn primary">${esc(label)}</button></form>`);
        const target = panel.querySelector('form');
        if (target)
            target.onsubmit = e => { e.preventDefault(); e.stopPropagation(); const v = new FormData(target); void invoke(() => fn(v)); };
    };
    const currentPass = '<label>Текущий пароль<input name="current" type="password" maxlength="200" autocomplete="current-password" required></label>';
    const done = (msg) => show('Готово', `<p>${esc(msg)}</p>`);
    const feed = (d) => {
        show('Уведомления', `<small>В этом кабинете · новых: ${d.unread}. Письма и push не отправляются.</small>` +
            (d.items.some(n => !n.read) ? option('read', 'Отметить показанные прочитанными', 'btn soft') : '') +
            (d.items.map(n => `<a class="card stack slim" href="${esc(n.href)}">
    <strong>${n.read ? '' : '● '}${esc(n.kind)}</strong><span>${esc(n.title)}</span>
    <small>${esc([n.more, date(n.at)].filter(Boolean).join(' · '))}</small></a>`).join('') || '<p>Новых событий нет.</p>'));
        handle('read', async () => feed(await opsAPI('ops/read', { keys: d.items.map(n => n.key) })));
    };
    const status = (d) => {
        if (action === 'ops-status') {
            const backup = d.backup, good = d.verified;
            show('Состояние кабинета', `<div class="card stack slim"><h3>Резервные копии</h3>
    ${backup ? `<p>${backup.outcome === 'verified' ? 'Последняя проверка прошла' : 'Последняя попытка не удалась'} · ${date(backup.finished_at)}</p>` :
                '<p>Нет записей о проверке. Настрой копирование на компьютере владельца.</p>'}
    ${good ? `<strong>Восстановление проверено ${date(good.finished_at)}</strong>` : ''}
    <small>Запуск, проверка и восстановление описаны в docs/OPERATIONS.md. Доступ к файлам есть только у оператора.</small></div>
    <h3>Запросы на удаление данных</h3>${d.privacy?.map((q, i) => `<div class="card stack slim"><strong>${esc(q.name)}</strong>
     <small>${date(q.requested_at)} · ${q.outcome ? 'В работе' : 'Новый запрос'}</small>
     ${option('mark' + i, q.outcome ? 'Завершить рассмотрение' : 'Взять в работу')}</div>`).join('') || '<p>Открытых обращений нет.</p>'}
    <small>Решение по запросу и удаление данных выполняются владельцем отдельно. Кнопки здесь меняют только статус.</small>`);
            d.privacy?.forEach((q, i) => handle('mark' + i, async () => {
                if (q.outcome && !confirm('Закрыть рассмотренное обращение? Записи и файлы не удаляются.'))
                    return;
                status(await opsAPI('ops/privacy', { id: q.id, action: q.outcome ? 'processed' : 'received' }));
            }));
            return;
        }
        show('Мои данные', `<p>В файле JSON будут профиль, сохранённые согласия и твои учебные записи без самих фотографий. Файл останется на устройстве.</p>
   ${option('self', 'Скачать свои данные', 'btn soft')}
   <h3>Удаление данных</h3><p>Запрос получит владелец кабинета. Это не удалит записи автоматически и не закроет доступ.</p>
   ${d.request ? small('Обращение от ' + date(d.request.requested_at) + (d.request.outcome ? ' · в работе' : ' · передано')) : ''}
   ${option('privacy', d.request ? 'Отозвать обращение' : 'Попросить удалить данные')}`);
        handle('self', async () => download('theoremika-personal.json', JSON.stringify(await opsAPI('ops/self'), null, 2), 'application/json'));
        handle('privacy', async () => {
            if (!confirm(d.request ? 'Отозвать обращение?' : 'Передать запрос владельцу? Данные не будут удалены автоматически.'))
                return;
            status(await opsAPI('ops/privacy', { action: d.request ? 'cancel' : 'request' }));
        });
    };
    show('Открываем…', '');
    box.showModal();
    await invoke(async () => {
        if (action === 'feed')
            return feed(await opsAPI('ops/updates'));
        if (action === 'privacy' || action === 'ops-status')
            return status(await opsAPI('ops/status'));
        if (action === 'password') {
            return form('Сменить пароль', currentPass + `<label>Новый пароль · от 12 символов<input name="password" type="password" minlength="12" maxlength="200" autocomplete="new-password" required></label>
    <label>Повтори пароль<input name="repeat" type="password" minlength="12" maxlength="200" autocomplete="new-password" required></label>
    <small>После изменения нужно будет войти заново на всех устройствах.</small>`, 'Сохранить новый пароль', async (v) => {
                if (v.get('password') !== v.get('repeat'))
                    throw new Error('Пароли не совпадают.');
                await opsAPI('identity/password', { current: v.get('current'), password: v.get('password') });
                changedSession();
                location.replace(location.origin + '/');
                location.reload();
            });
        }
        if (action === 'reset') {
            return form('Восстановить доступ', `<p>Ученик: <strong>${esc(name)}</strong>. Подтверди свой пароль. Предыдущая ссылка сразу перестанет действовать.</p>` + currentPass, 'Создать ссылку на 15 минут', async (v) => {
                const d = await opsAPI('identity/reset-student', { student, current: v.get('current') });
                show('Одноразовая ссылка', `<p>Передай лично: ${esc(name)}. До ${date(d.expires_at)}. После закрытия окна ссылка исчезнет.</p>${secretLink('reset', d.token)}${localNotice()}`);
                panel.querySelector('input')?.select();
            });
        }
        if (action === 'batch') {
            const edit = (csv = '', minutes = 1440) => {
                form('Пригласить класс', `<p>CSV в UTF-8. До 100 учеников. Первая строка: имя;email;класс. Класс можно оставить пустым.</p>
     <label>Файл CSV<input type="file" accept=".csv,text/csv" data-upload></label>
     <label>Или вставь строки<textarea rows="6" required name="csv" maxlength="131072" placeholder="имя;email;класс&#10;Лиза;liza@example.test;9А">${esc(csv)}</textarea></label>
     <label>Срок ссылок<select name="minutes">${[15, 60, 1440].map((n, i) => `<option value="${n}" ${minutes === n ? 'selected' : ''}>${['15 минут', '1 час', '24 часа'][i]}</option>`).join('')}</select></label>`, 'Проверить список', async (v) => {
                    const csv = String(v.get('csv')), minutes = Number(v.get('minutes'));
                    const preview = await opsAPI('identity/batch', { csv, minutes });
                    show('Проверь список', `<p>Новых учеников: ${preview.preview.length}. Группы создадутся при подтверждении. В группу ученик попадёт только после первого входа.</p>
       ${option('create', 'Создать личные ссылки', 'btn primary')}${option('edit', 'Исправить список', 'textbtn')}
       ${preview.preview.map(q => `<div><strong>${esc(q.name)}</strong> · ${esc(q.group || 'Без класса')}${small(q.email)}</div>`).join('')}`);
                    handle('edit', async () => edit(csv, minutes));
                    handle('create', async () => {
                        const d = await opsAPI('identity/batch', { csv, minutes, confirm: true, proof: preview.proof });
                        refresh = true;
                        show('Ссылки готовы', `<p>Отправляй каждому только его ссылку. Не публикуй таблицу и не передавай её ученикам. На сервере останутся только хеши ссылок.</p>
        ${localNotice()}${option('save', 'Скачать закрытый список CSV', 'btn primary')}
        ${d.created.map(r => `<div class="stack slim"><strong>${esc(r.name)}</strong>${small(r.email + ' · до ' + date(r.expires_at))}${secretLink('activate', r.token)}</div>`).join('')}`);
                        handle('save', async () => download('personal-invitations.csv', invitationTable(d.created, location.origin), 'text/csv;charset=utf-8'));
                    });
                });
                const input = panel.querySelector('[data-upload]');
                if (input)
                    input.onchange = () => void invoke(async () => {
                        const file = input.files?.[0];
                        if (!file)
                            return;
                        if (file.size > 131072)
                            throw new Error('Размер CSV ограничен 128 КБ.');
                        const raw = await file.arrayBuffer();
                        let csv;
                        try {
                            csv = new TextDecoder('utf-8', { fatal: true }).decode(raw);
                        }
                        catch {
                            throw new Error('Сохрани файл в кодировке UTF-8.');
                        }
                        const target = panel.querySelector('textarea');
                        if (target)
                            target.value = csv;
                    });
            };
            return edit();
        }
        const { courses } = await opsAPI('courses');
        const list = options(courses.map(c => ({ id: c.id, name: c.title })));
        const selector = `<label>Программа<select name="course" required>${list}</select></label>`;
        const fromTemplate = (id) => document.querySelector('#ops-' + id)?.content.querySelector('select')?.innerHTML || '';
        if (action === 'journal') {
            return form('Экспорт журнала', `<p>CSV для Excel. Разовые работы и курсы, баллы, даты и проверяемые навыки. Черновики и ответы не выгружаются.</p>
    <label>Ученик<select name="student"><option value="">Все мои ученики</option>${fromTemplate('students')}</select></label>
    <label>Курс<select name="course"><option value="">Все работы</option>${list}</select></label>`, 'Скачать CSV', async (v) => {
                const query = new URLSearchParams({ student: String(v.get('student')), course: String(v.get('course')) });
                const result = await opsAPI('ops/journal?' + query);
                download('theoremika-journal.csv', result.csv, 'text/csv;charset=utf-8');
                done('В журнале строк: ' + result.count + '. Храни файл в закрытой папке.');
            });
        }
        if (!courses.length)
            throw new Error('В этой установке нет программ.');
        if (action === 'enroll') {
            return form('Записать на курс', `<p>Ученик: <strong>${esc(name)}</strong>. Уже открытая программа сохранит прежний прогресс.</p>` + selector, 'Открыть доступ', async (v) => {
                const code = String(v.get('course'));
                await opsAPI('courses/' + encodeURIComponent(code) + '/enroll', { studentIds: [student], active: true });
                show('Ученик записан', `<p>${esc(name)} · ${esc(courses.find(c => c.id === code)?.title)}</p><a class="btn primary" href="#courses/${esc(code)}/roster">К группе курса</a>`);
            });
        }
        if (action === 'variants') {
            const groups = fromTemplate('groups');
            if (!groups)
                return show('Распределение вариантов', '<p>Нужна группа с учениками, записанными на курс.</p><a href="#groups" class="btn primary">К группам</a>');
            const edit = () => {
                form('Варианты для группы', `<p>Ученики получат по одному новому варианту. Полные пробники A, C и D распределяются по очереди. Начатые работы и назначенные сроки не меняются.</p>
     <label>Группа<select name="group" required>${groups}</select></label>${selector}
     <label>Срок · время на этом устройстве<input required type="datetime-local" name="due"></label>
     <label class="tick"><input name="exclusive" type="checkbox">Закрыть другие ещё не начатые пробники без срока для этих учеников</label>`, 'Посмотреть распределение', async (v) => {
                    const body = { courseId: v.get('course'), groupId: v.get('group'), dueAt: new Date(String(v.get('due'))).toISOString(), exclusive: v.has('exclusive') };
                    const d = await opsAPI('ops/variants', body);
                    const extras = d.list.reduce((n, x) => n + x.other.length, 0);
                    show('Распределение', `<p>${esc(d.group)} · ${esc(d.course)} · до ${date(d.due)}</p>
       ${extras ? small((d.exclusive ? 'Другие доступы без срока будут закрыты: ' : 'Другие открытые варианты остаются доступны: ') + extras + '.') : ''}
       ${d.list.length ? option('assign', 'Выдать · ' + d.list.length, 'btn primary') : small('Нет подходящих учеников.')}
       ${option('edit', 'Изменить параметры', 'textbtn')}
       ${d.list.map(r => `<div><strong>${esc(r.name)}</strong>${small(r.title)}</div>`).join('')}
       ${d.skip.length ? '<h3>Без изменений</h3>' + d.skip.map(r => `<div>${esc(r.name)}${small(r.reason)}</div>`).join('') : ''}`);
                    handle('edit', async () => edit());
                    handle('assign', async () => {
                        const result = await opsAPI('ops/variants', { ...body, confirm: true, proof: d.proof });
                        refresh = true;
                        done('Назначено вариантов: ' + result.assigned + '. Проверь журнал курса.');
                    });
                });
            };
            return edit();
        }
    });
}
