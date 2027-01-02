'use strict';
(()=>{
  const $=id=>document.getElementById(id),m=AxisPairs,fmt=n=>n.toLocaleString('ru-RU');
  const toBits=text=>Array.from(new TextEncoder().encode(text),b=>b.toString(2).padStart(8,'0')).join('');
  function toText(bits){
    if(bits.length%8)throw Error('Для текста нужны целые байты');
    const bytes=Uint8Array.from(bits.match(/.{8}/g)||[],s=>parseInt(s,2));
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
    catch{throw Error('Биты не образуют текст UTF-8')}
    if(text.includes('\r')||toBits(text)!==bits)throw Error('Сохраните двоичный режим для точной передачи');
    return text;
  }
  let mode='bits',base,axis,capacity;
  function read(){
    const value=$('message').value;
    if(mode==='text')return toBits(value);
    if(/[^01]/.test(value))throw Error('Для записи битов используйте только 0 и 1');
    return value;
  }
  function draw(file){
    const r=base.radius,lines=file.split('\n'),ds=[];
    for(let d=1;d<=r&&ds.length<12;d++)if(axis[r+d]==='.')ds.push(d);
    $('matrix').replaceChildren();
    if(!ds.length){$('caption').textContent='В этом кубе на осях нет свободных пар.';return}
    const table=document.createElement('table'),head=table.insertRow();
    for(const x of ['±d',...ds])head.appendChild(document.createElement('th')).textContent=x;
    lines.forEach((line,i)=>{
      const row=table.insertRow();
      row.appendChild(document.createElement('th')).textContent='XYZ'[i];
      for(const d of ds){
        const td=row.insertCell();
        if(line[r+d]==='.')td.textContent='· ·';
        else{
          td.appendChild(document.createElement('b')).textContent=line[r-d];
          td.append(' ');
          td.appendChild(document.createElement('i')).textContent=line[r+d];
        }
      }
    });
    $('matrix').append(table);
    $('caption').textContent='Первые расстояния с пустотами. Слева −d, справа +d. Читаем по столбцам сверху вниз.';
  }
  function update(){
    $('download').hidden=true;$('error').textContent='';$('status').textContent='';
    $('matrix').replaceChildren();$('caption').textContent='';
    const n=Number($('n').value);
    if(!Number.isInteger(n)||n<1||n>256){
      $('error').textContent='Введите N от 1 до 256';
      for(const key of ['per','cells','total','bytes'])$(key).textContent='—';
      $('ray').hidden=$('space').hidden=$('flat').hidden=true;$('bounds').textContent='';$('fill').disabled=true;base=null;
      return;
    }
    if(base?.n!==n){
      const ray=RayMinimum.ray(n);
      base=Reversible.decodeRay(ray);axis=m.layout(base);capacity=m.capacity(axis);
      $('bar').value=n;
      $('fill').disabled=capacity===0;
      $('ray').hidden=$('space').hidden=$('flat').hidden=false;
      $('space').href='space.html?v=1&mode=4&n='+n;
      $('ray').href='data:text/plain,'+ray;$('ray').download='ray-'+n+'.txt';
      $('flat').href='pairs-2d.html?v=1&n='+n;
      history.replaceState(null,'','?v=2&n='+n);
    }
    $('per').textContent=fmt(capacity/3);$('cells').textContent=fmt(2*capacity);
    $('total').textContent=fmt(capacity);$('bytes').textContent=fmt(Math.floor(capacity/8));
    const inside=capacity-3*(axis.length-axis.replace(/\.+$/,'').length);
    $('bounds').textContent='Оси от −'+fmt(base.radius)+' до +'+fmt(base.radius)+' · между крайними занятыми клетками '+fmt(inside)+' бит · остаток сверх полных байтов '+capacity%8+' бит';
    try{
      const bits=read();
      if(bits.length>capacity)throw Error('Нужно '+fmt(bits.length)+' бит. Не хватает '+fmt(bits.length-capacity)+'. Увеличьте N или сократите сообщение.');
      const file=m.encode(axis,bits),back=m.split(file);
      if(back.bits!==bits||back.axis!==axis)throw Error('Ошибка обратной проверки');
      $('status').textContent='Записано и прочитано '+fmt(bits.length)+' из '+fmt(capacity)+' бит · свободно '+fmt(capacity-bits.length)+' · расхождений 0';
      $('status').className='good';
      $('download').href='data:text/plain;charset=utf-8,'+encodeURIComponent(file);
      $('download').download='xyz.txt';$('download').hidden=false;
      draw(file);
    }catch(e){$('error').textContent=e.message;draw(m.encode(axis,''))}
  }
  $('flat').onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    try{
      const bits=read();
      if(bits.length>capacity)throw Error('Сообщение не помещается в этот срез');
      sessionStorage.setItem('pairs-2d-transfer',m.encode(axis,bits));
      location.assign($('flat').href+'#transfer');
    }catch(err){$('error').textContent=err.message}
  };
  $('mode').onchange=()=>{
    try{
      const bits=read();
      $('message').value=mode==='bits'?toText(bits):bits;
      mode=$('mode').value;update();
    }catch(e){$('mode').value=mode;$('error').textContent=e.message}
  };
  $('fill').onclick=()=>{
    mode=$('mode').value='bits';
    $('message').value=Array.from({length:capacity},(_,i)=>'11010010'[i%8]).join('');
    update();
  };
  $('clear').onclick=()=>{$('message').value='';update()};
  $('file').onchange=async()=>{
    const file=$('file').files[0];if(!file)return;
    $('file').value='';
    try{
      if(file.size>40000)throw Error('Размер превышает три оси при N = 256');
      const restored=m.restore(await file.text());
      $('n').value=restored.base.n;
      mode=$('mode').value='bits';$('message').value=restored.bits;update();
      $('status').textContent='Восстановлено N = '+restored.base.n+' · '+$('status').textContent;
    }catch(e){$('error').textContent='Файл не открыт. '+e.message}
  };
  document.querySelector('.file').onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}
  };
  $('message').oninput=$('n').oninput=update;
  $('bar').oninput=()=>{$('n').value=$('bar').value;update()};
  const n=Number(new URLSearchParams(location.search).get('n')||256);
  $('n').value=n;
  $('message').value=n<6?'':n<12?'101100':'100110010110';
  update();
})();
