// Portable calculated state. Pixels are previews; the packed cells resume calculation.
export const CHECKPOINT_SCENE = 'sides-xor-1024-1093:1';
export const CHECKPOINT_HEADER_LIMIT = 256 * 1024;
export const CHECKPOINT_FILE_LIMIT = 256 * 1024 * 1024;
const magic = new TextEncoder().encode('ZKFRAME1');
const types = {Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array};
const tick = () => new Promise(resolve => setTimeout(resolve,0));

export async function checkpointHeader(blob) {
  if (!(blob instanceof Blob) || blob.size < 44 || blob.size > CHECKPOINT_FILE_LIMIT) throw Error('Некорректный файл состояния.');
  const prefix = new Uint8Array(await blob.slice(0,12).arrayBuffer());
  if (!magic.every((value,i) => prefix[i] === value)) throw Error('Это не файл рассчитанного кадра Зеркалиуса.');
  const length = new DataView(prefix.buffer).getUint32(8,true);
  if (!length || length > CHECKPOINT_HEADER_LIMIT || 12+length > blob.size) throw Error('Повреждён заголовок кадра.');
  let metadata;
  try { metadata = JSON.parse(await blob.slice(12,12+length).text()); } catch { throw Error('Не удалось прочитать параметры кадра.'); }
  const mode=metadata?.playerMode??"sides",n=metadata?.rows;
  // A five-piece Center checkpoint has the original 2N − 1 columns.
  const narrow=mode==="sidesAll"||(mode==="center"&&metadata.width!==2*n-1);
  const width=mode==="four"?n+1:narrow?3*n/2-1:2*n-1;
  const height=mode==="four"?n+1:mode==="center"?n/2:n-1;
  if (!["sides","sidesAll","sidesPair","pendulum","square","center","four"].includes(mode)||metadata?.version !== 1 || metadata.scene !== CHECKPOINT_SCENE ||
      !/^[a-f0-9]{64}$/.test(metadata.modelId||'') ||
      ![8,16,32,64,128,256,512,1024,2048,4096].includes(metadata.rows) || !Number.isSafeInteger(metadata.frame) || metadata.frame < 0 ||
      !Number.isSafeInteger(metadata.cells) || metadata.cells < 1 || metadata.cells > 256*1024*1024 ||
      metadata.width!==width || metadata.height!==height || metadata.width*metadata.height !== metadata.cells ||
      !Number.isSafeInteger(metadata.payloadBytes) || metadata.payloadBytes < Math.ceil(metadata.cells/4) ||
      metadata.checksum!=='SHA-256' || 12+length+metadata.payloadBytes+32 !== blob.size) throw Error('Несовместимые или повреждённые параметры кадра.');
  return {metadata,offset:12+length};
}

export async function encodeCheckpoint(snapshot,view={}) {
  const bits = snapshot.bits;
  if (Object.prototype.toString.call(bits)!=='[object Int8Array]' || bits.length !== snapshot.width*snapshot.height) throw Error('Нет готового состояния расчёта.');
  const packed = new Uint8Array(Math.ceil(bits.length/4));
  for (let start=0;start<bits.length;start+=1048576) {
    const end=Math.min(bits.length,start+1048576);
    for(let i=start;i<end;i++) {
      const value=bits[i]+1;
      if(value<0||value>2)throw Error('Неизвестное значение клетки.');
      packed[i>>2]|=value<<((i&3)*2);
    }
    await tick();
  }
  const parts=[packed];
  let payloadBytes=packed.byteLength;
  const arrays=[];
  const copy={...snapshot};delete copy.bits;
  const body={...copy,version:1,scene:CHECKPOINT_SCENE,cells:bits.length,created:new Date().toISOString(),view};
  const json=JSON.stringify(body,(_key,value)=>{
    const tag=Object.prototype.toString.call(value);
    if(tag==='[object Set]')return {$set:new Uint32Array(value)};
    if(tag==='[object Map]')return {$map:[...value]};
    if(ArrayBuffer.isView(value)&&tag!=='[object DataView]') {
      if(!types[value.constructor.name])throw Error('Неизвестный тип данных состояния.');
      const bytes=new Uint8Array(value.buffer,value.byteOffset,value.byteLength).slice();
      const id=arrays.length;
      arrays.push({type:value.constructor.name,offset:payloadBytes,length:value.length,bytes:bytes.byteLength});
      parts.push(bytes);payloadBytes+=bytes.byteLength;
      return {$typed:id};
    }
    return value;
  });
  const metadata=JSON.parse(json);
  metadata.arrays=arrays;metadata.payloadBytes=payloadBytes;metadata.checksum='SHA-256';
  metadata.byteOrder=new Uint8Array(new Uint16Array([1]).buffer)[0]===1?'LE':'BE';
  const header=new TextEncoder().encode(JSON.stringify(metadata));
  if(header.length>CHECKPOINT_HEADER_LIMIT||12+header.length+payloadBytes+32>CHECKPOINT_FILE_LIMIT)throw Error('Состояние слишком велико для сохранения.');
  const prefix=new Uint8Array(12);prefix.set(magic);new DataView(prefix.buffer).setUint32(8,header.length,true);
  const bodyBlob=new Blob([prefix,header,...parts]);
  const checksum=await crypto.subtle.digest('SHA-256',await bodyBlob.arrayBuffer());
  return new Blob([bodyBlob,checksum],{type:'application/octet-stream'});
}

