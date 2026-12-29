'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const vm=require('node:vm');
const {readFileSync}=require('node:fs');
const {resolve,slot}=require('../spiral-palette.js');
const src=readFileSync(require.resolve('../spiral.js'),'utf8');
const section=(from,to)=>src.slice(src.indexOf(from),src.indexOf(to,src.indexOf(from)));
// Exercise the same split-cell renderer used by the field and PNG export.
const ink=resolve();
const render=vm.runInNewContext(
 `(function(bits,i,j,{step=1,compare='prev',motion='both',flip=false}={}){const count=bits.length;`+
 section(' function cell(',' function tripleCell(')+
 section(' const deltaA=', '\n')+
 section(' const baseline=', ' function setCompare(')+
 `const mask=changeMask(i,j,baseline());
  const text=Array(4).fill('·'),colors=Array(4).fill(null);
  const ctx={fillRect(){this.background=this.fillStyle},fillText(t,x,y){
   const index=Number(x>12)+2*Number(y>12);
   text[index]=t;colors[index]=this.background;
  }};
  pairInputs({pair:true,ctx,u:24,x:0,y:0},0,0,i,j,ink,mask,flip);
  return [text.join(''),colors.join('/')];
 })`,
 {slot,ink,rowColors:false,cellGrid:false,side:1,darkInk:new Set(),mod:(n,m)=>(n%m+m)%m});

test('Изменения A+B · все 16 состояний и восстановление опорного кадра',()=>{
 for(let n=0;n<16;n++){
  const [oldA,a,b,oldB]=n.toString(2).padStart(4,'0');
  const source=oldA+a+b+oldB;
  const [text,colors]=render(source,1,2);
  assert.equal(text,a+b+(a^oldA)+(b^oldB));
  assert.equal((text[0]^text[2]),Number(oldA));
  assert.equal((text[1]^text[3]),Number(oldB));
  assert.equal(colors,[ink[a==='1'?slot.a1:slot.zoomA],ink[b==='1'?slot.b1:slot.zoomB],
   ink[a===oldA?slot.p00:slot.p11],ink[b===oldB?slot.p00:slot.p11]].join('/'));
  assert.equal(render(source,1,2,{flip:true})[0],text);
 }
});
test('Изменения A+B · пустой вход, кадр 0 и неподвижный A',()=>{
 assert.equal(render('0110',-1,2)[0],'·1·1');
 assert.equal(render('1001',1,-1)[0],'0·1·');
 assert.equal(render('0110',1,2,{motion:'mirror'})[0],'1101');
 assert.equal(render('0110',1,2,{step:0})[0],'1111');
 assert.equal(render('0110',1,2,{step:0,compare:'zero'})[0],'1100');
 assert.equal(render('0111',1,2,{step:2,compare:'zero'})[0],'1101');
});
