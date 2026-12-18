// Render the dimension drawing from its 511 odd-length rows.
// node tools/bitfield-checks/rhomb-511.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const dir='issledovanie/romb-down-256/phase-split/';
const name=dir+'rhomb-511',side=511,c=side>>1;
const rows=Array.from({length:side},(_,y)=>{
  const x=Math.abs(c-y),width=side-2*x;
  return {x,y,width};
});
const count=rows.reduce((total,r)=>total+r.width,0);
assert.equal(count,130561);
assert.equal(rows[c].width,511);
const body=rows.map(r=>'<rect x="'+r.x+'" y="'+r.y+'" width="'+r.width+'" height="1"/>').join('\n');
const peak=rows.slice(0,5).map(({width},i)=>{
 const y=i*29;
 const boxes=Array.from({length:width},(_,j)=>'<rect x="'+(131+29*(j-i))+'" y="'+y+'" width="26" height="26"/>').join('');
 return '<g fill="#75dfd4">'+boxes+'</g><path d="M'+(166+i*29)+' '+(y+13)+'H314" stroke="#537484" stroke-dasharray="3 5"/><text x="333" y="'+(y+21)+'" font-size="23" fill="#e6f4f8">'+width+'</text>';
}).join('\n');
const tip=Array.from({length:9},(_,i)=>{
  const width=5-Math.abs(i-4);
  return Array.from({length:width},(_,j)=>'<rect x="'+(j*24)+'" y="'+((i-4)*24-10.5)+'" width="21" height="21" fill="'+(i===4?"#ffcb78":"#75dfd4")+'"/>').join("");
}).join("\n");
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1136" height="768" viewBox="0 0 1136 768" role="img" aria-labelledby="title desc">
<title id="title">Ромб из 130 561 квадратного бита</title>
<desc id="desc">Высота 511 клеток. Ширина посередине 511 клеток. Справа крупно показан крайний бит средней строки. В первых пяти строках по 1, 3, 5, 7 и 9 битов.</desc>
<defs>
 <pattern id="cell" width="1" height="1" patternUnits="userSpaceOnUse">
  <rect width="1" height="1" fill="#398b92"/>
  <rect width=".82" height=".82" fill="#82e7d6"/>
 </pattern>
 <pattern id="axis" width="1" height="1" patternUnits="userSpaceOnUse">
  <rect width="1" height="1" fill="#bc832a"/>
  <rect width=".82" height=".82" fill="#ffe9a2"/>
 </pattern>
</defs>
<rect width="1136" height="768" fill="#08141e"/>
<g font-family="Segoe UI,Arial,sans-serif" font-weight="600" fill="#e4eff5">
 <text x="44" y="68" font-size="43" font-weight="700" letter-spacing="-1.2">Ромб из квадратных битов</text>
 <text x="1091" y="65" text-anchor="end" fill="#82e7d6" font-family="Consolas,monospace" font-size="26">N = 512</text>
 <path stroke="#284753" d="M45 97H1091M680 133V712"/>
 <g fill="none" stroke="#426671" stroke-width="1" stroke-dasharray="4 5">
  <path d="M57 138H376M57 649H376M123 394V712M634 394V712"/>
 </g>
 <g transform="translate(123 138)" fill="url(#cell)" shape-rendering="crispEdges">
${body}
  <rect x="0" y="255" width="511" height="1" fill="url(#axis)"/>
 </g>
 <path fill="none" stroke="#ffcb78" stroke-width="1.6" d="M123 393.5H634"/>
 <g fill="#83e4d8">
  <path d="M62 138l-5 14h10ZM62 649l-5-14h10Z"/>
  <path stroke="#83e4d8" stroke-width="1.6" d="M62 148V238M62 549V639"/>
  <text font-size="25" transform="translate(70 393.5) rotate(-90)" text-anchor="middle">Высота 511 клеток</text>
 </g>
 <g fill="#ffcb78">
  <path d="M123 698l14-5v10ZM634 698l-14-5v10Z"/>
  <path stroke="#ffcb78" stroke-width="1.6" d="M133 698H184M573 698H624"/>
  <text x="378.5" y="706" text-anchor="middle" font-size="24">Ширина посередине 511 клеток</text>
 </g>
 <g transform="translate(733 0)">
  <text x="0" y="151" font-size="25">Всего в ромбе</text>
  <text x="-4" y="222" font-weight="700" font-size="76" letter-spacing="-2" fill="#83e4d8">130<tspan dx="14">561</tspan><tspan font-size="36" letter-spacing="0" fill="#e4eff5"> бит</tspan></text>
  <path stroke="#284753" d="M0 246H358 M0 523H358"/>
  <text x="0" y="277" font-size="24">Правый угол крупно</text>
  <path fill="none" stroke="#ffcb78" stroke-width="1.5" stroke-dasharray="4 5" d="M-99 393.5H-3M120 393.5H174"/>
  <g transform="translate(0 393.5)">${tip}</g>
  <text x="187" y="401" font-size="24" fill="#ffcb78">511-й бит</text>
  <text x="187" y="432" font-size="20" fill="#bfd1dc" font-weight="400">256-я строка</text>
  <text x="0" y="563" font-size="24">Верхний угол крупно</text>
  <g transform="translate(0 585)">${peak}</g>
 </g>
</g>
</svg>`;
fs.writeFileSync(name+'.svg',svg+'\n');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
   const page=await browser.newPage({viewport:{width:1136,height:768},deviceScaleFactor:4});
   await page.goto(require('node:url').pathToFileURL(path.resolve(name+'.svg')).href);
   assert.equal(await page.locator('parsererror').count(),0);
   await page.screenshot({path:name+'.png'});
   console.log(count,'bits rendered at 4 pixels per cell');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
