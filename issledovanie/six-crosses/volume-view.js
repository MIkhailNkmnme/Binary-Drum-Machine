'use strict';
(()=>{
  const $=id=>document.getElementById(id),v=VolumePairs,fmt=x=>x.toLocaleString('ru-RU');
  let base,m,r,d,word;
  const message=i=>Number(word[i%word.length]);
  function build(){
    const n=Number($('n').value);
    if(!Number.isInteger(n)||n<1||n>256){$('warning').textContent='Введите целое N от 1 до 256. Показан предыдущий куб.';return}
    $('size').value=n;
    base=Reversible.decodeRay(RayMinimum.ray(n));r=base.radius;
    m=v.map(2*r+1,Reversible.expand(base),(a,i)=>a[i+3]);
    const axial=RayMinimum.antenna(n),length=axial.replaceAll('.','').length;
    const unit=k=>k%10===1&&k%100!==11?'бит':k%10>=2&&k%10<=4&&(k%100<12||k%100>14)?'бита':'бит';
    $('length').textContent='(сторона куба — '+fmt(m.s)+' '+unit(m.s)+')';
    const merged=RayMinimum.ray(n).length;
    const occupied=2*merged-1;
    $('lengths').textContent='До заполнения на центральной оси '+fmt(occupied)+' '+unit(occupied)+' и '+fmt(m.s-occupied)+' пустых позиций. После заполнения '+fmt(m.s)+' '+unit(m.s)+'.';
    $('antenna').textContent='По продольной оси одной антенны от центра · '+(axial.length<=39?axial.replaceAll('.','·')+' · ':'')+fmt(length)+' '+unit(length)+'. На одном луче фигуры 4 · '+fmt(merged)+' '+unit(merged)+'.';
    $('radius').textContent='От центра до грани '+fmt(r)+' шагов · сторона '+fmt(r)+' + 1 + '+fmt(r)+' = '+fmt(m.s);
    $('side').textContent=fmt(m.s);$('occupied').textContent=fmt(base.occupied);
    $('empty').textContent=fmt(m.capacity*2);$('total').textContent=fmt(m.capacity);
    $('bytes').textContent='Полных байтов '+fmt(Math.floor(m.capacity/8))+' · остаток '+m.capacity%8+' бит · всего клеток '+fmt(m.s**3);
    $('bit').max=m.capacity;$('bit').disabled=!m.capacity;
    // Первый доступный бит в плоскости z=1 с x,y>0, иначе первая пара.
    d=m.capacity?m.locate(0):0;
    if(r){
      const candidate=v.address(m.s,1,1,1),index=m.pair(candidate,()=>0)[2];
      if(index>=0)d=candidate;
      else if(candidate<m.h){
        for(let x=2;x<=Math.min(12,r);x++)if(m.pair(candidate+x-1,()=>0)[2]>=0){d=candidate+x-1;break}
      }
    }
    history.replaceState(null,'','?v=3&n='+n);
    draw();
  }
  function draw(){
    if(!m)return;
    const input=$('word').value;
    if(!/^[01]+$/.test(input)){
      $('warning').textContent='Нужны биты 0 или 1. Показана предыдущая запись.';return;
    }
    word=input;$('warning').textContent='';
    const [a,b,i]=m.pair(d,message),[x,y,z]=v.xyz(m.s,d),read=v.split(a,b);
    $('bit').value=i<0?'':i+1;
    $('result').textContent=i<0?(d?'Одинаковые биты '+a+b+' · клетки фигуры сохранены':'Центр · одна клетка, запись запрещена'):
      'Бит № '+fmt(i+1)+' · пара '+a+b+' → '+read.data+' · после чтения остаются две пустоты';
    const half=Math.min(11,r),w=2*half+1;
    const clamp=c=>Math.max(half-r,Math.min(r-half,c));
    $('caption').textContent=(w<m.s?'Фрагменты '+w+' × '+w:'Срезы целиком')+' · '+(z===0?'обе клетки в одной плоскости Z = 0':'плоскости Z = −'+z+' и Z = +'+z);
    for(const sign of [-1,1]){
      const grid=$(sign<0?'negative':'positive');
      $(sign<0?'low':'high').textContent=(sign<0?'−d':' +d')+'   ('+[sign*x,sign*y,sign*z].join(', ')+')';
      const cx=sign*clamp(x),cy=sign*clamp(y);
      grid.style.gridTemplateColumns='repeat('+w+',1fr)';
      const fragment=document.createDocumentFragment();
      for(let yy=cy+half;yy>=cy-half;yy--)for(let xx=cx-half;xx<=cx+half;xx++){
        const p=v.address(m.s,xx,yy,sign*z),[left,right,index]=m.pair(Math.abs(p),message);
        const original=base.cube.get(Reversible.canonical(xx,yy,sign*z))??null;
        const decoded=v.split(left,right);
        if(decoded.cell!==original||(index>=0&&decoded.data!==message(index)))throw Error('Расхождение в срезе');
        const value=$('stage').value==='before'?original:$('stage').value==='after'?decoded.cell:p<0?left:right;
        const el=document.createElement('span');
        el.textContent=value===null?'·':value;
        el.className=value===null?'blank':index>=0?'data':value?'one':'zero';
        if(p===sign*d)el.classList.add('picked');
        el.title='('+[xx,yy,sign*z].join(', ')+')'+(index<0?' · фигура':' · бит № '+fmt(index+1));
        el.dataset.address=Math.abs(p);fragment.append(el);
      }
      grid.replaceChildren(fragment);
      grid.onclick=e=>{
        if(e.target.dataset.address!==undefined){d=Number(e.target.dataset.address);draw()}
      };
    }
  }
  $('bit').oninput=()=>{
    const i=Number($('bit').value)-1;
    if(!Number.isSafeInteger(i)||i<0||i>=m.capacity){$('warning').textContent='Введите номер от 1 до '+fmt(m.capacity);return}
    d=m.locate(i);draw();
  };
  $('word').oninput=$('stage').onchange=draw;
  $('n').oninput=build;
  $('size').oninput=()=>{$('n').value=$('size').value;build()};
  const n=Number(new URLSearchParams(location.search).get('n')||6);
  $('n').value=Number.isInteger(n)&&n>0&&n<=256?n:6;
  build();
})();
