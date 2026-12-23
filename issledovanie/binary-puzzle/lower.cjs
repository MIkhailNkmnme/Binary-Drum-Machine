// Produce a cell-by-cell schematic from the same integer placement as the player.
const fs=require("node:fs"),path=require("node:path");
const {createCanvas}=require("@napi-rs/canvas");
const {pieces}=require("./data/slots.json");
global.window={};
require("../../mayatnik/rhomb-tip-layout.js");
const W=1023,C=511;
const page=createCanvas(1480,940),g=page.getContext("2d");
g.fillStyle="#09121b";g.fillRect(0,0,page.width,page.height);
const color=["#7091ab","#ffc05d","#b79af7","#4cdbbf"];
function text(s,x,y,size,fill="#e4edf4",weight=600){
  g.font=weight+" "+size+"px DejaVu Sans";g.textAlign="center";g.fillStyle=fill;g.fillText(s,x,y);
}
function draw(lower,ox){
  const layout=window.RhombTipLayout.make({view:"assembly",order:"0123",lower,diagram:true});
  const {owner,place}=layout;
  const tile=createCanvas(W,W),c=tile.getContext("2d"),image=c.createImageData(W,W);
  const rgba=new Uint32Array(image.data.buffer),counts=new Uint32Array(85);
  rgba.set(layout.apply(new Uint32Array(W*W)).words);
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
    const k=y*W+x,i=owner[k];
    const center=Math.max(Math.abs(x-C),Math.abs(y-C))<=255;
    const outer=Math.abs(x-C)+Math.abs(y-C)<=C && !center;
    if(Boolean(i)!==outer)throw Error("Unexpected cut at "+x+","+y);
    if(!i){if(center)rgba[k]=0xff2a2017;continue;}
    counts[i-1]++;

  }
  const groups={};
  for(const [i,p] of pieces.entries()){
    const [x,y,d]=place[i],side=Math.abs(x-C)>Math.abs(y-C)?x<C?"left":"right":y<C?"top":"bottom";
    const k=side+"/"+p.f**2;
    groups[k]=(groups[k]||0)+1;
    if(counts[i]!==p.count)throw Error(p.id+" "+counts[i]+" / "+p.count);
  }
  console.log({lower,groups});
  c.putImageData(image,0,0);
  g.drawImage(tile,ox-340,75,680,680);
  text(lower?"После поворота":"Сейчас",ox,49,29);
  text("Центр",ox,404,26);text("511 × 511",ox,442,23,"#a8bfd1",400);
  text("1",ox,183,32,"#0b1b26");
  function label(x,y,s){
    const w=s.length*15+24;
    g.fillStyle="#0a1522ec";g.fillRect(x-w/2,y-24,w,34);
    text(s,x,y,21);
  }
  if(lower){
    label(ox-229,415,"12");label(ox-294,415,"16");
    label(ox+225,500,"4");label(ox+227,318,"1");label(ox+290,415,"1");label(ox+205,415,"1");
    label(ox,625,"48");label(ox,696,"4-04");
  }else{
    label(ox-229,415,"48");label(ox-294,415,"16");
    label(ox+225,500,"4-04");label(ox+227,318,"4-03");label(ox+290,415,"4-02");label(ox+205,415,"4-01");
    label(ox,625,"12");label(ox,696,"4");
  }
}
draw(false,370);draw(true,1110);
text("48 мелких слева   ↘   под квадрат",375,820,26,color[3]);
text("4-04 справа   ↙   в нижний кончик",1105,820,26,color[1]);
text("16 деталей снизу займут свободные места по бокам. Верх и квадрат остаются на месте.",740,890,24,"#c0d1e1",400);
fs.writeFileSync(path.join(__dirname,"lower.png"),page.toBuffer("image/png"));

// Draft 2 numbers the passes without the Hub sign. Keep the film's apex side.
const {bits,ink}=require("./slots.cjs")(4112);
const cells=Uint8Array.from(bits,b=>b+1);
const colors=Uint32Array.from(bits,b=>b===-1 ? 0 : b ? 0xffecf2e1 : 0xff7e6221);
function writeField(file,words){
  const canvas=createCanvas(W,W),ctx=canvas.getContext("2d"),img=ctx.createImageData(W,W);
  new Uint32Array(img.data.buffer).set(words);
  ctx.putImageData(img,0,0);
  fs.writeFileSync(path.join(__dirname,file+".png"),canvas.toBuffer("image/png"));
}
writeField("data/original-4112",colors);
for(const lower of [false,true]){
  const map=window.RhombTipLayout.make({view:"assembly",lower,order:"0123"});
  const {words}=map.apply(colors,cells);
  for(let k=0;k<words.length;k++)if(!words[k])words[k]=0xff231b0b;
  writeField(lower?"lower-4112":"before-4112",words);
}
// Comparisons for 4112 use only the two visible bit colours and empty cells.
const info=pieces.map(({id,f,ax,ay,origin:[x,y],w,h})=>{
  const mask=Buffer.alloc(w*h),mirror=Buffer.alloc(w*h);
  let slit=0;
  if(ax===C%f)for(let r=ay;r<W&&bits[r*W+C]===1;r+=f)slit++;
  for(let j=0;j<h;j++)for(let i=h-1-j;i<w-(h-1-j);i++){
    mask[j*w+i]=mirror[j*w+w-1-i]=cells[(y+j*f)*W+x+i*f];
  }
  return {id,slit,mask,mirror,w,h};
});
const pairs=info.map(a=>{
  const matches=b=>a!==b&&a.w===b.w&&a.h===b.h;
  return {id:a.id,slit:a.slit,self:a.mask.equals(a.mirror),
    partner:info.find(b=>matches(b)&&a.mask.equals(b.mirror))?.id,
    direct:info.find(b=>matches(b)&&a.mask.equals(b.mask))?.id};
});
const conflicts=[];
const fold=i=>i<256?255-i:i>766?1277-i:i-256;
const target=new Uint8Array(511*511);
for(let y=0;y<W;y++)for(let x=Math.abs(C-y);x<W-Math.abs(C-y);x++){
  if(Math.max(Math.abs(x-C),Math.abs(y-C))<256)continue;
  target[fold(y)*511+fold(x)]|=cells[y*W+x];
}
for(const [i,v] of target.entries())if(v===3)conflicts.push(i);
console.log("4112 · self, with mirror, with direct match, fold conflicts",pairs.filter(p=>p.self).length,pairs.filter(p=>p.partner).length,pairs.filter(p=>p.direct).length,conflicts.length);
fs.writeFileSync(path.join(__dirname,"data/4112.json"),JSON.stringify({info:pairs,conflicts}));

// The level colours are sampled before any permutation or reflection.
// Keep the binary mask separate, since different bits can share a colour.
require("../../mayatnik/rhomb-blue-layout.js");
const source=Uint32Array.from(ink,(word,i)=>bits[i]<0?0:word||0xff070707);
writeField("data/levels-4112",source);
const tips=window.RhombTipLayout;
const film=tips.make(tips.initial()).apply(source,cells).words;
for(let j=0;j<film.length;j++)if(!film[j])film[j]=0xff070707;
writeField("levels-4112",film);
if(process.argv[2]){
  const recorded=require("node:zlib").inflateRawSync(fs.readFileSync(process.argv[2]));
  if(!recorded.equals(Buffer.from(ink.buffer)))throw Error("RGBA mismatch");
  console.log("Matching uncompressed RGBA on movie frame 257");
}
