// node tools/bitfield-checks/rhomb-phases.cjs
const fs=require('node:fs'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const base=__filename.slice(0,-4);
const palette=['#70dacf','#ffcc7e','#a0baf4','#e198b7'], ids=['I','II','III','IV'];
const width=1160,height=926,cell=26;
const parity=x=>((x%2)+2)%2;
// Coordinates relative to the original central bit. Map the top of
// each shell to the right of the two top cells, then go clockwise.
// X,Y are relative to the even grid's upper-left central cell.
function pack(x,y){
  if(x>=0 && y<0) return [x+1,y+1];
  if(x>0 && y>=0) return [x,y+1];
  if(x<=0 && y>0) return [x,y];
  if(x<0 && y<=0) return [x+1,y];
  throw Error('Store the centre separately');
}
function unpack(X,Y){
  return [X-Number(Y<=0),Y-Number(X>0)];
}
function split(n,collect=true){
  const odd=n%2===1, r=odd?(n-1)/2:n/2;
  const origin=odd?r:r-1, area=n*n;
  const source=new Uint32Array(area), restored=new Uint32Array(area);
  const parts=ids.map(()=>[]), counts=[0,0,0,0];
  const grid=new Uint8Array(4*r*r);
  let core=null;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    if(Math.abs(2*i-n+1)+Math.abs(2*j-n+1)>2*r)continue;
    const index=j*n+i, x=i-origin,y=j-origin;
    // Every bit has a unique non-zero test label. Zero marks an empty site.
    source[index]=index+1;
    if(odd && x===0 && y===0){core=source[index];continue;}
    const [X,Y]=odd?pack(x,y):[x,y];
    const gx=X+r-1,gy=Y+r-1, g=gy*2*r+gx;
    assert(gx>=0&&gx<2*r&&gy>=0&&gy<2*r&&!grid[g]);
    grid[g]=1;
    const ring=(Math.abs(2*X-1)+Math.abs(2*Y-1))/2;
    assert(ring<=r);
    if(odd)assert.equal(ring,Math.abs(x)+Math.abs(y));
    const ax=parity(X),ay=parity(Y),k=ax+2*ay;
    const u=(X-ax)/2,v=(Y-ay)/2;
    assert(Number.isInteger(u)&&Number.isInteger(v));
    if(collect)parts[k].push({u,v,index,X,Y});
    counts[k]++;
    // Decode from phase number and phase coordinates only.
    const a=2*u+k%2,b=2*v+(k>>1);
    const [xx,yy]=odd?unpack(a,b):[a,b];
    const back=(yy+origin)*n+xx+origin;
    assert.equal(restored[back],0);
    restored[back]=source[index];
  }
  if(odd){
    assert.equal(restored[r*n+r],0);
    restored[r*n+r]=core;
  }
  assert.deepEqual(restored,source);
  assert.deepEqual(counts,Array(4).fill(r*(r+1)/2));
  if(collect||n===511)console.log(n,counts,'core',Number(odd),'identical');
  return parts;
}
function drawOdd(){
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="926" viewBox="0 0 1160 926" role="img" aria-labelledby="title desc">',
    '<title id="title">Один центральный бит и четыре равные фазы</title>',
    '<desc id="desc">Для каждого кольца верхнюю клетку ставим справа из двух верхних, далее идём по часовой стрелке. Белая клетка хранится отдельно.</desc>',
    '<rect width="1160" height="926" fill="#08141e"/>','<g font-family="Segoe UI,Arial,sans-serif" font-weight="600">'];
  function text(x,y,px,s,c='#e3eef6',anchor='middle'){
    svg.push('<text x="'+x+'" y="'+y+'" font-size="'+px+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>');
  }
  function tile(x,y,k,tag=true){
    const color=k===4?'#fff':palette[k];
    svg.push('<rect x="'+(x-11)+'" y="'+(y-11)+'" width="22" height="22" fill="'+color+'"/>');
    if(tag)text(x,y+5,13,k===4?'Ц':ids[k],'#08141e');
  }
  text(28,44,32,'Один центральный бит и четыре равные фазы','#e3eef6','start');
  text(28,79,19,'Белый бит храним отдельно. Остальные клетки каждого кольца переносим по порядку в чётный ромб.','#bed3de','start');
  const cols=[657,791,925,1059],cx=208,mx=476;
  for(const [x,s] of [[cx,'Исходный ромб'],[334,'Центр'],[mx,'Чётный ромб']])text(x,125,17,s,'#a9c1cd');
  cols.forEach((x,k)=>text(x,125,19,'Фаза '+ids[k],palette[k]));
  svg.push('<path d="M590 102V904" stroke="#32505f"/>');
  const edges=[142,225,339,486,679,914];
  for(let r=0;r<=4;r++){
    const n=2*r+1,parts=split(n),cy=(edges[r]+edges[r+1])/2;
    const count=r*(r+1)/2, sum=count*4+1;
    svg.push('<path d="M27 '+edges[r]+'H1133" stroke="#294654"/>');
    text(24,cy-3,21,n+' × '+n,'#e3eef6','start');
    text(24,cy+22,16,sum+' бит','#abc5d0','start');
    tile(cx,cy,4);tile(334,cy,4);
    if(!r)text(mx,cy+6,17,'пусто','#9fb9c6');
    else text(370,cy+7,19,'+','#9fb9c6');
    parts.forEach((p,k)=>{
      if(!p.length){text(cols[k],cy+7,19,0,palette[k]);return;}
      const us=p.map(t=>t.u),vs=p.map(t=>t.v);
      const uc=(Math.min(...us)+Math.max(...us))/2,vc=(Math.min(...vs)+Math.max(...vs))/2;
      for(const {index,X,Y,u,v} of p){
        tile(cx+24*(index%n-r),cy+24*(Math.floor(index/n)-r),k);
        tile(mx+24*(X-.5),cy+24*(Y-.5),k);
        tile(cols[k]+24*(u-uc),cy-13+24*(v-vc),k,false);
      }
      text(cols[k],cy+12*r+14,20,count,palette[k]);
    });
    if(r)svg.push('<circle cx="'+mx+'" cy="'+cy+'" r="4" fill="#08141e" stroke="#fff" stroke-width="2"/>');
  }
  svg.push('</g></svg>');
  fs.writeFileSync(base+'-odd.svg',svg.join('\n')+'\n');
  return base+'-odd';
}
function drawEven(){
  const label='Центр между четырьмя битами';
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="926" viewBox="0 0 1160 926" role="img" aria-labelledby="title desc">',
    '<title id="title">'+label+'</title>',
    '<desc id="desc">Слева разметка исходного ромба, справа четыре выборки через одну строку и столбец. Числа указывают количество битов.</desc>',
    '<rect width="1160" height="926" fill="#08141e"/>','<g font-family="Segoe UI,Arial,sans-serif" font-weight="600">'];
  function text(x,y,px,s,c='#e3eef6',anchor='middle'){
    svg.push('<text x="'+x+'" y="'+y+'" font-size="'+px+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>');
  }
  function tile(x,y,k,tag){
    svg.push('<rect x="'+(x-cell/2+1)+'" y="'+(y-cell/2+1)+'" width="24" height="24" fill="'+palette[k]+'"/>');
    if(tag)text(x,y+5,14,ids[k],'#091723');
  }
  text(31,46,33,label,'#e3eef6','start');
  text(1127,43,19,'ЧЁТНАЯ ВЫСОТА','#8ee5db','end');
  text(31,83,20,'Вокруг точки центра ставим I и II сверху, III и IV снизу. Повторяем этот блок во все стороны.','#bed3de','start');
  const cols=[503,686,869,1052],cx=263;
  text(31,134,19,'Размер','#9fb9c6','start');
  text(cx,134,19,'Разметка','#9fb9c6');
  cols.forEach((x,k)=>text(x,134,22,'Фаза '+ids[k],palette[k]));
  svg.push('<path d="M395 108V904" stroke="#32505f"/>');
  const rows=[154,296,464,666,904];
  for(let r=0;r<4;r++){
    const n=2*r+2,parts=split(n),cy=(rows[r]+rows[r+1])/2;
    const sum=parts.flat().length;
    svg.push('<path d="M30 '+rows[r]+'H1130" stroke="#294654"/>');
    text(31,cy-4,24,n+' × '+n,'#e3eef6','start');
    text(31,cy+24,18,sum+(sum===4||sum===24?' бита':' бит'),'#9fb9c6','start');
    for(const [k,p] of parts.entries()){
      const x0=cols[k],y0=cy-16;
      if(!p.length){text(x0,y0+6,17,'пусто','#89a1af');}
      else{
        const us=p.map(t=>t.u),vs=p.map(t=>t.v);
        const uc=(Math.min(...us)+Math.max(...us))/2, vc=(Math.min(...vs)+Math.max(...vs))/2;
        for(const {u,v,index} of p){
          tile(cx+cell*(index%n-(n-1)/2),cy+cell*(Math.floor(index/n)-(n-1)/2),k,true);
          tile(x0+cell*(u-uc),y0+cell*(v-vc),k,false);
        }
      }
      text(x0,cy+34+r*10,22,p.length,palette[k]);
    }
    svg.push('<circle cx="'+cx+'" cy="'+cy+'" r="5" fill="#08141e" stroke="#fff" stroke-width="2"/>');
  }
  svg.push('</g></svg>');
  const filename=base+'-even';
  fs.writeFileSync(filename+'.svg',svg.join('\n')+'\n');
  return filename;
}
(async()=>{
  for(let n=11;n<=511;n+=2)split(n,false);
  const files=[drawOdd(),drawEven()];
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
    for(const f of files){
      await page.goto(pathToFileURL(f+'.svg').href);
      assert.equal(await page.locator('parsererror').count(),0);
      assert(await page.evaluate(()=>[...document.querySelectorAll('text')].every(t=>{const b=t.getBBox();return b.x>=0&&b.x+b.width<=1160})));
      await page.screenshot({path:f+'.png'});
      if(process.env.PREVIEW)await page.screenshot({path:'../_scratch/rd256/'+require('node:path').basename(f)+'.png',scale:'css'});
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
