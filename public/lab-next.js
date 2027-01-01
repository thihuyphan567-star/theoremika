import { date, esc, icon } from './ui.js';
const scenes = {
    rings: {
        name: 'Прямые', topic: 'График функции', title: 'Через два кольца',
        task: 'Проведи синюю прямую через оба кольца: (−2; 3) и (2; −1).',
        predict: 'Где она пересечёт ось y?',
        options: [['up', 'Выше нуля'], ['same', 'В начале координат'], ['down', 'Ниже нуля']],
        answer: 'up', reason: 'Между кольцами 4 шага вправо и 4 вниз. На полпути, при x = 0, прямая проходит через y = 1.',
        hint: 'Метки A и B можно поставить в центры колец. А получится ли попасть в обе цели, если A находится на оси y?',
        question: 'Почему прямая убывает? Как ты это заметил?',
        start: { ax: -4, ay: -2, bx: 4, by: 2 }
    },
    parallel: {
        name: 'Параллельность', topic: 'Система уравнений', title: 'На одном склоне',
        task: 'Построй через (0; −1) синюю прямую с тем же наклоном, что у оранжевой y = ½x + 1.',
        predict: 'Сколько общих точек будет у этих прямых?',
        options: [['none', 'Ни одной'], ['one', 'Одна точка'], ['all', 'Бесконечно много']],
        answer: 'none', reason: 'При одном и том же x разность высот всегда равна 2. Поэтому прямые нигде не пересекутся.',
        hint: 'От (0; −1) отступи на две клетки вправо. На сколько клеток нужно подняться, чтобы повторить наклон оранжевой прямой?',
        question: 'Какие коэффициенты двух прямых совпали, а какие различаются?',
        start: { ax: -4, ay: 3, bx: 4, by: -1 }
    },
    area: {
        name: 'Площадь', topic: 'Геометрия', title: 'Та же площадь?',
        task: 'Основание AB длиной 6 закреплено. Поставь C и C′ по разные стороны от AB, чтобы площадь каждого треугольника равнялась 12.',
        predict: 'Что будет с площадью, если сдвинуть C вдоль горизонтали?',
        options: [['up', 'Увеличится'], ['same', 'Не изменится'], ['down', 'Уменьшится']],
        answer: 'same', reason: 'Площадь зависит от основания и высоты, а не от наклона боковых сторон. При высоте 4 вершины лежат на прямых y = 2 и y = −6.',
        hint: 'Площадь равна половине произведения основания и высоты. Высоту отсчитывай от прямой y = −2, а не от оси x.',
        question: 'Почему сдвиг вершины вдоль основания не меняет площадь?',
        start: { ax: -1, ay: 3, bx: 2, by: -4 }
    }
};
const keys = ['rings', 'parallel', 'area'];
function fresh(scene) {
    return { scene, points: { ...scenes[scene].start }, guess: null, selected: 'a', history: [], strokes: [], pen: false,
        helper: false, formula: true, table: false, hint: false, checked: false, reflection: '', posting: false };
}
const n = (v) => String(v).replace('-', '−');
function gcd(x, y) { return y ? gcd(y, x % y) : x; }
function frac(x, y) {
    const g = gcd(Math.abs(x), Math.abs(y));
    if (!y)
        return 'не определено';
    return n(x / g * Math.sign(y)) + (g === Math.abs(y) ? '' : '/' + Math.abs(y / g));
}
function equation({ ax, ay, bx, by }) {
    const dx = bx - ax, dy = by - ay, c = ay * dx - dy * ax;
    if (dx === 0)
        return dy ? 'x = ' + n(ax) : 'Точки совпали';
    if (dy === 0)
        return 'y = ' + n(ay);
    const a = dy === dx ? '' : dy === -dx ? '−' : Math.abs(2 * dy) === Math.abs(dx) ? (dy * dx < 0 ? '−½' : '½') :
        frac(dy, dx) + (dy % dx ? ' · ' : '');
    return 'y = ' + a + 'x' + (c ? (c * dx > 0 ? ' + ' : ' − ') + frac(Math.abs(c), Math.abs(dx)) : '');
}
function solution(s, p) {
    const { ax, ay, bx, by } = p;
    if (ax === bx && ay === by)
        return false;
    switch (s) {
        case 'rings': return ay === 1 - ax && by === 1 - bx;
        case 'parallel': return 2 * ay === ax - 2 && 2 * by === bx - 2;
        case 'area': return ay !== by && Math.abs(ay + 2) === 4 && Math.abs(by + 2) === 4;
    }
}
function target(x, y, { ax, ay, bx, by }) {
    return (y - ay) * (bx - ax) === (x - ax) * (by - ay);
}
function metrics(s, p) {
    const { ax, ay, bx, by } = p, dx = bx - ax, dy = by - ay;
    const ca = Math.abs(ay + 2), cb = Math.abs(by + 2);
    if (s === 'area')
        return {
            formula: `S₁ = ${3 * ca}   ·   S₂ = ${3 * cb}`,
            status: `Высоты: ${ca} и ${cb}`,
            tip: ca !== 4 || cb !== 4 ? 'Сравни обе высоты. При основании 6 для площади 12 нужна высота 4.' : 'Вершины на одной стороне. Отложи ту же высоту вниз от основания.'
        };
    if (s === 'parallel') {
        const sameSlope = 2 * dy === dx;
        const coincident = sameSlope && 2 * ay === ax + 2;
        // 2y - x = 2 on the reference line. Solve algebraically, even off-screen.
        const d = 2 * dy - dx, l = 2 + ax - 2 * ay;
        return {
            formula: equation(p),
            status: sameSlope ? (coincident ? 'Совпадение' : 'Нет общих точек') :
                `Пересечение: (${frac(ax * d + dx * l, d)}; ${frac(ay * d + dy * l, d)})`,
            tip: !sameSlope ? 'Наклоны различаются. Сравни, как меняется y, когда x увеличивается на 2.' :
                'Наклон верный. Теперь сдвинь обе точки так, чтобы прямая прошла через кольцо.'
        };
    }
    const hits = Number(target(-2, 3, p)) + Number(target(2, -1, p));
    return {
        formula: equation(p),
        status: `Попаданий: ${hits} из 2`,
        tip: hits === 1 ? 'Одна цель уже на прямой. Закрепи там одну точку и подбери положение второй.' : 'Пока обе цели в стороне. Начни с одного кольца и посмотри, куда повернётся прямая.'
    };
}
const X = (x) => 40 * x, Y = (y) => -40 * y;
const point = (x, y) => `${X(x)},${Y(y)}`;
function line(p, cl) {
    const { ax, ay, bx, by } = p;
    return `<path class="${cl}" d="M${point(ax - 30 * (bx - ax), ay - 30 * (by - ay))} L${point(ax + 30 * (bx - ax), ay + 30 * (by - ay))}"/>`;
}
function ring(x, y, hit) {
    return `<g transform="translate(${point(x, y)})" class="ln-ring${hit ? ' is-hit' : ''}"><circle r="20"/><circle r="4"/></g>`;
}
function label(s, key) {
    return s === 'area' ? (key === 'a' ? 'C' : 'C′') : key.toUpperCase();
}
function handle(m, key, mini) {
    const { points: p, scene: s } = m;
    const pos = point(p[key === 'a' ? 'ax' : 'bx'], p[key === 'a' ? 'ay' : 'by']);
    const active = !mini && key === m.selected && m.guess && !m.pen;
    return `<g transform="translate(${pos})" class="ln-node ${key === 'b' && s === 'area' ? 'ln-coral' : ''}${active ? ' is-active' : ''}" data-ln-node="${key}">
    <circle r="26" class="ln-handle"/><circle r="21" class="ln-halo"/><circle r="15" class="ln-core"/>
    <text y="6" text-anchor="middle">${label(s, key)}</text></g>`;
}
function drawing(m, mini = false) {
    const { scene: s, points: p } = m;
    const { ax, ay, bx, by } = p;
    let shape = '';
    if (s === 'area') {
        const poly = (x, y, k) => `<path class="ln-poly ${k}" d="M-120,80L${point(x, y)}L120,80Z"/>`;
        shape = poly(ax, ay, '') + poly(bx, by, 'ln-coral') +
            '<path class="ln-base" d="M-120,80H120"/><circle class="ln-fixed" cx="-120" cy="80" r="6"/><circle class="ln-fixed" cx="120" cy="80" r="6"/><text class="ln-label" x="-142" y="87">A</text><text class="ln-label" x="130" y="87">B</text>';
        if (m.helper)
            shape += `<path class="ln-construction" d="M-260,80H260 M${point(ax, ay)}V80 M${point(bx, by)}V80"/>`;
    }
    else {
        if (m.helper) {
            shape += `<path class="ln-triangle" d="M${point(ax, ay)}H${X(bx)}V${Y(by)}Z"/><path class="ln-construction" d="M${point(ax, ay)}H${X(bx)}V${Y(by)}"/>`;
        }
        if (s === 'parallel')
            shape += line({ ax: 0, ay: 1, bx: 2, by: 2 }, 'ln-ref');
        shape += line(p, 'ln-main');
        const hits = s === 'rings' ? [[-2, 3], [2, -1]] : [[0, -1]];
        for (const [x, y] of hits)
            shape += ring(x, y, target(x, y, p));
    }
    return shape + handle(m, m.selected === 'a' ? 'b' : 'a', mini) + handle(m, m.selected, mini);
}
const ticks = Array.from({ length: 13 }, (_, i) => i - 6).map(t => t
    ? `<text x="${X(t)}" y="24" text-anchor="middle">${n(t)}</text><text x="-9" y="${Y(t) + 6}" text-anchor="end">${n(t)}</text>`
    : '<text x="-9" y="24" text-anchor="end">0</text>').join('');
