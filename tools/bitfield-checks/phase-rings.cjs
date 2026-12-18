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

// Check the slanted seams independently of the displayed colours.
const diamonds=vm.runInNewContext(fs.readFileSync('issledovanie/romb-down-256/phase-rings.js','utf8')+'\ndiamondRings');
for(const side of [255,511]) for(let mask=1;mask<=15;mask++) {
  const e=diamonds(side,mask,4),m=side>>1;
  const inside=(x,y)=>Math.abs(x-m)+Math.abs(y-m)<=m;
  const seen=new Uint8Array(e.index.length);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) if(inside(x,y)) {
    const p=(y+e.t)*e.w+x+e.l;
    assert.equal(e.index[p],y*side+x);seen[p]++;
  }
  for(const {step,tiles} of e.rings) {
    const paths=new Set(),full=new Uint8Array(side*side);
    for(const {a,b,U,V,du,dv,trim,path} of tiles) {
      const first=!trim && !paths.has(path);
      if(first)paths.add(path);
      for(let v=V;v<V+dv;v++) for(let u=U;u<U+du;u++) {
        if((u-v)&1) continue;
        const p=e.at(u,v),k=e.index[p],x=k%side,y=Math.floor(k/side);
        if(seen[p]++ || k<0 || x%step!==a || y%step!==b || !inside(x,y)) throw Error('Misplaced phase '+path);
        if(first) full[k]++;
      }
    }
    assert.equal(paths.size,step*step);
    for(let i=0;i<full.length;i++) if(full[i]!==Number(inside(i%side,Math.floor(i/side)))) throw Error('Missing source cell');
  }
  for(let y=0,p=0;y<e.h;y++) for(let x=0;x<e.w;x++,p++) {
    const u=x-e.l-y+e.t+m,v=x-e.l+y-e.t-m;
    const expected=u>=e.left && u<=e.right && v>=e.top && v<=e.bottom;
    if(seen[p]!==Number(expected) || (e.index[p]>=0)!==expected) throw Error('Hole, overlap or overflow');
  }
  if(mask===15)console.log('Diamond',side,e.w,e.h,e.rings.map(r=>r.tiles.length));
}
