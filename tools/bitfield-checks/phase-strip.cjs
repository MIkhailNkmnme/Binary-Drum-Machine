// node tools/bitfield-checks/phase-strip.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=['phase-rings','phase-strip','phase-map'].map(f=>fs.readFileSync('issledovanie/romb-down-256/'+f+'.js','utf8')).join('\n');
const {phaseSquare,phaseStrip}=vm.runInNewContext(source+'\n({phaseSquare,phaseStrip})',
  {ImageData:class{constructor(data){this.data=data;}}});
for(const side of [255,511]){
  const e=phaseSquare(side,4,'both'),n=e.core.w,s=phaseStrip(e);
  const canvas={getContext:()=>({putImageData(){}})};
  assert(!s.current());
  e.core.data.forEach((_,i)=>e.core.data[i]=i+1);
  e.data.fill(0);
  const seen=new Uint8Array(n*n);
  for(const dir of [-1,1]){
    s.move(0);
    for(let step=8;step/2<n;step*=2){
      s.advance(dir);
      const p=s.current();
      assert.equal(p.step,step);
      assert.equal(p.side,dir);
      s.draw(canvas,null);
      const pixels=s.pixels;
      for(let j=0;j<p.height;j++)for(let i=0;i<p.width;i++){
        const x=p.cols.cells[i],y=p.rows.cells[j];
        if(x<0 || y<0)continue;
        const dest=(p.y+j)*e.w+p.x+i-s.offset;
        if((x&1)!==Number(dir===1) || pixels[dest]!==1+y*n+x)throw Error('Position or bit changed');
        seen[y*n+x]++;
        if(!(x%53) && !(y%67)){
          const tile=s.locate(p.x+i,p.y+j);
          assert.equal(tile.a,x%step);assert.equal(tile.b,y%step);
          assert.equal(tile.w,Math.ceil((n-tile.a)/step));
          assert.equal(tile.h,Math.ceil((n-tile.b)/step));
        }
      }
    }
    assert.equal(s.offset,dir===1?s.max:s.min);
    const p=s.current(),tile=s.locate(p.x,p.y);
    assert.equal(tile.w*tile.h,1);
  }
  assert(seen.every(k=>k===s.levels.length/2));
  console.log(n,'cells per side,',s.levels.length/2,'outer levels, all positions OK');
}
