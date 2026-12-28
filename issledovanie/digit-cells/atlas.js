// Every index is below 24^9 < 2^42. No bitwise truncation of block numbers.
function mountDigitAtlas(mask){
  'use strict';
  const $=id=>document.getElementById(id);
  const {colors,symbols,rows}=phaseSample, width=67,height=68;
  const fmt=n=>n.toLocaleString('ru-RU');
  const light=hex=>{
    const c=parseInt(hex.slice(1),16);
    return 299*(c>>16)+587*((c>>8)&255)+114*(c&255)>=128000;
  };
  const bit=i=>i>7?1:0;
  const shades=colors.map(light);
  const decode=(s,k)=>k===24?s:s===0?k===3?2:k===5?4:-1:bit(s)+(k>=4&&shades[s]?2:0);
  const letters=k=>k===24?symbols:k===5?'0123.':k===4?'0123':k===3?'01.':'01';
  const at=(x,y)=>symbols.indexOf(rows[y]?.[x]??'?');
  const masks=[mask(3,0),mask(3,1)];
  function square(ctx,x,y,s,u,n=3,mono=false){
    const bg=mono&&s?(shades[s]?'#fff':'#000'):colors[s];
    ctx.fillStyle=bg;
    ctx.fillRect(x,y,n*u,n*u);
    if(!s)return;
    const glyph=n===3?masks[bit(s)]:mask(n,bit(s));
    ctx.fillStyle=shades[s]?(mono?'#000':'#07131e'):'white';
    for(let i=0;i<n*n;i++)if(glyph[i])ctx.fillRect(x+i%n*u,y+Math.floor(i/n)*u,u,u);
  }
  for(const [n,u,name] of [[3,1,'Поле ×3'],[3,2,'Лупа ×2'],[6,1,'Поле ×6']]){
    const fig=document.createElement('figure'),c=document.createElement('canvas'),label=document.createElement('figcaption');
    c.width=2*n*u+1;c.height=n*u;
    const ctx=c.getContext('2d');
    square(ctx,0,0,5,u,n);square(ctx,n*u+1,0,22,u,n);
    c.setAttribute('aria-label',name+' · ноль и единица');
    label.textContent=name+' · '+n*u+'×'+n*u;
    fig.append(c,label);$('stamps').append(fig);
  }

  const field=document.createElement('canvas'),map=$('lens-map');
  field.width=map.width;field.height=map.height;
  const ctx=field.getContext('2d'),counts=colors.map(()=>0);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const s=at(x,y);
    if(s>=0){square(ctx,x*6,y*6,s,2);counts[s]++}
    else if(rows[y][x]==='?'){
      ctx.fillStyle='#62737b';
      for(let i=1;i<5;i++){ctx.fillRect(6*x+i,6*y+i,1,1);ctx.fillRect(6*x+5-i,6*y+i,1,1)}
    }
  }
  counts.forEach((count,i)=>{
    const item=document.createElement('div'),c=document.createElement('canvas');
    c.width=c.height=3;square(c.getContext('2d'),0,0,i,1);
    item.append(c,symbols[i]+' · '+(i?bit(i):'∅')+' '+colors[i]+' × '+count);
    $('states').append(item);
  });
  const indexes=new Map();
  function catalog(k,n){
    const key=k+'-'+n;
    if(indexes.has(key))return indexes.get(key);
    let windows=0;
    const seen=new Map();
    for(let y=0;y<=height-n;y++)for(let x=0;x<=width-n;x++){
      let id=0;
      for(let i=0;i<n*n;i++){
        const s=at(x+i%n,y+Math.floor(i/n));
        const state=s<0?-1:decode(s,k);
        if(state<0){id=-1;break}
        id=id*k+state;
      }
      if(id<0)continue;
      if(!seen.has(id))seen.set(id,[]);
      seen.get(id).push([x,y]);windows++;
    }
    const ids=Array.from(seen.keys()).sort((a,b)=>a-b);
    const result={seen,ids,windows,total:k**(n*n)};
    indexes.set(key,result);
    return result;
  }
  const pageSize=16;
  let k,n,group,subset,id,match,index,limit,fixedBits;
  function unpack(v){
    const out=Array(n*n);
    for(let i=out.length-1;i>=0;i--){out[i]=v%k;v=Math.floor(v/k)}
    return out;
  }
  function encode(cells){return cells.reduce((total,s)=>total*k+s,0)}
  // Convert a rank in the complement to a catalog number without generating
  // the absent combinations. Each observed ID removes one rank.
  function numberAt(rank){
    if(subset==='backs')return encode(fixedBits.map((b,i)=>b+2*((rank>>(n*n-1-i))&1)));
    if(subset==='all')return rank;
    if(subset==='seen')return group.ids[rank];
    let lo=0,hi=group.ids.length;
    while(lo<hi){
      const m=Math.floor((lo+hi)/2);
      if(group.ids[m]-m<=rank)lo=m+1;else hi=m;
    }
    return rank+lo;
  }
  function diagram(c,v,point,large=false){
    const cells=unpack(v),u=large?24/n:n===3?6:8;
    c.width=c.height=3*n*u;
    const brush=c.getContext('2d');
    cells.forEach((value,i)=>{
      const x=i%n,y=Math.floor(i/n);
      const s=point?at(point[0]+x,point[1]+y):k===24?value:letters(k)[value]==='.'?0:[2,16,6,22][value];
      square(brush,3*x*u,3*y*u,s,u,3,!point&&(k===4||k===5));
    });
  }
  function showMatch(){
    const locations=group.seen.get(id)||[],point=locations[match];
    diagram($('motif'),id,point,true);
    const cells=unpack(id).map(v=>(k===4||k===5)&&v<4?String(v%2):letters(k)[v]);
    $('digits').textContent=Array.from({length:n},(_,r)=>cells.slice(r*n,(r+1)*n).join(' ')).join('\n');
    $('backs').disabled=cells.includes('.');
    $('backs').textContent=subset==='backs'?'Вернуть биты':'Все фоны этого блока';
    $('backCode').textContent=k===4||k===5?'Биты · '+unpack(id).map(s=>s===4?'.':s%2).join('')+'\nФон · '+unpack(id).map(s=>s===4?'.':s>1?1:0).join(''):'';
    $('hits').textContent='Вхождений · '+locations.length;
    $('coordinates').textContent=point?(match+1)+' / '+locations.length+' · X '+(46+point[0]*6)+' Y '+(18+point[1]*6):'В выборке нет';
    $('prevMatch').disabled=$('nextMatch').disabled=locations.length<2;
    const chart=map.getContext('2d');
    chart.clearRect(0,0,map.width,map.height);chart.drawImage(field,0,0);
    function outline([x,y],active){
      chart.lineWidth=active?2:1;
      chart.strokeStyle=active?'#ffe266':'#46ffce';
      const d=active?1:.5;
      chart.strokeRect(x*6-d,y*6-d,n*6+2*d,n*6+2*d);
    }
    locations.forEach(p=>outline(p,false));
    if(point)outline(point,true);
  }
  function show(rank,place=0){
    index=Math.min(limit-1,Math.max(0,rank));
    id=numberAt(index);match=place;
    const start=Math.floor(index/pageSize)*pageSize,end=Math.min(start+pageSize,limit);
    $('code').value=id;
    $('prevCode').disabled=index===0;$('nextCode').disabled=index===limit-1;
    $('prevPage').disabled=start===0;$('nextPage').disabled=end===limit;
    $('range').textContent=fmt(start+1)+'–'+fmt(end)+' из '+fmt(limit);
    const cards=document.createDocumentFragment();
    for(let r=start;r<end;r++){
      const v=numberAt(r),button=document.createElement('button'),c=document.createElement('canvas');
      const hits=group.seen.get(v)?.length||0;
      diagram(c,v,null);
      button.setAttribute('aria-pressed',String(v===id));
      button.setAttribute('aria-label','№ '+v+' · Вхождений '+hits);
      button.append(c,'№ '+v+' · '+hits);
      button.onclick=()=>show(r);
      cards.append(button);
    }
    $('patterns').replaceChildren(cards);
    showMatch();
  }
  function reset(v=0,place=0){
    k=Number($('abc').value);n=Number($('block').value);
    group=catalog(k,n);
    const {total,ids,windows}=group;
    $('code').max=total-1;
    $('subset').options[2].disabled=ids.length===total;
    if(ids.length===total&&$('subset').value==='missing')$('subset').value='all';
    const backgrounds=$('subset').querySelector('[value=backs]');
    backgrounds.disabled=k!==4||fixedBits?.length!==n*n;
    if(backgrounds.disabled&&$('subset').value==='backs')$('subset').value='all';
    subset=$('subset').value;
    limit=subset==='backs'?2**(n*n):subset==='all'?total:subset==='seen'?ids.length:total-ids.length;
    $('totals').textContent='На снимке '+fmt(ids.length)+' из '+fmt(total)+' · Проверено окон '+fmt(windows)+' · Не встретилось '+fmt(total-ids.length);
    show(v,place);
  }
  function go(v,place=0){$('subset').value='all';reset(v,place)}
  for(const name of ['abc','block','subset'])$(name).onchange=()=>reset();
  $('backs').onclick=()=>{
    if(subset==='backs'){
      $('abc').value='2';
      go(parseInt(fixedBits.join(''),2));
      return;
    }
    fixedBits=unpack(id).map(s=>k===24?bit(s):s%2);
    $('abc').value='4';
    $('subset').querySelector('[value=backs]').disabled=false;
    $('subset').value='backs';
    reset();
  };
  $('code').onchange=()=>{
    const v=$('code').valueAsNumber;
    if(Number.isSafeInteger(v)&&v>=0&&v<group.total)go(v);else $('code').value=id;
  };
  $('code').onkeydown=e=>{if(e.key==='Enter')$('code').blur()};
  for(const [prefix,delta] of [['prev',-1],['next',1]]){
    $(prefix+'Code').onclick=()=>show(index+delta);
    $(prefix+'Page').onclick=()=>show((Math.floor(index/pageSize)+delta)*pageSize);
    $(prefix+'Match').onclick=()=>{const l=group.seen.get(id).length;match=(match+l+delta)%l;showMatch()};
  }
  function coord(c,e,w,h){
    const rect=c.getBoundingClientRect();
    return [Math.floor((e.clientX-rect.left)*w/rect.width),Math.floor((e.clientY-rect.top)*h/rect.height)];
  }
  $('motif').onclick=e=>{
    const [x,y]=coord($('motif'),e,n,n);
    if(subset==='backs'){show(index^(1<<(n*n-1-y*n-x)));return}
    const cells=unpack(id);cells[y*n+x]=(cells[y*n+x]+1)%k;go(encode(cells));
  };
  map.onclick=e=>{
    const [x,y]=coord(map,e,width,height);
    if(x+n>width||y+n>height){$('coordinates').textContent='Блок выходит за выборку';return}
    const cells=Array.from({length:n*n},(_,i)=>at(x+i%n,y+Math.floor(i/n)));
    if(cells.includes(-1)){$('coordinates').textContent='Блок выходит за выборку';return}
    if(cells.includes(0)&&(k===2||k===4)){$('abc').value=String(k+1);k++}
    const v=encode(cells.map(s=>decode(s,k)));
    go(v,catalog(k,n).seen.get(v).findIndex(p=>p[0]===x&&p[1]===y));
  };
  for(const opt of $('abc').options)for(const side of [2,3]){
    const data=catalog(Number(opt.value),side),tr=document.createElement('tr');
    const link=document.createElement('button');
    link.textContent=opt.text;
    link.onclick=()=>{
      $('block').value=side;$('abc').value=opt.value;$('subset').value='seen';reset();
      $('block').scrollIntoView({block:'center'});
    };
    for(const entry of [link,side+'×'+side,fmt(data.windows),fmt(data.seen.size),fmt(data.total)]){
      const td=document.createElement('td');td.append(entry);tr.append(td);
    }
    $('census').append(tr);
  }
  reset(12);
}