function graph(m, id, mini = false) {
    return `<div class="ln-board"><svg class="ln-svg" viewBox="-288 -288 576 576" role="img"
    ${mini ? 'aria-label="Сохранённое построение"' : 'tabindex="0" aria-label="Координатная плоскость" aria-describedby="ln-description"'}
    xmlns="http://www.w3.org/2000/svg">
    <defs><pattern id="grid-${id}" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M0 40V0H40" fill="none" stroke="#d7dded" stroke-width="2"/></pattern></defs>
    <rect x="-1100" y="-288" width="2200" height="576" fill="url(#grid-${id})"/>
    <path class="ln-axes" d="M-1100 0H1100 M0 -288V288 M-5 -264L0 -274L5 -264M265 -5L275 0L265 5"/>
    <g class="ln-ticks">${ticks}<text x="265" y="-14">x</text><text x="14" y="-260">y</text></g>
    <g class="ln-figure">${drawing(m, mini)}</g><g class="ln-ink"></g>
    </svg></div>`;
}
const art = {
    cube: '<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10M3 13 15 4"/>',
    rings: '<path d="M4 20 20 4"/><circle cx="8" cy="16" r="2.1"/><circle cx="16" cy="8" r="2.1"/>',
    parallel: '<path d="M3 15 16 3M8 21 21 9"/>',
    area: '<path d="M3 19 14 4 21 19Z"/><path d="M14 4V19M11 19V16H14" stroke-dasharray="2 3"/>',
    fence: '<path d="m3 6 9-4 9 4-9 4zM3 6v11l9 5 9-5V6M12 10v12M8 9v10m8-10v10"/>',
    undo: '<path d="M5 10h10a5 5 0 0 1 0 10h-5M9 5l-5 5 5 5"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10H21M9 4V20"/>',
    formula: '<path d="M5 21c7 0 1-18 9-18M4 9h9m0 4 7 7m0-7-7 7"/>',
    hide: '<path d="m3 3 18 18M10 5q8-1 12 7l-3 4M5 7l-3 5q4 8 14 7m-6-9a3 3 0 0 0 4 4"/>',
    controls: '<path d="M5 4v16M3 17h18M10 14 20 4"/>',
    compare: '<path d="M4 18h16M4 6 20 18M4 6v12" stroke-dasharray="3 3"/><circle cx="4" cy="6" r="2"/>',
    light: '<path d="M9 18h6M10 21h4M8 15C8 13 5 13 5 9a7 7 0 0 1 14 0c0 4-3 4-3 6M10 9q0-2 2-2"/>'
};
function glyph(key, size = 19) {
    return art[key] ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[key]}</svg>` : icon(key, size);
}
const button = (key, body, cl = '', attrs = '') => `<button type="button" class="ln-btn ${cl}" data-ln="${key}" ${attrs}>${body}</button>`;
const pressed = (on) => `aria-pressed="${on}"`;
function sceneMenu(s, history) {
    return `<div class="ln-heading"><h1>Лаборатория</h1>
    ${button('saved', glyph('book') + (history ? 'К опытам' : 'Мои опыты'), 'ln-archive', pressed(history))}
    </div><div class="ln-menu" role="group" aria-label="Выбери опыт">
    ${keys.map(k => button('scene:' + k, glyph(k, 20) + scenes[k].name, '', pressed(!history && s === k))).join('')}
    <button class="ln-btn" type="button" data-do="fence">${glyph('fence')}24 метра ограды</button>
    <a class="ln-btn ln-cube-link" href="#section">${glyph('cube')}Разрежь куб</a>
    </div>`;
}
const pointName = (m, k) => {
    const { points: p } = m;
    return label(m.scene, k) + ` (${n(k === 'a' ? p.ax : p.bx)}; ${n(k === 'a' ? p.ay : p.by)})`;
};
function coordinates(m) {
    return `<div class="ln-coords">
    <div class="ln-points" role="group" aria-label="Активная точка">
    ${['a', 'b'].map(k => button('point:' + k, pointName(m, k), '', pressed(m.selected === k))).join('')}
    </div>
    ${['x', 'y'].map(axis => `<div class="ln-stepper">
      ${button('step:' + axis + ':-1', '−', '', `aria-label="Уменьшить ${axis}"`)}
      <label>${axis}<input type="number" step="1" min="-6" max="6" data-ln-axis="${axis}" aria-label="Координата ${axis} активной точки"></label>
      ${button('step:' + axis + ':1', '+', '', `aria-label="Увеличить ${axis}"`)}
    </div>`).join('')}
    </div>`;
}
function table(m) {
    const { points: { ax, ay, bx, by } } = m;
    const dx = bx - ax, dy = by - ay;
    const rows = m.scene === 'area' ?
        [['Вершина', 'C', 'C′'], ['Высота', String(Math.abs(ay + 2)), String(Math.abs(by + 2))], ['Площадь', String(3 * Math.abs(ay + 2)), String(3 * Math.abs(by + 2))]] :
        dx === 0 ? [['x', n(ax), n(ax), n(ax)], ['y', '−2', '0', '2']] :
            [['x', '−2', '0', '2'], ['y', ...[-2, 0, 2].map(x => frac(ay * dx + dy * (x - ax), dx))]];
    if (m.scene === 'parallel' && dx)
        rows.push(['½x + 1', '0', '1', '2']);
    return `<table aria-label="Таблица наблюдений">${rows.map(([t, ...cells]) => `<tr><th scope="row">${t}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
}
function guessPic(s, k) {
    const place = k === 'up' ? 7 : k === 'same' ? 15 : 23;
    const graph = s === 'parallel'
        ? `<path stroke="#db592b" d="M4 19 34 4"/><path d="${k === 'none' ? 'M4 27 34 12' : k === 'all' ? 'M4 19 34 4' : 'M4 4 34 23'}" ${k === 'all' ? 'stroke-dasharray="4 5"' : ''}/>`
        : s === 'area'
            ? `<path stroke="#db592b" stroke-dasharray="2 3" d="M3 27 10 15 35 27Z"/><path d="M3 27 24 ${place} 35 27Z"/>`
            : `<path stroke="#929bb1" stroke-width="1.5" d="M3 15H35M19 1V29"/><path d="M5 ${place + 5} 33 ${place - 5}"/><circle cx="19" cy="${place}" r="2.5" fill="#fff"/>`;
    return `<svg width="38" height="30" viewBox="0 0 38 30" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${graph}</svg>`;
}
function controls(m) {
    const editable = !!m.guess && !m.posting && !m.saved;
    const legend = m.scene === 'area' ? 'Вершина C′' : m.scene === 'parallel' ? 'y = ½x + 1' : 'Кольца';
    return `<div class="ln-canvas">
    <div class="ln-toolrow">
      <div class="ln-key"><span>${m.scene === 'area' ? 'Вершина C' : 'Прямая AB'}</span><span class="ln-warm">${legend}</span></div>
      ${editable ? `<div class="ln-tools">
        ${button('pen', glyph('edit') + '<span>Перо</span>', '', pressed(m.pen) + ' aria-label="Перо" title="Перо"')}
        ${button('undo', glyph('undo'), '', 'aria-label="Отменить действие" title="Отменить действие"')}
        ${button('reset', glyph('refresh'), '', 'aria-label="Восстановить начальные точки" title="Восстановить начальные точки"')}
      </div>` : `<span class="ln-static">${glyph('controls')}<span>Шаг сетки: 1</span></span>`}
    </div>
    ${graph(m, 'current')}
    <div class="ln-bottom">${editable ? coordinates(m) : ''}
      <p class="ln-description" id="ln-description"></p>
      <span class="sr" id="ln-shortcuts">Пробел переключает активную точку. Стрелки сдвигают её на одну клетку. Отмена действия: Ctrl + Z.</span>
    </div>
  </div>`;
}
function intro(m) {
    const info = scenes[m.scene];
    return `<div class="ln-intro"><span class="ln-type">${glyph(m.scene, 18)}${info.topic}</span>
    <h2>${info.title}</h2><p>${info.task}</p></div>`;
}
function predict(m) {
    const info = scenes[m.scene];
    return `<div class="ln-forecast">
      <h3>${info.predict}</h3>
      <div class="ln-choices" role="group" aria-label="Твой прогноз">${info.options.map(([k, t]) => button('guess:' + k, guessPic(m.scene, k) + `<span>${t}</span><i></i>`)).join('')}</div>
      <p>Выбери прогноз, чтобы начать. За ошибку баллы не снимаются.</p>
    </div>`;
}
function guessed(m) {
    return scenes[m.scene].options.find(([g]) => m.guess === g)?.[1] || '';
}
function result(m) {
    const info = scenes[m.scene], matched = m.guess === info.answer;
    return `<div class="ln-success" role="status"><h3>${glyph('check')}Построение верное</h3>
    <p>${matched ? 'Прогноз подтвердился.' : `Прогноз не совпал. Верный ответ: «${info.options.find(([k]) => k === info.answer)?.[1]}».`}
    ${info.reason}</p></div>`;
}
function panel(m) {
    if (!m.guess)
        return predict(m);
    const area = m.scene === 'area', success = m.checked && solution(m.scene, m.points);
    const info = scenes[m.scene];
    const body = success ?
        `<p class="ln-final">${metrics(m.scene, m.points).formula}</p>` + result(m) + (m.saved ?
            `<p class="ln-savedtext">${esc(m.reflection)}</p>
      ${button('saved', glyph('book') + 'Открыть мои опыты', 'ln-primary')}
      ${button('new', 'Повторить опыт', 'ln-wide')}` :
            `<label class="ln-note">${info.question}
      <textarea maxlength="500" rows="3" id="ln-answer" placeholder="Мой вывод…" ${m.posting ? 'disabled' : ''}>${esc(m.reflection)}</textarea></label>
      <p class="ln-small">Сохранятся точки, прогноз и вывод. Рисунки пером в запись не входят.</p>
      <div role="alert" id="ln-error"></div>
      ${button('save', glyph('book') + (m.posting ? 'Сохраняем…' : 'Сохранить опыт'), 'ln-primary', m.posting ? 'disabled' : '')}`) :
        `<div class="ln-visual">
      <div class="ln-live"><b class="ln-equation"></b>
        ${button('formula', glyph(m.formula ? 'hide' : 'formula'), '', pressed(m.formula) + ` aria-label="${m.formula ? 'Скрыть' : 'Показать'} формулу" title="${m.formula ? 'Скрыть' : 'Показать'} формулу"`)}
      </div>
      <p class="ln-status" aria-live="polite"></p>
      <div class="ln-options">
        ${button('helper', glyph('compare') + (area ? 'Высоты' : 'Приращения'), '', pressed(m.helper))}
        ${button('table', glyph('table') + 'Таблица', '', pressed(m.table))}
      </div>
      <div class="ln-delta"></div><div class="ln-table"></div>
    </div>
    <div class="ln-feedback" role="status"></div>
    ${button('check', glyph('check') + 'Проверить построение', 'ln-primary')}
    ${button('hint', glyph('light') + (m.hint ? 'Скрыть подсказку' : 'Подсказка'), 'ln-wide', `aria-expanded="${m.hint}"`)}
    ${m.hint ? `<p class="ln-help">${info.hint}</p>` : ''}`;
    return `<div class="ln-forecast">
      <div class="ln-guessrow"><p>Прогноз: <b>${guessed(m)}</b></p>${m.posting || m.saved ? '' : button('new', 'Заново', 'ln-link', 'title="Новый прогноз и построение"')}</div>
      ${body}
    </div>`;
}
function workspace(m) {
    return `<div class="ln-work ${m.guess ? 'is-building' : ''}">${controls(m)}
    <div class="ln-side">${intro(m)}<div class="ln-panel">${panel(m)}</div></div></div>`;
}
function archive(list) {
    if (!list.length)
        return `<div class="ln-empty">${glyph('book', 34)}<h2>Пока нет сохранённых опытов</h2>
    <p>Проверь свой чертёж и запиши вывод. Здесь можно будет сравнить результат с первым прогнозом.</p>
    ${button('saved', 'Перейти к опытам', 'ln-primary')}</div>`;
    return `<div class="ln-books"><h2>Мои опыты</h2><p>Последние записи этого аккаунта, до 30 опытов.</p>
    <div class="ln-records">${list.map((row, i) => {
        const m = fresh(row.experiment);
        m.guess = row.prediction;
        m.points = { ax: row.ax, ay: row.ay, bx: row.bx, by: row.by };
        const meta = metrics(m.scene, m.points);
        return `<article class="ln-entry">
        ${graph(m, 'archive' + i, true)}
        <div class="ln-record"><small>${esc(date(row.createdAt))}</small><h3>${scenes[m.scene].title}</h3>
        <p>${pointName(m, 'a')} · ${pointName(m, 'b')}</p>
        <strong>${meta.formula}</strong>
        <details><summary>Прогноз и вывод</summary>
          <p>${scenes[m.scene].predict}</p>
          <p>Прогноз: <b>${guessed(m)}</b></p>
          ${result(m)}
          <p class="ln-savedtext">${esc(row.reflection)}</p>
          ${button('scene:' + m.scene, 'К этому опыту', 'ln-link')}</details></div>
        </article>`;
    }).join('')}</div></div>`;
}
function startScene() {
    return keys.find(k => location.hash === '#lab/' + k) || 'rings';
}
function loading() {
    return '<p class="ln-loading" role="status">Загружаем записи…</p>';
}
export function labPage(_account) {
    const s = startScene(), history = location.hash === '#lab/saved';
    return `<section id="lab-next">${sceneMenu(s, history)}
    <div id="ln-view">${history ? loading() : workspace(fresh(s))}</div></section>`;
}
export function bindLab(api, note) {
    const root = document.querySelector('#lab-next');
    if (!root || root.dataset.bound)
        return;
    root.dataset.bound = '1';
    const page = root;
    const $ = (s) => page.querySelector(s);
    const states = { rings: fresh('rings'), parallel: fresh('parallel'), area: fresh('area') };
    let m = states[startScene()], saved = location.hash === '#lab/saved', epoch = 0;
    let drag;
    function redraw() {
        drag = undefined;
        page.innerHTML = sceneMenu(m.scene, saved) + `<div id="ln-view">${saved ? loading() : workspace(m)}</div>`;
        if (saved)
            void load();
        else
            update();
    }
    async function load() {
        const request = ++epoch;
        try {
            const data = await api('lab');
            if (!page.isConnected || request !== epoch || !saved)
                return;
            const records = data.snapshots.filter(row => keys.includes(row.experiment) && solution(row.experiment, row));
            $('#ln-view').innerHTML = archive(records);
        }
        catch {
            if (page.isConnected && request === epoch && saved)
                $('#ln-view').innerHTML = `<div class="ln-empty"><p role="alert">Не удалось загрузить записи. Проверь соединение и вход в аккаунт.</p>${button('reload', 'Повторить', 'ln-primary')}</div>`;
        }
    }
    function focusOn(selector) {
        const target = $(selector);
        if (!target)
            return;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest' });
    }
    page.addEventListener('click', event => {
        const target = event.target;
        if (!saved && !m.guess && target.closest('.ln-svg'))
            return focusOn('.ln-choices button');
        const action = target.closest('[data-ln]');
        if (!action || drag)
            return;
        const [key, arg, val] = action.dataset.ln.split(':');
        if (key === 'saved')
            return visit(saved ? m.scene : 'saved');
        if (key === 'reload')
            return void load();
        if (key === 'scene' && keys.includes(arg))
            return visit(arg);
        if (saved || m.posting)
            return;
        if (key === 'new') {
            if (!m.saved && m.reflection.trim() && !window.confirm('Начать заново? Несохранённый вывод будет удалён.'))
                return;
            m = states[m.scene] = fresh(m.scene);
            redraw();
            focusOn('.ln-choices button');
            return;
        }
        if (!m.guess && key === 'guess' && scenes[m.scene].options.some(([k]) => k === arg)) {
            m.guess = arg;
            redraw();
            focusOn('.ln-svg');
            return;
        }
        if (!editable())
            return;
        switch (key) {
            case 'point':
                m.selected = arg === 'b' ? 'b' : 'a';
                m.pen = false;
                update();
                break;
            case 'step':
                m.pen = false;
                change(arg === 'x' ? Number(val) : 0, arg === 'y' ? Number(val) : 0);
                break;
            case 'pen':
                m.pen = !m.pen;
                update();
                break;
            case 'undo':
                undo();
                break;
            case 'reset':
                remember({ points: m.points });
                m.points = { ...scenes[m.scene].start };
                m.checked = false;
                m.pen = false;
                panelOnly();
                break;
            case 'helper':
            case 'formula':
            case 'table':
            case 'hint':
                m[key] = !m[key];
                panelOnly();
                focusOn('[data-ln="' + key + '"]');
                break;
            case 'check':
                m.checked = true;
                m.pen = false;
                panelOnly();
                if (solution(m.scene, m.points))
                    $('.ln-success').scrollIntoView({ block: 'nearest' });
                else
                    focusOn('[data-ln="check"]');
                break;
            case 'save':
                void save();
                break;
        }
    });
    page.addEventListener('input', event => {
        const el = event.target;
        if (el.id === 'ln-answer' && editable()) {
            m.reflection = el.value;
            $('#ln-error').textContent = '';
        }
    });
    page.addEventListener('change', event => {
        const el = event.target, axis = el.dataset.lnAxis;
        if (!axis || !editable())
            return;
        const v = el.valueAsNumber;
        if (!Number.isInteger(v) || v < -6 || v > 6) {
            update();
            textFeedback('Укажи целое число от −6 до 6.');
            return;
        }
        const p = m.points;
        m.pen = false;
        move(axis === 'x' ? v : m.selected === 'a' ? p.ax : p.bx, axis === 'y' ? v : m.selected === 'a' ? p.ay : p.by);
    });
    page.addEventListener('keydown', event => {
        const el = event.target;
        if (!saved && !m.guess && el.matches('.ln-svg') && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            focusOn('.ln-choices button');
            return;
        }
        if (el.matches('[data-ln-axis]') && event.key === 'Enter') {
            event.preventDefault();
            el.blur();
            return;
        }
        if (el.matches('input,textarea') || !editable() || drag)
            return;
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            undo();
            return;
        }
        if (!el.closest('.ln-svg,.ln-points'))
            return;
        if (event.key === ' ' || event.key === 'Enter') {
            if (el.closest('.ln-svg')) {
                event.preventDefault();
                m.selected = m.selected === 'a' ? 'b' : 'a';
                update();
            }
            return;
        }
        const direction = { ArrowDown: [0, -1], ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        const step = direction[event.key];
        if (step) {
            event.preventDefault();
            m.pen = false;
            change(...step);
        }
    });
    function coord(event) {
        const svg = $('.ln-svg'), ine = svg.getScreenCTM().inverse();
        const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(ine);
        return [Math.round(pt.x), Math.round(pt.y)];
    }
    page.addEventListener('pointerdown', event => {
        const svg = event.target.closest('.ln-svg');
        if (!svg || !editable() || !event.isPrimary || event.button !== 0 || drag)
            return;
        const start = coord(event);
        const node = event.target.closest('[data-ln-node]')?.dataset.lnNode;
        const mode = m.pen ? 'pen' : node ? 'move' : 'tap';
        if (node && !m.pen)
            m.selected = node === 'a' ? 'a' : 'b';
        drag = { id: event.pointerId, mode, start, before: m.points, path: 'M' + start.join(',') };
        svg.setPointerCapture(event.pointerId);
        if (mode !== 'tap')
            event.preventDefault();
        if (mode === 'move')
            update();
    });
    page.addEventListener('pointermove', event => {
        if (!drag || drag.id !== event.pointerId || !editable())
            return;
        const [x, y] = coord(event);
        if (drag.mode === 'move') {
            const { before: p, start } = drag;
            move((m.selected === 'a' ? p.ax : p.bx) + (x - start[0]) / 40, (m.selected === 'a' ? p.ay : p.by) - (y - start[1]) / 40, false);
        }
        if (drag.mode === 'pen' && drag.path.length < 24000) {
            drag.path += 'L' + x + ',' + y;
            const ink = $('.ln-ink');
            let path = ink.querySelector('path.ln-sketch');
            if (!path) {
                path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('class', 'ln-sketch');
                ink.append(path);
            }
            path.setAttribute('d', drag.path);
        }
    });
    function finish(event) {
        if (!drag || drag.id !== event.pointerId)
            return;
        const op = drag;
        drag = undefined;
        if (!editable())
            return;
        if (event.type === 'pointerup') {
            const [x, y] = coord(event);
            if (op.mode === 'tap' && Math.hypot(x - op.start[0], y - op.start[1]) < 12)
                move(x / 40, -y / 40);
            if (op.mode === 'pen') {
                remember({ before: m.strokes });
                m.strokes = [...m.strokes.slice(-39), op.path + 'L' + x + ',' + y];
            }
        }
        if (op.mode === 'move' && op.before !== m.points)
            remember({ points: op.before });
        if (op.mode !== 'tap')
            update();
    }
    page.addEventListener('pointerup', finish);
    page.addEventListener('pointercancel', finish);
    page.addEventListener('lostpointercapture', finish);
    function visit(next) {
        ++epoch;
        saved = next === 'saved';
        if (next !== 'saved')
            m = states[next];
        const hash = next === 'rings' ? '#lab' : '#lab/' + next;
        history.replaceState(history.state, '', hash);
        redraw();
        page.scrollIntoView({ block: 'start' });
    }
    function panelOnly() {
        $('.ln-panel').innerHTML = panel(m);
        update();
    }
    function textFeedback(text) {
        const box = $('.ln-feedback');
        if (box)
            box.textContent = text;
        else
            note(text);
    }
    function update() {
        if (saved)
            return;
        const { points: p, selected: k, scene: s } = m;
        const info = metrics(s, p), dx = p.bx - p.ax, dy = p.by - p.ay;
        const svg = $('.ln-svg');
        svg.classList.toggle('is-pen', m.pen);
        svg.classList.toggle('is-ready', !!m.guess && !m.posting && !m.saved);
        svg.setAttribute('aria-describedby', !m.guess || m.posting || m.saved ? 'ln-description' : 'ln-description ln-shortcuts');
        svg.setAttribute('aria-label', `Чертёж: ${pointName(m, 'a')}, ${pointName(m, 'b')}. ${m.guess && m.formula ? info.formula : ''}`);
        $('.ln-figure').innerHTML = drawing(m);
        $('.ln-ink').innerHTML = m.strokes.map(d => `<path d="${d}"/>`).join('');
        const description = $('#ln-description');
        if (!m.guess) {
            description.textContent = 'Выбери прогноз, затем передвинь точки на сетке.';
            return;
        }
        if (m.posting || m.saved) {
            description.textContent = `${pointName(m, 'a')} · ${pointName(m, 'b')} · ${info.formula}`;
            return;
        }
        const pen = $('[data-ln="pen"]');
        pen.setAttribute('aria-pressed', String(m.pen));
        $('[data-ln="undo"]').disabled = !m.history.length;
        description.textContent = m.pen ? 'Рисуй на сетке. Чтобы снова двигать точки, выключи перо.' :
            `Перетащи ${label(s, k)}, коснись сетки или используй стрелки клавиатуры. Координаты от −6 до 6.`;
        for (const key of ['a', 'b']) {
            const el = $('[data-ln="point:' + key + '"]');
            el.textContent = pointName(m, key);
            el.setAttribute('aria-pressed', String(key === k));
        }
        for (const axis of ['x', 'y']) {
            const v = p[(k + axis)];
            const input = $('[data-ln-axis="' + axis + '"]');
            input.value = String(v);
            $('[data-ln="step:' + axis + ':-1"]').disabled = v <= -6;
            $('[data-ln="step:' + axis + ':1"]').disabled = v >= 6;
        }
        if ($('.ln-equation')) {
            $('.ln-equation').textContent = m.formula ? info.formula : 'Формула скрыта';
            $('.ln-status').textContent = info.status;
            $('.ln-delta').textContent = m.helper ? (s === 'area' ? 'S = ½ · 6 · h' : `Δx = ${n(dx)} · Δy = ${n(dy)} · ${dx ? 'k = ' + frac(dy, dx) : 'вертикаль'}`) : '';
            $('.ln-table').innerHTML = m.table ? table(m) : '';
            $('.ln-feedback').textContent = m.checked ? info.tip : '';
        }
    }
    function remember(move) {
        m.history.push(move);
        if (m.history.length > 60)
            m.history.shift();
    }
    const editable = () => !saved && !!m.guess && !m.saved && !m.posting;
    const clamp = (v) => Math.max(-6, Math.min(6, Math.round(v)));
    function move(x, y, record = true) {
        if (!editable() || !Number.isFinite(x) || !Number.isFinite(y))
            return;
        const p = m.points;
        const a = m.selected === 'a';
        const q = { ...p, ...(a ? { ax: clamp(x), ay: clamp(y) } : { bx: clamp(x), by: clamp(y) }) };
        if (q.ax === q.bx && q.ay === q.by) {
            if (record) {
                update();
                textFeedback('Точки должны различаться. Выбери соседнее пересечение.');
            }
            return;
        }
        if (q.ax === p.ax && q.ay === p.ay && q.bx === p.bx && q.by === p.by) {
            if (record)
                update();
            return;
        }
        if (record)
            remember({ points: p });
        m.points = q;
        if (m.checked) {
            m.checked = false;
            panelOnly();
        }
        else
            update();
    }
    function change(dx, dy) {
        const p = m.points;
        move((m.selected === 'a' ? p.ax : p.bx) + dx, (m.selected === 'a' ? p.ay : p.by) + dy);
    }
    function undo() {
        if (!editable())
            return;
        const op = m.history.pop();
        if (!op)
            return;
        if ('points' in op) {
            m.points = op.points;
            m.checked = false;
            panelOnly();
        }
        else {
            m.strokes = op.before;
            update();
        }
    }
    async function save() {
        if (!editable() || !m.checked || !solution(m.scene, m.points))
            return;
        const answer = m.reflection.trim();
        if (!answer) {
            $('#ln-error').textContent = 'Запиши короткий вывод перед сохранением.';
            $('#ln-answer').focus();
            return;
        }
        const current = m;
        current.posting = true;
        redraw();
        let error = '';
        try {
            const row = await api('lab', 'POST', { experiment: current.scene, ...current.points, prediction: current.guess, reflection: answer });
            current.saved = row.id;
            current.reflection = answer;
        }
        catch {
            error = 'Не удалось подтвердить сохранение. Проверь «Мои опыты» и подключение к интернету.';
        }
        finally {
            current.posting = false;
            if (page.isConnected && m === current && !saved) {
                redraw();
                if (error)
                    $('#ln-error').textContent = error;
                else
                    note('Опыт сохранён в «Моих опытах».');
            }
            else if (page.isConnected && saved && !error)
                void load();
        }
    }
    if (saved)
        void load();
    else
        update();
}
