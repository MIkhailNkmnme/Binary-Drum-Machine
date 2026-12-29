'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const axes=require('../spiral-axis.js'),arrivals=require('../spiral-arrivals.js');
const code=file=>fs.readFileSync(require.resolve(file),'utf8');
const {squarePath}=vm.runInNewContext(code('../spiral-search.js').split('const kvSearchForm')[0]+'\nKvSearchSource');
// Use the actual model of the independent step-by-step demonstration.
const figures=code('../../spiral-512/figures.js');
const build=vm.runInNewContext(figures.slice(figures.indexOf(' function spiral('),figures.indexOf(' const small='))+'\nspiral',{SpiralAxis:axes});
for(const [axis,first] of [['diag',[-1,0]],['anti',[1,0]],['h',[0,1]],['v',[0,-1]]]){
 test('Ось B '+axis+' · геометрия, входы и точное совпадение плееров',()=>{
  for(const n of [1,2,8,25,820,131328]){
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
