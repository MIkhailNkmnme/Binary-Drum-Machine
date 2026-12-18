(()=>{
 const {cells,original,names,empty,groups,tiles,centres,split,join}=fivePhases;
 const {colors,roman,source,layout,part,svg,small}=phaseArt;
 const $=id=>document.getElementById(id), initial=split(original);
 const fixed=(body,title)=>svg(360,360,title,body).replaceAll('role="button" tabindex="0"','');
 $('seed').innerHTML=fixed(source(initial),'Исходный ромб');
 $('six').innerHTML=small(initial);
 $('eight').innerHTML=small(initial,true);
 $('slant').innerHTML=fixed(layout(initial,false),'16 ромбов');
 $('flat').innerHTML=fixed(layout(initial,true),'Сетка 4 на 4');
 $('addressesBody').innerHTML=initial.parts.map((values,k)=>{
   const list=k===4?centres.map(i=>names[i]):groups[k].map(i=>'№'+(i+1));
   return '<tr><td style="color:'+colors[k]+'">'+roman[k]+'</td><td>'+(k===4?'Исходные центры':'Большие ромбы')+'</td><td>'+list.slice(0,2).join('　')+'</td><td>'+list.slice(2).join('　')+'</td><td>'+values.slice(0,2).join('')+' / '+values.slice(2).join('')+'</td></tr>';
 }).join('');
 // The four adjacent edge XORs for tile 10. Coordinate units are schematic.
 $('cancelFig').innerHTML=svg(360,360,'Как F участвует в каждом малом ромбе',
   '<path fill="#173b4a" stroke="#77d9d0" stroke-width="2" d="M180 28L332 180 180 332 28 180Z"/>'+
   '<path stroke="#95b9cd" fill="none" d="M104 104H256V256H104ZM104 104L256 256M256 104L104 256"/>'+
   [[180,28,'B 1'],[332,180,'G 1'],[180,332,'J 1'],[28,180,'E 0'],[180,180,'F 0']].map(([x,y,t],i)=>
    '<circle cx="'+x+'" cy="'+y+'" r="25" fill="'+(i===4?colors[4]:'#c4dce5')+'"/><text x="'+x+'" y="'+(y+6)+'" font-size="17" text-anchor="middle" fill="#08141e" font-weight="700">'+t+'</text>').join('')+
   [[180,104,1],[256,180,1],[180,256,1],[104,180,0]].map(([x,y,v])=>'<text x="'+x+'" y="'+(y+9)+'" text-anchor="middle" font-size="27" font-weight="bold" fill="#ffce7b">'+v+'</text>').join(''));
 let bits=original.slice(),pick='s5',lastChanged=[];
 function formula(tile){
   const args=tile.corners.filter(i=>i>=0);
   return args.map(i=>names[i]).join(' ⊕ ')+' = '+args.map(i=>bits[i]).join(' ⊕ ');
 }
 function render(){
   const st=split(bits),decoded=join(st.parts);
   const i=Number(pick.slice(1)),isSource=pick[0]==='s';
   const which=isSource?[i]:tiles[i].corners.filter(v=>v>=0);
   const ids=isSource?tiles.filter(t=>t.corners.includes(i)).map(t=>t.i):[i];
   const extras=isSource&&centres.includes(i);
   const keys=extras?[pick]:ids.map(t=>'t'+t);
   const fig=(title,body,w=360,color='')=>'<figure><h3 style="color:'+color+'">'+title+'</h3>'+svg(w,w,title,body)+'</figure>';
   $('labMaps').innerHTML=fig('Исходник',source(st,which,true))+
     fig('Большие ромбы',layout(st,false,ids,true))+fig('Сетка 4 × 4',layout(st,true,ids,true));
   $('outputs').innerHTML=st.parts.map((_,k)=>fig('Фаза '+roman[k],part(st,k,keys,true),168,colors[k])).join('');
   let route;
   if(isSource){
     const id=names[i]+' = '+bits[i];
     if(extras){
       const j=centres.indexOf(i),num=[6,7,10,11][j];
       route='<strong>'+id+' → V</strong>　'+names[i]+' лежит в центре ромба №'+num+' и сокращается в XOR. В V сохраняем этот бит целиком.';
     }else{
       route='<strong>'+id+'</strong>　Входит в XOR ромбов '+ids.map(k=>'№'+(k+1)+' ('+roman[tiles[k].phase]+')').join(', ')+'.';
     }
   }else{
     const t=tiles[i];
     const desc=t.centre<0?'Центр пуст.':'Центр '+names[t.centre]+' хранится в V.';
     route='<strong>№'+(i+1)+' → '+roman[t.phase]+'</strong>　'+formula(t)+' → '+st.large[i]+'.　'+desc;
   }
   $('route').innerHTML=route;
   $('flip').disabled=!isSource;
   $('flip').textContent=isSource?'Изменить '+names[i]:'Выберите букву';
   $('proof').textContent=lastChanged.length?'Изменились фазы '+lastChanged.join(', ')+'.':'Выделены связанные клетки. Затемнённые биты сохраняют свои значения.';
   $('original').innerHTML=fixed(source(st),'Поле до разборки');
   $('restored').innerHTML=fixed(source({bits:decoded}),'Обратная сборка');
   const errors=decoded.filter((b,k)=>b!==bits[k]).length;
   $('verification').textContent='Восстановлено из пяти фаз. Расхождений '+errors+'.';
   $('formula').textContent='Для текущего рисунка G = '+[st.large[5],decoded[0],decoded[1],decoded[3]].join(' ⊕ ')+' = '+decoded[6]+'. Фаза V вернула '+centres.map(i=>names[i]+' = '+decoded[i]).join(', ')+'.';
   renderLayers(st);
 }
 let slot=0;
 function renderLayers(st){
   const pair=k=>st.parts[k].slice(0,2).join('')+' / '+st.parts[k].slice(2).join('');
   $('pairResult').textContent='E = '+bits[4]+'　G = '+bits[6]+'　 I　'+pair(0)+'　 III　'+pair(2);
   $('levels').innerHTML=st.parts.map((par,k)=>'<figure><h3 style="color:'+colors[k]+'">'+roman[k]+'</h3>'+
     '<div class="plane" style="--tint:'+colors[k]+'">'+par.map((v,j)=>'<button aria-label="Фаза '+roman[k]+', место '+(j+1)+', бит '+v+'" data-slot="'+j+'" aria-pressed="'+(slot===j)+'">'+v+'</button>').join('')+'</div></figure>').join('');
   $('column').textContent='Столбец '+(slot%2+1)+', строка '+(1+(slot>>1))+'. По фазам I–V получаем '+st.parts.map(p=>p[slot]).join(' · ')+'.';
 }
 function select(e){
   const g=e.target.closest('[data-pick]');
   if(!g)return;
   const parent=g.closest('div').id;
   pick=g.dataset.pick;lastChanged=[];render();
   if(e.type==='keydown')$(parent).querySelector('[data-pick="'+pick+'"]')?.focus({preventScroll:true});
 }
 $('lab').addEventListener('click',select);
 $('lab').addEventListener('keydown',e=>{
   if(e.target.closest('[data-pick]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();select(e)}
 });
 $('levels').onclick=e=>{
   const target=e.target.closest('[data-slot]');if(!target)return;
   const index=Array.from($('levels').querySelectorAll('button')).indexOf(target);
   slot=Number(target.dataset.slot);renderLayers(split(bits));
   if(e.detail===0)$('levels').querySelectorAll('button')[index].focus({preventScroll:true});
 };
 function mutate(update){
   const before=split(bits);update();const after=split(bits);
   lastChanged=roman.filter((name,k)=>before.parts[k].join('')!==after.parts[k].join(''));
   render();
 }
 $('flip').onclick=()=>{if(pick[0]==='s')mutate(()=>{bits[Number(pick.slice(1))]^=1})};
 $('next').onclick=()=>mutate(()=>{
   const num=(parseInt(centres.map(i=>bits[i]).join(''),2)+1)%16;
   centres.forEach((i,j)=>{bits[i]=(num>>(3-j))&1});
   pick='s'+centres[3];
 });
 $('reset').onclick=()=>{bits=original.slice();lastChanged=[];pick='s5';slot=0;render()};
 for(const i of [4,6])$('compare'+names[i]).onclick=()=>{
   bits=original.slice();mutate(()=>{bits[i]^=1;pick='s'+i});
 };
 $('again').onclick=()=>$('reset').click();
 render();
 $('verify').onclick=async()=>{
   const button=$('verify'),report=$('report'),keys=new Map(),all=new Set(),fine=new Set();
   button.disabled=true;let errors=0;
   try{
     for(let b=0;b<8192;b++){
       if(b%512===0){
         report.textContent='Проверено '+b+' из 8 192';
         await new Promise(done=>setTimeout(done,0));
       }
       const input=cells.map((c,j)=>(b>>j)&1),state=split(input),out=join(state.parts);
       const id=state.large.join('');
       keys.set(id,(keys.get(id)||0)+1);
       all.add(id+state.parts[4].join(''));fine.add(state.small.join(''));
       if(out.some((v,i)=>v!==input[i]))errors++;
     }
     if(keys.size!==512||[...keys.values()].some(n=>n!==16)||all.size!==8192||fine.size!==8192||errors)throw Error('результаты не совпали с таблицей');
     report.textContent='Проверено 8 192. Без V — 512 записей. С V — 8 192. Расхождений 0.';
   }catch(e){report.textContent='Проверка прервана. '+e.message}finally{button.disabled=false}
 };
})();
