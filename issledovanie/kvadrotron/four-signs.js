// Точный поиск прямоугольных знаков на исходной клеточной сетке.
'use strict';
const FourSigns=(()=>{
 // По пять рядов сверху вниз. Старший бит каждого ряда находится слева.
 const sets={
  'Цифры':{'0':'75557','1':'26227','2':'71747','3':'71717','4':'55711','5':'74717','6':'74757','7':'71222','8':'75757','9':'75717'},
  'А–Я':{
   А:'25755',Б:'74757',В:'65656',Г:'74444',Д:[14,10,10,31,17],Е:'74647',Ё:'52747',
   Ж:[21,21,14,21,21],З:'71717',И:[17,19,21,25,17],Й:[10,4,19,21,25],К:'55655',Л:'35555',
   М:[17,27,21,17,17],Н:'55755',О:'75557',П:'75555',Р:'75744',С:'74447',Т:'72222',У:'55717',
   Ф:[4,31,21,31,4],Х:'55255',Ц:[18,18,18,31,1],Ч:'55711',Ш:[21,21,21,21,31],
   Щ:[21,21,21,31,1],Ъ:[24,8,14,9,14],Ы:[17,17,29,21,29],Ь:'44757',Э:'71317',
   Ю:[23,21,29,21,23],Я:'75735'
  },
  'A–Z':{
   A:'25755',B:'65656',C:'74447',D:'65556',E:'74647',F:'74644',G:[15,16,23,17,15],
   H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',M:[17,27,21,17,17],N:[17,25,21,19,17],
   O:'75557',P:'75744',Q:[14,17,21,18,13],R:'75655',S:'74717',T:'72222',U:'55557',
   V:'55552',W:[17,17,21,21,10],X:'55255',Y:'55222',Z:'71247'
  },
  'Символы':{
   '+':'02720','−':'00700','×':'50205','=':'07070','/':'11244','\\':'44211','?':'71202','!':'22202',
   '↑':'27222','↓':'22272','←':[4,8,31,8,4],'→':[4,2,31,2,4],'#':[10,31,10,31,10],
   '%':[25,26,4,11,19],'*':[4,21,14,21,4],'◇':[4,10,17,10,4],'□':[31,17,17,17,31],
   '△':[4,10,10,17,31],'♥':[10,31,31,14,4]
  }
 };
 const bank=[];
 for(const [group,letters] of Object.entries(sets))for(const [name,rows] of Object.entries(letters)){
  const w=typeof rows==='string'?3:5;
  bank.push({name,group,rows:Array.from(rows,n=>(+n).toString(2).padStart(w,'0'))});
 }
 function plane({ink,channels,values,mask,w}){
  const bits=new Int8Array(ink.length);
  for(let i=0;i<bits.length;i++)bits[i]=ink[i]&channels?Number(values[mask[i]]>0):-1;
  return {bits,w};
 }
 function capture({w,bits},x,y,width,height){
  const rows=[];
  for(let r=y;r<y+height;r++){
   let row='';
   for(let i=r*w+x;i<r*w+x+width;i++)row+=bits[i]<0?'.':bits[i];
   rows.push(row);
  }
  return rows;
 }
 // Каждому столбцу соответствуют пять битов, от верхнего к нижнему.
 // Код прямоугольника содержит все 15 или 25 бит. Пустота прерывает полосу.
 function scan({bits,w},patterns){
  const groups=new Map();
  for(const p of patterns){
   const width=p.rows[0].length;
   if(!groups.has(width))groups.set(width,new Map());
   const table=groups.get(width);
   let key=0;
   for(let x=0;x<width;x++)for(const row of p.rows)key=2*key+Number(row[x]);
   if(table.has(key))table.get(key).name+=' / '+p.name;
   else table.set(key,{...p,hits:[]});
  }
  const narrow=groups.get(3),wide=groups.get(5);
  for(let y=0;y<=w-5;y++){
   let code=0,len=0;
   for(let x=0,i=y*w;x<w;x++,i++){
    const a=bits[i],b=bits[i+w],c=bits[i+2*w],d=bits[i+3*w],e=bits[i+4*w];
    if((a|b|c|d|e)<0){len=code=0;continue}
    code=(code<<5)|(a<<4)|(b<<3)|(c<<2)|(d<<1)|e;len++;
    if(len>=3)narrow?.get(code&32767)?.hits.push(i-2);
    if(len>=5)wide?.get(code&33554431)?.hits.push(i-4);
   }
  }
  return Array.from(groups.values()).flatMap(table=>Array.from(table.values())).filter(p=>p.hits.length);
 }
 // Свой образец может быть любого размера и включать явно записанные пустоты.
 function custom(field,pattern){
  const {w}=field,{rows}=pattern,h=rows.length,width=rows[0].length,hits=[];
  if(h>w||width>w)return [];
  // В длинных однотонных участках проверяем сразу весь прямоугольник
  // суммой по столбцам, без повторных проходов по каждому совпадению.
  const value=rows[0][0],line=value.repeat(width);
  if(rows.every(r=>r===line)){
   const n=value==='.'?-1:+value,columns=new Uint32Array(w);
   for(let y=0;y<w;y++){
    let run=0;
    for(let x=0;x<w;x++){
     columns[x]=field.bits[y*w+x]===n?columns[x]+1:0;
     run=columns[x]>=h?run+1:0;
     if(run>=width)hits.push((y-h+1)*w+x-width+1);
    }
   }
  }else{
   const source=capture(field,0,0,w,w);
   for(let y=0;y<=w-h;y++){
    const row=source[y];
    next:for(let x=row.indexOf(rows[0]);x>=0;x=row.indexOf(rows[0],x+1)){
     for(let j=1;j<h;j++)if(!source[y+j].startsWith(rows[j],x))continue next;
     hits.push(y*w+x);
    }
   }
  }
  return hits.length?[{...pattern,hits}]:[];
 }
 // У каждой находки собственный номер, в том числе у повторов одного знака.
 // Первый круг содержит 6 × 180 насыщенных цветов, шаг 413 взаимно прост с 1080.
 // В дополнительном наборе ни один канал не достигает 255.
 function tone(id){
  if(id<1080){
   const t=id*413%1080,d=t%180,up=75+d,down=255-d;
   switch(Math.floor(t/180)){
    case 0:return 0xff0000+up*256+75;
    case 1:return down*65536+0xff4b;
    case 2:return 0x4bff00+up;
    case 3:return 0x4b00ff+down*256;
    case 4:return up*65536+0x4bff;
    default:return 0xff4b00+down;
   }
  }
  const k=(id-1080)*3036351%(170**3);
  return 0x505050+((k%170)<<16)+(Math.floor(k/170)%170<<8)+Math.floor(k/28900);
 }
 const color=id=>'#'+tone(id).toString(16).padStart(6,'0');
 function mount({panel,toggle,canvas,scheme,read,draw,reveal,stop,layout,listen}){
  const key='kvadrotron:four:signs:1';
  let auto=false,scanned=false;
  let saved=[],pending=null,results=[],selected=0,mark=null,start=null,picking=false,preview;
  try{
   const data=JSON.parse(localStorage.getItem(key));
   if(Array.isArray(data))saved=data.filter(p=>typeof p?.name==='string'&&Array.isArray(p.rows)&&p.rows.length&&
    p.rows.every(s=>typeof s==='string'&&s.length===p.rows[0].length&&/^[01.]+$/.test(s))).map(({name,rows})=>({name,rows}));
  }catch{}
  const btn=(id,text,title=text)=>'<button class="gz-hx" type="button" data-s="'+id+'" title="'+title+'"><span>'+
   window.HubButtonText.shortCaption(text)+'</span></button>';
  panel.innerHTML=`
   <div class="sign-head"><b data-s="grip">⠿　Знаки · всё поле</b>${btn('close','×','Закрыть поиск знаков')}</div>
   <div class="sign-row"><select data-s="group" aria-label="Набор знаков"></select><select data-s="pattern" aria-label="Образец"></select></div>
   <div class="sign-sample"><canvas data-s="preview" aria-label="Образец знака"></canvas>
    <div><output data-s="size"></output>${btn('pick','Выделить','Выделить свой знак прямоугольником на поле')}${btn('run','Искать','Искать точные совпадения на всём поле')}
     ${btn('auto','Авто','Искать выбранные знаки на каждом кадре, пока панель открыта')}</div></div>
   <div data-s="saveRow" class="sign-row" hidden><input data-s="name" placeholder="Имя знака" aria-label="Имя знака" maxlength="40">${btn('save','Сохранить','Сохранить образец в этом браузере')}</div>
   <p data-s="status" role="status"></p>
   <div data-s="found" hidden>
    <select data-s="list" aria-label="Найденные знаки"></select>
    <div class="sign-row">${btn('back','‹','Предыдущее совпадение')}<output data-s="position"></output>${btn('next','›','Следующее совпадение')}</div>
    <div class="sign-row">${btn('show','Показать','Приблизить выбранный знак')}${btn('all','Все на поле','Показать каждую находку своим цветом или оставить только выбранную')}</div>
   </div>
   <small>По исходной сетке до поворота и фильтров. Светлый · 1, серый · 0, чёрный · пусто.</small>`;
  const $=id=>panel.querySelector('[data-s="'+id+'"]');
  const group=$('group'),pattern=$('pattern'),list=$('list'),status=$('status');
  const sample=()=>group.value==='Свои'?(pattern.value==='new'?pending:saved[+pattern.value]):bank[+pattern.value];
  const active=()=>results[+list.value];
  const pressed=(id,on)=>{
   $(id).classList.toggle('gz-on',on);$(id).setAttribute('aria-pressed',String(on));
  };
  const opt=(node,label,id=label)=>node.add(new Option(label,id));
  for(const name of ['Все знаки',...Object.keys(sets),'Свои'])opt(group,name);
  function showSample(p){
   if(preview&&preview.rows===p?.rows&&preview.name===p.name)return;
   preview=p;
   const cv=$('preview'),ctx=cv.getContext('2d');
   const rows=p?.rows||[],w=rows[0]?.length||1,h=rows.length||1;
   const scale=Math.max(1,Math.floor(90/Math.max(w,h)));
   cv.width=w*scale;cv.height=h*scale;
   ctx.fillStyle='#03070b';ctx.fillRect(0,0,cv.width,cv.height);
   rows.forEach((row,y)=>{
    for(let x=0;x<w;x++)if(row[x]!=='.'){
     ctx.fillStyle=row[x]==='1'?'#b4efff':'#324555';
     const s=scale-Number(scale>3);
     ctx.fillRect(x*scale,y*scale,s,s);
    }
   });
   $('size').textContent=p?w+' × '+h+' · '+p.name:'Нет образца';
  }
  function pickingMode(on){
   picking=on;start=null;pressed('pick',on);
   canvas.classList.toggle('fk-picking',on);
  }
  function clear(message=''){
   scanned=false;results=[];mark=null;selected=0;
   $('found').hidden=true;list.replaceChildren();status.textContent=message;
   pickingMode(false);
  }
  function syncPattern(){
   $('saveRow').hidden=pattern.value!=='new';
   const p=sample();
   $('run').disabled=!p&&group.value==='Свои';
   $('auto').disabled=$('run').disabled&&!auto;
   showSample(p||bank.find(b=>group.value==='Все знаки'||b.group===group.value));
   clear(!p&&group.value!=='Свои'?'Все образцы набора. Выберите знак для просмотра.':'Выберите «Искать» или выделите свой знак на поле.');
  }
  function populate(){
   pattern.replaceChildren();
   const own=group.value==='Свои';
   if(!own)opt(pattern,'Все','all');
   if(own&&pending)opt(pattern,'Выделенный','new');
   (own?saved:bank).forEach((p,i)=>{
    if(own||group.value==='Все знаки'||p.group===group.value)opt(pattern,p.name+(own?'':' · '+p.group),i);
   });
   syncPattern();
  }
  function rect(i){
   const {w}=read().model,p=active();
   return {x:i%w,y:Math.floor(i/w),width:p.rows[0].length,height:p.rows.length};
  }
  function setSelection(n){
   const p=active(),len=p.hits.length;
   selected=(n+len)%len;
   const {x,y}=mark=rect(p.hits[selected]),r=read().model.radius;
   $('position').style.setProperty('--sign-color',color(p.base+selected));
   $('position').textContent=(selected+1)+' / '+len+'  ·  '+(x-r)+', '+(y-r);
   showSample(p);
  }
  function select(n,zoom=false){
   setSelection(n);
   const {x,y,width,height}=mark;
   if(zoom)reveal([[x,y],[x+width-1,y+height-1]]);
   else draw();
  }
  // Synchronous with the frame builder. Only the manual action pauses
  // playback. The caller draws the field once, with this frame's marks.
  function searchFrame(){
   const previous=active()?.name;
   const {model,k}=read(),field=plane(model);
   const p=sample(),own=group.value==='Свои';
   results=own?custom(field,p):scan(field,p?[p]:bank.filter(b=>group.value==='Все знаки'||b.group===group.value));
   results.sort((a,b)=>b.hits.length-a.hits.length);
   let count=0;
   results.forEach((b,i)=>{
    b.base=count;count+=b.hits.length;
    const text=b.name+'   ·   '+b.hits.length;
    if(i>=list.length)opt(list,text,i);
    else if(list.options[i].textContent!==text)list.options[i].textContent=text;
   });
   status.textContent='Кадр '+k+' · '+({5:'A ⊕ C',10:'B ⊕ D',15:'XOR 4'}[model.xor]||'ИЛИ')+' · Совпадений '+count;
   list.length=results.length;
   $('found').hidden=!count;scanned=true;
   if(!count){mark=null;selected=0;$('position').textContent='';return}
   const index=results.findIndex(b=>b.name===previous);
   list.selectedIndex=Math.max(0,index);
   setSelection(index>=0?Math.min(selected,active().hits.length-1):0);
  }
  const automatic=()=>auto&&!panel.hidden&&!picking&&!$('run').disabled;
  function refresh(){
   if(automatic())searchFrame();
   layout();draw();
  }
  function setAuto(on){
   auto=on;pressed('auto',on);
   $('auto').disabled=$('run').disabled&&!on;
   status.setAttribute('aria-live',on?'off':'polite');
  }
  function setOpen(on){
   panel.hidden=!on;toggle.setAttribute('aria-expanded',String(on));
   if(!on){if(picking)clear('Выделение отменено.');pickingMode(false)}
   refresh();
  }
  toggle.onclick=()=>{if(!toggle.dataset.dragged)setOpen(panel.hidden)};
  $('close').onclick=()=>setOpen(false);
  setAuto(false);
  $('auto').onclick=()=>{setAuto(!auto);if(auto)refresh()};
  $('run').onclick=()=>{stop();clear();searchFrame();layout();draw()};
  $('pick').onclick=()=>{
   if(picking){clear('Выделение отменено.');draw();return}
   stop();clear('Обведите знак на поле от угла до угла. Esc отменяет выбор.');
   pickingMode(true);draw();
  };
  group.onchange=()=>{pending=null;populate();refresh()};
  pattern.onchange=()=>{syncPattern();refresh()};
  $('save').onclick=()=>{
   const name=$('name').value.trim()||'Знак '+(saved.length+1);
   const next=[{name,rows:pending.rows},...saved];
   try{localStorage.setItem(key,JSON.stringify(next))}
   catch{status.textContent='Не удалось сохранить образец. Проверьте свободное место в браузере.';return}
   saved=next;pending=null;populate();status.textContent='Сохранено в этом браузере · '+name;refresh();
  };
  list.onchange=()=>select(0);
  $('back').onclick=()=>select(selected-1,true);$('next').onclick=()=>select(selected+1,true);
  $('show').onclick=()=>select(selected,true);
  pressed('all',true);
  $('all').onclick=()=>{pressed('all',!$('all').classList.contains('gz-on'));draw()};
  function gridPoint(e){
   const {w,radius}=read().model,box=canvas.getBoundingClientRect();
   const p=canvas.getContext('2d').getTransform().inverse().transformPoint({
    x:(e.clientX-box.left)*canvas.width/box.width,y:(e.clientY-box.top)*canvas.height/box.height
   });
   const cell=v=>Math.min(w-1,Math.max(0,Math.floor(v+radius+.5)));
   return [cell(p.x),cell(p.y)];
  }
  function move(e){
   const [x,y]=gridPoint(e),[a,b]=start;
   mark={x:Math.min(x,a),y:Math.min(y,b),width:Math.abs(x-a)+1,height:Math.abs(y-b)+1};
   status.textContent='Выделено '+mark.width+' × '+mark.height;
   draw();
  }
  listen(canvas,'pointerdown',e=>{
   if(!picking||e.button||!e.isPrimary)return;
   e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId);start=gridPoint(e);move(e);
  },true);
  listen(canvas,'pointermove',e=>{
   if(start&&e.isPrimary){e.stopImmediatePropagation();move(e)}
  },true);
  listen(canvas,'pointercancel',()=>{if(start){clear('Выделение отменено.');draw()}});
  listen(canvas,'pointerup',e=>{
   if(!start||!e.isPrimary)return;
   move(e);pickingMode(false);
   const box=mark,{x,y,width,height}=box;
   const rows=capture(plane(read().model),x,y,width,height);
   if(!rows.some(row=>/[01]/.test(row))){clear('В выделении нет битов.');draw();return}
   pending={name:'Свой знак',rows};group.value='Свои';$('name').value='';
   populate();mark=box;
   status.textContent='Образец готов. Можно искать сразу или сохранить.';
   refresh();
  },true);
  function paint(ctx){
   if(panel.hidden||!mark)return;
   const {w,radius}=read().model,m=ctx.getTransform(),u=Math.hypot(m.a,m.b);
   ctx.save();ctx.setLineDash([]);
   const x0=mark.x-radius-.5,y0=mark.y-radius-.5;
   const {width,height}=mark;
   if(results.length&&$('all').classList.contains('gz-on')){
    const inv=m.inverse(),edges=[[0,0],[canvas.width,0],[0,canvas.height],[canvas.width,canvas.height]]
     .map(([x,y])=>inv.transformPoint({x,y}));
    const l=Math.min(...edges.map(p=>p.x)),r=Math.max(...edges.map(p=>p.x));
    const t=Math.min(...edges.map(p=>p.y)),b=Math.max(...edges.map(p=>p.y));
    const centers=[];
    ctx.lineWidth=1.7/u;
    for(const p of results){
     const sw=p.rows[0].length,sh=p.rows.length;
     if(p.hits.length>10000&&u<3){
      // Для очень частых узоров рисуем все точки начала одним растром.
      if(!p.dots){
       p.dots=document.createElement('canvas');p.dots.width=p.dots.height=w;
       const c=p.dots.getContext('2d'),img=c.createImageData(w,w);
       p.hits.forEach((i,j)=>{
        const rgb=tone(p.base+j);
        img.data.set([rgb>>16,rgb>>8&255,rgb&255,255],4*i);
       });
       c.putImageData(img,0,0);
      }
      ctx.drawImage(p.dots,-w/2,-w/2);continue;
     }
     for(let j=0;j<p.hits.length;j++){
      const i=p.hits[j],x=i%w-radius-.5,y=Math.floor(i/w)-radius-.5;
      if(x+sw<l||x>r||y+sh<t||y>b)continue;
      const c=color(p.base+j);
      ctx.fillStyle=c;
      if(u<2){
       // При уменьшении метка остаётся в центре находки и видна поверх узора.
       const mw=Math.max(6/u,sw),mh=Math.max(6/u,sh);
       centers.push([c,m.transformPoint({x:x+sw/2,y:y+sh/2})]);
       const left=x+(sw-mw)/2,top=y+(sh-mh)/2;
       ctx.strokeStyle=scheme.outline;ctx.lineWidth=2/u;
       ctx.strokeRect(left,top,mw,mh);ctx.fillRect(left,top,mw,mh);
      }else{
       ctx.globalAlpha=.22;ctx.fillRect(x,y,sw,sh);ctx.globalAlpha=1;
       ctx.strokeStyle=c;ctx.strokeRect(x,y,sw,sh);
      }
     }
    }
    // У перекрывающихся меток повторно прорисовываем сердцевину каждой.
    // Только экранные пиксели. Исходные координаты и область поиска неизменны.
    if(centers.length){
     ctx.save();ctx.resetTransform();
     const pixels=new Map();
     for(const [c,p] of centers){
      const x=Math.floor(p.x),y=Math.floor(p.y),key=x+y*canvas.width;
      if(x<0||x>=canvas.width||y<0||y>=canvas.height)continue;
      if(!pixels.has(key))pixels.set(key,{x,y,colors:[]});
      pixels.get(key).colors.push(c);
     }
     // Несколько центров попали в один экранный пиксель. Делим саму
     // метку на цветные полоски, не сдвигая выделенные клетки.
     for(const {x,y,colors} of pixels.values()){
      const n=colors.length;
      colors.forEach((c,k)=>{
       ctx.fillStyle=c;ctx.fillRect(x-2+Math.floor(5*k/n),y-2,Math.floor(5*(k+1)/n)-Math.floor(5*k/n),5);
      });
     }
     for(const {x,y,colors} of pixels.values()){
      ctx.fillStyle=colors[0];ctx.fillRect(x,y,1,1);
     }
     ctx.restore();
    }
   }
   const c=results.length?color(active().base+selected):scheme.sign;
   ctx.strokeStyle=scheme.outline;ctx.lineWidth=5/u;ctx.strokeRect(x0,y0,width,height);
   ctx.strokeStyle=scheme.border;ctx.lineWidth=3/u;ctx.strokeRect(x0,y0,width,height);
   ctx.strokeStyle=c;ctx.lineWidth=1.8/u;ctx.strokeRect(x0,y0,width,height);
   ctx.fillStyle=c;ctx.fillRect(x0-3/u,y0-3/u,6/u,6/u);
   ctx.restore();
  }
  populate();
  return {paint,grip:$('grip'),
   digits(value,on){
    group.value='Цифры';populate();
    if(value!=='digits'){pattern.value=bank.findIndex(p=>p.group==='Цифры'&&p.name===value);syncPattern()}
    setAuto(on);setOpen(true);
    if(!on)$('run').click();
   },
   changed(){
    if(automatic()){
     const hadResults=results.length>0;
     searchFrame();
     if(hadResults!==(results.length>0))layout();
     return;
    }
    if(scanned||mark||picking){clear('Кадр или поле изменились. Нажмите «Искать».');showSample(sample()||preview)}
   },
   escape(){
    if(panel.hidden)return false;
    if(picking){clear('Выделение отменено.');draw()}
    else setOpen(false);
    return true;
   }
  };
 }
 return {bank,scan,plane,capture,custom,tone,mount};
})();
if(typeof module!=='undefined')module.exports=FourSigns;
