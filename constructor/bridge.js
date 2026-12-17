'use strict';
// РомбоМаятник сам разбирает ссылку, считает кадры и проигрывает сцену.
// В проект переносим независимые биты выбранного кадра.
(() => {
  const dialog=$('rhombDialog'), input=$('rhombInput'), file=$('rhombFile');
  const take=$('rhombTake'), info=$('rhombInfo'), error=$('rhombError');
  let api, timer, stage, loading, valid, dimensions;
  function mapping(src) {
    const mode=$('rhombFit').value, w=width(), h=project.n;
    if (mode==='center') {
      const x=Math.max(0,Math.floor((src.w-w)/2)), y=Math.max(0,Math.floor((src.h-h)/2));
      return {x,y,w:Math.min(src.w,w),h:Math.min(src.h,h),step:1};
    }
    let step=1, x=0, y=0;
    while (mode==='phase' && (Math.ceil((src.w-x)/step)>w || Math.ceil((src.h-y)/step)>h)) {
      step*=2;
      x=Math.floor(src.w/2)%step;
      y=Math.floor(src.h/2)%step;
    }
    return {x,y,w:Math.ceil((src.w-x)/step),h:Math.ceil((src.h-y)/step),step};
  }
  function projectBits(src) {
    const {x,y,w,h,step}=mapping(src);
    if (w>1024 || h>1024) throw Error('Для слоя до 1024 × 1024 выберите фазу или центр.');
    const bits=new Int8Array(w*h);
    for (let r=0,i=0;r<h;r++) {
      let from=(y+r*step)*src.w+x;
      for (let c=0;c<w;c++,from+=step) bits[i++]=src.bits[from];
    }
    if (!bits.some(b=>b>=0)) throw Error('Выборка пуста. Смените кадр или способ переноса.');
    return Phases.snapshot({w,h,bits});
  }
  function refreshRhomb() {
    if (!api || loading || !valid) return;
    const {frame,target,busy,error:problem}=api.state;
    take.disabled=true;
    if (problem) { info.textContent=problem; return; }
    if (busy || target!=null) { info.textContent='Расчёт кадра '+(target??frame); return; }
    if (!dimensions || dimensions.frame!==frame) {
      try {
        const {w,h,block}=api.snapshot();
        dimensions={w,h,block,frame};
      } catch (e) { info.textContent=e.message; return; }
    }
    const {w,h,step}=mapping(dimensions);
    const tooBig=w>1024 || h>1024, full=project.layers.length>=Phases.limit;
    info.textContent=(dimensions.block?'Блок · ':'')+'Кадр '+frame+' · '+dimensions.w+' × '+dimensions.h+
      ' → '+w+' × '+h+(step>1?' · шаг '+step:'')+
      (full?' · Нет свободного слоя':tooBig?' · Для слоя до 1024 × 1024 выберите фазу или центр':'');
    take.disabled=tooBig || full;
  }
  function controls(disabled) {
    for (const id of ['rhombLoad','rhombOriginal','rhombFileBtn','rhombScale']) $(id).disabled=disabled;
  }
  async function loadScene(value) {
    if (!api || loading) return;
    const current=api;
    loading=true; valid=false; dimensions=null;
    error.textContent=''; info.textContent='Открываю сцену…';
    controls(true); take.disabled=true;
    try {
      if (value instanceof File && !/\.zerkframe$/i.test(value.name)) value=await value.text();
      if (current!==api) return;
      if (typeof value==='string' && !value.trim()) throw Error('Вставьте ссылку или выберите файл сцены.');
      await current.open(value);
      if (current!==api) return;
      valid=true; input.value='';
    } catch (e) {
      if (current===api) { error.textContent=e.message; info.textContent=''; }
    } finally {
      if (current===api) { loading=false; controls(false); refreshRhomb(); }
    }
  }
  $('openRhomb').onclick=()=>{
    stop();
    dialog.showModal();
    error.textContent=''; info.textContent='Открываю РомбоМаятник…';
    take.disabled=true; controls(true);
    $('rhombOriginal').hidden=!layer().phase?.romb?.link;
    const frame=stage=document.createElement('iframe');
    frame.id='universalStage';
    frame.title='Поле и пульт РомбоМаятника 2';
    frame.onload=()=>{
      if (stage!==frame) return;
      api=frame.contentWindow.RhombScenePlayer;
      if (!api?.snapshot) { info.textContent='Не удалось загрузить плеер. Закройте окно и повторите.'; return; }
      // В этом окне оставляем поле и родную нижнюю панель воспроизведения.
      frame.contentDocument.getElementById('romb-controls')?.parentElement.style.setProperty('display','none','important');
      controls(false); valid=true;
      timer=setInterval(refreshRhomb,300);
      if (!$('rhombOriginal').hidden) loadScene(layer().phase.romb.link);
      else refreshRhomb();
    };
    frame.src='../mayatnik/romb-2.html?player=universal&v=587';
    $('rhombStage').replaceChildren(frame);
    input.focus();
  };
  $('rhombScale').onclick=()=>api?.zoom(0);
  $('rhombClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    clearInterval(timer);
    api=stage=dimensions=null;
    valid=loading=false;
    $('rhombStage').replaceChildren();
    input.value='';
  };
  $('rhombOriginal').onclick=()=>loadScene(layer().phase.romb.link);
  $('rhombLoad').onclick=()=>loadScene(input.value.trim());
  input.onkeydown=e=>{ if (e.key==='Enter') $('rhombLoad').click(); };
  $('rhombFileBtn').onclick=()=>file.click();
  file.onchange=()=>{ if (file.files.length) loadScene(file.files[0]); file.value=''; };
  $('rhombFit').onchange=()=>{ error.textContent=''; refreshRhomb(); };
  take.onclick=()=>{
    if (!api || !valid || loading || project.layers.length>=Phases.limit) return;
    try {
      const state=api.state;
      if (state.busy || state.target!=null || state.error) throw Error(state.error || 'Дождитесь расчёта кадра.');
      const src=api.snapshot(), snap=projectBits(src);
      let link='';
      try { link=new URL(api.link()).hash; } catch { /* Длинная сцена допускает снимок без ссылки. */ }
      const phase={path:[],t:project.t,snap,romb:{frame:src.frame,link}};
      dialog.close();
      edit(()=>{
        if ($('rhombSolo').checked) for (const l of project.layers) l.visible=false;
        project.layers.push({...source(),phase,path:'still',blend:'over'});
        project.active=project.paint=project.layers.length-1;
        project.tab='build'; project.view=Phases.view();
        resetCamera();
      },false);
      if (!link) message('Снимок добавлен без ссылки на исходную сцену.');
    } catch (e) { error.textContent=e.message; }
  };
})();
