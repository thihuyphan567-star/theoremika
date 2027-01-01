import {strict as A} from 'node:assert';
import {randomUUID,randomBytes} from 'node:crypto';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {login,students,profile,issue} from '../public/ui.js';
import {notebook,today} from '../public/hub.js';
import {identityRoute,claimScreen,otherSession} from '../public/identity.js';

// HTML contract, not a browser or layout test.
test('Первый вход и приглашения: разметка и отсутствие секретов в статическом пакете',async()=>{
 const token=randomBytes(32).toString('base64url');
 A.equal(identityRoute('setup'),'owner');
 A.equal(identityRoute('activate'),'activate');
 A.equal(identityRoute('reset'),'reset');
 A.equal(identityRoute('invalid'),null);
 A.doesNotMatch(claimScreen('setup','short'),/name="password"/);
 for(const route of ['setup','activate','reset']){
  const form=claimScreen(route,token);
  A.doesNotMatch(form,new RegExp(token));
  A.match(form,/id="claim-account"/);
  A.match(form,/autocomplete="new-password"/);A.match(form,/minlength="12"/);
  A.match(form,/name="repeat"/);
  A.equal(form.includes('name="display_name"'),route==='setup');
 }
 A.match(otherSession(),/data-do="logout"/);
 const data={body:{dataset:{}},documentElement:{dataset:{theme:'dark'}}};
 const url=new URL('http://127.0.0.1:3085');
 const learner={id:randomUUID(),email:'learner@example.test',name:'Оля & Анна',claimed:false,enabled:true,state:'waiting',invite:randomUUID(),expires_at:new Date().toISOString()};
 const home={students:[learner],user:{id:learner.id,name:learner.name,email:learner.email,role:'student'},works:[],lessons:[]};
 const invite={id:learner.invite,student:learner.id,token};
 const oldDocument=globalThis.document,oldLocation=globalThis.location;
 try{
  globalThis.document=data;globalThis.location=url;
  A.doesNotMatch(login(),/quick-login|Mock-Sigma|Mock-Group/);
  A.doesNotMatch(notebook(home,new Set()),/manual-link/);
  const first=today(home,new Set());A.doesNotMatch(first,/Прими приглашение/);A.match(first,/Открыть лабораторию/);
  const teacher={...home,user:{...home.user,role:'teacher'},students:[],notes:[],groups:[]};
  const setup=today(teacher,new Set());A.match(setup,/Пригласи первого ученика/);A.doesNotMatch(setup,/Все решения проверены/);
  A.match(today({...teacher,students:[learner]},new Set()),/Ждём первого входа/);
  A.doesNotMatch(profile(home.user),/Приглашения и тетрадь/);
  const output=students(home,invite);
  A.match(output,/id="new-contact"/);A.match(output,/Оля &amp; Анна/);
  A.ok(output.includes(url.origin+'/#activate/'+token));
  A.match(output,/адрес локальный/);
  A.doesNotMatch(students(home,{...invite,id:randomUUID()}),new RegExp(token));
  learner.state='connected';learner.claimed=true;
  const connected=students(home,invite);
  A.doesNotMatch(connected,new RegExp(token));A.match(connected,/Приостановить доступ/);
  learner.enabled=false;A.match(students(home,null),/Вернуть доступ/);
  A.doesNotMatch(issue(home,learner.id),/id="issue"/);
  data.body.dataset.fixtures='yes';
  A.match(login(),/quick-login/);
  A.doesNotMatch(students(home,null),/id="new-contact"|Вернуть доступ/);
  A.match(notebook(home,new Set()),/manual-link/);
 }finally{
  globalThis.document=oldDocument;globalThis.location=oldLocation;
 }
 for(const source of ['app','ui','identity']){
  const js=await readFile(new URL('../public/'+source+'.js',import.meta.url),'utf8');
  A.ok(!/Mock-(Sigma|Group|Delta|Pi)-\d+/.test(js),source+'.js: соберите клиент без тестовых паролей');
 }
});
