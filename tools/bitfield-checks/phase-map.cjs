// node tools/bitfield-checks/phase-map.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const js=['phase-rings','phase-map'].map(f=>fs.readFileSync('issledovanie/romb-down-256/'+f+'.js','utf8')).join('\n');
const {phaseRings,diamondRings,turnPhaseGrid,phaseMapView}=vm.runInNewContext(
  js+'\n({phaseRings,diamondRings,turnPhaseGrid,phaseMapView})',
  {ImageData:class{constructor(data){this.data=data;}}});
let pixels;
const canvas={getContext:()=>({putImageData(image){pixels=new Uint32Array(image.data.buffer);}})};
const neutral=0xff48301d,edge=0xff191008;
const palette=new Map();
for(const side of [255,511]){
  const square=phaseRings(side,15,4);
  phaseMapView.rings(canvas,square,side,false);
  const full=pixels;
  assert.equal(full[(square.t+1)*square.w+square.l+1],neutral);
  for(const {a,b,step,x,y,w,h} of square.tiles){
    const key=[a,b,step].join('/'),start=y*square.w+x;
    const fill=full[start+square.w+1];
    assert.equal(full[start],edge);
    assert.equal(full[start+(h-2)*square.w+w-2],fill);
    if(palette.has(key))assert.equal(palette.get(key),fill);
    palette.set(key,fill);
  }
  assert.equal(palette.size,340);
  assert.equal(new Set(palette.values()).size,340);
  assert.equal(new Set(full).size,342);
  assert(!square.data.some(Boolean));
  phaseMapView.rings(canvas,square,side,true);
  assert(pixels.includes(0));
  for(const angle of [-45,45]){
    phaseMapView.rings(canvas,turnPhaseGrid(square,side,angle),side,true);
    assert.deepEqual(pixels,full);
  }
  const diamond=diamondRings(side,15,4);
  phaseMapView.rings(canvas,diamond,side,false);
  for(let i=0;i<pixels.length;i++)if((pixels[i]===0)!==(diamond.index[i]<0))throw Error('Wrong mask at '+i);
  assert.equal(new Set(pixels).size,343);
  console.log('N='+ (side+1),palette.size,'addresses, geometry OK');
}
const axis={order:[0,2,1,3],stride:2};
phaseMapView.blocks(canvas,4,4,axis,axis,[0,...Array(15).fill(1)]);
assert.equal(pixels[0],0);
for(let i=1;i<16;i++)assert.equal(pixels[i],palette.get([i%4>>1,i>>3,2].join('/')));
