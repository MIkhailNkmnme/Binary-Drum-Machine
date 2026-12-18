'use strict';
// From this directory: node build.cjs. Uses the same runtime as ../build.cjs.
const fs=require('node:fs'), path=require('node:path');
const {R,mid,small,large,original,reflect,sideAt}=require('../geometry.js')();
const {render,close,createCanvas,ImageData}=require('../build.cjs')();
const write=(name,data)=>fs.writeFileSync(path.join(__dirname,name),data);
function png(name,n,data) {
  const c=createCanvas(n,n);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),n,n),0,0);
  write(name+'.png',c.toBuffer('image/png'));
}
const source=new Map();
for(let t=133;t<=138;t++){
  const {bits,pixels,width,height}=render(t);
  source.set(t,{bits:bits.slice(),pixels:pixels.slice()});
  console.log(t,width,height,bits.reduce((s,b)=>s+(b===1),0));
}
close();
const results=[];
for(let first=133;first<=137;first++){
  const even=first+(first%2), odd=first+1-(first%2);
  const A=source.get(even), B=source.get(odd);
  const id=first+'-'+(first+1);
  const compact=new Uint32Array(small*small), delta=new Uint32Array(small*small);
  const ring=new Uint32Array(large*large);
  const m={id,even,odd,common:0,conflicts:0,bitBit:0,bitVoid:0,keptEven:0,keptOdd:0};
  for(let y=0;y<small;y++)for(let x=0;x<small;x++){
    const j=y*small+x;
    const a=original(x-mid+R,y),b=original(y-mid+R,small-1-x);
    // Keep single-source cells. Split the crossing on the diagonals.
    const vertical=Math.abs(y-mid)>=Math.abs(x-mid);
    const pick=a<0 && b<0 ? vertical : b<0 || (a>=0 && vertical);
    compact[j]=pick ? A.pixels[a>=0?a:reflect(x-mid+R,y)] :
                      B.pixels[b>=0?b:reflect(y-mid+R,small-1-x)];
    delta[j]=0xff21160a;
    if(a<0 || b<0)continue;
    m.common++;
    const u=A.bits[a],v=B.bits[b];
    if(u===v){delta[j]=0xff533621;continue;}
    m.conflicts++;
    if(pick)m.keptEven++;else m.keptOdd++;
    if(u>=0 && v>=0){m.bitBit++;delta[j]=0xff78c6ff;}
    else{m.bitVoid++;delta[j]=0xffdcea75;}
  }
  // The canonical sector is the left one. The two vertical chains use
  // the even frame, the upper and lower chains use its odd neighbour.
  for(let y=0;y<large;y++)for(let x=0;x<large;x++){
    const p=sideAt(x,y),k=original(p.x,p.y);
    if(k>=0)ring[y*large+x]=(p.side%2 ? B : A).pixels[k];
  }
  png('square-'+id,small,compact);
  png('ring-'+id,large,ring);
  png('delta-'+id,small,delta);
  results.push(m);
}
console.table(results);
write('pairs.json',JSON.stringify(results,null,2)+'\n');

