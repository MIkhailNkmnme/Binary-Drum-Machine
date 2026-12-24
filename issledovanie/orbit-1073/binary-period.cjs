'use strict';
// Orbit 1073, full 511 x 511 clockwise XOR tile. Compare the binary field,
// not the integer counters. Once covered, occupied cells stay occupied.
const {create,W}=require('./xor.cjs');
const builder=require('../../mayatnik/mayatnik-rhomb-builder.js');
const p=require('./scene.json').settings.rhombBuilder.items[0];
const frame=1073, period=builder.period(p), N=1023;
if(period!==1025 || p.h!==511 || p.mode!=='cw' || p.dx!==256 || p.dy!==0 ||
   p.x!==511 || p.y!==511 || p.cut!=='full') throw Error('Different scene');
const stride=34; // 32 words plus one empty guard word on each side.
const word=(x,y)=>y*stride+1+(x>>>5);
const field=new Uint32Array(N*stride);
const raw=create().advanceTo(frame);
let empty=0,ones=0;
for(let y=0;y<N;y++) for(let x=0;x<N;x++){
  const cell=raw[y*W+x+1];
  const covered=Math.abs(x-511)+Math.abs(y-511)<=511;
  if(Boolean(cell)!==covered) throw Error('Unexpected occupancy');
  if(!cell) empty++;
  if(cell&1){ field[word(x,y)]|=1<<(x&31); ones++; }
}
const initial=field.slice();
// One tile row updates every other cell. All its parents belong to the
// already updated previous row. Include parents just outside the tile.
function plan(t) {
  const {x,y}=builder.positions(p,t)[0];
  const tip=y-255;
  const rows=new Int32Array(510*5);
  let j=0;
  for(let r=1;r<=510;r++){
    const radius=Math.min(r,510-r);
    const lo=x-radius,hi=x+radius;
    const mask=(lo&1)?0xaaaaaaaa:0x55555555;
    const first=word(lo,tip+r),last=word(hi,tip+r);
    const left=mask & (-1<<(lo&31)),right=mask & (0xffffffff>>>(31-(hi&31)));
    rows[j++]=first; rows[j++]=last;
    rows[j++]=first===last ? left & right : left;
    rows[j++]=mask; rows[j++]=right;
  }
  return {top:word(x,tip),seed:1<<(x&31),rows};
}
const route=Array.from({length:period},(_,i)=>plan(frame+i));
function step({top,seed,rows}) {
  const saved=field[top];
  field[top]=saved|seed;
  for(let j=0;j<rows.length;j+=5){
    const first=rows[j],last=rows[j+1];
    for(let k=first;k<=last;k++){
      const m=k-stride,v=field[m];
      const add=(v<<1)^(field[m-1]>>>31)^(v>>>1)^(field[m+1]<<31);
      field[k]^=add & (k===first?rows[j+2]:k===last?rows[j+4]:rows[j+3]);
    }
  }
  field[top]=saved;
}
function compare(){
  let changed=0,first=null;
  for(let y=0;y<N;y++) for(let x=0;x<N;x++){
    const k=word(x,y);
    if(((field[k]^initial[k])>>>(x&31))&1) {
      if(!changed) first=[x,y];
      changed++;
    }
  }
  return {changed,first};
}
// One sweep is affine unit triangular over the rows. After adjoining a
// constant coordinate its 1024th power is the identity. Test all divisors.
const samples=[];
for(let pass=1;pass<=1024;pass++){
  for(const tile of route) step(tile);
  if(pass&(pass-1)) continue;
  const result=compare();
  samples.push({pass,frame:frame+pass*period,...result});
  if(!result.changed){
    console.log(JSON.stringify({frame,period,N,empty,ones,zeros:N*N-empty-ones,
      passes:pass,frames:pass*period,samples},null,2));
    process.exitCode=0;
    break;
  }
}
if(samples.at(-1).changed) throw Error('No return within bound');

