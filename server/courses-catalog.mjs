/**
 * The files in content/ are a server-side authoring format, never a public
 * asset. An attempt receives a copy of the exact set and its versioned keys.
 */
import { readFile } from 'node:fs/promises';
import { digest } from './common.mjs';

export const supportedCourses = ['oge', 'base', 'profile'];
export const controlled = kind => !['practice', 'homework'].includes(kind);
export const byDefault = kind => ['diagnostic', 'practice', 'homework'].includes(kind);
const profiles = { oge: [25, 235, 31], base: [21, 180, 21], profile: [19, 235, 32] };
const maxPerPosition = {
  oge: [...Array(19).fill(1),...Array(6).fill(2)],
  base: Array(21).fill(1),
  profile: [...Array(12).fill(1),2,3,2,2,3,4,4]
};
const recognised = new Set(['practice', 'homework', 'diagnostic', 'quiz', 'section', 'mock']);
const kinds = new Set(['numeric', 'digits', 'text', 'written']);
const text = v => typeof v === 'string' && v.trim().length > 0 && !v.includes('\0');
const identifier = v => text(v) && /^[a-z0-9][a-z0-9-]{0,159}$/.test(v)
  && v !== 'constructor' && v !== 'prototype';
const list = a => Array.isArray(a) && new Set(a).size === a.length;
const check = (v, msg) => { if (!v) throw new Error('Проверка материалов курса: ' + msg) };
const index = (items, title) => {
  check(Array.isArray(items) && items.length, title);
  const map = new Map();
  for (const q of items) {
    check(identifier(q?.id) && !map.has(q.id), title + '/' + q?.id + ': неверный или повторный id');
    map.set(q.id, q);
  }
  return map;
};

function ordered(x) {
  if (Array.isArray(x)) return x.map(ordered);
  if (x && typeof x === 'object') return Object.fromEntries(Object.keys(x).sort().map(k => [k, ordered(x[k])]));
  return x;
}
export function questionKey(task) {
  // NFC deliberately keeps 2² distinct from 22, and A from a. In a geometry
  // or algebra prompt these are not interchangeable mathematical objects.
  const clean = task.prompt.normalize('NFC').replaceAll('−', '-').replace(/\s+/gu, '');
  return digest(JSON.stringify([clean,ordered(publicFigure(task.figure) || null)]));
}

// Closed projections are intentional: adding a field to the author schema
// must never make that field public by default.
function publicFigure(figure) {
  if (!figure) return undefined;
  const {kind,title,xLabel,yLabel,series}=figure;
  return {kind,title,xLabel,yLabel,series:series.map(({label,points})=>({
    label,points:points.map(({x,y})=>({x,y}))
  }))};
}
export function publicTask(q, includeHint = false) {
  const { id, skillIds, familyId, position, difficulty, type, prompt, points, figure } = q;
  return { id, skillIds, familyId, position, difficulty, type, prompt, points, figure:publicFigure(figure),
    hasHint: includeHint && Boolean(q.hint) };
}
export function publicSet(s) {
  const { id, title, description, kind, week, taskIds, instructions, durationMinutes } = s;
  const role=s.role??(kind==='practice'?'optional':'required');
  const estimated_min=s.estimated_min??durationMinutes??Math.max(5,(taskIds?.length||1)*4);
  return { id, title, description, kind, week, taskIds, instructions, durationMinutes, role, estimated_min,
    ...(['A','B','C','D'].includes(s.variant)?{variant:s.variant}:{}),
    ...(identifier(s.variant_group)?{variant_group:s.variant_group}:{}) };
}

