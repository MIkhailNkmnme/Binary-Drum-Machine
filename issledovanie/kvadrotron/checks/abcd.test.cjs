'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {tiles,lines,coverage}=require('../spiral-abcd.js');
const {squarePath}=require('../spiral-sources.js');
const corners=[[-1,-1],[1,-1],[-1,1],[1,1]];
function unpack(t){
 const ids=[];
 for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
  const p=t.at(i,j);if(p===-1)continue;
  assert.deepEqual(t.local(p),[i,j]);ids.push(p);
 }
 assert.equal(new Set(ids).size,ids.length);
 return ids;
}
test('ABCD · 4 центра, 16 путей и 9 адресов на фрагменте 5 × 5',()=>{
 const s='0110010010100111001001110',src=new Int8Array(25);
 squarePath(5).forEach((p,i)=>src[p]=+s[i]);
 assert.equal(src.join(''),'00100'+'11111'+'10001'+'10101'+'00100');
 const groups=tiles(5,'abcd',0);
 assert.deepEqual(groups.map(t=>src[t.root]),[1,1,0,0]);
 assert.equal(src[12],0);
 assert.ok(groups.every(t=>unpack(t).includes(12)));
 const second=tiles(5,'abcd',2).flatMap(unpack);
 assert.equal(second.length,16);assert.equal(new Set(second).size,9);
 assert.deepEqual(tiles(5,'abcd16',2).map(t=>t.id),['A1','A2/B1','A3/C1','A4/B3/C2/D1','B2','B4/D2','C3','C4/D3','D4']);
});
test('ABCD · независимый обход всех ветвей диагональными шагами от центра до края',()=>{
 for(let side=1;side<=21;side+=2){
  const r=(side-1)/2;
  for(const [depth,kind] of ['root','abcd','abcd16'].entries()){
   if(depth>r){assert.equal(tiles(side,kind,0).length,0);continue}
   for(const t of tiles(side,kind,0)){
    const all=new Set();
    let ends=new Set([t.root]);
    for(let k=depth;k<=r;k++){
     for(const p of ends)all.add(p);
     if(k>0)assert.deepEqual(new Set(unpack(tiles(side,kind,k).find(q=>q.id===t.id))),ends);
     ends=new Set([...ends].flatMap(p=>corners.map(([x,y])=>p+x+y*side)));
    }
    assert.deepEqual(new Set(unpack(t)),all);
   }
  }
 }
});
test('Фазы · раздельные маршруты, маски, пропуски, декодирование слоёв A и B',()=>{
 const width=9,a={width,values:Int8Array.from({length:81},(_,i)=>i%3?i%2:-1)},b={width,values:Int8Array.from({length:81},(_,i)=>1-i%2)};
 for(const kind of ['abcd','abcd16','root',4,16,128,2048])for(const mode of ['all','spiral']){
  const groups=tiles(width,kind,0);
  const g=lines(groups,a,b,mode);
  const seen=new Map();
  for(let y=0;y<g.height;y++){
   const cells=[];
   for(let x=0;x<g.width;x++)if(g.values[y*g.width+x]>=0)cells.push(y*g.width+x);
   if(!cells.length)continue;
   const text=cells.map(k=>g.values[k]).join('');
   const h=g.decode({cells,text,n:text.length});
   const tile=groups.find(t=>t.id===h.phaseName);
   for(let j=0;j<h.n;j++){
    const p=h.cells[j];assert.ok(tile.local(p));
    const key=[tile.id,h.dir,h.layers[j],p].join('/');
    assert.ok(!seen.has(key));seen.set(key,true);
   }
  }
  const total=groups.flatMap(unpack).reduce((n,p)=>n+1+Number(a.values[p]>=0),0);
  assert.equal(seen.size,total*(mode==='all'?4:2));
 }
});
test('Фазы · обычные уровни, обратная сборка нечётного квадрата',()=>{
 for(const side of [5,17,257,363])for(const level of [4,16,64,128,256,512,1024,2048]){
  const seen=new Uint8Array(side**2);
  for(const tile of tiles(side,level))for(let y=0;y<tile.h;y++)for(let x=0;x<tile.w;x++){
   const p=tile.at(x,y);seen[p]++;
   const ij=tile.local(p);
   if(!ij||ij[0]!==x||ij[1]!==y)assert.fail('Не совпала обратная сборка');
  }
  assert.ok(seen.every(n=>n===1));
 }
});
test('ABCD · общие и одиночные, с повторами имён и без потери позиций',()=>{
 for(const n of [5,9,19])for(const k of ['abcd','abcd16'])for(const step of [0,2,(n-1)/2]){
  const all=tiles(n,k,step),shared=tiles(n,k,step,'shared'),single=tiles(n,k,step,'single');
  for(let i=0;i<all.length;i++)for(const p of unpack(all[i])){
   const occurs=all.filter(t=>t.local(p)).flatMap(t=>t.id.split('/')).length;
   assert.equal(!!single[i].local(p),occurs===1);
   assert.equal(!!shared[i].local(p),occurs>1);
  }
 }
 const distinct=mode=>new Set(tiles(5,'abcd16',2,mode).flatMap(unpack)).size;
 assert.equal(distinct('shared'),5);assert.equal(distinct('single'),4);
});
test('Ц + С · каждый шаг и каждая ветвь совпадают с обходом без выхода за границы',()=>{
 for(let n=3;n<=21;n+=2){
  const c=(n-1)/2;
  const next=p=>corners.map(([dx,dy])=>[p%n+dx,Math.floor(p/n)+dy])
   .map(([x,y])=>x<0||y<0||x>=n||y>=n?-1:y*n+x);
  for(const [depth,kind] of ['root','abcd','abcd16'].entries()){
   const all=tiles(n,kind,0,'all','both');
   const steps=Array.from({length:c+2},(_,k)=>tiles(n,kind,k,'all','both'));
   for(const [offset,origin] of ['Ц','С'].entries()){
    let roots=[['',c*n+c+offset]];
    for(let d=0;d<depth;d++)roots=roots.flatMap(([name,p])=>next(p).map((q,i)=>[name+(d?i+1:'ABCD'[i]),q])).filter(([,q])=>q>=0);
    const group=all.filter(t=>t.origin===origin);
    assert.equal(group.flatMap(t=>t.branches).length,roots.length);
    for(const [name,p] of roots){
     const t=group.find(t=>t.branches.includes(name));
     assert.equal(t.root,p);
     let ends=new Set([p]);
     const through=new Set();
     for(let k=depth;k<=Math.max(c+offset,depth+1);k++){
      for(const q of ends)through.add(q);
      if(k&&k<=c+offset)assert.deepEqual(new Set(unpack(steps[k].find(q=>q.id===t.id))),ends);
      ends=new Set([...ends].flatMap(next).filter(q=>q>=0));
     }
     assert.deepEqual(new Set(unpack(t)),through);
    }
   }
   assert.ok(steps[c+1].every(t=>t.origin==='С'));
   assert.equal(new Set(all.flatMap(unpack)).size,n*n);
  }
 }
});
test('Ц + С · полное покрытие и обратная сборка битов и пустых позиций',()=>{
 for(const side of [1,3,5,33,257,363])for(const kind of ['root','abcd','abcd16']){
  const src=Int8Array.from({length:side**2},(_,i)=>i%7?i%2:-1);
  const back=new Int8Array(src.length).fill(-2),seen=new Uint8Array(src.length);
  for(const t of tiles(side,kind,0,'all','both'))for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
   const p=t.at(i,j);if(p===-1)continue;
   const xy=t.local(p);
   if(!xy||xy[0]!==i||xy[1]!==j)assert.fail('Нарушено соответствие координат');
   seen[p]|=t.origin==='Ц'?1:2;
   back[t.at(...xy)]=src[p];
  }
  assert.deepEqual(back,src);
  assert.ok(seen.every((v,i)=>v===1+i%2));
  if(side===33)assert.equal(seen.filter(v=>v===2).length,544);
 }
});
test('Ц + С · строки и спирали не склеивают обходы, есть находки только из С',()=>{
 const width=33,a={width,values:Int8Array.from({length:width**2},(_,p)=>p%2)};
 for(const kind of ['root','abcd','abcd16'])for(const mode of ['all','spiral']){
  const g=lines(tiles(width,kind,0,'all','both'),a,null,mode);
  const found=new Set();
  for(let row=0;row<g.height;row++){
   const cells=[];
   for(let i=row*g.width;i<(row+1)*g.width;i++)if(g.values[i]>=0)cells.push(i);
   if(!cells.length)continue;
   const text=cells.map(i=>g.values[i]).join('');
   assert.ok(/^0+$|^1+$/.test(text));
   const h=g.decode({cells,n:cells.length,text});
   assert.equal(h.phaseName[0],text[0]==='1'?'С':'Ц');
   if(kind==='root'&&mode==='spiral')assert.equal(h.start,544+Number(text[0]));
   for(const p of h.cells)found.add(p);
  }
  assert.equal(found.size,width**2);
 }
});

