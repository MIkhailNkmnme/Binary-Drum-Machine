"use strict";
(() => {
  const codec=import('./player-checkpoint-codec.mjs?v=1');
  const API='https://media.1001100.online/mayatnik-api/checkpoints';
  const BACKUP='https://zerkalius-mayatnik-journal.zerkalius-1001100.workers.dev/mayatnik-api/checkpoints';
  const TOKEN_KEY='zerkalius.player.librarySession';
  let database;
  function db(){
    return database??=new Promise((resolve,reject)=>{
      const request=indexedDB.open('zerkalius-player-checkpoints',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('states');
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });
  }
  async function localState(value){
    const store=await db();
    return await new Promise((resolve,reject)=>{
      const tx=store.transaction('states',value?'readwrite':'readonly');
      const request=value?tx.objectStore('states').put(value,'latest'):tx.objectStore('states').get('latest');
      tx.oncomplete=()=>resolve(value||request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  }
  function element(tag,text,attrs={}){const node=document.createElement(tag);if(text!=null)node.textContent=text;for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);return node}
  function mount(options){
    const root=options.root,status=element('output',null,{role:'status'}),auto=element('input',null,{type:'checkbox'});
    auto.checked=true;try{auto.checked=localStorage.getItem('xor.phone.checkpointAuto')!=='0'}catch{}
    const autoLabel=element('label','Автосохранение в браузере');autoLabel.prepend(auto);
    autoLabel.className='checkpointAuto';
    const save=element('button','Сохранить файл'),open=element('button','Открыть файл'),resume=element('button','Из браузера');
    const loginButton=element('button','Пароль библиотеки'),publish=element('button','В библиотеку');
    const library=element('a','Библиотека кадров',{href:'player-library.html'}),file=element('input',null,{type:'file',accept:'.zkframe,application/octet-stream',hidden:''});
    const share=element('input',null,{type:'url',readonly:'',hidden:'','aria-label':'Ссылка на рассчитанный кадр'}),copy=element('button','Копировать ссылку',{hidden:''});
    root.append(autoLabel,save,open,resume,loginButton,publish,library,file,status,share,copy);
    status.className='checkpointStatus';share.className='checkpointShare';
    let session=null,api=API,operation=false,timer,autoBusy=false,lastSaved='',destroyed=false,pendingCloud=null;
    try{const saved=JSON.parse(sessionStorage.getItem(TOKEN_KEY));if(saved?.expires>Date.now()&&/^[a-f0-9]{64}$/.test(saved.token))session=saved}catch{}
    let authenticated=false;
    function message(text){status.textContent=text}
    function actions(){for(const button of [save,open,resume,loginButton])button.disabled=operation;publish.disabled=operation||!authenticated}
    function forget(){session=null;authenticated=false;try{sessionStorage.removeItem(TOKEN_KEY)}catch{}actions()}
    async function request(path='',init={},auth=false){
      const headers=new Headers(init.headers);
      const usedToken=session?.token;
      if(auth){if(!session)throw Error('Введите пароль библиотеки.');headers.set('Authorization','Bearer '+session.token)}
      let response;
      try{response=await fetch(api+path,{...init,headers})}catch(error){if(api!==API)throw error;api=BACKUP;response=await fetch(api+path,{...init,headers})}
      if(response.status>=500&&api===API){api=BACKUP;response=await fetch(api+path,{...init,headers})}
      const result=await response.json().catch(()=>({}));
      if(!response.ok){if(response.status===401&&(!auth||session?.token===usedToken))forget();throw Error(result.error||'Библиотека временно недоступна.')}
      return result;
    }
    async function login(password){
      message('Проверяю пароль библиотеки…');
      try{
        session=await request('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
        authenticated=true;try{sessionStorage.setItem(TOKEN_KEY,JSON.stringify(session))}catch{}
        message('Пароль принят. Сохранение в библиотеку доступно.');actions();
      }catch(error){message(error.message);throw error}
    }
    const loginDialog=element('dialog',null,{class:'checkpointDialog'}),loginForm=element('form'),password=element('input',null,{type:'password',autocomplete:'current-password',required:'','aria-label':'Пароль библиотеки'});
    const loginText=element('output',null,{role:'status'}),loginSubmit=element('button','Войти',{type:'submit'}),loginCancel=element('button','Отмена',{type:'button'});
    loginForm.append(element('p','Пароль тот же, что в плеере.'),password,loginText,loginSubmit,loginCancel);loginDialog.append(loginForm);document.body.append(loginDialog);
    loginButton.onclick=()=>{password.value='';loginText.textContent='';loginDialog.showModal();password.focus()};
    loginCancel.onclick=()=>loginDialog.close();loginDialog.onclose=()=>{password.value=''};
    loginForm.onsubmit=async event=>{
      event.preventDefault();const value=password.value;password.value='';loginSubmit.disabled=true;
      try{await login(value);loginDialog.close()}catch(error){loginText.textContent=error.message;password.focus()}finally{loginSubmit.disabled=false}
    };
    const describe=element('dialog',null,{class:'checkpointDialog'}),form=element('form'),title=element('input',null,{maxlength:'160',required:'','aria-label':'Название кадра'}),description=element('textarea',null,{maxlength:'4000',rows:'5','aria-label':'Описание кадра'}),send=element('button','Сохранить в библиотеку',{type:'submit'}),cancel=element('button','Отмена',{type:'button'}),cloudStatus=element('output',null,{role:'status'});
    form.append(element('h2','Кадр в библиотеке'),element('label','Название'),title,element('label','Описание'),description,cloudStatus,send,cancel);describe.append(form);document.body.append(describe);cancel.onclick=()=>describe.close();
    publish.onclick=()=>run(async()=>{
      message('Подготавливаю кадр для библиотеки…');pendingCloud=await capture();
      title.value='Кадр '+pendingCloud.frame+' · N '+pendingCloud.rows;description.value='';cloudStatus.textContent='';describe.showModal();title.focus();
    });
    describe.addEventListener('close',()=>{pendingCloud=null});
    async function capture(){
      const state=await options.capture(false);
      const blob=await (await codec).encodeCheckpoint(state.snapshot,state.view);
      return {blob,preview:state.preview,frame:state.snapshot.frame,rows:state.snapshot.rows,created:new Date().toISOString()};
    }
    function download(blob,name){const url=URL.createObjectURL(blob),link=element('a',null,{href:url,download:name});link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
    async function run(action){
      if(operation)return;operation=true;actions();
      try{await action()}catch(error){message(error.message||'Не удалось сохранить кадр.')}finally{operation=false;actions()}
    }
    save.onclick=()=>run(async()=>{message('Подготавливаю рассчитанный кадр…');const value=await capture();download(value.blob,'zerkalius-N'+value.rows+'-frame-'+value.frame+'.zkframe');message('Файл состояния передан браузеру.')});
    open.onclick=()=>{file.value='';file.click()};
    async function restore(blob){
      message('Восстанавливаю рассчитанный кадр…');const saved=await (await codec).decodeCheckpoint(blob);
      await options.restore(saved);message('Кадр '+saved.frame+' восстановлен. Можно продолжать расчёт.');return saved;
    }
    function clearStateLocator(){const url=new URL(location.href);for(const key of ['checkpoint','n','preset','at','save'])url.searchParams.delete(key);history.replaceState(history.state,'',url)}
    file.onchange=()=>{const chosen=file.files?.[0];if(chosen)run(async()=>{const saved=await restore(chosen);clearStateLocator();await localState({blob:chosen,frame:saved.frame,rows:saved.rows,created:new Date().toISOString()});lastSaved=options.stamp()})};
    resume.onclick=()=>run(async()=>{const value=await localState();if(!value)throw Error('В этом браузере ещё нет сохранённого кадра.');await restore(value.blob);clearStateLocator();lastSaved=options.stamp()});
    form.onsubmit=event=>{event.preventDefault();run(async()=>{
      send.disabled=cancel.disabled=true;
      try{
        cloudStatus.textContent='Подготавливаю состояние…';const value=pendingCloud||await capture(),preview=value.preview||await options.preview();
        const draft=await request('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frame:value.frame,rows:value.rows,bytes:value.blob.size,title:title.value,description:description.value})},true);
        cloudStatus.textContent='Сохраняю данные расчёта…';
        await request('/'+draft.id+'/state',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:value.blob},true);
        cloudStatus.textContent='Сохраняю превью и описание…';
        const entry=await request('/'+draft.id+'/preview',{method:'POST',headers:{'Content-Type':'image/png'},body:preview},true).catch(async error=>{
          try{return await request('/'+draft.id)}catch{throw error}
        });
        share.hidden=copy.hidden=false;share.value=entry.url;message('Кадр сохранён в библиотеке. Ссылка готова.');describe.close();
      }catch(error){cloudStatus.textContent=error.message;throw error}finally{send.disabled=cancel.disabled=false}
    })};
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(share.value);message('Ссылка скопирована.')}catch{share.focus();share.select();message('Скопируйте выделенную ссылку.')}};
    auto.onchange=()=>{try{localStorage.setItem('xor.phone.checkpointAuto',auto.checked?'1':'0')}catch{}if(auto.checked)queueAuto();else clearTimeout(timer)};
    function queueAuto(delay=1200){
      clearTimeout(timer);if(!auto.checked||destroyed)return;
      timer=setTimeout(async()=>{
        if(autoBusy||operation||!options.canCapture()){queueAuto(2000);return}
        const stamp=options.stamp();if(stamp===lastSaved)return;
        autoBusy=true;
        try{
          const value=await options.capture(true);if(!value)return;
          const blob=await (await codec).encodeCheckpoint(value.snapshot,value.view);
          await localState({blob,frame:value.snapshot.frame,rows:value.snapshot.rows,created:new Date().toISOString()});
          lastSaved=stamp;message('В браузере сохранён кадр '+value.snapshot.frame+'.');
        }catch(error){message('Автосохранение: '+(error.message||'нет места в браузере.'))}finally{autoBusy=false}
      },delay);
    }
    async function start(){
      if(session)request('/session',{method:'POST'},true).then(()=>{authenticated=true;actions()}).catch(()=>forget());
      const params=new URLSearchParams(location.search),id=params.get('checkpoint');
      if(id){
        if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)){const error=Error('Некорректная ссылка на кадр.');message(error.message);options.loadError?.(error);return true}
        try{
          const entry=await request('/'+id),response=await fetch(api+'/'+id+'/state');
          if(!response.ok)throw Error('Состояние кадра недоступно.');
          const blob=await response.blob();await restore(blob);share.hidden=copy.hidden=false;share.value=entry.url;lastSaved=options.stamp();return true;
        }catch(error){message(error.message);options.loadError?.(error);return true}
      }
      if(!auto.checked||['n','preset','at','save'].some(key=>params.has(key)))return false;
      try{const value=await localState();if(value){await restore(value.blob);lastSaved=options.stamp();return true}}catch(error){message('Автовосстановление: '+error.message)}
      return false;
    }
    actions();
    window.addEventListener('pagehide',()=>{destroyed=true;clearTimeout(timer)});
    window.addEventListener('pageshow',()=>{destroyed=false;queueAuto()});
    return {login,start,queueAuto};
  }
  window.ZerkaliusPlayerCheckpoints={mount};
})();
