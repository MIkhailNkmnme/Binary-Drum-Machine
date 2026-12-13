const test = require("node:test");
const assert = require("node:assert/strict");
const {normalize,positions,anchors,period,makeRenderer,motionPeriod,inRows} = require("./mayatnik-rhomb-builder.js");
const core = require("./mayatnik-core.js");
const box = {W:41,H:33};
const shape = (patch={}) => normalize({x:20,y:16,h:9,dx:4,dy:0,ox:20,oy:16,...patch},box);

test("integer and half-row centres, vertices and midpoints",()=>{
  assert.deepEqual(anchors(shape()).slice(0,5),[
    {x:20,y:12},{x:24,y:16},{x:20,y:20},{x:16,y:16},{x:22,y:14}
  ]);
  assert.equal(shape({h:8}).y,16.5);
  // A forced resize picks the largest complete Sierpinski triangle.
  assert.equal(shape({h:8000}).h,31);
  assert.equal(normalize({h:8000},{W:41,H:30}).h,15);
  assert.equal(shape({h:33}).h,33); // A legacy shape that still fits is preserved.
  assert.equal(shape({dx:40,dy:20}).dy,8);
});

test("all paths repeat, stay inside the field and land on lattice rows",()=>{
  for (const mode of ["sync","pendulum","double","inward","stop","wrap","cw","ccw","cross","spiral-cw","spiral-ccw"]) {
    for (const h of [3,8,21,32,33]) for (const [dx,dy] of [[0,0],[7,9],[-5,3],[60,-40]]) {
      const p=shape({h,mode,dx,dy}), n=period(p);
      assert.deepEqual(positions(p,0),positions(p,n));
      for (let t=0;t<n;t++) for (const c of positions(p,t)) {
        assert.ok(Number.isInteger(c.x) && Number.isInteger(c.y-(h-1)/2));
        for (const v of anchors(p,c)) assert.ok(v.x>=0 && v.y>=0 && v.x<box.W && v.y<box.H);
      }
    }
  }
});

test("pendulum, simultaneous branches and square spiral",()=>{
  const path=mode=>Array.from({length:6},(_,t)=>positions(shape({mode}),t).map(q=>q.x-20));
  assert.deepEqual(path("pendulum"),[[0],[1],[-1],[2],[-2],[3]]);
  assert.deepEqual(path("double"),[[0],[1,-1],[2,-2],[3,-3],[4,-4],[3,-3]]);
  const p=shape({mode:"spiral-cw",dx:2});
  const loop=Array.from({length:period(p)},(_,i)=>positions(p,i)[0]);
  assert.equal(new Set(loop.map(v=>JSON.stringify(v))).size,25);
  for (let i=1;i<loop.length;i++) assert.equal(Math.hypot(loop[i].x-loop[i-1].x,loop[i].y-loop[i-1].y),1);
});

test("overlapping XOR/XNOR passes read the previous frame and commute",()=>{
  const run = makeRenderer(core);
  for (const mode of ["xor","xnor"]) {
    const a=shape(), b=shape({x:22,h:13,dy:6,flipX:true});
    const simulate=items=>{
      const f=core.field(box.W,box.H,"empty");
      for (let i=0;i<12;i++) run(f,items,i,mode,(tile,d)=>core.cone(tile,d,d,null,null,null,null,mode),[0],[0]);
      return f.val;
    };
    assert.deepEqual(simulate([a,b]),simulate([b,a]));
    assert.notDeepEqual(simulate([a]),simulate([a,b]));
  }
});

test("triangle cuts limit the written bits, including reflected passes on field edges",()=>{
  const render=makeRenderer(core);
  for (const h of [8,9]) for (const cut of ["top","bottom","left","right"]) {
    for (const flip of [false,true]) {
      const p=shape({h,cut,flipX:flip,flipY:flip,x:cut==="right"?0:40,y:cut==="bottom"?0:32,dx:0,dy:0});
      const f=core.field(box.W,box.H,"empty");
      render(f,[p],0,"xor",tile=>tile.val.fill(1),[0],[0]);
      const expected=new Set();
      for (let row=0;row<h;row++) {
        const r=Math.min(row,h-1-row);
        for (let col=-r;col<=r;col++) {
          const dy=row-(h-1)/2;
          if (cut==="top" && dy>0 || cut==="bottom" && dy<0 || cut==="left" && col>0 || cut==="right" && col<0) continue;
          const x=p.x+col,y=p.y+dy;
          assert.ok(x>=0 && y>=0 && x<f.W && y<f.H);
          expected.add(y*f.W+x);
        }
      }
      assert.equal(anchors(p).length,7);
      assert.deepEqual(new Set([...f.val.keys()].filter(i=>f.val[i]===1)),expected);
    }
  }
});

test("distances use the configured row count, including the full field width",()=>{
  assert.equal(inRows(1023,512),"1023 = 2N−1");
  assert.equal(inRows(2047,1024),"2047 = 2N−1");
  assert.equal(inRows(255,512),"255 = N/2−1");
  assert.equal(inRows(128,512),"128 = N/4");
  assert.equal(inRows(0,512),"0");
  assert.equal(inRows(5,512),"5");
});

test("empty builder leaves a blank field and can take a new shape",()=>{
  const render=makeRenderer(core), field=core.field(box.W,box.H,"empty");
  const draw=tile=>tile.val.fill(1);
  render(field,[],0,"xor",draw,new Set([0]),[0]);
  assert.ok(field.val.every(bit=>bit===-1));
  render(field,[shape()],0,"xor",draw,new Set([0]),[0]);
  assert.ok(field.val.some(bit=>bit===1));
});

test("independent motion periods combine without rounding",()=>{
  assert.equal(motionPeriod([shape({dx:4}),shape({dx:6})]),24n);
  assert.equal(motionPeriod([shape({mode:"stop"})]),1n);
});
