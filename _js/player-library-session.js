"use strict";
(() => {
  const primary='https://media.1001100.online/mayatnik-api/checkpoints';
  const backup='https://zerkalius-mayatnik-journal.zerkalius-1001100.workers.dev/mayatnik-api/checkpoints';
  function bind(button,message,changed){
    let user=null,generation=0,revision=0,timer,opening;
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
      catch(cause){
        if(auth)throw Object.assign(Error('Не удалось подключиться к media.1001100.online. Проверьте соединение.',{cause}),{network:true});
      }
      if(!auth&&(!response||response.status>=500))response=await fetch(backup+path,init);
      let data;
      try{data=await response.json()}
      catch(cause){
        if(init.signal?.aborted)throw cause;
        throw Error('Сервер библиотеки вернул неожиданный ответ (HTTP '+response.status+').',{cause});
      }
      if(!response.ok){
        if(response.status===401&&auth&&revision===version)update(null);
        throw Object.assign(Error(data.error||'Библиотека временно недоступна.'),{status:response.status});
      }
      return data;
    }
    const post=(path,body)=>request(path,{method:'POST',body},true);
    // Only bound the initial challenge and the session lookup. A signature,
    // confirmation or upload must never be submitted again automatically.
    async function connect(path,controller=new AbortController()){
      const timeout=setTimeout(()=>controller.abort(),8000);
      try{
        return await request(path,{method:'POST',signal:controller.signal},true);
      }catch(error){
        if(!controller.signal.aborted)throw error;
        throw Object.assign(Error('Сервер media.1001100.online не ответил за 8 секунд.'),{network:true});
      }finally{clearTimeout(timeout)}
    }
    async function refresh(){
      const version=++revision;
      try{
        const result=await connect('/session');
        if(version===revision)update(result.account?result:null);
      }catch{/* Keep the current view during a network outage. */}
    }
    const dialog=document.createElement('dialog');
    dialog.className='checkpointDialog walletLogin';
    dialog.setAttribute('aria-labelledby','walletTitle');
    dialog.innerHTML='<h2 id="walletTitle">Вход через Bitcoin</h2>'+
      '<div class="walletWays"><button type="button">Electrum</button><button type="button">Lightning · QR</button></div>'+
      '<p></p><strong>media.1001100.online</strong>'+
      '<a hidden aria-label="Открыть в Lightning-кошельке"><canvas></canvas>Открыть кошелёк</a>'+
      '<form hidden autocomplete="off">'+
        '<label>1. Ваш адрес из вкладки «Адреса»<input name="address" placeholder="bc1q… / 1… / 3…" maxlength="48" required spellcheck="false" autocapitalize="off"></label>'+
        '<small>Для входа используйте один и тот же адрес. Лучше выделить отдельный адрес без платежей.</small>'+
        '<label>2. Сообщение для Electrum<textarea name="challenge" readonly rows="4" placeholder="Сначала вставьте адрес" spellcheck="false"></textarea></label>'+
        '<button type="button" disabled>Скопировать сообщение</button>'+
        '<small>В Electrum откройте «Инструменты → Подписать/проверить сообщение». Вставьте сообщение и тот же адрес. Нажмите «Подписать».</small>'+
        '<label>3. Подпись из Electrum<textarea name="signature" required rows="2" maxlength="160" spellcheck="false" placeholder="Вставьте только подпись"></textarea></label>'+
        '<button type="submit">Войти</button></form>'+
      '<small class="walletSafety"></small><output role="status"></output>'+
      '<button class="walletRetry" type="button" hidden>Начать заново</button><button class="walletCancel" type="button">Закрыть</button>';
    document.body.append(dialog);
    const canvas=dialog.querySelector('canvas'),open=dialog.querySelector('a');
    const info=dialog.querySelector('p'),status=dialog.querySelector('output');
    const ways=dialog.querySelector('.walletWays'),[electrum,lightning]=ways.children;
    const form=dialog.querySelector('form'),{address,challenge,signature}=form.elements;
    const copy=form.querySelector('button'),submit=form.querySelector('[type=submit]');
    const retry=dialog.querySelector('.walletRetry'),cancel=dialog.querySelector('.walletCancel');
    const safety=dialog.querySelector('.walletSafety'),domain=dialog.querySelector('strong');
    const entered=()=>address.value.trim().replace(/^BC1Q[A-Z0-9]+$/,text=>text.toLowerCase());
    const validAddress=()=>/^(?:[13][1-9A-HJ-NP-Za-km-z]{25,34}|bc1q[a-z0-9]{38})$/.test(entered());
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(challenge.value);status.textContent='Сообщение скопировано. Подпишите его в Electrum.'}
      catch{challenge.focus();challenge.select();status.textContent='Скопируйте выделенный текст.'}
    };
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
    function stop(){
      opening?.abort();opening=null;
      generation++;clearTimeout(timer);open.hidden=form.hidden=true;open.removeAttribute('href');
      address.value=challenge.value=signature.value='';
      form.onsubmit=address.oninput=null;
    }
    dialog.onclose=stop;
    dialog.onkeydown=e=>e.stopPropagation();
    cancel.onclick=()=>dialog.close();
    async function start(spare=false,byMessage=true){
      stop();
      const current=generation;
      const active=()=>current===generation&&dialog.open;
      retry.hidden=true;ways.hidden=false;
      electrum.disabled=lightning.disabled=true;
      electrum.onclick=()=>start(spare,true);lightning.onclick=()=>start(spare,false);
      electrum.setAttribute('aria-pressed',String(byMessage));
      lightning.setAttribute('aria-pressed',String(!byMessage));
      if(!dialog.open)dialog.showModal();
      retry.onclick=()=>start(spare,byMessage);
      dialog.querySelector('h2').textContent=spare?'Резервный кошелёк':'Вход через Bitcoin';
      domain.hidden=true;info.textContent=safety.textContent='';
      status.textContent=byMessage?'Готовлю одноразовое сообщение…':'Готовлю QR-код…';
      function failed(error){
        if(!active())return;
        stop();status.textContent=error.message;retry.hidden=false;
        electrum.disabled=lightning.disabled=false;
      }
      async function received(result){
        if(!active())return;
        if(result.confirm){present(result);return}
        if(!result.ok&&!result.linked)throw Error('Вход не подтверждён.');
        await refresh();
        if(!active())return;
        if(!user)throw Error('Браузер не сохранил сеанс. Разрешите cookie сайта.');
        dialog.close();
        message(result.linked?'Резервный кошелёк привязан.':'Вход через Bitcoin выполнен. Библиотека '+user.account+'.');
      }
      function present(data){
        clearTimeout(timer);
        open.hidden=form.hidden=true;
        address.value=challenge.value=signature.value='';
        electrum.disabled=lightning.disabled=false;
        ways.hidden=!!data.confirm;
        info.textContent=data.confirm?'2 из 2. Подтвердите привязку тем ключом, с которым вошли. Прежний резервный ключ и другие сеансы отключатся.':
          spare?'1 из 2. Выберите новый ключ. Он получит полный доступ к вашей библиотеке.':'Вход сохраняется на 30 дней.';
        domain.hidden=!!data.prefix;
        if(data.prefix){
          form.hidden=false;
          safety.textContent='Подписывайте только свой запрос для 1001100.online. Сайт не запрашивает пароль, секретные слова или оплату.';
          status.textContent='Сообщение действует 5 минут.';
          submit.textContent=data.confirm?'Подтвердить привязку':spare?'Продолжить':'Войти';
          copy.disabled=submit.disabled=true;
          address.readOnly=signature.readOnly=false;
          address.oninput=()=>{
            const valid=validAddress();
            challenge.value=valid?data.prefix+entered():'';
            copy.disabled=submit.disabled=!valid;
            signature.value='';
            status.textContent=address.value&&!valid?'Нужен обычный адрес Bitcoin вида bc1q…, 1… или 3…':'Сообщение действует 5 минут.';
          };
          address.focus();
          timer=setTimeout(()=>failed(Error('Пять минут истекли. Запросите новое сообщение.')),300000);
          form.onsubmit=async event=>{
            event.preventDefault();
            if(!active()||submit.disabled||!validAddress())return;
            const proof=signature.value.replace(/\s/g,'');
            if(!/^[A-Za-z0-9+/]{87}=$/.test(proof)){
              status.textContent='Вставьте подпись из Electrum целиком, включая знак = в конце.';return;
            }
            submit.disabled=electrum.disabled=lightning.disabled=true;
            address.readOnly=signature.readOnly=true;
            status.textContent='Проверяю подпись…';
            try{
              const result=await post('/bitcoin/verify',JSON.stringify({k:data.k,address:entered(),signature:proof}));
              await received(result);
            }catch(error){
              if(!active())return;
              if(error.status!==422){failed(error);return}
              address.readOnly=signature.readOnly=submit.disabled=electrum.disabled=lightning.disabled=false;
              status.textContent=error.message;signature.select();
            }
          };
          return;
        }
        safety.textContent='Сверьте домен в Lightning-кошельке с LNURL-auth. Сканируйте код только со своего экрана. Платёж не нужен.';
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
            await received(result);
          }catch(error){failed(error)}
        }
        timer=setTimeout(poll,1800);
      }
      const path=byMessage?(spare?'electrum-link':'electrum'):(spare?'link':'start');
      // Only retry the initial challenge. Never replay a signature or confirmation.
      async function begin(canRetry){
        if(!active())return;
        try{
          opening=new AbortController();
          const data=await connect('/bitcoin/'+path,opening);
          if(active())present(data);
        }catch(error){
          if(!active())return;
          if(canRetry&&error.network&&navigator.onLine){
            status.textContent='Нет ответа от media.1001100.online. Вторая попытка из двух…';
            timer=setTimeout(()=>begin(false),1200);
            return;
          }
          failed(error.network?Error(error.message+' Проверьте подключение или попробуйте другую сеть. Кошелёк пока не нужен.'):error);
        }
      }
      await begin(true);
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
