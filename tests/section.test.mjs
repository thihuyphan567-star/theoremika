import {strict as A} from 'node:assert';
import {clipCube} from '../public/lab-section.js';
const close=(a,b)=>A.ok(Math.abs(a-b)<1e-6,a+' !== '+b);
const plus=(n)=>Math.max(0,n)**2;
for(const c of [-1,0,...Array.from({length:179},(_,i)=>(i+1)/10),18,19]){
 const g=clipCube(c),v=g.vertices;
 const len=c<0||c>18?0:c===0||c===18?1:c<=6||c>=12?3:6;
 A.equal(v.length,len,'vertex count at '+c);
 A.equal(new Set(v.map(p=>p.join(','))).size,v.length);
 for(const p of v){
  close(p.reduce((a,b)=>a+b,0),c);
  A.ok(p.every(x=>x>=-1e-8&&x<=6+1e-8),'point outside cube');
  if(len>1)A.ok(p.filter(x=>Math.abs(x)<1e-8||Math.abs(x-6)<1e-8).length>=2,'vertex off edge');
 }
 const area=c<0||c>18?0:Math.sqrt(3)/2*(plus(c)-3*plus(c-6)+3*plus(c-12));
 const per=(c<0||c>18?0:3*Math.min(c,6,18-c))*Math.SQRT2;
 close(g.area,area);close(g.perimeter,per);
}
const p=clipCube(9);
A.deepEqual(p.vertices.map(v=>v.join(',')).sort(),['0,3,6','0,6,3','3,0,6','3,6,0','6,0,3','6,3,0'].sort());
console.log('PASS 183 cuts: boundaries, edge incidence, unique polygon, piecewise area & perimeter, six exact central vertices');
