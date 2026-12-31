'use strict';
// Кнопки меняют размер по списку, колесо над числом — по одному ряду.
function rowStepper(input,prev,next,change){
  const sizes=[32,64,256,512,1024];
  function target(sign,one){
    const max=+input.max,min=+input.min,value=+input.value;
    if(one||max<32)return Math.min(max,Math.max(min,value+sign));
    const choices=sizes.filter(x=>x<=max);
    return (sign>0?choices.find(x=>x>value):choices.findLast(x=>x<value))??value;
  }
  function sync(){
    for(const [control,sign] of [[prev,-1],[next,1]]){
      const value=target(sign,false);
      control.disabled=input.disabled||value===+input.value;
      control.title=(sign===1?'Увеличить':'Уменьшить')+(control.disabled?'':' до '+value);
    }
  }
  function move(sign,one=false){
    if(input.disabled)return;
    const value=target(sign,one);
    if(value!==+input.value){
      input.value=value;
      change();
    }
    sync();
  }
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);
  input.addEventListener('wheel',e=>{
    if(e.ctrlKey||!e.deltaY||input.disabled)return;
    e.preventDefault();move(-Math.sign(e.deltaY),true);
  },{passive:false});
  input.addEventListener('keydown',e=>{
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault();move(e.key==='ArrowUp'?1:-1);
    }
  });
  input.addEventListener('input',sync);
  input.title='Стрелки · 32, 64, 256, 512, 1024. Колесо · по одному ряду.';
  sync();
  return sync;
}
