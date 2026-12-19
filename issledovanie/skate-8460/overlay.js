// Адрес каждой сетки вычисляется в границах основы. Пустоты не дают бита.
function phaseComparison(host,params,change){
 const source=document.getElementById('base'),layer=document.getElementById('layer');
 const opacity=document.getElementById('opacity'),label=document.getElementById('percent');
 const choices=new Map(),selected=new Set();
 for(const f of [1,2,4,8]){
  const group=document.createElement('optgroup');
  group.label=f===1?'Исходник':f*f+' · 1/'+f;
  for(let id=0;id<f*f;id++){
   const x=id%f,y=Math.floor(id/f),path=[];
   for(let k=1;k<f;k*=2)path.push(1+Number(!!(x&k))+2*Number(!!(y&k)));
   const key=f+'-'+id,name=path.join('·')||'Оригинал';
   choices.set(key,{x,y,f,name});
   group.append(new Option(name,key));
  }
  source.append(group);layer.append(group.cloneNode(true));
 }
 source.value=choices.has(params.get('base'))?params.get('base'):'1-0';
 layer.value='2-0';
 let mode=['xor','and','alpha'].includes(params.get('op'))?params.get('op'):'xor';
 opacity.value=params.get('alpha')??50;
 for(const id of (params.get('layers')??'2-0').split(','))if(choices.has(id)&&id!==source.value)selected.add(id);
 function sync(){
  selected.delete(source.value);
  for(const b of host.querySelectorAll('[data-op]')){
    const on=mode===b.dataset.op;
    b.setAttribute('aria-pressed',on);b.classList.toggle('gz-on',on);
  }
  opacity.parentElement.hidden=mode!=='alpha';
  label.textContent=opacity.value+'%';
  const list=document.getElementById('chosen');list.replaceChildren();
  for(const id of selected){
   const b=document.createElement('button');
   b.className='gz-hx';b.title='Снять слой '+choices.get(id).name;
   const span=document.createElement('span');span.textContent='× '+choices.get(id).name;
   b.append(span);b.onclick=()=>{selected.delete(id);refresh()};list.append(b);
  }
  for(const option of layer.options)option.disabled=option.value===source.value||selected.has(option.value);
  if(layer.selectedOptions[0]?.disabled)layer.value=Array.from(layer.options).find(o=>!o.disabled)?.value||'';
 }
 function refresh(){sync();change()}
 source.onchange=refresh;
 document.getElementById('add').onclick=()=>{if(layer.value)selected.add(layer.value);refresh()};
 document.getElementById('clear').onclick=()=>{selected.clear();refresh()};
 opacity.oninput=refresh;
 for(const b of host.querySelectorAll('[data-op]'))b.onclick=()=>{mode=b.dataset.op;refresh()};
 sync();
 function draw(row,view){
   const {w,h,bits}=row;
   const stack=[source.value,...selected].map(id=>{
     const t=choices.get(id);
     return {...t,W:Math.ceil((w-t.x)/t.f),H:Math.ceil((h-t.y)/t.f)};
   });
   const {canvas,caption}=view,{W,H,name}=stack[0];
   canvas.width=W||1;canvas.height=H||1;
   caption.textContent=name+' · '+W+' × '+H+' · +'+selected.size;
   if(!W||!H)return;
   const ctx=canvas.getContext('2d'),image=ctx.createImageData(W,H),pixels=new Uint32Array(image.data.buffer);
   const a=+opacity.value/100;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     let bit=-1,weight=0,white=0;
     for(const t of stack){
       if(!t.W||!t.H)continue;
       const sx=t.x+t.f*Math.floor((2*x+1)*t.W/(2*W));
       const sy=t.y+t.f*Math.floor((2*y+1)*t.H/(2*H));
       const v=bits[sy*w+sx]-1;
       if(v<0)continue;
       if(mode==='alpha'){
        const opacity=t===stack[0]?1:a;
        weight=weight*(1-opacity)+opacity;white=white*(1-opacity)+v*opacity;
       }else bit=bit<0?v:mode==='and'?bit&v:bit^v;
     }
     if(mode==='alpha'&&weight){
       const r=white/weight;
       pixels[y*W+x]=(Math.round(255*weight)<<24)|(Math.round(126+110*r)<<16)|(Math.round(98+144*r)<<8)|Math.round(33+192*r);
     }else if(bit>=0)pixels[y*W+x]=bit?0xffecf2e1:0xff7e6221;
   }
   ctx.putImageData(image,0,0);
 }
 return {draw,save(q){
   q.set('base',source.value);q.set('layers',[...selected].join(','));q.set('op',mode);q.set('alpha',opacity.value);
 }};
}
