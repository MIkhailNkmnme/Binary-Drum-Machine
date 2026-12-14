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
function draw(ctx,bright,options=defaults,preview=false,Path=root.Path2D){
  const {width:w,height:h}=ctx.canvas;
  const {font,color,weight}=options;
  if(font===4)return;
  ctx.save();
  const contrast=options.outlined&&color==="auto";
  ctx.globalAlpha=preview||contrast ? .94:.68;
  ctx.fillStyle=ctx.strokeStyle=color==="auto"?(bright?"#102636":"#edfff9"):color;
  if(contrast)ctx.fillStyle=ctx.strokeStyle="#fff";
  ctx.lineJoin=ctx.lineCap="round";
  function line(text,y,unit){
    ctx.save();
    ctx.translate(w/2,y);
    if(font<2){
      ctx.scale(unit,unit);
      if(font===1)ctx.transform(1,0,-.23,1,0,0);
      ctx.lineWidth=weights[weight];
      ctx.translate(-((text.length-1)*10+6)/2,-5);
      for(const c of text){
        const path=new Path(paths[c]);
        if(contrast){
          ctx.save();
          ctx.strokeStyle="#000";
          ctx.lineWidth+=Math.max(1.45,1.4/unit);
          ctx.stroke(path);
          ctx.restore();
        }
        ctx.stroke(path);
        ctx.translate(10,0);
      }
    }else{
      ctx.font=[400,700,900][weight]+" "+unit*14+"px "+(font===2?"Arial, sans-serif":"Georgia, serif");
      ctx.textAlign="center";ctx.textBaseline="middle";
      if(contrast){
        ctx.save();
        ctx.strokeStyle="#000";
        ctx.lineWidth=Math.max(1.5,unit*(weight===2?2:1.5));
        ctx.strokeText(text,0,0,w*.84);
        ctx.restore();
      }
      ctx.fillText(text,0,0,w*.84);
      if(weight===2){ctx.lineWidth=unit*.52;ctx.strokeText(text,0,0,w*.84)}
    }
    ctx.restore();
  }
  line("Зеркалиус",h*(preview ? .23:.077),w/158);
  line("1001100.online",h*(preview ? .77:.923),w/182);
  ctx.restore();
}
function mount(host,change,outlined=false,registerHide=null){
  const params=new URLSearchParams(location.search);
  const initial={...defaults};
  if(outlined)initial.outlined=true;
  for(const key of ["font","weight"]){
    const n=Number(params.get(key));
    if(params.has(key)&&Number.isInteger(n)&&(key==="font"?fonts:weights)[n])initial[key]=n;
  }
  if(registerHide&&initial.font===4)initial.font=defaults.font;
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
const api={draw,defaults,fonts,colors,weights,mount};
if(typeof module==="object")module.exports=api;
else root.XorMark=api;
})(globalThis);
