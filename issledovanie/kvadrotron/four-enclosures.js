'use strict';
// The Spiral controls move as one DOM subtree, including when undocked.
// A shadow root isolates their IDs from the Spiral dialog in Kvatroskop.
function mountFourEnclosures({view,toggle,listen,draw}){
 const host=document.createElement('div');
 host.className='fk-areas';
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`
  <link rel="stylesheet" href="spiral-enclosures.css?v=227">
  <style>
   #spiral{position:absolute;inset:0;--rail-left:0px;--rail-right:0px;--rail-bottom:0px;--sp-top:0px}
   #sp-surround{pointer-events:auto}
  </style>
  <div id="spiral"><div id="sp-surround" role="dialog" aria-label="Окружения на всём поле Квадроромба" hidden></div></div>`;
 view.append(host);
 const params=new URLSearchParams(location.search);
 const areas=SpiralEnclosures.mount(root.getElementById('spiral'),model=>{
  // Same binary projection as the sign finder. An absent bit stays -1.
  const {bits,w}=FourSigns.plane(model);
  return {values:bits,width:w,height:w};
 },draw,{
  appName:'Квадроромб',prefix:'four-',dockText:'↙ В Квадроромб',
  positionKey:'kvadrotron:four:enclosures:position',home:[.5,view.clientWidth<900 ? .48 : .14],
  onVisibility(open){
   const url=new URL(location.href);
   if(open)url.searchParams.set('four-areas','1');else url.searchParams.delete('four-areas');
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  },
  notify(open,mask){
   toggle.setAttribute('aria-expanded',String(open));
   toggle.classList.toggle('on',!!mask);
   toggle.title='Окружения по всему полю · '+(['выкл','0 в 1','1 в 0','оба режима'][mask])+' · Перетащите для перемещения';
  }
 });
 areas.load(params);
 if(params.get('four-areas')==='1')areas.show();
 listen(toggle,'click',()=>{if(!toggle.dataset.dragged)areas.toggle()});
 function paint(ctx,model,step){
  const result=areas.single(model,step,({5:'A ⊕ C',10:'B ⊕ D',15:'XOR 4'})[model.xor]||'ИЛИ');
  if(!result?.regions.length)return;
  // Keep the same camera as the bits. Spiral paints in backing pixels
  // from the top-left corner of the visible rectangle, before rotation.
  const m=ctx.getTransform(),u=Math.hypot(m.a,m.b),{width,height}=ctx.canvas;
  if(!u||!width||!height)return;
  const inv=m.inverse(),corners=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>inv.transformPoint({x,y}));
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  const l=Math.min(...xs),t=Math.min(...ys);
  ctx.save();
  ctx.translate(l,t);ctx.scale(1/u,1/u);
  SpiralEnclosures.paint({ctx,u,x:(-model.w/2-l)*u,y:(-model.w/2-t)*u,
   W:(Math.max(...xs)-l)*u,H:(Math.max(...ys)-t)*u},result);
  ctx.restore();
 }
 return {paint,reset:areas.reset,escape:areas.escape,destroy:areas.destroy};
}
