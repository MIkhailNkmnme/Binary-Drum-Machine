'use strict';
const XorLevels=(()=>{
  function create(refresh,getAxis) {
    let rows=[],count=1,timer;
    const list=$('growList');
    function pause() {
      clearInterval(timer);
      timer=null;
      selected($('growPlay'),false);
      $('growPlay').firstChild.textContent='▶ Пуск';
    }
    function show(n) {
      count=Math.min(rows.length,Math.max(1,n));
      const row=rows[count-1];
      $('growSeek').value=count;
      $('growRow').disabled=row.bits.length>128;
      $('growRow').title=row.bits.length>128?'Начальная строка до 128 бит':'Начать с текущей строки';
      $('growFirst').disabled=$('growPrev').disabled=count===1;
      $('growNext').disabled=$('growLast').disabled=count===rows.length;
      $('growPlay').disabled=rows.length===1;
      $('growStats').textContent='Строка '+count+' / '+rows.length+' · единиц в строке '+row.ones+' · всего '+row.sum;
      for (let i=0;i<rows.length;i++) {
        const b=list.children[i];
        b.hidden=i>=count;
        b.setAttribute('aria-pressed',String(i===count-1));
      }
      list.scrollTop=list.scrollHeight;
      refresh();
    }
    function jump(n) {pause();show(n);}
    function start(seed) {
      pause();
      const height=$('growCount').valueAsNumber;
      if (!/^[01]{1,128}$/.test(seed)||!Number.isInteger(height)||height<1||height>128) {
        $('growError').textContent='Введите 1–128 бит и от 1 до 128 строк.';
        return;
      }
      $('growError').textContent='';
      $('growSeed').value=seed;
      list.replaceChildren();
      rows=[];
      let bits=seed,sum=0;
      for (let i=0;i<height;i++) {
        const ones=bits.split('1').length-1;
        sum+=ones;
        rows.push({bits,ones,sum});
        const b=document.createElement('button');
        b.innerHTML='<small></small><code></code><span></span>';
        b.firstChild.textContent=i+1;
        b.children[1].textContent=bits;
        b.lastChild.textContent=ones+' · Σ '+sum;
        b.onclick=()=>jump(i+1);
        list.append(b);
        const padded='0'+bits+'0';
        bits='';
        for (let j=1;j<padded.length;j++) bits+=padded[j-1]^padded[j];
      }
      $('growSeek').max=height;
      show(1);
    }
    function play() {
      pause();
      if (count===rows.length) show(1);
      selected($('growPlay'),true);
      $('growPlay').firstChild.textContent='Ⅱ Пауза';
      timer=setInterval(()=>{
        if ($('tTop').hidden || !$('xorTree').open) return pause();
        show(count+1);
        if (count===rows.length) pause();
      },1000/+$('growSpeed').value);
    }
    $('growForm').onsubmit=e=>{e.preventDefault();start($('growSeed').value.trim());};
    $('growSeed').onfocus=$('growCount').onfocus=pause;
    $('growOne').onclick=()=>start('1');
    $('growAxis').onclick=()=>start(getAxis());
    $('growRow').onclick=()=>start(rows[count-1].bits);
    $('growFirst').onclick=()=>jump(1);
    $('growPrev').onclick=()=>jump(count-1);
    $('growNext').onclick=()=>jump(count+1);
    $('growLast').onclick=()=>jump(rows.length);
    $('growPlay').onclick=()=>timer?pause():play();
    $('growSpeed').onchange=()=>{if (timer) play();};
    $('growSeek').oninput=e=>jump(+e.target.value);
    $('xorTree').addEventListener('close',pause);
    function draw(ctx,pixel,world) {
      const unit=8/rows[rows.length-1].bits.length;
      const layers=[];
      for (let face=0;face<4;face++) {
        const at=(k,q)=>pixel(world(k,(face+q)/4));
        const depth=at(4,.5).depth;
        const lo=unit*(rows[0].bits.length-1);
        ctx.lineWidth=2;ctx.strokeStyle='#466578';
        ctx.beginPath();
        for (const p of [at(lo,0),at(8,0),at(8,1)]) ctx.lineTo(p.x,p.y);
        ctx.stroke();
        layers.push({at,depth,face});
      }
      for (const {at,face,depth} of layers.sort((a,b)=>a.depth-b.depth)) {
        const light=Math.max(.42,Math.min(1,.76+depth*.07));
        for (let i=0;i<count;i++) {
          const {bits}=rows[i], m=bits.length;
          const top=(m-1)*unit,bottom=m*unit;
          for (let j=0;j<m;j++) {
            const one=bits[face%2?m-1-j:j]==='1';
            const corners=[at(top,j/m),at(top,(j+1)/m),at(bottom,(j+1)/m),at(bottom,j/m)];
            ctx.beginPath();
            for (const p of corners) ctx.lineTo(p.x,p.y);
            ctx.closePath();
            const color=i===count-1?(one?'#ffcb64':'#714322'):(one?'#72edde':'#254b62');
            ctx.fillStyle=color;ctx.fill();
            ctx.fillStyle='rgba(0,5,13,'+(1-light)+')';ctx.fill();
            ctx.strokeStyle='#081b28';ctx.lineWidth=m>64 ? .65 : 1.6;ctx.stroke();
            const width=Math.hypot(corners[2].x-corners[3].x,corners[2].y-corners[3].y);
            const height=Math.hypot(corners[1].x-corners[2].x,corners[1].y-corners[2].y);
            const font=Math.min(40,width*.48,height*.48);
            if (font>=14 && m<=32) {
              ctx.font='bold '+font+'px monospace';
              ctx.textAlign='center';ctx.textBaseline='middle';
              ctx.fillStyle=one?'#072031':'#d3edf7';
              ctx.fillText(one?'1':'0',corners.reduce((s,p)=>s+p.x,0)/4,corners.reduce((s,p)=>s+p.y,0)/4);
            }
          }
        }
      }
    }
    return {pause,draw,current:()=>rows[count-1].bits,init(){if (!rows.length) start('1');}};
  }
  return {create};
})();
