"use strict";
const native="e1f2ec 21627e 086233 050404 ffe900 320804 dc6cff 555057 58dc58 ff4040 7c7cff 37c9ff ff9400";
// Heading, 13 field pigments in the order of the native palette, then 3 dark and 3 light stops.
const themes=[
 ["Исток",native,"103b57 0a172a 02030a","fffadf cdece5 8dbed0"],
 ["Лазурит","fff6de 154272 13acb7 030f24 ffd784 092960 75caff 5781a2 3ce6e4 ff834a 516ee1 bcfafa eeb055","125577 0b2450 030818","fffdf6 cce2ff 8aabc8"],
 ["Киноварь","ffedcf 912634 cb674a 230919 f5c75d 4b1220 ffa980 694251 a67f63 ff5931 f88392 fceaa8 e58f27","913539 481127 140813","fff7e2 f8c4a7 cc7777"],
 ["Нефрит","dffae6 145646 76b75a 021516 ffdf77 103629 8de4c1 46765f bbea5f d59757 0d8c83 a0ffca c1974f","14645b 073531 020f18","fffbe7 cdeeda 7fbfae"],
 ["Янтарь","ffedb5 a56226 d89643 180f11 fffbdb 382320 f2b974 746359 e6cd8c b73426 bf834d ffeb92 ff922f","815028 3b211d 100a0f","fff9e3 f7d299 d58e6e"],
 ["Ирис","f8eaff 53368d 8666cc 110726 ffe0a1 29174b fe84ce 705b98 cfadff fc666d 937aff 8adcf5 ffb369","683684 351948 0b071b","fff4fa e1c7f8 9a95cc"],
 ["Графит","f5f3e9 414654 8696a0 080b13 f2d4a0 232936 b7bccb 595e68 d4dfde d4784e 8897b1 bfd9e1 d7a267","424754 20252c 070a10","fffef8 dcdedc a4b0bb"],
 ["Коралл","ffe5db b93e56 ff8266 230f31 f7da8b 4c1834 f993c5 954872 edbf90 f94955 c3629f 86d9e3 ffab38","993654 451938 160d22","fff2df fbc7d1 d29dc6"],
 ["Полюс","ebffff 257691 48abb9 021c35 dbfffa 092f53 82def6 6b9fb8 89ffdd daefef 49a2fb bbfdf8 7dcedf","1e6384 103254 061022","f5fffb c3f5f7 84b3cf"],
 ["Индиго","ffefc3 353674 7662b1 0c0b2b faba52 191443 ffaf75 565582 8ec6d3 da6663 7069ca a2dcfb f18c42","474584 201f50 080821","fff6cf dacfe7 929cc8"]
];
const directions=["Центр","Слева","Справа","С двух сторон","Сверху","Снизу","Из верхнего угла","Из нижнего угла","По диагонали","От краёв"];
const rgb=code=>[0,2,4].map(i=>parseInt(code.slice(i,i+2),16));
const pack=([r,g,b])=>(0xff000000 | b<<16 | g<<8 | r)>>>0;
const words=s=>s.split(" ").map(hex=>pack(rgb(hex)));
const source=words(native);
function gradient(tones,kind,variant,W=1080,H=2400,levels=2048,region=null){
  const colors=tones.split(" ").map(rgb),lut=new Uint32Array(2049);
  const pivot=.36+variant*.026;
  for(let j=0;j<=2048;j++){
    const u=Math.round(j*levels/2048)/levels,k=Number(u>pivot),s=k?(u-pivot)/(1-pivot):u/pivot;
    const t=s*(.55+.45*s*(3-2*s));
    lut[j]=pack(colors[k].map((v,c)=>Math.round(v+(colors[k+1][c]-v)*t)));
  }
  const {left=0,top=0,width=W,height=H}=region??{};
  const pixels=new Uint32Array(W*H);
  for(let y=0;y<H;y++){
    const v=(top+y+.5)/height,dy=2*v-1;
    for(let x=0;x<W;x++){
      const u=(left+x+.5)/width,dx=2*u-1;
      let t;
      switch(kind){
        case 0:t=Math.sqrt(.45*dx*dx+.72*dy*dy);break;
        case 1:t=Math.sqrt(.96*u*u+.32*dy*dy);break;
        case 2:t=Math.sqrt(.96*(1-u)**2+.32*dy*dy);break;
        case 3:t=Math.sqrt(.82*(1-Math.abs(dx))**2+.19*dy*dy);break;
        case 4:t=v*.93+.08*dx*dx;break;
        case 5:t=(1-v)*.93+.08*dx*dx;break;
        case 6:t=Math.sqrt(.44*u*u+.72*v*v);break;
        case 7:t=Math.sqrt(.44*(1-u)**2+.72*(1-v)**2);break;
        case 8:t=.42*(1-u)+.58*v;break;
        default:t=1-Math.sqrt(.38*dx*dx+.62*dy*dy);
      }
      pixels[y*W+x]=lut[Math.max(0,Math.min(2048,Math.round(t*2048)))];
    }
  }
  return pixels;
}

const recipes=Array.from({length:100},(_,i)=>{
  const variant=(i+4)%10,kind=(Math.floor(i/10)+3*variant)%10;
  const [name,colors,dark,light]=themes[variant],bright=kind%2===1;
  return {name,colors,variant,kind,bright,tones:bright?light:dark,direction:directions[kind]};
});
const library={recipes,directions,source,words,gradient};
if(typeof module==="object")module.exports=library;
else window.XorColors=library;
