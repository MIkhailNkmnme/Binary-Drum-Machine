'use strict';
const PhaseSpread=(()=>{
  const dialog=$('spread'), range=$('sGap');
  const combos=[['XOR','XOR'],['XOR','XNOR'],['XNOR','XOR'],['XNOR','XNOR']];
  const names=['Оригинал','Две фазы','Раздвинуть','Соединить XOR','Соединить AND',
    ...combos.map(pair=>pair.join(' → '))];
  const first=names.length-combos.length;
  let four=true, normal, inverted;
  const pair=i=>combos[i-first]?.[0]==='XNOR'?inverted:normal;
  const joinRule=i=>combos[i-first]?.[1] || (i===4?'AND':'XOR');
  function join(rule,l,r) {
    if (rule==='AND') return l&r;
    return rule==='XNOR'?Number(l===r):l^r;
  }
  const colors=['#66e8df','#fa91c2'];
  const cards=names.map((name,i)=>{
    const item=document.createElement('div'), canvas=document.createElement('canvas');
    item.innerHTML='<b></b><div></div><small></small>';
    item.firstChild.textContent=name;
    item.children[1].append(canvas);
    canvas.setAttribute('aria-label',name);
    canvas.onclick=e=>inspect(i,e);
    $('sCards').append(item);
    const label=item.lastChild, panel=document.createElement('section');
    panel.className='sResult';
    panel.innerHTML='<label>Строка <input type="number" min="1"></label><code></code><span></span><button>Взять строку</button>';
    const input=panel.querySelector('input'), line=panel.querySelector('code'), take=panel.lastChild;
    input.onfocus=pause;
    input.onkeydown=e=>{if (e.key==='Enter') input.blur();};
    input.onchange=()=>selectRow(i,input.valueAsNumber);
    take.onpointerdown=pause;
    take.onclick=()=>takeRow(i);
    line.onpointerdown=pause;
    line.onpointerover=e=>{
      if (e.target.tagName!=='EM') return;
      const marks=line.children;
      const j=Array.prototype.indexOf.call(marks,e.target);
      marks[marks.length-1-j].classList.add('sTwin');
    };
    line.onpointerout=()=>line.querySelector('.sTwin')?.classList.remove('sTwin');
    item.append(panel);
    return {item,canvas,ctx:canvas.getContext('2d'),label,input,line,status:panel.children[2],take};
  });
  let axis,original,left,right,height,limit,gap,dir,timer,apply,swap,rev,focus;
  const trail=[];
  function choose(i,r) {
    if (i===0) cards[0].r=r;
    else for (const c of cards.slice(1)) c.r=r;
  }
  function selectRow(i,r) {
    pause();
    if (!Number.isInteger(r) || r<1 || r>cards[i].h) r=cards[i].r;
    choose(i,r);
    focus={ids:[],text:names[i]+' · строка '+r};
    render();
  }
  function takeRow(i) {
    pause();
    const value=cards[i].value;
    if (value.length===1) {
      dialog.close();
      apply(value);
      return;
    }
    trail.push({axis,gap,dir,swap,rev:[...rev],full:cards[0].r,pair:cards[1].r});
    axis=value;
    setup(true);
    $('sSource').scrollLeft=0;
    $('sTrace').textContent=names[i]+' → новая ось · '+value.length+' клеток';
  }
  $('sBack').onclick=()=>{
    const prev=trail.pop();
    if (!prev) return;
    ({axis,gap,dir,swap,rev}=prev);
    choose(0,prev.full);
    choose(1,prev.pair);
    setup(false);
  };
  function report(i,start,values) {
    const c=cards[i], s=c.scale, y=c.r-1, end=values.length-1;
    c.value=values.join('');
    c.input.value=c.r;
    c.input.max=c.h;
    let pairs=0, html='';
    for (let j=0;j<=end;j++) {
      const mismatch=values[j]!==values[end-j];
      if (mismatch && j<end-j) pairs++;
      // Здесь возможны только 0, 1 и точка.
      html+=mismatch?'<em>'+values[j]+'</em>':values[j];
    }
    if (c.html!==html) { c.line.innerHTML=html; c.html=html; }
    c.line.title=c.value;
    c.status.classList.toggle('sDifferent',pairs>0);
    c.status.textContent=pairs?'Несимметрична · различий в парах — '+pairs:'Симметрична';
    const error=values.length>1024?'Больше 1024 клеток':!/[01]/.test(c.value)?'Строка пуста':'';
    c.take.disabled=!!error;
    c.take.textContent=error || 'Взять строку';
    c.take.title=error || (values.length===1?'Открыть один бит в генераторе':'Построить от этой строки');
    c.ctx.strokeStyle='#ffc269';
    c.ctx.lineWidth=s>1?2:1;
    c.ctx.strokeRect(start*s,y*s,values.length*s,s);
    c.ctx.fillStyle='#ff536b';
    for (let j=0;j<=end;j++) {
      if (values[j]!==values[end-j]) c.ctx.fillRect((start+j)*s,(y+1)*s-Math.max(1,s/6),s,Math.max(1,s/6));
    }
  }
  function pause() {
    clearInterval(timer);
    timer=null;
    $('sPlay').firstChild.textContent='▶ Пуск';
    selected($('sPlay'),false);
  }
  function source(ids,rule='XOR') {
    return {ids,rule,p:Phases.pyramid(ids.map(i=>axis[i]).join(''),rule)};
  }
  function layout() {
    selected($('sFour'),four);
    selected($('sClassic'),!four);
    $('sGuide').hidden=!four;
    $('sCards').classList.toggle('four',four);
    cards.forEach((c,i)=>c.item.hidden=(i>=first)!==four);
  }
  function switchMode(value) {
    four=value;
    layout();
    move(gap);
  }
  $('sFour').onclick=()=>switchMode(true);
  $('sClassic').onclick=()=>switchMode(false);
  function bit(s,d,y) {
    return y<0 || y>=s.p.h || Math.abs(d)>y ? -1 : s.p.bits[y*s.p.w+s.p.h-1+d];
  }
  function setup(reset) {
    pause();
    const ids=Array.from(axis,(_,i)=>i);
    original=source(ids);
    $('sBack').disabled=!trail.length;
    const dots=axis.includes('.');
    $('sUse').firstChild.textContent=dots?'В конструктор':'В генератор';
    $('sUse').title=dots?'Сохранить пустоты на ручной оси до 256 клеток':'Передать исходник в генератор';
    $('sUse').disabled=dots && axis.length>256;
    if (reset) {choose(0,axis.length);choose(1,Math.floor(axis.length/2));}
    const parts=rev.map((flip,k)=>{
      const a=ids.filter(i=>i%2===k);
      return source(flip?a.reverse():a);
    });
    [left,right]=swap?parts.reverse():parts;
    normal=[left,right];
    inverted=normal.map(s=>source(s.ids,'XNOR'));
    height=Math.max(left.p.h,right.p.h);
    limit=Math.max(2,2*(height-1));
    range.max=limit;
    if (reset) {gap=four && Math.min(left.p.h,right.p.h)<3?1:2; dir=1;}
    $('sBits').value=axis;
    $('sSource').replaceChildren();
    for (const i of ids) {
      const b=document.createElement('button');
      b.textContent=axis[i];
      b.title='Бит '+(i+1)+' · фаза '+(i%2?'II':'I');
      b.onclick=()=>locate(i);
      $('sSource').append(b);
    }
    selected($('sSwap'),swap);
    selected($('sRevA'),rev[0]);
    selected($('sRevB'),rev[1]);
    cards.forEach((c,i)=>{
      c.w=i===0?original.p.w:2*height+(i===1?0:limit);
      c.h=i===0?axis.length:height;
      c.scale=c.w<=27?24:c.w<=60?6:1;
      c.canvas.width=c.w*c.scale;
      c.canvas.height=c.h*c.scale;
    });
    move(gap);
  }
  // X=0…w−1. При нечётном остатке оставляем лишнюю клетку поля справа.
  function geometry(i) {
    const g=i<2?0:gap;
    const a=i===0?axis.length-1:height-1+(i===1?0:Math.floor((limit-g)/2));
    return {a,b:a+g+1,g};
  }
  function ink(value,kind) {
    if (kind===0) return value?colors[0]:'#196c70';
    if (kind===1) return value?colors[1]:'#864466';
    if (kind===2) return value?'#ffcf77':'#76552b';
    return value?'#c5e7ff':'#26455c';
  }
  function paint(i) {
    const [left,right]=pair(i), rule=joinRule(i);
    const {ctx,canvas,w,h,scale:s,label}=cards[i], {a,b,g}=geometry(i);
    const img=s===1?ctx.createImageData(w,h):null;
    const rgb=Array.from({length:8},(_,k)=>parseInt(ink(k%2,k>>1).slice(1),16));
    if (!img) ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.font='bold 16px monospace';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    let overlap=0;
    const yPick=cards[i].r-1, start=a-yPick;
    const values=Array(i?2*(yPick+1)+g:2*yPick+1).fill('.');
    function put(x,y,v,kind) {
      if (v<0) return;
      if (y===yPick) values[x-start]=String(v);
      if (img) {
        const k=(y*w+x)*4, color=rgb[2*kind+v];
        img.data[k]=color>>16; img.data[k+1]=(color>>8)&255; img.data[k+2]=color&255; img.data[k+3]=255;
      } else {
        ctx.fillStyle=ink(v,kind);
        ctx.fillRect(x*s,y*s,s-1,s-1);
        if (s===24) {
          ctx.fillStyle=v?'#0c1721':'white';
          ctx.fillText(v,x*s+s/2,y*s+s/2);
        }
      }
    }
    for (let y=0;y<h;y++) {
      if (!i) {
        for (let d=-y;d<=y;d++) put(a+d,y,bit(original,d,y),d===0?y%2:3);
        continue;
      }
      for (let d=0;d<=y;d++) {
        if (y<left.p.h) put(a-d,y,bit(left,-d,y),d?3:left.ids[y]%2);
        if (y<right.p.h) put(b+d,y,bit(right,d,y),d?3:right.ids[y]%2);
      }
      if (i<3) continue;
      for (let x=a+1;x<b;x++) {
        const l=bit(left,x-a,y), r=bit(right,x-b,y);
        if (l>=0 && r>=0) {
          overlap++;
          put(x,y,join(rule,l,r),2);
        } else if (l>=0) put(x,y,l,left.ids[y]%2);
        else if (r>=0) put(x,y,r,right.ids[y]%2);
      }
    }
    if (img) ctx.putImageData(img,0,0);
    report(i,start,values);
    cards[i].overlap=overlap;
    label.textContent=!i?axis.length+' бит':i===1?(swap?'II | I':'I | II'):i===2?'Зазор · '+g:'Пересечений · '+overlap;
    for (const id of focus.ids) {
      const src=!i?original:left.ids.includes(id)?left:right;
      const x=src===right?b:a, y=src.ids.indexOf(id);
      mark(x,y,'#fff');
    }
    // Внутренние вклады видны зеркально на внешних половинах.
    if ((i===2 || i===focus.card) && focus.operands) {
      for (const side of focus.operands) {
        const x=side===left ? a-(focus.x-a) : b+(b-focus.x);
        mark(x,focus.y,colors[side.ids[0]%2]);
      }
    }
    if (focus.card===i || (four && focus.card!==undefined)) {
      mark(focus.x,focus.y,focus.card===i?'#ffc269':'#acbdff');
    }
    function mark(x,y,color) {
      const size=Math.max(s,Math.ceil(w/45));
      ctx.strokeStyle=color;
      ctx.lineWidth=Math.max(1,Math.ceil(size/9));
      ctx.strokeRect((x+.5)*s-size/2,(y+.5)*s-size/2,size,size);
    }
  }
  function render() {
    cards.forEach((c,i)=>{if (!c.item.hidden) paint(i);});
    for (const b of $('sSource').querySelectorAll('.sHit')) b.classList.remove('sHit');
    for (const id of focus.ids) $('sSource').children[id].classList.add('sHit');
    $('sTrace').textContent=focus.text;
  }
  function locate(i) {
    pause();
    const s=left.ids.includes(i)?left:right;
    focus={ids:[i],text:'Исходник № '+(i+1)+' = '+axis[i]+' → фаза '+(i%2?'II':'I')+' → '+(s===left?'левая':'правая')+' ось, строка '+(s.ids.indexOf(i)+1)};
    render();
  }
  // Идём от клетки к оси по модулю 2. Повторные вклады сокращаются попарно.
  function explain(src,d,y,ids) {
    const v=bit(src,d,y);
    if (v<0) return '';
    const name=src===original?'Исходник':src.ids===left.ids?'Слева':'Справа';
    if (!d) {
      ids.push(src.ids[y]);
      return name+' · ось № '+(src.ids[y]+1)+' = '+v;
    }
    const a=bit(src,d-1,y-1), b=bit(src,d+1,y-1);
    let mask=1n<<BigInt(Math.abs(d));
    for (let r=y;r>=0 && mask;r--) {
      if ((mask&1n) && axis[src.ids[r]]!=='.') ids.push(src.ids[r]);
      mask &= ~1n;
      mask=((mask>>1n)^(mask<<1n))&((1n<<BigInt(r))-1n);
    }
    return name+' · '+(a<0||b<0?'с края '+v:a+' '+src.rule+' '+b+' = '+v);
  }
  function inspect(i,e) {
    pause();
    const [left,right]=pair(i), rule=joinRule(i);
    const c=cards[i], box=c.canvas.getBoundingClientRect(), {a,b}=geometry(i);
    const x=Math.floor((e.clientX-box.left)*c.w/box.width), y=Math.floor((e.clientY-box.top)*c.h/box.height);
    if (y<0 || y>=c.h) return;
    choose(i,y+1);
    const ids=[], parts=[], operands=[];
    if (!i) parts.push(explain(original,x-a,y,ids));
    else if (x<=a) parts.push(explain(left,x-a,y,ids));
    else if (x>=b) parts.push(explain(right,x-b,y,ids));
    else if (i>=3) {
      const l=bit(left,x-a,y),r=bit(right,x-b,y);
      if (l>=0) {operands.push(left); parts.push(explain(left,x-a,y,ids));}
      if (r>=0) {operands.push(right); parts.push(explain(right,x-b,y,ids));}
      if (l>=0 && r>=0) parts.push(l+' '+rule+' '+r+' = '+join(rule,l,r));
    }
    if (operands.length) parts.push(four?'Вклады отмечены на внешних половинах':'Вклады отмечены на «Раздвинуть»');
    focus={ids,operands,card:i,x,y,text:names[i]+' · строка '+(y+1)+' · '+(parts.filter(Boolean).join('   /   ')||'пусто')};
    render();
    if (ids.length) $('sSource').scrollLeft=Math.max(0,$('sSource').children[ids[0]].offsetLeft-$('sSource').clientWidth/2);
  }
  function move(value) {
    gap=Math.max(0,Math.min(limit,value));
    range.value=gap;
    $('sMinus').disabled=$('sZero').disabled=gap===0;
    $('sPlus').disabled=gap===limit;
    $('sDistance').textContent=gap+' / '+limit;
    focus={ids:[],text:'Золотым отмечены клетки с двумя вкладами. Цвет фазы показывает одиночный вклад.'};
    if (!gap) focus.text=four?'Оси вплотную. Влияние второго правила видно при пересечении фаз.':
      'Оси вплотную. Все три подвижных построения совпадают с «Две фазы».';
    render();
    if (four && gap && !cards[first].overlap) {
      $('sTrace').textContent='Пересечений нет. При одинаковом построении результаты соединения совпадают.';
    }
  }
  function play() {
    pause();
    selected($('sPlay'),true);
    $('sPlay').firstChild.textContent='Ⅱ Пауза';
    timer=setInterval(()=>{
      if (gap===limit) dir=-1;
      if (!gap) dir=1;
      move(gap+dir);
    },1000/+$('sSpeed').value);
  }
  range.oninput=()=>{pause(); move(+range.value);};
  $('sMinus').onclick=()=>{pause();dir=-1;move(gap-1);};
  $('sPlus').onclick=()=>{pause();dir=1;move(gap+1);};
  $('sZero').onclick=()=>{pause();move(0);};
  $('sPlay').onclick=()=>timer?pause():play();
  $('sSpeed').onchange=()=>{if (timer) play();};
  $('sSwap').onclick=()=>{swap=!swap;setup(false);};
  $('sRevA').onclick=()=>{rev[0]=!rev[0];setup(false);};
  $('sRevB').onclick=()=>{rev[1]=!rev[1];setup(false);};
  $('sBits').onfocus=pause;
  $('sBits').onkeydown=e=>{if (e.key==='Enter') e.target.blur();};
  $('sBits').onchange=e=>{
    const value=e.target.value.trim();
    if (/^[01.]{2,1024}$/.test(value) && /[01]/.test(value)) {axis=value;setup(true);}
    else {e.target.value=axis;$('sTrace').textContent='Введите от 2 до 1024 клеток из 0, 1 и точек, включая хотя бы один бит.';}
  };
  $('sClose').onclick=()=>dialog.close();
  dialog.onclose=pause;
  $('sUse').onclick=()=>{
    pause();
    dialog.close();
    if (!axis.includes('.')) return apply(axis);
    $('variants').close();
    setAxis({manual:axis,input:'manual',all:true,step:1,start:0});
  };
  return {open(bits,callback) {
    trail.length=0;
    apply=callback;
    axis=bits.length>=2?bits:'11001010';
    swap=false;rev=[false,false];
    four=true;
    layout();
    setup(true);
    dialog.showModal();
    dialog.scrollTop=$('sSource').scrollLeft=0;
    if (bits.length<2) $('sTrace').textContent='Один бит не делится на две непустые фазы. Открыт пример 11001010.';
  }};
})();
