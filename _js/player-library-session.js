"use strict";
(() => {
  const primary='https://media.1001100.online/mayatnik-api/checkpoints';
  const backup='https://zerkalius-mayatnik-journal.zerkalius-1001100.workers.dev/mayatnik-api/checkpoints';
  const tokenKey='zerkalius.player.librarySession';
  function bind(button,message,changed){
    let loggedIn=false,revision=0,temporary=null;
    // The same-site API sets an HttpOnly cookie. Only the backup host needs
    // the previous tab-only session, since it is on a different site.
    try{
      const saved=JSON.parse(sessionStorage.getItem(tokenKey));
      if(saved?.expires>Date.now()&&/^[a-f0-9]{64}$/.test(saved.token))temporary=saved;
    }catch{}
    function setTemporary(value){
      temporary=value;
      try{
        if(value)sessionStorage.setItem(tokenKey,JSON.stringify(value));
        else sessionStorage.removeItem(tokenKey);
      }catch{}
    }
    function update(value){
      loggedIn=value;
      button.textContent=value?'Выйти из библиотеки':'Пароль библиотеки';
      changed(value);
    }
    async function request(path,init={},auth=false){
      const headers=new Headers(init.headers);
      const legacy=auth&&temporary;
      if(legacy)headers.set('Authorization','Bearer '+legacy.token);
      const version=revision;
      const send=base=>fetch(base+path,{...init,headers,credentials:base===primary?'include':'omit',cache:'no-store'});
      let response;
      try{response=await send(primary)}catch(error){
        if(auth&&!legacy)throw error;
      }
      if((!response||response.status>=500)&&(!auth||legacy))response=await send(backup);
      const data=await response.json().catch(()=>({}));
      if(!response.ok){
        if(response.status===401&&auth&&version===revision){setTemporary(null);update(false)}
        throw Error(data.error||'Библиотека временно недоступна.');
      }
      return data;
    }
    async function refresh(){
      const version=revision;
      try{
        const result=await request('/session',{method:'POST'},true);
        if(version===revision)update(result.ok===true);
      }catch{/* A network outage must not erase an existing session. */}
    }
    async function login(password){
      ++revision;
      message('Проверяю пароль библиотеки…');
      try{
        const send=(base,remember)=>fetch(base+'/login',{method:'POST',credentials:remember?'include':'omit',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({password,remember})});
        let response;
        try{response=await send(primary,true)}catch{}
        if(!response||response.status>=500)response=await send(backup,false);
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Не удалось войти.');
        setTemporary(data.token?{token:data.token,expires:data.expires}:null);
        await request('/session',{method:'POST'},true);
        ++revision;update(true);
        message(temporary?'Вход через резервный сервер действует в этой вкладке.':'Вход в библиотеку сохранён на 30 дней.');
      }catch(error){message(error.message);throw error}
    }
    const dialog=document.createElement('dialog');
    dialog.className='checkpointDialog';
    dialog.setAttribute('aria-label','Вход в библиотеку');
    dialog.innerHTML='<form><label>Пароль библиотеки<input type="password" name="password" autocomplete="current-password" required></label>'+
      '<small>Пароль тот же, что в плеере. Вход сохранится в этом браузере на 30 дней.</small>'+
      '<output role="status"></output><button type="submit">Войти</button><button type="button">Отмена</button></form>';
    document.body.append(dialog);
    const input=dialog.querySelector('input'),error=dialog.querySelector('output'),submit=dialog.querySelector('button');
    dialog.querySelector('[type=button]').onclick=()=>dialog.close();
    dialog.onclose=()=>{input.value=''};
    dialog.querySelector('form').onsubmit=async event=>{
      event.preventDefault();
      const value=input.value;input.value='';submit.disabled=true;error.textContent='Проверяю пароль…';
      try{await login(value);dialog.close()}catch(e){error.textContent=e.message;input.focus()}finally{submit.disabled=false}
    };
    button.onclick=async()=>{
      if(!loggedIn){error.textContent='';dialog.showModal();input.focus();return}
      ++revision;
      try{
        await request('/logout',{method:'POST'},true);
        ++revision;setTemporary(null);update(false);message('Вы вышли из библиотеки.');
      }catch(e){message(e.message)}
    };
    window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
    window.addEventListener('focus',refresh);
    return {login,request,refresh,get authenticated(){return loggedIn}};
  }
  window.ZerkaliusLibrarySession={bind,primary,backup};
})();
