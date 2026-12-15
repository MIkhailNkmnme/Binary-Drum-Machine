"use strict";
(() => {
  const primary='https://media.1001100.online/mayatnik-api/checkpoints';
  const backup='https://zerkalius-mayatnik-journal.zerkalius-1001100.workers.dev/mayatnik-api/checkpoints';
  function bind(button,message,changed){
    let user=null,generation=0,revision=0,timer;
    const link=document.getElementById('librarySpare');
    function update(next){
      button.textContent=next?'Выйти из библиотеки':'Войти через Bitcoin';
      if(link){
        link.hidden=!next;
        link.textContent=next?.linked?'Заменить резервный кошелёк':'Добавить резервный кошелёк';
      }
      const previous=user;
      user=next;
      if(next?.account!==previous?.account||next?.linked!==previous?.linked)changed(!!next,next);
    }
    async function request(path,init={},auth=false){
      const version=revision;
      let response;
      try{response=await fetch(primary+path,{...init,credentials:auth?'include':'omit',cache:'no-store'})}
      catch{if(auth)throw Error('Сервер входа недоступен. Проверьте соединение.')}
      if(!auth&&(!response||response.status>=500))response=await fetch(backup+path,init);
      const data=await response.json();
      if(!response.ok){
        if(response.status===401&&auth&&revision===version)update(null);
        throw Error(data.error||'Библиотека временно недоступна.');
      }
      return data;
    }
    const post=(path,body)=>request(path,{method:'POST',body},true);
    async function refresh(){
      const version=++revision;
      try{
        const result=await post('/session');
        if(version===revision)update(result.account?result:null);
      }catch{/* Keep the current view during a network outage. */}
    }
    const dialog=document.createElement('dialog');
    dialog.className='checkpointDialog walletLogin';
    dialog.setAttribute('aria-labelledby','walletTitle');
    dialog.innerHTML='<h2 id="walletTitle">Вход через Bitcoin</h2>'+
      '<p></p><strong>media.1001100.online</strong>'+
      '<a hidden aria-label="Открыть в Lightning-кошельке"><canvas></canvas>Открыть кошелёк</a>'+
      '<small>Сверьте домен в кошельке. Сканируйте код только со своего экрана. Платёж и ввод секретных слов не нужны.</small>'+
      '<output role="status"></output><button type="button" hidden>Новый QR-код</button><button type="button">Закрыть</button>';
    document.body.append(dialog);
    const canvas=dialog.querySelector('canvas'),open=dialog.querySelector('a');
    const info=dialog.querySelector('p'),status=dialog.querySelector('output');
    const [retry,cancel]=dialog.querySelectorAll('button');
    function showQR(data){
      const n=data.rows.length;
      canvas.width=canvas.height=(n+8)*6;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#000';
      data.rows.forEach((row,y)=>{for(let x=0;x<n;x++)if(row[x]==='1')ctx.fillRect((x+4)*6,(y+4)*6,6,6)});
      open.href='lightning:'+data.lnurl;
      open.hidden=false;
    }
    function stop(){generation++;clearTimeout(timer);open.hidden=true;open.removeAttribute('href')}
    dialog.onclose=stop;
    dialog.onkeydown=e=>e.stopPropagation();
    cancel.onclick=()=>dialog.close();
    async function start(spare=false){
      stop();
      const current=generation;
      const active=()=>current===generation&&dialog.open;
      if(!dialog.open)dialog.showModal();
      retry.hidden=true;
      retry.onclick=()=>start(spare);
      dialog.querySelector('h2').textContent=spare?'Резервный кошелёк':'Вход через Bitcoin';
      info.textContent=spare?'1 из 2. Сканируйте новым кошельком, который ещё не использовали здесь. Второй ключ получит полный доступ к кадрам.':'Сканируйте в Lightning-кошельке с LNURL-auth. Вход сохранится на 30 дней.';
      status.textContent='Готовлю QR-код…';
      function failed(error){
        if(!active())return;
        stop();status.textContent=error.message;retry.hidden=false;
      }
      function wait(data){
        showQR(data);
        const until=Date.now()+120000;
        status.textContent='Жду подтверждения. Код действует 2 минуты.';
        async function poll(){
          if(!active())return;
          try{
            if(Date.now()>until)throw Error('Время истекло. Запросите новый код.');
            const result=await post('/bitcoin/poll',data.k);
            if(!active())return;
            if(result.pending){timer=setTimeout(poll,1800);return}
            if(result.confirm){
              info.textContent='2 из 2. Теперь подтвердите привязку кошельком, с которым вошли. Прежний резервный ключ и другие сеансы будут отключены.';
              wait(result);return;
            }
            if(!result.ok&&!result.linked)throw Error('Вход не подтверждён.');
            await refresh();
            if(!active())return;
            if(!user)throw Error('Браузер не сохранил сеанс. Разрешите cookie сайта.');
            dialog.close();
            message(result.linked?'Резервный кошелёк привязан.':'Вход через Bitcoin выполнен. Библиотека '+user.account+'.');
          }catch(error){failed(error)}
        }
        timer=setTimeout(poll,1800);
      }
      try{
        const data=await post(spare?'/bitcoin/link':'/bitcoin/start');
        if(active())wait(data);
      }catch(error){failed(error)}
    }
    if(link)link.onclick=()=>{
      if(user?.linked&&!confirm('Заменить резервный кошелёк? После подтверждения останутся текущий и новый кошельки. Остальные сеансы завершатся.'))return;
      start(true);
    };
    button.onclick=async()=>{
      if(!user)return start();
      ++revision;
      try{
        await post('/logout');
        ++revision;update(null);message('Вы вышли из библиотеки.');
      }catch(error){message(error.message)}
    };
    window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
    window.addEventListener('focus',()=>{if(!dialog.open)refresh()});
    return {request,refresh,get authenticated(){return !!user}};
  }
  window.ZerkaliusLibrarySession={bind,primary,backup};
})();
