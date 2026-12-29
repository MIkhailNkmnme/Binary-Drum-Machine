'use strict';
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('ru-RU');
const query=new URLSearchParams(location.search);
const param=(name,max,initial=0)=>{
 const v=Number(query.get(name)??initial);
 return Number.isInteger(v)&&v>=0&&v<=max?v:initial;
};
let gap=param('g',16),size=param('size',50),k=param('k',767,21);
let metric=param('m',1),end=767,tab='gap',data,series,tableRows,tableHeaders;
const gaps=Array.from({length:17},(_,i)=>i);
const sizes=Array.from({length:50},(_,i)=>i+1);
const cache=new Map();
const sum=a=>a.reduce((s,n)=>s+n,0);
const mark=(name,key,v)=>$(name).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===String(v))));
async function read(path){
 const response=await fetch(path+'.json?v=1');
 if(!response.ok)throw Error(path);
 return response.json();
}
function historyOf(g,n){
 return data.map(row=>row[g][metric][n]);
}
function describe(a){
 const first=a.findIndex(Boolean),last=a.findLastIndex(Boolean),max=Math.max(...a);
 const pause=a.findIndex((v,i)=>i>first&&!v&&first>=0);
 const back=pause<0?-1:a.findIndex((v,i)=>i>pause&&v);
 return {first,last,max,peak:max?a.indexOf(max):-1,pause,back,active:a.filter(Boolean).length,total:sum(a)};
}
function runs(a){
 const result=[];
 for(let i=0;i<a.length;){
  const start=i;
  while(i<a.length&&!!a[i]===!!a[start])i++;
  const part=a.slice(start,i),p=Math.max(...part);
  result.push([p?'Находки':'Пауза',start,i-1,i-start,p,p?start+part.indexOf(p):'—',sum(part)]);
 }
 return result;
}
function link(){
 const state={rows:384,src:'pend',k,pivot:383,min:8,kind:'gap',holes:false,turn:false,pick:0,xor:0,
 layers:[0,1,2,3].map(q=>({on:true,q,n:Math.max(0,k-q%2),follow:q%2?'last':'now'}))};
 const args=new URLSearchParams({v:260,four:JSON.stringify(state),'four-areas':1,'four-enclosed':1,
  'four-rule':'exact','four-corner':gap,'four-area':size||'1-50','four-only':1});
 return '../four.html?'+args;
}
function timeline(){
 const a=series.slice(0,end+1),hi=Math.max(1,...a);
 const w=$('graph').clientWidth,h=$('graph').clientHeight;
 const x=i=>45+i*(w-63)/end,y=v=>h-25-v*(h-41)/hi;
 const line=a.map((v,i)=>x(i)+','+y(v)).join(' ');
 let svg='<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#ff83d3" stop-opacity=".55"/><stop offset="1" stop-color="#ff83d3" stop-opacity=".04"/></linearGradient></defs>';
 for(const v of new Set([0,Math.floor(hi/2),hi])){
  svg+='<path stroke="#2a4255" d="M45 '+y(v)+'H'+x(end)+'"/><text fill="#a4bdd0" x="38" text-anchor="end" y="'+(y(v)+4)+'">'+fmt(v)+'</text>';
 }
 for(let i=0;i<=4;i++){
  const n=i===4?end:i*(end+1)/4;
  svg+='<text fill="#a4bdd0" text-anchor="middle" x="'+x(n)+'" y="'+(h-4)+'">'+n+'</text>';
 }
 svg+='<polygon fill="url(#fill)" points="45,'+y(0)+' '+line+' '+x(end)+','+y(0)+'"/><polyline fill="none" stroke="#ff83d3" stroke-width="1.6" points="'+line+'"/>';
 if(k<=end)svg+='<path stroke="#86e8c6" stroke-dasharray="4 3" d="M'+x(k)+' 7V'+y(0)+'"/><circle fill="#86e8c6" stroke="#08141f" r="4.5" cx="'+x(k)+'" cy="'+y(a[k])+'"/>';
 $('graph').innerHTML='<g font-family="Segoe UI, sans-serif" font-size="12">'+svg+'</g>';
}
function trend(){
 series=historyOf(gap,size);
 const {first,last,peak,pause,back,active}=describe(series);
 $('caption').textContent='Прорех = '+gap+' · '+(size||'1–50')+' кл.';
 $('stats').innerHTML=[['Начало',first],['Пик',peak],['Пауза',pause],['Последний',last]].map(([label,i])=>
  '<button data-k="'+i+'" '+(i<0?'disabled':'')+'><span>'+label+'</span><strong>'+(i<0?'—':'К '+i)+'</strong><span>'+(i<0?'':fmt(series[i])+(metric?' кл.':' обл.'))+'</span></button>').join('');
 let s='Кадров с находками — '+active+' из 768.';
 if(back>=0)s+=' После первой паузы они возвращаются на кадре '+back+'.';
 if(last===767)s+=' На последнем кадре они ещё есть.';
 else if(last>=0)s+=' С кадра '+(last+1)+' до конца диапазона находок нет.';
 else s='При таких фильтрах совпадений нет во всём диапазоне.';
 const pauses=runs(series).filter(r=>r[0]==='Пауза'&&r[1]>first&&r[2]<last);
 const longest=pauses.sort((a,b)=>b[3]-a[3])[0];
 if(longest&&longest[3]>1)s+=' Самая долгая пауза между сериями — '+longest[1]+'–'+longest[2]+' (кадров без находок — '+longest[3]+').';
 if(!size&&last>=0&&last<767){
  const extra=data.flatMap((row,i)=>i>last&&row[gap][2]?[i+' ('+row[gap][2]+' обл.)']:[]);
  if(extra.length)s+=' За пределами фильтра есть области крупнее 50 клеток на кадрах '+extra.join(', ')+'.';
 }
 $('summary').textContent=s;
 mark('metric','mode',metric);mark('choices','g',gap);
 $('size').value=size;
}
function icon(cells,count){
 const w=Math.max(...cells.map(p=>p[0]))+1,h=Math.max(...cells.map(p=>p[1]))+1;
 return '<figure><svg viewBox="0 0 '+w+' '+h+'" aria-label="Область из '+cells.length+' кл.">'+
 cells.map(([x,y])=>'<rect x="'+x+'" y="'+y+'" width=".94" height=".94" fill="currentColor"/>').join('')+
 '</svg><figcaption>'+cells.length+' кл. × <b>'+fmt(count)+'</b></figcaption></figure>';
}
async function forms(){
 const g=gap;
 $('types').textContent='';
 if(!series[k]){$('forms').innerHTML='<p>На этом кадре совпадений нет.</p>';return}
 if(!cache.has(g)){cache.set(g,read('forms-'+g));$('forms').textContent='Загружаю формы…'}
 try{
  const {lists,shapes}=await cache.get(g);
  if(g!==gap||!series[k])return;
  const items=[],a=lists[k];
  for(let i=0;i<a.length;i+=2){
   const cells=shapes[a[i]];
   if(!size||cells.length===size)items.push([cells,a[i+1]]);
  }
  items.sort((a,b)=>a[0].length-b[0].length||b[1]-a[1]);
  $('types').textContent='Видов · '+items.length;
  $('forms').innerHTML=items.map(pair=>icon(...pair)).join('');
  $('forms').scrollTop=0;
 }catch(e){cache.delete(g);if(g===gap)$('forms').textContent='Не удалось загрузить формы. Обновите страницу.'}
}
function focusFrame(i){
 k=Math.min(767,Math.max(0,Math.trunc(i)));
 if(k>end)end=k>255?767:255;
 $('frame').value=$('scrub').value=k;
 $('prev').disabled=!k;$('next').disabled=k===767;
 $('earlier').disabled=!series.slice(0,k).some(Boolean);
 $('later').disabled=!series.slice(k+1).some(Boolean);
 $('open').href=link();
 const [counts,cells]=data[k][gap];
 $('numbers').innerHTML='<div>Областей <b>'+fmt(counts[size])+'</b></div><div>Клеток <b>'+fmt(cells[size])+'</b></div>';
 history.replaceState(null,'','?v=1&g='+gap+'&k='+k+(size?'&size='+size:'')+(metric?'&m=1':''));
 mark('zoom','end',end);$('tip').hidden=true;timeline();forms();
 if(tab==='frame'||tab==='runs')highlight();
}
function highlight(){
 const idx=tab==='frame'?k:tab==='gap'?gap:tab==='size'?size-1:tableRows.findIndex(a=>k>=a[1]&&k<=a[2]);
 const wrap=$('table'),row=wrap.querySelector('tbody')?.rows[idx];
 wrap.querySelector('.selected')?.classList.remove('selected');
 if(!row)return;
 row.classList.add('selected');
 if(tab==='frame'||tab==='runs'){
  const top=row.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
  if(top<36||top+row.offsetHeight>wrap.clientHeight)wrap.scrollTop+=top-wrap.clientHeight/2;
 }
}
function table(){
 mark('tab','tab',tab);
 const units=metric?'клеток':'областей';
 let hint='Число '+units+'. ';
 if(tab==='frame'){
  tableHeaders=['Кадр',...gaps.map(g=>'= '+g),'Всего'];
  tableRows=data.map((row,i)=>{
   const ns=row.map(pair=>pair[metric][size]);return [i,...ns,sum(ns)];
  });
  hint+='В области '+(size||'1–50')+' кл. Нажмите ячейку, чтобы выбрать кадр и точное число прорех.';
 }else if(tab==='runs'){
  tableHeaders=['Состояние','Начало','Конец','Кадров','Пик','Кадр пика','Сумма'];
  tableRows=runs(series);
  hint+='Прорех = '+gap+', размер '+(size||'1–50')+' кл. Нажмите строку для перехода к началу серии или паузы.';
 }else{
  const byGap=tab==='gap';
  tableHeaders=[byGap?'Прорех':'Клеток','Начало','Пик','Кадр пика','Пауза','Возврат','Последний','Кадров с находками','Сумма'];
  if(byGap)tableHeaders.push('Свыше 50 кл., обл.');
  tableRows=(byGap?gaps:sizes).map(label=>{
   const a=historyOf(byGap?label:gap,byGap?size:label);
   const t=describe(a);
   const row=[label,t.first,t.max,t.peak,t.pause,t.back,t.last,t.active,t.total].map(v=>v<0?'—':v);
   if(byGap)row.push(sum(data.map(arr=>arr[label][2])));
   return row;
  });
  hint+=(byGap?'Размер '+(size||'1–50')+' кл. Крупные области учтены отдельно.':'Прорех = '+gap+'.')+' Пауза и возврат указаны для первого перерыва. Выберите строку для просмотра.';
 }
 $('hint').textContent=hint;
 $('table').innerHTML='<table><thead><tr>'+tableHeaders.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
 tableRows.map((row,i)=>'<tr data-i="'+i+'">'+row.map((v,j)=>{
  const cls=tab==='frame'&&j===gap+1?'active':j===2&&(tab==='gap'||tab==='size')&&v?'hot':j>0&&(!v||v==='—')?'dim':'';
  const label=typeof v==='number'?fmt(v):v;
  return '<td class="'+cls+'">'+(j===0?'<button>'+(tab==='gap'?'= ':'')+label+'</button>':label)+'</td>';
 }).join('')+'</tr>').join('')+'</tbody></table>';
 $('table').scrollTop=0;highlight();
}
function refresh(){trend();focusFrame(k);table()}
function stepFound(dir){
 for(let i=k+dir;i>=0&&i<series.length;i+=dir)if(series[i])return focusFrame(i);
}
function cursor(e){
 const rect=$('graph').getBoundingClientRect();
 return Math.min(end,Math.max(0,Math.round(end*(e.clientX-rect.left-45)/(rect.width-63))));
}
function bind(id,fn){$(id).onclick=e=>{const b=e.target.closest('button');if(b&&!b.disabled)fn(b.dataset)}}
async function init(){
 const raw=await read('counts');
 data=raw.map(row=>row.map(a=>{
  const n=Array(51).fill(0),c=n.slice();
  for(let i=1;i<a.length;i+=2){
   const s=a[i],v=a[i+1];n[s]=v;c[s]=s*v;n[0]+=v;c[0]+=s*v;
  }
  return [n,c,a[0]];
 }));
 $('choices').innerHTML=gaps.map(g=>'<button data-g="'+g+'">= '+g+'</button>').join('');
 for(const n of sizes)$('size').add(new Option('= '+n,n));
 bind('choices',d=>{gap=+d.g;refresh()});
 bind('metric',d=>{metric=+d.mode;refresh()});
 bind('stats',d=>focusFrame(+d.k));
 bind('zoom',d=>{end=+d.end;focusFrame(Math.min(k,end))});
 bind('tab',d=>{tab=d.tab;table()});
 $('size').onchange=e=>{size=+e.target.value;refresh()};
 $('frame').onchange=e=>focusFrame(+e.target.value);
 $('scrub').oninput=e=>focusFrame(+e.target.value);
 $('prev').onclick=()=>focusFrame(k-1);$('next').onclick=()=>focusFrame(k+1);
 $('earlier').onclick=()=>stepFound(-1);$('later').onclick=()=>stepFound(1);
 $('graph').onclick=e=>focusFrame(cursor(e));
 $('graph').onpointermove=e=>{
  const i=cursor(e),tip=$('tip');
  tip.textContent='К '+i+' · '+fmt(series[i]);tip.hidden=false;
  tip.style.left=Math.min($('graph').clientWidth-tip.offsetWidth,45+i*($('graph').clientWidth-63)/end)+'px';
 };
 $('graph').onpointerleave=()=>$('tip').hidden=true;
 $('table').onclick=e=>{
  const row=e.target.closest('tbody tr');if(!row)return;
  const i=+row.dataset.i,j=e.target.closest('td').cellIndex;
  if(tab==='frame'){
   if(j>=1&&j<=17&&gap!==j-1){gap=j-1;k=i;refresh()}else focusFrame(i);
  }else if(tab==='runs')focusFrame(tableRows[i][1]);
  else{
   if(tab==='gap')gap=i;else size=i+1;
   if([1,3,4,5,6].includes(j)&&Number.isInteger(tableRows[i][j]))k=tableRows[i][j];
   refresh();
  }
 };
 $('csv').onclick=()=>{
  const csv=[tableHeaders,...tableRows].map(row=>row.map(v=>String(v).replace(/^= /,'Прорех ')).join(';')).join('\r\n');
  const a=document.createElement('a');a.download='kvadro-'+tab+'-g'+gap+'-s'+size+'-'+(metric?'cells':'areas')+'.csv';
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 };
 $('loading').hidden=true;$('content').hidden=false;refresh();
 new ResizeObserver(timeline).observe($('plot'));
}
init().catch(e=>{$('loading').textContent='Не удалось открыть таблицу. Обновите страницу.';console.error(e)});