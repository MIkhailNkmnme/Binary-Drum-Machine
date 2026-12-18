// A colour travels with its source cell. Transparent holes stay transparent,
// and both palettes preserve the viewer's high-bit test for 0 and 1.
function phaseWave(controls,refresh) {
  const box=document.createElement('div');
  box.className='phase-wave';
  box.innerHTML=`
    <div class="choices"><button id="waveOut">Из центра</button><button id="waveIn">К центру</button></div>
    <div id="waveTools" hidden>
      <input type="range" id="waveRange" min="0" value="0" aria-label="Ход волны цвета">
      <div class="wave-row"><button id="wavePause">Пауза</button><span id="waveLabel"></span><button id="waveOff">Убрать цвет</button></div>
    </div>`;
  controls.querySelector('#splitPoint').after(box);
  const slider=$('waveRange');
  let inward=false,playing=false,enabled=false,frame=0,model=null,source,dist,tick=-1,max=0,startTime;
  const bright=new Uint32Array(256),dim=new Uint32Array(256);
  const stops=[[104,240,218],[91,167,255],[222,139,246],[255,134,96],[255,224,125]];
  const pack=(r,g,b)=>(255<<24)|(b<<16)|(g<<8)|r;
  for(let i=0;i<256;i++) {
    const v=i*4/255,j=Math.min(3,Math.floor(v));
    const rgb=stops[j].map((p,k)=>Math.round(p+(stops[j+1][k]-p)*(v-j)));
    bright[i]=pack(...rgb);dim[i]=pack(...rgb.map(c=>Math.round(c*.32)));
  }
  function ui() {
    $('waveTools').hidden=!enabled;
    $('waveOut').setAttribute('aria-pressed',enabled && !inward);
    $('waveIn').setAttribute('aria-pressed',enabled && inward);
    $('wavePause').textContent=playing?'Пауза':Number(slider.value)===max?'Снова':'Пуск';
  }
  function paint() {
    const progress=Number(slider.value),out=model.data;
    for(let i=0;i<out.length;i++) {
      const p=source[i],d=inward?max-dist[i]:dist[i];
      if(!p || d>progress)out[i]=p;
      else out[i]=(p&0x808080?bright:dim)[Math.floor(255*d/max)];
    }
    $('waveLabel').textContent=progress+' / '+max;
    ui();
  }
  function capture(next) {
    if(!enabled)return;
    if(next!==model || tick!==next.tick) {
      model=next;tick=next.tick;
      const {size,x,y,data}=model,center=size>>1;
      dist=new Uint16Array(data.length);source=new Uint32Array(data.length);
      max=0;
      for(let j=0,p=0;j<size;j++) {
        const row=Math.abs(y.order[j]-center);
        for(let i=0;i<size;i++,p++)if(data[p]) {
          const d=row+Math.abs(x.order[i]-center);
          dist[p]=d;if(d>max)max=d;
        }
      }
      slider.max=max;
    }
    source.set(model.data);
    paint();
  }
  function pause() {
    cancelAnimationFrame(frame);playing=false;ui();
  }
  function stop() {
    pause();
    if(model)model.data.set(source);
    enabled=false;model=null;dist=source=null;tick=-1;ui();
  }
  function run() {
    pause();
    if(+slider.value===max)slider.value=0;
    playing=true;
    const initial=+slider.value;
    startTime=performance.now()+250;
    function advance(now) {
      if(!playing || !model)return;
      const n=Math.min(max,initial+Math.floor(Math.max(0,now-startTime)*max/7500));
      if(n!==+slider.value) {slider.value=n;paint();refresh();}
      if(n>=max)pause();
      else frame=requestAnimationFrame(advance);
    }
    ui();frame=requestAnimationFrame(advance);
  }
  function begin(next,reverse) {
    stop();inward=reverse;enabled=true;slider.value=0;
    capture(next);refresh();run();
  }
  slider.oninput=()=>{pause();paint();refresh();};
  $('waveOff').onclick=()=>{stop();refresh();};
  $('wavePause').onclick=()=>playing?pause():run();
  ui();
  return {capture,stop,begin};
}
