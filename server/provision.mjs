// Local, host-only administration. Credentials are chosen in the browser, never
// passed to a program as command arguments, printed in logs or sent by e-mail.
import pg from 'pg';
import {issueAccountKey} from './identity.mjs';
import {Problem} from './common.mjs';
import {normalizeMode} from './runtime-mode.mjs';

const [purpose,email,...other]=process.argv.slice(2);
let db;
try {
 if(process.env.TEST_ACCOUNTS==='1')throw new Error('В демонстрационном режиме регистрация отключена.');
 if(!process.env.DATABASE_URL)throw new Error('Сначала укажи DATABASE_URL.');
 if(!((purpose==='owner'&&email===undefined&&!other.length)||(purpose==='reset'&&email&&!other.length))){
  throw new Error('Использование: node server/provision.mjs owner  или  node server/provision.mjs reset name@example.com');
 }
 let origin;
 try {
  const validated=normalizeMode({...process.env,LOCAL_PREVIEW:'0'});
  origin=new URL(validated.APP_ORIGIN||'http://127.0.0.1:3085');
 }catch{
  throw new Error('Проверь APP_ORIGIN и PUBLIC_URL: один адрес без пути. Для внешнего доступа нужны HTTPS и SECURE_COOKIE=1.');
 }
 db=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:6000,statement_timeout:20000});
 const raw=await issueAccountKey(db,purpose,email);
 const link=raw?'/#'+(purpose==='owner'?'setup':'reset')+'/'+raw:'';
 process.stdout.write(origin.origin+link+'\n');
}catch(e){
 const safe=e instanceof Problem||e.constructor===Error&&!e.code?e.message:'Не удалось получить ссылку. Проверь подключение к базе и запуск приложения.';
 process.stderr.write(safe+'\n');process.exitCode=1;
}finally{await db?.end()}
