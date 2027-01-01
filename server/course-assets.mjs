import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {assert,Problem,many} from './common.mjs';

const mime={mp4:'video/mp4',vtt:'text/vtt; charset=utf-8',jpg:'image/jpeg',webp:'image/webp',json:'application/json; charset=utf-8'};
export function byteRange(raw,size){
 if(!raw)return null;
 const v=/^bytes=(\d{0,16})-(\d{0,16})$/.exec(raw);
 if(!v||!(v[1]||v[2]))return false;
 const a=v[1]?Number(v[1]):Math.max(0,size-Number(v[2]));
 const b=v[1]&&v[2]?Math.min(Number(v[2]),size-1):size-1;
 return Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a<=b&&a<size?[a,b]:false;
}
export async function courseMedia(req,res,path,headers,db,user,courses){
 const m=/^\/course-media\/(manifest\.json|[a-z0-9][a-z0-9-]{0,88}\.(?:mp4|vtt|jpg|webp))$/.exec(path);
 assert(m && ['GET','HEAD'].includes(req.method),404,'Материал не найден.');
 const source=new URL('../public/course-media/manifest.json',import.meta.url);
 let inventory;
 try{inventory=JSON.parse(await readFile(source,'utf8'));}
 catch(e){if(e.code==='ENOENT')throw new Problem(404,'Материал не найден.');throw e;}
 const ids=user.role==='teacher'?[...courses.keys()]:(await many(db,`SELECT DISTINCT e.course_id
   FROM course_enrolments e JOIN invitations i USING(teacher,student)
   WHERE e.student=$1 AND e.active AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL`,user.id)).map(r=>r.course_id);
 const items=(inventory.items||[]).filter(f=>ids.includes(f.courseId)&&courses.has(f.courseId));
 if(m[1]==='manifest.json'){
   const data=Buffer.from(JSON.stringify({version:inventory.version,items}));
   res.writeHead(200,{...headers,'content-type':mime.json,'content-length':data.length});
   return res.end(req.method==='HEAD'?undefined:data);
 }
 assert(items.some(f=>[f.src,f.captions,f.poster].includes(path)),404,'Материал не найден.');
 const type=m[1].split('.').at(-1),file=new URL('../public/course-media/'+m[1],import.meta.url);
 let size;
 try{const item=await stat(file);assert(item.isFile(),404,'Материал не найден.');size=item.size;}
 catch(e){if(e.code==='ENOENT')throw new Problem(404,'Материал не найден.');throw e;}
 const range=type==='mp4'?byteRange(req.headers.range,size):null;
 const h={...headers,'content-type':mime[type],'cache-control':'private, no-store',...(type==='mp4'?{'accept-ranges':'bytes'}:{})};
 if(range===false){res.writeHead(416,{...h,'content-range':'bytes */'+size,'content-length':0});return res.end();}
 const [a,b]=range||[0,size-1];
 res.writeHead(range?206:200,{...h,'content-length':Math.max(0,b-a+1),...(range?{'content-range':`bytes ${a}-${b}/${size}` }:{})});
 if(req.method==='HEAD'||!size)return res.end();
 try{await pipeline(createReadStream(file,{start:a,end:b}),res);}catch(e){if(!res.destroyed&&!req.aborted)throw e;}
}
