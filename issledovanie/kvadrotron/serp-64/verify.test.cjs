const {test}=require('node:test'),assert=require('node:assert/strict');
const {sizes,build,layout,levels}=require('./model.js');
for(const kind of ['serp','serp90'])for(const n of sizes)test(kind+' · '+n,()=>{
 const {rows,bits,side,source,path,coords,ones}=build(n,kind);
 assert.equal(bits.length,kind==='serp'?n*(n+1)/2:n*n);
 assert.equal(ones,3**Math.log2(n));assert.ok(side%2&&side**2>=bits.length&&(side-2)**2<bits.length);
 for(let r=0;r<n;r++){
  let expected='';
  for(let x=0;x<=r;x++)expected+=Number((x&r)===x);
  assert.equal(rows[r],kind==='serp'?expected:expected.split('').join('0'));
 }
 const mid=(side-1)/2;
 assert.equal(path[0],mid*side+mid);assert.equal(path[1],path[0]-side);
 let a='',b='';const used=new Set();
 for(const [i,k] of path.entries()){
  assert.ok(!used.has(k));used.add(k);
  const {x,y}=coords[k],other=coords[x*side+y];
  assert.equal(coords[k].a,i<bits.length?i:-1);assert.equal(other.b,coords[k].a);
  if(i>=bits.length){assert.equal(coords[k].A,'·');continue}
  a+=coords[k].A;b+=other.B;
  assert.equal(rows[source[i].y][source[i].x],bits[i]);
 }
 assert.equal(a,bits);assert.equal(b,bits);
 for(let step=0;step<=levels(side);step++){
  const {nx,ny,points,xs,ys}=layout(side,step);
  assert.equal(nx*ny,2**step);
  const packed=Array(side**2),back=[];
  for(const [i,p] of points.entries()){
   const pos=p.y*side+p.x;
   assert.equal(packed[pos],undefined);packed[pos]=coords[i];
  }
  // Обратный проход по разложенным блокам, независимо от списка точек.
  for(const y of ys)for(const x of xs){
   assert.ok(x.count>0&&y.count>0);
   for(let row=0;row<y.count;row++)for(let col=0;col<x.count;col++){
    const k=(row*ny+y.r)*side+col*nx+x.r;
    back[k]=packed[(y.start+row)*side+x.start+col];
   }
  }
  assert.equal(back.length,coords.length);for(let k=0;k<coords.length;k++)assert.equal(back[k],coords[k]);
  for(const c of back){
   assert.equal(c.AB,c.A+c.B);
   assert.equal(c.XOR,c.a<0||c.b<0?'·':c.A===c.B?'0':'1');
  }
 }
});
test('XOR 64 · обе пары чётко различаются на шестом квадрате',()=>{
 const {catalog,region,cellAt}=require('./model.js'),d=build(64,'serp90');
 const c=catalog(d,9),larger=catalog(d,11);
 const pairs=c.entries.filter(e=>e.frames.length>1).map(e=>e.frames);
 assert.equal(c.entries.length,4094);assert.deepEqual(pairs,[[528,3568],[1880,2216]]);
 assert.equal(larger.entries.length,4096);
 for(const [a,b] of pairs){
  const diff=region(65,11).keys.filter(k=>cellAt(d,k,a).XOR!==cellAt(d,k,b).XOR);
  assert.equal(diff.length,10);
  for(const k of diff)assert.equal(Math.max(Math.abs(k%65-32),Math.abs(Math.floor(k/65)-32)),5);
 }
});
