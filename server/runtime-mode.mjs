import {isIP} from 'node:net';

const loopbackHosts=new Set(['localhost','127.0.0.1','[::1]','::1']);
const origin=(value,label)=>{
 if(!value)return null;
 let u;
 try{u=new URL(value);}catch{throw new Error(label+' must be an absolute origin');}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw new Error(label+' must be an HTTP(S) origin without path or credentials');
 return u.origin;
};
export function normalizeMode(env){
 const app=origin(env.APP_ORIGIN,'APP_ORIGIN'), pub=origin(env.PUBLIC_URL,'PUBLIC_URL');
 if(app&&pub&&app!==pub)throw new Error('APP_ORIGIN and PUBLIC_URL must name the same origin');
 const effective=app||pub;
 const preview=env.LOCAL_PREVIEW==='1',demo=env.TEST_ACCOUNTS==='1';
 if(effective){
  const u=new URL(effective);
  if(demo&&!preview&&!loopbackHosts.has(u.hostname)) throw new Error('Shared demo accounts only support a loopback origin');
  if(!loopbackHosts.has(u.hostname)&&!preview&&(u.protocol!=='https:'||env.SECURE_COOKIE!=='1')) throw new Error('A non-local origin requires HTTPS and SECURE_COOKIE=1');
  if(u.protocol==='https:'&&env.SECURE_COOKIE!=='1'&&!preview)throw new Error('HTTPS origin requires SECURE_COOKIE=1');
 }
 return {...env,APP_ORIGIN:effective||undefined,PUBLIC_URL:effective||undefined};
}
export function checkModeBind(env,host){
 if(env.TEST_ACCOUNTS==='1'&&!loopbackHosts.has(host)&&env.LOCAL_PREVIEW!=='1'&&env.LOCAL_DEMO_CONTAINER!=='1')throw new Error('Demo must bind loopback. Use the isolated local Docker demo launcher if needed.');
 if(!loopbackHosts.has(host)&&!isIP(host))throw new Error('BIND host must be an IPv4/IPv6 address or localhost');
}
export function allowedLocalHost(value){
 if(typeof value!=='string'|| !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(value))return false;
 try{return loopbackHosts.has(new URL('http://'+value.toLowerCase()).hostname);}catch{return false;}
}
