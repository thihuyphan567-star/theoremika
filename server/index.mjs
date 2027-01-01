import { service } from './service.mjs';
import { checkModeBind, normalizeMode } from './runtime-mode.mjs';
const arg=k=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:null;
const port=Number(arg('--port')||process.env.PORT||3085),host=arg('--host')||process.env.HOST||'127.0.0.1';
const config=normalizeMode(process.env);
checkModeBind(config,host);
const app=await service(config);
app.server.listen(port,host,()=>console.log('Теоремика · '+host+':'+port+' · PostgreSQL'));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await app.close();process.exit(0)});
