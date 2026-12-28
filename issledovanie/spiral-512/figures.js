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
 function spiral(n){
  const r=Math.ceil((Math.sqrt(n)-1)/2),side=2*r+1;
  const a=new Int32Array(side*side).fill(-1),b=a.slice(),path=[];
  let x=r,y=r,leg=0;
  const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
  while(path.length<n){
   const [dx,dy]=dirs[leg%4];
   for(let j=0;j<1+Math.floor(leg/2)&&path.length<n;j++){
    a[y*side+x]=b[x*side+y]=path.length;
    path.push([x,y]);x+=dx;y+=dy;
   }
   leg++;
  }
  function read(p,s,only=false){
   const i=a[p]<0?-1:(a[p]+(only?0:s))%n;
   const j=b[p]<0?-1:(b[p]+n-s)%n;
   return {i,j,u:stream[i],v:stream[j]};
  }
  return {a,b,side,r,path,read};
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
  const points=small.path.map(([x,y])=>mirror?[60*y+30,60*x+30]:[60*x+30,60*y+30]);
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
  $('try').href='../kvadrotron/?v=211#spiral/serp/7/25/'+(only.checked?'mirror':'both')+'/'+s;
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
})();
