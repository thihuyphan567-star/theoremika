// node samples/create-pack.mjs [1..20]
// No dependencies. Emits UTF-8 directly to a file, also in Windows PowerShell.
import {writeFile} from 'node:fs/promises';
const count=Number(process.argv[2]||6);
if(!Number.isInteger(count)||count<1||count>20)throw Error('Укажи число вариантов: от 1 до 20.');
const tasks=[];
for(let i=1;i<=count;i++){
 const a=i+1,x=2*i-1,b=3*i;
 tasks.push({
  externalId:'linear-'+i,familyId:'ax-plus-b',type:'number',
  title:'Линейное уравнение · '+i,prompt:`Найди x: ${a}x + ${b} = ${a*x+b}.`,
  answer:String(x),hint:`Вычти ${b} из обеих частей равенства.`,
  skill:'Линейные уравнения',minutes:3
 });
}
const file=new URL('generated.json',import.meta.url);
await writeFile(file,JSON.stringify({schemaVersion:2,sourceId:'my-linear-examples',tasks},null,2)+'\n');
console.log('Готово: samples/generated.json. Студия → Импорт JSON.');
