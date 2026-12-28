// Keep one live panel. Its output nodes follow the panel to the second window.
function mountSpiralInfo(view,button){
 'use strict';
 const panel=view.querySelector('#sp-details-panel');
 const handle=panel.firstElementChild,dismiss=handle.lastElementChild,popout=panel.querySelector('[data-popout]');
 let popup=null,doc=null,drag=null;
 function ownsWindow(){
  try{return popup&&!popup.closed&&popup.document===doc}catch{return false}
 }
 function close(){
  const target=ownsWindow()?popup:null;
  popup=doc=drag=null;
  panel.hidden=true;
  if(panel.parentNode!==view)view.append(panel);
  button.setAttribute('aria-pressed','false');
  if(target)target.close();
 }
 popout.onclick=()=>{
  // Native fullscreen must keep all controls inside the fullscreen element.
  if(!document.fullscreenElement){
   try{
    const win=window.open('','_blank','popup,width=540,height=270,resizable=yes,scrollbars=yes');
    if(win){
     popup=win;doc=win.document;
     doc.title='Сведения · Спираль';
     doc.documentElement.lang='ru';
     const style=doc.createElement('link');
     style.rel='stylesheet';style.href=document.getElementById('sp-info-style').href;
     doc.head.append(style);doc.body.className='sp-details-page';
     doc.body.append(panel);
     win.addEventListener('pagehide',()=>{
      if(popup===win){popup=doc=null;close()}
     },{once:true});
     win.addEventListener('keydown',e=>{if(e.key==='Escape'&&popup===win)close()});
    }
   }catch{close();show()}
  }
 };
 function show(){
  panel.hidden=false;
  button.setAttribute('aria-pressed','true');
 }
 button.onclick=()=>panel.hidden?show():close();
 dismiss.onclick=close;
 window.addEventListener('pagehide',close);
 // The in-page window stays available when the browser blocks popups.
 handle.onpointerdown=e=>{
  if(popup||e.button!==0||e.target.closest('button'))return;
  const r=panel.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
  handle.setPointerCapture(e.pointerId);
 };
 handle.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  panel.style.setProperty('--info-x',e.clientX-drag.x+'px');
  panel.style.setProperty('--info-y',e.clientY-drag.y+'px');
 };
 handle.onlostpointercapture=()=>{drag=null};
 return {close,visible:()=>!panel.hidden};
}
