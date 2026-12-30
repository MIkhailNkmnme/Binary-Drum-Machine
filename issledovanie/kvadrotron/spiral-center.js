// A wall follows side-adjacent bit centres. Walk the unit squares between
// those centres, crossing an edge only if its two endpoints do not form a wall.
function mountSpiralCenter(dialog,button,host){
 'use strict';
 const defs={
  a:['A','0011','#62d4ff'],b:['B','0101','#ff8fb6'],ab:['A+B','0221','#ffdb75'],
  xor:['XOR','0110','#cbb1ff'],and:['AND','0001','#79e7bc'],or:['OR','0111','#ffc790'],
  xnor:['XNOR','1001','#d6b0ff'],nand:['NAND','1110','#8adae4'],nor:['NOR','1000','#ffa79a'],
  aonly:['A ∧ ¬B','0010','#94dfff'],bonly:['¬A ∧ B','0100','#ffaad5']
 };
 const title=id=>defs[id][0];
 function project(a,b,id){
  if(id==='a')return a;
  if(id==='b')return b;
  if(a<0||b<0)return -1;
  return +defs[id][1][2*a+b];
 }
 function ring(grid,n,bit,inner){
  if(n<3||!(n%2))return null;
  const c=(n-1)/2,mid=c*n+c;
  if(grid[mid]<0)return null;
  const walls=new Uint8Array(grid.length);
  for(let k=0;k<grid.length;k++)walls[k]=grid[k]===bit&&k!==mid&&!inner?.[k]?1:0;
  const faces=new Uint8Array(n*n),queue=new Int32Array(n*n);
  let tail=1,left=c,right=c,top=c,bottom=c;
  faces[mid]=1;queue[0]=mid;
  function visit(p){
   if(!faces[p]){faces[p]=1;queue[tail++]=p}
  }
  // A face is indexed by the vertex at its upper left. Centre and all
  // vertices of the preceding contour and its interior must stay inside.
  for(let j=0;j<tail;j++){
   const p=queue[j],x=p%n,y=Math.floor(p/n);
   if(x>=n-1||y>=n-1||grid[p]<0||grid[p+1]<0||grid[p+n]<0||grid[p+n+1]<0)return null;
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
   if(!(walls[p]&&walls[p+1])){if(!y)return null;visit(p-n)}
   if(!(walls[p]&&walls[p+n])){if(!x)return null;visit(p-1)}
   if(!(walls[p+1]&&walls[p+n+1])){if(x===n-2)return null;visit(p+1)}
   if(!(walls[p+n]&&walls[p+n+1])){if(y===n-2)return null;visit(p+n)}
  }
  // Keep only the exterior boundary, filling any internal pockets. A wall
  // with both sides on the same face is a spur, not part of the contour.
  tail=0;
  function outside(p){if(!faces[p]){faces[p]=2;queue[tail++]=p}}
  for(let x=left;x<=right;x++){outside(top*n+x);outside(bottom*n+x)}
  for(let y=top;y<=bottom;y++){outside(y*n+left);outside(y*n+right)}
  for(let j=0;j<tail;j++){
   const p=queue[j],x=p%n,y=Math.floor(p/n);
   if(x>left)outside(p-1);if(x<right)outside(p+1);
   if(y>top)outside(p-n);if(y<bottom)outside(p+n);
  }
  const inside=(x,y)=>x>=left&&x<=right&&y>=top&&y<=bottom&&faces[y*n+x]!==2?1:0;
  const mask=new Uint8Array(n*n);
  let total=0,border=0;
  for(let y=top;y<=bottom+1;y++)for(let x=left;x<=right+1;x++){
   const count=inside(x,y)+inside(x-1,y)+inside(x,y-1)+inside(x-1,y-1);
   if(!count)continue;
   const k=y*n+x;
   if(grid[k]<0||count<4&&!walls[k])return null;
   mask[k]=count===4?1:2;total++;if(count<4)border++;
  }
  if(mask[mid]!==1)return null;
  return {bit,total,border,mask,radius:Math.max(c-left,c-top,right+1-c,bottom+1-c)};
 }
 function analyze(a,b,n,id,rule){
  const grid=new Int8Array(n*n);
  for(let p=0;p<grid.length;p++)grid[p]=project(a[p],b[p],id);
  const rings=[];
  let inner=null;
  for(let layer=0;layer<2;layer++){
   let best=null;
   for(const bit of rule==='any'?[0,1]:[Number(rule)]){
    const found=ring(grid,n,bit,inner);
    if(found&&(!best||found.total<best.total))best=found;
   }
   if(!best)break;
   rings.push(best);inner=best.mask;
  }
  const r=Math.min((n-1)/2,rings.length?rings.at(-1).radius+1:12);
  const offset=(n-1)/2-r,w=2*r+1,data=new Uint8Array(w*w);
  // Low bits store A and B (0 absent, 1 zero, 2 one), high bits store
  // 0 outside, 1 interior, 2 first ring, 3 between, 4 next ring.
  for(let y=0,j=0;y<w;y++)for(let x=0;x<w;x++,j++){
   const k=(offset+y)*n+offset+x;
   const zone=rings[0]?.mask[k]||(rings[1]?.mask[k]?rings[1].mask[k]+2:0);
   data[j]=a[k]+1|((b[k]+1)<<2)|(zone<<4);
  }
  return {n,offset,w,data,rings:rings.map(({bit,border,total})=>({bit,border,total}))};
 }

 const panel=dialog.querySelector('#sp-center-window'),el=name=>panel.querySelector('[data-c="'+name+'"]');
 const rule=el('rule'),historyList=el('history'),note=el('note'),record=el('record'),pause=el('pause');
 const colors=['','#265968','#ffda55','#224432','#67ffd5'];
 const settingsKey='kvadrotron:spiral:center:v1';
 let source=0,live=null,past=null,lastKey='',geometry=null,series=null,version=0,writes=0,busy=false;
 let prefs={};
 try{prefs=JSON.parse(localStorage.getItem(settingsKey))||{}}catch{}
 if(['0','1','any'].includes(prefs.rule))rule.value=prefs.rule;
 if([0,1,2,3].includes(prefs.source))source=prefs.source;
 record.checked=prefs.record!==false;pause.checked=!!prefs.pause;
 const panes=['a','b','ab','xor'].map((initial,index)=>{
  const pane=document.createElement('div'),caption=document.createElement('div'),canvas=document.createElement('canvas');
  const label=document.createElement('label'),radio=document.createElement('input'),pick=document.createElement('select');
  pane.className='sc-pane';caption.className='sc-caption';
  radio.type='radio';radio.name='sp-center-source';radio.checked=source===index;
  radio.setAttribute('aria-label','Искать контур в окне '+(index+1));
  label.append(radio,'Поиск');
  for(const id of Object.keys(defs))pick.add(new Option(title(id),id));
  pick.value=Object.hasOwn(defs,prefs.ops?.[index])?prefs.ops[index]:initial;
  pick.setAttribute('aria-label','Операция окна '+(index+1));
  radio.onchange=()=>{source=index;change()};
  pick.onchange=()=>change();
  caption.append(label,pick);pane.append(caption,canvas);
  el('grid').append(pane);return {pane,radio,pick,canvas};
 });
 const ops=()=>panes.map(p=>p.pick.value);
 function message(text,error=false){note.textContent=text;note.toggleAttribute('data-error',error)}
 function change(){
  try{localStorage.setItem(settingsKey,JSON.stringify({source,rule:rule.value,ops:ops(),pause:pause.checked,record:record.checked}))}catch{}
  lastKey='';host.draw();
 }
 rule.onchange=record.onchange=pause.onchange=change;
 function tile(canvas,item,op,exporting=false){
  const {data,w}=item;
  const u=Math.min(44,Math.max(1,Math.floor((exporting?1100:620)/w)));
  canvas.width=canvas.height=u*w;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.floor(u*.48)+'px monospace';
  ctx.fillStyle='#09131d';ctx.fillRect(0,0,u*w,u*w);
  for(let k=0;k<data.length;k++){
   const p=data[k],zone=p>>4,a=(p&3)-1,b=((p>>2)&3)-1;
   const x=k%w*u,y=Math.floor(k/w)*u;
   const value=project(a,b,op),pair=op==='ab';
   const tint=pair?[null,'#ff8fb6','#62d4ff','#ffdb75'][a*2+b]:defs[op][2];
   const border=zone===2||zone===4;
   ctx.fillStyle=value<0?'#09131d':value===0?'#445a6a':tint;
   if(!zone)ctx.globalAlpha=.3;
   ctx.fillRect(x,y,u,u);ctx.globalAlpha=1;
   if(border){
    ctx.fillStyle=colors[zone];ctx.fillRect(x,y,u,u);
    if(u>=7){
     const d=Math.max(2,Math.floor(u/5));
     ctx.fillStyle=value<0?'#09131d':value===0?'#324957':tint;
     ctx.fillRect(x+d,y+d,u-2*d,u-2*d);
    }
   }
   if(host.showDigits()&&u>=(pair?15:10)){
    ctx.fillStyle=value<=0?'#f3f8ff':'#071821';
    const digit=x=>x<0?'·':String(x);
    ctx.fillText(pair?digit(a)+digit(b):digit(value),x+u/2,y+u/2,u*.78);
   }
  }
  const m=(w-1)/2*u;
  if(u>=4){ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1,Math.floor(u/16));ctx.strokeRect(m+1,m+1,u-2,u-2)}
  canvas.setAttribute('aria-label',title(op)+' · кадр '+item.step+' · '+w+' на '+w);
 }
 const position=item=>item.pend?'М '+item.pend.frame+' · Спираль '+item.step:'Кадр '+item.step;
 function display(item){
  sync();
  el('frame').textContent=(past?'История · ':'')+position(item)+' · '+item.w+' × '+item.w;
  const info=(r,i)=>i+' · '+r.bit+' · контур '+r.border+' кл. · внутри '+(r.total-r.border);
  el('first').textContent=item.rings.length?info(item.rings[0],'Ближний'):'Нет замкнутого контура';
  el('second').textContent=item.rings[1]?info(item.rings[1],'Следующий'):item.rings.length?'Следующего нет':'';
  panes.forEach(({canvas,pane,radio,pick},i)=>{
   pane.toggleAttribute('data-source',item.source===i);radio.checked=item.source===i;
   pick.value=item.ops[i];pick.disabled=radio.disabled=!!past;
   tile(canvas,item,item.ops[i]);
  });
  rule.value=item.rule;rule.disabled=!!past;
  el('store').disabled=!!past||!item.rings.length;
  el('four').disabled=busy||!item.rings.length;
 }
 function paint(fields,item){
  if(!item?.rings.length)return;
  for(const f of fields.slice(1)){
   if(f.section.hidden||!f.u)continue;
   const {ctx,u}=f;
   ctx.save();
   function mark(t,x,y){
    const l=t.x+x*u,r=t.y+y*u;
    if(l+u<=0||r+u<=0||l>=t.W||r>=t.H)return;
    if(u<7||ctx.globalAlpha<1)ctx.fillRect(l,r,u,u);
    else ctx.strokeRect(l+1,r+1,u-2,u-2);
   }
   for(let p=0;p<item.data.length;p++){
    const zone=item.data[p]>>4;
    if(!zone)continue;
    const x=item.offset+p%item.w,y=item.offset+Math.floor(p/item.w);
    ctx.globalAlpha=zone%2 ? .17 : 1;
    ctx.fillStyle=ctx.strokeStyle=zone%2?'#ffffff':colors[zone];ctx.lineWidth=Math.min(3,u/4);
    if(!f.noBase)mark(f,x,y);
    if(f.branches)for(const q of f.branches){
     const xy=q.tile.local(y*q.side+x);if(xy)mark(q,...xy);
    }
    if(f.corners)for(const group of f.groups){
     const {nx,ny}=group[0];
     mark(group[x%nx+nx*(y%ny)],Math.floor(x/nx),Math.floor(y/ny));
    }
   }
   ctx.restore();
  }
 }

 // Store the source once per construction, and one lossless crop per hit.
 // Reading the history index does not load the pictures or the input strings.
 let database,listing=0;
 function connect(){
  return database??=new Promise((resolve,reject)=>{
   const request=indexedDB.open('kvadrotron-center-history',1);
   request.onupgradeneeded=()=>{
    for(const name of ['sources','frames','titles'])request.result.createObjectStore(name,{autoIncrement:true});
   };
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
 }
 function read(req){
  return new Promise((resolve,reject)=>{
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
 }
 async function get(name,id){
  const db=await connect();
  return read(db.transaction(name).objectStore(name).get(id));
 }
 async function keys(){
  const db=await connect();
  return read(db.transaction('frames').objectStore('frames').getAllKeys());
 }
 const pageSize=100;
 let page=0;
 async function list(index=0){
  const update=++listing;
  try{
   const db=await connect(),ids=(await keys()).reverse();
   const start=Math.min(index,Math.max(0,Math.ceil(ids.length/pageSize)-1))*pageSize;
   const part=ids.slice(start,start+pageSize);
   const store=db.transaction('titles').objectStore('titles');
   const labels=await Promise.all(part.map(id=>read(store.get(id))));
   if(update!==listing)return;
   page=start/pageSize;
   const options=[new Option('Текущий кадр · записей '+ids.length,'')];
   if(start)options.push(new Option('↑ Новее','up'));
   part.forEach((id,i)=>options.push(new Option(labels[i],String(id))));
   if(start+pageSize<ids.length)options.push(new Option('↓ Ранее','down'));
   if(past&&!part.includes(past.id))options.splice(1,0,new Option('Выбран кадр '+past.step,String(past.id)));
   historyList.replaceChildren(...options);
   historyList.value=past?String(past.id):'';
  }catch(e){message('История недоступна · '+e.message,true)}
 }
 async function saveItem(item,current,key){
  if(!item?.rings.length||current.saved.has(key))return;
  current.saved.add(key);writes++;
  try{
   const db=await connect();
   current.store.id??=read(db.transaction('sources','readwrite').objectStore('sources').add(current.input));
   const input=await current.store.id;
   const tx=db.transaction(['frames','titles'],'readwrite');
   await new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Запись прервана'));
    const added=tx.objectStore('frames').add({...item,input});
    added.onsuccess=()=>{
     const label=position(item)+' · '+title(item.ops[item.source])+' · '+
      item.rings.map(r=>r.bit+' × '+r.border).join(' / ')+' · №'+added.result;
     tx.objectStore('titles').put(label,added.result);
    };
   });
   if(!past&&!panel.hidden&&page===0)list();
   if(!past&&!busy&&live===item)message('В истории · '+position(item)+' · '+item.ops.map(title).join(' / '));
  }catch(e){
   current.saved.delete(key);current.store.id=null;record.checked=false;host.stop();
   message('Кадр не сохранён · '+e.message,true);
  }finally{writes--}
 }
 function resume(){
  version++;past=null;historyList.value='';lastKey='';
  message('Кружком выберите поле поиска. Остальные окна показывают те же координаты.');host.draw();
 }
 function use(item){
  source=item.source;rule.value=item.rule;
  panes.forEach((p,i)=>{p.pick.value=item.ops[i];p.radio.checked=i===source});
 }
 historyList.onpointerdown=host.stop;
 historyList.onchange=async()=>{
  host.stop();
  const id=historyList.value;
  if(id==='up'||id==='down'){list(page+(id==='up'?-1:1));return}
  if(!id){if(live)use(live);resume();return}
  const token=++version;
  try{
   const entry=await get('frames',Number(id));
   if(token!==version)return;
   past={...entry,id:Number(id)};use(past);display(past);host.draw();
   message('Запись №'+id+' · «К плееру» откроет этот кадр с сохранённым источником.');
  }catch(e){message('Запись недоступна · '+e.message,true)}
 };
 el('live').onclick=async()=>{
  if(!past){resume();return}
  const item=past;
  try{
   const input=await get('sources',item.input);
   if(item!==past)return;
   record.checked=false;use(item);resume();
   host.restore(input.state,item.step,item.motion);change();
  }catch(e){message('Не удалось открыть источник · '+e.message,true)}
 };
 el('store').onclick=()=>{
  if(!live||past)return;
  if(series.saved.has(lastKey)){message('Эта четвёрка уже сохранена');return}
  saveItem(live,series,lastKey);
 };

 // The four images and all text matrices have the same origin and extent.
 function textFile(path,body){return {path,blob:new Blob([body],{type:'text/plain;charset=utf-8'})}}
 function matrix(item,fn){
  const rows=[];
  for(let y=0;y<item.w;y++){
   let line='';
   for(let x=0;x<item.w;x++){
    const p=item.data[y*item.w+x];
    line+=fn((p&3)-1,((p>>2)&3)-1,p>>4);
   }
   rows.push(line);
  }
  return rows.join('\n')+'\n';
 }
 async function toFiles(files,item,input,folder,sourceFile){
  const canvas=document.createElement('canvas'),digit=n=>n<0?'.':String(n);
  const info={frame:item.step,pendulum:item.pend,field:title(item.ops[item.source]),rule:item.rule,motion:item.motion,
   source:sourceFile,bAxis:input.bAxis||'diag',keepSquare:!!input.keepSquare,sourceKind:input.state[0],bitCount:input.state[2],side:item.n,center:(item.n-1)/2,
   topLeft:[item.offset,item.offset],cropWidth:item.w,coordinates:'X вправо, Y вниз, от нуля',
   windows:item.ops.map(title),empty:'.',pair:'A+B записано парами AB',rings:item.rings,
   zones:['снаружи','внутри','первый контур','между контурами','второй контур']};
  files.push(textFile(folder+'frame.json',JSON.stringify(info,null,2)));
  files.push(textFile(folder+'zones.txt',matrix(item,(a,b,z)=>z)));
  for(const op of ['a','b'])files.push(textFile(folder+'raw-'+op+'.txt',matrix(item,(a,b)=>digit(project(a,b,op)))));
  for(let i=0;i<4;i++){
   const id=item.ops[i],base=folder+(i+1)+'-'+id;
   tile(canvas,item,id,true);
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Не удалось записать PNG')),'image/png'));
   files.push({path:base+'.png',blob},textFile(base+'.txt',matrix(item,(a,b)=>id==='ab'?digit(a)+digit(b):digit(project(a,b,id)))));
  }
 }
 const volumes=el('volumes');
 function clearVolumes(){
  for(const a of volumes.querySelectorAll('a'))URL.revokeObjectURL(a.href);
  volumes.hidden=true;volumes.replaceChildren();
 }
 async function download(all){
  if(busy)return;
  const item=past||live,input=series?.input;
  if(!all&&!item?.rings.length)return;
  busy=true;host.stop();el('all').disabled=el('four').disabled=true;
  try{
   while(writes)await new Promise(done=>setTimeout(done,30));
   const ids=all?await keys():[0];
   if(!ids.length){message('В истории пока нет контуров');return}
   const doc=panel.ownerDocument,links=[],inputs=new Map();
   let files=[],size=22;
   // Classic ZIP has 16-bit file counts and 32-bit offsets. Split only
   // between complete records and repeat their source in each new volume.
   const bytes=file=>file.blob.size+76+2*file.path.length; // ASCII names
   async function finish(){
    const zip=await MayatnikLibraryExport.zip(files);
    const a=doc.createElement('a');
    a.href=URL.createObjectURL(zip);links.push(a);
    files=[];inputs.clear();size=22;
   }
   for(let i=0;i<ids.length;i++){
    message('Подготовка ZIP · '+(i+1)+' из '+ids.length);
    const row=all?await get('frames',ids[i]):item;
    const name='source-'+(row.input||'now')+'.txt';
    let src=inputs.get(name);
    if(!src){
     const original=row.input?await get('sources',row.input):input;
     src={state:original.state.slice(0,5),file:textFile(name,original.text)};
    }
    const recordFiles=[];
    await toFiles(recordFiles,row,src,all?'record-'+ids[i]+'-frame-'+row.step+'/':'',name);
    const extra=inputs.has(name)?0:1;
    const cost=recordFiles.reduce((n,f)=>n+bytes(f),0);
    if(files.length+extra+recordFiles.length>65534||size+cost+extra*bytes(src.file)>=4294967295)await finish();
    if(!inputs.has(name)){
     inputs.set(name,src);files.push(src.file);size+=bytes(src.file);
    }
    files.push(...recordFiles);size+=cost;
   }
   await finish();
   clearVolumes();
   const base=all?'spiral-center-history':'spiral-center-'+(item.pend?'m'+item.pend.frame+'-':'')+item.step;
   links.forEach((a,i)=>{
    a.download=base+(links.length>1?'-'+(i+1):'')+'.zip';
    a.textContent='↓ ZIP '+(i+1);
   });
   if(links.length===1){
    const [a]=links;
    doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    message('ZIP подготовлен · четвёрок '+ids.length);
   }else{
    volumes.replaceChildren(...links);volumes.hidden=false;
    message('В истории '+ids.length+' четвёрок. Скачайте все части по порядку.');
   }
  }catch(e){message('Не удалось подготовить ZIP · '+e.message,true)}
  finally{busy=false;el('all').disabled=false;el('four').disabled=!(past||live)?.rings.length}
 }
 el('four').onclick=()=>download(false);
 el('all').onclick=()=>download(true);

 const active=()=>!panel.hidden&&!past;
 function sync(){
  el('play').textContent=host.playing()?'Ⅱ Пауза':'▶ Пуск';
  for(const name of ['prev','next','play'])el(name).disabled=!!past||(live?.n===1&&!host.playing());
 }
 function hide(){
  version++;
  if(past&&live)use(live);
  past=null;panel.hidden=true;button.setAttribute('aria-pressed','false');
  lastKey='';host.draw();
 }
 function close(){
  if(panel.hidden)return;
  if(tool.active())tool.dock();else hide();
 }
 function show(detached){
  panel.hidden=false;el('detach').hidden=detached;
  button.setAttribute('aria-pressed','true');
  sync();list();host.draw();
 }
 const tool=mountSpiralWindow(panel,{
  title:'Контуры от центра',bodyId:'spiral',styles:['spiral-center.css'],
  after(win){if(win)show(true);else hide()},
  blocked(){show(false);message('Браузер заблокировал отдельное окно. Контуры открыты в Спирали.',true)}
 });
 button.onclick=el('detach').onclick=()=>{
  if(host.assembly())host.leaveAssembly();
  tool.open(Math.min(1000,screen.availWidth),Math.min(880,screen.availHeight));
 };
 el('close').onclick=close;
 panel.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();close()}
 });
 el('prev').onclick=()=>host.step(-1);
 el('next').onclick=()=>host.step(1);
 el('play').onclick=host.toggle;
 function opened(params){
  if(params.get('center')!=='1'||host.assembly()||tool.active())return;
  const bit=params.get('contour');
  if(['0','1','any'].includes(bit))rule.value=bit;
  const field=params.get('from');
  if(Object.hasOwn(defs,field)){
   source=0;panes[0].pick.value=field;panes[0].radio.checked=true;
  }
  show(false);
 }
 // A source tick changes the stream. Reuse the stored ID and set of hits
 // on a subsequent lap, keeping only the live source text in memory.
 const pendSources=new Map();
 function render(fields,slots,step,motion,side){
  if(!active())return;
  if(geometry!==slots){
   geometry=slots;lastKey='';
   const input=host.input(),[kind,rows,count,,,frame,direction,shape]=input.state;
   let store={saved:new Set()},pend;
   if(kind==='pend'){
    const id=[rows,count,frame,direction,shape,input.bAxis,input.keepSquare].join('/');
    if(!pendSources.has(id))pendSources.set(id,store);
    store=pendSources.get(id);
    pend={rows,frame,direction,shape,columnStep:frame===1?2:1};
   }
   series={input,store,pend,saved:store.saved};
  }
  const choices=ops();
  const key=[step,motion,source,rule.value,...choices].join('/');
  if(key!==lastKey){
   lastKey=key;
   const result=analyze(host.plane(1).values,host.plane(2).values,side,choices[source],rule.value);
   live={...result,step,motion,source,rule:rule.value,ops:choices,pend:series.pend};
   display(live);
   if(!busy&&!note.hasAttribute('data-error')){
    message(!live.rings.length?'Контур не найден. Перейдите к соседнему кадру или смените поле поиска.':
     series.saved.has(key)?'Четвёрка уже в истории.':'Общий центр ('+(side-1)/2+', '+(side-1)/2+') · жёлтый контур ближе, зелёный дальше.');
   }
   if(live.rings.length){
    if(pause.checked)host.stop();
    if(record.checked)saveItem(live,series,key);
   }
  }
  paint(fields,live);
 }
 function refreshDigits(){
  const item=past||live;
  if(!panel.hidden&&item)panes.forEach(({canvas},i)=>tile(canvas,item,item.ops[i]));
 }
 return {render,close,opened,sync,active,refreshDigits,waiting:()=>writes>0||busy,
  escape(){if(panel.hidden||tool.active())return false;close();return true}};
}

