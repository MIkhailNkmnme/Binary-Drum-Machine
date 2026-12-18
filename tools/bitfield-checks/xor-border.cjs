// From the repository root: node tools/bitfield-checks/xor-border.cjs
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const {read,grid,empty:E}=require('../../issledovanie/romb-down-256/diamond-xor/grid.js');
const rows=read('diamond'), edges=grid(rows);
const around=[[0,-1],[1,0],[0,1],[-1,0]];
const at=(x,y)=>rows[y]?.[x]??E;
const marked=(x,y)=>x===4&&y===3||x===2&&y===5;
const outer=[],inner=[],bits=[];
for(let y=-2;y<=6;y++)for(let x=-2;x<=6;x++){
  if(at(x,y)!==E)bits.push({x,y,value:at(x,y)});
  const sides=edges.filter(e=>Math.abs(e.x-2*x)+Math.abs(e.y-2*y)===1&&e.keep!==E);
  if(!sides.length)continue;
  const corners=around.map(([dx,dy])=>at(x+dx,y+dy));
  const value=sides.reduce((s,e)=>s^e.keep,0);
  assert.equal(value,corners.reduce((s,b)=>s^Number(b===1),0));
  const site={x,y,value,corners,count:sides.length};
  (sides.length===4?inner:outer).push(site);
}
assert.equal(inner.length,13);
assert.equal(outer.length,12);
assert.equal(outer.filter(e=>e.count===1).length,4);
assert.equal(outer.filter(e=>e.count===2).length,8);
assert.equal(outer.filter(e=>e.value).length,5);
assert.deepEqual(outer.filter(e=>marked(e.x,e.y)).map(e=>e.corners),[[0,E,E,0],[0,E,E,E]]);
// Count the second alignment separately, with centres at original grid intersections.
const positions=[0,0];
for(let u=-1;u<=5;u++)for(let v=-1;v<=5;v++){
  if(u>=0&&u<5&&v>=0&&v<5)continue;
  const x=u-v+4,y=u+v;
  const count=edges.filter(e=>Math.abs(e.x-x)+Math.abs(e.y-y)===1&&e.keep!==E).length;
  assert(count===1||count===2);
  positions[x&1]++;
}
assert.deepEqual(positions,[12,12]);
console.log({outer:outer.length,positions,marked:outer.filter(e=>marked(e.x,e.y))});
const w=1120,h=620,d=54;
const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="620" viewBox="0 0 1120 620" role="img"><title>Внешние ромбы два на два с центрами в пустых клетках</title><rect width="1120" height="620" fill="#08141e"/><path stroke="#274653" d="M560 28V590"/><g font-family="Segoe UI,Arial,sans-serif" font-weight="600" text-anchor="middle">'];
function text(x,y,s,size,color='#e6f3fa'){
 svg.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+s+'</text>');
}
function poly(points,fill,stroke,thick){
 svg.push('<polygon points="'+points.join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-linejoin="round" stroke-width="'+thick+'"/>');
}
for(const panel of [0,1]){
 const cx=280+560*panel,cy=300;
 text(cx,42,panel?'12 ромбов с центром в ∅':'Два отмеченных ромба',27);
 const p=(x,y)=>[cx+(x-2)*d,cy+(y-2)*d];
 const diamond=({x,y})=>around.map(([a,b])=>p(x+a,y+b));
 for(const {x,y} of outer){
   const [X,Y]=p(x,y);
   svg.push('<rect x="'+(X-27)+'" y="'+(Y-27)+'" width="54" height="54" fill="none" stroke="#547181" stroke-dasharray="4 4"/>');
 }
 for(const e of edges){
   if(e.keep===E)continue;
   const x=e.x/2,y=e.y/2,dx=e.x%2?0.5:0,dy=0.5-dx;
   for(const side of [-1,1]){
     const v=side===-1?e.a:e.b;
     poly([p(x-dy,y-dx),p(x+side*dx,y+side*dy),p(x+dy,y+dx)],v===E?'#f3aa4e':v===1?'#79e1d5':'#1a3d50',v===E?'#835326':'#335767',1);
   }
 }
 if(panel){
   for(const e of outer)poly(diamond(e),e.value?'#79e1d5':'#1a3d50','#8ab8ca',2);
 }else{
   for(const e of outer.filter(e=>marked(e.x,e.y))){
     for(const [a,b] of around){
       if(at(e.x+a,e.y+b)===E){
         const [x,y]=p(e.x+a,e.y+b);
         text(x+14*a,y+14*b+6,'∅',19,'#adc0ce');
       }
     }
   }
 }
 for(const e of outer.filter(e=>marked(e.x,e.y)))poly(diamond(e),'none','#ff6656',4);
 const labels=panel?outer:bits;
 for(const {x,y,value} of labels){
   const [X,Y]=p(x,y);
   svg.push('<circle cx="'+X+'" cy="'+Y+'" r="12" fill="'+(value?'#79e1d5':'#1a3d50')+'"/>');
   text(X,Y+7,value,20,value?'#07131d':'#e6f3fa');
 }
 text(cx,553,panel?'5 единиц и 7 нулей':'Справа два нуля, внизу один',21,'#ffcf82');
 text(cx,585,panel?'В каждом ромбе показан результат XOR.':'Остальные вершины лежат в пустоте.',17,'#b9cedb');
}
svg.push('</g></svg>');
const base=__filename.slice(0,-4);
fs.writeFileSync(base+'.svg',svg.join('\n')+'\n');
(async()=>{
const browser=await chromium.launch({headless:true});
try{
const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
await page.goto(require('node:url').pathToFileURL(base+'.svg').href);
assert.equal(await page.locator('parsererror').count(),0);
await page.screenshot({path:base+'.png'});
if(process.env.PREVIEW)await page.screenshot({path:'../_scratch/rd256/xor-border.png',scale:'css'});
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
