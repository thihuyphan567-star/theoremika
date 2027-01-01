import test from 'node:test';
import {strict as A} from 'node:assert';
import {normalizeMode,checkModeBind,allowedLocalHost} from '../server/runtime-mode.mjs';
test('Local demo, matching origins and HTTPS policy',()=>{
 A(allowedLocalHost('127.0.0.1:3086')); A(allowedLocalHost('[::1]:3086')); A(!allowedLocalHost('demo.example.test'));
 A.equal(normalizeMode({PUBLIC_URL:'http://127.0.0.1:3085/'}).APP_ORIGIN,'http://127.0.0.1:3085');
 A.throws(()=>normalizeMode({APP_ORIGIN:'https://school.example.test',PUBLIC_URL:'https://other.example.test',SECURE_COOKIE:'1'}));
 A.throws(()=>normalizeMode({APP_ORIGIN:'https://school.example.test/setup',SECURE_COOKIE:'1'}));
 A.throws(()=>normalizeMode({APP_ORIGIN:'http://school.example.test',SECURE_COOKIE:'1'}));
 A.throws(()=>normalizeMode({APP_ORIGIN:'https://school.example.test',SECURE_COOKIE:'1',TEST_ACCOUNTS:'1'}));
 A.equal(normalizeMode({APP_ORIGIN:'https://school.example.test',SECURE_COOKIE:'1'}).PUBLIC_URL,'https://school.example.test');
 A.throws(()=>checkModeBind({TEST_ACCOUNTS:'1'},'0.0.0.0'));
 A.doesNotThrow(()=>checkModeBind({TEST_ACCOUNTS:'1',LOCAL_DEMO_CONTAINER:'1'},'0.0.0.0'));
});
