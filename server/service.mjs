import http from 'node:http';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {allowedLocalHost,normalizeMode} from './runtime-mode.mjs';
import pg from 'pg';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {assert,Problem,json} from './common.mjs';
import {actor,accept,invite,revoke,migrate,login,cookie,currentHash} from './access.mjs';
import {identityRoute} from './identity.mjs';
import {loadCourses} from './courses-catalog.mjs';
import {courseFixtures} from './courses-access.mjs';
import {courseRoute} from './courses.mjs';
import {courseMedia} from './course-assets.mjs';
import {calendarRoute} from './course-calendar.mjs';
import {opsRoute} from './course-ops.mjs';
import {finishDue} from './courses-runs.mjs';
import {today,issue,detail,attachment,submit,review,revise} from './education.mjs';

import {group,membership,lesson,attendance,mentor} from './groups.mjs';
import {importPack,distribute,moveDeadline} from './studio.mjs';

import {practice,later,hint,credit,snapshots,saveSnapshot} from './learning.mjs';

const vendorFonts = [
 'KaTeX_AMS-Regular.woff2',
 'KaTeX_Caligraphic-Bold.woff2',
 'KaTeX_Caligraphic-Regular.woff2',
 'KaTeX_Fraktur-Bold.woff2',
 'KaTeX_Fraktur-Regular.woff2',
 'KaTeX_Main-Bold.woff2',
 'KaTeX_Main-BoldItalic.woff2',
 'KaTeX_Main-Italic.woff2',
 'KaTeX_Main-Regular.woff2',
 'KaTeX_Math-BoldItalic.woff2',
 'KaTeX_Math-Italic.woff2',
 'KaTeX_SansSerif-Bold.woff2',
 'KaTeX_SansSerif-Italic.woff2',
 'KaTeX_SansSerif-Regular.woff2',
 'KaTeX_Script-Regular.woff2',
 'KaTeX_Size1-Regular.woff2',
 'KaTeX_Size2-Regular.woff2',
 'KaTeX_Size3-Regular.woff2',
 'KaTeX_Size4-Regular.woff2',
 'KaTeX_Typewriter-Regular.woff2',
];
const files=new Map([
 ['/course-atlas.js','text/javascript'],['/course-illustrations.js','text/javascript'],['/course-media.js','text/javascript'],['/course-cycle.js','text/javascript'],['/course-calendar.js','text/javascript'],['/course-atlas.css','text/css'],['/course-media.css','text/css'],['/course-cycle.css','text/css'],['/course-calendar.css','text/css'],['/course-desk.js','text/javascript'],['/course-desk.css','text/css'],
 ['/courses.js','text/javascript'],['/courses-run.js','text/javascript'],['/courses-text.js','text/javascript'],['/courses.css','text/css'],
 ...vendorFonts.map(name=>['/vendor/katex/fonts/'+name,'font/woff2']),
 ['/vendor/katex/katex.min.css','text/css'],['/vendor/katex/katex.min.js','text/javascript'],['/identity.js','text/javascript'],
 ['/manrope-regular.woff2','font/woff2'],['/manrope-bold.woff2','font/woff2'],
 ['/lab-section.js','text/javascript'],['/lab-section.css','text/css'],['/skills-next.css','text/css'],['/theme.js','text/javascript'],
 ['/lab-next.js','text/javascript'],['/lab-next.css','text/css'],['/learning.js','text/javascript'],['/next.css','text/css'],
 ['/hub.js','text/javascript'],['/studio.js','text/javascript'],['/classroom.js','text/javascript'],['/dashboard.css','text/css'],['/surface.svg','image/svg+xml'],['/fence.svg','image/svg+xml'],['/','text/html'],['/style.css','text/css'],['/mark.svg','image/svg+xml'],['/app.js','text/javascript'],['/drafts.js','text/javascript'],['/ui.js','text/javascript']]);