test('Метки на поле · исходные координаты четырёх фаз, выбор старта, шага и общих клеток',()=>{
 for(const n of [1,3,5,7,33]){
  const ordinary=tiles(n,4),all=coverage(n,ordinary);
  assert.equal(all.count,n*n);
  if(n===33)assert.deepEqual([1,2,3,4].map(i=>all.map.filter(v=>v===i).length),[289,272,272,256]);
  for(const t of ordinary)for(const p of unpack(t))assert.equal(all.map[p],+t.id.split(' · ')[1]);
  for(const kind of ['root','abcd','abcd16'])for(const from of ['both','center','neighbor']){
   for(const step of [0,1,2,(n+1)/2])for(const filter of ['all','single','shared']){
    const phases=tiles(n,kind,step,filter,from),{map,counts,count}=coverage(n,phases);
    const expected=new Uint8Array(n*n);
    for(let p=0;p<expected.length;p++)if(phases.some(t=>t.local(p)))expected[p]=all.map[p];
    assert.deepEqual(map,expected);
    assert.equal(count,expected.filter(Boolean).length);
    assert.equal(counts.Ц,expected.filter(i=>i===1||i===4).length);
    assert.equal(counts.С,expected.filter(i=>i===2||i===3).length);
    if(from==='center')assert.equal(counts.С,0);
    if(from==='neighbor')assert.equal(counts.Ц,0);
    if(from==='both'&&!step&&filter==='all')assert.deepEqual(map,all.map);
   }
  }
 }
});
test('Сложенные CDEF · все ряды в порядке X, адреса и фильтры обратимы',()=>{
 const {layout,label}=require('../spiral-abcd.js');
 for(const side of [1,3,5,7,9,17,33])for(const kind of ['root','abcd','abcd16'])
 for(const from of ['center','neighbor','both'])for(const step of [0,1,2,(side+1)/2]){
  const raw=tiles(side,kind,step,'all',from);
  const blocks=tiles(side,'pack-'+kind,step,'all',from);
  assert.equal(blocks.length,raw.length);
  for(const [index,t] of blocks.entries()){
   assert.deepEqual(unpack(t),unpack(raw[index]));
   assert.equal(t.id,raw[index].id);
   for(let j=0;j<t.h;j++)for(let i=1;i<t.w;i++){
    const p=t.at(i,j);if(p<0)continue;
    assert.equal(p,t.at(i-1,j)+2);
    assert.equal(Math.floor(p/side),Math.floor(t.at(i-1,j)/side));
   }
  }
  for(const mode of ['single','shared']){
   const filtered=tiles(side,'pack-'+kind,step,mode,from);
   for(const [index,t] of filtered.entries()){
    const src=blocks[index];
    for(const p of unpack(t))assert.deepEqual(t.local(p),src.local(p));
   }
  }
  for(const [W,H] of [[1440,900],[390,844]]){
   const {cols,rows,branches}=layout(blocks,kind,W,H);
   for(const [i,b] of branches.entries()){
    assert.ok(b.left>=0&&b.top>=b.head&&b.left+b.tile.w<=cols&&b.top+b.tile.h<=rows);
    for(const c of branches.slice(0,i))assert.ok(b.left+b.tile.w<=c.left||c.left+c.tile.w<=b.left||
     b.top+b.tile.h<=c.top-c.head||c.top+c.tile.h<=b.top-b.head);
   }
  }
 }
 const groups=tiles(33,'pack-abcd',0,'all','both');
 assert.deepEqual(groups.map(t=>label(t.id)),['A·C','A·E','A·F','A·D','B·C','B·E','B·F','B·D']);
 assert.deepEqual(groups.map(t=>unpack(t).length),[481,481,481,481,528,496,528,496]);
});
test('Поиск в сложенных блоках · 0010 есть только в столбце B·C, без склейки ветвей',()=>{
 const {label}=require('../spiral-abcd.js'),width=5,values=new Int8Array(25);
 squarePath(5).forEach((p,i)=>values[p]=Number('010'[i%3]));
 function scan(kind){
  const g=lines(tiles(width,kind,0,'all','both'),{width,values},null,'col'),matches=[];
  for(let y=0;y<g.height;y++){
   const cells=[];
   for(let k=y*g.width;k<(y+1)*g.width;k++)if(g.values[k]>=0)cells.push(k);
   const i=cells.map(k=>g.values[k]).join('').indexOf('0010');
   if(i>=0)matches.push(g.decode({cells:cells.slice(i,i+4),n:4,text:'0010'}));
  }
  return matches;
 }
 assert.deepEqual(scan('abcd'),[]);
 const hits=scan('pack-abcd');
 assert.equal(hits.length,1);assert.equal(label(hits[0].phaseName),'B·C');
 assert.deepEqual(hits[0].cells,[1,5,11,15]);
});
test('Вплотную · без заголовков, перекрытий и вставок между соседними блоками',()=>{
 const {layout}=require('../spiral-abcd.js');
 for(const side of [5,9,33,257])for(const kind of ['root','abcd','abcd16','between','between16'])
 for(const start of ['center','neighbor','both'])for(const step of [0,2]){
  const blocks=tiles(side,'pack-'+kind,step,'all',start);
  for(const [w,h] of [[1000,600],[380,880]]){
   const regular=layout(blocks,kind,w,h),tight=layout(blocks,kind,w,h,true);
   assert.deepEqual(tight.branches.map(q=>q.name).sort(),regular.branches.map(q=>q.name).sort());
   for(const a of tight.branches){
    assert.equal(a.head,0);
    assert.ok(a.left>=0&&a.top>=0&&a.left+a.tile.w<=tight.cols&&a.top+a.tile.h<=tight.rows);
    assert.ok(regular.branches.some(b=>a.tile===b.tile&&a.name===b.name));
    let above=!a.top;
    for(const b of tight.branches)if(b!==a&&b.left+b.tile.w>a.left&&a.left+a.tile.w>b.left){
     assert.ok(a.top+a.tile.h<=b.top||b.top+b.tile.h<=a.top);
     if(b.top+b.tile.h===a.top)above=true;
    }
    assert.ok(above);
   }
  }
 }
});
