// Coordinates of cell centres: 0..1022, centre (511,511). Measure axis x=511.
// Top cut y=0..255. Also count the first row of the central square, y=256.
// One phase is (x mod f,y mod f), numbered 1+x mod f+f*(y mod f).
"use strict";
const fs=require("node:fs"),path=require("node:path");
const replay=require("./slots.cjs");
const W=1023,C=511,end=2999*16;
const tracks=[[1,0],[2,0],[2,1]].map(([f,ay])=>({
  f,ay,name:f===1?"O":"4-0"+(2+2*ay),core:1+Math.floor((256-ay)/f),
  first:0,full:0,whiteMin:Infinity,whiteMax:0,min:Infinity,max:0,
  whiteHist:{},bitHist:{},missed:0,extension:0,whiteExtension:0,stable:null
}));
const samples=[],appearance=Array(257).fill(0),growth=[];
const selected=new Set([1,4,16,256,500,512,960,1000,1008,1012,1016,1019,1020,1021,1022,1023,1024,1025,1026,1040,1200,4095,4096,4112,5120,6272,7840,9920,end]);
const lookup=new Uint32Array(2*(end+2));
const snapshots={};
const seamSummary=tracks.map(p=>({name:p.name,frames:0,bitErrors:0,colourErrors:0,extraBit:0,extraColour:0}));
const comparisons=[];
const cross={};
for(const key of ["wholeBits","wholeInk","edgeBits","edgeInk"])
  cross[key]={firstMismatch:null,equal:0,ranges:[]};
function observeCross(key,step,match){
  const c=cross[key];
  if(!match){if(!c.firstMismatch)c.firstMismatch=step;return;}
  c.equal++;
  if(c.ranges.at(-1)?.[1]===step-1)c.ranges.at(-1)[1]=step;
  else c.ranges.push([step,step]);
}


let prior=257;
replay(end,-1,true,(step,bits,levels,palette)=>{
  if(step===1){
    const field={val:[0,1],ink:[0,0]};
    for(let n=0;n<=end+1;n++){
      field.ink.fill(n);
      for(let b=0;b<2;b++)lookup[n*2+b]=palette.ink(field,b);
    }
  }
  const white=i=>bits[i]>=0&&lookup[levels[i]*2+bits[i]]===0xffffffff;
  let first=257;
  for(let y=0;y<=256;y++){
    const i=y*W+C;
    if(bits[i]===1&&white(i)&&levels[i]===1){
      if(!appearance[y])appearance[y]=step;
      first=Math.min(first,y);
    }else if(appearance[y]||first<y)throw Error("Broken white core at "+step+","+y);
  }
  if(prior!==first){growth.push([step,first]);prior=first;}
  const sample={step,first,count:257-first,runs:[]};
  for(const p of tracks){
    const {f,ay}=p;
    let line=0,ones=0;
    for(let y=ay;y<W&&white(y*W+C);y+=f)line++;
    for(let y=ay;y<W&&bits[y*W+C]===1;y+=f)ones++;
    if(line&&!p.first)p.first=step;
    if(line>=p.core&&!p.full)p.full=step;
    if(p.full){
      if(line<p.core||ones<p.core)p.missed++;
      p.whiteMin=Math.min(p.whiteMin,line);p.whiteMax=Math.max(p.whiteMax,line);
      p.min=Math.min(p.min,ones);p.max=Math.max(p.max,ones);
      p.whiteHist[line]=(p.whiteHist[line]||0)+1;
      p.bitHist[ones]=(p.bitHist[ones]||0)+1;
      if(ones>p.core)p.extension++;
      if(line>p.core)p.whiteExtension++;
      // Intersect white masks over time to separate persistent width from flashes.
      if(!p.stable){
        p.stable=[];
        for(let y=ay;y<=256;y+=f)for(let x=C-y+((y%f)+f)%f;x<=C+y;x+=f)p.stable.push(y*W+x);
      }
      if(p.stable.length>p.core)p.stable=p.stable.filter(white);
    }
    sample.runs.push([line,ones]);
  }
  if(step>=1024){
    const color=i=>bits[i]<0?0:lookup[levels[i]*2+bits[i]];
    for(const [j,{f,ay}] of tracks.entries()){
      const stats=seamSummary[j];
      stats.frames++;
      for(let y=ay+f;y<=256;y+=f){
        const k=y*W+C;
        if(y===256){
          stats.extraBit+=Number(bits[k-f]!==bits[k+f]);
          stats.extraColour+=Number(color(k-f)!==color(k+f));
        }else{
          stats.bitErrors+=Number(bits[k-f]!==bits[k+f]);
          stats.colourErrors+=Number(color(k-f)!==color(k+f));
        }
      }
    }
    let edgeBits=true,edgeInk=true;
    for(let r=1;r<128&&(edgeBits||edgeInk);r++){
      const a=2*r*W+C-2,b=(2*r+1)*W+C+2;
      edgeBits&&=bits[a]===bits[b];edgeInk&&=color(a)===color(b);
    }
    let wholeBits=edgeBits,wholeInk=edgeInk;
    for(let r=2;r<128&&(wholeBits||wholeInk);r++)for(let d=2;d<=r;d++){
      const a=2*r*W+C-2*d,b=(2*r+1)*W+C+2*d;
      wholeBits&&=bits[a]===bits[b];wholeInk&&=color(a)===color(b);
      if(!wholeBits&&!wholeInk)break;
    }
    observeCross("edgeBits",step,edgeBits);observeCross("edgeInk",step,edgeInk);
    observeCross("wholeBits",step,wholeBits);observeCross("wholeInk",step,wholeInk);
    if(selected.has(step)){
      const trials=[];
      for(const [name,f,ay,by] of [["O",1,0,0],["4-02",2,0,0],["4-04",2,1,1],["4-02 + 4-04",2,0,1]]){
        let n=0,diff=0,colors=0,seams=0,bad=0,inkBad=0;
        for(let r=1;by+f*r<256;r++){
          seams++;
          for(let d=1;d<=r;d++){
            const a=(ay+f*r)*W+C-f*d,b=(by+f*r)*W+C+f*d;
            if(bits[a]<0||bits[b]<0)throw Error("Empty neighbour");
            n++;
            diff+=Number(bits[a]!==bits[b]);colors+=Number(color(a)!==color(b));
            if(d===1){bad+=Number(bits[a]!==bits[b]);inkBad+=Number(color(a)!==color(b));}
          }
        }
        trials.push({name,n,diff,colors,seams,bad,inkBad});
      }
      const extra=[1,2].map(d=>{
        const k=256*W+C,a=k-d,b=k+d;
        return {d,left:bits[a],right:bits[b],sameColor:color(a)===color(b)};
      });
      comparisons.push({step,trials,extra});
    }
  }
  if(selected.has(step))samples.push(sample);
  if(step===4112){
    const im=new Uint32Array(W*257);
    for(let y=0;y<=256;y++)for(let x=C-y;x<=C+y;x++){
      const i=y*W+x;
      if(bits[i]>=0)im[i]=lookup[levels[i]*2+bits[i]]||0xff070707;
    }
    snapshots[step]=im;
  }
});
for(const t of tracks){
  const persistent=t.stable;
  delete t.stable;
  t.extraPersistent=persistent.filter(k=>k%W!==C).length;
  t.axisWidth=persistent.filter(k=>k%W===C).length===t.core?1:0;
}
const info={end,tracks,appearance,growth,samples,seamSummary,comparisons,cross};
fs.writeFileSync(path.join(__dirname,"axis.json"),JSON.stringify(info,null,2));
console.log(JSON.stringify(tracks),growth.slice(0,5),growth.slice(-6));
console.log(seamSummary,comparisons.find(s=>s.step===4112));

