"use strict";
// Ordinary Pendulum native render, then an injective colour substitution only.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createRequire}=require("node:module");
const adapter=require("../lower-rectangle-512-20261211/render.cjs");
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
const crop={left:512,top:511,right:1535,bottom:1023};
const W=4096,H=2160,NW=1023,NH=512,S=4,PX=2,PY=56;
function hex(rgb){return "#"+rgb.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");}
function hsl(h,s,l){h=((h%360)+360)%360;s/=100;l/=100;const a=s*Math.min(l,1-l);return hex([0,8,4].map(n=>{const k=(n+h/30)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));}));}
function rgb(c){return [1,3,5].map(i=>parseInt(c.slice(i,i+2),16));}
function chunks(png){let p=8,out=[];while(p<png.length){const n=png.readUInt32BE(p);out.push(png.toString("ascii",p+4,p+8));p+=12+n;}if(p!==png.length)throw Error("Malformed PNG");return out;}
function journalPng(png){const blocks=[png.subarray(0,8)];for(let p=8;p<png.length;){const n=png.readUInt32BE(p),type=png.toString("ascii",p+4,p+8);if(["IHDR","IDAT","IEND","sRGB","gAMA","cHRM","pHYs"].includes(type))blocks.push(png.subarray(p,p+n+12));p+=n+12;}return Buffer.concat(blocks);}
function json(file,value){fs.writeFileSync(file,JSON.stringify(value,null,2)+"\n");}
function luma(c){const a=rgb(c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return a[0]*.2126+a[1]*.7152+a[2]*.0722;}
async function main(){
 const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
 const out=path.resolve(process.argv[3]||path.join(__dirname,"../../../../archive/renders/wallpapers-frame2048-20261211"));
 const results=path.join(__dirname,"results");fs.mkdirSync(out,{recursive:true});fs.mkdirSync(path.join(results,"recipes"),{recursive:true});
 const sceneFile=path.join(__dirname,"../lower-rectangle-512-20261211/scene.json"),sceneBytes=fs.readFileSync(sceneFile);
 const rawFile=path.join(out,"native-frame-2048.rgba"),nativeJson=path.join(out,"native.json");
 if(!fs.existsSync(rawFile)){
   const model=adapter.createModel(runtime,JSON.parse(sceneBytes));
   try{if(model.W!==2047||model.H!==1023||model.depth!==512)throw Error("Source geometry changed");
    const r=model.render(2048,crop);if(r.frame!==2048||r.width!==NW||r.height!==NH)throw Error("Native frame mismatch");
    fs.writeFileSync(rawFile,adapter.opaque(r.rgba));json(nativeJson,{...r,rgba:undefined});
    adapter.writePng(model,path.join(out,"native-frame-2048.png"),r);
   }finally{model.close();}
 }
 const native=fs.readFileSync(rawFile);if(native.length!==NW*NH*4)throw Error("Native byte count");
 const info=JSON.parse(fs.readFileSync(nativeJson));if(info.frame!==2048||JSON.stringify(info.area)!==JSON.stringify(crop))throw Error("Cached native provenance mismatch");
 const colors=["#e1f2ec","#8f7b87","#21627e","#191d1e"],counts=[0,0,0,0],classes=Buffer.alloc(NW*NH);
 for(let i=0;i<classes.length;i++){const c="#"+native.subarray(i*4,i*4+3).toString("hex"),k=colors.indexOf(c);if(k<0||native[i*4+3]!==255)throw Error("Unexpected native class "+c);classes[i]=k;counts[k]++;}
 const local=createRequire(path.resolve(runtime,"package.json")),{createCanvas,ImageData,loadImage}=local("@napi-rs/canvas");
 const canvas=createCanvas(W,H),ctx=canvas.getContext("2d"),check=createCanvas(W,H).getContext("2d");
 const sheet=createCanvas(1920,1160),sheetCtx=sheet.getContext("2d");sheetCtx.fillStyle="#11151c";sheetCtx.fillRect(0,0,1920,1160);sheetCtx.imageSmoothingEnabled=false;
 const themes=["Киноварь","Янтарь","Шафран","Лайм","Папоротник","Малахит","Нефрит","Лагуна","Лёд","Лазурь","Кобальт","Ультрамарин","Ирис","Фиалка","Орхидея","Фуксия","Малина","Коралл","Медь","Золото"];
 const hues=[4,28,49,76,103,134,159,179,193,207,220,234,250,269,285,303,328,346,17,39];
 const styles=["Ночь","Фарфор","Закат","Бархат","Бумага"];
 const paletteSet=(h,s)=>{
   if(s===0)return [hsl(h+25,52,91),hsl(h+170,43,30),hsl(h,84,47),hsl(h+195,40,9)];
   if(s===1)return [hsl(h+8,38,96),hsl(h+155,30,54),hsl(h,70,33),hsl(h+195,30,18)];
   if(s===2)return [hsl(h+80,89,83),hsl(h+310,65,38),hsl(h+8,90,42),hsl(h+255,51,12)];
   if(s===3)return [hsl(h+155,59,84),hsl(h+25,50,29),hsl(h+310,72,38),hsl(h+70,30,8)];
   return [hsl(h+12,30,94),hsl(h+185,24,62),hsl(h+20,52,28),hsl(h+190,32,16)];
 };
 const files=[],hashes=new Set(),allPalettes=new Set();
 for(let i=0;i<100;i++){
   const theme=i%20,style=Math.floor(i/20),palette=paletteSet(hues[theme],style);
   const bitContrast=()=> (Math.max(luma(palette[0]),luma(palette[2]))+.05)/(Math.min(luma(palette[0]),luma(palette[2]))+.05);
   while(bitContrast()<3.5)palette[2]=hex(rgb(palette[2]).map(v=>v*.88));
   if(new Set(palette).size!==4||allPalettes.has(palette.join()))throw Error("Noninjective/duplicate palette");allPalettes.add(palette.join());
   const contrast=bitContrast();
   if(contrast<2.5)throw Error("Bit class contrast too low "+i+" "+contrast);
   const rgba=Buffer.alloc(W*H*4),mapped=palette.map(c=>Buffer.from([...rgb(c),255])),bg=mapped[3];
   for(let p=0;p<rgba.length;p+=4)bg.copy(rgba,p);
   for(let y=0;y<NH;y++)for(let x=0;x<NW;x++){
     const pixel=mapped[classes[y*NW+x]];let p=((PY+y*S)*W+PX+x*S)*4;
     for(let dy=0;dy<S;dy++)for(let dx=0;dx<S;dx++)pixel.copy(rgba,p+dy*W*4+dx*4);
   }
   const index=i+1,file="pendulum-2048-"+String(index).padStart(3,"0")+".png",name=themes[theme]+" · "+styles[style];
   ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba),W,H),0,0);const png=journalPng(canvas.toBuffer("image/png"));
   const list=chunks(png);if(list.some(c=>!["IHDR","IDAT","IEND","sRGB","gAMA","cHRM","pHYs"].includes(c))||![2,6].includes(png[25])||png[24]!==8)throw Error("Unexpected PNG format/chunks "+JSON.stringify({chunks:list,depth:png[24],type:png[25]}));
   if(png.length>8*1024*1024||W*H>32*1024*1024)throw Error("Journal limit exceeded");
   const decoded=await loadImage(png);check.drawImage(decoded,0,0);const actual=check.getImageData(0,0,W,H).data;
   if(sha(actual)!==sha(rgba))throw Error("PNG roundtrip differs");
   // Independently recover every native class from every decoded 4x4 block.
   const recovered=Buffer.alloc(classes.length),map=new Map(palette.map((c,k)=>[parseInt(c.slice(1),16),k]));
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const p=(y*W+x)*4,inside=x>=PX&&x<PX+NW*S&&y>=PY&&y<PY+NH*S;
     const expected=inside?classes[Math.floor((y-PY)/S)*NW+Math.floor((x-PX)/S)]:3;
     const got=map.get((actual[p]<<16)|(actual[p+1]<<8)|actual[p+2]);
     if(got!==expected||actual[p+3]!==255)throw Error("Class/scale/padding mismatch at "+x+","+y);
     if(inside&&(x-PX)%S===0&&(y-PY)%S===0)recovered[Math.floor((y-PY)/S)*NW+Math.floor((x-PX)/S)]=got;
   }
   if(sha(recovered)!==sha(classes))throw Error("Class geometry hash mismatch");
   const digest=sha(png);if(hashes.has(digest))throw Error("Duplicate PNG");hashes.add(digest);fs.writeFileSync(path.join(out,file),png);
   const recipe="recipes/"+file.replace(/png$/,"json");
   const entry={index,file,name,palette:colors.map((source,k)=>({source,target:palette[k],count:counts[k]})),bytes:png.length,sha256:digest,width:W,height:H,recipe,bitContrast:contrast,rgbaSha256:sha(rgba),classGeometrySha256:sha(recovered),pngChunks:list};
   json(path.join(results,recipe),{version:1,type:"raster-class-substitution",sourceFrame:2048,sourceScene:"../lower-rectangle-512-20261211/scene.json",sourceSceneSha256:sha(sceneBytes),revision:adapter.revision,crop,scale:S,padding:{left:PX,right:PX,top:PY,bottom:PY},background:palette[3],...entry});files.push(entry);
   const tx=(i%10)*192,ty=Math.floor(i/10)*116;sheetCtx.drawImage(decoded,tx,ty,192,101.25);sheetCtx.fillStyle="#e6edf3";sheetCtx.font="12px sans-serif";sheetCtx.fillText(String(index).padStart(3,"0")+" "+name,tx+4,ty+113);
   if(index%10===0)console.log(JSON.stringify({phase:"wallpapers",completed:index,total:100}));
 }
 const sheetBytes=sheet.toBuffer("image/png");fs.writeFileSync(path.join(out,"contact-sheet.png"),sheetBytes);
 const proof={version:1,status:"100-rendered-and-decoded-exact",source:{engine:"ordinary-rhomb-pendulum",revision:adapter.revision,scene:"../lower-rectangle-512-20261211/scene.json",sceneSha256:sha(sceneBytes),frame:2048,nativeFile:"native-frame-2048.png",nativeSha256:sha(fs.readFileSync(path.join(out,"native-frame-2048.png"))),nativeRgbaSha256:sha(native),classGeometrySha256:sha(classes),classes:colors.map((color,i)=>({color,count:counts[i]}))},geometry:{fullNative:{width:2047,height:1023},crop,boundsConvention:"zero-based half-open",nativeCrop:{width:NW,height:NH},scale:S,content:{width:NW*S,height:NH*S},padding:{left:PX,right:PX,top:PY,bottom:PY},width:W,height:H},verification:{decodedPngs:100,everyRgbaByte:true,everyPixelClass:true,every4x4Block:true,everyPaddingPixel:true,uniquePngs:hashes.size,uniquePalettes:allPalettes.size,maxBytes:Math.max(...files.map(f=>f.bytes)),journalMaxBytes:8*1024*1024,journalMaxPixels:32*1024*1024,minimumBitContrast:Math.min(...files.map(f=>f.bitContrast))},reproduction:"Saved raster substitution recipes; not application scene JSON. Geometry is ordinary frame2048; no new automaton pass, AI regeneration, spatial edits or interpolation.",contactSheet:{file:"contact-sheet.png",width:1920,height:1160,bytes:sheetBytes.length,sha256:sha(sheetBytes)},files};
 json(path.join(results,"manifest.json"),proof);json(path.join(out,"manifest.json"),proof);fs.copyFileSync(sceneFile,path.join(results,"source-scene.json"));
 fs.writeFileSync(path.join(out,"class-map.u8"),classes);console.log(JSON.stringify({phase:"complete",directory:out,files:files.length,maxBytes:proof.verification.maxBytes,minimumBitContrast:proof.verification.minimumBitContrast}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
