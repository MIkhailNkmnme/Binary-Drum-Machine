// The upper window starts 511 rows before row zero of the exported trail.
(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const first=Number(document.body.dataset.firstFrame),side=511,period=131068;
  const canvas=el('tickImage'),ctx=canvas.getContext('2d');
  const image=ctx.createImageData(side,side),pixels=new Uint32Array(image.data.buffer);
  const row=new Uint8Array(side+2),format=new Intl.NumberFormat('ru-RU');
  const num=n=>format.format(n), delta=n=>(n<0?'−':'+')+num(Math.abs(n));
  const input=el('tickIndex'),play=el('tickPlay'),speed=el('tickSpeed');
  const cycle=n=>(n+period)%period;
  const valid=n=>Number.isInteger(n)&&n>=0&&n<period;
  const requested=Number(new URLSearchParams(location.search).get('tick')??3066);
  let tick=valid(requested)?requested:3066, timer=0, bytes, colors, lastHint='';
  const controls=Array.from(document.querySelectorAll('#ticks .tick-panel button'));
  for(const button of controls)button.classList.add('gz-hx');
  function enable(ready){
    for(const control of [...controls,input,speed,...bits])control.disabled=!ready;
  }
  function fail(){
    el('tickLoading').hidden=false;
    el('tickLoading').textContent='Не удалось прочитать след. Обновите страницу или откройте ленту снимков ниже.';
    enable(false);
  }
  function paint(){
    // Reconstruct a full row before applying the diamond mask. The two
    // neighbours used for colour may be outside the visible diamond.
    for(let y=0;y<side;y++){
      const base=cycle(tick-side+y)*32;
      for(let x=0;x<256;x++){
        const bit=(bytes[base+(x>>3)]>>(7-(x&7)))&1;
        row[x+1]=row[side-x]=bit;
      }
      const cut=Math.abs(y-255);
      for(let i=cut+1;i<=side-cut;i++){
        pixels[y*side+i-1]=colors[row[i] ? 1+row[i-1]+row[i+1] : 0];
      }
    }
    ctx.putImageData(image,0,0);
  }
  function hint(text=lastHint){el('tickHint').textContent=text}
  function render(value,move=null,flip=-1){
    tick=value;
    paint();
    const frame=first+tick;
    canvas.setAttribute('aria-label','Ромб верхнего окна, кадр '+frame);
    input.value=tick;
    el('tickShot').textContent=tick&&tick%side===0?'Снимок № '+tick/side:'Верхнее окно';
    el('tickFrame').textContent='Кадр '+num(frame);
    el('tickChange').textContent='Следующий ход изменит '+(frame%2?'А · 256 × 256':'Б · 255 × 255');
    el('tickLink').href='?tick='+tick+'#ticks';
    for(const [i,b] of bits.entries()){
      const power=16-i,weight=2**power,target=tick^weight,on=Boolean(tick&weight);
      b.textContent=on?'1':'0';
      b.classList.toggle('changed',power===flip);
      b.setAttribute('aria-pressed',String(on));
      b.setAttribute('aria-disabled',String(!valid(target)));
      b.title='Бит '+power+' · '+delta(target-tick)+' → '+(valid(target)?'кадр '+num(first+target):'свободный адрес '+num(target));
      b.setAttribute('aria-label',b.title);
    }
    lastHint=move===null?'Разряды от 16 до 0 · нажмите на любой бит':
      (flip<0?'Шаг ':'Бит '+flip+' · сдвиг ')+delta(move)+' · такт '+num(tick);
    hint();
  }
  function stop(){
    clearInterval(timer);timer=0;
    play.firstElementChild.textContent='▶';
    play.classList.remove('gz-on');
    play.setAttribute('aria-pressed','false');
  }
  function advance(d){render(cycle(tick+d),d)}
  function toggle(){
    if(!bytes)return;
    if(timer){stop();return}
    play.firstElementChild.textContent='Ⅱ';
    play.classList.add('gz-on');
    play.setAttribute('aria-pressed','true');
    timer=setInterval(()=>advance(1),1000/Number(speed.value));
  }
  function go(value){
    stop();
    if(!valid(value)){
      input.value=tick;
      hint('Допустимы такты от 0 до 131 067. Кадр сохранён.');
      return;
    }
    render(value,value-tick);
  }
  const bits=Array.from({length:17},(_,i)=>{
    const b=document.createElement('button'),power=16-i;
    b.type='button';b.dataset.order=power;
    b.textContent=(tick>>power)&1;
    b.onclick=()=>{
      stop();
      const target=tick^(2**power);
      if(!valid(target)){hint(b.title+' · кадр сохранён');return}
      render(target,target-tick,power);
    };
    b.onpointerenter=b.onfocus=()=>hint(b.title);
    b.onpointerleave=b.onblur=()=>hint();
    el('tickBits').appendChild(b);
    return b;
  });
  enable(false);
  el('tickPrev').onclick=()=>{stop();advance(-1)};
  el('tickNext').onclick=()=>{stop();advance(1)};
  el('tickFirst').onclick=()=>go(0);
  el('tickExample').onclick=()=>go(3066);
  play.onclick=toggle;
  canvas.title='Двойное нажатие — пуск или пауза';
  canvas.ondblclick=toggle;
  speed.onchange=()=>{if(timer){stop();toggle()}};
  input.onfocus=stop;
  input.onchange=()=>go(input.valueAsNumber);
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();input.blur()}
    if(e.key==='Escape'){input.value=tick;input.blur()}
  };
  el('ticks').addEventListener('keydown',e=>{
    if(!bytes||e.target===input||e.target===speed||e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();stop();advance(e.key==='ArrowLeft'?-1:1);
    }
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  el('tickFromShot').onclick=()=>{
    const t=Number(el('photoIndex').value)*side;
    if(bytes)go(t);else tick=t;
  };
  el('tickSave').onclick=()=>{
    stop();
    const link=document.createElement('a');
    link.href=canvas.toDataURL();
    link.download='romb-f'+(first+tick)+'-'+tick.toString(2).padStart(17,'0')+'.png';
    link.click();
  };
  window.loadRombTicks=async(palette,encoded)=>{
    try{
      const binary=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
      const stream=new Blob([binary]).stream().pipeThrough(new DecompressionStream('deflate'));
      const decoded=new Uint8Array(await new Response(stream).arrayBuffer());
      if(decoded.length!==32*period)throw Error('Неверная длина следа');
      const rgba=new Uint8Array(16);
      for(let i=0;i<4;i++)rgba.set([...palette.slice(i*3,i*3+3),255],i*4);
      colors=new Uint32Array(rgba.buffer);
      bytes=decoded;
      render(tick);
      if(!valid(requested))hint('Адрес вне цикла. Показан снимок № 6.');
      enable(true);
      el('tickLoading').hidden=true;
    }catch(e){console.error(e);fail()}
  };
  const script=document.createElement('script');
  script.src='ticks-data.js?v=1';script.onerror=fail;
  document.head.appendChild(script);
})();
