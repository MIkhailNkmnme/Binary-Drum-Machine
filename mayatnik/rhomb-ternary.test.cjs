"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {rules,evolve,count,snapshot}=require("./rhomb-ternary.js");
const grid=require("../issledovanie/ternary-ca/grid.js");

test("Двоичный счёт в обе стороны, включая переход через 64 бита",()=>{
  let seed="1";
  for(let n=1;n<=8192;n++){
    assert.equal(seed,n.toString(2));
    const next=count(seed,1,70);
    assert.equal(count(next,-1,70),seed);
    seed=next;
  }
  assert.equal(count("1".repeat(64),1,70),"1"+"0".repeat(64));
  assert.equal(count("1",-1,5),"1");
  assert.equal(count("11111",1,5),"1");
});

test("Края, пустые строки, нулевое зерно, внутренние промежутки и обратная инверсия",()=>{
  const raw=[".......","10.0111",".......","...0...",".0..1..","001.000","......1","......."];
  const f={W:7,H:raw.length,val:Int8Array.from(raw.join(""),c=>c==="."?-1:Number(c))};
  const original=f.val.slice(),s=snapshot(f);
  assert.deepEqual(s.rows.map(r=>r.y),[1,3,4,5,6]);
  assert.equal(snapshot({...f,val:new Int8Array(f.val.length).fill(-1)}),null);
  for(const code of rules)for(const row of [...s.rows,null]){
    const seed=row?raw[row.y].replaceAll(".","0"):"0101000";
    const {w,cells}=grid(code,seed,s.height);
    for(const mask of [0,6,2,4,1]){
      const layer=evolve(s,code,row,"101",mask);
      let changes=0;
      for(let y=0;y<f.H;y++)for(let x=0;x<f.W;x++){
        const k=y*f.W+x;
        const state=cells[(y-s.top)*w+s.height+x]??0;
        assert.equal(layer.trits[k],state);
        const flip=original[k]>=0?(mask>>state)&1:0;
        changes+=flip;
        assert.equal(layer.bits[k]^flip,original[k]);
      }
      assert.equal(layer.changed,changes);
      assert.deepEqual(f.val,original);
      assert.deepEqual(s.source,original);
    }
  }
});

const pendulum=require("./rhomb-ternary-pendulum.js");
const previous=[[1612,1696],[1698,1584],[694,668],[728,744],[1624,1810],[1782,1748],[992,916]];

test("Семь маятников · прямое наложение по каждой координате и все обратные ходы",()=>{
  for(const [j,code] of rules.entries())for(const [H,N] of [[1,1],[1,6],[5,7],[64,16]]){
    const m=pendulum.create(code,H,N),{w,cells}=grid(code,"1",H);
    const anchor=H-1+Math.floor(N/2),width=N+2*(H-1);
    assert.equal(m.W,width);assert.equal(m.anchor,anchor);
    const expected=new Int8Array(H*width).fill(-1),history=[expected.slice()];
    for(let k=0;k<N;k++){
      const x=anchor+(k%2?-(k+1)/2:k/2);
      for(let y=0;y<H;y++)for(let dx=-y;dx<=y;dx++){
        const i=y*width+x+dx;
        expected[i]=(Math.max(0,expected[i])+cells[y*w+H+dx])%3;
      }
      m.seek(k+1);
      assert.equal(m.tip,x);assert.deepEqual(m.val,expected);
      assert.equal(m.empty,H*width-H*(k+H));
      assert.deepEqual(m.counts,[0,1,2].map(v=>expected.filter(c=>c===v).length));
      history.push(expected.slice());
    }
    if(H===64)assert.deepEqual(m.counts.slice(1),previous[j]);
    for(let k=N;k>=0;k--)assert.deepEqual(m.seek(k).val,history[k]);
    assert.throws(()=>m.seek(N+1),RangeError);
  }
});