export async function decodeCheckpoint(blob) {
  const {metadata,offset}=await checkpointHeader(blob);
  const actual=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.slice(0,blob.size-32).arrayBuffer()));
  const expected=new Uint8Array(await blob.slice(-32).arrayBuffer());
  if(actual.some((value,i)=>value!==expected[i]))throw Error('Файл кадра повреждён: контрольная сумма не совпадает.');
  const packed=new Uint8Array(await blob.slice(offset,offset+Math.ceil(metadata.cells/4)).arrayBuffer());
  const bits=new Int8Array(metadata.cells);
  for(let start=0;start<bits.length;start+=1048576) {
    const end=Math.min(bits.length,start+1048576);
    for(let i=start;i<end;i++) {
      const value=(packed[i>>2]>>((i&3)*2))&3;
      if(value===3)throw Error('Повреждены биты кадра.');
      bits[i]=value-1;
    }
    await tick();
  }
  const arrays=[];
  if(!Array.isArray(metadata.arrays)||metadata.arrays.length>64||!['LE','BE'].includes(metadata.byteOrder))throw Error('Повреждён список массивов.');
  const order=new Uint8Array(new Uint16Array([1]).buffer)[0]===1?'LE':'BE';
  let end=Math.ceil(metadata.cells/4);
  for(const item of metadata.arrays||[]) {
    const Type=types[item.type];
    if(!Type||!Number.isSafeInteger(item.length)||item.length<0||item.bytes!==item.length*Type.BYTES_PER_ELEMENT||item.offset!==end||item.offset+item.bytes>metadata.payloadBytes)throw Error('Повреждены дополнительные данные кадра.');
    const bytes=new Uint8Array(await blob.slice(offset+item.offset,offset+item.offset+item.bytes).arrayBuffer());
    const size=Type.BYTES_PER_ELEMENT;
    if(order!==metadata.byteOrder&&size>1)for(let i=0;i<bytes.length;i+=size)bytes.subarray(i,i+size).reverse();
    arrays.push(new Type(bytes.buffer));end+=item.bytes;
  }
  if(end!==metadata.payloadBytes)throw Error('Неизвестные данные в конце файла.');
  const restored=JSON.parse(JSON.stringify(metadata),(_key,value)=>{
    if(value&&typeof value==='object'&&Object.keys(value).length===1&&Object.hasOwn(value,'$set')) {
      if(!(value.$set instanceof Uint32Array))throw Error('Повреждён набор клеток.');
      return new Set(value.$set);
    }
    if(value&&typeof value==='object'&&Object.keys(value).length===1&&Object.hasOwn(value,'$map'))return new Map(value.$map);
    if(value&&typeof value==='object'&&Object.keys(value).length===1&&Object.hasOwn(value,'$typed')) {
      if(!Number.isInteger(value.$typed)||!arrays[value.$typed])throw Error('Повреждена ссылка на массив.');
      return arrays[value.$typed];
    }
    return value;
  });
  restored.bits=bits;
  return restored;
}