const headers={
 'cache-control':'private, no-store', 'referrer-policy':'no-referrer','x-content-type-options':'nosniff',
 'content-security-policy':"default-src 'self'; media-src 'self'; img-src 'self' blob: data:; style-src 'self'; style-src-attr 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
 'permissions-policy':'camera=(self), microphone=(), geolocation=()','x-frame-options':'SAMEORIGIN','cross-origin-resource-policy':'same-origin'
};
const gzipBytes=promisify(gzip);
function allowsGzip(header=''){
 let wildcard=false;
 for(const raw of header.toLowerCase().split(',')){
  const [encoding,...options]=raw.split(';').map(s=>s.trim());
  if(encoding!=='gzip'&&encoding!=='*')continue;
  const q=options.find(o=>/^q\s*=/.test(o));
  const enabled=q===undefined||(/^q\s*=\s*(?:1(?:\.0{0,3})?|0(?:\.\d{0,3})?)$/.test(q)&&Number(q.split('=')[1])>0);
  if(encoding==='gzip')return enabled;
  wildcard=enabled;
 }
 return wildcard;
}
export async function service(rawConfig){
 const config=normalizeMode(rawConfig);
 assert(config.DATABASE_URL,500,'Укажи DATABASE_URL для PostgreSQL.');
 const demo=config.TEST_ACCOUNTS==='1';
 const courses=await loadCourses(config.COURSES_REQUIRED==='1',
   demo&&Array.isArray(config.coursePacks)?config.coursePacks:null);
 const db=new pg.Pool({connectionString:config.DATABASE_URL,max:10,connectionTimeoutMillis:6000,statement_timeout:20000});
 db.on('error',()=>console.error('PostgreSQL: соединение прервано.'));
 const dir=resolve(config.FILES_DIR||'private-photos');
 const origin=config.APP_ORIGIN || config.PUBLIC_URL;
 const secure=config.SECURE_COOKIE==='1'||/^https:\/\//i.test(origin||'');
 try {
  await mkdir(dir,{recursive:true,mode:0o700});
  await migrate(db,demo,config.GROUP_FIXTURE!=='0');
  if(demo&&config.GROUP_FIXTURE!=='0')await courseFixtures(db,courses);
  if(courses.size)await finishDue(db);
 }catch(e){await db.end();throw e;}
 let sweep=null;
 const ticker=courses.size?setInterval(()=>{
   if(!sweep)sweep=finishDue(db).catch(e=>console.error('Не завершены работы по таймеру:',e.code||e.name))
     .finally(()=>{sweep=null;});
 },15000).unref():null;
 const server=http.createServer(async(req,res)=>{
  req.theoremikaDemo = config.TEST_ACCOUNTS==='1';
  const responseHeaders=secure?{...headers,'strict-transport-security':'max-age=31536000'}:headers;
  const reply=(value,status=200,type='application/json; charset=utf-8')=>{
   if(res.destroyed||res.headersSent)return;
   res.writeHead(status,{...responseHeaders,'content-type':type});
   res.end(Buffer.isBuffer(value)?value:JSON.stringify(value));
  };
  try{
   if(config.TEST_ACCOUNTS==='1'&&config.LOCAL_PREVIEW!=='1')assert(allowedLocalHost(req.headers.host),403,'Демонстрация доступна только с этого компьютера.');
   const url=new URL(req.url,'http://localhost'),path=url.pathname,method=req.method;
   if(method==='GET'&&files.has(path)){
    const file=path==='/'?'/index.html':path;
    let asset=await readFile(new URL('../public'+file,import.meta.url));
    if(path==='/'&&config.TEST_ACCOUNTS==='1'&&config.GROUP_FIXTURE!=='0')asset=Buffer.from(asset.toString().replace('<body>','<body data-fixtures="yes">'));
    return reply(asset,200,files.get(path)+'; charset=utf-8');
   }
   if(method==='GET'&&path==='/health'){
    await db.query('SELECT 1');return reply({ready:true});
   }
   if(path.startsWith('/course-media/')){
    const viewer=await actor(db,req);assert(viewer,401,'Войди в свой кабинет.');
    return await courseMedia(req,res,path,responseHeaders,db,viewer,courses);
   }
   if(method!=='GET'){
    // Custom, non-simple headers require same-origin fetch. CORS is never enabled.
    assert(req.headers['x-theoremika']==='1',403,'Открой форму на сайте.');
    const origin=req.headers.origin;
    if(origin)assert(origin===(config.APP_ORIGIN || (config.PUBLIC_URL?new URL(config.PUBLIC_URL).origin:null) || (secure?'https://':'http://')+req.headers.host),403,'Адрес приложения не совпадает.');
   }
   if(path.startsWith('/api/identity/'))return reply(await identityRoute(db,req,method,path,config));
   if(method==='POST'&&path==='/api/login'){
    const value=await login(db,req,await json(req),config);
    res.setHeader('Set-Cookie',cookie(value,secure,req.theoremikaDemo,req.theoremikaRemember));return reply({ok:true});
   }
   if(method==='POST'&&path==='/api/logout'){
    await db.query('DELETE FROM sessions WHERE token_hash=$1',[currentHash(req)]);
    res.setHeader('Set-Cookie',cookie('',secure,req.theoremikaDemo));return reply({ok:true});
   }
   const user=await actor(db,req);assert(user,401,'Войди в свой кабинет.');
   if(path.startsWith('/api/ops/'))return reply(await opsRoute(db,user,req,url,courses,config));
   if(path.startsWith('/api/calendar/')){
    const result=await calendarRoute(db,user,courses,req,url);
    if(Buffer.isBuffer(result)){
     res.setHeader('Content-Disposition','attachment; filename="theoremika.ics"');
     return reply(result,200,'text/calendar; charset=utf-8');
    }
    return reply(result);
   }
   if(path==='/api/courses'||path.startsWith('/api/courses/')){
    const result=await courseRoute(db,user,courses,req,url);
    // Only the large read-only syllabus projection is compressed. Do not mix
    // account secrets, search terms, answers, uploaded media or writes into it.
    if(method==='GET'&&/^\/api\/courses\/(?:oge|base|profile)\/?$/.test(path)){
     let bytes=Buffer.from(JSON.stringify(result),'utf8');
     res.setHeader('Vary','Accept-Encoding');
     if(bytes.length>=32768&&allowsGzip(req.headers['accept-encoding'])){
      const smaller=await gzipBytes(bytes,{level:4});
      if(smaller.length<bytes.length){
       bytes=smaller;res.setHeader('Content-Encoding','gzip');
      }
     }
     res.setHeader('Content-Length',bytes.length);
     return reply(bytes);
    }
    if(Buffer.isBuffer(result)&&/^\/api\/courses\/runs\/[^/]+\/pdf\//.test(path)){
     res.setHeader('Content-Disposition','attachment; filename="solution.pdf"');
     return reply(result,200,'application/pdf');
    }
    return Buffer.isBuffer(result)?reply(result,200,'image/jpeg'):reply(result);
   }
   const route=method+' '+path;
   if(route==='GET /api/lab')return reply(await snapshots(db,user));
   if(route==='GET /api/today')return reply(await today(db,user,courses));
   if(route==='POST /api/invitations')return reply(await invite(db,user,await json(req)),201);
   if(route==='POST /api/accept')return reply(await accept(db,user,await json(req)));
   if(route==='POST /api/works')return reply(await issue(db,user,await json(req)),201);
   const operations=new Map([['groups',group],['memberships',membership],['lessons',lesson],['attendance',attendance],['notes',mentor],
    ['import',importPack],['sets',distribute],['deadlines',moveDeadline],['practice',practice],['later',later],['lab',saveSnapshot]]);
   if(method==='POST'&&path.startsWith('/api/')){
    const operation=operations.get(path.slice(5));
    if(operation)return reply(await operation(db,user,await json(req)));
   }
   let m;
   if((m=route.match(/^POST \/api\/works\/([^/]+)\/hint$/)))return reply(await hint(db,user,m[1]));
   if((m=route.match(/^POST \/api\/works\/([^/]+)\/void$/)))return reply(await credit(db,user,m[1],await json(req)));
   if((m=route.match(/^POST \/api\/works\/([^/]+)\/revisions\/([^/]+)$/)))return reply(await revise(db,user,m[1],m[2],await json(req)));
   if((m=route.match(/^DELETE \/api\/invitations\/([^/]+)$/)))return reply(await revoke(db,user,m[1]));
   if((m=route.match(/^GET \/api\/works\/([^/]+)$/)))return reply(await detail(db,user,m[1]));
   if((m=route.match(/^GET \/api\/photos\/([^/]+)$/)))return reply(await attachment(db,user,m[1],dir),200,'image/jpeg');
   if((m=route.match(/^PUT \/api\/works\/([^/]+)\/attempts\/([^/]+)$/)))return reply(await submit(db,user,m[1],m[2],req,dir));
   if((m=route.match(/^POST \/api\/works\/([^/]+)\/reviews\/([^/]+)$/)))return reply(await review(db,user,m[1],m[2],await json(req)));
   throw new Problem(404,'Страница недоступна.');
  }catch(e){
   if(e instanceof Problem)return reply({message:e.message},e.status);
   if(e.code==='23505')return reply({message:'Эта операция уже выполнена. Обнови историю.'},409);
   if(req.aborted||res.destroyed)return;
   console.error('Ошибка обработки запроса:',e.code||e.name);
   reply({message:'Не удалось подтвердить операцию. Повтори ещё раз.'},503);
  }
 });
 server.requestTimeout=90000;
 return {db,server,dir,async close(){
  clearInterval(ticker);
  server.closeAllConnections();
  if(server.listening)await new Promise(r=>server.close(r));
  if(sweep)await sweep;
  await db.end();
 }};
}
