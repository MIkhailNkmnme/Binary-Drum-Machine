"use strict";
(() => {
  // A strict, uncompressed ZIP subset. Import never loads executable content from a file.
  const codec=window.ZKOffline?.codec||import('./player-checkpoint-codec.mjs?v=6');
  const bytes=new TextEncoder();
  const names=['manifest.json','state.zkframe','preview.png','player-offline.html'];
  const limits=[65536,256*1024*1024,2*1024*1024,48*1024*1024];
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);
    return i;
  });
  const fail=()=>{throw Error('Архив .zkwork повреждён или его формат не поддерживается.')};
  function canonical(obj){
    if(Array.isArray(obj))return '['+obj.map(canonical).join(',')+']';
    if(obj&&typeof obj==='object')return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+canonical(obj[k])).join(',')+'}';
    return JSON.stringify(obj);
  }
  async function hash(blob){
    const value=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    return Array.from(new Uint8Array(value),v=>v.toString(16).padStart(2,'0')).join('');
  }
  async function stateInfo(blob){
    const {metadata,offset}=await (await codec).checkpointHeader(blob);
    const {created,view,...model}=metadata;
    // The same calculation at a different camera position keeps the same ID.
    const stateHash=await hash(new Blob([canonical(model),'\n',blob.slice(offset,-32)]));
    return {frame:model.frame,rows:model.rows,modelId:model.modelId,stateHash};
  }
  async function inspect(blob){
    const buffer=new Uint8Array(await blob.arrayBuffer());
    let crc=0xffffffff;
    for(let i=0;i<buffer.length;i++)crc=(crc>>>8)^table[(crc^buffer[i])&255];
    return {crc:(crc^0xffffffff)>>>0,size:blob.size,sha256:await hash(blob)};
  }
  function record(fields,name=''){
    const out=new DataView(new ArrayBuffer(fields.reduce((n,[width])=>n+width,0)));
    let i=0;
    for(const [width,value] of fields){
      if(width===4)out.setUint32(i,value,true);else out.setUint16(i,value,true);
      i+=width;
    }
    return new Blob([out,name]);
  }
  function headers(index,info,offset){
    const name=names[index];
    const common=[[2,20],[2,0],[2,0],[2,0],[2,33],[4,info.crc],[4,info.size],[4,info.size],[2,name.length],[2,0]];
    const local=record([[4,0x04034b50],...common],name);
    const central=record([[4,0x02014b50],[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]],name);
    return {local,central};
  }
  function directory(parts,offset){
    const body=new Blob(parts);
    return new Blob([body,record([[4,0x06054b50],[2,0],[2,0],[2,names.length],[2,names.length],[4,body.size],[4,offset],[2,0]])]);
  }
  async function save({blob,preview,title,description}){
    const identity=await stateInfo(blob);
    const source=await fetch('player-offline.html?v=141',{cache:'no-cache',credentials:'omit'});
    if(!source.ok)throw Error('Автономный плеер недоступен. Повторите загрузку.');
    const reader=await source.blob();
    if(!(await reader.slice(0,1024).text()).includes('name="zkwork-reader" content="1"'))throw Error('Не удалось получить автономный плеер.');
    const files=[null,blob,preview,reader],info=[],entries=[];
    for(let i=1;i<files.length;i++){
      if(!files[i]?.size||files[i].size>limits[i])fail();
      info[i]=await inspect(files[i]);
      entries.push({name:names[i],bytes:files[i].size,sha256:info[i].sha256});
    }
    const manifest={format:'ZKWORK1',title:title||'Кадр '+identity.frame+' · N '+identity.rows,
      description:description||'',...identity,files:entries};
    files[0]=new Blob([canonical(manifest)]);
    if(files[0].size>limits[0])fail();
    info[0]=await inspect(files[0]);
    let offset=0;
    const parts=[],dir=[];
    for(let i=0;i<files.length;i++){
      const {local,central}=headers(i,info[i],offset);
      parts.push(local,files[i]);dir.push(central);offset+=local.size+files[i].size;
    }
    const archive=new Blob([...parts,directory(dir,offset)],{type:'application/octet-stream'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(archive);a.download='zerkalius-N'+identity.rows+'-frame-'+identity.frame+'.zkwork';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  async function unpack(archive){
    if(archive.size>limits.reduce((a,b)=>a+b)+1024)fail();
    const dir=[];
    let offset=0,manifest,blob;
    async function check(expected){
      const actual=new Uint8Array(await archive.slice(offset,offset+expected.size).arrayBuffer());
      if(actual.length!==expected.size||new Uint8Array(await expected.arrayBuffer()).some((v,i)=>v!==actual[i]))fail();
    }
    for(let i=0;i<names.length;i++){
      const prefix=new DataView(await archive.slice(offset,offset+30).arrayBuffer());
      if(prefix.byteLength!==30||prefix.getUint32(0,true)!==0x04034b50)fail();
      const size=prefix.getUint32(18,true),start=offset+30+names[i].length;
      if(!size||size>limits[i]||start+size>archive.size)fail();
      const file=archive.slice(start,start+size),info=await inspect(file);
      const {local,central}=headers(i,info,offset);
      await check(local);
      dir.push(central);offset=start+size;
      if(i===0){
        const text=await file.text();
        try{manifest=JSON.parse(text)}catch{fail()}
        if(manifest?.format!=='ZKWORK1'||!Array.isArray(manifest.files)||manifest.files.length!==3||
           typeof manifest.title!=='string'||typeof manifest.description!=='string'||manifest.title.length>160||
           manifest.description.length>4000||text!==canonical(manifest))fail();
      }else{
        const entry=manifest.files[i-1];
        if(entry?.name!==names[i]||entry.bytes!==size||info.sha256!==entry.sha256)fail();
        if(i===1)blob=file;
      }
    }
    const end=directory(dir,offset);
    if(offset+end.size!==archive.size)fail();
    await check(end);
    const identity=await stateInfo(blob);
    for(const key of Object.keys(identity))if(identity[key]!==manifest[key])fail();
    return {blob,manifest};
  }
  window.ZKWork={save,unpack};
})();
