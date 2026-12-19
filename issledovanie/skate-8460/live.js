// Ромб‑2 считает ход, исследование только читает готовую матрицу.
const skateEngine=(()=>{
 let engine,original,source,activeKey,revision=0;
 const fitter=window.RhombPhaseFit();
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function player(){
  if(!engine)engine=new Promise((resolve,reject)=>{
   const pane=document.createElement('iframe');
   pane.dataset.rombStackPane='';
   pane.tabIndex=-1;pane.setAttribute('aria-hidden','true');
   pane.style.cssText='position:fixed;inset:0;width:160px;height:160px;opacity:0;pointer-events:none;z-index:-1';
   const fail=()=>reject(Error('Не удалось открыть Ромб‑2. Обновите страницу.'));
   pane.onload=()=>{
    const api=pane.contentWindow.RhombScenePlayer;
    if(api?.follow)resolve(api);else fail();
   };
   pane.onerror=fail;
   pane.src='../../mayatnik/romb-2.html?player=stack&v=719';
   document.body.append(pane);
  });
  return engine;
 }
 function preset(){
   return original??=fetch('scene.json').then(r=>r.json());
 }
 function load(text){
   let input;
   try{
    const code=new URLSearchParams(text.trim().split('#')[1]).get('romb');
    if(!code||!/^[A-Za-z0-9_-]+$/.test(code))throw Error();
    const raw=atob(code.replace(/-/g,'+').replace(/_/g,'/'));
    input=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
    if(!input?.settings?.rows||!Array.isArray(input.routes))throw Error();
   }catch{throw Error('Вставьте ссылку Ромба‑2 с #romb=.')}
   if(input.animatrix)throw Error('Для этого просмотра нужна ссылка на поле до Аниматрицы.');
   source=input;activeKey=null;
 }
 function defaults(){source=null;activeKey=null}
 // Порядок Ленты. Сначала младшая пара битов координат.
 function split(row,f,order){
   const {w,h,bits}=row, pitch=Math.ceil(w/f);
   const tiles=Array.from({length:f*f},(_,slot)=>{
     let x=0,y=0;
     for(let k=1,d=f*f/4;k<f;k*=2,d/=4){
       const quadrant=order[Math.floor(slot/d)%4];
       x+=(quadrant%2)*k;y+=(quadrant>>1)*k;
     }
     const width=Math.ceil((w-x)/f),height=Math.ceil((h-y)/f);
     const freeCells=new Uint8Array(pitch*height);
     for(let v=0;v<height;v++)for(let u=0;u<width;u++)
       freeCells[v*pitch+u]=bits[(y+v*f)*w+x+u*f];
     return {id:y*f+x,width,height,pitch,freeCells};
   });
   return new Promise((resolve,reject)=>fitter.start({},tiles,({result,error})=>{
     if(error)return reject(Error(error));
     if(!result)return resolve({w:1,h:1,places:[]});
     const {w,h,places}=result;
     resolve({w,h,places});
   }));
 }
 async function read(frame,height,pinned,progress){
   const ticket=++revision;
   const [api,input]=await Promise.all([player(),source||preset()]);
   if(ticket!==revision)return;
   const settings=input.settings;
   const key=height+'-'+(source?'link':'original');
   if(key!==activeKey){
     const scene=structuredClone(input);
     scene.frame=0;scene.lap=0;scene.cameras=[];scene.scrollTop=0;
     if(height){
       if(!settings.verticalMotion||settings.verticalMotion==='off')throw Error('Здесь высоту задаёт сама фигура. Оставьте поле строк пустым.');
       scene.settings.heightFactor='fraction';
       scene.settings.heightFraction={numerator:height,denominator:settings.rows,adjustment:0};
     }
     await api.open(JSON.stringify(scene));
     if(ticket!==revision)return;
     activeKey=key;
   }
   const until=performance.now()+180000;
   while(ticket===revision){
     const state=api.follow(frame);
     if(state.error)throw Error(state.error);
     if(state.ready)break;
     if(performance.now()>until)throw Error('Расчёт занимает больше трёх минут. Выберите более близкий кадр.');
     progress(state.frame);
     await sleep(32);
   }
   if(ticket!==revision)return;
   const data=api.snapshot(),{w,h}=data;
   if(w*h>4194304)throw Error('Для сборки нужно поле до 4 194 304 клеток.');
   if(height&&height!==h)throw Error('Маятник построил '+h+' строк вместо '+height+'. Проверьте размер поля.');
   const radius=Math.ceil(settings.rows/2);
   const body=settings.triangleOnly?radius:2*radius-Number(settings.singleMiddleRow);
   const vertical=settings.verticalMotion==='pendulum'&&settings.horizontalMotion==='off';
   const horizontal=settings.horizontalMotion==='pendulum'&&settings.verticalMotion==='off';
   // Обе ветви перемещаются попеременно. Проход одной ветви между
   // крайними положениями занимает два кадра на каждое деление пути.
   let half=0;
   if(vertical)half=h<body?h-1:h-body;
   if(horizontal)half=w<2*radius-1?w-1:w-(2*radius-1);
   const row={frame,w,h,half,bits:Uint8Array.from(data.bits,b=>b+1),levels:[]};
   const order=settings.phaseOrder||[0,1,2,3];
   if(!Array.isArray(order)||order.length!==4||new Set(order).size!==4||
      order.some(id=>!Number.isInteger(id)||id<0||id>3))throw Error('Некорректный порядок фаз.');
   if(pinned&&pinned.w===w&&pinned.h===h)row.levels=pinned.levels;
   else for(const f of [2,4,8]){
     row.levels.push(await split(row,f,order));
     if(ticket!==revision)return;
   }
   return row;
 }
 // После закрепления новые биты могут выходить за прежнюю видимую границу.
 function pin(row){
   const {w,h}=row;
   const levels=row.levels.map(({places},j)=>{
     const f=2<<j;
     if(places.length!==f*f)throw Error('Для закрепления дождитесь заполнения всех фаз.');
     const x0=Math.min(...places.map(p=>p.x)),y0=Math.min(...places.map(p=>p.y));
     return {places:places.map(p=>({...p,x:p.x-x0,y:p.y-y0})),
       w:Math.max(...places.map(p=>p.x+Math.ceil((w-p.id%f)/f)))-x0,
       h:Math.max(...places.map(p=>p.y+Math.ceil((h-Math.floor(p.id/f))/f)))-y0};
   });
   return {frame:row.frame,w,h,levels};
 }
 return {load,defaults,read,pin,cancel(){revision++},get custom(){return !!source}};
})();
