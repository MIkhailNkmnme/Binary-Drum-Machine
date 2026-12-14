"use strict";
const fs=require("node:fs"), path=require("node:path"), crypto=require("node:crypto"), zlib=require("node:zlib");
process.env.XOR_SCENE="1093";
delete process.env.RENDER_FROM_WORKTREE;
const {createModel}=require("../../sides-xor-1024-651/render.cjs");
const signed=process.argv[2]==="signed";
const root=path.resolve(process.env.PHONE_OUTPUT || path.join(__dirname,"../../../../../archive/renders/sides-xor-1024-1093/phone"));
const out=signed?path.join(root,"signed"):root;
const cache=path.join(root,"fields"), pngDir=path.join(out,"PNG");
for(const dir of [cache,pngDir])fs.mkdirSync(dir,{recursive:true});
const number=i=>String(i+1).padStart(3,"0");
const frames=Array.from({length:100},(_,i)=>i===26 ? 1093 : 1+2*Math.round(i*2047/99));
const fieldFile=f=>path.join(cache,f+".rgba.deflate");
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const nativeW=1023,nativeH=1417;
function calculate(){
  const model=createModel(), seen=new Set();
  try{
    for(const [i,f] of frames.entries()){
      const words=model.render(f,true);
      const raw=Buffer.from(words.buffer,words.byteOffset,words.byteLength);
      const digest=hash(raw);
      if(seen.has(digest)) throw Error("Repeated native field at "+f);
      seen.add(digest);
      fs.writeFileSync(fieldFile(f),zlib.deflateSync(raw,{level:1}));
      if(i%10===9 || f===1093) console.log(out,i+1,f,digest);
    }
  }finally{model.close()}
}
if(process.argv[2]==="fields")calculate();

const W=1080,H=2400;
const {recipes,directions,source,words,gradient}=require("./colors.js");
function wallpapers(){
  const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const {createCanvas,ImageData,Path2D}=require(require.resolve("@napi-rs/canvas",{paths:[runtime]}));
  const paper=createCanvas(W,H),ctx=paper.getContext("2d"),catalog=[];
  const sheet=createCanvas(1600,3650),g=sheet.getContext("2d");
  const small=createCanvas(270,600),pen=small.getContext("2d");
  const tiny=createCanvas(1080,2400),grid=tiny.getContext("2d");
  const good=new Set();
  for(const [i,f] of frames.entries()){
    const {variant,kind,name,colors,bright,tones}=recipes[i];
    const raw=zlib.inflateSync(fs.readFileSync(fieldFile(f)));
    const field=new Uint32Array(raw.buffer,raw.byteOffset,raw.length/4);
    const pigment=words(colors),palette=new Map(source.map((key,n)=>[key,pigment[n]]));
    const pixels=gradient(tones,kind,variant);
    const ox=Math.floor((W-nativeW)/2),oy=Math.floor((H-nativeH)/2);
    for(let y=0;y<nativeH;y++)for(let x=0;x<nativeW;x++){
      const key=field[y*nativeW+x];
      if(key>>>24)pixels[(y+oy)*W+x+ox]=palette.get(key)??key;
    }
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),W,H),0,0);
    if(signed){
      require("./mark.js").draw(ctx,bright,undefined,false,Path2D);
      pixels.set(new Uint32Array(ctx.getImageData(0,0,W,H).data.buffer));
    }
    const file="XOR-"+number(i)+"-"+String(f).padStart(4,"0")+".png";
    const bytes=paper.toBuffer("image/png"),id=hash(bytes);
    if(good.has(id))throw Error("Duplicate "+file);
    good.add(id);fs.writeFileSync(path.join(pngDir,file),bytes);
    catalog.push([file,f,name,bright?"Светлый":"Тёмный",directions[kind],id]);
    // Only the contact sheets are subsampled. Every PNG keeps the native 1:1 cell grid.
    const thumb=new Uint8ClampedArray(270*600*4);
    for(let y=0;y<600;y++)for(let x=0;x<270;x++){
      let r=0,b=0,v=0;
      for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){
        const k=pixels[(4*y+dy)*W+4*x+dx];r+=k&255;v+=k>>>8&255;b+=k>>>16&255;
      }
      const n=(y*270+x)*4;
      thumb[n]=r/16;thumb[n+1]=v/16;thumb[n+2]=b/16;thumb[n+3]=255;
    }
    pen.putImageData(new ImageData(thumb,270,600),0,0);
    grid.imageSmoothingQuality="high";
    grid.drawImage(small,(i%10)*108,Math.floor(i/10)*240,108,240);
    const page=Math.floor(i/25)+1;
    if(i%25===0){
      g.fillStyle="#101419";g.fillRect(0,0,sheet.width,sheet.height);
      g.fillStyle="#fcf8eb";g.font="bold 43px Arial";g.fillText("XOR   /   1093",44,77);
      g.fillStyle="#92c9cd";g.font="28px Arial";g.fillText("1080 × 2400      /      0"+page+" — 04",1200,75);
    }
    const sx=45+(i%5)*310,sy=130+Math.floor(i%25/5)*700;
    g.drawImage(small,sx,sy);g.font="bold 25px Arial";g.fillStyle="#fff8e3";g.fillText(number(i),sx,sy+640);
    g.font="23px Arial";g.fillStyle="#90bec6";g.fillText("F "+f,sx+170,sy+640);
    if(i%25===24){
      fs.writeFileSync(path.join(out,"plate-"+page+".jpg"),sheet.toBuffer("image/jpeg",94));
      console.log(i+1,"PNG");
    }
  }
  fs.writeFileSync(path.join(out,"overview.jpg"),tiny.toBuffer("image/jpeg",93));
  fs.writeFileSync(path.join(__dirname,signed?"signed.csv":"catalog.csv"),"Файл;Кадр;Палитра;Тон;Градиент;SHA256\n"+catalog.map(row=>row.join(";")).join("\n")+"\n");
}
if(process.argv[2]==="png"||signed)wallpapers();
