// Render from the original simulation, not from screenshots or UI colours.
"use strict";
const fs=require("node:fs"),path=require("node:path"),{createCanvas}=require("@napi-rs/canvas");
const source=require("./slots.cjs"),dir=path.join(__dirname,"three-sides");
global.window??={};
require("../../mayatnik/rhomb-blue-layout.js");
require("../../mayatnik/rhomb-tip-layout.js");
require("../../mayatnik/rhomb-three-sides.js");
const api=window.RhombTipLayout,W=1023,white=0xffffffff,bg=0xff1e1409;
const colors=[0xff6a6a6a,0xffff7834,0xffb5b5b5];
const rgb=n=>"#"+Buffer.from(new Uint32Array([n]).buffer).toString("hex").slice(0,6).toUpperCase();
fs.mkdirSync(dir,{recursive:true});
function plot(file,w,h,paint,labels=[]){
  const canvas=createCanvas(w,h),ctx=canvas.getContext("2d"),image=ctx.createImageData(w,h);
  const words=new Uint32Array(image.data.buffer);words.fill(bg);
  paint((x,y,c)=>{words[y*w+x]=c;});
  ctx.putImageData(image,0,0);
  ctx.textAlign="center";ctx.fillStyle="#e1f2f2";ctx.font="bold 22px DejaVu Sans";
  for(const [x,y,t] of labels)ctx.fillText(t,x,y);
  fs.writeFileSync(path.join(dir,file+".png"),canvas.toBuffer("image/png"));
}
function site(i,u,v){
  return [v+(511-u)*W,511-u+(1022-v)*W,1022-v+(511+u)*W][i];
}
function render(frame,state,raw,title){
  const p=api.make(state);
  const {words}=p.apply(raw.ink,Uint8Array.from(raw.bits,x=>x+1));
  const id=title||String(frame);
  plot("frame-"+id,W,W,set=>{
    for(let y=0;y<W;y++)for(let x=Math.abs(511-y);x<W-Math.abs(511-y);x++)set(x,y,words[y*W+x]||bg);
  });
  const sides=["Слева","Снизу","Справа"].map((name,i)=>{
    const ids=new Set(),palette={};
    for(let v=0;v<256;v++)for(let u=-v;u<=v;u++){
      const k=site(i,u,v),c=rgb(words[k]);
      palette[c]=(palette[c]||0)+1;
      ids.add(p.owner[k]-1);
    }
    return {name,ids:[...ids],palette};
  });
  plot("parts-"+id,1599,334,set=>{
    for(let i=0;i<3;i++)for(let v=0;v<256;v++)for(let u=-v;u<=v;u++)
      set(266+i*533+u,v+58,words[site(i,u,v)]||bg);
  },sides.map(({name,ids},i)=>[266+i*533,35,name+"  ·  "+ids.length]));
  fs.writeFileSync(path.join(dir,id+".json"),JSON.stringify({frame:-frame,sides,slots:state.slots},null,2)+"\n");
  return words;
}
function centralStages(){
  const frames=[1,256,512,768,1020,1049],slices=[];
  const first=new Uint16Array(511*256);
  const raw=source(1049,-1,true,(n,bits,levels,palette)=>{
    const save=frames.includes(n),f={val:bits,ink:levels};
    const slice=save?new Uint32Array(first.length):null;
    for(let i=0;i<first.length;i++){
      if(!save&&first[i])continue;
      const k=(256+Math.floor(i/511))*W+256+i%511;
      if(!first[i]&&bits[k]>=0)first[i]=n;
      if(save)slice[i]=palette.ink(f,k)||bg;
    }
    if(save)slices.push(slice);
  });
  plot("central",1070,924,set=>{
    slices.forEach((slice,n)=>{
      const x=16+527*(n%2),y=42+308*Math.floor(n/2);
      slice.forEach((c,k)=>set(x+k%511,y+Math.floor(k/511),c));
    });
  },frames.map((n,i)=>[271+527*(i%2),30+308*Math.floor(i/2),"−"+n]));
  const stripes=[0,1].map(side=>{
    const rows=[];
    let cells=0,bitDiff=0,levelDiff=0;
    for(let d=0;d<128;d++){
      const x0=(side?514:262)+d,x1=(side?765:509)-d;
      if(x0>x1)break;
      const ones=(d+1-side).toString(2).split("1").length-1,level=2**ones;
      for(let x=x0;x<=x1;x++){
        const j=(256+d)*W+x;
        if(raw.bits[j]!==level%2)bitDiff++;
        if(raw.levels[j]!==level)levelDiff++;
        cells++;
      }
      rows.push([256+d,x0,x1,level]);
    }
    return {side:side?"right":"left",cells,bitDiff,levelDiff,rows};
  });
  const firstPass=[[511,256],[256,511],[766,511],[383,256],[639,256],[256,256],[766,256]]
    .map(([x,y])=>[x,y,-first[(y-256)*511+x-256]]);
  fs.writeFileSync(path.join(dir,"stripes.json"),JSON.stringify({firstPass,stripes})+"\n");
}
if(require.main===module){
  centralStages();
  for(const frame of [1033,1049]){
    const raw=source(frame),state={...api.initial(),square:true};
    const words=render(frame,state,raw);
    if(frame!==1049)continue;
    // Undo the decimation of each tier in original cell coordinates.
    // Each of the three tiers contributes one complete source cap.
    const colorsByTier=[2,4,8].map(f=>{
      const map=new Map();
      for(const [step,x,y,w,h] of api.pieces)if(step===f){
        for(let v=0;v<h;v++)for(let u=h-1-v;u<w-(h-1-v);u++){
          const k=(y+v*f)*W+x+u*f;
          map.set(k,raw.ink[k]);
        }
      }
      return map;
    });
    plot("layers-1049",1599,334,set=>{
      for(let i=0;i<3;i++)for(const [k,color] of colorsByTier[i]){
        set(266+i*533+k%W-511,58+Math.floor(k/W),color===colors[i]?color:white);
      }
    },colors.map((c,i)=>[266+i*533,35,rgb(c)+"  ·  "+[...colorsByTier[i].values()].filter(v=>v===c).length]));
    const assembled=render(frame,{...state,weave:true},raw,"three-1049");
    const changed=render(frame,{...state,weave:true,sideSwap:true},raw,"sides-1049");
    const {tag,sideMap}=window.RhombThreeSides(),old=new Map(),now=new Map();
    const pair=sideMap();
    let unequal=0,unpaired=0;
    for(let k=0;k<W*W;k++){
      const j=pair.get(k)??k;
      if((pair.get(j)??j)!==k)unpaired++;
      if(changed[k]!==assembled[j])unequal++;
    }
    fs.writeFileSync(path.join(dir,"exchange.json"),JSON.stringify({cells:pair.size,pairs:pair.size/2,unpaired,unequal},null,2)+"\n");
    const cells=Uint8Array.from(raw.bits,b=>b+1);
    const indices=Uint32Array.from(raw.bits,(_,k)=>k);
    const projected=api.make({...state,weave:true}).apply(indices,cells);
    let anchored=0,diff=0,addressDiff=0,bitDiff=0,emptyDiff=0;
    const byState=[0,0,0];
    for(let k=0;k<tag.length;k++)if(tag[k]>=0){
      const id=tag[k],sourceCell=id%(W*W);
      now.set(id,assembled[k]);
      byState[projected.freeCells[k]]++;
      if(projected.words[k]!==sourceCell)addressDiff++;
      if(!projected.freeCells[k]!==!cells[sourceCell])emptyDiff++;
      if(projected.freeCells[k]!==cells[sourceCell])bitDiff++;
      if(assembled[k]!==raw.ink[sourceCell])diff++;
    }
    colorsByTier.forEach((map,tier)=>{
      for(const [k,c] of map)old.set(tier*W*W+k,c);
    });
    for(let v=0;v<128;v++)for(let u=-v;u<=v;u++){
      const k=site(2,u,v);
      if(words[k]!==assembled[k]||tag[k]!==W*(2*v+1)+511+2*u)anchored++;
    }
    const differences=[...old].filter(([k,value])=>now.get(k)!==value).length;
    const totals={source:old.size,placed:now.size,differences,colourDifferences:diff,changedInRightTip:anchored,
      addressDifferences:addressDiff,stateDifferences:bitDiff,emptyDifferences:emptyDiff,
      empty:byState[0],zeros:byState[1],ones:byState[2]};
    fs.writeFileSync(path.join(dir,"counts.json"),JSON.stringify(totals,null,2)+"\n");
    console.log(totals);
  }
}
module.exports={render,site,plot,source,api};
