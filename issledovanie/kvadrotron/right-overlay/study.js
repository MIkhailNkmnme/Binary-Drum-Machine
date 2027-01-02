(()=>{
 'use strict';
 const {W,H,N,origin,build}=RightOverlay;
 const el=id=>document.getElementById(id);
 const url=new URL(location.href),params=url.searchParams;
 const buttons=[...document.querySelectorAll('[data-view]')];
 let mode=buttons.find(b=>b.dataset.view===params.get('view'))?.dataset.view||'both';
 let inv=params.get('invert')==='1',wide=params.get('wide')==='1';
 const dark='#081723',zero='#193344',sky='#62d4ff',rose='#ff809f',gold='#ffdc71';
 const number=n=>n.toLocaleString('ru-RU');
 function draw(id,start,color){
  const c=el(id),g=c.getContext('2d');
  c.width=W-start;c.height=H;
  for(let y=0;y<H;y++)for(let x=start;x<W;x++){
   g.fillStyle=color(y*W+x,x,y);g.fillRect(x-start,y,1,1);
  }
 }
 function render(){
  const {top,bottom,layer,counts}=build(inv),[zz,added,upper,common]=counts;
  const start=wide?0:origin;
  draw('top',start,i=>top[i]?sky:zero);
  draw('piece',start,(i,x,y)=>x<W-2*(y+1)?bottom[i]?'#465e6d':dark:bottom[i]?rose:'#452438');
  draw('rotated',start,i=>layer[i]<0?dark:layer[i]?rose:'#452438');
  draw('result',start,i=>{
   const a=top[i],b=layer[i];
   if(mode==='meet')return a&&b===1?gold:dark;
   if(mode==='xor')return b<0?dark:a===b?zero:a?sky:rose;
   if(mode==='turn')return b<0?dark:b?rose:'#452438';
   if(mode==='top'||b<0)return a?sky:zero;
   return b?a?gold:rose:a?sky:'#283546';
  });
  el('turn').textContent='03　Поворот на 180°'+(inv?' и 0↔1':'');
  el('common').textContent='Общие единицы · '+number(common);
  el('summary').textContent='Единиц после поворота'+(inv?' и инверсии':'')+' — '+number(added+common)+'. Из них '+number(common)+' совпадают с единицами сверху, '+number(added)+' попадают на нули.';
  el('finding').hidden=inv;
  el('counts').textContent='В треугольнике 16 512 клеток. Совпали '+number(zz)+' пар нулей и '+number(common)+' пар единиц. Различаются '+number(added+upper)+' пар битов.';
  for(const b of buttons)b.setAttribute('aria-pressed',String(mode===b.dataset.view));
  el('inv').setAttribute('aria-pressed',String(inv));el('all').setAttribute('aria-pressed',String(wide));
 }
 function change(){
  for(const [key,v] of [['view',mode==='both'?'':mode],['invert',inv?'1':''],['wide',wide?'1':'']]){
   if(v)params.set(key,v);else params.delete(key);
  }
  history.replaceState(history.state,'',url);render();
 }
 for(const b of buttons)b.onclick=()=>{mode=b.dataset.view;change()};
 el('inv').onclick=()=>{inv=!inv;change()};
 el('all').onclick=()=>{wide=!wide;change()};
 render();
})();
