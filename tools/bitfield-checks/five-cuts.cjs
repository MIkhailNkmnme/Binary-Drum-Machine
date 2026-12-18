// Run with Node and playwright-core. The diagrams show cuts only, not phase assignment.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const W=1120;
function diagram(field){
  const file=__filename.slice(0,-4)+(field?'-field':'-center');
  const H=field?616:480;
  const size=field?86:100, h=size/2;
  const title=field?'Квадрат и ромб высотой пять клеток':'Один и тот же ромб из пяти битов';
  const out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title">
<title id="title">${title}</title>
<rect width="100%" height="100%" fill="#08141e"/>
<g font-family="Segoe UI,Arial,sans-serif" font-weight="600" text-anchor="middle">
<path d="M560 25V${H-79}" stroke="#2d4856"/> `.trimEnd()];
  function text(x,y,px,caption,c='#e5f0f7'){
    out.push(`<text x="${x}" y="${y}" font-size="${px}" fill="${c}">${caption}</text>`);
  }
  for(let col=0;col<2;col++){
    const cx=280+col*560,cy=field?311:244;
    text(cx,42,28,field?(col?'Ромб высотой 5':'Квадрат 5 × 5'):(col?'Центр по диагоналям':'Центр на четыре квадрата'));
    const counts={center:0,vertical:0,horizontal:0,diagonal:0};
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
      if(Math.abs(i)+Math.abs(j)>(field?(col?2:4):1))continue;
      const a=Math.abs(i),b=Math.abs(j);
      const kind=a+b===0?'center':a===b?'diagonal':a>b?'vertical':'horizontal';
      counts[kind]++;
      out.push(`<g transform="translate(${cx+size*i} ${cy+size*j})">`);
      const fill=kind==='center'?'#ffcc79':kind==='diagonal'?'#aba7f4':'#79dfd4';
      out.push(`<rect x="${-h}" y="${-h}" width="${size}" height="${size}" fill="${fill}"/>`);
      const vert=`M0 ${-h}V${h}`,horiz=`M${-h} 0H${h}`,diag=`M${-h} ${-h}L${h} ${h}M${-h} ${h}L${h} ${-h}`;
      if(kind==='diagonal'){
        const sign=i*j>0?1:-1;
        out.push(`<path d="M${-h} ${-h*sign}L${h} ${h*sign}" stroke="#0a3341" stroke-width="3"/>`);
      }
      else{
        const cut=kind==='center'?(field||col?diag:vert+horiz):kind==='vertical'?vert:horiz;
        out.push(`<path d="${cut}" stroke="#0a3341" stroke-width="3" fill="none"/>`);
      }
      out.push(`<rect x="${-h}" y="${-h}" width="${size}" height="${size}" stroke="#08141e" stroke-width="6" fill="none"/></g>`);
    }
    const total=Object.values(counts).reduce((s,v)=>s+v,0);
    assert.equal(total,field?(col?13:25):5);
    assert.equal(counts.center,1);
    assert.equal(counts.vertical,counts.horizontal);
    assert.equal(counts.diagonal,field?(col?4:8):0);
    text(cx,74,19,field?total+' бит  ·  '+counts.diagonal+' по диагоналям':'5 бит  ·  4 четверти и 8 половин','#a8bfce');
    console.log(file,col,counts);
  }
  out.push(`<path d="M36 ${H-63}H1084" stroke="#2d4856"/>`);
  text(560,H-24,20,field?'Вариант с продолжением диагоналей центра. Каждая фиолетовая клетка даёт два треугольника.':'Слева и справа режем вертикально, сверху и снизу — горизонтально.','#c3d7e2');
  out.push('</g></svg>');
  fs.writeFileSync(file+'.svg',out.join('\n')+'\n');
  return {file,H};
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({deviceScaleFactor:2});
  for(const {file,H} of [diagram(false),diagram(true)]){
    await page.setViewportSize({width:W,height:H});
    await page.goto(pathToFileURL(file+'.svg').href);
    assert.equal(await page.locator('parsererror').count(),0);
    assert(await page.evaluate(()=>[...document.querySelectorAll('text')].every(t=>{const box=t.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight})));
    await page.screenshot({path:file+'.png'});
    if(process.env.PREVIEW)await page.screenshot({path:'../_scratch/rd256/'+require('node:path').basename(file)+'.png',scale:'css'});
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
