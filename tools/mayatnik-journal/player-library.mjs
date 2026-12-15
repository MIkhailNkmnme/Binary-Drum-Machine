import { bitcoinRoute, walletContext } from './player-bitcoin.mjs';
const ROOT='/mayatnik-api/checkpoints';
const PREFIX='player-checkpoints/';
const ORIGIN='https://1001100.online';
const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const HEIGHTS=[8,16,32,64,128,256,512,1024,2048,4096];
const MAX_STATE=80*1024*1024;
function indexKey(id,created){
  const reverse=String(9999999999999-Date.parse(created)).padStart(13,'0');
  return PREFIX+'index/'+reverse+'-'+id+'.json';
}
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers});
async function jsonBody(request,limit=24576){
  const reader=request.body?.getReader();if(!reader)throw Error('Пустой запрос.');
  const chunks=[];let size=0;
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error('Слишком длинное описание.')}chunks.push(value)}
  return JSON.parse(await new Blob(chunks).text());
}
async function peekState(reader,total){
  const chunks=[];let length=0,need=12;
  while(length<need){
    const {done,value}=await reader.read();if(done)throw Error('Оборван файл состояния.');
    chunks.push(value);length+=value.length;
    if(length>=12&&need===12){
      const prefix=new Uint8Array(await new Blob(chunks).slice(0,12).arrayBuffer());
      if(new TextDecoder().decode(prefix.subarray(0,8))!=='ZKFRAME1')throw Error('Неизвестный формат состояния.');
      const header=new DataView(prefix.buffer).getUint32(8,true);
      if(!header||header>256*1024||header+12>total)throw Error('Некорректный заголовок состояния.');
      need=12+header;
    }
  }
  const metadata=JSON.parse(await new Blob(chunks).slice(12,need).text());
  const n=metadata.rows;
  if(metadata.version!==1||metadata.scene!=='sides-xor-1024-1093:1'||!/^[a-f0-9]{64}$/.test(metadata.modelId||'')||!HEIGHTS.includes(n)||
    !Number.isSafeInteger(metadata.frame)||metadata.frame<0||metadata.frame>3*n/2+2*n*n||
    metadata.width!==2*n-1||metadata.height!==n-1||metadata.cells!==metadata.width*metadata.height||
    !Number.isSafeInteger(metadata.payloadBytes)||metadata.payloadBytes<Math.ceil(metadata.cells/4)||metadata.checksum!=='SHA-256'||need+metadata.payloadBytes+32!==total)
    throw Error('Несовместимое состояние расчёта.');
  return {chunks,metadata};
}
export async function checkpointRoute(request,env,url){
  const path=url.pathname.slice(ROOT.length).split('/').filter(Boolean);
  if(['bitcoin','session','logout'].includes(path[0]))return bitcoinRoute(request,env,url,path);
  if(path[0]==='login')return reply({error:'Обновите плеер для входа через Bitcoin.'},410);
  if(request.method==='GET'||request.method==='HEAD'){
    if(!path.length){
      const page=await env.MEDIA.list({prefix:PREFIX+'index/',limit:24,cursor:url.searchParams.get('cursor')||undefined});
      const entries=await Promise.all(page.objects.map(async item=>{const value=await env.MEDIA.get(item.key);return value?JSON.parse(await value.text()):null}));
      return reply({frames:entries.filter(Boolean),cursor:page.truncated?page.cursor:null});
    }
    const id=path[0];if(!ID.test(id))return reply({error:'Неизвестный кадр.'},404);
    const manifest=await env.MEDIA.get(PREFIX+'manifests/'+id+'.json');
    if(!manifest)return reply({error:'Кадр не найден в библиотеке.'},404);
    if(path.length===1)return reply(JSON.parse(await manifest.text()));
    const kind=path[1];
    if(path.length!==2||!['state','preview'].includes(kind))return reply({},404);
    const object=await env.MEDIA.get(PREFIX+(kind==='state'?'states/'+id+'.zkframe':'previews/'+id+'.png'));
    if(!object)return reply({error:'Файл кадра не найден.'},404);
    const headers=new Headers({'Content-Type':kind==='state'?'application/octet-stream':'image/png','Content-Length':String(object.size),ETag:object.httpEtag,'Cache-Control':'public, max-age=86400, immutable'});
    if(kind==='state')headers.set('Content-Disposition','attachment; filename="zerkalius-'+id+'.zkframe"');
    return new Response(request.method==='HEAD'?null:object.body,{headers});
  }
  if(request.method!=='POST')return reply({},405);
  if(request.headers.get('Origin')!==ORIGIN)return reply({error:'Откройте библиотеку на 1001100.online.'},403);
  const {session,call}=await walletContext(request,env);
  if(!session||!await call('session'))return reply({error:'Войдите через Bitcoin.'},401);
  if(path.length===1&&path[0]==='mine'){
    const offset=Number(url.searchParams.get('cursor')||0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>128)return reply({},400);
    const page=await call('mine',{offset});
    if(!page)return reply({},401);
    const entries=await Promise.all(page.slice(0,24).map(async ({id})=>{
      const record=await env.MEDIA.get(PREFIX+'manifests/'+id+'.json');
      return record?JSON.parse(await record.text()):null;
    }));
    return reply({frames:entries.filter(Boolean),cursor:page.length>24?String(offset+24):null});
  }
  if(path.length&&(!ID.test(path[0])||!await call('owns',{id:path[0]})))
    return reply({error:'Кадр не принадлежит этой библиотеке.'},403);
  if(path.length===2&&path[1]==='delete'&&ID.test(path[0])){
    const id=path[0],key=PREFIX+'manifests/'+id+'.json';
    const manifest=await env.MEDIA.get(key);
    if(!manifest)return reply({error:'Кадр не найден в библиотеке.'},404);
    const entry=JSON.parse(await manifest.text());
    if(entry.id!==id||!Number.isFinite(Date.parse(entry.created)))return reply({error:'Неверная карточка кадра.'},409);
    // Keep the manifest until the other keys are gone so a retry can finish cleanup.
    await env.MEDIA.delete([indexKey(id,entry.created),PREFIX+'states/'+id+'.zkframe',
      PREFIX+'previews/'+id+'.png',PREFIX+'drafts/'+id+'.json']);
    await env.MEDIA.delete(key);
    await call("remove",{id});
    return reply({deleted:id});
  }
  if(!path.length){
    const body=await jsonBody(request);
    if(!HEIGHTS.includes(body.rows)||!Number.isSafeInteger(body.frame)||body.frame<0||
       !Number.isSafeInteger(body.bytes)||body.bytes<12||body.bytes>MAX_STATE||typeof body.title!=='string'||body.title.length>160||typeof body.description!=='string'||body.description.length>4000)
      return reply({error:'Некорректное описание или слишком большой кадр (до 80 МиБ).'},400);
    const ip=request.headers.get('CF-Connecting-IP');if(!ip)return reply({},403);
    const delay=await env.LIMITS.get(env.LIMITS.idFromName('player-save:'+ip)).reserve();
    if(delay)return reply({error:'Повторите сохранение через '+delay+' с.'},429,{'Retry-After':String(delay)});
    const id=crypto.randomUUID(),draft={session,frame:body.frame,rows:body.rows,bytes:body.bytes,title:body.title.trim()||'Кадр '+body.frame,description:body.description.trim(),created:new Date().toISOString()};
    if(!await call('reserve',{id,bytes:draft.bytes}))return reply({error:'Лимит библиотеки — 128 кадров или 512 МиБ состояний.'},409);
    try{await env.MEDIA.put(PREFIX+'drafts/'+id+'.json',JSON.stringify(draft),{httpMetadata:{contentType:'application/json'}})}
    catch(error){await call('remove',{id});throw error}
    return reply({id},201);
  }
  const [id,kind]=path;if(!ID.test(id)||path.length!==2||!['state','preview'].includes(kind))return reply({},404);
  if(!await call('draft',{id})||await env.MEDIA.head(PREFIX+'manifests/'+id+'.json'))return reply({error:'Кадр уже опубликован.'},409);
  const object=await env.MEDIA.get(PREFIX+'drafts/'+id+'.json');if(!object)return reply({error:'Сохранение не найдено.'},404);
  const draft=JSON.parse(await object.text());
  if(draft.session!==session||Date.now()-Date.parse(draft.created)>4*60*60*1000)return reply({error:'Сохранение устарело. Начните заново.'},403);
  if(kind==='state'){
    if(Number(request.headers.get('Content-Length'))!==draft.bytes||!request.body)return reply({error:'Размер состояния не совпадает.'},400);
    const reader=request.body.getReader(),{chunks,metadata}=await peekState(reader,draft.bytes);
    if(metadata.rows!==draft.rows||metadata.frame!==draft.frame)return reply({error:'Состояние другого кадра.'},400);
    const stream=new FixedLengthStream(draft.bytes),writer=stream.writable.getWriter();
    const pump=(async()=>{try{for(const chunk of chunks)await writer.write(chunk);for(;;){const {done,value}=await reader.read();if(done)break;await writer.write(value)}await writer.close()}catch(error){await writer.abort(error);throw error}})();
    await Promise.all([pump,env.MEDIA.put(PREFIX+'states/'+id+'.zkframe',stream.readable,{httpMetadata:{contentType:'application/octet-stream'}})]);
    return reply({ok:true});
  }
  if(!request.body||Number(request.headers.get('Content-Length'))>2*1024*1024)return reply({error:'Превью должно быть PNG до 2 МиБ.'},413);
  const chunks=[],reader=request.body.getReader();let length=0;
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2*1024*1024){await reader.cancel();return reply({},413)}chunks.push(value)}
  const input=new Uint8Array(await new Blob(chunks).arrayBuffer());
  const png=await env.LIMITS.get(env.LIMITS.idFromName('player-preview:'+id)).validatePng(input);
  if(!png)return reply({error:'Повреждено превью кадра.'},400);
  const state=await env.MEDIA.head(PREFIX+'states/'+id+'.zkframe');if(!state||state.size!==draft.bytes)return reply({error:'Сначала сохраните состояние расчёта.'},409);
  await env.MEDIA.put(PREFIX+'previews/'+id+'.png',png.bytes,{httpMetadata:{contentType:'image/png'}});
  const base='https://media.1001100.online'+ROOT+'/'+id;
  const entry={id,version:1,frame:draft.frame,rows:draft.rows,title:draft.title,description:draft.description,created:draft.created,bytes:state.size,preview:base+'/preview',state:base+'/state',url:ORIGIN+'/player.html?checkpoint='+id};
  const text=JSON.stringify(entry),options={httpMetadata:{contentType:'application/json; charset=utf-8'}};
  await env.MEDIA.put(PREFIX+'manifests/'+id+'.json',text,options);
  // Personal collections are indexed by the authenticated owner, never in the public feed.
  if(!await call('finish',{id}))return reply({error:'Вход устарел.'},401);
  await env.MEDIA.delete(PREFIX+'drafts/'+id+'.json');
  return reply(entry,201);
}
