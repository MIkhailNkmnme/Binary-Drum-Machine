// Draw independent thumbnails from the cell arrays, with area averaging.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {createCanvas}=require('@napi-rs/canvas');
const base=path.resolve(process.argv[2]),dest=path.resolve(process.argv[3]);
const W=1023;
for(const mode of [8,16,"fire"])for(let f=0;f<=9216;f+=1024){
  const stride=mode==='fire'?16:mode;
  const dir=mode==='fire'?'step16':stride===8?'step8':'step16-bit3';
  const file=path.join(base,dir,f/stride+'.deflate');
  const a=z.inflateRawSync(fs.readFileSync(file));
  const c=createCanvas(128,128),ctx=c.getContext('2d'),d=ctx.createImageData(128,128);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    let r=0,g=0,b=0,count=0;
    for(let j=y*8;j<Math.min(W,8*y+8);j++)for(let i=x*8;i<Math.min(W,8*x+8);i++){
      const k=4*(j*W+i);
      if(a[k+3]){r+=a[k];g+=a[k+1];b+=a[k+2];}
      else {r+=10;g+=41;b+=54;}
      count++;
    }
    d.data.set([r/count,g/count,b/count,255],4*(y*128+x));
  }
  ctx.putImageData(d,0,0);
  fs.writeFileSync(path.join(dest,'mini-'+mode+'-'+f+'.png'),c.toBuffer('image/png'));
}
