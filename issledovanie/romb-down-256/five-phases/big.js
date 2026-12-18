// Coordinates are integer indices. The axes u,v point down-right and down-left.
// Raw 512^2 diamonds are XY grid edges. Padding only changes where 2x2 groups start.
const largeTest=(()=>{
 function rawEdges(input,n){
   const width=n+1,dst=new Uint8Array(width*width);
   for(let v=0;v<width;v++)for(let u=0;u<width;u++){
     // Doubled coordinates of the midpoint of an edge of the original grid.
     const xx=u-v+n-1,yy=u+v-1;
     const x=xx>>1,y=yy>>1;
     const a=input[y*n+x],b=input[(y+(yy&1))*n+x+(xx&1)];
     // -1 and n are outside. Only the four tips reach them.
     const aBit=x>=0&&y>=0&&a===1,bBit=x+(xx&1)<n&&y+(yy&1)<n&&b===1;
     dst[v*width+u]=Number(aBit!==bBit);
   }
   return dst;
 }
 function separate(data,w){
   if(w%2)throw Error('Нечётная сторона');
   const s=w/2,parts=Array.from({length:4},()=>new Uint8Array(s*s));
   for(let y=0;y<w;y++)for(let x=0;x<w;x++){
     const k=((x-s+1)&1)+2*((y-s+1)&1);
     parts[k][(y>>1)*s+(x>>1)]=data[y*w+x];
   }
   return parts;
 }
 function merge(parts,w){
   const out=new Uint8Array(w*w),s=w/2;
   parts.forEach((a,k)=>{
     const dx=(s-1+(k&1))&1,dy=(s-1+(k>>1))&1;
     for(let v=0;v<s;v++)for(let u=0;u<s;u++)out[(2*v+dy)*w+2*u+dx]=a[v*s+u];
   });
   return out;
 }
 function encode(input,n,raw,pad){
   const r=(n-1)/2,m=n+1,w=m/2+pad,side=m/2-pad;
   const large=new Uint8Array(w*w),V=new Uint8Array(side*side);
   for(let j=0;j<m;j++)for(let i=0;i<m;i++)
     large[((j+pad)>>1)*w+((i+pad)>>1)]^=raw[j*m+i];
   for(let j=0;j<side;j++)for(let i=0;i<side;i++){
     const x=r+i-j,y=i+j+pad;
     V[j*side+i]=input[y*n+x];
   }
   const layers=w%2?null:separate(large,w);
   return {w,side,large,V,layers};
 }
 // XOR on the four vertices is a 2D difference. Its prefix XOR gives the vertex grid.
 function decode(n,pad,large,V){
   const r=(n-1)/2,w=r+1+pad,side=r+1-pad;
   const dst=new Uint8Array(n*n).fill(2),sums=new Uint8Array(w);
   for(let j=0;j<w;j++){
     let row=0;
     for(let i=0;i<w;i++){
       row^=large[j*w+i];sums[i]^=row;
       if(i===w-1||j===w-1){
         if(sums[i])throw Error('Нарушена чётность внешней границы');
       }else dst[(i+j+1-pad)*n+r+i-j]=sums[i];
     }
   }
   for(let j=0;j<side;j++)for(let i=0;i<side;i++)dst[(i+j+pad)*n+r+i-j]=V[j*side+i];
   return dst;
 }
 function run(input,n){
   const raw=rawEdges(input,n);
   const cases=[1,0].map(pad=>{
     const trial=encode(input,n,raw,pad),{w,side,large,V,layers}=trial;
     const eight=layers&&separate(V,side);
     const rebuilt=decode(n,pad,layers?merge(layers,w):large,eight?merge(eight,side):V);
     let errors=0;
     for(let i=0;i<input.length;i++)errors+=Number(input[i]!==rebuilt[i]);
     return {...trial,pad,errors,eight,rebuilt};
   });
   return {raw,cases};
 }
 async function readShot(number){
   const frame=767+511*number;
   const url='../n512/shots/romb-'+String(number).padStart(5,'0')+'-f'+frame+'.png';
   const img=new Image();img.src=url;await img.decode();
   const n=511;
   if(img.width!==n||img.height!==n)throw Error('Размер снимка');
   const c=document.createElement('canvas');c.width=c.height=n;
   const g=c.getContext('2d');g.drawImage(img,0,0);
   const rgba=g.getImageData(0,0,n,n).data;
   const input=new Uint8Array(n*n);
   for(let i=0;i<input.length;i++){
     const inside=Math.abs(i%n-255)+Math.abs(Math.floor(i/n)-255)<=255;
     if(inside!==!!rgba[i*4+3])throw Error('Граница снимка');
     input[i]=inside?Number((rgba[4*i]|rgba[4*i+1]|rgba[4*i+2])>=128):2;
   }
   return {number,frame,input,url};
 }
 return {run,readShot,separate,merge,decode};
})();
if(typeof module==='object')module.exports=largeTest;
if(typeof document!=='undefined'){
 const $=s=>document.getElementById(s);
 let ticket=0,number=6;
 function panel(title,data,n,hex,id){
   const c=document.createElement('canvas');c.width=c.height=n;
   const ctx=c.getContext('2d'),frame=ctx.createImageData(n,n);
   const rgb=hex.match(/../g).map(h=>parseInt(h,16));
   let count=0;
   for(let j=0;j<data.length;j++){
     const bit=data[j];
     if(bit===2)continue;
     const offset=4*j;
     frame.data[offset]=bit?rgb[0]:20;
     frame.data[offset+1]=bit?rgb[1]:43;
     frame.data[offset+2]=bit?rgb[2]:56;
     frame.data[offset+3]=255;
     count+=bit;
   }
   ctx.putImageData(frame,0,0);
   const fig=document.createElement('figure'),a=document.createElement('a'),cap=document.createElement('figcaption');
   a.textContent=title+' · '+n+' × '+n;
   c.setAttribute('aria-label',title);
   a.append(c);
   a.download='shot-'+number+'-'+id+'.png';a.href=c.toDataURL();
   cap.textContent='Единиц '+count.toLocaleString('ru-RU');
   fig.append(a,cap);
   return fig;
 }
 async function show(k){
   if(!Number.isInteger(k)||k<1||k>256){$('shot511').value=number;return}
   number=k;
   const id=++ticket,out=$('result511');
   delete out.dataset.shot;$('mirror511').textContent='';
   $('shot511').value=k;$('prev511').disabled=k===1;$('next511').disabled=k===256;
   out.textContent='Загружаем снимок '+k+'…';
   try{
     const {input,frame,url}=await largeTest.readShot(k);
     if(id!==ticket)return;
     const {raw,cases:[pad,bare]}=largeTest.run(input,511);
     $('raw511').href=url;
     $('base511').replaceChildren(panel('Исходные биты',input,511,'87e0d8','original'),panel('Малые ромбы',raw,512,'87e0d8','small'));
     $('frame511').replaceChildren(panel('XOR',pad.large,257,'80dcd0','large'),panel('Центры',pad.V,255,'c5a1ff','centres'));
     const roman=['I','II','III','IV'],hues=['75dfd2','a6c2ff','e99dbe','ffcf7b'];
     $('plain511').replaceChildren(...[...bare.layers,...bare.eight].map((bits,i)=>
       panel((i<4?'XOR ':'Центры ')+roman[i%4],bits,128,hues[i%4],'layer-'+(i+1))));
     out.textContent='Снимок '+k+' · кадр '+frame.toLocaleString('ru-RU')+' · расхождений с рамкой '+pad.errors+', без рамки '+bare.errors;
     const compare=parts=>parts[1].reduce((sum,v,i)=>sum+Number(v!==parts[2][(i%128)*128+(i>>7)]),0);
     $('mirror511').textContent='Снимок № '+k+'. После отражения II на III различаются '+compare(bare.layers)+' из 16 384 битов XOR и '+compare(bare.eight)+' из 16 384 битов центров.';
     out.dataset.shot=k;
   }catch(err){
     if(id!==ticket)return;
     out.textContent='Не удалось загрузить снимок '+k+'. Попробуйте выбрать его снова.';
     for(const key of ['base511','frame511','plain511'])$(key).replaceChildren();
     $('raw511').removeAttribute('href');
   }
 }
 $('prev511').onclick=()=>show(number-1);
 $('next511').onclick=()=>show(number+1);
 $('shot511').onchange=e=>show(e.target.valueAsNumber);
 $('shot511').onkeydown=e=>{if(e.key==='Enter')show(e.target.valueAsNumber)};
 show(6);
}
