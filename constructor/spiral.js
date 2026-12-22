'use strict';
const ColumnSpiral=(()=>{
  function create(refresh) {
    const input=$('spiralInput'), list=$('spiralRows');
    let columns=[],visible=0,chosen=0,turn=1,timer,unit,height,extent;
    function pause() {
      clearInterval(timer);
      timer=null;
      selected($('spiralPlay'),false);
      $('spiralPlay').firstChild.textContent='▶ Пуск';
    }
    // В центре r=0. Угол растёт медленнее на внешних витках.
    function point(i) {
      const a=Math.PI+turn*Math.PI*(i<=4?i/2:2*Math.sqrt(i)-2);
      const r=unit*1.75*Math.sqrt(i);
      return [r*Math.cos(a),r*Math.sin(a)];
    }
    function update() {
      $('spiralSeek').value=visible;
      $('spiralFirst').disabled=$('spiralPrev').disabled=visible===1;
      $('spiralLast').disabled=$('spiralNext').disabled=visible===columns.length;
      $('spiralPlay').disabled=columns.length===1;
      selected($('spiralTurn'),turn<0);
      const total=columns.slice(0,visible).reduce((a,c)=>a+c.ones,0);
      $('spiralStats').textContent='Столбцов '+visible+' / '+columns.length+' · единиц '+total+' · выбран № '+(chosen+1);
      Array.from(list.children).forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===chosen));
        b.classList.toggle('future',i>=visible);
      });
      refresh();
    }
    function choose(i) {
      pause();
      chosen=i;
      visible=Math.max(visible,i+1);
      update();
    }
    function show(n) {
      visible=Math.max(1,Math.min(columns.length,n));
      chosen=visible-1;
      update();
      const b=list.children[chosen];
      if (b.offsetTop<list.scrollTop || b.offsetTop+b.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=b.offsetTop;
    }
    function jump(n) {pause();show(n);}
    function build(text) {
      pause();
      const rows=text.split(/[\s,;?]+/).filter(Boolean);
      if (!rows.length || rows.length>128 || rows.some(s=>!/^[01]{1,128}$/.test(s))) {
        $('spiralError').textContent='Введите от 1 до 128 столбцов по 1–128 бит.';
        return;
      }
      $('spiralError').textContent='';
      input.value=text;
      columns=rows.map(bits=>({bits,ones:bits.split('1').length-1})).sort((a,b)=>b.bits.length-a.bits.length);
      height=columns[0].bits.length;
      const radius=1.75*Math.sqrt(columns.length-1)+.62;
      unit=14/Math.max(2*radius,height);
      extent=unit*radius;
      visible=columns.length;
      chosen=0;
      $('spiralSeek').max=visible;
      list.replaceChildren();
      for (const [i,{bits,ones}] of columns.entries()) {
        const b=document.createElement('button');
        b.innerHTML='<small></small><code></code><span></span>';
        b.firstChild.textContent=i+1;
        const code=b.children[1], first=bits.indexOf('1');
        // Не удаляем ведущие нули. Они видны перед общей линией единиц.
        const prefix=document.createElement('i');
        prefix.textContent=bits.slice(0,Math.max(0,first));
        code.append(prefix,bits.slice(Math.max(0,first)));
        b.lastChild.textContent=bits.length+' бит · '+ones+' ед.';
        b.title=bits;
        b.onclick=()=>choose(i);
        list.append(b);
      }
      const pad=Math.max(...columns.map(c=>c.bits.indexOf('1')),0);
      list.style.setProperty('--prefix',pad+'ch');
      list.scrollTop=list.scrollLeft=0;
      update();
    }
    function bounds() {
      const out=[];
      for (const x of [-extent,extent]) for (const z of [-extent,extent]) {
        out.push([x,-unit*height/2,z],[x,unit*height/2,z]);
      }
      return out;
    }
    function draw(ctx,pixel) {
      const bottom=-unit*height/2, half=.39*unit;
      const faces=[],hits=[],tops=[];
      function stroke(path,color,width) {
        ctx.beginPath();
        for (const p of path) ctx.lineTo(p.x,p.y);
        ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
      }
      function corners(x,y,z) {
        return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>pixel([x+a*half,y,z+b*half]));
      }
      function trace(count,top) {
        const path=[];
        for (let j=0;j<=(count-1)*20;j++) {
          const t=j/20, [x,z]=point(t), k=Math.floor(t);
          const y=top?tops[k]+(t-k)*((tops[k+1]??tops[k])-tops[k]):bottom;
          path.push(pixel([x,y,z]));
        }
        return path;
      }
      ctx.globalAlpha=1;
      stroke(trace(columns.length,false),'#578398',3);
      for (let i=0;i<visible;i++) {
        const [x,z]=point(i), {bits}=columns[i], y=bottom+unit*bits.length;
        tops.push(y+.08*unit);
        let upper=corners(x,y,z);
        for (let j=0;j<bits.length;j++) {
          const lower=corners(x,y-unit*(j+1),z);
          const center=pixel([x,y-unit*(j+.5),z]);
          const r=Math.max(3,Math.abs(pixel([x+half,y-unit*(j+.5),z]).x-center.x),
            Math.abs(pixel([x,y-unit*(j+.5),z+half]).x-center.x));
          hits.push({...center,r,i});
          const face=(pts,shade)=>{
            const depth=pts.reduce((a,p)=>a+p.depth,0)/4;
            if (depth>=center.depth) faces.push({pts,depth,bit:bits[j],i,shade});
          };
          for (let k=0;k<4;k++) {
            const m=(k+1)%4;
            face([upper[k],upper[m],lower[m],lower[k]],k%2?1:0);
          }
          if (!j) face(upper,2);
          if (j===bits.length-1) face(lower,0);
          upper=lower;
        }
      }
      ctx.textAlign='center';ctx.textBaseline='middle';
      for (const {pts,bit,i,shade} of faces.sort((a,b)=>a.depth-b.depth)) {
        const [a,b,c,d]=pts;
        ctx.beginPath();
        for (const p of pts) ctx.lineTo(p.x,p.y);
        ctx.closePath();
        ctx.fillStyle=(bit==='1'?['#329e9c','#57d8c2','#99fae8']:['#173857','#235981','#42769d'])[shade];
        ctx.fill();
        ctx.lineWidth=i===chosen?2.5:1;ctx.strokeStyle=i===chosen?'#ffc269':'#081829';ctx.stroke();
        const font=Math.min(60,Math.hypot(a.x-b.x,a.y-b.y)*.53,Math.hypot(a.x-d.x,a.y-d.y)*.48);
        if (font>=13) {
          ctx.fillStyle=bit==='1'?'#071f2a':'#deefff';ctx.font='bold '+font+'px monospace';
          ctx.fillText(bit,(a.x+b.x+c.x+d.x)/4,(a.y+b.y+c.y+d.y)/4);
        }
      }
      stroke(trace(visible,true),'#ffc269',4);
      for (let i=0;i<visible;i++) {
        const [x,z]=point(i), p=pixel([x,tops[i],z]);
        ctx.fillStyle=i===chosen?'white':'#ffc269';
        ctx.beginPath();ctx.arc(p.x,p.y,i===chosen?9:5,0,2*Math.PI);ctx.fill();
        if (columns.length<=10 || i===chosen) {
          const label=columns[i].bits.length<=12?columns[i].bits:'№ '+(i+1);
          ctx.font='bold 32px monospace';
          const w=ctx.measureText(label).width+20;
          ctx.fillStyle='#06111bef';ctx.fillRect(p.x-w/2,p.y-58,w,42);
          ctx.fillStyle=i===chosen?'white':'#ffc269';ctx.fillText(label,p.x,p.y-37);
        }
      }
      return hits.sort((a,b)=>a.depth-b.depth);
    }
    $('spiralBuild').onclick=()=>build(input.value);
    $('spiralFour').onclick=()=>build('1, 11, 111, 1000');
    $('spiralSeries').onclick=()=>build(ZZ_INITIAL_ROWS.slice(1).join(', '));
    $('spiralMap').onclick=()=>build($('seqText').value);
    $('spiralFirst').onclick=()=>jump(1);
    $('spiralLast').onclick=()=>jump(columns.length);
    $('spiralNext').onclick=()=>jump(visible+1);
    $('spiralPrev').onclick=()=>jump(visible-1);
    $('spiralSeek').oninput=e=>jump(+e.target.value);
    $('spiralTurn').onclick=()=>{turn=-turn;update();};
    input.onfocus=pause;
    $('spiralPlay').onclick=()=>{
      if (timer) return pause();
      if (visible===columns.length) show(1);
      selected($('spiralPlay'),true);
      $('spiralPlay').firstChild.textContent='Ⅱ Пауза';
      timer=setInterval(()=>{
        if ($('tTop').hidden || !$('xorTree').open) return pause();
        show(visible+1);
        if (visible===columns.length) pause();
      },850);
    };
    $('xorTree').addEventListener('close',pause);
    return {draw,bounds,choose,pause,current:()=>columns[chosen].bits,init(){
      if (!columns.length) build(input.value);
    }};
  }
  return {create};
})();