// Render the source grid and each joined half in the film palette, at integer scale.
function drawComparison(raw){
  const {createCanvas}=require("@napi-rs/canvas");
  const page=createCanvas(1212,818),g=page.getContext("2d");
  const fg="#e7f4fa",mint="#7ce7cd",dim="#b4cbd7",gold="#ffc482";
  function text(x,y,str,size,c=fg,w=500,align="left"){
    g.font=w+" "+size+"px DejaVu Sans";g.fillStyle=c;g.textAlign=align;g.fillText(str,x,y);
  }
  function image(f,ay,cut){
    const h=256/f,w=2*h-1-Number(cut);
    const out=createCanvas(w,h),ctx=out.getContext("2d"),pic=ctx.createImageData(w,h);
    const b=new Uint32Array(pic.data.buffer);b.fill(0xff100c07);
    for(let r=0;r<h;r++)for(let x=-r;x<=r;x++){
      if(!x&&cut)continue;
      b[r*w+h-1+x-Number(cut&&x>0)]=raw[(ay+r*f)*W+C+x*f]||0xff070707;
    }
    ctx.putImageData(pic,0,0);return out;
  }
  g.fillStyle="#081119";g.fillRect(0,0,page.width,page.height);
  text(36,52,"Белая ось    /    −4 112",35,fg,700);
  text(36,90,"Верхушка до границы квадрата, строки 0–255",23,dim);
  g.imageSmoothingEnabled=false;
  for(const [i,title] of ["Исходная вершина","Половинки вплотную"].entries()){
    const x=36+i*592;
    text(x,142,title,24,i?mint:fg,700);
    g.drawImage(image(1,0,!!i),x,164);
    text(x,453,i?"255 + 255 столбцов по основанию":"255 + 1 + 255 столбцов по основанию",20,dim);
    g.fillStyle="#26404d";g.fillRect(x,480,511,1);
    text(x,524,i?"4-04   /   нечётные строки":"4-02   /   чётные строки",23,gold,700);
    const orig=image(2,i,false),join=image(2,i,true);
    g.drawImage(orig,x,545);g.drawImage(join,x+275,545);
    text(x,713,"С осью   255 × 128",19,dim);text(x+275,713,"Стык   254 × 127",19,mint);
  }
  text(36,780,"После удаления оси первая строка пуста. В каждой следующей два центральных бита равны.",20,fg);
  fs.writeFileSync(path.join(__dirname,"axis.png"),page.toBuffer("image/png"));
}
drawComparison(snapshots[4112]);
