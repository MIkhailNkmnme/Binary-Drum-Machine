/* Зазеркалиус · Комбинаторика сборки v0.002 */
'use strict';
(() => {
const $ = id => document.getElementById(id);
const fmt = n => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g,'\u202f');
const number = id => $(id).valueAsNumber;
const fields = [...$('settings').querySelectorAll('input,textarea')];
const initial = Object.fromEntries(fields.map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]));
const presets = {
  six:{},
  mixed:{lengths:'6×10, 5×5'},
  seven:{lengths:'2 10 15 20 30 50 70',minParts:7,maxParts:7,minLen:10,maxLen:15,target:72},
  long:{lengths:'2 10 15 20 30 50 70',minParts:10,maxParts:15,minLen:10,maxLen:17,target:150,different:true}
};
let cfg, result, timer, worker;
const set = (id,s) => { $(id).textContent=s; };
let scriptText, scriptUrl;
function prepareDownload() {
  if(!result) return;
  if(!cfg.target) return set('downloadNote','Задайте длину результата от 1 до 256 для выгрузки Python.');
  if(!result.total) return set('downloadNote','Эти условия не дают сборок. Измените диапазоны.');
  if(!scriptText) return;
  // В Python передаются только проверенные числа и логические значения.
  const {target,minParts,maxParts,minLen,maxLen,reuse,special,anyOrder}=cfg;
  const assignments={
    BITS:target, PARTS:minParts===maxParts?minParts:'('+minParts+', '+maxParts+')',
    MIN_LEN:minLen, MAX_LEN:maxLen, REUSE_ROWS:reuse?'True':'False', ANY_ORDER:anyOrder?'True':'False'
  };
  const entry=special?(anyOrder?1:special.position)+': ('+special.min+', '+special.max+')':'';
  let script=scriptText.replace(/^PART_RANGES = \{[^]*?^\}/m,'PART_RANGES = {'+entry+'}');
  for(const [name,value] of Object.entries(assignments)) {
    script=script.replace(new RegExp('^'+name+' = .*','m'),name+' = '+value);
  }
  scriptUrl=URL.createObjectURL(new Blob([script],{type:'text/plain;charset=utf-8'}));
  $('download').href=scriptUrl;
  $('download').hidden=false;
  set('downloadNote','Длина результата в скрипте — '+target+'. Сами биты берутся из source.txt.');
}
fetch('bit_parts_split.py?v=1').then(response=>{
  if(!response.ok) throw Error();
  return response.text();
}).then(text=>{
  if(!text.includes('def count_by_lengths(')||!text.includes('class Run:')) throw Error();
  scriptText=text; prepareDownload();
}).catch(()=>{scriptText=''; if(result) set('downloadNote','Откройте инструкцию ниже и скачайте исходный скрипт.');});
function params() {
  const p = new URLSearchParams();
  for (const el of fields) p.set(el.id,el.type==='checkbox'?Number(el.checked):el.value);
  return p.toString();
}
function load() {
  const hash = location.hash.slice(1);
  const data = Object.hasOwn(presets,hash || 'six') ? presets[hash || 'six'] :
    Object.fromEntries(new URLSearchParams(hash));
  const values = {...initial,...data};
  for (const el of fields) {
    if(el.type==='checkbox') el.checked=values[el.id]===true || values[el.id]==='1';
    else el.value=values[el.id];
  }
  document.querySelectorAll('[data-preset]').forEach(a=>{
    if (a.dataset.preset===(hash||'six')) a.setAttribute('aria-current','true');
    else a.removeAttribute('aria-current');
  });
  set('notice',data.from==='assembly' ? 'Из «Сборки» перенесены длины строк, длина результата и разрешение повторов. Здесь считаем все непрерывные вырезки, в том числе совпадающие по значению.' : '');
  update();
}
function update() {
  clearTimeout(timer);
  result=null;
  if(scriptUrl) URL.revokeObjectURL(scriptUrl);
  $('download').hidden=true;
  set('downloadNote',scriptText===''?'Скачайте исходный скрипт из инструкции ниже.':'');
  worker?.terminate();
  $('special').hidden=!$('different').checked;
  $('place').hidden=$('anyOrder').checked;
  set('error',''); set('summary',''); set('total','…'); set('compare',''); set('power','');
  $('details').hidden=true;
  try {
    const lengths=parseLengths($('lengths').value);
    set('summary','Строк: '+lengths.length+' · символов: '+fmt(lengths.reduce((a,b)=>a+b,0)));
    cfg={lengths, minParts:number('minParts'),maxParts:number('maxParts'),
      minLen:number('minLen'),maxLen:number('maxLen'),target:number('target'),
      special:$('different').checked?{min:number('specialMin'),max:number('specialMax'),position:number('position')}:null,
      anyOrder:$('anyOrder').checked,reuse:$('reuse').checked};
  } catch(e) { return fail(e.message); }
  timer=setTimeout(()=>{
    // На крупных наборах расчёт идёт отдельно от отрисовки страницы.
    const fallback=()=>{try {render(calculate(cfg));} catch(e){fail(e.message);}};
    if(location.protocol==='file:' || !window.Worker) return fallback();
    try {
      const task=worker=new Worker('bit-combinations.js?v=1');
      task.onmessage=({data})=>{ if(task!==worker)return; task.terminate(); data.error?fail(data.error):render(data); };
      task.onerror=()=>{if(task===worker){task.terminate();fallback();}};
      task.postMessage(cfg);
    } catch {fallback();}
  },90);
}
function fail(message) {set('error',message);set('total','—');$('details').hidden=true;}
function render(data) {
  result=data;
  const {total,counts,shifts}=data, {target,lengths,minLen,maxLen,special}=cfg;
  set('total',fmt(total));
  $('total').className=total>=10n**24n?'long':total>=10n**13n?'medium':'';
  if(total) {
    const e=total.toString(2).length-1;
    $('power').innerHTML=total===(1n<<BigInt(e))?'N = 2<sup>'+e+'</sup>':
      '2<sup>'+e+'</sup> &lt; N &lt; 2<sup>'+(e+1)+'</sup>';
    const limit=target && (1n<<BigInt(target));
    const cap=target && total>limit ? limit:total;
    set('compare',target?'Разных двоичных строк длины '+target+' может получиться не больше '+fmt(cap)+
      '. Один результат часто собирается разными способами.':'Учтены все итоговые длины. Один результат может встречаться во многих сборках.');
  } else {
    set('compare',!cfg.reuse && lengths.length<cfg.minParts?'Для такого числа частей нужны дополнительные строки или разрешение повторов.':
      'Сборок нет. Проверьте длины источников, число частей и их сумму. Чтобы снять ограничение на сумму, задайте длину результата 0.');
  }
  $('details').hidden=false;
  $('byParts').hidden=counts.length===1;
  $('counts').innerHTML=counts.map(({parts,value})=>'<tr><td>'+parts+'</td><td>'+fmt(value)+'</td></tr>').join('');
  const lengthsUsed=shifts.map((s,k)=>k).filter(k=>k>=minLen&&k<=maxLen || special&&k>=special.min&&k<=special.max);
  const k=numberFromSelect('size')||2, row=numberFromSelect('source');
  $('source').replaceChildren(...lengths.map((len,i)=>new Option((i+1)+' · '+fmt(len)+' симв.',i+1)));
  $('source').value=String(row<=lengths.length && row ? row : lengths.indexOf(Math.max(...lengths))+1);
  $('size').replaceChildren(...lengthsUsed.map(len=>new Option(len,len)));
  $('size').value=String(lengthsUsed.includes(k)?k:lengthsUsed[0]);
  $('windowCounts').replaceChildren(...lengthsUsed.map(len=>{
    const item=document.createElement('span');
    item.dataset.k=len; item.textContent='S('+len+') = '+fmt(shifts[len]); return item;
  }));
  windows(); explain(); prepareDownload();
}
function numberFromSelect(id){return Number($(id).value);}
function windows(){
  const L=cfg.lengths[numberFromSelect('source')-1], k=numberFromSelect('size');
  const possible=Math.max(0,L-k+1), size=Math.min(18,L);
  const slider=$('start');
  slider.max=Math.max(possible,1);
  slider.disabled=possible<=1;
  const index=Number(slider.value);
  const offset=Math.max(0,Math.min(L-size,index-1-Math.max(0,Math.floor((size-k)/2))));
  $('cells').replaceChildren(...Array.from({length:size},(_,j)=>{
    const pos=offset+j+1,cell=document.createElement('span');
    cell.dataset.pos=pos;
    if(possible && pos>=index && pos<index+k) cell.className='on';
    cell.textContent=size>12 && innerWidth<540 || pos>999 ? '·':pos;
    return cell;
  }));
  $('cells').style.cursor=possible>1?'pointer':'default';
  $('cells').title=size<L?'Показаны позиции '+(offset+1)+'–'+(offset+size)+' из '+L:'Выберите начало вырезки';
  set('cursor',possible?(k===1?'Позиция '+index:'Позиции '+index+'–'+(index+k-1)):'Вырезка длиннее строки');
  const equal=cfg.lengths.every(len=>len===L);
  set('explain',(possible?'Число стартовых позиций в строке равно '+fmt(L)+' − '+k+' + 1 = '+fmt(possible)+'. ':'Эта строка слишком короткая. ')+
    (equal?'По всем строкам '+cfg.lengths.length+' × '+fmt(possible)+' = ':'Сумма по всем строкам равна ')+fmt(result.shifts[k])+'.');
  for (const el of $('windowCounts').children) el.classList.toggle('picked',Number(el.dataset.k)===k);
}
const power=(v,n)=>n===1?fmt(v):fmt(v)+'<sup>'+n+'</sup>';
function explain(){
  const {lengths,minLen:a,maxLen:b,target:t,minParts:n,maxParts:m,reuse,special}=cfg;
  const {total,shifts}=result;
  const equal=lengths.every(len=>len===lengths[0]);
  let html='';
  if(total && n===m && !special && b===a+1 && t && (equal||reuse)) {
    const doubles=t-a*n, singles=n-doubles;
    let ways=1n;
    for(let i=1;i<=doubles;i++) ways=ways*BigInt(n-i+1)/BigInt(i);
    html='<p>При минимальной длине всех частей получим '+n+' × '+a+' = '+a*n+
      '. До цели остаётся '+t+' − '+a*n+' = '+doubles+'. Столько частей нужно удлинить на один символ. Способов выбрать их места — <strong>'+fmt(ways)+'</strong>.</p>';
    if(ways<=20n && n<=9 && doubles && singles) {
      html+='<div class="patterns" aria-label="Все порядки длин">';
      for(let i=0;i<2**n;i++){
        const bits=i.toString(2).padStart(n,'0');
        if(bits.split('1').length-1!==doubles) continue;
        const pattern=[...bits].map(d=>a+Number(d));
        html+='<div class="pattern" title="'+pattern.join(' + ')+'" aria-label="'+pattern.join(' + ')+'">'+
          pattern.map(v=>'<span style="flex:'+v+'" class="'+(v===b?'double':'')+'"></span>').join('')+'</div>';
      }
      html+='</div><small>Бирюзовая часть длиной '+a+', оранжевая длиной '+b+'. Каждая полоска показывает один порядок.</small>';
    }
    const factors=[fmt(ways)];
    if(!reuse) factors.push('('+lengths.length+'! / '+(lengths.length-n)+'!)');
    if(singles) factors.push(power(reuse?shifts[a]:lengths[0]-a+1,singles));
    if(doubles) factors.push(power(reuse?shifts[b]:lengths[0]-b+1,doubles));
    if(!reuse)html+='<p>Для каждого следующего места останется на одну строку меньше.</p>';
    if(doubles && singles && reuse) {
      html+='<p>В первом порядке сначала берём короткие части. К каждому началу можно присоединить любую следующую вырезку.</p>';
      if(n<=9) {
        let product=1n;
        html+='<div class="chain">';
        for(let i=0;i<n;i++) {
          const weight=shifts[i<singles?a:b];
          product*=BigInt(weight);
          html+='<span class="'+(i<singles?'':'two')+'"><small>'+(i?'× ':'')+fmt(weight)+'</small>'+fmt(product)+'</span>';
        }
        html+='</div>';
      }
      html+='<p>Остальные порядки дают столько же способов. Умножаем на число порядков.</p>';
    }
    html+='<div class="formula">'+factors.join(' × ')+' = '+fmt(total)+'</div>';
  } else if(total && reuse && !special && n===m && (!t||a===b)) {
    const choices=shifts.slice(a,b+1).reduce((x,y)=>x+y,0);
    html='<p>На каждом месте доступны те же '+fmt(choices)+' вариантов. Независимый выбор повторяется '+n+' раз.</p><div class="formula">'+power(choices,n)+' = '+fmt(total)+'</div>';
  } else {
    html='<p>'+(reuse?'Для каждого порядка длин перемножаем количества вырезок S(k).':'После выбора вырезки её строку убираем из дальнейшего выбора. Считаем все порядки оставшихся строк.')+
      (special?' Для одной части действует диапазон '+special.min+'–'+special.max+(cfg.anyOrder?' на любом месте.':' на месте '+special.position+'.'):'')+
      (t?' Учитываем только группы длин с суммой '+t+'.':' Итоговая длина свободная.')+
      (n!==m?' Результаты для разного числа частей складываем.':'')+'</p>';
    if(reuse && !special && n===m && t && total && n<=16) {
      let rest=t-n*a;
      const ks=Array.from({length:n},()=>{const more=Math.min(rest,b-a,Math.max(...lengths)-a); rest-=more; return a+more;});
      const factors=ks.map(k=>shifts[k]);
      html+='<p>Один порядок даёт '+ks.join(' + ')+' = '+t+'. Для него получаем</p><div class="formula">'+
        factors.map(fmt).join(' × ')+' = '+fmt(factors.reduce((x,y)=>x*BigInt(y),1n))+'</div>';
    }
  }
  $('product').innerHTML=html;
}
$('settings').onsubmit=e=>e.preventDefault();
$('settings').oninput=()=>{
  set('notice','');
  document.querySelectorAll('[aria-current]').forEach(el=>el.removeAttribute('aria-current'));
  history.replaceState(null,'','#'+params()); update();
};
$('share').onclick=async e=>{
  e.preventDefault();
  try {await navigator.clipboard.writeText(location.href);set('notice','Ссылка на расчёт скопирована.');}
  catch {set('notice','Скопируйте адрес страницы из адресной строки.');}
};
$('size').onchange=$('source').onchange=$('start').oninput=windows;
$('cells').onclick=e=>{if(e.target.dataset.pos){$('start').value=e.target.dataset.pos;windows();}};
for (const id of ['pythonJump','how']) $(id).onclick=e=>{
  e.preventDefault();
  $('python').scrollIntoView();
};
$('python').querySelector('a[href="#six"]').onclick=()=>window.scrollTo(0,0);
window.addEventListener('hashchange',load);
load();
})();
