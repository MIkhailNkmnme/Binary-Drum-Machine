const test=require('node:test'),assert=require('node:assert/strict');
const {width:w,height:h,read,tracks,compare}=require('./model.js');
const {squarePath}=require('../spiral-sources.js');
const {map}=require('../spiral-axis.js');
test('Все 52 ленты · проверка каждого бита и каждой пустоты по кольцам и формуле Паскаля',()=>{
 assert.deepEqual([w,h,tracks.length],[4159,32,52]);
 const bits=[];
 for(let y=0;y<64;y++)for(let x=0;x<=2*y;x++)bits.push(Number(x%2===0&&(y&(x/2))===x/2));
 const slots=new Int32Array(65*65).fill(-1),path=squarePath(65);
 bits.forEach((_,i)=>slots[path[i]]=i);
 tracks.forEach(({id,q,axis},t)=>{
  const lanes=read(t),mirror=map(65,axis);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const d=y+1,age=x-(32-d),j=Math.max(0,age-4095);
   let a=-1,b=-1;
   if(age>=0&&j<2*d){
    const frame=4095-(age-j);
    let u=d-1-j,v=-d;
    for(let i=0;i<q;i++)[u,v]=[-v,u];
    const p=(v+32)*65+32+u,i=slots[p],k=slots[mirror(p)];
    if(i>=0)a=bits[(i+frame)%4096];
    if(k>=0)b=bits[(k+4096-frame)%4096];
   }
   const offset=y*w+x;
   const expected=id===4?(a<0||b<0?-1:Number(a!==b)):id===2?b:a;
   if(lanes[0][offset]!==expected||id===3&&lanes[1][offset]!==b)assert.fail([t,x,y].join('/'));
  }
 });
});
test('Счётчики и пустоты · поворот и сдвиг не переносят биты через край',()=>{
 assert.deepEqual(compare(0,4)[0].pairs,[87292,17809,17925,4911]);
 const {rows,pairs}=compare(0,0)[0];
 assert.deepEqual(pairs,[108499,0,0,23596]);
 assert.equal(rows[4][0],-1);
 for(const {rows} of compare(8,4,-12,3,true)){
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=y*w+x,u=rows[0][k],v=x+12<w&&y>=3?read(4)[0][(h-1-y+3)*w+w-1-x-12]:-1;
   assert.equal(rows[1][k],v);
   assert.equal(rows[2][k],Math.min(u,v)<0?-1:Number(u!==v));
   assert.equal(rows[3][k],Math.min(u,v)<0?-1:u*v);
   assert.equal(rows[4][k],Math.min(u,v)<0?-1:Number(u===v));
  }
 }
});
test('Все 813 наклонов · сверка чисел графика с отдельным поклеточным подсчётом',()=>{
 const {scan}=require('./model.js');
 const scores=scan({first:0,second:4});
 assert.equal(scores.length,813);
 assert.equal(new Set(scores.map(d=>[d.s,d.e].join('/'))).size,813);
 const a=read(0)[0],b=read(4)[0];
 for(const d of scores){
  let n=0,and=0,xor=0;
  for(let y=0;y<h;y++){
   const dx=Math.sign(d.s)*(d.e?Math.ceil:Math.floor)(Math.abs(d.s)*y/4);
   for(let x=Math.max(dx,0);x<Math.min(w,w+dx);x++){
    const i=y*w+x;
    if(a[i]<0||b[i-dx]<0)continue;
    n++;and+=a[i]*b[i-dx];xor+=Number(a[i]!==b[i-dx]);
   }
  }
  assert.deepEqual([d.n,d.and,d.xor,d.xnor],[n,and,xor,n-xor]);
 }
 assert.deepEqual(scores.filter(d=>d.and===Math.max(...scores.map(k=>k.and))).map(d=>d.s),[16]);
 assert.equal(scores.find(d=>d.s===16).and,5817);
});
test('Наклоны и оба канала с поворотом · таблица и развёрнутая лента дают одинаковый результат',()=>{
 const {scan}=require('./model.js');
 for(const [first,second,dx,dy] of [[8,24,-33,1],[16,47,32,-3],[44,8,100,-1]]){
  const results=scan({first,second,dx,dy,turn:true});
  for(let i=0;i<results.length;i+=29){
   const d=results[i],lanes=compare(first,second,dx,dy,true,d.s,d.e,true);
   const [p,q,r,s]=lanes[0].pairs.map((v,j)=>v+lanes[1].pairs[j]);
   assert.deepEqual([d.n,d.and,d.xor,d.xnor],[p+q+r+s,s,q+r,p+s]);
  }
 }
});
test('64 пары A и B · все максимумы AND и ссылки на них',()=>{
 const {scan}=require('./model.js');
 const html=require('node:fs').readFileSync(__dirname+'/index.html','utf8');
 const idx=[0,2,1,3],totals={};
 for(let axis=0;axis<4;axis++)for(let j=0;j<4;j++){
  const b=4+12*axis+j,ref=4+(j+idx[axis])%4;
  assert.deepEqual(read(b),read(ref));
  for(let a=0;a<4;a++){
   const scores=scan({first:a,second:b}),best=Math.max(...scores.map(d=>d.and));
   const winners=scores.filter(d=>d.and===best);
   assert.equal(winners.length,1);
   const k=winners[0].s;
   totals[k/4]=(totals[k/4]||0)+1;
   const cell='a='+a+'&amp;b='+ref+'&amp;s='+k+'">'+(k<0?'−12':k?'+4':'0')+' · '+best.toLocaleString('ru-RU')+'</a>';
   assert.ok(html.includes(cell),cell);
  }
 }
 assert.deepEqual(totals,{0:32,4:20,'-12':12});
});
