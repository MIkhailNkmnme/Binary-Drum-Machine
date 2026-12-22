'use strict';
const InverseXor=(()=>{
  const dialog=$('inverse'), list=$('invList'), input=$('invBits'), seek=$('invSeek');
  const cells=()=>$('invUnit').value==='cell';
  const tri=k=>k*(k+1)/2;
  const mirror=s=>s+s.slice(0,-1).split('').reverse().join('');
  const series=()=>ZZ_INITIAL_ROWS.slice(1); // Нулевая запись повторяет первую единицу.
  let items=[],chosen,step=0,end=0,timer,apply,mine;
  // В строке y берём половину j=0…y от левого края до оси X=n−1.
  // Восстановление использует только нижнюю строку и уже найденные клетки.
  function recover(base) {
    const n=(base.length+1)/2, rows=Array(n);
    rows[n-1]=base;
    for (let y=n-2;y>=0;y--) {
      let half='';
      for (let j=0;j<=y;j++) {
        const below=+rows[y+1][j];
        half+=j<2 ? below : (below ^ +half[j-2]);
      }
      rows[y]=mirror(half);
    }
    return rows;
  }
  function build({text,kind,no}) {
    let up;
    if (kind!=='axis') up=recover(kind==='half'?mirror(text):text);
    const axis=up?up.map((s,y)=>s[y]).join(''):text;
    const p=Phases.pyramid(axis), n=p.h;
    const down=Array.from({length:n},(_,y)=>{
      const start=y*p.w+n-1-y;
      return p.bits.subarray(start,start+2*y+1).join('');
    });
    if (!up) up=recover(down[n-1]);
    let diff=0;
    for (let y=0;y<n;y++) for (let x=0;x<=2*y;x++) if (down[y][x]!==up[y][x]) diff++;
    const el=$('invPair').content.firstElementChild.cloneNode(true);
    const name={axis:'Столбец',half:'Половина',base:'Основание'}[kind];
    const button=el.querySelector('button');
    button.textContent='№ '+no+' · '+name+' · '+text;
    button.title='Выбрать для генератора · '+text;
    el.style.setProperty('--board-max',Math.min(690,(2*n-1)*40)+'px');
    const item={n,axis,down,up,diff,el,button,boards:[],no,name};
    button.onclick=()=>{pause();pick(item);};
    for (const section of el.querySelectorAll('section')) {
      const canvas=section.querySelector('canvas'), reverse=item.boards.length===1;
      canvas.width=2*n-1;
      canvas.height=n;
      const b={canvas,reverse,rule:section.querySelector('.invRule'),out:section.querySelector('input')};
      b.out.onclick=()=>b.out.select();
      canvas.onclick=e=>{
        pause();pick(item);
        const rect=canvas.getBoundingClientRect();
        const y=Math.min(n-1,Math.floor((e.clientY-rect.top)*n/rect.height));
        const x=Math.floor((e.clientX-rect.left)*(2*n-1)/rect.width);
        const j=y-Math.abs(x-n+1);
        if (j<0) return;
        const seed=reverse?y===n-1:j===y;
        const before=reverse?tri(n-1)-tri(y+1):tri(y-1);
        const at=seed?0:cells()?before+j+1:reverse?n-1-y:y;
        jump(at,{b,y,j,seed});
      };
      item.boards.push(b);
    }
    return item;
  }
  function lengthOf(it) {return cells()?tri(it.n-1):it.n-1;}
  function current(n,reverse,t) {
    if (!t) return null;
    if (!cells()) {
      const y=reverse?n-1-t:t;
      return {y,j:reverse?y:y-1};
    }
    // Число шагов до начала строки — сумма длин предыдущих половин.
    let y=reverse?n-2:1;
    while (t>(reverse?y+1:y)) {
      t-=reverse?y+1:y;
      y+=reverse?-1:1;
    }
    return {y,j:t-1};
  }
  function draw(it,b,hit) {
    const {n}=it, {canvas,reverse,rule,out}=b, rows=reverse?it.up:it.down;
    const t=Math.min(step,lengthOf(it)), action=current(n,reverse,t);
    const spot=hit?.b===b?hit:action;
    const picked=new Map(), w=2*n-1;
    function mark(y,j,kind) {
      picked.set(y*w+n-1-y+j,kind);
      picked.set(y*w+n-1+y-j,kind);
    }
    if (!spot || spot.seed) {
      rule.textContent=reverse?'Дано основание':'Дана центральная ось';
      if (spot) mark(spot.y,spot.j,1);
    } else {
      const {y,j}=spot, from=y+(reverse?1:-1), other=reverse?y:from;
      mark(from,j,1);
      if (j>=2) mark(other,j-2,1);
      mark(y,j,2);
      const a=rows[from][j], result=rows[y][j];
      rule.textContent='Строка '+(y+1)+' · '+(j<2?'перенос '+a:a+' XOR '+rows[other][j-2]+' = '+result);
    }
    function known(y,j) {
      if (reverse?y===n-1:j===y) return true;
      if (!action) return false;
      return y===action.y ? !cells() || j<=action.j : reverse?y>action.y:y<action.y;
    }
    const scale=n<=18?28:n<=48?5:1;
    canvas.width=w*scale; canvas.height=n*scale;
    const c=canvas.getContext('2d');
    const palette=[0x26455c,0xc1e7ff,0x227b77,0x72e6d8,0x8b4883,0xffabe8,0xc3701e,0xffcf77];
    const img=scale===1?c.createImageData(w,n):null;
    c.font='bold 18px monospace';c.textAlign='center';c.textBaseline='middle';
    for (let y=0;y<n;y++) {
      for (let x=0;x<=2*y;x++) {
        const j=Math.min(x,2*y-x);
        if (!known(y,j)) continue;
        const col=n-1-y+x, k=y*w+col, bit=+rows[y][x];
        const seed=reverse?y===n-1:j===y;
        const pair=picked.has(k)?picked.get(k)+1:seed?1:0;
        const color=palette[2*pair+bit];
        if (img) {
          img.data[4*k]=color>>16; img.data[4*k+1]=(color>>8)&255;
          img.data[4*k+2]=color&255; img.data[4*k+3]=255;
        } else {
          c.fillStyle='#'+color.toString(16);
          c.fillRect(col*scale,y*scale,scale-1,scale-1);
          if (scale===28) {
            c.fillStyle=bit?'#08141b':'white';
            c.fillText(bit,col*scale+14,y*scale+14);
          }
        }
      }
    }
    if (img) {
      c.putImageData(img,0,0);
      if (n>150) {
        for (const [k,kind] of picked) {
          c.strokeStyle=kind===1?'#ffabe8':'#ffcf77';
          const radius=Math.ceil(n/120);
          c.strokeRect(k%w-radius,Math.floor(k/w)-radius,2*radius+1,2*radius+1);
        }
      }
    }
    out.value=reverse?rows.map((s,y)=>known(y,y)?s[y]:'·').join(''):
      rows[n-1].split('').map((v,x)=>known(n-1,Math.min(x,w-1-x))?v:'·').join('');
  }
  function pick(it) {
    if (chosen) chosen.button.setAttribute('aria-pressed','false');
    chosen=it;
    chosen.button.setAttribute('aria-pressed','true');
    status();
  }
  function status() {
    const total=lengthOf(chosen), done=step>=total;
    $('invUse').disabled=!done;
    $('invStatus').textContent='№ '+chosen.no+' · '+chosen.name+' · '+chosen.n+' строк · '+
      (done?'расхождений '+chosen.diff+' из '+chosen.n*chosen.n+' клеток':'шаг '+step+' из '+total);
  }
  function refresh(hit) {
    seek.max=end;seek.value=step;
    $('invStep').textContent=step+' / '+end;
    $('invFirst').disabled=$('invPrev').disabled=step===0;
    $('invLast').disabled=$('invNext').disabled=step===end;
    $('invPlay').disabled=seek.disabled=!end;
    status();
    for (const it of items) {
      if (it.visible || it===chosen) it.boards.forEach(b=>draw(it,b,hit));
    }
  }
  const observer=new IntersectionObserver(entries=>{
    for (const entry of entries) {
      const it=entry.target.item;
      it.visible=entry.isIntersecting;
      if (it.visible) it.boards.forEach(b=>draw(it,b));
    }
  },{root:list,rootMargin:'120px'});
  function pause() {
    clearInterval(timer);timer=null;
    $('invPlay').firstChild.textContent='▶ Пуск';
    selected($('invPlay'),false);
  }
  function jump(t,hit) {
    pause(); step=Math.max(0,Math.min(t,end));refresh(hit);
  }
  function play() {
    pause();
    if (!end) return;
    if (step===end) jump(0);
    selected($('invPlay'),true);
    $('invPlay').firstChild.textContent='Ⅱ Пауза';
    timer=setInterval(()=>{
      step++;refresh();
      if (step>=end) pause();
    },1000/+$('invSpeed').value);
  }
  function rebuild(preview=false) {
    pause();
    const source=$('invSource').value, specs=[];
    const fail=msg=>{$('invError').textContent=msg+' Показано предыдущее построение.';};
    let area=0,no=0;
    for (const raw of input.value.split(/[\s,;?]+/)) {
      if (!raw) continue;
      no++;
      if (!/^[01]+$/.test(raw)) return fail('№ '+no+' · допустимы только 0 и 1.');
      const n=source==='base'?(raw.length+1)/2:raw.length;
      if (n>1024) return fail('№ '+no+' · высота больше 1024.');
      if (source==='base' && (!Number.isInteger(n) || mirror(raw.slice(0,n))!==raw))
        return fail('№ '+no+' · основание должно быть зеркальным и нечётной длины. Для половины выберите «Слева до центра».');
      for (const kind of source==='both'?['axis','half']:[source]) {
        area+=n*n;
        if (area>8388608 || specs.length>=512) return fail('Разделите набор на части до 512 пирамид и 8 388 608 клеток.');
        specs.push({text:raw,kind,no});
      }
    }
    if (!specs.length) return fail('Вставьте хотя бы одну последовательность.');
    $('invError').textContent='';
    observer.disconnect();
    list.replaceChildren();
    items=specs.map(build);
    for (const it of items) {
      it.el.item=it;
      list.append(it.el);
      observer.observe(it.el);
    }
    end=Math.max(...items.map(lengthOf));
    pick(items[0]);
    list.scrollTop=list.scrollLeft=0;
    jump(preview || items.length>1 ? end : 0);
  }
  function preset(rows) {
    input.value=rows.join('\n');
    input.scrollTop=0;
    $('invSource').value='axis';
    rebuild(rows.length>1);
  }
  $('invForm').onsubmit=e=>{e.preventDefault();rebuild();};
  $('invZ').onclick=()=>preset(series());
  $('invH').onclick=()=>preset(ZZ_HORR_ROWS);
  $('invMine').onclick=()=>preset([mine]);
  input.onfocus=pause;
  $('invSource').onchange=()=>rebuild();
  $('invLayout').onchange=e=>list.classList.toggle('side',e.target.value==='side');
  $('invUnit').onchange=()=>{
    const done=step===end;
    end=Math.max(...items.map(lengthOf));jump(done?end:0);
  };
  $('invFirst').onclick=()=>jump(0);
  $('invLast').onclick=()=>jump(end);
  $('invPrev').onclick=()=>jump(step-1);
  $('invNext').onclick=()=>jump(step+1);
  $('invPlay').onclick=()=>timer?pause():play();
  $('invSpeed').onchange=()=>{if (timer) play();};
  seek.oninput=()=>jump(+seek.value);
  $('invRings').onclick=()=>{
    pause();
    if ($('invSource').value!=='axis') {
      rebuild(true);
      if ($('invError').textContent) return;
    }
    const rows=$('invSource').value==='axis'?input.value.split(/[\s,;?]+/).filter(Boolean):items.map(it=>it.axis);
    if (rows.some(s=>!/^[01]+$/.test(s)) || !rows.some(s=>s.length<=8)) {
      $('invError').textContent='Для колец нужна хотя бы одна ось длиной от 1 до 8 бит. Допустимы только 0 и 1.';
      return;
    }
    dialog.close();
    XorTree.open('00000000',apply,rows);
  };
  $('invClose').onclick=()=>dialog.close();
  $('invUse').onclick=()=>{dialog.close();apply(chosen.up.map((s,y)=>s[y]).join(''));};
  dialog.onclose=pause;
  return {open(axis,callback,many) {
    mine=axis;apply=callback;
    dialog.showModal();
    preset(many?series():[mine]);
  }};
})();
