import {createHash,randomBytes} from 'node:crypto';

export class Problem extends Error {
  constructor(status, message){ super(message); this.status=status }
}
export function assert(condition,status,message){if(!condition)throw new Problem(status,message)}
export function validId(value){
 assert(typeof value==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value),400,'Некорректный идентификатор.');
 return value;
}
export function field(value,max,allowEmpty=false){
 assert(typeof value==='string' && value.length<=max && (allowEmpty || value.trim()) && !value.includes('\0'),400,'Проверь заполнение полей и длину ответа.');
 return value.trim();
}
export const token=()=>randomBytes(32).toString('base64url');
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const one=async(db,sql,...args)=>(await db.query(sql,args)).rows[0];
export const many=async(db,sql,...args)=>(await db.query(sql,args)).rows;
export async function transaction(pool,fn){
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  const value=await fn(client);
  await client.query('COMMIT');
  return value;
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}
 finally{client.release()}
}
export async function readBody(req,limit){
 assert(!(Number(req.headers['content-length'])>limit),413,'Файл слишком большой. Попробуй снимок меньшего размера.');
 const chunks=[]; let len=0;
 for await(const part of req){len+=part.length;assert(len<=limit,413,'Загрузка превышает лимит.');chunks.push(part)}
 assert(req.complete,400,'Передача прервалась. Попробуй ещё раз.');
 return Buffer.concat(chunks);
}
export async function json(req){
 assert(req.headers['content-type']?.split(';')[0]==='application/json',415,'Ожидается JSON.');
 const buf=await readBody(req,1024*1024);
 try{const data=JSON.parse(buf.toString());if(!data||typeof data!=='object'||Array.isArray(data))throw new Error();return data}
 catch{throw new Problem(400,'Не удалось прочитать данные.')}
}
