"use strict";
const fs=require("node:fs"), path=require("node:path"), crypto=require("node:crypto"), zlib=require("node:zlib");
process.env.XOR_SCENE="1093";
delete process.env.RENDER_FROM_WORKTREE;
const {createModel}=require("../../sides-xor-1024-651/render.cjs");
const out=path.resolve(process.env.PHONE_OUTPUT || path.join(__dirname,"../../../../../archive/renders/sides-xor-1024-1093/phone"));
const cache=path.join(out,"fields"), pngDir=path.join(out,"PNG");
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
const native="e1f2ec 21627e 086233 050404 ffe900 320804 dc6cff 555057 58dc58 ff4040 7c7cff 37c9ff ff9400";
// Heading, 13 field pigments in the order of the native palette, then 3 dark and 3 light stops.
const themes=[
 ["Исток",native,"103b57 0a172a 02030a","fffadf cdece5 8dbed0"],
 ["Лазурит","fff6de 154272 13acb7 030f24 ffd784 092960 75caff 5781a2 3ce6e4 ff834a 516ee1 bcfafa eeb055","125577 0b2450 030818","fffdf6 cce2ff 8aabc8"],
 ["Киноварь","ffedcf 912634 cb674a 230919 f5c75d 4b1220 ffa980 694251 a67f63 ff5931 f88392 fceaa8 e58f27","913539 481127 140813","fff7e2 f8c4a7 cc7777"],
 ["Нефрит","dffae6 145646 76b75a 021516 ffdf77 103629 8de4c1 46765f bbea5f d59757 0d8c83 a0ffca c1974f","14645b 073531 020f18","fffbe7 cdeeda 7fbfae"],
 ["Янтарь","ffedb5 a56226 d89643 180f11 fffbdb 382320 f2b974 746359 e6cd8c b73426 bf834d ffeb92 ff922f","815028 3b211d 100a0f","fff9e3 f7d299 d58e6e"],
 ["Ирис","f8eaff 53368d 8666cc 110726 ffe0a1 29174b fe84ce 705b98 cfadff fc666d 937aff 8adcf5 ffb369","683684 351948 0b071b","fff4fa e1c7f8 9a95cc"],
 ["Графит","f5f3e9 414654 8696a0 080b13 f2d4a0 232936 b7bccb 595e68 d4dfde d4784e 8897b1 bfd9e1 d7a267","424754 20252c 070a10","fffef8 dcdedc a4b0bb"],
 ["Коралл","ffe5db b93e56 ff8266 230f31 f7da8b 4c1834 f993c5 954872 edbf90 f94955 c3629f 86d9e3 ffab38","993654 451938 160d22","fff2df fbc7d1 d29dc6"],
 ["Полюс","ebffff 257691 48abb9 021c35 dbfffa 092f53 82def6 6b9fb8 89ffdd daefef 49a2fb bbfdf8 7dcedf","1e6384 103254 061022","f5fffb c3f5f7 84b3cf"],
 ["Индиго","ffefc3 353674 7662b1 0c0b2b faba52 191443 ffaf75 565582 8ec6d3 da6663 7069ca a2dcfb f18c42","474584 201f50 080821","fff6cf dacfe7 929cc8"]
];
const directions=["Центр","Слева","Справа","С двух сторон","Сверху","Снизу","Из верхнего угла","Из нижнего угла","По диагонали","От краёв"];
const rgb=code=>[0,2,4].map(i=>parseInt(code.slice(i,i+2),16));
const pack=([r,g,b])=>(0xff000000 | b<<16 | g<<8 | r)>>>0;
const words=s=>s.split(" ").map(hex=>pack(rgb(hex)));
const source=words(native);
function gradient(tones,kind,variant){
  const colors=tones.split(" ").map(rgb),lut=new Uint32Array(2049);
  const pivot=.36+variant*.026;
  for(let j=0;j<=2048;j++){
    const u=j/2048,k=Number(u>pivot),s=k?(u-pivot)/(1-pivot):u/pivot;
    const t=s*(.55+.45*s*(3-2*s));
    lut[j]=pack(colors[k].map((v,c)=>Math.round(v+(colors[k+1][c]-v)*t)));
  }
  const pixels=new Uint32Array(W*H);
  for(let y=0;y<H;y++){
    const v=(y+.5)/H,dy=2*v-1;
    for(let x=0;x<W;x++){
      const u=(x+.5)/W,dx=2*u-1;
      let t;
      switch(kind){
        case 0:t=Math.sqrt(.45*dx*dx+.72*dy*dy);break;
        case 1:t=Math.sqrt(.96*u*u+.32*dy*dy);break;
        case 2:t=Math.sqrt(.96*(1-u)**2+.32*dy*dy);break;
        case 3:t=Math.sqrt(.82*(1-Math.abs(dx))**2+.19*dy*dy);break;
        case 4:t=v*.93+.08*dx*dx;break;
        case 5:t=(1-v)*.93+.08*dx*dx;break;
        case 6:t=Math.sqrt(.44*u*u+.72*v*v);break;
        case 7:t=Math.sqrt(.44*(1-u)**2+.72*(1-v)**2);break;
        case 8:t=.42*(1-u)+.58*v;break;
        default:t=1-Math.sqrt(.38*dx*dx+.62*dy*dy);
      }
      pixels[y*W+x]=lut[Math.max(0,Math.min(2048,Math.round(t*2048)))];
    }
  }
  return pixels;
}
function wallpapers(){
  const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const {createCanvas,ImageData}=require(require.resolve("@napi-rs/canvas",{paths:[runtime]}));
  const paper=createCanvas(W,H),ctx=paper.getContext("2d"),catalog=[];
  const sheet=createCanvas(1600,3650),g=sheet.getContext("2d");
  const small=createCanvas(270,600),pen=small.getContext("2d");
  const tiny=createCanvas(1080,2400),grid=tiny.getContext("2d");
  const good=new Set();
  for(const [i,f] of frames.entries()){
    const group=Math.floor(i/10),variant=(i+4)%10,kind=(group+3*variant)%10;
    const [name,colors,dark,light]=themes[variant],bright=kind%2===1;
    const raw=zlib.inflateSync(fs.readFileSync(fieldFile(f)));
    const field=new Uint32Array(raw.buffer,raw.byteOffset,raw.length/4);
    const pigment=words(colors),palette=new Map(source.map((key,n)=>[key,pigment[n]]));
    const pixels=gradient(bright?light:dark,kind,variant);
    const ox=Math.floor((W-nativeW)/2),oy=Math.floor((H-nativeH)/2);
    for(let y=0;y<nativeH;y++)for(let x=0;x<nativeW;x++){
      const key=field[y*nativeW+x];
      if(key>>>24)pixels[(y+oy)*W+x+ox]=palette.get(key)??key;
    }
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),W,H),0,0);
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
  fs.writeFileSync(path.join(__dirname,"catalog.csv"),"Файл;Кадр;Палитра;Тон;Градиент;SHA256\n"+catalog.map(row=>row.join(";")).join("\n")+"\n");
}
if(process.argv[2]==="png")wallpapers();
