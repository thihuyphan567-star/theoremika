import { readFile } from 'node:fs/promises';
import { strict as A } from 'node:assert';
const expected = {
  oge:{duration:235,n:25,max:31,points:[...Array(19).fill(1),...Array(6).fill(2)]},
  base:{duration:180,n:21,max:21,points:Array(21).fill(1)},
  profile:{duration:235,n:19,max:32,points:[...Array(12).fill(1),2,3,2,2,3,4,4]}
};
const validId=/^[a-z0-9][a-z0-9-]*$/;
const keys=(list,title)=>{A(Array.isArray(list),title);const m=new Map();for(const t of list){A(validId.test(t.id),title+': '+t.id);A(!m.has(t.id),title+' duplicate: '+t.id);m.set(t.id,t);}return m;};
const nonblank=(str,title,n=1)=>A(typeof str==='string'&&str.trim().length>=n,title);
const hasRef=(list,map,title)=>{A(Array.isArray(list)&&new Set(list).size===list.length,title+': repeated refs');for(const id of list)A(map.has(id),title+': unknown '+id);};
const plain=(text)=>text.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const clock=(value)=>Number.isInteger(value)&&value>=1&&value<=360;
const all = Object.create(null);
for(const id of process.argv.length>2 ? process.argv.slice(2) : Object.keys(expected)){
 const E=expected[id]; A(E,'Unknown course '+id);
 const c=JSON.parse(await readFile(new URL('../content/'+id+'/course.json',import.meta.url),'utf8'));
 A.equal(c.schemaVersion,1,id); A.equal(c.id,id);
 nonblank(c.title,id+': course title');nonblank(c.description,id+': description',40);
 const {year,durationMinutes,taskCount,maxPoints,sources}=c.exam;
 A.deepEqual([year,durationMinutes,taskCount,maxPoints],[2027,E.duration,E.n,E.max],id+': exam model');
 A(sources.some(r=>r.url.startsWith('https://fipi.ru/')||r.url.startsWith('https://doc.fipi.ru/')),id+': primary source');
 const skills=keys(c.skills,id+' skills'),sets=keys(c.sets,id+' sets'),tasks=keys(c.tasks,id+' tasks'),lessons=keys(c.weeks.flatMap(w=>w.lessons),id+' lessons');
 const visiting=new Set(),done=new Set();
 const walk=(key)=>{ if(done.has(key))return; A(!visiting.has(key),id+': cycle at '+key);visiting.add(key);for(const p of skills.get(key).prerequisites)walk(p);visiting.delete(key);done.add(key);};
 const coverage=new Map([...skills].map(([key])=>[key,{task:0,lesson:0}]));
 const files=new Map();
 for(const s of skills.values()){hasRef(s.prerequisites,skills,s.id);nonblank(s.strand,s.id+' strand');nonblank(s.title,s.id+' title');}
 for(const s of skills.keys())walk(s);
 const families=new Set(),refs=new Map();
 for(const t of tasks.values()){
   const l=id+'/'+t.id;
   nonblank(t.prompt,l+' prompt',12);nonblank(t.solution,l+' solution',12);
   A(['foundation','standard','challenge'].includes(t.difficulty),l+' difficulty');
   A(validId.test(t.familyId),l+' family');families.add(t.familyId);
   hasRef(t.skillIds,skills,l);A(t.skillIds.length,l+' missing skill'); for(const s of t.skillIds)coverage.get(s).task++;
   A(Number.isInteger(t.points)&&t.points>=1&&t.points<=10,l+' points');
   if(t.position!=null)A(Number.isInteger(t.position)&&t.position>=1&&t.position<=E.n,l+' exam position');
   const p=plain(t.prompt);
   if(!files.has(p))files.set(p,[]);
   files.get(p).push(t.id);
   if(t.type==='written'){
     A(!t.answers?.length,l+' written select');A(Array.isArray(t.rubric),l+' rubric');
     A.deepEqual(t.rubric.map(r=>r.points).sort((a,b)=>a-b),Array.from({length:t.points+1},(_,i)=>i),l+' rubric points');
     for(const r of t.rubric)nonblank(r.description,l+' rubric description',8);
   }else{
     A(['numeric','digits','text'].includes(t.type),l+' type');A(t.answers?.length,l+' missing answers');A.equal(new Set(t.answers).size,t.answers.length,l+' duplicate answers');
     for(const a of t.answers){nonblank(a,l+' answer');if(t.type==='numeric')A(/^-?\d+(?:[.,]\d+)?$/.test(a),l+' numeric: '+a); if(t.type==='digits')A(/^\d+$/.test(a),l+' digits: '+a);}
     A(!t.unorderedDigits||t.type==='digits',l+' unordered on non-digit');
   }
 }
 const setKinds={};
 for(const s of sets.values()){
   const l=id+'/'+s.id; A(['practice','homework','diagnostic','quiz','section','mock'].includes(s.kind),l+' type');
   A(Number.isInteger(s.week)&&s.week>=1&&s.week<=21,l+' week'); nonblank(s.title,l+' title');
   if(s.durationMinutes!=null)A(clock(s.durationMinutes),l+' duration'); if(s.kind==='mock')A.equal(s.durationMinutes,E.duration,l+' duration');
   hasRef(s.taskIds,tasks,l);A(s.taskIds.length,l+' empty');for(const tid of s.taskIds){if(!refs.has(tid))refs.set(tid,[]);refs.get(tid).push(s.id);}
   setKinds[s.kind]=(setKinds[s.kind]??0)+1;
 }
 A.deepEqual(c.weeks.map(w=>w.number),Array.from({length:21},(_,i)=>i+1),id+' weeks');
 for(const w of c.weeks){
   const l=id+' week '+w.number;
   nonblank(w.title,l+' title');nonblank(w.summary,l+' summary');
   hasRef(w.setIds,sets,l);for(const sid of w.setIds)A.equal(sets.get(sid).week,w.number,l+' wrong week for '+sid);
   if(w.number<=20){A(w.lessons.length>=2,l+' missing lessons');A(w.setIds.some(s=>['homework','diagnostic','mock','section','quiz'].includes(sets.get(s).kind)),l+' missing activity');}
   for(const a of w.lessons){
     nonblank(a.title,a.id+' title');nonblank(a.summary,a.id+' summary');nonblank(a.theory,a.id+' theory',70);
     A(a.examples?.length,a.id+' examples');for(const ex of a.examples){nonblank(ex.prompt,a.id+' example question',10);nonblank(ex.solution,a.id+' example solution',12);}
     A(a.pitfalls?.length,a.id+' pitfalls');for(const pit of a.pitfalls)nonblank(pit,a.id+' pitfall',12);
     hasRef(a.skillIds,skills,a.id+' skills');A(a.skillIds.length,a.id+' missing skills');for(const s of a.skillIds)coverage.get(s).lesson++;
     hasRef(a.setIds,sets,a.id+' sets');
   }
 }
 A(sets.size>=45,id+' insufficient task sets');
 A(tasks.size>=300,id+' insufficient problem bank');
 const mocks=[...sets.values()].filter(s=>s.kind==='mock');
 A.equal(mocks.length,3,id+' full mocks');
 for(const m of mocks){
   const pool=m.taskIds.map(t=>tasks.get(t));
   A.deepEqual(pool.map(t=>t.position),Array.from({length:E.n},(_,i)=>i+1),m.id+' ordered positions');
   A.deepEqual(pool.map(t=>t.points),E.points,m.id+' marks by position');
   A(pool.every(t=>t.type==='written' ? t.points>=2 : t.points===1),m.id+' marking modes');
   for(const t of pool){
     A.deepEqual(refs.get(t.id),[m.id],m.id+' repeats '+t.id);
     A.equal(files.get(plain(t.prompt)).length,1,m.id+' repeated assessment prompt '+t.id);
   }
 }
 A((setKinds.diagnostic??0)>=1,id+' missing diagnostic');
 A((setKinds.quiz??0)+(setKinds.section??0)>=2,id+' missing checkpoints');
 A([...tasks.keys()].every(t=>refs.has(t)),id+' unassigned tasks');
 const unused=[...coverage].filter(([,v])=>!v.task||!v.lesson).map(([k])=>k);
 A(!unused.length,id+': skills absent from lesson or exercise '+unused.join(', '));
 all[id]={weeks:c.weeks.length,lessons:lessons.size,skills:skills.size,tasks:tasks.size,distinctConditions:files.size,families:families.size,sets:setKinds,written:[...tasks.values()].filter(t=>t.type==='written').length};
}
console.log(JSON.stringify(all,null,2));
