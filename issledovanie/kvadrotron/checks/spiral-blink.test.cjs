const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const buttons=new Map(),events={};let tick;
 const byId=id=>{
  if(!buttons.has(id))buttons.set(id,{addEventListener(type,fn){this.beforeClick=fn},toggleAttribute(){},setAttribute(key,value){this[key]=value}});
  return buttons.get(id);
 };
 const sectorButtons=[1,2,4,8].map(sector=>({dataset:{sector},toggleAttribute(k,v){this[k]=v},setAttribute(key,value){this[key]=value}}));
 byId('sp-sectors').querySelectorAll=()=>sectorButtons;
 const doc={addEventListener(type,fn){events[type]=fn}};
 const api=vm.runInNewContext(fs.readFileSync(require.resolve('../spiral-strobe.js'),'utf8')+';({mountSpiralBlink,mountSpiralStrobe})',{
  cancelAnimationFrame(){},
  document:doc,window:doc,setInterval(fn,delay){assert.equal(delay,500);tick=fn;return 1},
  clearInterval(){tick=null}
 });
 const manual=byId('manual'),auto=byId('auto');
 const player={mountStrobe(opts){
  manual.click=()=>{manual.beforeClick?.();opts.manual()};
  auto.click=()=>{auto.beforeClick?.();opts.auto()};
  return {strobeManualButton:manual,strobeAutoButton:auto};
 }};
 const globalStrobe=api.mountSpiralStrobe({byId,player,draw(){}});
 const mode=api.mountSpiralBlink({byId,openLens(){},draw(){},refresh(){},globalStrobe});
 return {mode,manual,auto,globalStrobe,sectorButtons,running:()=>!!tick,tick:()=>tick?.(),button:id=>byId('sp-blink-'+id),doc,events};
}
test('Лупа · два полупериода за секунду, выключение и скрытие вкладки',()=>{
 const {mode,tick,button,events,doc}=setup();
 const key=button('lens');
 assert.equal(mode.mode,'');key.onclick();
 assert.equal(key['aria-pressed'],'true');assert.equal(mode.sectors,0);
 assert.equal(mode.inverted,false);tick();assert.equal(mode.inverted,true);
 tick();assert.equal(mode.inverted,false);key.onclick();assert.equal(mode.mode,'');
 key.onclick();tick();doc.hidden=true;events.visibilitychange();
 assert.equal(mode.mode,'');assert.equal(mode.inverted,false);
});
test('Четверти · верх с низом, затем право с левым, при переходе лупа перестаёт мигать',()=>{
 const {mode,tick,button,auto}=setup();
 button('lens').onclick();tick();button('quarters').onclick();
 assert.equal(button('lens')['aria-pressed'],'false');
 auto.click();
 for(const id of [5,10,5,10,5]){
  assert.equal(mode.sectors,id);assert.equal(mode.inverted,false);tick();
 }
 button('quarters').onclick();assert.equal(mode.sectors,0);
});

test('Ручная фаза сохраняется при выборе четвертей и лупы. Часы не суммируются',()=>{
 const {mode,manual,auto,globalStrobe,button,tick}=setup();
 manual.click();button('quarters').onclick();tick();
 assert.equal(globalStrobe.mono,true);assert.equal(manual['aria-pressed'],'true');
 manual.click();assert.equal(mode.mode,'quarters');assert.equal(globalStrobe.mono,true);assert.equal(mode.sectors,10);
 manual.click();button('quarters').onclick();assert.equal(globalStrobe.mono,true);
 button('lens').onclick();assert.equal(globalStrobe.mono,true);
 auto.click();assert.equal(mode.mode,'');assert.equal(auto['aria-pressed'],'true');
 button('quarters').onclick();assert.equal(auto['aria-pressed'],'false');
});

test('У каждого из четырёх треугольников свой переключатель',()=>{
 const {mode,tick,button,sectorButtons,auto}=setup();
 button('quarters').onclick();
 auto.click();sectorButtons[0].onclick();assert.equal(mode.sectors,4);
 tick();sectorButtons[3].onclick();assert.equal(mode.sectors,2);
 sectorButtons[1].onclick();assert.equal(mode.sectors,0);
 tick();sectorButtons[2].onclick();assert.equal(mode.sectors,0);
 sectorButtons[0].onclick();assert.equal(mode.sectors,1);
});
test('Диагонали · единственный сектор, симметрия и неподвижная центральная клетка',()=>{
 const {sector}=require('../spiral-layout.js');
 assert.deepEqual([[1,0],[2,1],[1,2],[0,1],[1,1]].map(([x,y])=>sector(x,y,3,3)),[1,2,4,8,0]);
 for(const [w,h] of [[363,363],[91,90],[90,91],[11,23],[12,22],[1,1],[1,2],[3,5],[2,2]]){
  let centre=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const bit=sector(x,y,w,h);
   if(bit===0)centre++;
   assert.ok([0,1,2,4,8].includes(bit));
   assert.equal(sector(h-1-y,x,h,w),bit===8?1:bit*2);
  }
  assert.equal(centre,w%2*h%2);
 }
});

test('Четверти · без часов до Авто, ручной шаг в обе стороны и остановка на видимой паре',()=>{
 const {mode,manual,auto,button,tick,running,sectorButtons,doc,events}=setup();
 button('quarters').onclick();
 const check=(mask,clock)=>{
  assert.equal(mode.sectors,mask);assert.equal(running(),clock);
  assert.equal(manual['aria-pressed'],String(!clock));assert.equal(auto['aria-pressed'],String(clock));
  for(const item of sectorButtons)assert.equal(item['data-current'],!!(item.dataset.sector&mask));
 };
 tick();check(5,false);
 manual.click();tick();check(10,false);
 manual.click();tick();check(5,false);
 auto.click();tick();check(10,true);
 auto.click();tick();check(10,false);
 auto.click();tick();check(5,true);
 manual.click();tick();check(10,false);
 sectorButtons[1].onclick();tick();check(8,false);
 auto.click();tick();check(5,true);
 doc.hidden=true;events.visibilitychange();assert.equal(running(),false);assert.equal(mode.sectors,0);
});
