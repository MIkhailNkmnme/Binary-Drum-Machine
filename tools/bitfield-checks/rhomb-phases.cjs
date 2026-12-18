// node tools/bitfield-checks/rhomb-phases.cjs
const fs=require('node:fs'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const base=__filename.slice(0,-4);
const palette=['#70dacf','#ffcc7e','#a0baf4','#e198b7'], ids=['I','II','III','IV'];
const width=1160,height=926,cell=26;
const expected=[[1,0,0,0],[1,1,1,1],[1,2,2,0],[3,3,3,3],[5,2,2,4],[6,6,6,6],[5,8,8,4],[10,10,10,10]];
const parity=x=>((x%2)+2)%2;
function split(n){
  // Twice the geometric centre is n-1. For even n the reference cell
  // lies half a cell above and left of that point by definition.
  const even=n%2===0, origin=even?(n-2)/2:(n-1)/2;
  const source=Array(n*n).fill(null), restored=Array(n*n).fill(null);
  const parts=ids.map(()=>[]);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=x-origin,dy=y-origin;
    const ax=parity(dx),ay=parity(dy),k=ax+2*ay;
    if(Math.abs(2*x-n+1)+Math.abs(2*y-n+1)>n-1+Number(even))continue;
    const i=y*n+x;
    source[i]=i;
    parts[k].push({u:(dx-ax)/2,v:(dy-ay)/2,index:i});
  }
  for(const [k,p] of parts.entries())for(const {u,v,index} of p){
    assert(Number.isInteger(u)&&Number.isInteger(v));
    const x=origin+2*u+k%2, y=origin+2*v+(k>>1);
    assert(x>=0&&x<n&&y>=0&&y<n);
    assert.equal(restored[y*n+x],null);
    restored[y*n+x]=index;
  }
  assert.deepEqual(restored,source);
  const counts=parts.map(p=>p.length);
  assert.deepEqual(counts,expected[n-1]);
  console.log(n,counts,'identical');
  return parts;
}
function draw(even){
  const label=even?'Центр между четырьмя битами':'Центр внутри одного бита';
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
  text(1127,43,19,even?'ЧЁТНАЯ ВЫСОТА':'НЕЧЁТНАЯ ВЫСОТА','#8ee5db','end');
  text(31,83,20,even?'Вокруг точки центра ставим I и II сверху, III и IV снизу. Повторяем этот блок во все стороны.':'В центре ставим I. По горизонтали рядом II, по вертикали III, по диагоналям IV. Дальше через клетку.','#bed3de','start');
  const cols=[503,686,869,1052],cx=263;
  text(31,134,19,'Размер','#9fb9c6','start');
  text(cx,134,19,'Разметка','#9fb9c6');
  cols.forEach((x,k)=>text(x,134,22,'Фаза '+ids[k],palette[k]));
  svg.push('<path d="M395 108V904" stroke="#32505f"/>');
  const rows=[154,296,464,666,904];
  for(let r=0;r<4;r++){
    const n=2*r+1+Number(even),parts=split(n),cy=(rows[r]+rows[r+1])/2;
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
    if(even)svg.push('<circle cx="'+cx+'" cy="'+cy+'" r="5" fill="#08141e" stroke="#fff" stroke-width="2"/>');
    else svg.push('<rect x="'+(cx-12)+'" y="'+(cy-12)+'" width="24" height="24" fill="none" stroke="#fff" stroke-width="3"/>');
  }
  svg.push('</g></svg>');
  const filename=base+(even?'-even':'-odd');
  fs.writeFileSync(filename+'.svg',svg.join('\n')+'\n');
  return filename;
}
(async()=>{
  const files=[draw(false),draw(true)];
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
