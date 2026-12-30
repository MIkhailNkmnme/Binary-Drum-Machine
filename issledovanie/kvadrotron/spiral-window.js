// Move the live controls, leaving workers, playback and state in the opener.
'use strict';
// Let the open picker handle Escape before the panel or its host window.
function spiralPickerOpen(target){
 return CSS.supports('selector(select:open)')&&!!target.closest?.('#sp-find select:open');
}
function mountSpiralWindow(panel,{title,bodyId,styles,before,after,blocked,appName='Спираль'}){
 const slot=document.createComment(appName+' · '+title);
 panel.before(slot);
 let popup=null,doc=null,watch=null;
 function owns(){
  try{return popup&&!popup.closed&&popup.document===doc}catch{return false}
 }
 function dock(close=true){
  if(!popup)return;
  const win=close&&owns()?popup:null;
  clearInterval(watch);
  before?.();
  popup=doc=null;
  slot.after(panel);
  after(null);
  if(win)win.close();
 }
 function focus(){
  if(owns()){popup.focus();return true}
  if(popup)dock(false);
  return false;
 }
 function open(width,height){
  if(focus())return;
  try{
   popup=window.open('','_blank','popup,resizable=yes,scrollbars=yes,width='+width+',height='+height);
   if(!popup){blocked();return}
   const win=popup;
   doc=win.document;doc.title=title+' · '+appName;doc.documentElement.lang='ru';
   doc.body.id=bodyId;doc.body.className='sp-window';
   const meta=doc.createElement('meta');
   meta.name='viewport';meta.content='width=device-width, initial-scale=1';
   doc.head.append(meta);
   const stylesRoot=panel.getRootNode()===document?document.head:panel.getRootNode();
   for(const source of stylesRoot.querySelectorAll('link[rel="stylesheet"]')){
    const name=new URL(source.href).pathname.split('/').pop();
    if(!styles.includes(name))continue;
    try{
     const style=doc.createElement('style');
     style.textContent=Array.from(source.sheet.cssRules,r=>r.cssText).join('\n');
     doc.head.append(style);
    }catch{
     const link=doc.createElement('link');
     link.rel='stylesheet';link.href=source.href;doc.head.append(link);
    }
   }
   before?.();
   doc.body.append(panel);
   win.addEventListener('pagehide',()=>{if(popup===win)dock(false)},{once:true});
   win.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.defaultPrevented&&popup===win&&!spiralPickerOpen(e.target)){e.preventDefault();dock()}
   });
   watch=setInterval(()=>{if(!owns())dock(false)},1000);
   after(win);
  }catch{
   dock();blocked();
  }
 }
 const leave=()=>dock();
 window.addEventListener('pagehide',leave);
 return {open,focus,dock,active:()=>!!popup,destroy(){dock();window.removeEventListener('pagehide',leave)}};
}