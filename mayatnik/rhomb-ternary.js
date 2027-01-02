/* Троичные автоматы. Исходное поле доступно только для чтения. */
(() => {
  "use strict";
  const rules=[1635,993,600,1599,2040,1749,588];
  const rates=[1,2,4,8,16];
  const pack=(r,g,b)=>new Uint32Array(new Uint8Array([r,g,b,255]).buffer)[0];
  const colors=[0,0,pack(18,111,115),pack(67,255,207),pack(171,63,41),pack(255,183,77)];

  function count(seed,direction,max){
    // Не ограничивать двоичную строку точностью Number.
    if(direction<0 && seed==="1")return seed;
    const carry=direction>0?"1":"0";
    let i=seed.length-1;
    while(i>=0 && seed[i]===carry)i--;
    if(i<0)return seed.length===max?"1":"1"+"0".repeat(seed.length);
    return (seed.slice(0,i)+carry+(carry==="1"?"0":"1").repeat(seed.length-1-i)).replace(/^0/,"");
  }

  function snapshot({W,H,val}){
    const rows=[];
    for(let y=0;y<H;y++){
      const start=y*W,end=start+W;
      let a=start,b=end;
      while(a<b&&val[a]<0)a++;
      if(a===b)continue;
      while(val[b-1]<0)b--;
      rows.push({y,left:a-start,right:b-start});
    }
    if(!rows.length)return null;
    const top=rows[0].y,height=rows[rows.length-1].y-top+1;
    return {W,H,rows,top,height,source:val.slice(),bits:val.slice(),trits:new Uint8Array(val.length),
      a:new Uint8Array(W+2*height),b:new Uint8Array(W+2*height)};
  }

  function evolve(s,code,row,binary,mask){
    const {W,source,top,height,bits,trits}=s;
    const rule=Array.from({length:7},(_,i)=>Math.floor(code/3**i)%3);
    let a=s.a,b=s.b;
    a.fill(0);
    // В строке сохраняются исходные X. Пустота не даёт вклада в начальную сумму.
    if(row){
      for(let x=row.left;x<row.right;x++)a[height+x]=Number(source[row.y*W+x]===1);
    }else{
      // Разряд единиц на якоре Маятника, следующие разряды идут влево.
      const left=height+Math.floor((W-1)/2)+1-binary.length;
      for(let j=0;j<binary.length;j++)a[left+j]=Number(binary[j]);
    }
    let changed=0;
    // Снаружи поля тоже развивается автомат. Сужаем диапазон только на
    // уже ненужные крайние клетки, исключая перенос с одного края на другой.
    for(let t=0;t<height;t++){
      const off=(top+t)*W;
      for(let x=0;x<W;x++){
        const i=off+x,v=source[i],state=a[height+x];
        trits[i]=state;
        if(v<0)continue;
        const flip=(mask>>state)&1;
        bits[i]=v^flip;
        changed+=flip;
      }
      if(t+1<height){
        for(let x=t+1;x<a.length-1-t;x++)b[x]=rule[a[x-1]+a[x]+a[x+1]];
        const tmp=a;a=b;b=tmp;
      }
    }
    s.changed=changed;
    s.colors=mask?null:colors;
    return s;
  }

  function mount({anchor,storageKey,pause,redraw,getPaint,shades,host}){
    const key=storageKey+".ternary.v1";
    let prefs;
    try{prefs=JSON.parse(localStorage.getItem(key))}catch{}
    let code=rules.includes(prefs?.code)?prefs.code:588;
    let rate=rates.includes(prefs?.rate)?prefs.rate:2;
    let mode=prefs?.mode==="rows"?"rows":"binary";
    let mask=[0,1,2,4,6].includes(prefs?.mask)?prefs.mask:0;
    let current=null,stamp=null,scene=null,binary="1",index=0,playing=false,timer=0,dirty=false;
    const group=document.createElement("div");
    group.id="romb-ternary-group";
    group.className="romb-control-group romb-view-group";
    group.dataset.rombGroup="ternary";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","Троичные автоматы · Маятник и анимация зерна");
    group.innerHTML='<div class="romb-group-title" data-icon="△">Троичные</div>';
    anchor.after(group);
    const buttons=[];
    function button(id,label,title,action,on){
      const b=document.createElement("button");
      b.type="button";b.className="gz-hx";b.id="romb-t3-"+id;
      b.title=title;b.setAttribute("aria-label",title);
      const span=document.createElement("span");
      span.className="gz-nm";b.append(span);group.append(b);
      b.onclick=()=>{
        action();
        try{localStorage.setItem(key,JSON.stringify({mode,mask,code,rate}))}catch{}
        sync();redraw();
      };
      buttons.push({b,span,label,on});
      return b;
    }
    function sync(){
      for(const {b,span,label,on} of buttons){
        const name=typeof label==="function"?label():label;
        if(span.textContent!==name)span.textContent=name;
        if(on)b.setAttribute("aria-pressed",String(on()));
      }
    }
    function halt(){
      clearTimeout(timer);timer=0;playing=false;
    }
    function clear(reason="Исходный кадр"){
      halt();scene=null;dirty=false;delete info.dataset.changed;
      report(reason,"");
      sync();
    }
    function start(){
      if(!current){clear("Нужно поле");return false}
      if(!scene){
        pause();
        scene=snapshot(current);
        if(!scene){clear("Нет битов");return false}
        index=0;binary="1";
      }
      dirty=true;
      return true;
    }
    function move(delta){
      if(mode==="rows")index=(index+delta+scene.rows.length)%scene.rows.length;
      else binary=count(binary,delta,Math.floor((scene.W-1)/2)+1);
      dirty=true;
    }
    function arm(){
      if(!timer&&playing){
        timer=setTimeout(()=>{
          timer=0;
          if(!playing)return;
          move(1);redraw();
        },1000/rate);
      }
    }
    function choose(m){
      inline.close();mode=m;index=0;binary="1";start();
    }
    let standalone;
    function onField(config){
      clear();
      if(rules.includes(config.rule))code=config.rule;
      if(!inline.open(code,config))report("Завершите","построение");
    }
    function openPendulum(link=false){
      inline.pause();
      standalone??=window.RhombTernaryView.mount({rules,storageKey:key,getCode:()=>code,getPaint,shades,onField,custom:inline.custom,pause(){
        halt();pause();sync();
      }});
      standalone.open(link,inline.state(),inline.source);
    }
    button("pendulum","◇ Маятник 3","Троичный маятник на основном поле · повторно вернуться к кадру",()=>{
      if(inline.active)inline.close();else onField({rule:code});
    },()=>inline.active);
    button("compare","▦ Все 7","Сравнить семь троичных маятников в отдельном окне",()=>openPendulum());
    const inline=window.RhombTernaryField.mount({host,group,getPaint,shades,redraw,key,update(m,source){
      if(m)code=m.code;
      if(m?.seed){
        report("Стр. "+m.frame+"/"+m.H,m.seed.join(""));
        info.title="Источник "+source.code+" · ход "+source.frame+" · правило "+code+" · "+info.title;
      }else if(m)report("Правило "+m.code,"Ход "+m.frame+"/"+m.N);
      else report("Исходный кадр","");
      sync();
    }});
    if(inline.initial)requestAnimationFrame(()=>requestAnimationFrame(()=>onField(inline.initial)));
    if(new URLSearchParams(location.search).get("ternary")==="pendulum")requestAnimationFrame(()=>openPendulum(true));
    button("paint","◈ Раскраска","Открыть общую раскраску и цвета тритов 0, 1, 2",()=>inline.openColors());
    button("fit","↔ Вписать","Показать целиком троичное поле",()=>inline.fit());
    button("binary","1  10  11…","Зерно по порядку · двоичный счёт с единицы",()=>choose("binary"),()=>!inline.active&&mode==="binary");
    button("rows",()=>inline.active?"↧ Строки 3":"↧ Строки","Зерно из строк текущего маятника сверху вниз. В троичном режиме повторное нажатие возвращает исходный ход",()=>{
      if(inline.active)inline.toggleRows();else choose("rows");
    },()=>inline.active?inline.rowMode:mode==="rows");
    button("mix","⊕ Сумма 3","Прибавить рост к исходным клеткам по модулю 3. Повторно показать только рост",()=>inline.toggleMix(),()=>inline.mixed);
    button("play",()=>playing||inline.running?"Ⅱ Пауза":"▶ Пускъ","Пуск или пауза маятника либо перебора зерна",()=>{
      if(inline.active)return inline.play();
      if(playing)halt();else if(start())playing=true;
    },()=>playing||inline.running);
    button("prev","◀ Шагъ","Предыдущий ход или зерно",()=>{if(inline.active)return inline.step(-1);halt();if(start())move(-1)});
    button("next","Шагъ ▶","Следующий ход или зерно",()=>{if(inline.active)return inline.step(1);halt();if(start())move(1)});
    button("first","↤ Сначала","Пауза и возврат к первому ходу или зерну",()=>{if(inline.active)return inline.step(0);halt();choose(mode)});
    button("speed",()=>"◷ "+rate+" / с","Скорость перебора · 1, 2, 4, 8 или 16 зёрен в секунду",()=>{
      rate=rates[(rates.indexOf(rate)+1)%rates.length];clearTimeout(timer);timer=0;
    });
    button("off","◇ Кадръ","Выключить автомат и показать исходный кадр",()=>{inline.close();clear()},()=>!inline.active&&!scene);
    const info=document.createElement("output");
    info.id="romb-t3-info";
    info.style.cssText="display:block;width:100%;max-width:var(--gz-w,120px);font:12px/15px monospace!important;text-align:center;color:#84ebd6;white-space:pre;overflow:hidden;background:#101921";
    group.append(info);
    function report(label,text){
      // Показать середину длинной строки. Полная запись остаётся в подсказке.
      const mid=Math.floor(text.length/2);
      const short=text.length>16?"…"+text.slice(mid-7,mid+7)+"…":text;
      info.textContent=label+"\n"+(short||"·");
      info.title=label+" · "+text;
    }
    button("color","◈ Цветъ","Окраска · 0 исходный, 1 бирюзовый, 2 оранжевый. Биты сохранены",()=>{mask=0;start()},()=>mask===0);
    button("bits",()=>"⊕ Биты "+({0:"",6:"1+2",2:"1",4:"2",1:"0"})[mask],
      "Инверсия копии кадра · нажимайте для выбора состояний 1+2, 1, 2 или 0",()=>{
        mask=({0:6,6:2,2:4,4:1,1:6})[mask];start();
      },()=>!!mask);
    for(const n of rules)button(String(n),"△ "+n,"Троичный автомат "+n,()=>{code=n;if(inline.active)inline.rule(n);else start()},()=>code===n);
    report("Исходный кадр","");sync();
    window.addEventListener("pagehide",()=>{halt();sync()});
    return {
      inline,
      prepare(field,key){
        if(scene){
          let changed=stamp!==key||field!==current||scene.W!==field.W||scene.H!==field.H;
          // Ручное редактирование возможно без смены номера кадра.
          for(let i=0;!changed&&i<field.val.length;i++)changed=scene.source[i]!==field.val[i];
          if(changed)clear();
        }
        stamp=key;current=field;
        if(!scene)return null;
        if(dirty){
          const row=mode==="rows"?scene.rows[index]:null;
          evolve(scene,code,row,binary,mask);
          const seed=row?scene.source.subarray(row.y*scene.W+row.left,row.y*scene.W+row.right).join("").replace(/-1/g,"·"):binary;
          report(row?"Y "+row.y+" · "+(index+1)+"/"+scene.rows.length:"Зерно · "+code,seed);
          info.dataset.changed=String(scene.changed);
          dirty=false;
        }
        arm();
        return scene;
      },
      leave(){if(scene)clear();current=null}
    };
  }
  const api={mount,snapshot,evolve,count,rules};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else window.RhombTernary=api;
})();
