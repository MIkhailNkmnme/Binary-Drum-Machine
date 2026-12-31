// Координаты поля от −r до +r, (0,0) — центр. Ряды источника от 1.
const SpiralBoards = (() => {
 'use strict';
 const node=typeof module!=='undefined' && module.exports;
 const path=node?require('../kvadrotron/spiral-sources.js'):KvSearchSource;
 const axis=node?require('../kvadrotron/spiral-axis.js'):SpiralAxis;
 const layout=node?require('../kvadrotron/spiral-layout.js'):SpiralLayout;
 function build(rows,take,reflection='diag'){
   const text=rows.join('');
   if(!text.length||rows.some(s=>!/^[01]+$/.test(s)))throw Error('В строках нужны биты 0 и 1.');
   const count=Math.min(take||text.length,text.length);
   if(!Number.isSafeInteger(count)||count<1)throw Error('Проверьте число битов.');
   const {side}=layout.plan(count),radius=(side-1)/2;
   const positions=path.squarePath(side),reflect=axis.map(side,reflection);
   const row=new Uint32Array(count),bits=new Uint8Array(count);
   let start=0;
   for(let i=0;i<rows.length&&start<count;i++){
     row.fill(i+1,start,start+rows[i].length);
     start+=rows[i].length;
   }
   const size=side*side,slotA=new Int32Array(size).fill(-1),slotB=slotA.slice();
   const field=new Uint8Array(size);
   for(let i=0;i<count;i++){
     bits[i]=Number(text[i]);
     slotA[positions[i]]=i;
     slotB[reflect(positions[i])]=i;
   }
   // side нечётна, поэтому чётность линейного индекса равна (X+Y) mod 2.
   for(let p=0;p<size;p++)field[p]=p&1;
   const a=new Int32Array(size),b=new Int32Array(size),type=new Int8Array(size);
   const visible=new Uint8Array(size);
   function frame(step,{both=true,layers=15,pairs=15,fields=3}={}){
     const groups=[0,0,0,0],xor=[0,0],single=[0,0],shown=[0,0,0,0];
     const shift=(step%count+count)%count;
     for(let p=0;p<size;p++){
       const i=a[p]=slotA[p]<0?-1:(slotA[p]+(both?shift:0))%count;
       const j=b[p]=slotB[p]<0?-1:(slotB[p]+count-shift)%count;
       const x=i<0?-1:(row[i]-1)&1,y=j<0?-1:(row[j]-1)&1;
       const g=type[p]=(x<0||y<0)?-1:2*x+y;
       visible[p]=0;
       if(!(fields&(1<<field[p])))continue;
       if(g>=0){
         groups[g]++;
         if(!(pairs&(1<<g)))continue;
       }else if(pairs!==15)continue;
       const mask=visible[p]=(x>=0&&(layers&(1<<x))?1:0)|(y>=0&&(layers&(4<<y))?2:0);
       if(mask===3){shown[g]++;xor[bits[i]^bits[j]]++}
       else if(mask)single[mask-1]++;
     }
     return {groups,shown,xor,single};
   }
   return {count,side,radius,field,row,bits,a,b,type,visible,frame};
 }
 return {build};
})();
if(typeof module!=='undefined')module.exports=SpiralBoards;
