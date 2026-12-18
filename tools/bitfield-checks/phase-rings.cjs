// node tools/bitfield-checks/phase-rings.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const make=vm.runInNewContext(fs.readFileSync('issledovanie/romb-down-256/phase-rings.js','utf8')+'\nphaseRings');
for(const side of [255,511]) {
 for(let sides=1;sides<16;sides++) {
  const e=make(side,sides,4),seen=new Uint8Array(e.w*e.h);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
    const p=(y+e.t)*e.w+x+e.l;
    assert.equal(e.index[p],y*side+x);seen[p]++;
  }
  for(const {step,tiles} of e.rings) {
    const paths=new Set(),sources=new Set();
    for(const {a,b,x,y,w,h,path} of tiles) {
      paths.add(path);sources.add(a+step*b);
      assert.equal(w,Math.ceil((side-a)/step));
      assert.equal(h,Math.ceil((side-b)/step));
      for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
        const p=(y+j)*e.w+x+i;
        if(seen[p]++ || e.index[p] !== (b+step*j)*side+a+step*i) throw Error('Incorrect tile '+path);
      }
    }
    assert.equal(sources.size,step*step);assert.equal(paths.size,step*step);
  }
  assert(seen.every(v=>v===1));
  if(sides===15)console.log(side,e.w,e.h,e.rings.map(r=>r.tiles.length));
 }
}
