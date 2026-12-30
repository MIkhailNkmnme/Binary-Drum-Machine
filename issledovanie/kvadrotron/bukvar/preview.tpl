<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Букварь Битполя · Кадр @FRAME@</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1721;color:#def4ff;font:14px system-ui}canvas{width:100vw;height:100dvh;object-fit:contain;display:block}
nav{position:fixed;inset:auto 0 0;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px;padding:6px 4px calc(6px + env(safe-area-inset-bottom));background:#091620f2}
nav.hide{opacity:0;pointer-events:none}button{width:116px;height:36px;border:1px solid #446577;border-radius:0;color:inherit;background:#102637;font:600 12px system-ui;cursor:pointer;touch-action:manipulation}
button[aria-pressed=true]{border:2px solid #80e8c0;color:#80e8c0}button:focus-visible,button:hover{border-color:#a9ecff}output{padding:0 8px;color:#a4e2ff}
@media(max-width:750px){button,output{width:98px;font-size:11px;text-align:center;padding:0}button{height:42px}}
</style><canvas width="@WIDTH@" height="@HEIGHT@" aria-label="Спираль. Фазы 16, 512, 1024. Четыре поля и лупа в центре"></canvas>
<nav><output>Кадр @FRAME@</output><button id="auto" aria-pressed="true">Авто · 5 с</button><button id="next">Дальше →</button>
<button id="lens" aria-pressed="false" aria-keyshortcuts="1" title="Стробоскоп в лупе · 1 Гц">1 · Лупа ϟ</button>
<button id="quarters" aria-pressed="false" aria-keyshortcuts="2" title="Стробоскоп по четвертям по часовой стрелке">2 · Четверти ϟ</button>
<button id="full">Во весь экран</button></nav>
<script>
@LENS@
const q=s=>document.querySelector(s),ctx=q('canvas').getContext('2d'),base=new Image(),flipped=document.createElement('canvas');
const {width:w,height:h}=ctx.canvas,scale=w===1080?1:2,aims=targets(scale,scale===1),nav=q('nav');
let at=0,automatic=true,mode='',phase=0,tick,blink,hide;
function paint(){
 ctx.drawImage(base,0,0);
 if(mode==='quarters'){
  const x=[0,w/2,w/2,0][phase],y=phase<2?0:h/2;
  ctx.drawImage(flipped,x,y,w/2,h/2,x,y,w/2,h/2);
 }
 drawLens(ctx,mode==='lens'&&phase?flipped:base,aims[at],scale);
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
 clearInterval(blink);mode=mode===next?'':next;phase=0;
 for(const id of ['lens','quarters'])q('#'+id).setAttribute('aria-pressed',String(mode===id));
 paint();
 if(mode)blink=setInterval(()=>{phase=(phase+1)%(mode==='lens'?2:4);paint()},500);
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
