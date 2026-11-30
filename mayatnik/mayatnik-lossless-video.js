/* PNG-in-MOV lossless RGB video writer v0.001. No YUV conversion or lossy encoder.
 * Container layout: https://developer.apple.com/documentation/quicktime-file-format
 * PNG sample description uses the standard four-character code 'png '. */
(function (root) {
  'use strict';
  const TIME_SCALE = 1000000;
  const text = value => new TextEncoder().encode(value);
  const zeros = length => new Uint8Array(length);
  const u16 = value => { const bytes = zeros(2); new DataView(bytes.buffer).setUint16(0,value); return bytes; };
  const u32 = value => { const bytes = zeros(4); new DataView(bytes.buffer).setUint32(0,value); return bytes; };
  const u64 = value => { const bytes = zeros(8); new DataView(bytes.buffer).setBigUint64(0,BigInt(value)); return bytes; };
  function join(parts) {
    const bytes = zeros(parts.reduce((sum,part) => sum+part.byteLength,0));
    let at = 0;
    for (const part of parts) { bytes.set(part,at); at += part.byteLength; }
    return bytes;
  }
  function atom(type,...parts) {
    const length = 8+parts.reduce((sum,part) => sum+part.byteLength,0);
    if (length > 0xffffffff) throw Error('Таблица MOV слишком велика. Сократите диапазон кадров.');
    return join([u32(length),text(type),...parts]);
  }
  const full = (type,version,flags,...parts) => atom(type,u32(version*0x1000000+flags),...parts);
  const matrix = () => join([u32(0x10000),u32(0),u32(0),u32(0),u32(0x10000),u32(0),u32(0),u32(0),u32(0x40000000)]);
  const mdat = length => join([u32(1),text('mdat'),u64(length+16)]);
  function movieMetadata(width,height,samples,duration) {
    const movie = full('mvhd',1,0,u64(0),u64(0),u32(TIME_SCALE),u64(duration),
      u32(0x10000),u16(0x100),zeros(10),matrix(),zeros(24),u32(2));
    const track = full('tkhd',1,7,u64(0),u64(0),u32(1),u32(0),u64(duration),
      zeros(8),u16(0),u16(0),u16(0),u16(0),matrix(),u32(width*65536),u32(height*65536));
    const media = full('mdhd',1,0,u64(0),u64(0),u32(TIME_SCALE),u64(duration),u16(0x55c4),u16(0));
    const handler = full('hdlr',0,0,u32(0),text('vide'),zeros(12),text('Zerkalius PNG\0'));
    const name = zeros(32), label = text('PNG lossless RGB'); name[0] = label.length; name.set(label,1);
    const description = full('stsd',0,0,u32(1),atom('png ',zeros(6),u16(1),
      u16(0),u16(0),u32(0),u32(0),u32(0x200),u16(width),u16(height),
      u32(72*65536),u32(72*65536),u32(0),u16(1),name,u16(32),u16(0xffff)));
    const runs = [];
    for (const sample of samples) {
      const last = runs[runs.length-1];
      if (last && last.duration === sample.duration) last.count++;
      else runs.push({count:1,duration:sample.duration});
    }
    const timing = full('stts',0,0,u32(runs.length),join(runs.map(run => join([u32(run.count),u32(run.duration)]))));
    const chunks = full('stsc',0,0,u32(1),u32(1),u32(1),u32(1));
    const sizes = full('stsz',0,0,u32(0),u32(samples.length),join(samples.map(sample => u32(sample.size))));
    const wide = samples.some(sample => sample.offset > 0xffffffff);
    const offsets = full(wide ? 'co64' : 'stco',0,0,u32(samples.length),join(samples.map(sample => wide ? u64(sample.offset) : u32(sample.offset))));
    const table = atom('stbl',description,timing,chunks,sizes,offsets);
    const data = atom('dinf',full('dref',0,0,u32(1),full('url ',0,1)));
    const info = atom('minf',full('vmhd',0,1,u16(0),zeros(6)),data,table);
    return atom('moov',movie,atom('trak',track,atom('mdia',media,handler,info)));
  }
  function pngFrame(canvas) {
    if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({type:'image/png'});
    return new Promise((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Не удалось сохранить PNG-кадр.')),'image/png'));
  }
  function codec(width,height) {
    if (![width,height].every(value => Number.isSafeInteger(value) && value > 0 && value <= 65535)) {
      throw Error('Размеры PNG/MOV должны быть от 1 до 65 535 пикселей.');
    }
    return {video:'png',extension:'mov',mime:'video/quicktime',lossless:true};
  }
  async function create(canvas,stream) {
    const {width,height} = canvas;
    codec(width,height);
    const header = atom('ftyp',text('qt  '),u32(0),text('qt  '));
    const frames = [], samples = [];
    let position = header.length+16, duration = 0, state = 'open';
    if (stream) await stream.write({type:'write',position:0,data:new Blob([header,mdat(0)])});
    function requireOpen() { if (state !== 'open') throw Error('Сборка MOV уже завершена или отменена.'); }
    return {
      async add(time,seconds) {
        requireOpen();
        if (!Number.isFinite(time) || time < 0 || !Number.isFinite(seconds) || seconds <= 0 ||
            Math.abs(Math.round(time*TIME_SCALE)-duration) > 1) throw Error('Непоследовательное время PNG-кадра.');
        if (canvas.width !== width || canvas.height !== height) throw Error('Размер кадра изменился во время записи.');
        const end = Math.round((time+seconds)*TIME_SCALE), ticks = end-duration;
        if (!Number.isSafeInteger(end) || ticks < 1 || ticks > 0xffffffff || samples.length >= 0xffffffff) {
          throw Error('Длительность или число кадров превышает возможности MOV.');
        }
        const blob = await pngFrame(canvas);
        requireOpen();
        if (blob.type !== 'image/png' || blob.size > 0xffffffff || !Number.isSafeInteger(position+blob.size)) {
          throw Error('Браузер не создал допустимый PNG-кадр.');
        }
        if (stream) await stream.write({type:'write',position,data:blob}); else frames.push(blob);
        samples.push({offset:position,size:blob.size,duration:ticks});
        position += blob.size; duration = end;
      },
      async finish() {
        requireOpen();
        if (!samples.length) throw Error('В записи нет кадров.');
        const metadata = movieMetadata(width,height,samples,duration);
        const dataHeader = mdat(position-header.length-16);
        if (stream) {
          await stream.write({type:'write',position,data:metadata});
          await stream.write({type:'write',position:header.length,data:dataHeader});
          state = 'finished'; samples.length = 0; return;
        }
        const file = new Blob([header,dataHeader,...frames,metadata],{type:'video/quicktime'});
        state = 'finished'; frames.length = samples.length = 0;
        return file;
      },
      async cancel() { state = 'cancelled'; frames.length = samples.length = 0; }
    };
  }
  root.MayatnikLosslessVideo = {codec,create};
})(globalThis);
