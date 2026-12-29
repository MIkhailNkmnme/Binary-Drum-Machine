// All positions use integer cell centres relative to the centre of the odd square.
(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const blue='#62d4ff',pink='#ff8fb6',gold='#ffdb75',violet='#cbb1ff',grey='#526977';
 const pairColor={'00':grey,'10':blue,'01':pink,'11':gold};
 let rows=['1'];
 for(let y=1;y<512;y++){
  let line='';
  for(let x=0;x<=y;x++)line+=Number(rows[y-1][x-1]||0)^Number(rows[y-1][x]||0);
  rows.push(line);
 }
 const stream=rows.join('');
 function spiral(n,bits=stream,axis="diag",keepSquare=false){
  const {side,capacity,visit}=SpiralLayout.plan(n,keepSquare),r=(side-1)/2;
  const reflect=SpiralAxis.map(side,axis);
  const a=new Int32Array(side*side).fill(-1),b=a.slice(),path=new Int32Array(capacity);
  let x=r,y=r,leg=0,count=0;
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
  while(count<capacity){
   const [dx,dy]=dirs[leg%4];
   for(let j=0;j<1+Math.floor(leg/2)&&count<capacity;j++){
    a[y*side+x]=b[reflect(y*side+x)]=count;
    path[count++]=y*side+x;x+=dx;y+=dy;
   }
   leg++;
  }
  function read(p,s,only=false,placed=n){
   const av=visit(a[p],placed),bv=visit(b[p],placed);
   const i=av<0?-1:(av+(only?0:s))%n;
   const j=bv<0?-1:(bv+n-s)%n;
   return {i,j,u:bits[i],v:bits[j]};
  }
  const point=k=>[path[k%capacity]%side,Math.floor(path[k%capacity]/side)];
  return {a,b,side,r,path,point,read,visit,capacity};
 }
 const small=spiral(25),large=spiral(stream.length);
 function svg(id,w,h,label,body){
  $(id).innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+label+'">'+body+'</svg>';
 }
 function tile(x,y,text,color,number,selected=false,fs=24){
  const ink=[grey,'#1a3346','#203040'].includes(color)?'#f3f7fb':'#051620';
  return '<rect x="'+(x+2)+'" y="'+(y+2)+'" width="56" height="56" fill="'+color+'" data-place="'+number+'" stroke="'+(selected?'white':'none')+'" stroke-width="4"/>'+
    '<text x="'+(x+30)+'" y="'+(y+31)+'" fill="'+ink+'" font-size="'+fs+'" font-weight="bold" text-anchor="middle" dominant-baseline="middle">'+text+'</text>';
 }
 function grid(id,n,label,fn){
  let out='';
  for(let index=0;index<n*n;index++){
   const [text,color,selected]=fn(index);
   out+=tile(index%n*60,Math.floor(index/n)*60,text,color,index,selected);
  }
  svg(id,n*60,n*60,label,out);
 }
 let tri='',chunks='';
 rows.slice(0,7).forEach((line,y)=>{
  const offset=y*(y+1)/2,limit=Math.min(line.length,25-offset);
  for(let x=0;x<line.length;x++){
   tri+=tile((6-y)*30+x*60,y*60,line[x],x>=limit?'#203040':line[x]==='1'?blue:grey,offset+x);
  }
  chunks+='<span>'+line.slice(0,limit)+'</span>';
 });
 $('stream').innerHTML=chunks+'<em>…</em>';
 svg('triangle',420,420,'Ряды 1, 11, 101, 1111, 10001, 110011, 1010101',tri);
 function pathDiagram(id,mirror,diagonal){
  const c=mirror?pink:blue;
  const points=Array.from(small.path,(_,k)=>{
   const [x,y]=small.point(k);
   return mirror?[60*y+30,60*x+30]:[60*x+30,60*y+30];
  });
  let body='<rect width="300" height="300" fill="#0f2030"/>';
  for(let a=60;a<300;a+=60)body+='<path d="M0 '+a+'H300 M'+a+' 0V300" stroke="#274155"/>';
  if(diagonal)body+='<path d="M0 0L300 300" stroke="'+gold+'" stroke-width="2" stroke-dasharray="5 3"/>';
  points.forEach(([x,y],i)=>{
   if(!i)return;
   const [px,py]=points[i-1];
   body+='<g transform="translate('+px+' '+py+') rotate('+(Math.atan2(y-py,x-px)*180/Math.PI)+')">'+
    '<path d="M15 0H43 M36 -5L43 0L36 5" stroke="'+c+'" stroke-width="2" fill="none"/></g>';
  });
  points.forEach(([x,y],i)=>{
   const fill=(!i||diagonal&&i===1)?gold:c;
   body+='<circle cx="'+x+'" cy="'+y+'" r="15" fill="'+fill+'"/><text x="'+x+'" y="'+(y+1)+'" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="bold" fill="#071625">'+i+'</text>';
  });
  svg(id,300,300,'Порядок обхода от 0 до 24 · '+(mirror?'B':'A'),body);
 }
 pathDiagram('path-a',false,false);pathDiagram('mirror-a',false,true);pathDiagram('mirror-b',true,true);
 grid('bits-a',5,'Первые 25 битов на спирали A',p=>{
  const bit=stream[small.a[p]];return [bit,bit==='1'?blue:grey];
 });
 let selected=7;
 const step=$('step'),only=$('only');
 function update(){
  const s=Number(step.value),read=p=>small.read(p,s,only.checked);
  $('n').value=s;
  for(const name of ['a','b','ab','xor']){
   grid('small-'+name,5,'Шаг '+s+' · '+name,p=>{
    const {u,v}=read(p);
    const [text,color]={a:[u,u==='1'?blue:grey],b:[v,v==='1'?pink:grey],ab:[u+v,pairColor[u+v]],
     xor:[Number(u!==v),u!==v?violet:grey]}[name];
    return [text,color,p===selected];
   });
  }
  const {i,j,u,v}=read(selected);
  $('explain').textContent='Клетка ('+(selected%5-2)+', '+(Math.floor(selected/5)-2)+') · Места p = '+small.a[selected]+', q = '+small.b[selected]+
   '. A берёт бит '+i+' ('+u+'), B берёт бит '+j+' ('+v+'). Вместе '+u+v+', XOR = '+(u^v)+'.';
  $('try').href='../kvadrotron/?v=227#spiral/serp/7/25/'+(only.checked?'mirror':'both')+'/'+s;
 }
 for(const div of document.querySelectorAll('.quad h3 + div'))div.onclick=e=>{
  const p=e.target.dataset.place;if(p!==undefined){selected=+p;update()}
 };
 step.oninput=only.onchange=update;
 $('less').onclick=()=>{step.value=(+step.value+24)%25;update()};
 $('more').onclick=()=>{step.value=(+step.value+1)%25;update()};
 update();
 grid('center',3,'Пары A и B у центра на шаге 3505',p=>{
  const {u,v}=large.read((large.r-1+Math.floor(p/3))*large.side+large.r-1+p%3,3505);
  return [u+v,pairColor[u+v],p===4];
 });
 const ctx=$('hero').getContext('2d');
 for(let p=0;p<large.a.length;p++){
  const {u,v}=large.read(p,3505);
  if(u===undefined&&v===undefined)continue;
  const x=p%large.side*2,y=Math.floor(p/large.side)*2;
  if(u===undefined||v===undefined){
   ctx.strokeStyle=u===undefined?pink:blue;
   ctx.strokeRect(x+.5,y+.5,1,1);
  }else{
   ctx.fillStyle=pairColor[u+v];ctx.fillRect(x,y,2,2);
  }
 }
 // The first 25 route positions are exactly the central 5 × 5 square.
 // Use the complete field to show its neighbours and the tracked bit.
 function holeMap(id,at,radius){
  const side=2*radius+1,unit=32,size=side*unit,full=radius===4;
  let drawing='',count=0;
  for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
   const p=(large.r+y)*large.side+large.r+x;
   const {i,u}=large.read(p,at);
   const inside=Math.max(Math.abs(x),Math.abs(y))<=2;
   if(inside&&u==='0')count++;
   const left=(x+radius)*unit,top=(y+radius)*unit;
   drawing+='<rect x="'+left+'" y="'+top+'" width="32" height="32" fill="'+(u==='1'?blue:grey)+'" opacity="'+(inside?1:.55)+'"/>';
   if(!full)continue;
   const cx=left+16,cy=top+16;
   drawing+='<text x="'+cx+'" y="'+(cy+6)+'" font-size="17" font-weight="bold" fill="'+(u==='1'?'#061827':'white')+'" text-anchor="middle">'+u+'</text>';
   if(i===494)drawing+='<circle cx="'+cx+'" cy="'+cy+'" r="13" stroke="'+gold+'" stroke-width="2" fill="none"/>';
  }
  if(full)drawing+='<rect x="64" y="64" width="160" height="160" fill="none" stroke="white" stroke-width="2"/>'+
   '<path d="M128 136v-8h8M152 128h8v8M160 152v8h-8M136 160h-8v-8" fill="none" stroke="#fff" stroke-width="2"/>';
  svg(id,size,size,'Кадр '+at+' · нулей в центре 5 на 5 — '+count,drawing);
  return count;
 }
 const holeStep=$('holes-step'),holePlay=$('holes-play');
 const holeURL=at=>'../kvadrotron/?v=227&wide=a&grid=0&pitch=24#spiral/serp/512/131328/both/'+at;
 let timer=null;
 function pauseHoles(){
  clearInterval(timer);timer=null;
  holePlay.setAttribute('aria-pressed','false');holePlay.firstElementChild.textContent='◀ Назад';
 }
 function showHoles(at){
  holeStep.value=at;
  const count=holeMap('holes-map',at,4);
  $('holes-count').textContent='Кадр '+at+' · Нулей в 5 × 5 — '+count;
  const place=494-at;
  let position='Ноль 494 находится на внешнем витке. На следующем шаге назад он войдёт в центр.';
  if(place>=0){
   const [x,y]=large.point(place);
   position='Ноль 494 · X '+(x-large.r)+', Y '+(y-large.r)+' относительно центра'+(place>=25?' · за рамкой':'')+'.';
  }
  $('holes-position').textContent=position;
  const cells=document.createDocumentFragment();
  for(let k=0;k<25;k++){
   const bit=document.createElement('span');
   bit.textContent=stream[at+k];bit.className=bit.textContent==='1'?'one':'zero';
   if(at+k===494)bit.classList.add('tracked');
   cells.append(bit);
  }
  $('holes-bits').replaceChildren(cells);
  $('holes-open').href=holeURL(at);
  $('holes-open').textContent='Открыть кадр '+at+' в Спирали ↗';
  for(const button of $('holes-stages').children)button.setAttribute('aria-pressed',String(+button.value===at));
  $('holes-prev').disabled=at===465;$('holes-next').disabled=at===495;
  if(at===465)pauseHoles();
 }
 function chooseHole(at){pauseHoles();showHoles(at)}
 for(const at of [494,492,490,488,486]){
  const button=document.createElement('button'),map=document.createElement('span');
  button.type='button';button.value=at;map.id='hole-'+at;
  button.append(map);$('holes-stages').append(button);
  const count=holeMap(map.id,at,2);
  button.append(''+at);button.setAttribute('aria-label','Кадр '+at+' · Нулей '+count);
  button.onclick=()=>chooseHole(at);
 }
 for(const n of [32,64,128,256,512]){
  const at=n*(n-1)/2-2,link=document.createElement('a');
  link.href=holeURL(at);link.textContent=at.toLocaleString('ru-RU');
  $('holes-repeats').append(link);
 }
 holeStep.oninput=()=>chooseHole(+holeStep.value);
 $('holes-prev').onclick=()=>chooseHole(+holeStep.value-1);
 $('holes-next').onclick=()=>chooseHole(+holeStep.value+1);
 $('holes-reset').onclick=()=>chooseHole(494);
 holePlay.onclick=()=>{
  if(timer!==null){pauseHoles();return}
  if(+holeStep.value===465)showHoles(495);
  holePlay.setAttribute('aria-pressed','true');holePlay.firstElementChild.textContent='Ⅱ Пауза';
  timer=setInterval(()=>showHoles(+holeStep.value-1),650);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseHoles()});
 showHoles(494);
 // Same binary scan as the player. Crop only after classifying the full frame.
 const encValues=Int8Array.from(large.a,k=>k<0?-1:Number(stream[(k+1104)%stream.length]));
 const encGrid={values:encValues,width:large.side,height:large.side,scale:1};
 const encColors=['#ffae38','#fb65d2'];
 function enclosureDiagram(id,scan,x0,y0,w,h,unit,cut){
  const marked=new Set(scan.points);
  let image='';
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=(y0+y)*large.side+x0+x,bit=encValues[p];
   const color=marked.has(p)?encColors[bit]:bit?blue:grey;
   const left=x*unit,top=y*unit;
   image+='<rect x="'+left+'" y="'+top+'" width="'+unit+'" height="'+unit+'" fill="'+color+'"/>';
   if(!cut)continue;
   const cx=left+unit/2,cy=top+unit/2;
   image+='<text x="'+cx+'" y="'+(cy+7)+'" font-size="22" font-weight="bold" text-anchor="middle" fill="'+(color===grey?'white':'#041521')+'">'+bit+'</text>';
   if(x===cut[0]&&y===cut[1])image+='<circle cx="'+cx+'" cy="'+cy+'" r="17" fill="none" stroke="white" stroke-width="3"/>';
  }
  svg(id,w*unit,h*unit,'Кадр 1104 · фрагмент A от X '+x0+', Y '+y0,image);
 }
 const encCorner=$('enc-corner'),encRule=$('enc-rule'),encDozen=$('enc-dozen');
 let encBit=0;
 function updateEnclosures(){
  if(!encCorner.validity.valid||encCorner.value==='')return;
  const limit=encCorner.valueAsNumber,exact=encRule.value==='exact',area=encDozen.checked?12:0;
  const result=SpiralEnclosures.scan(encGrid,1<<encBit,limit,area,exact);
  const {full,corner,cells}=result.totals[encBit];
  const [x,y,w,h,cut]=encBit?[275,47,11,5,[10,1]]:[180,220,9,4,[0,0]];
  enclosureDiagram('enc-map',result,x,y,w,h,44,cut);
  $('enc-zero').setAttribute('aria-pressed',String(!encBit));
  $('enc-one').setAttribute('aria-pressed',String(!!encBit));
  $('enc-caption').textContent='A · X '+x+'–'+(x+w-1)+', Y '+y+'–'+(y+h-1)+'. Белое кольцо отмечает внешнюю клетку у прорехи.';
  $('enc-total').textContent='Весь кадр · областей '+(full+corner).toLocaleString('ru-RU')+' · клеток '+cells.toLocaleString('ru-RU');
  $('enc-explain').textContent='Без прорех '+full.toLocaleString('ru-RU')+(limit?', с прорехами '+corner.toLocaleString('ru-RU'):'')+
   '. Здесь '+(encBit?'12 единиц и прореха справа сверху':'12 нулей и прореха слева сверху')+
   ((exact?limit===1:limit>=1)?'. Область выделена целиком.':'. Выбранное условие исключает эту область.');
  $('enc-open').href='../kvadrotron/?v=227&wide=a&grid=0&pitch=24&spot='+(encBit?'280,49':'184,221')+
   '&enclosed='+encBit+(area?'&area=12':'')+'&corner='+limit+(exact?'&rule=exact':'')+'#spiral/serp/512/131328/both/1104';
 }
 $('enc-zero').onclick=()=>{encBit=0;updateEnclosures()};
 $('enc-one').onclick=()=>{encBit=1;updateEnclosures()};
 encCorner.oninput=encRule.onchange=encDozen.onchange=updateEnclosures;
 updateEnclosures();
 enclosureDiagram('enc-strip',SpiralEnclosures.scan(encGrid,1,1,12),143,219,86,6,12);
 mountSpiralConstruction({rows,spiral,large,blue,pink,gold,violet,grey,pairColor});
 mountLargeFields(spiral(28),large,stream.length);
})();
