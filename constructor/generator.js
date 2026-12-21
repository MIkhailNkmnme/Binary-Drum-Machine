'use strict';
// Черновик в диалоге не меняет проект до явного переноса оси.
(() => {
  const dialog=$('variants'), max=+$('vLength').max, pageSize=8n;
  let n,index,row,pic,timer,pageKey;
  const history=[];
  const count=()=>1n<<BigInt(n);
  const bits=i=>i.toString(2).padStart(n,'0');
  const notice=s=>$('vNotice').textContent=s;
  function pause() {
    clearInterval(timer);
    timer=null;
    $('vPlay').firstChild.textContent='▶ Пуск';
    selected($('vPlay'),false);
  }
  function draw(canvas,p,large=false) {
    const cell=large && p.w<=49 ? 24 : 1;
    canvas.width=p.w*cell;
    canvas.height=p.h*cell;
    const ctx=canvas.getContext('2d');
    if (cell===1) {
      const img=ctx.createImageData(p.w,p.h);
      for (let y=0;y<p.h;y++) {
        const blue=[125,246,228,255], dark=[32,67,84,255];
        for (let x=p.h-1-y;x<=p.h-1+y;x++) {
          const k=y*p.w+x;
          img.data.set(p.bits[k]?blue:dark,k*4);
        }
      }
      return ctx.putImageData(img,0,0);
    }
    ctx.font='bold 15px monospace';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    p.bits.forEach((b,k)=>{
      if (b<0) return;
      const x=k%p.w*cell, y=Math.floor(k/p.w)*cell;
      ctx.fillStyle=b?'#7df6e4':'#204354';
      ctx.fillRect(x,y,cell-1,cell-1);
      ctx.fillStyle=b?'#09222a':'#d9eaef';
      ctx.fillText(b,x+12,y+12);
    });
  }
  function chooseRow(r) {
    row=r;
    const start=(r-1)*pic.w+n-r, width=2*r-1;
    $('vResult').value=pic.bits.subarray(start,start+width).join('');
    $('vRow').value=r;
    $('vRow').max=n;
    $('vWidth').textContent=width+' бит';
    $('vMarker').style.top=(r-1)*100/n+'%';
    $('vMarker').style.height=100/n+'%';
    $('vBuild').disabled=width>max;
    notice(width>max?'В строке '+width+' бит. Для новой оси доступно до '+max+' бит.':n>256?'В конструктор можно перенести до 256 бит. Выберите более короткую строку.':'');
  }
  function gallery() {
    const base=index-index%pageSize, key=n+'/'+base;
    const tiles=$('vTiles');
    if (key!==pageKey) {
      pageKey=key;
      tiles.replaceChildren();
      for (let i=base;i<base+pageSize && i<count();i++) {
        const b=document.createElement('button'), c=document.createElement('canvas'), label=document.createElement('span');
        const axis=bits(i);
        b.title='№ '+i+' · '+axis;
        label.textContent=b.title;
        b.onclick=()=>jump(i);
        draw(c,Phases.pyramid(axis));
        b.append(c,label);
        tiles.append(b);
      }
    }
    Array.from(tiles.children).forEach((b,j)=>b.setAttribute('aria-pressed',base+BigInt(j)===index));
    $('vBefore').disabled=base===0n;
    $('vAfter').disabled=base+pageSize>=count();
  }
  function show(i,r=row) {
    index=(i+count())%count();
    const axis=bits(index);
    $('vLength').value=n;
    $('vBits').value=axis;
    $('vIndex').value=String(index);
    $('vCount').textContent='Всего '+count()+' · с № 0';
    $('vUndo').disabled=!history.length;
    $('vApply').disabled=n>256;
    pic=Phases.pyramid(axis);
    $('vPaper').style.setProperty('--plot-width',Math.min(760,48*pic.w,390*pic.w/n)+'px');
    draw($('vCanvas'),pic,true);
    chooseRow(r);
    gallery();
  }
  function jump(i) { pause(); show(i); }
  function load(axis,r=axis.length) {
    pause();
    n=axis.length;
    show(BigInt('0b'+axis),r);
  }
  function open(initial) {
    stop();
    const axis=initial || $('axisBits').value;
    dialog.showModal();
    history.length=0;
    const valid=/^[01]+$/.test(axis) && axis.length<=max;
    load(valid?axis:'01011010');
    if (!valid) notice('Для перебора нужны только 0 и 1. Открыт пример на 8 бит.');
    dialog.scrollTop=0;
  }
  $('openVariants').onclick=()=>open();
  $('vClose').onclick=()=>dialog.close();
  dialog.onclose=pause;
  $('vApply').onclick=()=>{
    pause();
    dialog.close();
    setAxis({manual:bits(index),input:'manual',all:true,step:1,start:0});
  };
  $('vFirst').onclick=()=>jump(0n);
  $('vLast').onclick=()=>jump(count()-1n);
  $('vNext').onclick=()=>jump(index+1n);
  $('vPrev').onclick=()=>jump(index-1n);
  $('vBefore').onclick=()=>jump(index-pageSize);
  $('vAfter').onclick=()=>jump(index+pageSize);
  function play() {
    pause();
    timer=setInterval(()=>show(index+1n),1000/+$('vSpeed').value);
    $('vPlay').firstChild.textContent='Ⅱ Пауза';
    selected($('vPlay'),true);
  }
  $('vPlay').onclick=()=>timer?pause():play();
  $('vSpeed').onchange=()=>{ if (timer) play(); };
  for (const input of dialog.querySelectorAll('input')) {
    input.onfocus=pause;
    input.onkeydown=e=>{if (e.key==='Enter') input.blur();};
  }
  $('vLength').onchange=e=>{
    const len=e.target.valueAsNumber;
    if (Number.isInteger(len) && len>=1 && len<=max) load('0'.repeat(len));
    else { e.target.value=n; notice('Длина от 1 до '+max+' бит.'); }
  };
  $('vBits').onchange=e=>{
    const axis=e.target.value.trim();
    if (/^[01]+$/.test(axis) && axis.length<=max) load(axis);
    else { e.target.value=bits(index); notice('Введите последовательность нулей и единиц.'); }
  };
  $('vIndex').onchange=e=>{
    const value=e.target.value.trim();
    if (/^\d+$/.test(value) && BigInt(value)<count()) jump(BigInt(value));
    else { e.target.value=String(index); notice('Допустимы номера от 0 до '+(count()-1n)); }
  };
  $('vCanvas').onpointerdown=pause;
  $('vCanvas').onclick=e=>{
    pause();
    const box=e.currentTarget.getBoundingClientRect();
    chooseRow(Math.max(1,Math.min(n,1+Math.floor(n*(e.clientY-box.top)/box.height))));
  };
  $('vRow').onchange=e=>{
    const r=e.target.valueAsNumber;
    if (Number.isInteger(r) && r>=1 && r<=n) chooseRow(r);
    else { e.target.value=row; notice('Строки от 1 до '+n); }
  };
  $('vResult').onclick=e=>e.target.select();
  $('vBuild').onclick=()=>{
    history.push({axis:bits(index),row});
    load($('vResult').value);
  };
  $('vUndo').onclick=()=>{
    const prev=history.pop();
    load(prev.axis,prev.row);
  };
  if (axisDemo && params.get('generator')==='1') open(params.get('axis'));
})();
