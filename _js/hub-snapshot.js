/* Самодостаточная ссылка Хаба. В файл попадает тот же адрес, без исполняемого кода. */
window.HubSnapshot=(()=>{
  "use strict";
  const box=document.getElementById("hubSnapshotStatus");
  const input=box.querySelector("input");
  const limit=300000;
  let timer;
  function notify(message,url="") {
    clearTimeout(timer);
    box.querySelector("span").textContent=message;
    box.hidden=false;
    input.hidden=!url;
    input.value=url;
    if (url) { input.focus(); input.select(); }
    else timer=setTimeout(()=>box.hidden=true,4500);
  }
  input.addEventListener("keydown",e=>{if(e.key==="Escape") input.blur();});
  input.addEventListener("blur",()=>box.hidden=true);
  function encode(bytes) {
    let str="";
    for (let i=0;i<bytes.length;i+=32768) str+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return btoa(str).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }
  function bytesOf(data) {
    const bytes=new TextEncoder().encode(JSON.stringify(data));
    if (bytes.length>limit) throw Error("История движения слишком велика для ссылки");
    return bytes;
  }
  async function pack(data) {
    const bytes=bytesOf(data);
    if (!window.CompressionStream || !window.DecompressionStream) return "1u"+encode(bytes);
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
    const packed=new Uint8Array(await new Response(stream).arrayBuffer());
    return packed.length<bytes.length ? "1z"+encode(packed) : "1u"+encode(bytes);
  }
  async function read(hash) {
    const code=hash.slice(5);
    if (code.length>400002 || !/^1[zu][a-zA-Z0-9_-]+$/.test(code)) throw Error();
    const raw=atob(code.slice(2).replace(/-/g,"+").replace(/_/g,"/"));
    let bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
    if (code[1]==="z") {
      const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
      const buffer=new Uint8Array(limit);
      let offset=0;
      for (;;) {
        const {done,value}=await reader.read();
        if (done) break;
        if (offset+value.length>limit) { await reader.cancel(); throw Error(); }
        buffer.set(value,offset);
        offset+=value.length;
      }
      bytes=buffer.subarray(0,offset);
    }
    const {hub,scene,lens}=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
    if (!scene?.hubView || !scene.settings || !Number.isSafeInteger(scene.frame) || scene.frame<0) throw Error();
    return {hub,lens:lens===true,grid:scene.hubView.grid===true,code:encode(bytesOf(scene))};
  }
  async function save(action,getData) {
    try {
      const data=getData(), frame=data.scene.frame*(data.scene.hubView?.side===-1 ? -1 : 1);
      const base=location.protocol==="file:" ? "https://1001100.online/" : location.origin+location.pathname;
      const url=base+"#hub="+await pack(data);
      if (action==="copy") {
        try {
          await navigator.clipboard.writeText(url);
          notify("Ссылка скопирована · кадр "+frame);
        } catch {
          notify("Кадр "+frame+" · скопируйте выделенную ссылку",url);
        }
        return;
      }
      const page=document.implementation.createHTMLDocument("Хаб · кадр "+frame);
      const meta=page.createElement("meta"), link=page.createElement("a");
      meta.httpEquiv="refresh";
      meta.content="0;url="+url;
      page.head.append(meta);
      link.href=url;
      link.textContent="Открыть Хаб с кадра "+frame;
      page.body.append(link);
      const file=new Blob(["\ufeff<!doctype html>",page.documentElement.outerHTML],{type:"text/html;charset=utf-8"});
      const a=document.createElement("a");
      a.href=URL.createObjectURL(file);
      a.download="hub-frame-"+frame+".html";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      notify("Кадр "+frame+" · файл откроет Хаб через интернет");
    } catch (error) {
      notify(error.message || "Не удалось сохранить кадр");
    }
  }
  return {save,read,notify};
})();
