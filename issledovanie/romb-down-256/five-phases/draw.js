const phaseArt=(()=>{
 const {names,tiles,cells,centres,groups,empty}=fivePhases;
 const colors=['#75dfd2','#a6c2ff','#e99dbe','#ffcf7b','#c5a1ff'];
 const roman=['I','II','III','IV','V'];
 const ink='#091721',foreground='#e7f3f8';
 const rect=(x,y,w,h,fill,stroke='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
 const text=(x,y,v,size,color=foreground,weight=650)=>'<text text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'">'+v+'</text>';
 const path=(d,color,width=1)=>'<path d="'+d+'" stroke="'+color+'" stroke-width="'+width+'" fill="none"/>';
 const diamond=(x,y,r,fill,stroke=ink,w=2)=>'<path d="M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z" stroke="'+stroke+'" stroke-width="'+w+'" fill="'+fill+'"/>';
 const move=(x,y,k,body)=>'<g transform="translate('+x+' '+y+') scale('+k+')">'+body+'</g>';
 const svg=(w,h,title,body)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" font-family="Segoe UI,Arial,sans-serif" role="group" aria-label="'+title+'"><title>'+title+'</title>'+body+'</svg>';
 const hit=(key,desc,body,active,dim)=>'<g data-pick="'+key+'" role="button" tabindex="0" aria-label="'+desc+'" opacity="'+(dim?0.3:1)+'"><title>'+desc+'</title>'+body+'</g>';
 const box=(x,y,s,v,id,fill,on)=>rect(x+1,y+1,s-2,s-2,fill,on?'white':ink,on?4:1)+
   text(x+s/2,y+s*.36,id,s*.25,ink)+text(x+s/2,y+s*.82,v,s*.46,ink,750);
 function source(state,focus=[],activated=false){
   return cells.map(({x,y,name},i)=>{
     const on=focus.includes(i), v=state.bits[i];
     const paint=centres.includes(i)?colors[4]:'#c4dce5';
     return hit('s'+i,'Исходный бит '+name+' = '+v,box(10+68*x,10+68*y,68,v,name,paint,on),on,activated&&!on);
   }).join('');
 }
 function layout(state,square,focus=[],activated=false){
   return tiles.map(({i,u,v,x,y,phase})=>{
     const col=colors[phase],value=state.large[i],on=focus.includes(i);
     const X=180+(x-2)*44,Y=180+(y-2)*44;
     const glyph=square?box(12+84*u,12+84*v,84,value,'№'+(i+1),col,on):
       diamond(X,Y,44,col,on?'#fff':ink,on?4:2)+text(X,Y-6,'№'+(i+1),15,ink)+text(X,Y+20,value,26,ink,750);
     return hit('t'+i,'Ромб '+(i+1)+', фаза '+roman[phase]+', бит '+value,glyph,on,activated&&!on);
   }).join('');
 }
 function part(state,k,chosen=[],activated=false){
   return state.parts[k].map((v,j)=>{
     const extra=k===4,i=(extra?centres:groups[k])[j],ref=extra?names[i]:'№'+(i+1);
     const key=(extra?'s':'t')+i,on=chosen.includes(key);
     const glyph=box(2+(j%2)*82,2+(j>>1)*82,82,v,ref,colors[k],on);
     return hit(key,'Фаза '+roman[k]+', '+ref+' = '+v,glyph,on,activated&&!on);
   }).join('');
 }
 function map(state){
   let body=rect(0,0,1260,824,'#08141e');
   body+=text(630,48,'От 13 исходных битов к пяти фазам',36,foreground,720);
   const titles=['Исходные клетки','16 больших ромбов','Те же ромбы в сетке 4 × 4'];
   titles.forEach((s,k)=>{body+=text(218+412*k,100,s,23,'#c2d8e0')});
   body+=move(38,119,1,source(state))+move(450,119,1,layout(state,false))+move(862,119,1,layout(state,true));
   body+=text(424,308,'→',34,'#80a3b4')+text(836,308,'→',34,'#80a3b4');
   body+=path('M36 501H1224','#32515e');
   for(let k=0;k<5;k++){
     const x=150+240*k;
     body+=text(x,545,'Фаза '+roman[k],25,colors[k])+move(x-91,561,182/168,part(state,k));
   }
   body+=text(630,792,'Номер ведёт к большому ромбу, буква — к исходной клетке. Крупная цифра показывает значение бита.',20,'#c4dce5',500);
   return svg(1260,824,'Карта пяти фаз ромба из 13 битов',body.replace(/ role="button" tabindex="0"/g,''));
 }
 function small(state,padded=false){
   let body='';
   for(let j=0;j<8;j++)for(let i=0;i<8;i++){
     const v=state.small[j*8+i],a=v===empty;
     if(a&&!padded)continue;
     const x=20+52*i,y=20+52*j;
     body+=rect(x+1,y+1,50,50,a?'#0c1d28':v?'#74ded1':'#244455',a?'#2d4957':'none');
     body+=text(x+26,y+34,v,23,a?'#668495':v?ink:foreground);
   }
   if(padded){
     for(const {u,v,phase} of tiles)body+=rect(20+104*u,20+104*v,104,104,'none',colors[phase],3);
   }
   return svg(456,456,padded?'16 групп по четыре места':'36 малых ромбов',body);
 }
 return {colors,roman,source,layout,part,svg,map,small};
})();
