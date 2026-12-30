const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const buttons=new Map(),events={};let tick;
 const byId=id=>{
  if(!buttons.has(id))buttons.set(id,{setAttribute(key,value){this[key]=value}});
  return buttons.get(id);
 };
 const doc={addEventListener(type,fn){events[type]=fn}};
 const factory=vm.runInNewContext(fs.readFileSync(require.resolve('../spiral-strobe.js'),'utf8')+';mountSpiralBlink',{
  document:doc,window:doc,setInterval(fn,delay){assert.equal(delay,500);tick=fn;return 1},
  clearInterval(){tick=null}
 });
 const mode=factory({byId,openLens(){},draw(){},refresh(){},globalStrobe:{controls:[],stop(){}}});
 return {mode,tick:()=>tick(),button:id=>byId('sp-blink-'+id),doc,events};
}
test('Лупа · два полупериода за секунду, выключение и скрытие вкладки',()=>{
 const {mode,tick,button,events,doc}=setup();
 const key=button('lens');
 assert.equal(mode.mode,'');key.onclick();
 assert.equal(key['aria-pressed'],'true');assert.equal(mode.quarter,-1);
 assert.equal(mode.inverted,false);tick();assert.equal(mode.inverted,true);
 tick();assert.equal(mode.inverted,false);key.onclick();assert.equal(mode.mode,'');
 key.onclick();tick();doc.hidden=true;events.visibilitychange();
 assert.equal(mode.mode,'');assert.equal(mode.inverted,false);
});
test('Четверти · A → B → XOR → A+B, при переходе лупа перестаёт мигать',()=>{
 const {mode,tick,button}=setup();
 button('lens').onclick();tick();button('quarters').onclick();
 assert.equal(button('lens')['aria-pressed'],'false');
 for(const id of [1,2,4,3,1]){
  assert.equal(mode.quarter,id);assert.equal(mode.inverted,false);tick();
 }
 button('quarters').onclick();assert.equal(mode.quarter,-1);
});
