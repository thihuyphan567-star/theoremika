import test from 'node:test';
import {strict as A} from 'node:assert';
import {byteRange} from '../server/course-assets.mjs';
test('MP4: одиночные HTTP ranges, неполные и недопустимые границы',()=>{
 A.equal(byteRange(undefined,100),null);
 A.deepEqual(byteRange('bytes=0-8',100),[0,8]);
 A.deepEqual(byteRange('bytes=99-',100),[99,99]);
 A.deepEqual(byteRange('bytes=8-800',100),[8,99]);
 A.deepEqual(byteRange('bytes=-800',100),[0,99]);
 for(const x of ['bytes=-0','bytes=100-','bytes=90-89','bytes=9-10,15-17','bytes=-','wrong','bytes=9999999999999999-']) A.equal(byteRange(x,100),false,x);
});
