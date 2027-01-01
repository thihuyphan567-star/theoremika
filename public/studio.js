import { titles } from './learning.js';
import { esc, icon, href, button, head, back, message, submit, math, shortAnswer } from './ui.js';
import { find, dateInput, roster, hours } from './hub.js';
import { option } from './classroom.js';
import { uuid } from './drafts.js';
const formats = { written: 'Развёрнутый ответ', number: 'Число', choice: 'Один из списка', matrix: 'Матрица 2 × 2' };
export const example = { schemaVersion: 2, sourceId: 'line-lesson', tasks: [
        { externalId: 'slope', type: 'number', title: 'Наклон прямой', prompt: 'Найди угловой коэффициент прямой через A(−1; 5) и B(2; −1).', answer: '-2', hint: 'Вычти координаты в одном и том же порядке.', skill_id: 'slope', familyId: 'two-points', minutes: 4 },
        { externalId: 'why', type: 'written', title: 'Обоснуй знак', prompt: 'Почему у прямой через A(−1; 5) и B(2; −1) коэффициент k отрицателен?', criterion: 'Связать рост x с убыванием y.', minutes: 6 }
    ] };
export const packageLabel = (q) => formats[q.type] + ' · ' + q.minutes + ' мин' + (q.skill_id ? ' · ' + titles[q.skill_id] : q.skill ? ' · ' + esc(q.skill) : '');
const trainingOptions = (q) => option('', 'По метке или без навыка') + Object.entries(titles).map(([v, n]) => option(v, n, q?.skill_id || '')).join('');
const symbols = ['−', '×', '÷', '²', '√', '≠', '≤', '≥', 'π', '1/2', '[1, 0; 0, 1]'];
const formatIcon = { written: 'edit', choice: 'layers', number: 'bolt', matrix: 'matrix' };
export function studio(h) {
    return `<div class="line page-top">${head('Мой банк · ' + h.bank.length, 'Студия заданий')}<div class="actions">${href('import', 'Импорт JSON')}${href('editor', icon('plus') + ' Новое задание', 'btn primary')}</div></div>
 <div class="cols bank-view"><section class="stack">
 ${find('Поиск по названию, условию или навыку')}
 <div class="line bank-filter"><select id="state" aria-label="Навык">${option('', 'Все навыки')}${Object.entries(titles).map(([key, title]) => option(key, title)).join('')}${option('other', 'Без привязки')}</select>
 <select id="format" aria-label="Формат">${option('', 'Все форматы')}${Object.entries(formats).map(([key, title]) => option(key, title)).join('')}</select>
 <small>Найдено: <b id="found">${h.bank.length}</b></small></div>
 <div class="card flush">${h.bank.map(q => `<details class="bank-row" data-version="${q.version}" data-state="${q.skill_id || 'other'}" data-format="${q.type}" data-search="${esc([q.title, q.prompt, q.skill, q.familyId, q.skill_id ? titles[q.skill_id] : ''].join(' ').toLowerCase())}">
 <summary><span class="tile ${q.challenge ? 'sand' : q.type === 'written' ? 'lilac' : 'sky'}">${icon(q.challenge ? 'star' : formatIcon[q.type], 21)}</span><span class="grow"><b>${esc(q.title)}</b><small>${packageLabel(q)} · v${q.ordinal}</small></span>${icon('down', 17)}</summary><div class="stack slim">
 <p class="pre prompt">${math(q.prompt)}</p>${q.options ? `<small>${q.options.map(esc).join(' · ')}</small>` : ''}
 ${q.answer ? `<p>Ключ: ${Array.isArray(q.answer) ? math('[' + q.answer.map(row => row.join(', ')).join('; ') + ']') : math(q.answer)}</p>` : ''}${q.criterion ? `<p>Критерий: ${esc(q.criterion)}</p>` : ''}
 ${q.hint ? `<p>Подсказка: ${esc(q.hint)}</p>` : ''}<small>${q.practice ? q.challenge ? 'Задача со звёздочкой' : 'Доступно для самостоятельной практики' : 'Только по назначению'}${q.familyId ? ' · Семейство: ' + esc(q.familyId) : ''}</small>
 <div class="actions">${href('editor/' + q.version, 'Изменить', 'textbtn')}${href('editor/' + q.version + '~copy', 'Создать вариант', 'textbtn')}${href('compose/~~' + q.version, 'Выдать', 'btn soft')}</div></div>
 </details>`).join('')}<p class="empty" id="no-results" ${h.bank.length ? 'hidden' : ''}>Подходящих заданий пока нет.</p></div></section>
 <aside class="stack"><section class="card stack issue-tip"><span class="tile lilac">${icon('book', 26)}</span><h2>Домашняя работа</h2><p>Собери задания в нужном порядке. Один и тот же номер можно заменить для конкретного ученика.</p>
 ${h.bank.length ? href('compose', 'Собрать комплект ' + icon('arrow', 17), 'btn primary') : href('editor', 'Создать задание', 'btn primary')}
 ${href('students', 'Задание вне группы', 'textbtn')}</section>
 <section class="card stack slim"><h3>Выгрузка задач</h3><p>Скачаются задания из текущего списка с ключами и критериями. Не отправляй этот файл ученикам.</p>${button('export-bank', 'Скачать JSON', 'btn soft')}</section></aside></div>`;
}
export function editFields(type, q) {
    if (type === 'written')
        return `<label>Критерий проверки · виден только тебе<textarea name="criterion" maxlength="3000">${esc(q?.criterion)}</textarea></label>
 <label class="tick"><input name="requires_photo" type="checkbox" ${q?.requires_photo ? 'checked' : ''}>Требовать фото решения</label>`;
    if (type === 'matrix')
        return `<label>Правильная матрица</label><div class="inputgrid">${[0, 1, 2, 3].map(i => `<input name="cell" aria-label="Элемент ${i + 1}" required value="${esc(Array.isArray(q?.answer) ? q.answer.flat()[i] : '')}">`).join('')}</div>`;
    return `${type === 'choice' ? `<label>Варианты · по одному в строке<textarea name="options" required placeholder="Первый вариант&#10;Второй вариант">${esc(q?.options?.join('\n'))}</textarea></label>` : ''}
 <label>Правильный ответ<input name="answer" required placeholder="${type === 'choice' ? 'Точный текст верного варианта' : 'Например, −3/5'}" value="${esc(q?.answer)}"></label>`;
}
export function editor(h, id) {
    const [key, mode] = id.split('~'), q = h.bank.find(x => x.version === key), revise = q && mode !== 'copy', type = q?.type || 'written';
    const access = revise && q.practice ? (q.challenge ? 'challenge' : 'practice') : 'assigned';
    return back('studio', 'Студия') + head('Банк заданий', revise ? 'Новая версия' : q ? 'Новый вариант' : 'Новое задание') + `<div class="cols builder">
 <form id="editor" class="card stack"><input type="hidden" name="externalId" value="${esc(revise ? q.externalId : uuid())}"><input type="hidden" name="sourceId" value="${esc(revise ? q.sourceId : 'editor')}">
 <label>Название<input name="title" maxlength="120" value="${esc(q?.title)}" placeholder="Например, угловой коэффициент" required></label>
 <div class="stack slim"><label>Условие<textarea maxlength="5000" name="prompt" required placeholder="Например, реши 3x + 5 = 14.">${esc(q?.prompt)}</textarea></label>
 <div class="math-tools" role="group" aria-label="Вставить обозначение">${symbols.map((t, i) => button('symbol:' + i, i === 10 ? 'Матрица' : t, 'math-key')).join('')}</div></div>
 <div class="duo"><label>Формат<select name="type">${Object.entries(formats).map(([v, l]) => option(v, l, type)).join('')}</select></label>
 <label>Время, мин<input name="minutes" type="number" value="${q?.minutes || 5}" min="1" max="180" required></label></div>
 <div id="task-fields" class="stack slim">${editFields(type, q)}</div>
 <div class="duo"><label>Навык на карте<select name="skill_id">${trainingOptions(q)}</select></label><label>Семейство<input name="familyId" maxlength="160" placeholder="Например, по таблице" value="${esc(q?.familyId)}"></label></div>
 <small>Для вариантов с разными числами оставь то же семейство. Для нового способа решения укажи другое.</small>
 <label>Доступ<select name="access">${option('assigned', 'Только по назначению', access)}${option('practice', 'Самостоятельная практика', access)}${option('challenge', 'Задача со звёздочкой', access)}</select></label>
 <small>В практику и вызовы допускаются только задания с навыком и автопроверкой.</small>
 <details><summary>Метка и подсказка</summary><div class="stack slim"><label>Метка темы<input name="skill" maxlength="120" value="${esc(q?.skill)}"></label>
 <label>Подсказка ученику<textarea name="hint" maxlength="1000">${esc(q?.hint)}</textarea></label></div></details>
 ${revise ? '<small>Уже выданные версии останутся прежними.</small>' : ''}
 ${message()}${submit('Посмотреть перед сохранением')}</form>
 <aside class="card stack live-preview"><div class="line"><h2>Глазами ученика</h2>${icon('book')}</div><div class="stack" id="live-example"></div></aside></div>`;
}
export function insert(f, i) {
    const field = f.querySelector('[name=prompt]');
    field.setRangeText(symbols[i], field.selectionStart, field.selectionEnd, 'end');
    field.focus();
    livePreview(f);
}
export function livePreview(f) {
    const box = document.querySelector('#live-example');
    if (!box)
        return;
    const pack = editPack(new FormData(f)), q = pack.tasks[0];
    const preview = q.type === 'written' ? '<p>Текст решения или фото страницы' + (q.requires_photo ? ' · фото обязательно' : '') + '</p>' : q.type === 'choice' && !q.options.length ? '<small>Впиши варианты ответа.</small>' : `<fieldset class="choices" disabled>${shortAnswer({ ...q, options: q.options })}</fieldset>`;
    box.innerHTML = `<div><h3>${esc(q.title || 'Название задания')}</h3><small>${formats[q.type]} · ${q.minutes} мин</small></div>
 ${q.prompt ? `<p class="pre prompt">${math(q.prompt)}</p>` : '<p>Здесь появится условие. Дроби и матрицы оформятся автоматически.</p>'}${preview}${q.hint ? `<details><summary>Подсказка</summary><p>${math(q.hint)}</p></details>` : ''}`;
}
export function download(h) {
    const shown = new Set(Array.from(document.querySelectorAll('.bank-row:not([hidden])')).map(row => row.dataset.version));
    const tasks = h.bank.filter(q => shown.has(q.version)).map(({ version, ordinal, ...q }) => q);
    if (!tasks.length || tasks.length > 100) {
        alert('Для экспорта выбери фильтром от 1 до 100 заданий.');
        return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify({ schemaVersion: 2, tasks }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'theoremika-tasks.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function importScreen() {
    return back('studio', 'Студия') + `<div class="narrow">${head('Студия', 'Импорт JSON', 'Можно вставить JSON или выбрать файл. Банк изменится только после подтверждения.')}
 <form id="import" class="card stack"><div class="line"><label>Файл до 1 МБ<input type="file" id="json-file" accept="application/json,.json"></label>${button('example-pack', 'Вставить пример', 'textbtn')}</div>
 <label>Пакет заданий<textarea required name="json" rows="13" spellcheck="false" placeholder='{"tasks": […]}'></textarea></label>
 <small>До 100 заданий. Для новой версии укажи те же sourceId и externalId. Без ID одинаковое содержимое пропускается, изменённое создаёт отдельную задачу.</small>${message()}${submit('Проверить и посмотреть')}</form></div>`;
}
export function editPack(d) {
    const v = (key) => String(d.get(key) || '').trim();
    const type = v('type'), cells = d.getAll('cell');
    const answer = type === 'matrix' ? [cells.slice(0, 2), cells.slice(2)] : v('answer');
    return { sourceId: v('sourceId'), tasks: [{ type, title: v('title'), prompt: v('prompt'), minutes: Number(v('minutes')), externalId: v('externalId'), skill: v('skill'),
                skill_id: v('skill_id') || null, familyId: v('familyId'), practice: ['practice', 'challenge'].includes(v('access')), challenge: v('access') === 'challenge', hint: v('hint'), requires_photo: d.has('requires_photo'), criterion: v('criterion'), answer, options: v('options').split('\n').map(s => s.trim()).filter(Boolean) }] };
}
export function importPreview(items) {
    const labels = { create: 'Новое', skip: 'Без изменений', update: 'Новая версия' };
    return `<form class="stack" id="confirm-import"><h2 id="modal-title">Проверка перед импортом</h2>
 <small>Так ученик увидит условия. Вопросы и правила проверки в заданиях не раскрывают ключ.</small>
 ${items.map(({ index, item: q, action, ordinal }) => `<div class="subcard"><div class="line"><b>№ ${index} · ${esc(q.title)}</b><span class="tag">${labels[action]} · v${ordinal}</span></div>
 <small>${packageLabel(q)}</small><p class="pre prompt">${math(q.prompt)}</p>
 ${q.type === 'written' ? '<p>Текст или фото решения' + (q.requires_photo ? ' · фото обязательно' : '') + '</p>' : `<fieldset class="choices" disabled>${shortAnswer({ ...q, options: q.options || null })}</fieldset>`}</div>`).join('')}
 ${message()}${submit('Подтвердить · ' + items.filter(i => i.action !== 'skip').length + ' изменений')}</form>`;
}
export function compose(h, key) {
    const [gid, lesson, task] = key.split('~'), group = h.groups.find(g => g.id === gid) || h.groups[0];
    if (!group || !h.bank.length)
        return back('studio', 'Студия') + `<section class="card stack"><h2>${group ? 'Сначала добавь задание' : 'Сначала создай группу'}</h2>${group ? href('editor', 'В студию') : href('groups', 'К группам')}</section>`;
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(21, 0);
    const members = roster(h, group.id);
    return back('studio', 'Студия') + head('Домашняя работа', 'Новый комплект') + `<form id="compose" class="cols"><div class="stack">
 <section class="card stack">${hiddenId()}<label>Группа<select name="group_id">${h.groups.map(g => option(g.id, g.name, group.id)).join('')}</select></label>
 <label>Название<input name="title" maxlength="120" required value="${esc(h.bank.find(q => q.version === task)?.title || h.lessons.find(l => l.id === lesson)?.title || '')}"></label>
 <div class="duo"><label>К уроку<select name="lesson_id">${option('', 'Без привязки')}${h.lessons.filter(l => l.group_id === group.id && !l.cancelled).map(l => option(l.id, l.title + ' · ' + hours(l), lesson)).join('')}</select></label>
 <label>Срок сдачи<input name="due_at" type="datetime-local" value="${dateInput(tomorrow)}" required></label></div></section>
 <section class="card stack"><h2>Выбери номера</h2><small>Список формируется в порядке выбора. Стрелками можно поменять номера местами.</small><div class="stack slim" id="chosen-order"></div>
 ${find('Поиск по банку')}<div class="bank-results">${h.bank.map(q => `<label class="tick bank-check" data-search="${esc((q.title + ' ' + q.prompt + ' ' + q.skill).toLowerCase())}"><input name="task" type="checkbox" value="${q.version}" ${q.version === task ? 'checked' : ''}><span><b>${esc(q.title)}</b><small>${packageLabel(q)}</small></span><b data-number="${q.version}"></b></label>`).join('')}<p id="no-results" hidden>Ничего не найдено</p></div></section>
 </div><aside class="card stack"><div class="line"><h2>Получатели</h2>${button('toggle-all', 'Все / снять', 'textbtn')}</div>
 <small>Открой строку ученика, чтобы заменить или пропустить номер.</small>
 <div id="people">${members.map(p => `<div class="destination"><label class="tick"><input type="checkbox" name="students" value="${p.id}" checked>${esc(p.name)}</label>
 <details data-person="${p.id}"><summary>Личная замена</summary><div class="stack slim"></div></details></div>`).join('') || href('groups/' + group.id, 'Добавить учеников', 'btn')}</div>
 <div id="selections" class="notice"></div>${message()}${submit('Предпросмотр комплекта')}</aside></form>`;
}
const hiddenId = () => `<input type="hidden" name="request_id" value="${uuid()}">`;
let order = [];
export function selections(h, form, reset = false) {
    const data = new FormData(form), chosen = data.getAll('task').map(String);
    order = [...(reset ? [] : order).filter(v => chosen.includes(v)), ...chosen.filter(v => reset || !order.includes(v))];
    for (const el of form.querySelectorAll('[data-number]')) {
        const index = order.indexOf(el.dataset.number);
        el.textContent = index < 0 ? '' : '№ ' + (index + 1);
    }
    const sorted = form.querySelector('#chosen-order');
    sorted.innerHTML = order.map((v, i) => {
        const task = h.bank.find(q => q.version === v);
        return `<div class="chosen"><b>${i + 1}</b><span class="grow">${esc(task.title)}</span>
   ${i ? button('move:' + i + '~-1', icon('up', 17) + '<span class="sr">Поднять № ' + (i + 1) + '</span>', 'square') : ''}
   ${i + 1 < order.length ? button('move:' + i + '~1', icon('down', 17) + '<span class="sr">Опустить № ' + (i + 1) + '</span>', 'square') : ''}
   ${button('move:' + i + '~0', icon('close', 17) + '<span class="sr">Убрать № ' + (i + 1) + '</span>', 'square')}</div>`;
    }).join('');
    for (const details of form.querySelectorAll('[data-person]')) {
        const id = details.dataset.person, container = details.querySelector('div');
        details.hidden = !data.getAll('students').includes(id);
        container.innerHTML = order.map((v, i) => {
            const task = h.bank.find(q => q.version === v);
            const name = id + ':' + v, selection = String(data.get(name) ?? v);
            return `<label>№ ${i + 1} · ${esc(task.title)}<select name="${name}">${option(v, 'Как у группы', selection)}${option('none', 'Пропустить номер', selection)}
    ${h.bank.filter(q => q.version !== v).map(q => option(q.version, q.title, selection)).join('')}</select></label>`;
        }).join('') || '<small>Сначала выбери задания.</small>';
    }
    form.querySelector('#selections').textContent = 'Номеров: ' + order.length + ' · Учеников: ' + data.getAll('students').length + ' · Базовый вариант: ' + order.reduce((n, id) => n + (h.bank.find(q => q.version === id)?.minutes || 0), 0) + ' мин';
}
export function move(h, f, arg) {
    const [i, delta] = arg.split('~').map(Number), j = i + delta;
    if (!order[i] || !order[j])
        return;
    if (delta)
        [order[i], order[j]] = [order[j], order[i]];
    else
        f.querySelector('[name=task][value="' + order[i] + '"]').checked = false;
    selections(h, f);
    f.querySelectorAll('.chosen')[Math.min(j, order.length - 1)]?.querySelector('button')?.focus({ preventScroll: true });
}
export function bundle(d) {
    const students = d.getAll('students').map(String), replacements = [];
    for (const student of students)
        for (const [i, v] of order.entries()) {
            const version = d.get(student + ':' + v);
            if (version && version !== v)
                replacements.push({ student, slot: i + 1, version: version === 'none' ? null : version });
        }
    return { id: d.get('request_id'), title: d.get('title'), group_id: d.get('group_id'), lesson_id: d.get('lesson_id') || null, due_at: new Date(String(d.get('due_at'))).toISOString(), students, tasks: order, replacements };
}
export function setPreview(h, rows, title, due) {
    return `<form class="stack" id="confirm-set"><h2 id="modal-title">${esc(title)}</h2>
 <p>Получателей: ${rows.length} · До ${new Date(due).toLocaleString('ru-RU')}</p>
 ${Date.parse(due) < Date.now() ? '<p class="notice">Этот срок уже прошёл. Первая сдача будет отмечена как поздняя.</p>' : ''}
 ${rows.map((r, i) => `<details class="subcard" ${i ? '' : 'open'}><summary>${esc(h.students.find(p => p.id === r.student)?.name)} · ${r.tasks.length} зад. · ${r.minutes} мин</summary>
 ${r.tasks.map(q => `<div class="preview-slot"><b>№ ${q.slot} · ${esc(q.title)}</b><small>${packageLabel(q)}</small><p class="pre">${math(q.prompt)}</p>${q.options ? `<small>${q.options.map(esc).join(' · ')}</small>` : ''}</div>`).join('')}</details>`).join('')}
 ${message()}${submit('Выдать комплект')}</form>`;
}
