import {readFile,stat} from 'node:fs/promises';
import {strict as A} from 'node:assert';
const root=new URL('../public/',import.meta.url);
const {version,items}=JSON.parse(await readFile(new URL('course-media/manifest.json',root),'utf8'));
A.equal(version,1);A(items.length>=12,'Video library must cover more than a demo');
const courses={};
for(const id of ['oge','base','profile']){
 const c=JSON.parse(await readFile(new URL('../content/'+id+'/course.json',import.meta.url),'utf8'));
 courses[id]={n:0,length:0,lessonIds:new Set(c.weeks.flatMap(w=>w.lessons.map(l=>l.id)))};
}
const ids=new Set(),paths=new Set();
for(const it of items){
 A(typeof it.id==='string'&&!ids.has(it.id),it.id);ids.add(it.id);
 const c=courses[it.courseId];
 A(c?.lessonIds.has(it.lessonId),it.id+' a real linked lesson');
 A(Number.isFinite(it.duration)&&it.duration>=25&&it.duration<240,it.id+' plausible duration');
 A(typeof it.title==='string'&&it.title.length>=8,it.id+' title');
 A(typeof it.transcript==='string'&&it.transcript.trim().length>=100,it.id+' transcript');
 A(it.chapters?.length>=2&&it.chapters[0].start===0,it.id+' chapter links');
 A(it.chapters.every((v,i)=>typeof v.title==='string'&&v.title.length>2&&Number.isFinite(v.start)&&v.start<it.duration&&(!i||v.start>it.chapters[i-1].start)),it.id+' chapters ordered');
 for(const [k,ext] of [['poster','jpg'],['src','mp4'],['captions','vtt']]){
  const p=it[k];A(new RegExp('^/course-media/[a-z0-9][a-z0-9-]{0,88}\\.'+ext+'$').test(p),it.id+' '+k);
  A(!paths.has(p),it.id+' repeated path');paths.add(p);
  const local=new URL(p.slice(1),root),before=await stat(local);
  A(before.isFile()&&before.size>100,it.id+' empty');
  if(ext==='vtt'){
   const v=await readFile(local,'utf8');
   A(/^WEBVTT\b/.test(v)&&v.includes('-->')&&/[а-яё]/i.test(v),it.id+' no Russian cues');
  }
  if(ext==='jpg'){
   const v=await readFile(local);
   A.equal(v.subarray(0,2).toString('hex'),'ffd8',it.id+' bad JPEG');
  }
 }
 c.n++;c.length+=it.duration;
}
A(Object.values(courses).every(c=>c.n>=3),'Courses must each have a substantial library');
console.log(JSON.stringify({total:items.length,seconds:items.reduce((a,x)=>a+x.duration,0),courses:Object.fromEntries(Object.entries(courses).map(([k,{n,length}])=>[k,{videos:n,seconds:length}]))},null,2));
