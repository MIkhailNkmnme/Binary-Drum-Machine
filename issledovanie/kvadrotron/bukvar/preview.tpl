<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Букварь Битполя · Кадр @FRAME@</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1721;color:#def4ff;font:14px system-ui}canvas{width:100vw;height:100dvh;object-fit:contain;display:block}
nav{position:fixed;inset:auto 0 0;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px;padding:6px 4px calc(6px + env(safe-area-inset-bottom));background:#091620f2}
nav.hide{opacity:0;pointer-events:none}button{width:116px;height:36px;border:1px solid #446577;border-radius:0;color:inherit;background:#102637;font:600 12px system-ui;cursor:pointer;touch-action:manipulation}
button[aria-pressed=true]{border:2px solid #80e8c0;color:#80e8c0}button:focus-visible,button:hover{border-color:#a9ecff}output{padding:0 8px;color:#a4e2ff}
@media(max-width:750px){button,output{width:98px;font-size:11px;text-align:center;padding:0}button{height:42px}}
#sectors:not([hidden]){display:flex;gap:4px;justify-content:center;flex-basis:100%}
#sectors{flex-wrap:wrap}#sectors button[data-sector]{width:53px;font-size:16px}
#sectors button[data-current]{box-shadow:inset 0 -4px #80e8c0}
#sectors span{display:flex;gap:4px}
</style><canvas width="@WIDTH@" height="@HEIGHT@" aria-label="Спираль. Фазы 16, 512, 1024. Четыре поля и лупа в центре"></canvas>
<nav><output>Кадр @FRAME@</output><button id="auto" aria-pressed="true">Лупа · 5 с</button><button id="next">Дальше →</button>
<button id="lens" aria-pressed="false" aria-keyshortcuts="1" title="Стробоскоп в лупе · 1 Гц">1 · Лупа ϟ</button>
<button id="quarters" aria-pressed="false" aria-keyshortcuts="2" title="Разделить каждую фазу по диагоналям X. Вручную меняет пару. Авто запускает чередование">2 · Четверти ϟ</button>
<button id="full">Во весь экран</button>
<div id="sectors" role="group" aria-label="Выбор треугольников" hidden>
<span><button id="manual" aria-pressed="true" title="Остановить и поменять пару один раз">Вручную</button>
<button id="alternate" aria-pressed="false" title="Чередовать каждые полсекунды или остановить">Авто</button></span>
<span><button aria-label="1 · Верх" data-sector="1" aria-pressed="true">1 ↑</button>
<button aria-label="2 · Право" data-sector="2" aria-pressed="true">2 →</button>
<button aria-label="3 · Низ" data-sector="4" aria-pressed="true">3 ↓</button>
<button aria-label="4 · Лево" data-sector="8" aria-pressed="true">4 ←</button></span>
</div></nav>
<script>
@LENS@
const q=s=>document.querySelector(s),ctx=q('canvas').getContext('2d'),base=new Image(),flipped=document.createElement('canvas');
const {width:w,height:h}=ctx.canvas,scale=w===1080?1:2,aims=targets(scale,scale===1),nav=q('nav');
let at=0,automatic=true,mode='',phase=0,tick,blink,hide;
@SECTOR@
@QUARTERS@
const control=makeQuarterSwitch(paint);
let selected=15,regions,mixed,normal,reverse;
function triangles(){
 if(!regions){
  regions=new Uint8Array(w*h);
  for(const [x,y,cols,rows] of @TILES@){
   for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const p=(y+r*scale)*w+x+c*scale,bit=sector(c,r,cols,rows);
    regions[p]=bit;
    if(scale===2)regions[p+1]=regions[p+w]=regions[p+w+1]=bit;
   }
  }
  const input=flipped.getContext('2d');
  reverse=new Uint32Array(input.getImageData(0,0,w,h).data.buffer);
  input.drawImage(base,0,0);
  mixed=input.getImageData(0,0,w,h);
  normal=new Uint32Array(mixed.data.buffer).slice();
  new Uint32Array(mixed.data.buffer).set(reverse);input.putImageData(mixed,0,0);
 }
 q('#manual').setAttribute('aria-pressed',String(!control.running));
 q('#alternate').setAttribute('aria-pressed',String(control.running));
 const mask=selected&control.pair,pixels=new Uint32Array(mixed.data.buffer);
 for(const b of document.querySelectorAll('[data-sector]'))b.toggleAttribute('data-current',!!(mask&Number(b.dataset.sector)));
 for(let i=0;i<regions.length;i++)pixels[i]=regions[i]&mask?reverse[i]:normal[i];
 ctx.putImageData(mixed,0,0);
}
function paint(){
 if(mode==='quarters')triangles();else ctx.drawImage(base,0,0);
 drawLens(ctx,mode==='quarters'?ctx.canvas:mode==='lens'&&phase?flipped:base,aims[at],scale);
}
function advance(){at=(at+1)%aims.length;paint()}
function timer(){
 clearInterval(tick);if(automatic)tick=setInterval(advance,5000);
 q('#auto').setAttribute('aria-pressed',String(automatic));
}
function controls(){
 nav.classList.remove('hide');clearTimeout(hide);
 hide=setTimeout(()=>{if(!nav.matches(':focus-visible')&&!nav.querySelector(':focus-visible'))nav.classList.add('hide')},4000);
}
function strobe(next){
 clearInterval(blink);control.reset();mode=mode===next?'':next;phase=0;
 q('#sectors').hidden=mode!=='quarters';
 for(const id of ['lens','quarters'])q('#'+id).setAttribute('aria-pressed',String(mode===id));
 paint();
 if(mode==='lens')blink=setInterval(()=>{phase^=1;paint()},500);
}
base.onload=()=>{
 flipped.width=w;flipped.height=h;
 const c=flipped.getContext('2d');c.drawImage(base,0,0);
 const data=c.getImageData(0,0,w,h),p=new Uint32Array(data.data.buffer);
 const swap=new Map();
 for(const [a,b] of [[0xff2a2a2b,0xffffd462],[0xff202021,0xffb68fff],[0xff1d1d1d,0xffffb1cb]]){swap.set(a,b);swap.set(b,a)}
 for(let i=0;i<p.length;i++){
  const pair=i>=w*h/2&&i%w<w/2;
  if(pair){if(p[i]===0xffffd462)p[i]=0xffb68fff;else if(p[i]===0xffb68fff)p[i]=0xffffd462}
  else p[i]=swap.get(p[i])??p[i];
 }
 c.putImageData(data,0,0);
 paint();timer();controls();
 q('#auto').onclick=()=>{automatic=!automatic;timer()};
 q('#next').onclick=()=>{advance();timer()};
 for(const id of ['lens','quarters'])q('#'+id).onclick=()=>strobe(id);
 q('#manual').onclick=control.step;
 q('#alternate').onclick=control.toggle;
 for(const button of q('#sectors').querySelectorAll('[data-sector]'))button.onclick=()=>{
  const bit=Number(button.dataset.sector);selected^=bit;
  button.setAttribute('aria-pressed',String(!!(selected&bit)));paint();
 };
 q('#full').hidden=!document.fullscreenEnabled;
 q('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
 document.addEventListener('visibilitychange',()=>{if(document.hidden)strobe('')});
 for(const type of ['pointermove','pointerdown','keydown','focusin'])document.addEventListener(type,controls);
 document.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.isContentEditable||e.target.closest('input,select,textarea'))return;
  if(e.key==='1'||e.key==='2'||e.key==='Escape')strobe(e.key==='1'?'lens':e.key==='2'?'quarters':'');
 });
};
base.src='data:image/png;base64,@SOURCE@';
</script></html>
