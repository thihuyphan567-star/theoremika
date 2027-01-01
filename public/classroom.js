import { pupilMap } from './learning.js';
import { esc, icon, href, button, head, back, message, submit, initials, date } from './ui.js';
import { find, hours, labels, line, roster, dateInput } from './hub.js';
export const option = (id, label, active) => `<option value="${esc(id)}" ${id === active ? 'selected' : ''}>${esc(label)}</option>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${esc(value)}">`;
const courseLabel = { oge: 'ОГЭ', base: 'ЕГЭ · База', profile: 'ЕГЭ · Профиль' };
const weekOf = (l) => l.course_id && courseLabel[l.course_id] && l.course_week ? courseLabel[l.course_id] + ' · Неделя ' + l.course_week : '';
function meetingButton(l) {
    if (l.cancelled || !l.meeting_url)
        return '';
    try {
        const url = new URL(l.meeting_url);
        if (url.protocol !== 'https:' || url.username || url.password)
            return '';
        return `<div class="lesson-join"><a class="btn primary" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Подключиться ${icon('arrow', 17)}</a><small>Новая вкладка · ${esc(url.hostname)}</small></div>`;
    }
    catch {
        return '';
    }
}
const person = (h, id) => h.students.find(p => p.id === id);
const people = (h, g) => roster(h, g);
const localDate = (s) => new Date(s).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
const short = (label, action) => button(action, label, 'textbtn');
const groupName = (h, id) => h.groups.find(g => g.id === id)?.name || '';
function participant(h, id) {
    const p = person(h, id), works = h.works.filter(w => w.student === p.id), lastWeek = Date.now() - 604800000;
    const waiting = works.filter(w => w.status === 'pending').length;
    const recent = works.some(w => w.received_at && Date.parse(w.received_at) > lastWeek);
    const feedback = works.some(w => !w.automatic && w.reviewed_at && Date.parse(w.reviewed_at) > lastWeek);
    const label = waiting ? 'На проверке: ' + waiting : recent && !feedback ? 'Нет отклика учителя' : !recent ? 'Нет сдач за неделю' : 'Есть отклик';
    const note = h.notes.find(n => n.student === p.id);
    return href('person/' + p.id, `<span class="avatar">${initials(p.name)}</span><span class="grow"><b>${esc(p.name)}</b><small>${esc(p.enabled === false ? 'Вход закрыт' : note?.action ? note.action + (note.deadline ? ' · ' + note.deadline : '') : label)}</small></span>${icon('arrow', 17)}`, 'entry');
}
export function groups(h, id) {
    const g = h.groups.find(x => x.id === id) || h.groups[0], members = g ? people(h, g.id) : [];
    const options = `<div class="actions">${href('students', icon('key') + ' Доступ')}${button('new-group', icon('plus') + ' Новая группа', 'btn primary')}</div>`;
    const top = `<div class="line page-top">${head('Состав и занятия', 'Группы')}${options}</div>`;
    if (!g)
        return top + '<div class="card"><p>Создай группу и пригласи учеников через раздел «Доступ».</p></div>';
    const sets = h.sets.filter(s => s.group_id === g.id), lessons = h.lessons.filter(l => l.group_id === g.id);
    const add = h.students.filter(p => p.state === 'connected' && p.enabled !== false && !members.includes(p));
    const past = h.memberships.filter(m => m.group_id === g.id && m.left_at);
    return top + `<div class="pills">${h.groups.map(x => href('groups/' + x.id, esc(x.name) + ' · ' + people(h, x.id).length, 'btn ' + (x === g ? 'primary' : ''))).join('')}</div>
 <div class="cols"><div class="stack"><section class="card stack"><div class="line"><h2>План недели</h2>${short('Изменить', 'group:' + g.id)}</div>
 ${g.goal ? `<p class="pre">${esc(g.goal)}</p>` : '<p>Запиши цель недели и запланируй занятия.</p>'}
 <div>${lessons.map(l => href('lesson/' + l.id, `<span class="tile lilac">${icon('calendar')}</span><span class="grow"><b>${esc(l.title)}</b><small>${hours(l)}${weekOf(l) ? ' · ' + esc(weekOf(l)) : ''}</small></span><span class="tag">${l.cancelled ? 'Отмена' : 'Журнал'}</span>`, 'entry inset')).join('')}</div>
 <div class="actions">${button('new-lesson:' + g.id, icon('plus') + ' Запланировать урок', 'btn soft')}${href('schedule', 'Расписание', 'textbtn')}</div></section>
 <section class="card stack"><div class="line"><h2>Домашние работы</h2>${href('compose/' + g.id, 'Собрать комплект', 'btn primary')}</div>
 ${sets.map(s => setCard(h, s.id)).join('') || '<p>Комплектов пока нет.</p>'}</section></div>
 <aside class="card stack"><div class="line"><h2>Состав · ${members.length}</h2>${add.length ? short('+ Добавить', 'add:' + g.id) : href('students', 'Доступ', 'textbtn')}</div>
 ${members.length > 4 ? find('Поиск по ученику') : ''}
 <div>${members.map(p => `<div class="member-row" data-search="${esc(p.name.toLowerCase())}">${participant(h, p.id)}</div>`).join('') || '<p>Нет учеников. Сначала ученик должен принять приглашение.</p>'}<p id="no-results" hidden>Ученик не найден.</p></div>
 ${past.length ? `<details><summary>Прежние участники · ${past.length}</summary>${past.map(m => href('person/' + m.student, esc(person(h, m.student)?.name) + ' · до ' + localDate(m.left_at), 'textbtn')).join('<br>')}</details>` : ''}</aside></div>`;
}
function setCard(h, id) {
    const s = h.sets.find(s => s.id === id);
    const works = h.works.filter(w => w.set_id === s.id), n = new Set(works.map(w => w.student)).size;
    const deadlines = new Set(works.map(w => w.due_at));
    return `<article class="subcard"><b>${esc(s.title)}</b><small>Получателей: ${n} · Сдано: ${works.filter(w => w.latest).length} из ${works.length}<br>
 ${deadlines.size > 1 ? 'Сроки назначены индивидуально' : 'До ' + date(works[0]?.due_at || s.due_at)}</small>
 <div class="actions">${href('queue/' + s.id, 'К работам', 'textbtn')}${short('Перенести срок', 'deadline:' + s.id)}</div></article>`;
}
export function pupil(h, id) {
    const p = person(h, id);
    if (!p)
        return back('groups', 'Группы');
    const periods = h.memberships.filter(m => m.student === id).reverse(), note = h.notes.find(n => n.student === id);
    const works = h.works.filter(w => w.student === id), attendance = h.attendance.filter(a => a.student === id);
    return `${back('groups', 'Группы')}<div class="line page-top">${head('Карточка ученика', esc(p.name))}${p.enabled === false ? href('students', 'Вход закрыт · Доступ', 'btn soft') : href('issue/' + id, 'Личное задание', 'btn primary')}</div>
 <div class="cols"><section class="stack"><div class="card stack"><h2>История групп</h2>${periods.map(m => `<div class="line"><div><b>${esc(groupName(h, m.group_id))}</b><small>${localDate(m.joined_at)} · ${m.left_at ? 'до ' + localDate(m.left_at) : 'занимается'}</small></div>
 ${m.left_at ? '' : short('Перевести', 'transfer:' + m.group_id)}</div>`).join('') || '<p>Нет групп.</p>'}</div>
 ${pupilMap(h.class_learning?.[id])}<h2>Работы · ${works.length}</h2><div class="card flush">${works.map(w => line(w)).join('') || '<p class="empty">Работ пока нет.</p>'}</div></section>
 <aside class="stack"><form id="notes" class="card stack"><h2>Только для меня</h2>${hidden('student', id)}<label>Заметка<textarea name="note" maxlength="3000">${esc(note?.note)}</textarea></label>
 <label>Следующий шаг<input name="action" value="${esc(note?.action)}" maxlength="300"></label>
 <label>Срок<input type="date" name="deadline" value="${esc(note?.deadline)}"></label>${message()}${submit('Сохранить')}</form>
 <div class="card stack"><h2>Посещения</h2>${attendance.map(a => {
        const l = h.lessons.find(l => l.id === a.lesson_id);
        return `<div><b>${esc(l.title)}</b><small>${hours(l)} · ${l.cancelled ? 'Отменён' : labels[a.status]}</small></div>`;
    }).join('') || '<p>Без отметок.</p>'}</div></aside></div>`;
}
export function lesson(h, id) {
    const l = h.lessons.find(x => x.id === id), t = h.user.role === 'teacher';
    if (!l)
        return back('schedule', 'Расписание');
    const linked = h.sets.filter(s => s.lesson_id === l.id), members = roster(h, l.group_id, Date.parse(l.starts_at));
    const works = h.works.filter(w => w.group_id === l.group_id && ['issued', 'clarify'].includes(w.status));
    return `${t ? back('groups/' + l.group_id, 'К группе') : back('schedule', 'Расписание')}
 <div class="line page-top">${head(esc(l.group_name), esc(l.title), (l.cancelled ? 'Отменён · ' : '') + hours(l))}
 ${t ? `<div class="actions">${button('lesson:' + id, l.cancelled ? 'Восстановить' : 'Изменить урок')}${l.cancelled ? '' : short('Отменить урок', 'cancel:' + id)}</div>` : ''}</div>
 <div class="${t ? 'cols' : 'narrow stack'}"><section class="card stack"><h2>${t ? 'Журнал посещений' : 'Как подготовиться'}</h2>
 ${meetingButton(l)}
 ${weekOf(l) ? href('courses/' + l.course_id + '/week/' + l.course_week, esc(weekOf(l)) + ' ' + icon('arrow', 17), 'textbtn') : ''}
 ${l.goal ? `<p class="pre">${esc(l.goal)}</p>` : !t ? '<p>Просмотри задания и запиши вопросы к уроку.</p>' : ''}
 ${t ? `<small>Состав на дату урока. Отметки сохраняются сразу.</small><div>${members.map(p => {
        const current = h.attendance.find(a => a.student === p.id && a.lesson_id === l.id)?.status;
        return `<div class="metric"><b>${esc(p.name)}</b><select class="attendance" data-student="${p.id}" data-old="${current || 'clear'}" aria-label="Посещение: ${esc(p.name)}" ${l.cancelled ? 'disabled' : ''}>${option('clear', 'Без отметки', current)}${Object.entries(labels).map(([v, n]) => option(v, n, current)).join('')}</select></div>`;
    }).join('') || '<p>На эту дату учеников нет.</p>'}</div>${message()}` : works.length ? works.map(w => line(w)).join('') : href('notebook', 'Перейти в тетрадь', 'btn soft')}</section>
 ${t ? `<aside class="card stack"><h2>Задания к уроку</h2><small>Отмена или перенос урока не меняют сроки сдачи.</small>${linked.map(s => setCard(h, s.id)).join('')}
 ${!l.cancelled ? href('compose/' + l.group_id + '~' + l.id, 'Собрать комплект', 'btn primary') : ''}</aside>` : ''}</div>`;
}
export function queue(h, filter) {
    const [set = 'all', slot = 'all', status = 'all', person = 'all'] = filter.split('~');
    const works = h.works.filter(w => set === 'all' || w.set_id === set);
    const slots = [...new Set(works.flatMap(w => w.slot ? [w.slot] : []))].sort((a, b) => a - b);
    const learners = h.students.filter(p => works.some(w => w.student === p.id));
    const rank = { pending: 0, clarify: 1, issued: 2, accepted: 3 };
    const rows = works.filter(w => (slot === 'all' || String(w.slot) === slot) && (status === 'all' || (status === 'late' ? w.late : status === w.status)) && (person === 'all' || w.student === person))
        .sort((a, b) => rank[a.status] - rank[b.status] || (a.slot || 0) - (b.slot || 0) || Date.parse(a.received_at || a.issued_at) - Date.parse(b.received_at || b.issued_at));
    return `<div class="line page-top">${head('Работы учеников', 'Проверка')}${button('refresh', icon('refresh') + ' Обновить')}</div>
 <div class="stack"><div class="filters" id="queue-filters"><label>Комплект<select name="set">${option('all', 'Все работы', set)}${h.sets.map(s => option(s.id, s.title + ' · ' + groupName(h, s.group_id) + ' · ' + date(s.issued_at), set)).join('')}</select></label>
 <label>Номер<select name="slot">${option('all', 'Все номера', slot)}${slots.map(n => option('' + n, '№ ' + n, slot)).join('')}</select></label>
 <label>Состояние<select name="status">${Object.entries({ all: 'Все статусы', pending: 'На проверке', clarify: 'Уточнить', issued: 'Без сдачи', accepted: 'Принято', late: 'Сданы позже' }).map(([id, n]) => option(id, n, status)).join('')}</select></label>
 <label>Ученик<select name="person">${option('all', 'Все ученики', person)}${learners.map(p => option(p.id, p.name, person)).join('')}</select></label></div>
 <div class="line"><h2>Работы · <span id="found">${rows.length}</span></h2>${find('Поиск по имени или задаче')}${href('queue/' + set + '~' + slot + '~pending~' + person, 'На проверке · ' + works.filter(w => w.status === 'pending' && (slot === 'all' || String(w.slot) === slot) && (person === 'all' || w.student === person)).length, 'btn soft')}${button('clear-queue', 'Снять фильтры', 'textbtn')}</div>
 <div class="card flush">${rows.map(w => line(w, true)).join('')}<p class="empty" id="no-results" ${rows.length ? 'hidden' : ''}>Здесь пока нет работ. Измени фильтры или проверь позже.</p></div></div>`;
}
export function dialog(h, name, arg, personId) {
    function form(id, title, fields, label) {
        return `<form class="stack" id="${id}"><h2 id="modal-title">${title}</h2>${fields}${message()}${submit(label)}</form>`;
    }
    if (name === 'group' || name === 'new-group') {
        const g = h.groups.find(x => x.id === arg);
        return form('group', g ? 'Изменить группу' : 'Новая группа', `${hidden('record_id', g?.id || '')}<label>Название<input name="name" required maxlength="80" value="${esc(g?.name)}"></label>
  <label>Цель недели<textarea name="goal" maxlength="700" placeholder="Например, вывести формулу наклона прямой по двум точкам.">${esc(g?.goal)}</textarea></label>`, g ? 'Сохранить' : 'Создать группу');
    }
    if (name === 'add')
        return form('membership', 'Добавить в группу', `${hidden('group_id', arg)}<label>Ученик<select name="student">${h.students.filter(p => p.state === 'connected' && p.enabled !== false && !people(h, arg).includes(p)).map(p => option(p.id, p.name)).join('')}</select></label><small>Ученик не получит уже выданные комплекты автоматически.</small>`, 'Добавить');
    if (name === 'transfer') {
        const choices = h.groups.filter(x => x.id !== arg && !people(h, x.id).some(p => p.id === personId));
        return form('membership', 'Перевести ученика', `${hidden('student', personId)}${hidden('from', arg)}
   <p>${esc(person(h, personId)?.name)} · ${esc(groupName(h, arg))}</p><label>Куда<select name="group_id" required>${option('', 'Выбери действие')}${choices.map(g => option(g.id, g.name)).join('')}${option('leave', 'Выйти из группы без перевода')}</select></label><small>Прежние работы останутся у ученика. Новую группу можно создать в разделе «Группы».</small>`, 'Подтвердить');
    }
    if (name === 'lesson' || name === 'new-lesson') {
        const l = h.lessons.find(x => x.id === arg), tomorrow = new Date(Date.now() + 86400000);
        tomorrow.setHours(17, 0);
        return form('lesson', l ? 'Изменить урок' : 'Новое занятие', `${hidden('group_id', l?.group_id || arg)}${hidden('record_id', l?.id || '')}<label>Тема<input name="title" value="${esc(l?.title)}" required maxlength="120"></label>
   <label>Начало · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}<input name="starts_at" type="datetime-local" value="${dateInput(l ? new Date(l.starts_at) : tomorrow)}" required></label>
   <label>Длительность, мин<input name="duration" type="number" min="5" max="480" required value="${l?.duration || 60}"></label>
   <label>Ссылка на созвон<input type="url" name="meeting_url" inputmode="url" placeholder="https://…" maxlength="2048" value="${esc(l?.meeting_url)}"></label>
   <div class="lesson-link-fields"><label>Курс<select name="course_id">${option('', 'Без привязки') + Object.entries(courseLabel).map(([v, n]) => option(v, n, l?.course_id || '')).join('')}</select></label>
   <label>Неделя курса<select name="course_week">${option('', 'Не выбрана') + Array.from({ length: 21 }, (_, i) => option(String(i + 1), 'Неделя ' + (i + 1), String(l?.course_week))).join('')}</select></label></div>
   <small>Выбери оба поля или оставь пустыми. Занятие появится в календаре выбранной недели.</small>
   <label>Как подготовиться<textarea name="goal" maxlength="700">${esc(l?.goal)}</textarea></label><small>Сроки выдачи не изменятся. Занятие с отметками переносить нельзя.</small>`, l ? 'Сохранить урок' : 'Запланировать');
    }
    if (name === 'deadline') {
        const works = h.works.filter(w => w.set_id === arg);
        return form('deadline', 'Изменить срок', `${hidden('set_id', arg)}
  <label>Получатель<select name="student">${option('', 'Все получатели')}${h.students.filter(p => works.some(w => w.student === p.id)).map(p => option(p.id, p.name + ' · ' + date(works.find(w => w.student === p.id).due_at))).join('')}</select></label>
  <label>Новый срок<input type="datetime-local" name="due_at" required value="${dateInput(new Date(works[0].due_at))}"></label>
  <small>Новый срок применяется ко всем номерам выбранных учеников. Отметки о поздней сдаче пересчитаются.</small>`, 'Изменить срок');
    }
    return '';
}
