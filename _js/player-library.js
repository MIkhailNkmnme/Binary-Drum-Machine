"use strict";
(() => {
  const primary='https://media.1001100.online/mayatnik-api/checkpoints';
  const backup='https://zerkalius-mayatnik-journal.zerkalius-1001100.workers.dev/mayatnik-api/checkpoints';
  const list=document.getElementById('libraryFrames'),status=document.getElementById('libraryStatus'),more=document.getElementById('libraryMore');
  let cursor=null,base=primary,count=0;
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
    actions.append(open,download,share);article.append(view,node('h2',entry.title||'Кадр '+entry.frame),node('small',info),description,actions);list.append(article);count++;
  }
  async function load(){
    more.disabled=true;status.textContent='Загрузка кадров…';
    const suffix=cursor?'?cursor='+encodeURIComponent(cursor):'';
    try{
      let response;
      try{response=await fetch(base+suffix);if(!response.ok)throw Error()}catch{base=backup;response=await fetch(base+suffix)}
      if(!response.ok)throw Error('Библиотека временно недоступна.');
      const data=await response.json();for(const entry of data.frames||[])card(entry);
      cursor=data.cursor;more.hidden=!cursor;more.textContent='Ещё кадры';
      status.textContent=count?'Кадров: '+count:'В библиотеке пока нет кадров. Сохраните рассчитанный кадр в плеере после ввода пароля.';
    }catch(error){status.textContent=error.message||'Не удалось открыть библиотеку.';more.hidden=false;more.textContent='Повторить'}finally{more.disabled=false}
  }
  more.onclick=load;load();
})();
