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
  // Нумерация строк и позиций для пользователя с 1. В массиве X,Y начинаются с 0.
  function rowBits(p,r) {
    const start=(r-1)*p.w+p.h-r;
    return p.bits.subarray(start,start+2*r-1).join('');
  }
  const colors=['#ffbd65','#84afff','#f692c4','#8ce57f','#cba0ff','#63e1ec','#ff887c','#e1e978','#89bbff','#f08eff'];
  let steps=[],active=0;
  function trace(i,k) {
    if (!steps[i+1]) return;
    active=i;
    const a=steps[i], b=steps[i+1], size=b.p.h;
    k=Math.max(1,Math.min(size,k));
    const ink=colors[i%colors.length];
    $('gTrace').style.setProperty('--out',ink);
    for (const id of ['gBit','gSeek']) {
      $(id).max=size;
      $(id).value=k;
    }
    for (const s of steps) {
      s.dot.hidden=true;
      s.card.setAttribute('aria-pressed',String(s===a));
    }
    function mark(s,x,y) {
      s.dot.hidden=false;
      s.dot.style.setProperty('--dot',ink);
      s.dot.style.left=100*(x+0.5)/s.p.w+'%';
      s.dot.style.top=100*(y+0.5)/s.p.h+'%';
    }
    mark(a,a.p.h-a.r+k-1,a.r-1);
    mark(b,b.p.h-1,k-1);
    $('gInfo').textContent='П'+i+' · строка '+a.r+' · бит '+k+' → П'+(i+1)+' · ось ↓ '+k+' · '+b.axis[k-1]+' · совпало '+b.same+'/'+size;
  }
  function generations() {
    steps=[];
    // Сохраняем только непрерывную цепочку ручных переходов до текущей оси.
    let axis=bits(index);
    for (let j=history.length-1;j>=0 && history[j].next===axis;j--) {
      const prev=history[j];
      axis=prev.axis;
      steps.unshift({axis,p:Phases.pyramid(axis),r:prev.row});
    }
    const current=steps.length;
    steps.push({axis:bits(index),p:pic,r:row});
    let end;
    while (true) {
      const last=steps[steps.length-1], len=2*last.r-1;
      if (len>max) {
        end='Дальше ось из '+len+' бит при пределе '+max+'.';
        break;
      }
      if (last.p.h===1) {
        end='Один бит дальше повторяется без изменений.';
        break;
      }
      const next=rowBits(last.p,last.r);
      steps.push({axis:next,p:Phases.pyramid(next),r:len});
    }
    const strip=$('gStrip'), scroll=strip.scrollLeft;
    strip.replaceChildren();
    steps.forEach((s,i)=>{
      const {p,r}=s, hasNext=i+1<steps.length;
      let ones=0;
      for (let j=0;j<p.bits.length;j++) if (p.bits[j]===1) ones++;
      if (i) {
        const prev=steps[i-1], src=rowBits(prev.p,prev.r);
        s.same=0;
        for (let j=0;j<p.h;j++) if (+src[j]===p.bits[j*p.w+p.h-1]) s.same++;
      }
      const card=s.card=document.createElement('button');
      card.style.setProperty('--in',i?colors[(i-1)%colors.length]:'var(--mint)');
      card.style.setProperty('--out',hasNext?colors[i%colors.length]:'var(--muted)');
      card.title=hasNext?'Проследить строку '+r+' в следующей оси':'Проследить входящую ось';
      card.innerHTML='<b></b><span></span><span class="gPlot"><canvas></canvas><i class="gAxis"></i><i class="gRow"></i><i class="gPoint"></i></span><span></span>';
      card.firstChild.textContent='П'+i+' · ↓ '+p.h+(i===current?' ◆':'');
      card.children[1].textContent=p.w+'×'+p.h+' · ед. '+ones;
      card.lastChild.textContent=hasNext?'Стр. '+r+' → П'+(i+1):'Конец';
      const plot=card.children[2], out=plot.children[2];
      draw(plot.firstChild,p);
      plot.children[1].style.width=100/p.w+'%';
      out.hidden=!hasNext;
      out.style.width=(2*r-1)*100/p.w+'%';
      out.style.height=100/p.h+'%';
      out.style.top='min('+(r-1)*100/p.h+'%, 100% - 3px)';
      s.dot=plot.lastChild;
      s.dot.hidden=true;
      card.onclick=()=>{
        pause();
        const j=hasNext?i:i-1;
        if (j<0) return;
        trace(j,1);
        const left=steps[j].card.offsetLeft-strip.firstElementChild.offsetLeft;
        strip.scrollLeft=left;
      };
      strip.append(card);
    });
    strip.scrollLeft=scroll;
    $('gEnd').textContent='◆ Текущая пирамида. Нажмите на поколение и двигайте ползунок. '+end;
    $('gTrace').hidden=steps.length<2;
    if (steps.length>1) trace(Math.min(active,steps.length-2),+$('gSeek').value);
  }
  $('gSeek').oninput=e=>{pause();trace(active,+e.target.value);};
  $('gBit').onchange=e=>trace(active,Math.trunc(+e.target.value)||1);
  function chooseRow(r) {
    row=r;
    const width=2*r-1;
    $('vResult').value=rowBits(pic,r);
    $('vRow').value=r;
    $('vRow').max=n;
    $('vWidth').textContent=width+' бит';
    $('vMarker').style.top=(r-1)*100/n+'%';
    $('vMarker').style.height=100/n+'%';
    $('vBuild').disabled=width>max || n===1;
    generations();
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
    active=0;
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
    if (n===1) return;
    history.push({axis:bits(index),row,next:$('vResult').value});
    load($('vResult').value);
  };
  $('vUndo').onclick=()=>{
    const prev=history.pop();
    load(prev.axis,prev.row);
  };
  $('vTree').onclick=()=>{
    pause();
    XorTree.open(n===8?bits(index):'01011010',axis=>{
      history.length=0;
      active=0;
      load(axis);
    });
  };
  $('vSpread').onclick=()=>{
    pause();
    PhaseSpread.open(bits(index),axis=>{
      history.length=0;
      active=0;
      load(axis);
    });
  };
  function inverse(series) {
    pause();
    InverseXor.open(bits(index),axis=>{
      history.length=0;
      active=0;
      load(axis);
    },series);
  }
  $('vInverse').onclick=()=>inverse(false);
  $('vSeries').onclick=()=>inverse(true);
  if (axisDemo && ['generator','tree','spread','inverse','series'].some(k=>params.get(k)==='1')) {
    open(params.get('axis'));
    if (params.get('series')==='1') inverse(true);
    else if (params.get('inverse')==='1') $('vInverse').click();
    else if (params.get('spread')==='1') $('vSpread').click();
    else if (params.get('tree')==='1') $('vTree').click();
  }
})();
