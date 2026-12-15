"use strict";
(() => {
  const {primary,backup,bind}=window.ZerkaliusLibrarySession;
  const list=document.getElementById('libraryFrames'),status=document.getElementById('libraryStatus'),more=document.getElementById('libraryMore');
  let cursor=null,base=primary,count=0;
  const account=document.getElementById('libraryAccount');
  const mine=document.getElementById('mine'),shared=document.getElementById('public');
  let personal=false,revision=0;
  function select(own){
    personal=own;revision++;count=0;cursor=null;list.replaceChildren();
    list.classList.toggle('signedIn',own);
    mine.setAttribute('aria-pressed',String(own));shared.setAttribute('aria-pressed',String(!own));
    load();
  }
  mine.onclick=()=>select(true);shared.onclick=()=>select(false);
  const session=bind(document.getElementById('libraryLogin'),text=>{account.textContent=text},(loggedIn,user)=>{
    mine.hidden=!loggedIn;
    account.textContent=loggedIn?'Библиотека '+user.account+' · Ваши кадры доступны по ссылке.':'Для доступа к своим кадрам войдите через Bitcoin.';
    select(loggedIn);
  });
  function showCount(){
    status.textContent=count?'Кадров: '+count:cursor?'Загрузите следующую страницу.':
      personal?'У вас пока нет кадров. В плеере нажмите «В библиотеку».':'Общих кадров пока нет.';
  }
  function node(tag,text,attrs={}){const value=document.createElement(tag);if(text!=null)value.textContent=text;for(const[key,item]of Object.entries(attrs))value.setAttribute(key,item);return value}
  function card(entry){
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(entry.id))return;
    const url=new URL('player.html?checkpoint='+entry.id,location.href).href;
    const article=node('article'),image=node('img',null,{src:base+'/'+entry.id+'/preview',alt:entry.title||'Кадр '+entry.frame,loading:'lazy'});
    image.onerror=()=>{if(image.dataset.backup)return;image.dataset.backup='1';image.src=backup+'/'+entry.id+'/preview'};
    const view=node('a',null,{href:url});view.append(image);
    const date=new Date(entry.created);
    const info='Кадр '+entry.frame+' · N '+entry.rows+(Number.isFinite(date.getTime())?' · '+date.toLocaleDateString('ru-RU'):'');
    const description=node('p',entry.description||'Без описания');description.className='frameDescription';
    const actions=node('div');actions.className='frameActions';
    const open=node('a','Продолжить',{href:url,class:'action'}),download=node('a','Состояние · '+(entry.bytes/1048576).toFixed(1)+' МиБ',{href:base+'/'+entry.id+'/state',class:'action'}),share=node('button','Копировать ссылку');
    share.onclick=async()=>{try{await navigator.clipboard.writeText(url);status.textContent='Ссылка на кадр '+entry.frame+' скопирована.'}catch{status.replaceChildren(node('a',url,{href:url}))}};
    const remove=node('button','Удалить',{type:'button',class:'deleteFrame','aria-label':'Удалить из библиотеки · '+info});
    remove.onclick=async()=>{
      if(!personal||!session.authenticated||remove.disabled)return;
      const version=revision;
      const name=[entry.title,info].filter(Boolean).join('\n');
      if(!window.confirm('Удалить из библиотеки?\n\n'+name+'\n\nСостояние и превью будут удалены. Ссылка перестанет работать.'))return;
      remove.disabled=true;remove.textContent='Удаляю…';
      try{
        const result=await session.request('/'+entry.id+'/delete',{method:'POST'},true);
        if(result.deleted!==entry.id)throw Error('Сервер не подтвердил удаление.');
        if(version!==revision)return;
        article.remove();count--;if(cursor)cursor=String(Math.max(0,Number(cursor)-1));showCount();
        if(!count&&cursor)await load();
      }catch(error){status.textContent=error.message;remove.disabled=false;remove.textContent='Удалить'}
    };
    const work=node('button','Скачать рукопись · .zkwork');
    work.onclick=async()=>{
      work.disabled=true;work.textContent='Собираю рукопись…';
      try{
        const part=async kind=>{
          const response=await fetch(base+'/'+entry.id+'/'+kind);
          if(!response.ok)throw Error('Не удалось получить данные кадра.');
          return response.blob();
        };
        const [blob,preview]=await Promise.all([part('state'),part('preview')]);
        await window.ZKWork.save({blob,preview,title:entry.title,description:entry.description});
        status.textContent='Рукопись передана браузеру. Сохраните автономный плеер для работы без сети.';
      }catch(error){status.textContent=error.message}
      finally{work.disabled=false;work.textContent='Скачать рукопись · .zkwork'}
    };
    actions.append(open,work,download,share);
    if(personal)actions.append(remove);
    article.append(view,node('h2',entry.title||'Кадр '+entry.frame),node('small',info),description,actions);list.append(article);count++;
  }
  async function load(){
    const version=revision;
    more.disabled=true;status.textContent='Загрузка кадров…';
    const suffix=cursor?'?cursor='+encodeURIComponent(cursor):'';
    try{
      const data=personal?await session.request('/mine'+suffix,{method:'POST'},true):await session.request(suffix);
      if(version!==revision)return;
      for(const entry of data.frames||[])card(entry);
      cursor=data.cursor;more.hidden=!cursor;more.textContent='Ещё кадры';
      showCount();
    }catch(error){if(version!==revision)return;status.textContent=error.message||'Не удалось открыть библиотеку.';more.hidden=false;more.textContent='Повторить'}finally{if(version===revision)more.disabled=false}
  }
  more.onclick=load;session.refresh();load();
})();
