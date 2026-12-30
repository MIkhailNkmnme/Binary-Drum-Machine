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
 `(function(bits,i,j,{step=1,compare='prev',motion='both',flip=false,delta=false,dense=false,cellDigits=true,sourceOrder=false}={}){const count=bits.length;`+
 section(' function cell(',' function tripleCell(')+
 section(' const deltaA=', '\n')+
 section(' const baseline=', ' function setCompare(')+
 `const mask=changeMask(i,j,baseline());
  const text=Array(4).fill('·'),colors=Array(4).fill(null);
  const ctx={fillRect(x,y){colors[Number(x>=12)+2*Number(y>=12)]=this.fillStyle},fillText(t,x,y){
   const index=Number(x>12)+2*Number(y>12);
   text[index]=t;
  }};
  const field={ctx,u:24,x:0,y:0,dense,pixels:Array(4).fill(null)};
  if(delta)deltaCell(field,0,0,i,j,ink,ink,mask,flip);
  else pairInputs({...field,pair:true},0,0,i,j,ink,mask,flip);
  if(dense)return field.pixels.join('/');
  return [text.join(''),colors.join('/')];
 })`,
 {slot,ink,SpiralLayout:require('../spiral-layout.js'),rowColors:false,cellGrid:false,side:1,darkInk:new Set(),mod:(n,m)=>(n%m+m)%m});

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
test('+Δ и XOR · снизу цвет опорного бита и цифра изменения при всех 16 сочетаниях',()=>{
 for(let n=0;n<16;n++)for(const flip of [false,true]){
  const source=n.toString(2).padStart(4,'0');
  const [oldA,a,b,oldB]=source;
  const expected=a+b+(a^oldA)+(b^oldB);
  const tone=(v,i)=>i%2?(+v^flip?slot.b1:slot.zoomB):(+v^flip?slot.a1:slot.zoomA);
  const colors=[a,b,oldA,oldB].map((v,i)=>ink[tone(v,i)]).join('/');
  const [digits,paint]=render(source,1,2,{delta:true,flip});
  assert.equal(digits,expected);
  assert.equal(paint,colors);
  assert.equal(render(source,1,2,{delta:true,dense:true,flip}),colors);
 }
 for(const [a,b,expected] of [[-1,2,'·1·1'],[1,-1,'0·1·']]){
  const [digits,colors]=render('1010',a,b,{delta:true});
  assert.equal(digits,expected);
  assert.equal(render('1010',a,b,{delta:true,dense:true}),colors);
 }
});
test('+Δ и XOR · цвет сохраняется при 1 → 1 и 0 → 0, нижняя цифра в обоих случаях нулевая',()=>{
 const [a1,b1,a0,b0]=[slot.a1,slot.b1,slot.zoomA,slot.zoomB].map(i=>ink[i]);
 const check=(source,options,digits,colors)=>{
  const [text,paint]=render(source,1,2,{delta:true,...options});
  assert.equal(text,digits);
  assert.equal(paint,colors.join('/'));
 };
 check('1100',{},'1000',[a1,b0,a1,b0]);
 check('0011',{},'0100',[a0,b1,a0,b1]);
 check('1010',{},'0111',[a0,b1,a1,b0]);
 check('0101',{},'1011',[a1,b0,a0,b1]);
 check('0110',{step:0},'1111',[a1,b1,a0,b0]);
 check('0110',{step:0,compare:'zero'},'1100',[a1,b1,a1,b1]);
 check('0110',{motion:'mirror'},'1101',[a1,b1,a1,b0]);
 check('0111',{step:2,compare:'zero'},'1101',[a1,b1,a1,b0]);
});
test('XOR крупно · смена обоих входов видна, даже если результат XOR тот же',()=>{
 for(const [from,to,flags] of [['00','11','11'],['10','01','11'],['11','10','01'],['00','10','10'],['10','10','00']]){
  const source=from[0]+to+from[1];
  const [digits]=render(source,1,2,{delta:true});
  assert.equal(digits,to+flags);
  assert.equal(digits[2]^digits[3],(from[0]^from[1])^(to[0]^to[1]));
 }
 assert.equal(render('0110',1,2,{delta:true,motion:'mirror'})[0],'1101');
 assert.equal(render('0110',1,2,{delta:true,step:0})[0],'1111');
 assert.equal(render('0110',1,2,{delta:true,step:0,compare:'zero'})[0],'1100');
});
test('Изменения A+B · пустой вход, кадр 0 и неподвижный A',()=>{
 assert.equal(render('0110',-1,2)[0],'·1·1');
 assert.equal(render('1001',1,-1)[0],'0·1·');
 assert.equal(render('0110',1,2,{motion:'mirror'})[0],'1101');
 assert.equal(render('0110',1,2,{step:0})[0],'1111');
 assert.equal(render('0110',1,2,{step:0,compare:'zero'})[0],'1100');
 assert.equal(render('0111',1,2,{step:2,compare:'zero'})[0],'1101');
});

test('Порядок по № · вход, прежний цвет и изменение переходят вместе',()=>{
 for(let n=0;n<16;n++)for(const delta of [false,true]){
  const bits=n.toString(2).padStart(4,'0');
  for(const [i,j] of [[3,0],[2,1],[0,3],[1,1],[-1,1],[1,-1]]){
   const [digits,paint]=render(bits,i,j,{delta});
   const cols=i>=0&&j>=0&&j<i?[1,0,3,2]:[0,1,2,3];
   const expected=cols.map(c=>digits[c]).join('');
   const colors=cols.map(c=>paint.split('/')[c]).join('/');
   const [label,tones]=render(bits,i,j,{delta,sourceOrder:true});
   assert.equal(label,expected);
   assert.equal(tones,colors);
   if(delta)assert.equal(render(bits,i,j,{delta,sourceOrder:true,dense:true}),colors);
  }
 }
});

test('01 · скрытие цифр оставляет цвета половин, четвертей и пустые позиции',()=>{
 for(let n=0;n<16;n++)for(const delta of [false,true])for(const flip of [false,true]){
  const source=n.toString(2).padStart(4,'0');
  for(const [a,b] of [[1,2],[-1,2],[1,-1]]){
   const original=render(source,a,b,{delta,flip});
   const hidden=render(source,a,b,{delta,flip,cellDigits:false});
   assert.equal(hidden[0],'····');assert.equal(hidden[1],original[1]);
  }
 }
});
