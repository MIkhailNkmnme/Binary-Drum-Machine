// Запуск из каталога исследования. Корень сайта доступен на localhost.
// node build.cjs файл-со-ссылкой
const fs=require('node:fs'),{chromium}=require('playwright');
(async()=>{
 const hash=fs.readFileSync(process.argv[2],'utf8').trim().split('#romb=')[1];
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const p=await browser.newPage();
 p.on('pageerror',e=>console.warn(e.message));
 await p.route('**/rhomb-phase-history.js*',async route=>{
   const r=await route.fetch();
   await route.fulfill({response:r,body:(await r.text()).replace('function update(value) {','function update(value) { window.sampleScene=value;')});
 });
 await p.goto('http://127.0.0.1:18461/mayatnik/romb-2.html#romb='+hash);
 await p.waitForFunction(()=>window.sampleScene?.frame===8461,null,{timeout:120000});
 const data=await p.evaluate(()=>{
   const s=window.sampleScene, reader=s.reader(8460), result=[];
   const {width:w,height:h}=s;
   function tiles(factor) {
     const pitch=Math.ceil(w/factor), size=pitch*Math.ceil(h/factor), order=s.order(factor);
     return Array.from({length:factor*factor},(_,i)=>{
       const id=order.at(i);
       return {id,factor,dx:id%factor,dy:Math.floor(id/factor),pitch,words:new Uint32Array(size)};
     });
   }
   const parts=[1,2,4,8].map(tiles);
   const canvas=document.createElement('canvas');
   canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d');
   const fitter=window.RhombPhaseFit();
   const pack=arr=>btoa(Array.from({length:Math.ceil(arr.length/4)},(_,i)=>{
     let n=0;for(let j=0;j<4;j++)n|=(arr[4*i+j]&3)<<(2*j);return String.fromCharCode(n);
   }).join(''));
   return (async()=>{
    for(let frame=8460;frame<8492;frame++){
     reader.read(frame,Infinity,()=>s.paint(parts.flat()));
     const levels=[],original=parts[0][0];
     ctx.putImageData(new ImageData(new Uint8ClampedArray(original.words.buffer),w,h),0,0);
     for(const ts of parts.slice(1)){
       const f=ts[0].factor;
       for(let y=0;y<h;y++)for(let x=0;x<w;x++){
         const tile=ts.find(t=>t.id===y%f*f+x%f);
         if((tile.freeCells[Math.floor(y/f)*tile.pitch+Math.floor(x/f)]&3)!==(original.freeCells[y*w+x]&3))
           throw Error('Расхождение '+[frame,f,x,y]);
       }
       const fit=await new Promise((ok,fail)=>fitter.start({},ts,({result,error})=>result?ok(result):fail(Error(error))));
       levels.push({w:fit.w,h:fit.h,places:fit.places,zeros:fit.zeros,ones:fit.ones,skips:fit.skips});
     }
     result.push({frame,levels,source:pack(parts[0][0].freeCells),image:canvas.toDataURL()});
    }
    return {w,h,result};
   })();
 });
 console.log(data.w,data.h,data.result[0].levels.map(l=>[l.w,l.h,l.zeros,l.ones,l.skips,l.places.slice(0,5)]));
 fs.writeFileSync('frames.js','const run='+JSON.stringify(data)+';\n');
 } finally{await browser.close()}
})();
