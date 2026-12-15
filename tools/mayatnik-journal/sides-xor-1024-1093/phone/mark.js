// The same paths are used by the print generator and by both browser views.
(function(root){
"use strict";
const paths={
  "З":"M0 1L1 0H5L6 1V3L4 5H2M4 5L6 7V9L5 10H1L0 9",
  "е":"M0 7H6V5L5 4H1L0 5V9L1 10H6",
  "р":"M0 13V4H5L6 5V9L5 10H0",
  "к":"M0 4V10M6 4L0 7.4M2.5 6L6 10",
  "а":"M0 4H5L6 5V10H1L0 9V8L1 7H6",
  "л":"M0 10L2 4H6V10",
  "и":"M0 4V10L6 4V10",
  "у":"M0 4V8L1 9H6M6 4V12L5 13H1",
  "с":"M6 4H1L0 5V9L1 10H6",
  1:"M1 2L3 0V10M0 10H6",0:"M0 2L2 0H4L6 2V8L4 10H2L0 8ZM1 9L5 1",
  ".":"M3 9.6V10",o:"M0 5L1 4H5L6 5V9L5 10H1L0 9Z",
  n:"M0 10V4H5L6 5V10",l:"M2 0V9L3 10H5",i:"M3 4V10M3 1V1.4"
};
paths.e=paths["е"];
const fonts=["Чертёжный","Наклонный","Гротеск","С засечками","Без подписи"];
const colors=["auto","#ffffff","#111725","#ffcd72","#7debe6"];
const weights=[.85,1.35,1.82];
const defaults={font:0,color:"auto",weight:1};
// Each cached strip holds only the lettering. All cutouts are made on a
// transparent layer so they reveal the current frame without erasing its bits.
const stamps=new WeakMap();
function lettering(ctx,Path,text,w,y,unit,font,weight,outline=0){
  ctx.save();
  ctx.translate(w/2,y);
  ctx.lineJoin=ctx.lineCap="round";
  if(font<2){
    ctx.scale(unit,unit);
    if(font===1)ctx.transform(1,0,-.23,1,0,0);
    ctx.lineWidth=weights[weight]+outline/unit;
    ctx.translate(-((text.length-1)*10+6)/2,-5);
    for(const c of text){ctx.stroke(new Path(paths[c]));ctx.translate(10,0)}
  }else{
    ctx.font=[400,700,900][weight]+" "+unit*14+"px "+(font===2?"Arial, sans-serif":"Georgia, serif");
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(text,0,0,w*.84);
    if(outline||weight===2){
      ctx.lineWidth=outline+(weight===2?unit*.52:0);
      ctx.strokeText(text,0,0,w*.84);
    }
  }
  ctx.restore();
}
function layer(w,h){
  const c=document.createElement("canvas");
  c.width=w;c.height=h;
  return c.getContext("2d");
}
function checkedLine(Path,text,w,unit,{font,color,weight}){
  const size=Math.max(1,Math.round(unit*.55)),h=Math.ceil(unit*24+6);
  const border=layer(w,h),inside=layer(w,h),tile=layer(size*2,size*2);
  const args=[Path,text,w,h/2,unit,font,weight];
  lettering(border,...args,Math.max(1.5,unit*1.5));
  lettering(inside,...args);
  border.globalCompositeOperation="destination-out";
  border.drawImage(inside.canvas,0,0);
  function pattern(ctx,a,b){
    tile.clearRect(0,0,2*size,2*size);
    tile.fillStyle=a;
    tile.fillRect(0,0,size,size);tile.fillRect(size,size,size,size);
    if(b){
      tile.fillStyle=b;
      tile.fillRect(size,0,size,size);tile.fillRect(0,size,size,size);
    }
    ctx.globalCompositeOperation="source-in";
    ctx.fillStyle=ctx.createPattern(tile.canvas,"repeat");
    ctx.fillRect(0,0,w,h);
  }
  pattern(border,"#000","#fff");
  pattern(inside,color==="auto"?"#000":color);
  border.globalCompositeOperation="source-over";
  border.drawImage(inside.canvas,0,0);
  return border.canvas;
}
function centers(w,h,position,preview=false){
  if(position==="top"||position==="bottom"||position==="center"){
    const mid=h*(position==="center" ? .5 : position==="top" ? .19 : .81);
    return [mid-w*.055,mid+w*.055];
  }
  return [h*(preview ? .23:.077),h*(preview ? .77:.923)];
}
function shade(ctx,w,first,last){
  const fade=w*.12,from=first-fade,to=last+fade;
  const gradient=ctx.createLinearGradient(0,from,0,to);
  const edge=fade*.72/(to-from);
  gradient.addColorStop(0,"#0000");
  gradient.addColorStop(edge,"#0009");
  gradient.addColorStop(1-edge,"#0009");
  gradient.addColorStop(1,"#0000");
  ctx.fillStyle=gradient;
  ctx.fillRect(0,from,w,to-from);
}
// Include the outline and descenders, but exclude the transparent strip margins.
function inkRows(strip){
  const {width:w,height:h}=strip;
  const pixels=strip.getContext("2d").getImageData(0,0,w,h).data;
  let first=3,last=pixels.length-1;
  while(first<=last&&!pixels[first])first+=4;
  while(last>=first&&!pixels[last])last-=4;
  return [Math.floor(first/(4*w)),Math.floor(last/(4*w))];
}
function shadeLine(ctx,w,y,[first,last]){
  if(last<=first)return;
  const gradient=ctx.createLinearGradient(0,y+first+.5,0,y+last+.5);
  gradient.addColorStop(0,"#0000");
  gradient.addColorStop(.5,"#0009");
  gradient.addColorStop(1,"#0000");
  ctx.fillStyle=gradient;
  ctx.fillRect(0,y+first,w,last-first+1);
}
function draw(ctx,bright,options=defaults,preview=false,Path=root.Path2D){
  const {width:w,height:h}=ctx.canvas;
  const {font,color,weight}=options;
  if(font===4)return;
  const [top,bottom]=centers(w,h,options.position,preview);
  const lines=[["Зеркалиус",top,w/158],["1001100.online",bottom,w/182]];
  const compact=options.phase&&w<240;
  let stamp;
  if(options.outlined&&!compact){
    const key=[w,font,color,weight].join(":");
    stamp=stamps.get(ctx.canvas);
    if(stamp?.key!==key){
      stamp={key,strips:lines.map(([text,,unit])=>checkedLine(Path,text,w,unit,options))};
      stamps.set(ctx.canvas,stamp);
    }
  }
  const stripY=(strip,i)=>Math.round(lines[i][1]-strip.height/2);
  ctx.save();
  if(options.shade){
    if(options.diamond&&stamp){
      stamp.rows??=stamp.strips.map(inkRows);
      stamp.strips.forEach((strip,i)=>shadeLine(ctx,w,stripY(strip,i),stamp.rows[i]));
    }else if(options.position==="split"){
      shade(ctx,w,top,top);
      shade(ctx,w,bottom,bottom);
    }else shade(ctx,w,top,bottom);
    if(options.diamond){
      // Fade the backing at the sides without clipping the letters to the tips.
      const sides=ctx.createLinearGradient(0,0,w,0);
      sides.addColorStop(0,"#0000");sides.addColorStop(.22,"#000");
      sides.addColorStop(.78,"#000");sides.addColorStop(1,"#0000");
      ctx.globalCompositeOperation="destination-in";
      ctx.fillStyle=sides;
      ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation="source-over";
    }
  }
  // On small phase tiles the checker pattern would be larger than the letters.
  if(compact){
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillStyle=color==="auto"?"#fff":color;
    ctx.strokeStyle="#fff";
    ctx.lineWidth=1.5;
    ctx.font=(font===1?"italic ":"")+[500,600,700][weight]+" "+Math.max(5,Math.round(w*.09))+"px "+(font===3?"Georgia, serif":"Arial, sans-serif");
    for(const [text,y] of lines){
      if(color==="#111725")ctx.strokeText(text,w/2,Math.round(y),w*.94);
      ctx.fillText(text,w/2,Math.round(y),w*.94);
    }
  }else if(stamp){
    stamp.strips.forEach((strip,i)=>ctx.drawImage(strip,0,stripY(strip,i)));
    if(lines[options.hotLine]){
      const [text,y,unit]=lines[options.hotLine];
      ctx.fillStyle=ctx.strokeStyle="#15202c";
      lettering(ctx,Path,text,w,y,unit,font,weight,Math.max(2,unit*.65));
      ctx.fillStyle=ctx.strokeStyle="#ffe278";
      lettering(ctx,Path,text,w,y,unit,font,weight);
    }
  }else{
    ctx.globalAlpha=preview ? .94:.68;
    ctx.fillStyle=ctx.strokeStyle=color==="auto"?(bright?"#102636":"#edfff9"):color;
    for(const [text,y,unit] of lines)lettering(ctx,Path,text,w,y,unit,font,weight);
  }
  ctx.restore();
}
function mount(host,change,outlined=false,registerHide=null,restoreHidden=false){
  const params=new URLSearchParams(location.search);
  const initial={...defaults};
  if(outlined)initial.outlined=true;
  for(const key of ["font","weight"]){
    const n=Number(params.get(key));
    if(params.has(key)&&Number.isInteger(n)&&(key==="font"?fonts:weights)[n])initial[key]=n;
  }
  if(registerHide){
    if(restoreHidden)initial.font=4;
    else if(initial.font===4)initial.font=defaults.font;
  }
  const ink=params.get("color");
  if(/^#[0-9a-f]{6}$/i.test(ink))initial.color=ink;
  const state=initial;
  const css=document.createElement("style");
  css.textContent=`
  .marks{display:flex;gap:12px 20px;flex-wrap:wrap;align-items:start;justify-content:center}
  .marks>div{display:grid;justify-items:center;gap:3px}
  .marks small{font:12px/1.4 system-ui;color:#b3c7cd}
  .marks section{display:flex;justify-content:center;align-items:center}
  .marks .key{position:relative;display:grid;place-content:center;margin:0;border:0;padding:0;width:38px;height:38px;background:#12202b;color:#deedf0;font:600 13px system-ui;cursor:pointer;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
  .marks .key:before,.marks .key[aria-pressed=true]:after{content:"";position:absolute;inset:6px;transform:rotate(45deg);border:1px solid currentColor}
  .marks .key[aria-pressed=true]:after{inset:9px}
  .marks .key:is([aria-pressed=true],:hover,:focus-visible){color:#ffc982;background:#263747}
  .marks .key i{width:12px;height:12px;transform:rotate(45deg)}
  .marks input[type=color]{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}
  .marks .key:focus-within{color:#fff;background:#366977}
  .right .marks{gap:4px}
  @media(max-width:1500px){.right .marks .key{width:33px;height:33px;font-size:11px}}
  @media(max-width:385px){.right .marks .key{width:28px;height:28px;font-size:10px}}
  `;
  document.head.append(css);
  host.classList.add("marks");
  function group(key,names,values,symbols,caption){
    const wrap=document.createElement("div"),label=document.createElement("small"),line=document.createElement("section");
    wrap.append(label,line);host.append(wrap);
    const keys=values.map((v,i)=>{
      const custom=v==="custom";
      const el=document.createElement(custom?"label":"button");
      el.className="key";el.title=names[i];el.setAttribute("aria-label",names[i]);
      el.textContent=symbols[i];
      if(key==="color"&&i>0&&!custom){
        const patch=document.createElement("i");patch.style.background=v;el.append(patch);
      }
      function set(value){state[key]=value;sync();change()}
      if(custom){
        const input=document.createElement("input");
        input.type="color";input.setAttribute("aria-label",names[i]);
        input.value=state.color==="auto"?"#41d7d2":state.color;
        input.oninput=()=>set(input.value);el.append(input);
      }else if(registerHide&&key==="font"&&v===4){
        el.setAttribute("aria-keyshortcuts","P");
        el.title="Скрыть подписи по коду · P";
        el.onclick=registerHide(()=>state.font===4,()=>set(4));
      }else el.onclick=()=>set(v);
      line.append(el);return el;
    });
    function sync(){
      const i=values.indexOf(state[key]);
      label.textContent=caption+" · "+(i<0?state[key]:names[i]);
      keys.forEach((el,j)=>el.setAttribute("aria-pressed",String(j===(i<0?keys.length-1:i))));
    }
    sync();
  }
  group("font",fonts,[0,1,2,3,4],["Ⅰ","Ⅱ","Ⅲ","Ⅳ","–"],"Шрифт");
  group("weight",["Обычная","Жирная","Сверхжирная"],[0,1,2],["1","2","3"],"Толщина");
  group("color",[outlined?"Чёрно-белый":"Авто","Белый","Тёмный","Золотой","Свой"],[...colors.slice(0,4),"custom"],[outlined?"Ч/Б":"А","","","", "+"],"Цвет");
  return state;
}
const api={draw,centers,defaults,fonts,colors,weights,mount};
if(typeof module==="object")module.exports=api;
else root.XorMark=api;
})(globalThis);
