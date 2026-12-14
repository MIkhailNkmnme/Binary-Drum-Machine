/* МАЯ-029. Library view subscribes to explicit changes; never to the drawing loop. */
(function(root){
  'use strict';
  if(!root.document)return;
  const doc=root.document,OPEN_KEY='mayatnik-template-panel-open',WIDTH_KEY='mayatnik-template-panel-width',TAB_KEY='mayatnik-library-tab',LAYOUT_KEY='mayatnik-library-layout';
  let panel,grid,crumbs,status,engine,unsubscribe,store,current='',open=false,scheduled=false,libraryKey='',renderKey='',dragged=null;
  let libraryWindow=null,folderUnsubscribe,sequencePane,sequenceView;
  let frameSearchButton,frameSearchStatus,frameSearchBound,frameSearchUnsubscribe,frameSearchState={on:false};
  const cards=new Map(),previews=new Map(),metricsCache=new WeakMap();let observer;
  const identities=new WeakMap();let identityCounter=0;
  const metricTasks=new Map();let metricTimer=0,metricActive=null;
  let sharedPane,sharedOptions={};
  let activeTab='templates',templatePane,folderButton,layerPane,layerGrid,layerApi,layerUnsubscribe,layout='tiles';const layoutButtons=new Map();
  const liveControlHosts=new Map();let gifPane,gifGrid,gifStatus,gifUnsubscribe,gifBound,gifGeneration=0;const gifUrls=new Set();
  function gifLibrary(){
    if(root.MayatnikLibraryDetached){try{return root.opener?.MayatnikTemplatePanel?.getGifLibrary?.()||root.opener?.mayGifLibrary||null;}catch(_){return null;}}
    if(!root.mayGifLibrary&&root.MayatnikGifLibrary&&root.MayatnikPaintCache)root.mayGifLibrary=root.MayatnikGifLibrary.create(root.MayatnikPaintCache);
    return root.mayGifLibrary||null;
  }
  root.mayatnikLibrarySaveGifScale=async input=>{const api=gifLibrary();if(!api)throw Error('Битотека GIF недоступна');const saved=await api.save(input);const shared=root.ZerkBitoteka||root.opener?.ZerkBitoteka;if(shared&&input?.blob)try{await shared.save({id:'mayatnik:gif:'+saved.id,kind:'gif',name:input.name||'Масштабы.gif',filename:input.name||'Масштабы.gif',blob:input.blob,source:{name:'Маятник',page:root.location.pathname},meta:{folder:'Масштабы',...input.metadata}});}catch(error){reportError(error);}return saved;};
  function clearGifUrls(){for(const url of gifUrls)root.URL.revokeObjectURL(url);gifUrls.clear();}
  function gifUrl(blob){const url=root.URL.createObjectURL(blob);gifUrls.add(url);return url;}
  async function gifAction(action,id){try{const api=gifLibrary();if(action==='remove'){if(root.confirm('Удалить GIF из битотеки?'))await api.remove(id);return;}const item=await api.read(id);
    if(action==='view'){let viewer=root.MayatnikGifViewer;try{viewer=viewer||root.opener?.MayatnikGifViewer;}catch(_){}if(!viewer)throw Error('Просмотр GIF доступен в главном окне Маятника');viewer.show(item.blob,{name:item.name,...item.metadata});}
    else{const url=root.URL.createObjectURL(item.blob),a=doc.createElement('a');a.href=url;a.download=item.name.endsWith('.gif')?item.name:item.name+'.gif';a.click();root.setTimeout(()=>root.URL.revokeObjectURL(url),60000);}
  }catch(error){gifStatus.textContent=error?.message||'Не удалось открыть GIF';}}
  async function renderGifs(){if(!gifGrid||!open||activeTab!=='gif')return;const api=gifLibrary(),generation=++gifGeneration;clearGifUrls();gifGrid.replaceChildren();
    if(!api){gifStatus.textContent='Битотека GIF недоступна';return;}
    if(api!==gifBound){gifUnsubscribe?.();gifBound=api;gifUnsubscribe=api.subscribe(()=>renderGifs());}
    gifStatus.textContent='Загрузка GIF…';
    try{await api.ready;if(generation!==gifGeneration||!open||activeTab!=='gif')return;const folders=api.folders(),folder=folders.find(e=>e.id==='gif-scales')||folders.find(e=>e.name==='Масштабы'),entries=api.list().filter(e=>e.folderId===folder?.id&&matches(e.name));gifStatus.textContent=entries.length?'Сохранённых GIF: '+entries.length:query?'Поиск не дал результатов.':'Сохранённых GIF пока нет.';
      for(const entry of entries){const card=doc.createElement('article');card.className='mtp-card mtp-capture-card';card.dataset.gifId=entry.id;
        const choose=button('','Просмотреть GIF: '+entry.name,()=>gifAction('view',entry.id),'mtp-preview'),image=doc.createElement('img'),name=doc.createElement('span');image.className='mtp-image';image.alt=entry.name;name.className='mtp-name';name.dataset.userLabel='';name.textContent=entry.name;choose.append(image,name);
        const actions=doc.createElement('div');actions.className='mtp-card-actions mtp-frame-actions';actions.append(button('↓','Скачать GIF: '+entry.name,()=>gifAction('download',entry.id)),button('×','Удалить GIF: '+entry.name,()=>gifAction('remove',entry.id)));card.append(choose,actions);gifGrid.append(card);
        api.read(entry.id).then(item=>{if(generation!==gifGeneration||!open||activeTab!=='gif')return;image.src=typeof item.preview==='string'&&item.preview.startsWith('data:image/')?item.preview:gifUrl(item.preview&&typeof item.preview!=='string'?item.preview:item.blob);},error=>{if(generation===gifGeneration)gifStatus.textContent=error?.message||'Не удалось загрузить GIF';});
      }
    }catch(error){if(generation===gifGeneration)gifStatus.textContent=error?.message||'Не удалось загрузить GIF';}
  }
  let musicPane,musicGrid,musicStatus,musicAudio,musicName,musicUnsubscribe,musicBound,musicPreviewGeneration=0;
  let musicVisualStage,musicCanvas,musicReader,musicPrepared,musicAnimation=null,musicDrawKey='',musicResizeObserver;
  function musicLibrary(){try{return root.mayXorromLibrary||root.opener?.mayXorromLibrary||null;}catch(_){return null;}}
  function musicVisual(){try{return root.MayatnikXorromVisual||root.opener?.MayatnikXorromVisual||null;}catch(_){return null;}}
  function musicAvailable(){try{return !!musicLibrary()||Array.isArray(root.MayatnikXorromBank);}catch(_){return false;}}
  function setLayout(value,persist=true){layout=value==='list'?'list':'tiles';panel.dataset.layout=layout;for(const [key,b]of layoutButtons)b.setAttribute('aria-pressed',String(key===layout));if(persist)try{root.localStorage.setItem(LAYOUT_KEY,layout);}catch(_){}queueVisibleMetrics();}
  const captureLibraries=new Map([
    ['frames',{key:'frames',title:'Кадры',word:'кадр',genitive:'кадра',plural:'кадров',scope:'весь маятник целиком с текущим масштабом и положением поля',apiName:'mayFrameLibrary'}],
    ['settings',{key:'settings',title:'Настройки',word:'набор',genitive:'набора',plural:'настроек',scope:'включённые режимы, цвета, масштаб и инструменты (текущий кадр и его геометрия сохраняются)',apiName:'maySettingsLibrary'}],
    ['links',{key:'links',title:'Ссылки',word:'ссылку',genitive:'ссылки',plural:'ссылок',scope:'построение и настройки текущего кадра одной ссылкой',apiName:'mayLinkLibrary'}]
  ]);
  const tabButtons=new Map();
  const templateLimitButtons=new Set();let templateLimitDialog,templateLimitInput;
  let templateLimitNotice,templateLimitTimer;
  function showTemplateLimitNotice(event){
    if(!templateLimitNotice){templateLimitNotice=doc.createElement('output');templateLimitNotice.className='may-template-limit-notice';templateLimitNotice.setAttribute('role','status');doc.body.append(templateLimitNotice);}
    templateLimitNotice.textContent=event.detail?.message||'Шаблон превышает максимальную площадь';templateLimitNotice.hidden=false;
    root.clearTimeout(templateLimitTimer);templateLimitTimer=root.setTimeout(()=>{templateLimitNotice.hidden=true;},4000);
  }
  function syncTemplateLimit(){const api=root.mayTemplateLimit,value=api?.get()??0;for(const b of templateLimitButtons){b.disabled=!api;b.textContent=value===0?'▣ Без лимита':'▣ Лимит '+value.toLocaleString('ru-RU');b.title=value===0?'Максимальная площадь шаблона: без лимита':'Максимальная площадь шаблона: '+value.toLocaleString('ru-RU')+' бит. Изменить или выбрать «Без лимита»';b.setAttribute('aria-label',b.title);}}
  function templateLimitControl(){const b=button('','Максимальная площадь шаблона',editTemplateLimit);b.dataset.templateLimit='';templateLimitButtons.add(b);syncTemplateLimit();return b;}
  function editTemplateLimit(){const api=root.mayTemplateLimit;if(!api)return;
    if(!templateLimitDialog){
      const dialog=doc.createElement('dialog');dialog.id='mayTemplateLimitDialog';dialog.setAttribute('aria-label','Максимальная площадь шаблона');
      const label=doc.createElement('label');label.textContent='Максимальная площадь шаблона, бит';templateLimitInput=doc.createElement('input');templateLimitInput.type='number';templateLimitInput.required=true;templateLimitInput.min='1';templateLimitInput.max='1048576';templateLimitInput.step='1';templateLimitInput.setAttribute('aria-label',label.textContent);label.append(templateLimitInput);
      const actions=doc.createElement('div');actions.className='mtp-limit-actions';const apply=value=>{root.mayTemplateLimit?.set(value);syncTemplateLimit();dialog.close();};
      actions.append(button('Применить','Применить максимальную площадь шаблона',()=>{const n=Number(templateLimitInput.value);if(!Number.isInteger(n)||n<1||n>1048576){templateLimitInput.reportValidity();return;}apply(n);}),button('Без лимита','Отключить ограничение площади шаблона',()=>apply(0)),button('Отмена','Закрыть без изменения лимита',()=>dialog.close()));
      dialog.append(label,actions);dialog.addEventListener('keydown',e=>e.stopPropagation());panel.append(dialog);templateLimitDialog=dialog;
    }
    templateLimitInput.value=api.get()||'';templateLimitDialog.showModal();templateLimitInput.focus();
  }
  let axis512PaletteDialog;
  function makeAxis512PaletteDialog(){
    const dialog=doc.createElement('dialog'),title=doc.createElement('h2'),form=doc.createElement('form');
    dialog.id='mayAxis512PaletteDialog';title.id='mayAxis512PaletteTitle';dialog.setAttribute('aria-labelledby',title.id);
    const fields=['zero','one'].map((key,index)=>{
      const row=doc.createElement('div'),label=doc.createElement('label'),hint=doc.createElement('small'),checked=doc.createElement('input'),colour=doc.createElement('input');
      const name='Цвет '+index;row.className='mtp-palette-row';checked.type='checkbox';colour.type='color';colour.title=name;colour.setAttribute('aria-label',name);
      label.append(checked,doc.createTextNode(name));row.append(label,colour,hint);form.append(row);
      checked.addEventListener('change',sync);
      colour.addEventListener('input',()=>{checked.checked=true;sync();});
      colour.addEventListener('change',()=>{checked.checked=true;sync();});
      return {key,checked,colour,hint,defaultColour:index?'#ffd700':'#00008b'};
    });
    const notice=doc.createElement('output');notice.className='mtp-palette-notice';notice.setAttribute('role','alert');
    const actions=doc.createElement('div');actions.className='mtp-limit-actions';
    const submit=doc.createElement('button');submit.type='submit';submit.className='mtp-command';submit.textContent='Применить';submit.setAttribute('aria-label','Применить выбранные цвета');
    const cancel=button('Отмена','Отмена',()=>dialog.close());
    let apply,busy=false;
    function sync(){
      submit.disabled=busy||!fields.some(field=>field.checked.checked);
      cancel.disabled=busy;
      for(const {checked,colour}of fields)checked.disabled=colour.disabled=busy;
    }
    actions.append(submit,cancel);form.append(notice,actions);dialog.append(title,form);
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      const changes=Object.fromEntries(fields.filter(field=>field.checked.checked).map(field=>[field.key,field.colour.value]));
      busy=true;notice.textContent='';sync();
      try{
        if(await apply(changes)===false)throw Error('Не удалось применить цвета');
        dialog.close();
      }catch(error){notice.textContent=error?.message||'Не удалось применить цвета';}
      finally{busy=false;sync();}
    });
    doc.body.append(dialog);
    return {open(options){
      if(dialog.open||busy)return;
      title.textContent=options.title;
      apply=options.apply;
      notice.textContent='';
      for(const field of fields){
        const value=options.colors?.[field.key];
        field.colour.value=/^#[0-9a-f]{6}$/i.test(value||'')?value:field.defaultColour;
        field.checked.checked=false;
        field.hint.textContent=value===null?'Разные цвета':'';
      }
      sync();dialog.showModal();fields[0].checked.focus();
    }};
  }
  root.MayatnikAxis512PaletteDialog={open(options){(axis512PaletteDialog||=makeAxis512PaletteDialog()).open(options);}};
  let address,sectionSave,renameButton,deleteButton,folderPaletteButton,compositionButton,searchInput,query='',folderSelection='';
  let largeAxisLink;
  const sectionTitle=()=>activeTab==='shared'?'Общие файлы':activeTab==='templates'?'Шаблоны':activeTab==='layers'?'Слои':activeTab==='music'?'Музыка':activeTab==='gif'?'GIF':activeTab==='sequences'?'Послед-ти':captureLibraries.get(activeTab)?.title||'';
  const matches=name=>!query||String(name||'').toLocaleLowerCase().includes(query);
  function folderNodes(){return store?.snapshot().nodes.filter(n=>n.kind==='folder')||[];}
  function navigateFolder(id){current=id;folderSelection=id;renderKey='';selectTab('templates');}
  function frameSearchApi(){try{return root.mayTemplateFrameSearch||root.opener?.mayTemplateFrameSearch||null;}catch(_){return null;}}
  function syncFrameSearch(value){
    if(value&&typeof value==='object')frameSearchState=value;
    if(!frameSearchButton)return;
    frameSearchButton.hidden=activeTab!=='templates';frameSearchStatus.hidden=activeTab!=='templates';
    frameSearchButton.disabled=!frameSearchBound;frameSearchButton.setAttribute('aria-pressed',String(!!frameSearchState.on));
    const s=frameSearchState;frameSearchStatus.textContent=s.error?String(s.error):s.on?(s.name?s.name+' · ':'')+(s.frame!=null?'Кадр '+s.frame+' · ':'')+(s.busy?'Поиск…':'Найдено: '+(s.count||0)):'';
    for(const [id,card]of cards)syncCardFrameSearch(card,id);
  }
  function syncCardFrameSearch(card,id){
    const output=card.querySelector('[data-template-frame-count]');if(!output)return;
    const s=frameSearchState,entry=s.entries?.find(e=>e.id===id),included=s.on&&(s.entryIds||s.entries?.map(e=>e.id)||[]).includes(id);
    output.hidden=!included;output.textContent=!included?'':(s.frame!=null?'Кадр '+s.frame+' · ':'')+(s.error?'Ошибка поиска':s.busy||!entry?'Поиск…':'найдено '+(entry.count||0));
    card.classList.toggle('mtp-frame-search-result',!!included);
  }
  function bindFrameSearch(){const api=frameSearchApi();if(api!==frameSearchBound){frameSearchUnsubscribe?.();frameSearchBound=api;frameSearchUnsubscribe=api?.subscribe?.(value=>syncFrameSearch(api.snapshot?.()||value));}syncFrameSearch(api?.snapshot?.()||{on:false});}
  function folderSearchScope(folder=current){
    const snapshot=store.snapshot(),parents=new Set([folder]);
    if(folder){let added;do{added=false;for(const n of snapshot.nodes)if(n.kind==='folder'&&parents.has(n.parent)&&!parents.has(n.id)){parents.add(n.id);added=true;}}while(added);}
    const known=new Set(engine?.allIds()||[]),ids=snapshot.nodes.filter(n=>n.kind==='template'&&(!folder||parents.has(n.parent))&&known.has(n.id)).map(n=>n.id);
    return {ids,name:folder?snapshot.nodes.find(n=>n.kind==='folder'&&n.id===folder)?.name||'Шаблоны':'Все шаблоны'};
  }
  function axisArchive(){try{return root.MayatnikAxisArchive||root.opener?.MayatnikAxisArchive||null;}catch(_){return null;}}
  async function editAxis512Palette(title,scope){
    try{
      const ids=scope();
      if(!ids.length)throw Error('В папке нет шаблонов центральной оси');
      const colors=await engine.action(ids,'axis-512-read-palette');
      root.MayatnikAxis512PaletteDialog.open({title,colors,async apply(changes){
        const target=scope();
        if(!target.length)throw Error('Нет доступных шаблонов для применения цветов');
        const result=await engine.action(target,'axis-512-folder-palette',changes);
        schedule();return result;
      }});
    }catch(error){reportError(error);}
  }
  function editAxis512FolderPalette(){
    const folder=current,bank=axisArchive();
    if(!folder||!bank)return;
    const node=folderNodes().find(item=>item.id===folder);
    if(node)editAxis512Palette('Цвета папки «'+node.name+'»',()=>folderSearchScope(folder).ids.filter(id=>bank.isId(id)));
  }
  async function toggleFrameSearch(){try{const api=frameSearchApi();if(!api)return;if(api.snapshot?.().on||frameSearchState.on)await api.off();else{reconcileFolders();const {ids,name}=folderSearchScope();await api.enable(ids,{name});}bindFrameSearch();}catch(error){reportError(error);syncFrameSearch({...frameSearchState,error:error?.message||'Не удалось включить поиск кадров'});}}
  function reconcileFolders(){
    if(!engine||!store)return;const allIds=engine.allIds(),known=new Set(allIds);
    let pack=root.MayatnikXorAxesTemplates;try{pack ||= root.opener?.MayatnikXorAxesTemplates;}catch(_){}const entries=pack?.entries?.()||[];
    // Wait for the complete bank: an early partial host must not consume migration.
    const ids=entries.map(e=>e.id);if(ids.length===28&&ids.every(id=>known.has(id)))store.seedGroup?.('folder:xor-axes','Оси XOR',ids);
    const present=group=>({...group,ids:group.ids.filter(id=>known.has(id))});
    for(const bank of axisArchive()?.banks||[]){
      if(!store.hasSeeded?.(bank.folderId)){
        // A restored work may intentionally hide some entries.
        const groups=(bank.groups.length?bank.groups:[bank.atlasGroup]).filter(Boolean)
          .map(present).filter(group=>group.ids.length);
        if(groups.length)store.seedTree?.(bank.folderId,bank.folder,groups);
      }
      if(bank.groups.length&&bank.atlasGroup&&!store.hasSeeded?.(bank.atlasGroup.id)){
        const group=present(bank.atlasGroup);
        store.seedGroup?.(group.id,group.name,group.ids,bank.folderId);
      }
    }
    const key=allIds.join('\u0000');if(key!==libraryKey){store.reconcile(allIds);libraryKey=key;}
  }
  function selectedEntry(){
    if(activeTab==='templates')return folderSelection?folderNodes().find(n=>n.id===folderSelection):engine?.list().find(n=>n.id===engine.getState().selectedId);
    if(activeTab==='layers')return layerApi?.get(layerApi.selected());
    if(activeTab==='music'){const library=musicLibrary();return library?.list().find(entry=>entry.id===library.getState().selectedId);}
    const library=captureLibraries.get(activeTab);return library?.api?.list().find(n=>n.id===library.api.getState().selectedId);
  }
  function selectedAction(action){const entry=selectedEntry();if(!entry)return;
    if(action==='rename'){const value=root.prompt('Название',entry.name);if(!value?.trim())return;
      if(activeTab==='templates'){if(folderSelection)organise(()=>store.rename(entry.id,value.trim()));else act(entry.id,'rename',value.trim());}
      else if(activeTab!=='layers')captureAction(captureLibraries.get(activeTab),'rename',entry.id,value.trim());
    }else{
      if(!root.confirm('Удалить «'+entry.name+'»'+(folderSelection&&activeTab==='templates'?'? Содержимое папки останется на уровень выше.':'?')))return;
      if(activeTab==='templates'){if(folderSelection){folderSelection='';organise(()=>store.removeFolder(entry.id));}else act(entry.id,'delete-library');}
      else if(activeTab==='layers')layerApi.remove(entry.id);
      else captureAction(captureLibraries.get(activeTab),'remove',entry.id);
    }syncExplorer();
  }
  function syncExplorer(){if(!address)return;
    const folders=new Map(folderNodes().map(n=>[n.id,n])),path=[];let id=activeTab==='templates'?current:'';const seen=new Set();
    while(id&&folders.has(id)&&!seen.has(id)){seen.add(id);const n=folders.get(id);path.unshift(n);id=n.parent;}
    const fullPath=['Битотека',sectionTitle(),...path.map(n=>n.name)].join(' / '),fragment=doc.createDocumentFragment();
    for(const [index,node]of [{id:'',name:'Битотека'},{id:'',name:sectionTitle()},...path].entries()){if(index){const separator=doc.createElement('span');separator.textContent=' / ';separator.setAttribute('aria-hidden','true');fragment.append(separator);}const b=button(node.name,index===0?'Все шаблоны':node.name,()=>index===1&&activeTab!=='templates'?selectTab(activeTab):navigateFolder(node.id),'mtp-header-crumb');b.dataset.userLabel='';b.dataset.folderId=node.id;dropTarget(b,'folder',node.id);fragment.append(b);}address.replaceChildren(fragment);address.title=fullPath;address.setAttribute('aria-label',fullPath);
    folderButton.hidden=activeTab!=='templates';
    syncFrameSearch();
    sectionSave.parentElement.hidden=activeTab==='shared'||activeTab==='music'||activeTab==='gif';
    const library=captureLibraries.get(activeTab),entry=selectedEntry(),busy=activeTab==='templates'?!!engine?.getState().busy:activeTab==='layers'?false:!!library?.pending||!!library?.api?.getState().busy;
    const banks=axisArchive()?.banks||[];
    folderPaletteButton.hidden=activeTab!=='templates'||!path.some(node=>banks.some(bank=>node.id===bank.folderId));
    if(largeAxisLink){
      const collection=path.find(node=>/^folder:axis-(1024|2048|4096)$/.test(node.id));
      largeAxisLink.hidden=!collection;
      if(collection){
        const size=collection.id.slice('folder:axis-'.length);
        largeAxisLink.href=new URL(`axis-${size}/`,doc.baseURI).href;
        largeAxisLink.textContent=size==='1024'?'Крупные фигуры · 536':'Крупные фигуры';
      }
    }
    folderPaletteButton.disabled=busy;
    compositionButton.hidden=activeTab!=='templates';
    sectionSave.disabled=busy||(activeTab==='templates'?!!saveButton?.disabled:activeTab==='layers'?!entry?.capturable:activeTab==='sequences'?!root.maySequences:!library?.api);
    sectionSave.title=activeTab==='templates'?'Сохранить выбранную фигуру в битотеку':activeTab==='layers'?'Создать фиксацию выбранного слоя':activeTab==='sequences'?'Применить строки из редактора':library?'Сохранить '+library.scope:'';
    renameButton.disabled=busy||!entry||activeTab==='layers';deleteButton.disabled=busy||!entry||(activeTab==='layers'&&!entry.removable);
    searchInput.placeholder='Поиск: '+sectionTitle();
  }

  function selectTab(tab,persist=true){if(tab==='views')tab='frames';if(tab!=='music')stopMusicPreview();if(tab!=='gif'){gifGeneration++;clearGifUrls();}activeTab=tab==='shared'||tab==='gif'||tab==='layers'||tab==='sequences'||tab==='music'&&musicPane||captureLibraries.has(tab)?tab:'templates';if(!panel)return;
    panel.dataset.tab=activeTab;
    sharedPane.hidden=activeTab!=='shared';templatePane.hidden=activeTab!=='templates';sequencePane.hidden=activeTab!=='sequences';if(musicPane)musicPane.hidden=activeTab!=='music';if(gifPane)gifPane.hidden=activeTab!=='gif';panel.querySelector('.mtp-viewbar').hidden=activeTab==='shared'||activeTab==='sequences'||activeTab==='gif';panel.querySelector('.mtp-section-commands').hidden=activeTab==='shared';layerPane.hidden=activeTab!=='layers';for(const library of captureLibraries.values())library.pane.hidden=activeTab!==library.key;folderButton.hidden=activeTab!=='templates';
    for(const [key,b]of tabButtons){b.setAttribute('aria-selected',String(key===activeTab));b.setAttribute('aria-pressed',String(key===activeTab));b.tabIndex=key===activeTab?0:-1;}
    if(persist)try{root.localStorage.setItem(TAB_KEY,activeTab);}catch(_){}
    syncExplorer();if(activeTab!=='templates'){metricTasks.clear();metricActive=null;renderActive();}else{engine?.refresh();renderKey='';render();}
  }
  function renderActive(){if(activeTab==='shared'){if(root.ZerkBitoteka?.mount)root.ZerkBitoteka.mount(sharedPane,sharedOptions).catch(reportError);else sharedPane.textContent='Битотека загружается…';}else if(activeTab==='sequences'){if(!sequenceView&&root.maySequences)sequenceView=root.MayatnikSequences.mount(sequencePane,root.maySequences);sequenceView?.refresh();syncExplorer();}else if(activeTab==='layers')renderLayers();else if(activeTab==='music')renderMusic();else if(activeTab==='gif')renderGifs();else renderCapture(captureLibraries.get(activeTab));}
  function cancelMusicAnimation(){if(musicAnimation!==null){root.cancelAnimationFrame?.(musicAnimation);musicAnimation=null;}}
  function drawMusicPreview(force=false){
    const visual=musicVisual();if(!musicPrepared||!musicCanvas||!visual||!open||activeTab!=='music')return;
    const source=musicPrepared.source,ratio=Math.max(1,Number(root.devicePixelRatio)||1),rect=musicVisualStage.getBoundingClientRect(),width=Math.max(source.width,Math.floor((musicVisualStage.clientWidth||rect.width||source.width)*ratio)),height=Math.max(source.height,Math.floor((musicVisualStage.clientHeight||rect.height||source.height)*ratio));
    let resized=false;if(musicCanvas.width!==width){musicCanvas.width=width;resized=true;}if(musicCanvas.height!==height){musicCanvas.height=height;resized=true;}musicCanvas.style.width=width/ratio+'px';musicCanvas.style.height=height/ratio+'px';
    const time=Number.isFinite(musicAudio.currentTime)?musicAudio.currentTime:0,step=visual.stateAt(musicPrepared,time),key=musicPreviewGeneration+':'+width+':'+height+':'+(step?.index??'tail');
    if(force||resized||key!==musicDrawKey){const context=musicCanvas.getContext('2d',{alpha:false});if(context)visual.draw(context,musicPrepared,time,{width,height});musicDrawKey=key;}
    musicReader.textContent=step?'Строка '+step.index+' / '+(source.height-1):'Затухание / конец записи';
  }
  function animateMusicPreview(generation=musicPreviewGeneration){
    musicAnimation=null;if(generation!==musicPreviewGeneration||!musicPrepared||!open||activeTab!=='music')return;drawMusicPreview();
    if(!musicAudio.paused&&!musicAudio.ended&&root.requestAnimationFrame)musicAnimation=root.requestAnimationFrame(()=>animateMusicPreview(generation));
  }
  function scheduleMusicPreview(){if(musicAnimation===null&&musicPrepared&&!musicAudio.paused&&!musicAudio.ended&&root.requestAnimationFrame){const generation=musicPreviewGeneration;musicAnimation=root.requestAnimationFrame(()=>animateMusicPreview(generation));}}
  function stopMusicPreview(){musicPreviewGeneration++;cancelMusicAnimation();musicPrepared=null;musicDrawKey='';if(musicVisualStage)musicVisualStage.hidden=true;if(musicReader){musicReader.hidden=true;musicReader.textContent='';}if(musicAudio){const hadSource=musicAudio.hasAttribute('src');if(hadSource)try{musicAudio.pause();}catch(_){}musicAudio.removeAttribute('src');if(hadSource)try{musicAudio.load();}catch(_){}musicAudio.hidden=true;if(musicName)musicName.textContent='';}}
  function bindMusic(){const api=musicLibrary();if(api===musicBound)return;musicUnsubscribe?.();musicBound=api;musicUnsubscribe=api?.subscribe(()=>{if(open&&activeTab==='music')renderMusic();});}
  async function musicAction(action,id){const api=musicLibrary();if(!api)return;try{if(action==='preview'){
      stopMusicPreview();const generation=musicPreviewGeneration,entry=await api.preview(id);if(!entry||!open||activeTab!=='music'||generation!==musicPreviewGeneration)return;
      const visual=musicVisual(),prepared=visual?await visual.prepare(entry):null;if(!open||activeTab!=='music'||generation!==musicPreviewGeneration)return;
      musicPrepared=prepared;musicVisualStage.hidden=!prepared;musicReader.hidden=!prepared;musicAudio.src=entry.wav;try{musicAudio.load();}catch(_){}musicAudio.hidden=false;musicName.textContent=entry.name;drawMusicPreview(true);await musicAudio.play();scheduleMusicPreview();
    }else if(action==='open'){stopMusicPreview();await api.open(id);}else await api.download(id,action);
    }catch(error){if(musicStatus)musicStatus.textContent=error?.message||'Не удалось открыть музыкальный пример';}}
  function renderMusic(){if(!musicPane||!open||activeTab!=='music')return;bindMusic();const api=musicLibrary(),state=api?.getState()||{},entries=api?.list()||[];
    syncExplorer();musicStatus.textContent=state.message||'Музыкальные примеры загружаются…';panel.setAttribute('aria-busy',String(!!state.busy));const fragment=doc.createDocumentFragment();
    for(const entry of entries.filter(entry=>matches(entry.name+' '+(entry.description||'')))){
      const card=doc.createElement('article');card.className='mtp-music-card';card.dataset.musicId=entry.id;card.classList.toggle('mtp-selected',entry.id===state.selectedId);
      const title=doc.createElement('strong');title.textContent=entry.name;title.dataset.userLabel='';const details=doc.createElement('p');details.textContent=entry.description||'';
      const badge=doc.createElement('span');badge.className='mtp-music-builtin';badge.textContent='Встроенный пример';const actions=doc.createElement('div');actions.className='mtp-music-actions';
      for(const [action,label,description]of [['preview','▶ Слушать','Прослушать готовый аудиопример'],['open','✓ Применить','Восстановить исходный кадр и музыкальные настройки без запуска'],['json','↓ JSON','Скачать музыкальный пресет'],['wav','↓ WAV','Скачать готовый аудиопример WAV'],...(entry.frame?[['work','↓ Кадр','Скачать исходный кадр с музыкальными настройками']]:[])]){
        const control=button(label,description+': '+entry.name,()=>musicAction(action,entry.id));control.dataset.musicAction=action;control.disabled=!!state.busy;if(action==='open')control.setAttribute('aria-pressed',String(entry.id===state.selectedId));actions.append(control);
      }
      for(const [href,label,title,download]of [['music-carpet/?track='+encodeURIComponent(entry.id),'◇ Ковёр','Открыть Музыкальный ковёр с этим примером',false],['audio-examples/'+entry.id+'.mp4','↓ Видео','Скачать видео с подсветкой битов',true]]){
        const link=doc.createElement('a');link.className='mtp-command';link.href=root.pagesMediaURL?.(href)||href;link.textContent=label;link.title=title+': '+entry.name;link.setAttribute('aria-label',link.title);link.dataset.musicLink=download?'video':'carpet';if(download)link.download=entry.id+'.mp4';else{link.target='_blank';link.rel='noopener';link.addEventListener('click',stopMusicPreview);}actions.append(link);
      }
      card.append(title,badge);
      if(entry.frame&&typeof entry.thumbnail==='string'){
        const image=doc.createElement('img');image.className='mtp-music-frame';image.src=entry.thumbnail;image.loading='lazy';image.decoding='async';image.alt='Исходный кадр: '+entry.name;image.width=entry.frame.width;image.height=entry.frame.height;image.style.aspectRatio=entry.frame.width+' / '+entry.frame.height;
        const caption=doc.createElement('span');caption.className='mtp-music-frame-caption';caption.textContent='Кадр '+entry.frame.k+' · '+entry.frame.rows+' строк';card.append(image,caption);
      }
      card.append(details,actions);fragment.append(card);
    }
    if(!entries.filter(entry=>matches(entry.name+' '+(entry.description||''))).length){const empty=doc.createElement('p');empty.className='mtp-empty';empty.textContent=query?'Поиск не дал результатов.':'Встроенные примеры ещё не загружены.';fragment.append(empty);}musicGrid.replaceChildren(fragment);
  }
  function liveControlsSection(key){
    const section=doc.createElement('section');section.className='mtp-live-settings';section.dataset.libraryControls=key;
    const title=doc.createElement('h3');title.textContent=key==='music'?'Настройки Xorrom':'Настройки GIF';section.append(title);
    if(root.MayatnikLibraryDetached){
      const notice=doc.createElement('p');notice.textContent='Живые настройки находятся в битотеке главного окна Маятника.';
      const launch=button('Настройки в Маятнике','Открыть '+(key==='music'?'Музыка':'GIF')+' в битотеке главного окна Маятника',()=>{
        try{const source=root.opener;if(!source||source.closed||!source.MayatnikTemplatePanel?.openLocalTab)throw Error();source.MayatnikTemplatePanel.openLocalTab(key);source.focus();}
        catch(_){notice.textContent='Маятник закрыт или перезагружен. Откройте битотеку заново из его окна.';launch.disabled=true;}
      });section.append(notice,launch);
    }else{const host=liveControlHosts.get(key);if(host)section.append(host);}
    return section;
  }
  function registerControls(key,host){
    if(!['music','gif'].includes(key)||!host)return;
    liveControlHosts.set(key,host);make();const pane=key==='music'?musicPane:gifPane;
    if(pane){let section=pane.querySelector('[data-library-controls]');if(!section){section=liveControlsSection(key);pane.prepend(section);}else section.append(host);}
  }
  function makeMusicPane(){const pane=doc.createElement('section');pane.id='mayMusicPane';pane.className='mtp-pane mtp-music-pane';pane.setAttribute('role','tabpanel');
    const introduction=doc.createElement('p');introduction.className='mtp-music-intro';introduction.textContent='Готовые примеры Xorrom. «Слушать» воспроизводит запись; «Применить» восстанавливает исходный битовый кадр и музыкальные настройки без запуска. «Кадр» скачивает их одним файлом.';
    musicName=doc.createElement('strong');musicName.className='mtp-music-now';musicAudio=doc.createElement('audio');musicAudio.controls=true;musicAudio.preload='none';musicAudio.hidden=true;musicAudio.setAttribute('aria-label','Прослушивание музыкального примера');
    musicVisualStage=doc.createElement('div');musicVisualStage.className='mtp-music-preview';musicVisualStage.hidden=true;musicCanvas=doc.createElement('canvas');musicCanvas.className='mtp-music-reader';musicCanvas.width=285;musicCanvas.height=128;musicCanvas.setAttribute('role','img');musicCanvas.setAttribute('aria-label','Битовое поле с синхронной подсветкой читаемой строки');musicVisualStage.append(musicCanvas);musicReader=doc.createElement('output');musicReader.className='mtp-music-reading';musicReader.hidden=true;musicReader.setAttribute('aria-live','off');
    musicAudio.addEventListener('play',()=>{drawMusicPreview(true);scheduleMusicPreview();});
    musicAudio.addEventListener('pause',()=>{cancelMusicAnimation();drawMusicPreview(true);});musicAudio.addEventListener('ended',()=>{cancelMusicAnimation();drawMusicPreview(true);});
    for(const type of ['timeupdate','seeking','seeked','loadedmetadata'])musicAudio.addEventListener(type,()=>{drawMusicPreview(type==='seeking');scheduleMusicPreview();});
    musicAudio.addEventListener('error',()=>{if(musicAudio.getAttribute('src')){cancelMusicAnimation();musicStatus.textContent='Не удалось загрузить аудиопример. Попробуйте скачать WAV.';}});musicStatus=doc.createElement('output');musicStatus.className='mtp-status';musicStatus.setAttribute('aria-live','polite');musicGrid=doc.createElement('div');musicGrid.className='mtp-music-grid';pane.append(introduction,musicName,musicVisualStage,musicReader,musicAudio,musicStatus,musicGrid);
    if(root.ResizeObserver){musicResizeObserver=new root.ResizeObserver(()=>drawMusicPreview(true));musicResizeObserver.observe(musicVisualStage);}return pane;
  }
  function renderLayers(){if(!layerGrid||!open||activeTab!=='layers')return;const layers=layerApi?.list()||[],selected=layerApi?.selected();
    panel.setAttribute('aria-busy','false');syncExplorer();const signature=JSON.stringify([query,selected,layers.map(l=>[l.id,l.name,l.visible,l.opacity,l.kind])]);if(layerGrid.dataset.signature===signature)return;layerGrid.dataset.signature=signature;
    const fragment=doc.createDocumentFragment();
    for(const layer of layers.filter(l=>matches(l.name))){const row=doc.createElement('article');row.className='mtp-layer-row';row.dataset.layerId=layer.id;row.classList.toggle('mtp-selected',layer.id===selected);
      const choose=button(layer.name,'Выбрать слой: '+layer.name,()=>layerApi.select(layer.id));choose.dataset.userLabel='';choose.setAttribute('aria-pressed',String(layer.id===selected));
      const info=doc.createElement('span');info.className='mtp-layer-opacity';info.textContent=layer.opacity+'%';
      const visible=button(layer.visible?'◉':'○',layer.visible?'Скрыть слой':'Показать слой',()=>{const current=layerApi.get(layer.id);if(current)layerApi.set(layer.id,{visible:!current.visible});});visible.setAttribute('aria-pressed',String(layer.visible));visible.dataset.layerVisibility='';row.append(choose,info,visible);fragment.append(row);
    }
    if(!layers.filter(l=>matches(l.name)).length){const empty=doc.createElement('p');empty.className='mtp-empty';empty.textContent=query?'Поиск не дал результатов.':'На поле пока нет слоёв.';fragment.append(empty);}layerGrid.replaceChildren(fragment);
  }
  function bindLayers(api){if(!api||api===layerApi)return;layerUnsubscribe?.();layerApi=api;layerUnsubscribe=api.subscribe(renderLayers);if(layerGrid)delete layerGrid.dataset.signature;renderLayers();}
  async function captureAction(library,method,...args){if(!library.api||library.pending||library.api.getState().busy)return;library.pending=true;library.error='';renderCapture(library);
    try{await library.api[method](...args);}catch(e){library.error=e?.message||'Не удалось выполнить действие';}finally{library.pending=false;renderCapture(library);}}
  function renderCapture(library){if(!library?.pane||!open||activeTab!==library.key)return;const state=library.api?.getState()||{},busy=library.pending||!!state.busy,list=library.api?.list()||[];
    library.save.disabled=!library.api||busy;library.pane.setAttribute('aria-busy',String(busy));panel.setAttribute('aria-busy',String(busy));library.status.textContent=library.error||state.message||(!library.api?'Битотека '+library.plural+' загружается…':'Сохранить '+library.word+': '+library.scope+'.');
    syncExplorer();syncTemplateLimit();const fragment=doc.createDocumentFragment();for(const entry of list.filter(n=>matches(n.name))){
      const card=doc.createElement('article');card.className='mtp-card mtp-capture-card';card.dataset[library.key==='settings'?'settingsId':library.key==='links'?'linkId':'frameId']=entry.id;card.classList.toggle('mtp-selected',entry.id===state.selectedId);
      const choose=button('','Открыть '+library.word+' '+entry.name+(library.key==='frames'?' с сохранённым масштабом и положением поля':library.key==='links'?' — построение и настройки встанут как в ссылке':''),()=>captureAction(library,'open',entry.id),'mtp-preview');choose.disabled=busy;choose.setAttribute('aria-pressed',String(entry.id===state.selectedId));
      const image=doc.createElement('img');image.className='mtp-image';image.alt=library.key==='frames'?(entry.previewKind==='view'?'Прежнее превью кадра':'Весь маятник целиком'):library.key==='links'?'Превью изображения по ссылке «'+entry.name+'»':'';if(library.key==='frames'&&entry.previewKind==='view')image.title='Прежнее превью; обновится при открытии кадра';image.draggable=false;if(entry.thumbnail)image.src=entry.thumbnail;const name=doc.createElement('span');name.className='mtp-name';name.dataset.userLabel='';name.textContent=entry.name;choose.append(image,name);
      const rename=()=>{if(busy)return;const next=root.prompt('Название '+library.genitive,entry.name);if(next?.trim())captureAction(library,'rename',entry.id,next.trim());};choose.addEventListener('contextmenu',e=>{e.preventDefault();rename();});
      const actions=doc.createElement('div');actions.className='mtp-card-actions mtp-frame-actions';actions.append(button('✎','Переименовать '+library.word,rename),button('↓','Скачать '+library.word,()=>captureAction(library,'download',entry.id)));if(library.key==='links')actions.append(button('⧉','Скопировать ссылку в буфер обмена',()=>captureAction(library,'copy',entry.id)));actions.append(button('×','Удалить '+library.word,()=>{if(root.confirm('Удалить '+library.word+' «'+entry.name+'» из битотеки?'))captureAction(library,'remove',entry.id);}));
      const metadata=doc.createElement('span');metadata.className='mtp-capture-metrics';metadata.textContent=[entry.summary||[entry.rows!=null?entry.rows+' строк':'',entry.frame!=null?'Кадр '+entry.frame:''].filter(Boolean).join(' · '),library.key==='frames'&&entry.previewKind==='view'?'Прежнее превью':''].filter(Boolean).join(' · ');if(library.key==='frames'&&entry.previewKind==='view')metadata.title='Прежнее превью; обновится при открытии кадра';for(const b of actions.querySelectorAll('button'))b.disabled=busy;card.append(choose,metadata,actions);fragment.append(card);
    }
    if(!list.filter(n=>matches(n.name)).length){const empty=doc.createElement('p');empty.className='mtp-empty';empty.textContent=query?'Поиск не дал результатов.':'Сохранённых '+library.plural+' пока нет. «Сохранить '+library.word+'» добавит '+library.scope+'.';fragment.append(empty);}library.grid.replaceChildren(fragment);
  }
  function bindCapture(library,api){if(!api||api===library.api)return;library.unsubscribe?.();library.api=api;library.unsubscribe=api.subscribe(()=>renderCapture(library));Promise.resolve(api.ready).then(()=>{if(api===library.api)renderCapture(library);},e=>{library.error=e?.message||'Не удалось загрузить битотеку';renderCapture(library);});renderCapture(library);}
  function capturePane(library){const pane=doc.createElement('section');pane.className='mtp-pane '+(library.key==='settings'?'mtp-settings-pane':library.key==='links'?'mtp-link-pane':'mtp-frame-pane');pane.id=library.key==='settings'?'maySettingsPane':library.key==='links'?'mayLinkPane':'mayFramePane';pane.setAttribute('role','tabpanel');
    const save=button('Сохранить '+library.word,'Сохранить '+library.scope+' в битотеку '+library.plural,()=>{if(library.key==='settings'){const name=root.prompt('Название набора настроек','Набор '+((library.api?.list().length||0)+1));if(name?.trim())captureAction(library,'save',name.trim());}else captureAction(library,'save');});save.dataset[library.key==='settings'?'settingsSave':library.key==='links'?'linkSave':'frameSave']='';const output=doc.createElement('output');output.className='mtp-status';output.setAttribute('aria-live','polite');const list=doc.createElement('div');list.className='mtp-grid';pane.append(save,output,list);if(library.key==='settings'){pane.prepend(templateLimitControl());}Object.assign(library,{pane,save,status:output,grid:list});return pane;}
  let resizeHandle,widthPreference=null,resizeDrag=null,widthFrame=0,manualWidthChanged=false,appliedWidth=null,saveButton,fieldWidth=null,fieldRight=0,fieldObserver;
  function syncSave(){if(saveButton)saveButton.disabled=!doc.getElementById('bTemplateSave')||doc.getElementById('bTemplateSave').disabled;syncExplorer();}
  const widthBounds=()=>{const viewport=Math.max(1,root.innerWidth||doc.documentElement.clientWidth||800),max=Math.max(1,Math.min(viewport,fieldWidth??viewport)-58);return {viewport,min:Math.min(332,max),max};};
  const mobilePanel=()=>doc.body.classList.contains('may-mobile-menu')&&!root.MayatnikLibraryDetached;
  function panelWidth(){const {viewport,min,max}=widthBounds();return mobilePanel()?Math.min(viewport,root.visualViewport?.width||viewport):Math.max(min,Math.min(max,widthPreference??viewport/2));}
  function syncFieldBox(){const wrap=doc.getElementById('wrap');fieldWidth=null;fieldRight=0;if(!wrap||mobilePanel()||root.MayatnikLibraryDetached)return;const r=wrap.getBoundingClientRect();if(!r.width||!r.height)return;
    fieldWidth=r.width;fieldRight=Math.max(0,(root.innerWidth||doc.documentElement.clientWidth)-r.right);
    doc.body.style.setProperty('--may-library-field-top',Math.max(0,r.top)+'px');doc.body.style.setProperty('--may-library-field-height',r.height+'px');doc.body.style.setProperty('--may-library-field-right',fieldRight+'px');
  }
  function applyWidth(notify=false){
    // Only manual boundary changes request another overlap check; ordinary layout does not.
    syncFieldBox();const width=Math.round(panelWidth()),{min,max}=widthBounds();if(notify&&appliedWidth!==null&&width!==appliedWidth)manualWidthChanged=true;appliedWidth=width;doc.body.style.setProperty('--may-template-panel-width',width+'px');
    const vv=root.visualViewport;doc.body.style.setProperty('--may-library-vv-top',(vv?.offsetTop||0)+'px');doc.body.style.setProperty('--may-library-vv-left',(vv?.offsetLeft||0)+'px');doc.body.style.setProperty('--may-library-vv-bottom',((vv?.offsetTop||0)+(vv?.height||root.innerHeight))+'px');
    if(resizeHandle)resizeHandle.hidden=!open||mobilePanel();
    if(resizeHandle){resizeHandle.style.right=(fieldRight+width)+'px';resizeHandle.setAttribute('aria-valuemin',String(min));resizeHandle.setAttribute('aria-valuemax',String(max));resizeHandle.setAttribute('aria-valuenow',String(width));resizeHandle.setAttribute('aria-valuetext',width+' пикселей');}
    if(notify&&!widthFrame)widthFrame=root.requestAnimationFrame(()=>{widthFrame=0;const manual=manualWidthChanged;manualWidthChanged=false;root.dispatchEvent(new Event('resize'));if(manual&&open)root.dispatchEvent(new CustomEvent('mayatnik-template-panel-resize'));});
  }
  function saveWidth(){try{root.localStorage.setItem(WIDTH_KEY,String(widthPreference));}catch(_){} }
  function finishResize(cancel=false){if(!resizeDrag)return;const drag=resizeDrag;resizeDrag=null;
    if(cancel)widthPreference=drag.preference;else saveWidth();
    try{resizeHandle.releasePointerCapture(drag.id);}catch(_){}doc.body.classList.remove('may-template-panel-resizing');applyWidth(true);
  }
  function makeResizer(storage){
    try{const saved=Number(storage?.getItem(WIDTH_KEY));if(Number.isFinite(saved)&&saved>0)widthPreference=saved;}catch(_){}
    resizeHandle=doc.createElement('div');resizeHandle.className='mtp-resize';resizeHandle.hidden=true;resizeHandle.tabIndex=0;resizeHandle.setAttribute('role','separator');resizeHandle.setAttribute('aria-orientation','vertical');resizeHandle.setAttribute('aria-controls',panel.id);resizeHandle.setAttribute('aria-label','Ширина панели шаблонов');resizeHandle.title='Тянуть левую границу · ← шире · → уже · Home минимум · End максимум';
    resizeHandle.addEventListener('pointerdown',e=>{if(e.button!==0||resizeDrag||mobilePanel())return;e.preventDefault();e.stopPropagation();resizeDrag={id:e.pointerId,x:e.clientX,width:panelWidth(),preference:widthPreference};resizeHandle.focus({preventScroll:true});try{resizeHandle.setPointerCapture(e.pointerId);}catch(_){}doc.body.classList.add('may-template-panel-resizing');});
    resizeHandle.addEventListener('pointermove',e=>{if(!resizeDrag||resizeDrag.id!==e.pointerId)return;e.preventDefault();const {min,max}=widthBounds();widthPreference=Math.max(min,Math.min(max,resizeDrag.width+resizeDrag.x-e.clientX));applyWidth(true);});
    resizeHandle.addEventListener('pointerup',e=>{if(resizeDrag?.id===e.pointerId)finishResize();});
    resizeHandle.addEventListener('dblclick',e=>{if(mobilePanel())return;e.preventDefault();e.stopPropagation();finishResize(true);if(root.MayatnikLibraryDetached)root.close();else{setOpen(false);doc.getElementById('bTemplatePanel')?.focus();}});
    for(const type of ['pointercancel','lostpointercapture'])resizeHandle.addEventListener(type,e=>{if(resizeDrag?.id===e.pointerId)finishResize(true);});
    resizeHandle.addEventListener('keydown',e=>{if(mobilePanel())return;if(e.key==='Escape'&&resizeDrag){e.preventDefault();finishResize(true);return;}const {min,max}=widthBounds(),step=e.shiftKey?40:10;
      const value=e.key==='ArrowLeft'?panelWidth()+step:e.key==='ArrowRight'?panelWidth()-step:e.key==='Home'?min:e.key==='End'?max:null;
      if(value===null)return;e.preventDefault();e.stopPropagation();widthPreference=Math.max(min,Math.min(max,value));applyWidth(true);saveWidth();});
    root.addEventListener('blur',()=>finishResize(true));root.addEventListener('resize',()=>applyWidth());doc.body.append(resizeHandle);applyWidth();
    doc.addEventListener('fullscreenchange',()=>applyWidth());
    root.addEventListener('may-mobile-menu-change',()=>{finishResize(true);applyWidth();});
    root.visualViewport?.addEventListener('resize',()=>applyWidth());root.visualViewport?.addEventListener('scroll',()=>applyWidth());
    if(root.ResizeObserver){fieldObserver=new root.ResizeObserver(()=>applyWidth());for(const n of [doc.getElementById('wrap'),doc.querySelector('header')])if(n)fieldObserver.observe(n);root.addEventListener('pagehide',()=>fieldObserver.disconnect(),{once:true});}
  }
  function token(value){if(value&&typeof value==='object'){if(!identities.has(value))identities.set(value,++identityCounter);return identities.get(value);}return String(value);}
  function organise(run){const before=store.snapshot(),result=run(),after=store.snapshot();if(JSON.stringify(before)!==JSON.stringify(after))engine?.recordExternal?.(before,after,store.restore.bind(store));render();return result;}
  function button(symbol,title,run,className='mtp-command'){
    const b=doc.createElement('button');b.type='button';b.className=className;b.textContent=symbol;b.title=title;b.setAttribute('aria-label',title);b.addEventListener('click',run);return b;
  }
  function headingButton(title,path,run){
    const danger=title.startsWith('Удалить');if(danger)path='M8 8 16 16M16 8 8 16';
    const b=button('',title,run,'mtp-command mtp-heading-icon'),ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    for(const [className,d]of [['mtp-heading-edge','M12 1 23 12 12 23 1 12Z'],['mtp-heading-glyph',path]]){const p=doc.createElementNS(ns,'path');p.setAttribute('class',className);p.setAttribute('d',d);svg.append(p);}if(danger)b.dataset.deleteGlyph='';b.append(svg);return b;
  }
  function message(value){if(status)status.textContent=String(value||'');}
  function reportError(e){message(e?.message||'Не удалось выполнить действие');}
  async function act(id,action,value){try{await engine?.action(id,action,value);schedule();}catch(e){reportError(e);}}
  function openWindow(){
    if(libraryWindow&&!libraryWindow.closed){showDetached();setOpen(false);return;}
    const url=new URL('mayatnik-library.html',doc.baseURI);url.searchParams.set('v','1094');url.searchParams.set('tab',activeTab);
    libraryWindow=root.open(url.href,'mayatnik-library-'+Date.now(),'popup=yes,width=760,height=820,resizable=yes,scrollbars=yes');
    if(!libraryWindow){const notice=panel.querySelector('[data-window-notice]');notice.hidden=false;notice.textContent='Разрешите всплывающие окна для этого сайта и нажмите «Окно» снова.';return;}panel.querySelector('[data-window-notice]').hidden=true;libraryWindow.focus();setOpen(false);
  }
  function showDetached(){
    if(root.MayatnikLibraryDetached||!libraryWindow||libraryWindow.closed)return false;
    libraryWindow.MayatnikTemplatePanel?.openTab(activeTab);libraryWindow.focus();return true;
  }
  function make(){
    if(panel)return;let storage;try{storage=root.localStorage;}catch(_){}
    store=root.MayatnikTemplateFolderStore||root.MayatnikTemplateFolders.create(storage);folderUnsubscribe=store.subscribe?.(()=>{renderKey='';schedule();});
    panel=doc.createElement('aside');panel.id='mayatnikTemplatePanel';panel.hidden=true;panel.setAttribute('aria-label','Битотека последовательностей, слоёв, шаблонов, кадров, настроек и музыки');
    const head=doc.createElement('div');head.className='mtp-heading';crumbs=doc.createElement('nav');crumbs.className='mtp-header-path mtp-address';crumbs.dataset.noMini='';address=crumbs;
    folderButton=headingButton('Создать папку в текущей папке','M5 8H10L12 10H19V17H5ZM12 11V16M9.5 13.5H14.5',()=>{const name=root.prompt('Название новой папки','Папка');if(name)organise(()=>store.addFolder(name,current));});const close=headingButton('Закрыть битотеку','M8 8 16 16M16 8 8 16',()=>{if(root.MayatnikLibraryDetached)root.close();else{setOpen(false);doc.getElementById('bTemplatePanel')?.focus();}});close.dataset.libraryClose='';head.append(crumbs,close);
    const toolbar=doc.createElement('div');toolbar.className='mtp-toolbar';toolbar.dataset.noMini='';folderButton.dataset.libraryFolder='';const detached=headingButton('Открыть битотеку в отдельном окне браузера','M8 16 16 8M8 8H16V16',openWindow);detached.dataset.libraryWindow='';detached.hidden=!!root.MayatnikLibraryDetached;const notice=doc.createElement('output');notice.dataset.windowNotice='';notice.hidden=true;notice.setAttribute('role','status');head.insertBefore(detached,head.lastChild);toolbar.append(notice);
    frameSearchButton=button('Поиск кадров','Искать шаблоны текущей папки и всех вложенных папок на каждом кадре',toggleFrameSearch);frameSearchButton.dataset.templateFrameSearch='';frameSearchStatus=doc.createElement('output');frameSearchStatus.className='mtp-frame-search-status';frameSearchStatus.setAttribute('role','status');toolbar.append(frameSearchButton,frameSearchStatus);bindFrameSearch();
    const fileCommands=doc.createElement('div');fileCommands.className='mtp-file-commands';fileCommands.setAttribute('role','group');fileCommands.setAttribute('aria-label','Резервная копия, восстановление и облачный файл');head.insertBefore(fileCommands,detached);
    for(const [symbol,title,short,action]of [['💾','Сохранить все битотеки и текущую работу в один файл','Резрвъ','save'],['↑','Восстановить полную копию Маятника','Возстнвть','restore'],['☁','Подключить файл в облачной папке','к Облку','file']]){const b=button(symbol+' '+short,title,()=>root.MayatnikBackupUI?.open(action));b.dataset.backupAction=action;fileCommands.append(b);}
    const tabs=doc.createElement('div');tabs.className='mtp-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Раздел битотеки');
    const layouts=doc.createElement('div');layouts.className='mtp-layout';layouts.setAttribute('role','group');layouts.setAttribute('aria-label','Вид битотеки');
    for(const [key,label]of [['tiles','Плитки'],['list','Список']]){const b=button(label,'Вид битотеки: '+label,()=>setLayout(key));b.dataset.libraryLayout=key;b.classList.add('mtp-layout-diamond');b.textContent='';b.dataset.noMini='';
      const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');
      const edge=doc.createElementNS(ns,'path');edge.setAttribute('d','M24 1 47 24 24 47 1 24Z');edge.setAttribute('class','mtp-layout-edge');svg.append(edge);
      const icon=doc.createElementNS(ns,'path');icon.setAttribute('d',key==='tiles'?'M17 17h5v5h-5zM26 17h5v5h-5zM17 26h5v5h-5zM26 26h5v5h-5z':'M17 18h2M22 18h9M17 24h2M22 24h9M17 30h2M22 30h9');icon.setAttribute('class','mtp-layout-icon');svg.append(icon);b.append(svg);layoutButtons.set(key,b);layouts.append(b);}
    let savedLayout;try{savedLayout=storage?.getItem(LAYOUT_KEY);}catch(_){}setLayout(savedLayout,false);
    templatePane=doc.createElement('section');templatePane.className='mtp-pane mtp-template-pane';templatePane.id='mayTemplatePane';templatePane.setAttribute('role','tabpanel');
    layerPane=doc.createElement('section');layerPane.className='mtp-pane mtp-layer-pane';layerPane.id='mayLayerPane';layerPane.setAttribute('role','tabpanel');layerGrid=doc.createElement('div');layerGrid.className='mtp-layer-list';layerPane.append(layerGrid);
    sequencePane=doc.createElement('section');sequencePane.className='mtp-pane';sequencePane.id='maySequencePane';sequencePane.setAttribute('role','tabpanel');
    if(musicAvailable()||liveControlHosts.has('music'))musicPane=makeMusicPane();
    gifPane=doc.createElement('section');gifPane.id='mayGifSettingsPane';gifPane.className='mtp-pane';gifPane.setAttribute('role','tabpanel');gifPane.append(liveControlsSection('gif'));const gifFolder=doc.createElement('section'),gifHeading=doc.createElement('h3');gifFolder.dataset.gifFolder='gif-scales';gifHeading.textContent='Масштабы';gifStatus=doc.createElement('output');gifStatus.className='mtp-status';gifStatus.setAttribute('aria-live','polite');gifGrid=doc.createElement('div');gifGrid.className='mtp-grid';gifFolder.append(gifHeading,gifStatus,gifGrid);gifPane.append(gifFolder);
    sharedPane=doc.createElement('section');sharedPane.id='maySharedBitotekaPane';sharedPane.className='mtp-pane mtp-shared-pane';sharedPane.setAttribute('role','tabpanel');
    const sections=[['shared','Общие',sharedPane],['templates','Шаблоны',templatePane],['layers','Слои',layerPane],...[...captureLibraries.values()].map(library=>[library.key,library.title,capturePane(library)]),...(musicPane?[['music','Музыка',musicPane]]:[]),['gif','GIF',gifPane],['sequences','Послед-ти',sequencePane]],tabKeys=sections.map(s=>s[0]);
    for(const [key,label,pane]of sections){const b=button(label,label,()=>selectTab(key));b.dataset.libraryTab=key;b.setAttribute('role','tab');b.id='mayLibraryTab-'+key;b.setAttribute('aria-controls',pane.id);pane.setAttribute('aria-labelledby',b.id);b.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?tabKeys[0]:e.key==='End'?tabKeys.at(-1):tabKeys[(tabKeys.indexOf(key)+(e.key==='ArrowRight'?1:tabKeys.length-1))%tabKeys.length];selectTab(next);tabButtons.get(next).focus();}});tabButtons.set(key,b);tabs.append(b);}
    const workspace=doc.createElement('div');workspace.className='mtp-workspace';const main=doc.createElement('div');main.className='mtp-main';
    const commands=doc.createElement('div');commands.className='mtp-section-commands';sectionSave=headingButton('Сохранить в текущий раздел','M7 6H17V18H7ZM9 6V10H15V6M9 18V13H15V18',()=>{if(activeTab==='templates')saveButton.click();else if(activeTab==='layers')layerApi?.capture();else if(activeTab==='sequences')sequenceView?.save();else captureLibraries.get(activeTab)?.save.click();});sectionSave.dataset.sectionSave='';renameButton=headingButton('Переименовать выбранный элемент','M7 17L8 13 15 6 18 9 11 16ZM13.5 7.5L16.5 10.5',()=>selectedAction('rename'));renameButton.dataset.sectionRename='';deleteButton=headingButton('Удалить выбранный элемент','M8 8V17H16V8M7 7H17M10 5H14M10 10V15M14 10V15',()=>selectedAction('delete'));deleteButton.dataset.sectionDelete='';folderPaletteButton=headingButton('Цвета 0 и 1 у всех шаблонов папки','M12 6A6 6 0 1 0 12 18A6 6 0 1 0 12 6ZM12 6V18',editAxis512FolderPalette);folderPaletteButton.dataset.axis512FolderPalette='';folderPaletteButton.hidden=true;commands.append(sectionSave,folderButton,folderPaletteButton,renameButton,deleteButton);
    compositionButton=headingButton('Редактор композиций','M5 6H12V13H5ZM12 11H19V18H12ZM9 15V18H12',()=>{
      try{
        const host=root.MayatnikLibraryDetached?root.opener:root;
        if(!host?.mayCompositionEditor)throw Error('Откройте редактор из заполненного окна Маятника');
        if(host===root){setOpen(false);doc.getElementById('bTemplatePanel')?.focus();}
        host.mayCompositionEditor.open();
        if(host!==root)host.focus();
      }catch(error){reportError(error);}
    });
    compositionButton.dataset.templateComposition='';
    commands.append(compositionButton);
    commands.append(headingButton('Kraftwerk: маски, цветовые пресеты и перенос в Маятник','M12 5A7 7 0 1 0 19 12H15L12 9ZM8 9H9M7 13H8M11 16H12',()=>root.open(new URL('../issledovanie/xor-bitglyphs/#palettes',root.location.href).href,'_blank','noopener')));
    const exporter=root.MayatnikLibraryExport?.mount(root,{parent:panel,tab:()=>activeTab});if(exporter){const exportButton=headingButton('Скачать элемент, отмеченные элементы, весь раздел или всю битотеку в папку либо ZIP','M12 5V14M8 10L12 14 16 10M7 16V18H17V16',()=>exporter.open());exportButton.dataset.libraryExport='';commands.append(exportButton);}
    const viewbar=doc.createElement('div');viewbar.className='mtp-viewbar';searchInput=doc.createElement('input');searchInput.type='search';searchInput.className='mtp-search';searchInput.setAttribute('aria-label','Поиск в текущем разделе');searchInput.addEventListener('input',()=>{query=searchInput.value.trim().toLocaleLowerCase();renderKey='';if(layerGrid)delete layerGrid.dataset.signature;activeTab==='templates'?render():renderActive();});viewbar.append(layouts,searchInput);
    head.dataset.noMini='';
    const actions=doc.createElement('div');actions.className='mtp-selection';actions.dataset.noMini='';
    const colour=doc.createElement('input');colour.type='color';colour.value='#ff7f27';colour.title='Цвет всех найденных вхождений';colour.setAttribute('aria-label',colour.title);
    colour.addEventListener('change',async()=>{try{await engine?.colour(colour.value);schedule();}catch(e){reportError(e);}});
    saveButton=button('💾','Сохранить выбранную фигуру в битотеку',()=>{const source=doc.getElementById('bTemplateSave');if(source&&!source.disabled)source.click();});saveButton.dataset.librarySave='';
    actions.append(saveButton,colour,button('×▧','Удалить все найденные вхождения с поля',async()=>{try{await engine?.removeMatches();schedule();}catch(e){reportError(e);}}));
    const saveSource=doc.getElementById('bTemplateSave');if(saveSource&&root.MutationObserver)new root.MutationObserver(syncSave).observe(saveSource,{attributes:true,attributeFilter:['disabled']});syncSave();
    status=doc.createElement('output');status.className='mtp-status';status.setAttribute('aria-live','polite');
    grid=doc.createElement('div');grid.className='mtp-grid';grid.dataset.noMini='';grid.setAttribute('aria-label','Шаблоны и папки — перетащите для группировки');
    grid.addEventListener('dragover',e=>{if(dragged){e.preventDefault();e.dataTransfer.dropEffect='move';}});
    grid.addEventListener('drop',e=>{if(e.target===grid&&dragged){e.preventDefault();organise(()=>store.move(dragged.kind,dragged.id,current));dragged=null;}});
    const listHead=doc.createElement('div');listHead.className='mtp-list-head';for(const label of ['Название','Размер · 1/0','Кнопки']){const cell=doc.createElement('span');cell.textContent=label;listHead.append(cell);}
    largeAxisLink=doc.createElement('a');largeAxisLink.target='_blank';largeAxisLink.rel='noopener';largeAxisLink.hidden=true;
    templatePane.append(templateLimitControl(),actions,status,largeAxisLink,listHead,grid);main.append(commands,...sections.map(s=>s[2]));workspace.append(main);panel.append(head,tabs,toolbar,workspace,viewbar);doc.body.append(panel);makeResizer(storage);
    if(root.IntersectionObserver)observer=new root.IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const card=entry.target;observer.unobserve(card);drawPreview(card);queueMetrics(card);}}, {root:panel,rootMargin:'160px'});
    else workspace.addEventListener('scroll',queueVisibleMetrics,{passive:true});
    panel.addEventListener('dragend',()=>{dragged=null;panel.querySelectorAll('.mtp-drop').forEach(n=>n.classList.remove('mtp-drop'));});
    panel.addEventListener('keydown',e=>{if(e.key==='Escape'){
      if(e.defaultPrevented||e.isComposing||e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"],dialog,[aria-modal="true"]')||doc.querySelector('dialog[open],[aria-modal="true"]'))return;
      e.stopPropagation();
      if(root.mayTemplateUnselect?.()){e.preventDefault();return;}
      if(activeTab==='templates'&&engine?.getState().selectedId){e.preventDefault();engine.clear();return;}
      if(root.MayatnikLibraryDetached){root.close();return;}setOpen(false);doc.getElementById('bTemplatePanel')?.focus();
    }});
    // The main page always starts with the library closed, including after F5.
    open=!!root.MayatnikLibraryDetached;
    try{let saved=storage?.getItem(TAB_KEY);if(saved==='views'){saved='frames';storage?.setItem(TAB_KEY,saved);}storage?.setItem('mayatnik-library-tabs-v2','1');activeTab=saved==='shared'||saved==='layers'||saved==='sequences'||saved==='music'&&musicPane||captureLibraries.has(saved)?saved:'templates';}catch(_){}
    bindLayers(root.mayLayers);bind(root.mayTemplateLibrary);for(const library of captureLibraries.values())bindCapture(library,root[library.apiName]);selectTab(activeTab,false);if(!root.MayatnikLibraryDetached&&root.maySequences?.snapshot().matches.enabled)selectTab('sequences');if(open)setOpen(true,false);
  }
  function beginDrag(e,kind,id){dragged={kind,id};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-mayatnik-template',JSON.stringify(dragged));}
  function dropTarget(node,kind,id){
    node.addEventListener('dragover',e=>{if(!dragged)return;e.preventDefault();e.stopPropagation();node.classList.add('mtp-drop');e.dataTransfer.dropEffect='move';});
    node.addEventListener('dragleave',()=>node.classList.remove('mtp-drop'));
    node.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();node.classList.remove('mtp-drop');const source=dragged;dragged=null;if(!source||source.kind===kind&&source.id===id)return;
      organise(()=>{if(kind==='folder'){
        const r=node.getBoundingClientRect();
        if(node.classList.contains('mtp-card')&&e.clientX-r.left<r.width*.24)store.move(source.kind,source.id,current,id,'folder');else store.move(source.kind,source.id,id);
      }
      else{
        const r=node.getBoundingClientRect();
        // Drop at left edge reorders; drop on the picture groups both references.
        if(e.clientX-r.left<r.width*.24)store.move(source.kind,source.id,current,id,'template');
        else{const folder=store.addFolder('Папка',current);if(folder){store.move('template',id,folder);store.move(source.kind,source.id,folder);}}
      }
      });
    });
  }
  function previewKey(item){return item.previewKey??item.parts;}
  function darkPreview(hex){if(!/^#[0-9a-f]{6}$/i.test(hex||''))return false;const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722<.16;}
  function* templateMetricSteps(item){
    const key=previewKey(item),rk=Math.max(1,Number(item.rk??key?.rk)||1),cached=key&&typeof key==='object'?metricsCache.get(key):null;if(cached?.rk===rk)return cached;
    let ones=0,zeros=0;const dimensions=[];
    for(const part of item.parts||[]){const pixels=part.data;if(!(part.width>0&&part.height>0&&pixels))continue;
      const width=Math.max(1,Math.round(part.width/rk)),height=Math.max(1,Math.round(part.height/rk)),N=width*height,data=new Uint8Array(N),outside=new Uint8Array(N),queue=new Uint32Array(N);let head=0,tail=0;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){const q=y*width+x;data[q]=pixels[Math.min(part.height-1,Math.floor((y+.5)*rk))*part.width+Math.min(part.width-1,Math.floor((x+.5)*rk))]?1:0;ones+=data[q];if((q&16383)===16383)yield;}
      const visit=q=>{if(!data[q]&&!outside[q]){outside[q]=1;queue[tail++]=q;}};
      for(let x=0;x<width;x++){visit(x);visit((height-1)*width+x);}for(let y=0;y<height;y++){visit(y*width);visit(y*width+width-1);}
      while(head<tail){const q=queue[head++],x=q%width,y=Math.floor(q/width);if(x)visit(q-1);if(x+1<width)visit(q+1);if(y)visit(q-width);if(y+1<height)visit(q+width);if((head&16383)===0)yield;}
      for(let q=0;q<N;q++){if(!data[q]&&!outside[q])zeros++;if((q&16383)===16383)yield;}dimensions.push(width+'×'+height);
    }
    const result={rk,ones,zeros,size:dimensions.join(' · ')};if(key&&typeof key==='object')metricsCache.set(key,result);return result;
  }
  function templateMetrics(item){const steps=templateMetricSteps(item);let next;do{next=steps.next();}while(!next.done);return next.value;}
  function templateName(name){return /^#[0-9a-f]{6} · \d+×\d+$/i.test(name||'')?name.slice(0,7):name;}
  function syncTemplateCard(card,item){const key=previewKey(item),metrics=key&&typeof key==='object'?metricsCache.get(key):null,rk=Math.max(1,Number(item.rk??key?.rk)||1);
    syncCardFrameSearch(card,item.id);
    card.classList.toggle('mtp-dark-preview',darkPreview(item.hex));card.querySelector('.mtp-preview').style.background=/^#[0-9a-f]{6}$/i.test(item.palette?.background||'')?item.palette.background:'';card.querySelector('.mtp-name').textContent=templateName(item.name);
    const size=metrics?.size??(item.parts||[]).filter(p=>p.width>0&&p.height>0).map(p=>Math.max(1,Math.round(p.width/rk))+'×'+Math.max(1,Math.round(p.height/rk))).join(' · ');
    const archive=axisArchive()?.isId(item.id),counts=key?.axis512Counts;
    const action=archive?' — добавить копию на поле. ':key?.compound?' — вставить сборный шаблон на поле; «Разобрать» — в его группе «Копии / библиотека». ':' — выделить все вхождения. ';
    const help=counts?'0 и 1 — количество пикселей соответствующего бита исходной записи.':archive?'Размер взят из сохранённой записи.':'1 — заполненные клетки; 0 — замкнутые внутренние пустоты. Внешние выемки и фон не учитываются.';
    card.querySelector('.mtp-size').textContent=(key?.compound?'Сборный · '+key.compound.members.length+' · ':'')+size;
    const bits=card.querySelector('.mtp-bits');bits.title=help;bits.hidden=archive&&!counts;
    bits.textContent=counts?'1('+counts[1]+') · 0('+counts[0]+')':metrics?'1('+metrics.ones+') · 0('+metrics.zeros+')':'1(…) · 0(…)';
    const preview=card.querySelector('.mtp-preview');preview.title=item.name+action+size+'. '+help;preview.setAttribute('aria-label',preview.title);
    if(key?.compound)card.querySelector('.mtp-name').title='Enter — вставить сборный шаблон; двойной щелчок — переименовать';}
  function metricsPump(){metricTimer=0;if(!open||activeTab!=='templates'){metricTasks.clear();metricActive=null;return;}
    if(!metricActive){const first=metricTasks.entries().next().value;if(!first)return;metricTasks.delete(first[0]);metricActive={card:first[0],key:first[1],steps:templateMetricSteps(first[0]._item)};}
    const job=metricActive;if(!job.card.isConnected||previewKey(job.card._item)!==job.key){metricActive=null;}else{
      const began=root.performance.now();let next;do{next=job.steps.next();}while(!next.done&&root.performance.now()-began<6);
      if(next.done){syncTemplateCard(job.card,job.card._item);metricActive=null;}
    }
    if(metricActive||metricTasks.size)metricTimer=root.setTimeout(metricsPump,0);
  }
  function queueMetrics(card){if(!card?._item||!open||activeTab!=='templates')return;const key=previewKey(card._item);if(axisArchive()?.isId(card._item.id)||key&&typeof key==='object'&&metricsCache.has(key))return;
    if(metricActive?.card===card&&metricActive.key===key)return;metricTasks.set(card,key);if(!metricTimer)metricTimer=root.setTimeout(metricsPump,0);}
  function queueVisibleMetrics(){if(!panel||!open||activeTab!=='templates')return;const area=panel.getBoundingClientRect();for(const card of grid.querySelectorAll('[data-template-id]')){const r=card.getBoundingClientRect();if(r.bottom>=area.top&&r.top<=area.bottom)queueMetrics(card);}}
  function drawPreview(card){
    const item=card._item;if(!item||!card.isConnected)return;const img=card.querySelector('.mtp-image');const key=previewKey(item),cached=previews.get(item.id);
    if(cached?.key===key){img.src=cached.url;return;}
    const parts=item.parts||[],side=96,canvas=doc.createElement('canvas');canvas.width=canvas.height=side;const ctx=canvas.getContext('2d');if(!ctx)return;
    const valid=parts.filter(p=>p.width>0&&p.height>0&&p.data),total=valid.reduce((n,p)=>n+p.width,0),height=Math.max(1,...valid.map(p=>p.height));
    const scale=Math.min((side-8)/Math.max(1,total),(side-8)/height);let left=(side-total*scale)/2;
    // Sample into the bounded preview, never allocate a source-sized canvas or clone its pixels.
    for(const p of valid){const w=Math.max(1,Math.round(p.width*scale)),h=Math.max(1,Math.round(p.height*scale)),data=p.data,pixels=ctx.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const v=data[Math.min(p.height-1,Math.floor(y/h*p.height))*p.width+Math.min(p.width-1,Math.floor(x/w*p.width))]>>>0,i=(y*w+x)*4;
      pixels.data[i]=v&255;pixels.data[i+1]=(v>>>8)&255;pixels.data[i+2]=(v>>>16)&255;pixels.data[i+3]=(v>>>24)&255;
    }const px=Math.round(left),py=Math.round((side-h)/2),profile=item.palette;
      if(profile&&['light','dark'].every(key=>/^#[0-9a-f]{6}$/i.test(profile[key]||''))){
        const source=doc.createElement('canvas');source.width=w;source.height=h;source.getContext('2d').putImageData(pixels,0,0);
        for(const [colour,offset]of [[profile.light,-.22],[profile.dark,.28]]){const shadow=doc.createElement('canvas');shadow.width=w;shadow.height=h;const g=shadow.getContext('2d');g.drawImage(source,0,0);g.globalCompositeOperation='source-in';g.fillStyle=colour;g.fillRect(0,0,w,h);ctx.drawImage(shadow,px+offset*scale,py+offset*scale);}ctx.drawImage(source,px,py);
      }else ctx.putImageData(pixels,px,py);left+=p.width*scale;}
    const url=canvas.toDataURL();previews.set(item.id,{key,url});img.src=url;
  }
  let atlasDialog;
  function openAtlasOccurrences(item){
    const bank=axisArchive()?.bankFor(item.id),occurrences=bank?.occurrences(item.id)||[];
    if(!occurrences.length)return;
    if(!atlasDialog){
      atlasDialog=doc.createElement('dialog');
      atlasDialog.id='mayAtlasOccurrences';
      atlasDialog.setAttribute('aria-labelledby','mayAtlasOccurrencesTitle');
      atlasDialog.addEventListener('keydown',event=>event.stopPropagation());
      doc.body.append(atlasDialog);
    }
    const title=doc.createElement('h2');title.id='mayAtlasOccurrencesTitle';
    const frames=new Set(occurrences.map(occurrence=>occurrence[0]));
    title.textContent=item.name+' · Кадров '+frames.size;
    const list=doc.createElement('ul');
    for(const [frame,x,y,crosses]of occurrences){
      const row=doc.createElement('li'),frameId=bank.frameId(frame);
      const label='Кадр '+String(frame).padStart(3,'0');
      const sourceHref=bank.sourceFrameHref?.(frame);
      const link=sourceHref?doc.createElement('a'):button(label,'Показать '+label.toLowerCase()+' в папке кадров',()=>{
        const node=store.snapshot().nodes.find(n=>n.kind==='template'&&n.id===frameId);
        if(!node)return;
        atlasDialog.close();query='';searchInput.value='';
        navigateFolder(node.parent);render();cards.get(frameId)?.scrollIntoView?.({block:'nearest'});
      });
      if(sourceHref){
        link.href=sourceHref;link.target='_blank';link.rel='noopener';
        link.textContent=label;link.title='Открыть исходный кадр Маятника с полем в 1024 строки';
        link.style.color='inherit';
      }else link.disabled=!engine.allIds().includes(frameId);
      const position=doc.createElement('span');
      position.textContent='x '+x+' · y '+y+(crosses?' · через границу вырезки':'');
      row.append(link,position);list.append(row);
    }
    atlasDialog.replaceChildren(title,list,button('Закрыть','Закрыть список вхождений',()=>atlasDialog.close()));
    if(!atlasDialog.open)atlasDialog.showModal();
  }
  function templateCard(item){
    const card=doc.createElement('article');card.className='mtp-card';card.draggable=true;card.dataset.templateId=item.id;
    card.addEventListener('dragstart',e=>beginDrag(e,'template',item.id));dropTarget(card,'template',item.id);
    const archive=axisArchive()?.isId(item.id);
    const select=async()=>{try{folderSelection='';await engine.select(item.id);schedule();}catch(e){reportError(e);}};
    const choose=button('',archive?'Добавить копию шаблона на поле':'Выделить все вхождения шаблона на поле',()=>{
      if(archive||previewKey(card._item||item)?.compound){folderSelection='';return act(item.id,'insert');}
      return select();
    },'mtp-preview');
    const img=doc.createElement('img');img.className='mtp-image';img.alt='';img.draggable=false;choose.append(img);
    const name=doc.createElement('span');name.className='mtp-name';name.dataset.userLabel='';name.tabIndex=0;name.setAttribute('role','button');name.title='Щелчок — выбрать шаблон; двойной щелчок — переименовать';name.setAttribute('aria-label',name.title);
    const metrics=doc.createElement('span');metrics.className='mtp-metrics';const size=doc.createElement('span');size.className='mtp-size';size.title='Размер частей шаблона в клетках';const bits=doc.createElement('span');bits.className='mtp-bits';bits.title='1 — заполненные клетки; 0 — замкнутые внутренние пустоты, без внешнего фона';const frameCount=doc.createElement('span');frameCount.dataset.templateFrameCount='';frameCount.hidden=true;metrics.append(size,bits,frameCount);
    const rename=()=>{const value=root.prompt('Название шаблона',card._item.name);if(value)act(item.id,'rename',value);};
    choose.addEventListener('contextmenu',e=>{e.preventDefault();rename();});
    name.addEventListener('click',e=>{e.stopPropagation();if(e.detail<2&&!previewKey(card._item||item)?.compound){if(archive)select();else choose.click();}});name.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();rename();});name.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(archive)select();else choose.click();}});
    const row=doc.createElement('div');row.className='mtp-card-actions';
    const occurrences=axisArchive()?.bankFor(item.id)?.occurrences(item.id)||[];
    if(occurrences.length)row.append(headingButton('Кадры, в которых встречается фигура ('+occurrences.length+')',
      'M5 7H19M5 12H19M5 17H19M7 5V19M17 5V19',()=>openAtlasOccurrences(card._item||item)));
    if(previewKey(item)?.compound)row.append(headingButton('Найти вхождения сборного шаблона на поле','M10 5A5 5 0 1 0 10 15A5 5 0 1 0 10 5ZM14 14L19 19',async()=>{try{await engine.select(item.id);schedule();}catch(e){reportError(e);}}));
    const visibility=headingButton('Скрыть шаблон с поля','M5 12Q12 5 19 12Q12 19 5 12ZM12 10A2 2 0 1 0 12 14A2 2 0 1 0 12 10',()=>act(item.id,'visible'));visibility.dataset.templateVisibility='';
    const skip=headingButton('Пропуск выделения на поле','M6 8H13L18 13M14 13H18V9M7 17L17 7',()=>act(item.id,'skip-selection'));skip.dataset.templateSkip='';row.append(visibility,skip);
    row.append(headingButton('Добавить копию шаблона на поле','M12 6V18M6 12H18',()=>act(item.id,'insert')),headingButton('Скачать шаблон','M12 5V14M8 10L12 14 16 10M7 16V18H17V16',()=>act(item.id,'download')),headingButton('Изменить цвет шаблона','M12 6A6 6 0 1 0 12 18A6 6 0 1 0 12 6ZM12 6V18',()=>archive?editAxis512Palette('Цвета шаблона «'+card._item.name+'»',()=>[item.id]):act(item.id,'colour')),headingButton('Удалить шаблон из битотеки','M8 8V17H16V8M7 7H17M10 5H14M10 10V15M14 10V15',()=>act(item.id,'delete-library')),headingButton('Сохранить изменения фигуры в этот шаблон','M7 6H17V18H7ZM9 6V10H15V6M9 18V13H15V18',()=>act(item.id,'save')),headingButton('Переименовать шаблон','M7 17L8 13 15 6 18 9 11 16ZM13.5 7.5L16.5 10.5',rename));
    card.append(name,choose,metrics,row);return card;
  }
  function folderCard(node){
    const card=doc.createElement('article');card.className='mtp-card mtp-folder';card.draggable=true;card.addEventListener('dragstart',e=>beginDrag(e,'folder',node.id));dropTarget(card,'folder',node.id);
    const choose=button('📁','Открыть папку '+node.name,()=>navigateFolder(node.id),'mtp-preview');const name=doc.createElement('span');name.className='mtp-name';name.dataset.userLabel='';name.textContent=node.name;choose.append(name);
    const row=doc.createElement('div');row.className='mtp-card-actions';row.append(button('✎','Переименовать папку',()=>{const value=root.prompt('Название папки',node.name);if(value)organise(()=>store.rename(node.id,value));}),button('×','Удалить папку, сохранив её содержимое на уровень выше',()=>organise(()=>store.removeFolder(node.id))));card.append(choose,row);return card;
  }
  function render(){
    if(!panel||!engine||!open||activeTab!=='templates')return;
    reconcileFolders();const list=engine.list(),byId=new Map(list.map(t=>[t.id,t])),allIds=new Set(engine.allIds());
    const snapshot=store.snapshot(),folders=new Map(snapshot.nodes.filter(n=>n.kind==='folder').map(n=>[n.id,n]));if(current&&!folders.has(current))current='';
    const nextKey=JSON.stringify([query,current,snapshot.nodes,list.map(t=>[t.id,t.name,t.hex,token(previewKey(t))])]);
    if(nextKey===renderKey){syncState();return;}renderKey=nextKey;
    syncExplorer();const children=store.children(current).filter(n=>matches(n.kind==='folder'?n.name:byId.get(n.id)?.name)),wanted=new Set();const fragment=doc.createDocumentFragment();
    for(const node of children){if(node.kind==='folder'){fragment.append(folderCard(node));continue;}const item=byId.get(node.id);if(!item)continue;wanted.add(item.id);let card=cards.get(item.id);if(!card){card=templateCard(item);cards.set(item.id,card);}const old=card._item;card._item=item;syncTemplateCard(card,item);if(!old||previewKey(old)!==previewKey(item)){card.querySelector('.mtp-image').removeAttribute('src');if(observer)observer.observe(card);else drawPreview(card);}fragment.append(card);}
    grid.replaceChildren(fragment);if(observer)for(const id of wanted){const card=cards.get(id);if(!card.querySelector('.mtp-image').getAttribute('src')||!metricsCache.has(previewKey(card._item)))observer.observe(card);}else{for(const id of wanted)drawPreview(cards.get(id));queueVisibleMetrics();}
    for(const [id,card]of cards)if(!allIds.has(id)){observer?.unobserve(card);cards.delete(id);previews.delete(id);}
    if(!wanted.size&&!children.some(n=>n.kind==='folder')){const empty=doc.createElement('p');empty.className='mtp-empty';empty.textContent=query?'Поиск не дал результатов.':'В текущих строках нет шаблонов из этой папки.';grid.append(empty);}
    syncState();
  }
  function syncState(){
    if(!engine||!panel)return;const state=engine.getState();for(const [id,card]of cards){const selected=id===state.selectedId;card.classList.toggle('mtp-selected',selected);card.querySelector('.mtp-preview').setAttribute('aria-pressed',String(selected));const view=engine.visibility?.(id)||{placed:0,visible:false,skipSelection:false},visible=card.querySelector('[data-template-visibility]'),skip=card.querySelector('[data-template-skip]');
      if(visible){visible.disabled=!view.placed||!!state.busy;visible.setAttribute('aria-pressed',String(!!view.visible));visible.title=!view.placed?'На поле нет размещённых копий этого шаблона':view.visible?'Скрыть все копии шаблона с поля':'Показать все копии шаблона на поле';visible.setAttribute('aria-label',visible.title);}
      if(skip){skip.disabled=!!state.busy;skip.setAttribute('aria-pressed',String(!!view.skipSelection));skip.title=view.skipSelection?'Пропуск выделения включён — разрешить выбор на поле':'Пропуск выделения — не выбирать этот шаблон кликом по полю';skip.setAttribute('aria-label',skip.title);}}
    panel.setAttribute('aria-busy',String(!!state.busy||!!state.filtering));message((store.persistenceError?'Папки не сохранены: хранилище браузера недоступно. ':'')+(state.filtering?'Проверка шаблонов в текущих строках…':state.message||(state.selectedId?'Найдено: '+(state.count||0):'Выберите шаблон — выделятся все его вхождения на поле.')));
    for(const n of templatePane.querySelectorAll('.mtp-selection button:not([data-library-save]),.mtp-selection input'))n.disabled=!state.selectedId||!!state.busy;syncSave();syncExplorer();
  }
  function schedule(){if(!open||scheduled)return;scheduled=true;root.requestAnimationFrame(()=>{scheduled=false;activeTab!=='templates'?renderActive():render();});}
  function bind(api){if(!api||api===engine)return;unsubscribe?.();engine=api;libraryKey='';reconcileFolders();unsubscribe=engine.subscribe(schedule);schedule();}
  function setOpen(value,persist=true,local=false){
    if(value&&!local&&showDetached())return;
    if(!panel){make();if(!panel)return;}const next=!!value,changed=next!==!panel.hidden,focused=doc.activeElement,launcher=doc.getElementById('bTemplatePanel');open=next;panel.hidden=!open;doc.body.classList.toggle('may-template-panel-open',open);
    if(changed){if(open&&focused===launcher)tabButtons.get(activeTab)?.focus();else if(!open&&panel.contains(focused))launcher?.focus();}
    if(!open){finishResize(true);stopMusicPreview();gifGeneration++;clearGifUrls();}resizeHandle.hidden=!open;applyWidth();
    if(persist)try{root.localStorage.setItem(OPEN_KEY,open?'1':'0');}catch(_){}
    engine?.refresh();if(open){if(activeTab!=='templates')renderActive();else render();}if(changed){root.dispatchEvent(new CustomEvent('mayatnik-template-panel-change',{detail:{open}}));root.dispatchEvent(new Event('resize'));}
  }
  root.MayatnikTemplatePanel={openShared(options={}){sharedOptions=options;make();selectTab('shared');setOpen(true);},async openTemplate(id){make();reconcileFolders();const node=store.snapshot().nodes.find(n=>n.kind==='template'&&n.id===id);navigateFolder(node?.parent||'');setOpen(true);engine?.clear();return engine?.select(id);},registerControls,getGifLibrary:gifLibrary,openLocalTab(tab){make();bindLayers(root.mayLayers);selectTab(tab);setOpen(true,true,true);tabButtons.get(activeTab)?.focus();(activeTab==='music'?musicPane:gifPane)?.querySelector('[data-library-controls]')?.scrollIntoView?.({block:'start'});},toggle(){setOpen(!open);},setOpen,isOpen:()=>open,refresh:schedule,bind,getFolderStore:()=>store,hasWindow:()=>!!libraryWindow&&!libraryWindow.closed,openTab(tab){make();bindLayers(root.mayLayers);selectTab(tab);setOpen(true);}};
  root.addEventListener('may-template-limit-change',syncTemplateLimit);
  root.addEventListener('may-template-frame-search-ready',bindFrameSearch);
  root.addEventListener('may-template-frame-search-change',event=>syncFrameSearch(event.detail||frameSearchApi()?.snapshot?.()));
  root.addEventListener('may-template-limit-rejected',showTemplateLimitNotice);
  root.addEventListener('may-layers-ready',()=>{make();bindLayers(root.mayLayers);});
  root.addEventListener('may-template-library-ready',()=>{make();bind(root.mayTemplateLibrary);});
  root.addEventListener('may-xorrom-library-ready',()=>{make();bindMusic();if(open&&activeTab==='music')renderMusic();});
  for(const library of captureLibraries.values())root.addEventListener(library.key==='settings'?'may-settings-library-ready':'may-frame-library-ready',()=>{make();bindCapture(library,root[library.apiName]);});
  root.addEventListener('zerk-bitoteka-ready',()=>{if(activeTab==='shared'&&open)renderActive();});
  root.addEventListener('may-template-imported',event=>{if(event.detail?.folder!=='Kraftwerk')return;make();bind(root.mayTemplateLibrary);if(!engine||!store)return;store.reconcile(engine.allIds());let folder=store.snapshot().nodes.find(n=>n.kind==='folder'&&n.parent===''&&n.name==='Kraftwerk')?.id;if(!folder)folder=store.addFolder('Kraftwerk','');for(const id of event.detail.ids||[]){const node=store.snapshot().nodes.find(n=>n.kind==='template'&&n.id===id);if(node&&!node.parent)store.move('template',id,folder);}current=folder;folderSelection='';renderKey='';selectTab('templates');schedule();});
  root.addEventListener('may-template-saved',e=>{
    make();bind(root.mayTemplateLibrary);if(!engine)return;
    store.reconcile(engine.allIds());const id=String(e.detail?.id||'');
    folderSelection='';current=store.snapshot().nodes.find(n=>n.kind==='template'&&n.id===id)?.parent||'';
    if(query&&!matches(e.detail?.name)){query='';searchInput.value='';}
    renderKey='';selectTab('templates');setOpen(true);render();cards.get(id)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  });
  root.addEventListener('resize',()=>drawMusicPreview(true));
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden&&musicAudio){try{musicAudio.pause();}catch(_){}cancelMusicAnimation();}});
  root.addEventListener('pagehide',()=>{frameSearchUnsubscribe?.();gifGeneration++;clearGifUrls();gifUnsubscribe?.();stopMusicPreview();musicResizeObserver?.disconnect();musicUnsubscribe?.();unsubscribe?.();layerUnsubscribe?.();folderUnsubscribe?.();sequenceView?.destroy();for(const library of captureLibraries.values())library.unsubscribe?.();observer?.disconnect();},{once:true});
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',make,{once:true});else make();
})(window);
