'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {slot,rowStart,resolve,compile,toHSV,fromHSV}=require('../spiral-palette.js');

test('Палитра · маски A+B и A+B+XOR не меняют порядок пар',()=>{
 const original=resolve();
 for(const [i,pair] of ['00','01','10','11'].entries()){
  const triple=['000','011','101','110'][i];
  assert.equal(slot['p'+pair],i);
  assert.equal(slot['t'+triple],slot.t000+i);
  assert.equal(original[i],original[slot.t000+i]);
 }
 const custom=resolve({a1:'#DEADBE',b1:'#501492',p11:'#012345',t110:'#abcdef'});
 assert.equal(custom[2],'#62d4ff');
 assert.equal(custom[1],'#ff8fb6');
 assert.equal(custom[3],'#012345');
 assert.equal(custom[slot.t110],'#abcdef');
});
test('Палитра · пустота независима от нулей, повреждённые значения не применяются',()=>{
 const saved=resolve({bg:'#000000',a0:'#3412ef',b0:'red',zoomB:0,xor0:'#abc',src0:null});
 assert.equal(saved[slot.bg],'#000000');
 assert.equal(saved[slot.a0],'#3412ef');
 for(const name of ['b0','zoomB','xor0','src0','p00','zoomA'])assert.equal(saved[slot[name]],resolve()[slot[name]]);
});
test('Палитра · все 256 строк и оба бита адресуются независимо',()=>{
 const original=resolve(),colors=resolve({'row0-0':'#112233','row255-1':'#e8b613'});
 assert.equal(colors.length,rowStart+512);
 assert.equal(colors[rowStart],'#112233');assert.equal(colors.at(-1),'#e8b613');
 assert.equal(slot.src0+1,slot.src1);
 for(let i=0;i<512;i++){
  assert.equal(slot['row'+(i>>1)+'-'+(i&1)],rowStart+i);
  if(i!==0&&i!==511)assert.equal(colors[rowStart+i],original[rowStart+i]);
 }
});
test('Палитра · HEX и HSV, прямой и инвертированный растр на всех образцах',()=>{
 const {palette,negative,normalPixels,negativePixels,darkInk}=compile(resolve({src0:'#ffffff',bg:'#000000'}));
 const bytes=pixel=>Array.from(new Uint8Array(new Uint32Array([pixel]).buffer));
 for(const [i,c] of palette.entries()){
  assert.equal(fromHSV(...toHSV(c)),c);
  const rgb=c.slice(1).match(/../g).map(n=>parseInt(n,16));
  assert.deepEqual(bytes(normalPixels[i]),[...rgb,255]);
  assert.deepEqual(bytes(negativePixels[i]),[...rgb.map(n=>255-n),255]);
  assert.equal(parseInt(negative[i].slice(1),16)^parseInt(c.slice(1),16),0xffffff);
 }
 assert.ok(darkInk.has('#000000'));assert.ok(!darkInk.has('#ffffff'));
});
