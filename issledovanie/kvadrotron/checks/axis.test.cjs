'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const axes=require('../spiral-axis.js'),arrivals=require('../spiral-arrivals.js'),layout=require('../spiral-layout.js');
const code=file=>fs.readFileSync(require.resolve(file),'utf8');
const {squarePath}=vm.runInNewContext(code('../spiral-search.js').split('const kvSearchForm')[0]+'\nKvSearchSource');
// Use the actual model of the independent step-by-step demonstration.
const figures=code('../../spiral-512/figures.js');
const build=vm.runInNewContext(figures.slice(figures.indexOf(' function spiral('),figures.indexOf(' const small='))+'\nspiral',{SpiralAxis:axes,SpiralLayout:layout});
for(const [axis,first] of [['diag',[-1,0]],['anti',[1,0]],['h',[0,1]],['v',[0,-1]]]){
 test('Ось B '+axis+' · геометрия, входы и точное совпадение плееров',()=>{
  for(const n of [1,2,8,25,26,27,28,36,49,820,131328]){
   const bits=Array.from({length:n},(_,i)=>String((i^(i>>>3)^(i>>>5))&1)).join('');
   const {a,b,side,r,read}=build(n,bits,axis);
   const pos=squarePath(side),map=axes.map(side,axis);
   const route=arrivals.path(pos,n,side,map);
   const k=Math.min(n-1,12169),centre=r*side+r;
   if(n>1)assert.equal(map(pos[1]),centre+first[0]+first[1]*side);
   let live=0;
   for(let p=0;p<pos.length;p++){
    const q=map(p),[x,y]=axes.get(axis).xy(p%side-r,Math.floor(p/side)-r);
    assert.equal(q,(y+r)*side+x+r);assert.equal(map(q),p);
    const m=a[q];
    assert.equal(b[p],m);
    assert.equal(route.code(p,1,'both',0),0);
    const v=read(p,k);
    assert.equal(v.u,a[p]<0?undefined:bits[(a[p]+k)%n]);
    assert.equal(v.v,m<0?undefined:bits[(m-k+n)%n]);
    if(m<0)continue;
    assert.equal(pos[m],q);
    live++;
    if(m>0)assert.equal(route.code(p,1,'both',1),[-side,1,side,-1].indexOf(map(pos[m-1])-p)+1);
    if(m<n-1)assert.equal(route.departure(p,1,'both',1),[-side,1,side,-1].indexOf(map(pos[m+1])-p)+1);
   }
   assert.equal(live,n);
  }
 });
}

test('Квадрат · 28 битов из семи рядов, три замены и отмена',()=>{
 const bits=['1','11','101','1111','10001','110011','1010101'].join('');
 const model=build(28,bits,'diag',true);
 assert.equal(model.side,5);
 for(const placed of [25,26,27,28,27,26,25]){
  const a=Array.from(model.path,p=>model.read(p,0,false,placed).i);
  const b=Array.from(model.path,p=>model.read(axes.map(5,'diag')(p),0,false,placed).j);
  const expected=Array.from({length:25},(_,k)=>k+25<placed?k+25:k);
  assert.deepEqual(a,expected);assert.deepEqual(b,expected);
  assert.equal(a.map(k=>bits[k]).join(''),bits.slice(25,placed)+bits.slice(placed-25,25));
 }
 assert.equal(bits.slice(25),'101');
 const normal=build(28,bits);
 assert.equal(normal.side,7);
 assert.deepEqual(Array.from(normal.path,p=>normal.read(p,0).i),Array.from({length:28},(_,i)=>i));
});

test('Квадрат · сверка с последовательной записью по всем четырём осям',()=>{
 for(const axis of ['diag','anti','h','v']){
  for(const [n,side] of [[1,1],[2,1],[8,1],[9,3],[17,3],[18,3],[24,3],[25,5],[28,5],[36,5],[48,5],[49,7],[820,27],[131328,361]]){
   const source=Array.from({length:n},(_,k)=>String((k^(k>>>1))&1)).join('');
   const m=build(n,source,axis,true);
   assert.equal(m.side,side);
   const pos=squarePath(side),map=axes.map(side,axis);
   const route=arrivals.path(pos,m.capacity,side,map,n);
   const seq=new Int32Array(side*side).fill(-1);
   for(let i=0;i<n;i++)seq[pos[i%seq.length]]=i;
   const k=Math.min(17,n-1);
   for(let p=0;p<seq.length;p++){
    const q=map(p),v=m.read(p,k);
    assert.equal(v.i,(seq[p]+k)%n);assert.equal(v.j,(seq[q]+n-k)%n);
    assert.equal(v.u,source[v.i]);assert.equal(v.v,source[v.j]);
    assert.equal(m.read(p,k,true).i,seq[p]);
    assert.equal(m.visit(m.a[p]),seq[p]);
    if(n===m.capacity)continue;
    assert.equal(route.describe(p,0,'both',1,true).startsWith('из потока'),seq[p]===n-1);
    assert.equal(route.describe(p,1,'both',1,true).endsWith('в поток'),seq[q]===n-1);
   }
  }
 }
});