export function prepareCourse(source) {
  const { id, title, subtitle, description, exam } = source;
  check(source.schemaVersion === 1 && supportedCourses.includes(id) && text(title), 'идентификатор или версия');
  const [count, duration, max] = profiles[id];
  check(exam.year === 2027 && exam.durationMinutes === duration && exam.taskCount === count &&
    exam.maxPoints === max && Array.isArray(exam.sources), id + ': параметры экзамена');
  const skills = index(source.skills, id + '/навыки');
  const sets = index(source.sets, id + '/работы');
  const tasks = index(source.tasks, id + '/задания');
  const groups = new Map(), hashes = new Map(), lessons = new Map(), alias = new Map();
  const visited = new Set(), active = new Set();
  function visit(key) {
    check(skills.has(key) && !active.has(key), id + ': неизвестная или циклическая связь ' + key);
    if (visited.has(key)) return;
    active.add(key);
    const q = skills.get(key);
    check(text(q.title) && list(q.prerequisites), id + ': описание навыка ' + key);
    q.prerequisites.forEach(visit);
    active.delete(key);
    visited.add(key);
  }
  for (const key of skills.keys()) visit(key);
  for (const q of tasks.values()) {
    check(kinds.has(q.type) && text(q.prompt) && text(q.solution) && text(q.familyId) &&
      ['foundation','standard','challenge'].includes(q.difficulty) &&
      Number.isInteger(q.points) && q.points > 0 && list(q.skillIds) && q.skillIds.length &&
      q.skillIds.every(k => skills.has(k)), id + ': некорректное задание ' + q.id);
    if (q.figure) check(['line','bar'].includes(q.figure.kind) && text(q.figure.title) &&
      Array.isArray(q.figure.series) && q.figure.series.length>0 && q.figure.series.every(s=>
        text(s.label) && Array.isArray(s.points) && s.points.length &&
        s.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))),
      id + ': неполные данные графика ' + q.id);
    if (q.type === 'written') {
      check(Array.isArray(q.rubric) && q.rubric.length === q.points + 1 &&
        Array.from({length:q.points+1}, (_,p) => p).every(p => q.rubric.some(r => r.points === p && text(r.description))),
        id + ': неполные критерии ' + q.id);
    } else {
      check(Array.isArray(q.answers) && q.answers.length && q.answers.every(a=>text(a)&&a.length<=256),
        id + ': отсутствует ключ ' + q.id);
      if (q.type === 'digits') check(q.answers.every(a => /^\d+$/.test(a)), id + ': цифровой ключ ' + q.id);
      if (q.type === 'numeric') check(q.answers.every(a => numeric(a, false) !== null), id + ': числовой ключ ' + q.id);
    }
    hashes.set(q.id, questionKey(q));
  }
  for (const [k,s] of sets) {
    check(recognised.has(s.kind) && text(s.title) && list(s.taskIds) && s.taskIds.length &&
      s.taskIds.every(t => tasks.has(t)) && Number.isInteger(s.week) && s.week >= 1 && s.week <= 21,
      id + ': некорректный комплект ' + k);
    if (controlled(s.kind)) check(Number.isInteger(s.durationMinutes) && s.durationMinutes > 0 &&
      s.durationMinutes <= 480, id + ': продолжительность ' + k);
    if(s.role!==undefined)check(['required','optional'].includes(s.role),id+': статус комплекта '+k);
    if(s.estimated_min!==undefined)check(Number.isInteger(s.estimated_min)&&s.estimated_min>0&&s.estimated_min<=10080,id+': расчёт времени '+k);
    const questions = s.taskIds.map(t => tasks.get(t));
    const skillIds = [...new Set(questions.flatMap(t => t.skillIds))];
    const possible = questions.reduce((n,t) => n + t.points,0);
    if (s.kind === 'mock') {
      check(questions.length === count && possible === max && s.durationMinutes === duration &&
        questions.every((t,i) => t.position === i+1 && t.points===maxPerPosition[id][i] &&
          (t.type==='written')===(t.points>1)), id + ': формат полного пробника ' + k);
    }
    groups.set(k, { ...publicSet(s), skillIds, taskCount: questions.length, possible,
      written: questions.filter(t => t.type === 'written').length, timed: controlled(s.kind) });
    for (const t of questions) {
      if (!alias.has(t.id)) alias.set(t.id, []);
      alias.get(t.id).push(k);
    }
  }
  const questionsBySkill = new Map([...skills.keys()].map(k => [k, []]));
  const protectedConditions = new Set(), publicConditions = new Set();
  const practice = [];
  for (const [key, q] of tasks) {
    const references = alias.get(key);
    check(references?.length, id + ': неиспользуемое задание ' + key);
    const locked=references.some(k=>controlled(sets.get(k).kind));
    const hash=hashes.get(key);
    if (locked) {
      check(references.length===1 && !publicConditions.has(hash) && !protectedConditions.has(hash),
        id + ': контрольное условие уже доступно в другой работе ' + key);
      protectedConditions.add(hash);
    } else {
      check(!protectedConditions.has(hash), id + ': повтор контрольного условия ' + key);
      publicConditions.add(hash);
    }
    const practiceSets = references.filter(k => sets.get(k).kind === 'practice');
    if (!practiceSets.length) continue;
    const choices=practiceSets.map(k=>sets.get(k));
    // Future subjects may opt in explicitly. The initial authoring tools use
    // stable bank/again/series identifiers for their independent question pools.
    const standalone=choices.some(s=>s.usage==='reserve'||
      (!s.usage&&/^(?:bank|again|series)-/.test(s.id)));
    const row = { task: q, setIds: practiceSets, hash: hashes.get(key),standalone,
      week:Math.min(...choices.map(s=>s.week)) };
    for (const skill of q.skillIds) questionsBySkill.get(skill).push(row);
    practice.push(row);
  }
  check(Array.isArray(source.weeks) && source.weeks.length, id + ': нет недель');
  const weeks = source.weeks.map(({number,title,summary,lessons:items,setIds}, i) => {
    check(number === i+1 && Array.isArray(items) && list(setIds) && setIds.every(k => sets.has(k)),
      id + ': неделя ' + number);
    return {number,title,summary,setIds,lessons:items.map(l => {
      check(identifier(l.id) && !lessons.has(l.id) && text(l.title) && text(l.theory) && Array.isArray(l.examples)
        && list(l.skillIds) && l.skillIds.every(k=>skills.has(k)) && list(l.setIds) && l.setIds.every(k=>sets.has(k)),
        id + ': урок ' + l.id);
      const lesson = {id:l.id,title:l.title,summary:l.summary,theory:l.theory,
        examples:l.examples.map(({prompt,solution})=>({prompt,solution})),pitfalls:l.pitfalls,
        skillIds:l.skillIds,setIds:l.setIds};
      lessons.set(l.id,lesson);
      return lesson;
    })};
  });
  const counts = {weeks:weeks.length,lessons:lessons.size,skills:skills.size,sets:sets.size,tasks:tasks.size,
    written:source.tasks.filter(q=>q.type==='written').length,mocks:source.sets.filter(s=>s.kind==='mock').length};
  const intro = {id,title,subtitle,description,exam:{year:exam.year,durationMinutes:duration,taskCount:count,
    maxPoints:max,sources:exam.sources.map(({title,url})=>({title,url}))},counts};
  return {id,intro,skills,sets,tasks,groups,weeks,lessons,practice,questionsBySkill,hashes};
}

