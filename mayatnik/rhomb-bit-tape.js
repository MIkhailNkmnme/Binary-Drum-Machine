// One bit for occupancy and one for the value. Row zero is the newest top.
(function(root){
  'use strict';
  const magic='ROMBTAP1', HEADER=32;
  function encode({field,frame,left,top,width,height,origin=0,depth=0,column=left}){
    if(!width || !height || left<0 || top<0 || left+width>field.W || top+height>field.H)
      throw Error('Нет полного поля для записи');
    const pitch=Math.ceil(width/8), bytes=new Uint8Array(HEADER+2*pitch*height);
    const h=new DataView(bytes.buffer);
    bytes.set(new TextEncoder().encode(magic));
    [width,height,frame,column,top-origin,depth].forEach((v,i)=>h.setInt32(8+4*i,v,true));
    for(let r=0;r<height;r++){
      const at=(r+top)*field.W+left, start=HEADER+r*2*pitch;
      for(let c=0;c<width;c++){
        const bit=field.val[at+c];
        if(bit<0)continue;
        const i=start+(c>>3),m=1<<(c&7);
        bytes[i]|=m;
        if(bit===1)bytes[i+pitch]|=m;
      }
    }
    return bytes;
  }
  function read(bytes){
    if(bytes.length<HEADER || new TextDecoder().decode(bytes.subarray(0,8))!==magic)
      throw Error('Нужен файл Рамки .rbt');
    const h=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const [width,height,frame,left,top,depth]=Array.from({length:6},(_,i)=>h.getInt32(8+i*4,true));
    const pitch=Math.ceil(width/8);
    if(width<1||width>16384||height<1||width*height>250000000||frame<0||depth<0||depth>height||
       bytes.length!==HEADER+2*height*pitch)throw Error('Повреждённый размер ленты');
    function bit(r,c){
      const at=HEADER+2*r*pitch+(c>>3),mask=1<<(c&7);
      return !(bytes[at]&mask)?-1:Number(!!(bytes[at+pitch]&mask));
    }
    return {width,height,frame,left,top,depth,bit};
  }
  // Output in time order, with no row padding. The top depth-1 rows can still change.
  function stream({width,height,depth,bit},mask=false){
    if(!depth)throw Error('Для этого поля нет выхода построчно');
    const bytes=new Uint8Array(Math.ceil(width*(height-depth+1)/8));
    for(let r=height-1,k=0;r>=depth-1;r--)for(let c=0;c<width;c++,k++){
      const b=bit(r,c);
      if(mask?b>=0:b===1)bytes[k>>3]|=1<<(k&7);
    }
    return bytes;
  }
  if(typeof module!=='undefined'){module.exports={encode,read,stream};return;}
  root.RhombBitTape={mount,read};
  function mount({host,stop,redraw}){
    const tools=document.createElement('div');
    tools.id='romb-tape-tools';
    tools.className='romb-control-group romb-edge-group romb-foldable';
    tools.dataset.rombGroup='tape';
    tools.hidden=true;
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Рамка и битовая лента');
    const panel=document.createElement('div'),content=document.createElement('div');
    panel.className='romb-group-panel';
    panel.id='romb-tape-panel';
    content.className='romb-group-content';
    function command(id,icon,name,hint){
      const b=document.createElement('button');
      b.type='button';b.className='gz-hx';b.id='romb-tape-'+id;
      b.title=hint;b.setAttribute('aria-label',name+' · '+hint);
      const glyph=document.createElement('span'),label=document.createElement('span');
      glyph.className='gz-ic';glyph.setAttribute('aria-hidden','true');glyph.textContent=icon;
      label.className='gz-nm';label.textContent=name;
      b.append(glyph,label);content.append(b);
      return b;
    }
    const lock=command('frame','▯','Рамка','Удерживать верхний край поля под кнопками');
    const open=command('open','↓','Лента','Просмотреть и сохранить ленту в битах');
    const cycle=command('cycle','↻','Цикл','Период двоичного узора');
    for(const b of [open,cycle]) {
      b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','romb-bit-tape');
    }
    try{panel.hidden=localStorage.getItem('romb-tape-folded')==='1';}catch{}
    const header=ZerkGroupHeader.create({title:'Биты',icon:'▯',dualPins:true,
      onToggle:()=>{
        panel.hidden=!panel.hidden;
        try{localStorage.setItem('romb-tape-folded',panel.hidden?'1':'0');}catch{}
        syncHeader();
        placement.update();
      },
      onPin:()=>placement.reset()
    });
    header.head.setAttribute('aria-controls',panel.id);
    header.head.title='Битовая лента · переместить за заголовок · Alt + Home вернёт на место';
    panel.append(content);
    tools.append(header.head,panel);
    host.append(tools);
    const placement=MayatnikRhombZenLayout.mountFloating(document.getElementById('romb-board'),tools,
      header.head,'romb-tape-position',null,{surface:tools,ignore:'.zgh-pin,.romb-group-panel'});
    function syncHeader(){
      header.sync({open:!panel.hidden,pinned:!tools.hasAttribute('data-positioned')});
      for(const pin of header.pins){
        pin.title='Вернуть группу на исходное место';
        pin.setAttribute('aria-label',pin.title);
      }
    }
    syncHeader();
    new MutationObserver(syncHeader).observe(tools,{attributes:true,attributeFilter:['data-positioned']});
    const position=()=>{if(!tools.hidden)placement.update();};
    new ResizeObserver(position).observe(tools);
    window.addEventListener('resize',position);
    const modal=document.createElement('dialog');
    modal.id='romb-bit-tape';
    modal.innerHTML=`<form method="dialog"><button aria-label="Закрыть">×</button></form>
      <h2>Битовая лента</h2><p data-info></p>
      <canvas aria-label="Лента сверху вниз. Белый — 1, чёрный — 0, синий — пустота"></canvas>
      <label>Строка <output></output><input type="range" min="0" step="1" aria-label="Прокрутка по строкам"></label>
      <div class="tape-links"><a download>Сохранить .rbt</a>
        <button type="button" data-stream>Биты</button><button type="button" data-mask>Маска</button>
        <label>Открыть .rbt<input type="file" accept=".rbt"></label>
        <a href="../issledovanie/bit-tape/" target="_blank" rel="noopener">Расчёт цикла ↗</a></div>
      <p data-result></p><details><summary>Число проходов в цикле</summary><p data-period></p></details>
      <p role="status"></p>`;
    document.body.append(modal);
    const find=s=>modal.querySelector(s),canvas=find('canvas'),slider=find('input[type=range]');
    const info=find('[data-info]'),result=find('[data-result]'),details=find('details'),file=find('input[type=file]');
    const status=find('[role=status]'),download=find('a[download]'),ctx=canvas.getContext('2d');
    let state,enabled=true,tape,url,serial=0,lines;
    try{enabled=localStorage.getItem('romb-tape-follow')!=='off';}catch{}
    const mark=()=>lock.setAttribute('aria-pressed',String(enabled));
    mark();
    lock.onclick=()=>{
      enabled=!enabled;mark();
      try{localStorage.setItem('romb-tape-follow',enabled?'on':'off');}catch{}
      redraw();
    };
    function paint(){
      if(!tape)return;
      const start=Number(slider.value),{width,bit}=tape;
      const image=ctx.createImageData(width,lines);
      for(let j=0,k=0;j<lines;j++)for(let x=0;x<width;x++,k+=4){
        const b=bit(start+j,x);
        image.data[k]=b<0?14:b*255;
        image.data[k+1]=b<0?51:b*255;
        image.data[k+2]=b<0?68:b*255;
        image.data[k+3]=255;
      }
      ctx.putImageData(image,0,0);
      find('output').textContent=(start+1)+'–'+(start+lines)+' / '+tape.height;
    }
    slider.oninput=paint;
    canvas.addEventListener('wheel',e=>{
      if(!tape||slider.disabled)return;
      e.preventDefault();
      slider.value=Number(slider.value)+Math.sign(e.deltaY)*(e.shiftKey?1:Math.max(1,Math.floor(lines/8)));
      paint();
    },{passive:false});
    function release(){if(url)URL.revokeObjectURL(url);url=null;}
    function display(bytes){
      tape=read(bytes);
      const {width,height,frame,depth}=tape;
      find('[data-stream]').hidden=find('[data-mask]').hidden=!depth;
      lines=Math.min(height,Math.max(1,Math.min(600,Math.ceil(width*.7),Math.floor(4000000/width))));
      canvas.width=width;canvas.height=lines;
      slider.max=height-lines;slider.value=0;slider.disabled=height===lines;
      info.textContent='Кадр '+frame+' · '+width+' × '+height+(depth?' · готовых строк '+(height-depth+1):'')+
        ' · белый 1, чёрный 0, синий — пусто';
      release();
      url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
      download.href=url;download.download='romb-'+frame+'-'+width+'x'+height+'.rbt';
      status.textContent='';paint();
    }
    async function show(expand){
      if(!state||modal.open)return;
      stop();
      const s=state,run=++serial;
      details.hidden=true;details.open=false;result.textContent='';
      modal.showModal();
      try{display(encode(s));}catch(e){status.textContent=e.message;return;}
      if(s.orbit){
        result.textContent='Ход — 1 025 проходов. ЧБ от кадра 1 073 повторяется через 1 049 600 проходов, на кадре 1 050 673. Уровни продолжают расти.';
        const a=document.createElement('a');a.href='../issledovanie/orbit-1073/period/orbit-full.zkr';
        a.download='orbit-full.zkr';a.textContent='Сохранить весь прогон ZKR';result.append(' ',a);
      }else if(s.baseUp){
        result.textContent='Вся лента растёт без повтора. С 207-го прохода повторяется узор готовых строк. Период содержит 716 цифр.';
        try{
          const response=await fetch('../issledovanie/bit-tape/period.json');
          if(!response.ok)throw Error();
          const data=await response.json();
          if(run!==serial)return;
          find('[data-period]').textContent=data.period;
          details.hidden=false;details.open=expand;
        }catch{if(run===serial)status.textContent='Полное число приведено в расчёте цикла.';}
      }else result.textContent='Открытая лента растёт. Для этих правил период выходящих строк не установлен.';
    }
    function saveRows(mask){
      if(!tape?.depth)return;
      const link=document.createElement('a');
      link.download='rows-'+tape.frame+(mask?'.mask':'.bits');
      link.href=URL.createObjectURL(new Blob([stream(tape,mask)],{type:'application/octet-stream'}));
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }
    find('[data-stream]').onclick=()=>saveRows(false);
    find('[data-mask]').onclick=()=>saveRows(true);
    open.onclick=()=>show(false);cycle.onclick=()=>show(true);
    file.onchange=async()=>{
      const f=file.files[0];file.value='';
      if(!f)return;
      const run=++serial;
      try{
        if(f.size>64000000)throw Error('Файл больше 64 МБ');
        const bytes=new Uint8Array(await f.arrayBuffer());
        if(serial!==run)return;
        display(bytes);details.hidden=true;result.textContent='Открыта сохранённая лента. Поле Маятника не менялось.';
      }catch(e){status.textContent=e.message;}
    };
    modal.addEventListener('close',()=>{++serial;release();tape=null;download.removeAttribute('href');});
    return function follow(data){
      state=data;
      if(tools.hidden!==!state)tools.hidden=!state;
      if(!state)return false;
      const known=data.orbit||data.baseUp;
      if(cycle.hidden===!!known)cycle.hidden=!known;
      return enabled;
    };
  }
})(globalThis);
