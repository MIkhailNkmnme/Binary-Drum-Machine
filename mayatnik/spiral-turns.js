(() => {
  'use strict';
  const {spiralRing,spiralPoint:point,snakeBend,snakeTail,lastInnerSnake,snakeCounts:counts,drawVisits}=window.RhombLevelScale;
  const content=document.querySelector('#content'),dialog=document.querySelector('dialog');
  const params=new URLSearchParams(location.search);
  const limit=65536;
  let n=Math.min(limit,Math.max(1,Math.floor(Number(params.get('n'))||30)));
  let mirror=params.get('mirror')==='1',firstRing=Math.min(128,Math.max(1,Math.floor(Number(params.get('ring'))||1))),firstNumber=0;
  const mode=()=>mirror?'snakesBack':'snakes';
  const gridColor='#395266',ink='#e2f6ff',cyan='#78dcff',mint='#75efc4',gold='#ffda77';
  const pair=p=>'('+p.x+', '+p.z+')';
  const range=(a,b)=>a===b?String(a):a+'–'+b;
  const link=(i,kind,layer=false)=>'level-scale.html?v=1264&display=excel&excel3d=1&excelMode='+kind+
    '&n='+Math.max(1,n,i)+'&excelMoves=0&excelOnes=1&excelTurn='+i+'&excelRow='+kind+'.'+(i+1)+
    (layer?'&excelLayer='+i:'')+'&excelCamera=0,1.5707963267948966,'+
    (layer&&kind==='snakes'&&i>=169&&i<=lastInnerSnake?1.5:1)+',1,0.5';
  function history(i,end,kind){
    return Array.from({length:end+1},(_,k)=>point(i,k,kind));
  }
  const direction=(a,b)=>a.x<b.x?'→':a.x>b.x?'←':a.z<b.z?'↓':'↑';
  function segments(path,from){
    const runs=[];
    for(let k=from;k<path.length;k++){
      const arrow=direction(path[k-1],path[k]),last=runs.at(-1);
      if(last&&last.arrow===arrow)last.end=k;
      else runs.push({arrow,start:k,end:k});
    }
    return runs;
  }
  const countText=c=>c+' '+(c%100>=11&&c%100<=14?'шагов':c%10===1?'шаг':c%10>=2&&c%10<=4?'шага':'шагов');
  function runList(path,from){
    return segments(path,from).map(({arrow,start,end})=>
      '<div class="run"><b>'+arrow+'</b><span>'+countText(end-start+1)+'</span><small>№ '+range(start,end)+'</small></div>').join('');
  }

  // Цифра в клетке — номер хода, стрелка на границе ведёт к следующему ходу.
  function draw(canvas,{path,from,r,focus=0,bits},size){
    const dim=2*r+1,scale=Math.min(3,Math.max(2,devicePixelRatio||1));
    canvas.width=canvas.height=Math.round(size*scale);
    const ctx=canvas.getContext('2d');
    ctx.scale(scale,scale);
    const cell=(size-4)/dim,mid=size/2;
    const xy=p=>[mid+p.x*cell,mid+p.z*cell];
    const small=cell<14;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.strokeStyle=gridColor;ctx.lineWidth=.7;
    if(cell>=5)for(let j=0;j<=dim;j++){
      const off=2+j*cell;
      ctx.beginPath();ctx.moveTo(2,off);ctx.lineTo(size-2,off);
      ctx.moveTo(off,2);ctx.lineTo(off,size-2);ctx.stroke();
    }
    const last=path.length-1;
    for(let k=0;k<=last;k++){
      const [x,y]=xy(path[k]),start=k===Math.max(0,from-1),end=k===last&&last>0,old=k<from-1;
      if(path[k+8]?.repeatAt===k)continue;
      const color=end?gold:start?mint:k===focus&&k>0?'#e6b1ff':old?'#718da3':cyan;
      const h=cell*(small?.48:.455);
      ctx.fillStyle=end?'#634e21':start?'#124d46':k===focus&&k>0?'#44315a':old?'#13293a':'#17445b';
      const hit=path[k].repeatAt!=null;
      if(bits)ctx.fillStyle=(last-k)%2?'#145643':'#243e52';
      if(hit)ctx.fillStyle='#e92537';
      ctx.fillRect(x-h,y-h,2*h,2*h);
      if(!small&&(end||start||k===focus)){
        ctx.strokeStyle=color;ctx.lineWidth=1.4;ctx.strokeRect(x-h,y-h,2*h,2*h);
      }
      const font=Math.min(18,cell*(k<10?.39:k<100?.32:k<1000?.26:.20));
      if(font>=7){
        ctx.fillStyle=hit||bits?'#fff':color;ctx.font='bold '+font+'px ui-monospace,Consolas,monospace';
        const bit=(last-k)%2;
        if(hit)drawVisits(ctx,path[k].visits??2,bit,x,y+.6,cell*.68);
        else ctx.fillText(bits?bit:k,x,y+.6,cell*.8);
      }
    }
    // Треугольная головка указывает в сторону движения, в том числе на входе в виток.
    for(let k=Math.max(1,from);k<=last;k++){
      if(k>1&&path[k+8]?.repeatAt===k)continue;
      const a=path[k-1],b=path[k],[u,v]=xy(a);
      const dx=b.x-a.x,dz=b.z-a.z;
      const len=Math.min(21,cell*(small?.85:bits||path[last].repeatAt!=null?.29:.45)),tip=len*.39;
      ctx.save();ctx.translate(u+dx*cell/2,v+dz*cell/2);ctx.rotate(Math.atan2(dz,dx));
      ctx.fillStyle=k===last?gold:k===from?mint:ink;
      ctx.beginPath();ctx.moveTo(-len/2,-tip*.27);ctx.lineTo(len/2-tip,-tip*.27);
      ctx.lineTo(len/2-tip,-tip*.78);ctx.lineTo(len/2,0);ctx.lineTo(len/2-tip,tip*.78);
      ctx.lineTo(len/2-tip,tip*.27);ctx.lineTo(-len/2,tip*.27);ctx.closePath();ctx.fill();
      ctx.restore();
    }
  }
  let diagrams=[];
  function diagram(label,path,from,r,size,focus,bits=false){
    const id=diagrams.push({label,path,from,r,size,focus,bits})-1;
    return '<button class="diagram" data-diagram="'+id+'" style="width:'+size+'px" aria-label="Увеличить · '+label+'"><canvas></canvas></button>';
  }
  function showDiagram(index){
    const d=diagrams[index];
    dialog.querySelector('strong').textContent=d.label;
    draw(dialog.querySelector('canvas'),d,Math.max(800,Math.min(1800,d.r*60)));
    dialog.showModal();
  }
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  function legend(){
    return '<div class="legend"><strong>Вид сверху</strong><b>+X →　+Z ↓</b><span class="start">Начало участка</span><span class="end">Последний ход</span><span>Нажмите на схему для увеличения</span></div>';
  }
  function pages(first,last,max,step,unit){
    return '<div class="pages"><label>'+unit+' <input type="number" min="'+(unit==='Виток'?1:0)+'" max="'+max+'" value="'+first+'" data-first></label>'+
      '<div class="picks"><button data-delta="-'+step+'" '+(first<=(unit==='Виток'?1:0)?'disabled':'')+'>← Назад</button>'+
      '<button data-delta="'+step+'" '+(last>=max?'disabled':'')+'>Далее →</button></div></div>';
  }
  function rings(){
    const last=Math.min(128,firstRing+3);
    let rows='';
    if(firstRing===1)rows='<tr><th scope="row"><div class="name">Центр</div><div class="metric">1 × 1</div></th><td>'+
      diagram('Центр · 0',[{x:0,z:0}],1,0,58)+'</td><td><strong>0</strong><p>Исходная клетка. Шагов пока нет.</p></td></tr>';
    for(let r=firstRing;r<=last;r++){
      const side=2*r+1,from=(side-2)**2,end=side**2-1;
      const path=history(0,end,'stairs');
      rows+='<tr><th scope="row"><div class="name">Виток '+r+'</div><div class="metric">'+side+' × '+side+
        '</div><strong>Ходы '+range(from,end)+'</strong><br><small>+'+8*r+' клеток · всего '+(end+1)+'</small></th><td>'+
        diagram('Виток '+r+' · ходы '+range(from,end),path,from,r,Math.min(398,side*40+18))+
        '</td><td>'+runList(path,from)+'<p class="result"><span class="start">'+pair(path[from-1])+'</span> → <span class="end">'+pair(path[end])+'</span></p>'+
        (end<=limit?'<a href="'+link(end,'stairs',true)+'">Рассмотреть в 3D ↗</a>':'')+'</td></tr>';
    }
    return '<p class="intro">Одна непрерывная спираль, как в «Лестнице». Каждый виток добавляет по одной клетке вокруг предыдущего квадрата. Числа на схемах обозначают номера ходов.</p>'+
      legend()+'<table><thead><tr><th>Виток и размер</th><th>Путь по клеткам</th><th>Направление и длина</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      pages(firstRing,last,128,4,'Виток')+'<p>Виток <strong>r</strong> содержит <strong>8r</strong> ходов. Его границы — от (2r − 1)² до (2r + 1)² − 1 включительно.</p>';
  }
  function numbers(){
    const last=Math.min(n,firstNumber+9);
    const tail=i=>!mirror&&i>=9&&i<=lastInnerSnake?snakeTail(i,mode(),-1):null;
    let rows='';
    for(let i=firstNumber;i<=last;i++){
      const path=history(i,i,mode()),inside=tail(i);
      if(inside)for(const [step,cell] of inside)path[step]=cell;
      const p=path[i],r=inside?1:spiralRing(i);
      const prev=i?(tail(i-1)?.get(i-1)??point(i-1,i-1,mode())):null;
      const dist=prev?Math.abs(p.x-prev.x)+Math.abs(p.z-prev.z):0;
      const runs=segments(path,1);
      rows+='<tr><th scope="row"><div class="name">Число '+i+'</div><div class="metric">Ряд '+(i+1)+'</div><small>'+
        (inside?'Край 3×3 · '+countText(i):r?'Виток '+r+' · '+countText(i):'Верхний ноль')+'</small></th><td>'+
        diagram('Число '+i+' · ряд '+(i+1),path,1,r,inside?196:Math.min(382,(2*r+1)*42+12),0,!!inside)+'</td><td>'+
        (i?'<div class="accent">'+runs.slice(0,10).map(s=>s.arrow+' '+(s.end-s.start+1)).join('　')+(runs.length>10?' …':'')+'</div>':'')+
        '<p class="result">Конечный ноль <strong class="end">'+pair(p)+'</strong></p>'+
        (inside?'<strong style="color:#ff8585">'+counts(i)+'</strong>':'')+
        (prev?'<p>От '+pair(prev)+' по X и Z — <strong class="'+(dist===1?'start':'end')+'">'+countText(dist)+'</strong></p>':'')+
        '<a href="'+link(i,mode(),true)+'">Открыть ряд в 3D ↗</a></td></tr>';
    }
    return '<p class="intro">Каждое число начинает в центре своей плоскости. В «Змеях · 3 −Z» числа 9–'+lastInnerSnake+' продолжают путь внутри 3×3. Для них показаны биты, для остальных — номера ходов. Расстояние между концами соседних рядов считаем по клеткам X и Z.</p>'+
      '<div class="pages"><label>Вариант <select data-mirror><option value="0">Змеи · 3 −Z</option><option value="1" '+(mirror?'selected':'')+'>Змеи · 3 +Z</option></select></label>'+
      '<label>До числа <input type="number" data-count min="1" max="'+limit+'" value="'+n+'"></label><button data-jump>Начать с числа 7</button></div>'+
      legend()+'<table><thead><tr><th>Число и ряд</th><th>Ходы из центра</th><th>Повороты и конец пути</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      pages(firstNumber,last,n,10,'Число');
  }
  function jump(){
    const paths=[
      ['1. Линия конечных нулей',history(0,9,'stairs'),'Если продолжить линию нулей 0–8 по той же спирали, следующий ноль окажется слева от восьмого.'],
      ['2. Путь числа 8',history(8,9,'snakes'),'Число 8 уже остановилось. Если сделать ещё шаг по его спирали, он пойдёт вниз.'],
      ['3. Путь числа 9',[...history(9,8,'snakes'),snakeBend(9,'snakes',-1)],'С шага 8 ноль возвращается вниз в клетку первого шага. Красным отмечены два нуля в одной клетке.']
    ];
    return '<p class="intro">Вариант «Змеи · 3 −Z». На первых двух схемах ход 9 показан для сравнения. Третья схема показывает реальное построение числа 9.</p>'+
      legend()+'<div class="compare">'+paths.map(([title,path,text])=>'<article><h3>'+title+'</h3>'+
      diagram(title,path,1,2,314,8)+'<strong class="end">'+pair(path[8])+' '+direction(path[8],path[9])+' '+pair(path[9])+'</strong><p>'+text+'</p></article>').join('')+
      '</div><p class="note">У числа 8 конечный ноль в <strong>(−1, 1)</strong>. У числа 9 он в <strong>(−1, 0)</strong>. Сверху эти клетки соседние. В 3D они находятся в разных слоях.</p>'+
      '<a href="#numbers" data-jump>Сравнить ряды 8–11 →</a>　<a href="#bend">Повернуть шаг 9 →</a>';
  }
  function bend(){
    const original=history(9,9,'snakes'),turned=original.slice();
    turned[9]=snakeBend(9,'snakes',1);
    let cards='';
    for(let i=9;i<=lastInnerSnake;i++){
      const path=history(i,8,'snakes').concat([...snakeTail(i,'snakes',-1).values()]);
      const title='Число '+i+' · ряд '+(i+1);
      cards+='<article id="snake-'+i+'"><h3><a href="'+link(i,'snakes',true)+'">'+title+' ↗</a></h3>'+
        diagram(title,path,1,1,174,0,true)+'<p>'+counts(i)+'</p></article>';
    }
    const url=link(9,'snakes',true);
    const card=(title,path,href,description)=>'<article><h3>'+title+'</h3>'+
      diagram(title,path,1,2,314,8)+'<strong class="end">'+pair(path[8])+' '+direction(path[8],path[9])+' '+pair(path[9])+'</strong>'+
      '<p>'+description+'</p><a href="'+href+'">Открыть в 3D ↗</a></article>';
    const grid='<div class="compare" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))">';
    const jumps=Array.from({length:(lastInnerSnake-8)/8},(_,j)=>'<button data-go="'+(j*8+9)+'">'+(j*8+9)+'–'+(j*8+16)+'</button>').join('');
    return '<p class="intro">«Змеи · 3 −Z». После восьмого шага путь продолжается по краю 3×3. Красным выделены повторные попадания. Жёлтая стрелка показывает последний шаг. Нажмите на схему для увеличения или на заголовок для перехода в 3D.</p>'+
      '<div class="legend"><a href="'+link(256,'snakes',true)+'">Число 256 в 3D · 8 × 32 + 1 ↗</a>'+
      '<a href="'+link(lastInnerSnake,'snakes',true)+'">Число '+lastInnerSnake+' в 3D · 8 × 36 + 1 ↗</a></div>'+
      '<div class="pages"><div class="picks">'+jumps+'</div></div>'+
      '<div class="compare inner-snakes">'+cards+
      '</div><h2 style="margin:20px 0 10px">Число 9 · варианты выхода за границу</h2>'+grid+
      card('Исходный путь',original,url+'&excelBends=off','После восьмого шага ноль уходит влево.')+
      card('Конец ↻ 90°',turned,url+'&excelBends=snakes.10.1','Ноль уходит вверх в свободную клетку.')+
      '</div>';
  }
  function render(){
    const section=location.hash.slice(1),view=['numbers','jump','bend'].includes(section)?section:'rings';
    diagrams=[];
    document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
    document.querySelector('#back').href=link(n,mode()).replace('0,1.5707963267948966','-0.73,0.25');
    content.innerHTML=view==='numbers'?numbers():view==='jump'?jump():view==='bend'?bend():rings();
    content.querySelectorAll('[data-diagram]').forEach(button=>{
      const d=diagrams[button.dataset.diagram];draw(button.firstChild,d,d.size);
    });
    const target=view==='bend'&&document.getElementById('snake-'+params.get('start'));
    if(target)target.scrollIntoView();
    else scrollTo(0,0);
  }
  content.onclick=e=>{
    const b=e.target.closest('button,a');
    if(!b)return;
    if(b.hasAttribute('data-go'))return document.getElementById('snake-'+b.dataset.go).scrollIntoView();
    if(b.hasAttribute('data-diagram'))return showDiagram(+b.dataset.diagram);
    if(b.hasAttribute('data-jump')){
      e.preventDefault();firstNumber=7;n=Math.max(n,10);
      if(location.hash!=='#numbers'){mirror=false;location.hash='numbers';return;}
    }else if(b.hasAttribute('data-delta')){
      const step=+b.dataset.delta;
      if(location.hash==='#numbers')firstNumber=Math.max(0,firstNumber+step);
      else firstRing=Math.max(1,firstRing+step);
    }else return;
    render();
  };
  content.onchange=e=>{
    const b=e.target;
    if(!b.validity.valid||b.value===''){render();return;}
    if(b.hasAttribute('data-count')){n=+b.value;firstNumber=Math.min(n,firstNumber);}
    if(b.hasAttribute('data-mirror'))mirror=b.value==='1';
    if(b.hasAttribute('data-first')){
      if(location.hash==='#numbers')firstNumber=+b.value;
      else firstRing=+b.value;
    }
    render();
  };
  window.addEventListener('hashchange',render);
  render();
})();