export async function loadCourses(required=false, testing=null) {
  const courses = new Map();
  if (testing) {
    for (const source of testing) courses.set(source.id,prepareCourse(source));
    return courses;
  }
  for (const id of supportedCourses) {
    let source;
    try {
      source = JSON.parse(await readFile(new URL('../content/'+id+'/course.json',import.meta.url),'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT' && !required) continue;
      throw e;
    }
    check(source.id === id, id + ': каталог не соответствует файлу');
    const course = prepareCourse(source);
    if (required) check(course.weeks.length === 21 && course.lessons.size >= 40 &&
      course.intro.counts.mocks >= 3, id + ': неполная программа');
    courses.set(id,course);
  }
  return courses;
}

function cleanAnswer(v) {
  return v.trim().normalize('NFC').replaceAll('−','-');
}
function numeric(raw,allowFraction) {
  let s = cleanAnswer(raw).replace(',','.');
  if (allowFraction) {
    const ratio = s.match(/^([+-]?\d{1,72})\s*\/\s*([+-]?\d{1,72})$/);
    if (ratio) return BigInt(ratio[2]) === 0n ? null : [BigInt(ratio[1]),BigInt(ratio[2])];
    s=s.replace(/^([+-]?)\./,(_,sign)=>sign+'0.');
  }
  const m = s.match(/^([+-]?)(\d{1,72})(?:\.(\d{1,72}))?$/);
  if (!m) return null;
  return [BigInt(m[2]+(m[3] || '')) * (m[1]==='-' ? -1n : 1n), 10n**BigInt((m[3] || '').length)];
}
const equalNumber=(a,b)=>a!==null && b!==null && a[0]*b[1]===a[1]*b[0];
export function accepts(task, raw, allowFraction=false) {
  if (typeof raw !== 'string' || !raw.trim() || task.type === 'written') return false;
  if (task.type === 'numeric') {
    const actual = numeric(raw,allowFraction);
    return actual !== null && task.answers.some(key=>equalNumber(actual,numeric(key,true)));
  }
  // Some formative OGE tasks expect two roots, e.g. −0,5; 3. Preserve
  // the author's order(s), but do not penalise +3 or 0.500 in place of 0,5.
  if (raw.includes(';') && task.answers.every(key=>key.includes(';'))) {
    const parts=raw.split(';').map(v=>numeric(v,false));
    if (parts.every(Boolean) && task.answers.some(key=>{
      const expected=key.split(';');
      return expected.length===parts.length && expected.every((v,n)=>equalNumber(parts[n],numeric(v,false)));
    })) return true;
  }
  if (task.type === 'digits') {
    const candidate = raw.trim();
    if (!/^\d+$/.test(candidate)) return false;
    const seq = v => task.unorderedDigits ? [...v].sort().join('') : v;
    return task.answers.some(key=>seq(candidate)===seq(key));
  }
  const normal = v => cleanAnswer(v).toLocaleLowerCase('ru').replace(/\s+/gu,' ');
  return task.answers.some(key => normal(key)===normal(raw));
}
