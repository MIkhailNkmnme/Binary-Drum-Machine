/* Эксперимент с краской для второго черновика. У пигмента своя память.
   Старшие биты отделяют пустоту и отсутствие краски от чёрного RGB. */
(() => {
  'use strict';
  const ZERO=0x1000000, ONE=0x2000000, P=0x4000000, RGB=0xffffff;
  const painted=v=>!!(v&P), one=v=>!!(v&ONE);
  const pigment=v=>v&(P|RGB);
  const fromHex=s=>P|parseInt(s.slice(5),16)<<16|parseInt(s.slice(3,5),16)<<8|parseInt(s.slice(1,3),16);
  const hex=v=>'#'+[0,8,16].map(k=>((v>>>k)&255).toString(16).padStart(2,'0')).join('');
  const defaults={
    mode:'off', transfer:'one', empty:'strip', pale:'trace', zero:'passive', repeat:'replace',
    zeroOne:'keep', zeroZero:'keep', zeroEmpty:'bare', noInk:'keep', pair:'trace',
    charge:'tip', clock:'row', order:'forward', palette:'layer', mix:'mean',
    a:'#ff0000', b:'#00ff00', c:'#0000ff'
  };
  const menus={
    mode:['Краска', ['off','Выкл.'],['color','Только цвет'],['bits','Менять биты'],['levels','Уровни 1']],
    transfer:['Доноры', ['one','Единицы'],['both','Единицы и цель'],['weighted','1 и 0 (2 к 1)']],
    empty:['1 → ∅', ['strip','Обесцветить'],['keep','Передать'],['fade','Ослабить']],
    pale:['1 + 1т', ['trace','Окрасить 0'],['erase','Снять цвет'],['charge','Зарядить 1']],
    zero:['1 → 0', ['passive','Окрасить 0'],['activate','Зарядить 1'],['rule','По правилу']],
    repeat:['1 → 0p', ['replace','Заменить'],['mix','Смешать'],['lock','Блокировка']],
    zeroOne:['0p → 1', ['keep','Оставить 1'],['kill','Погасить'],['mix','Передать']],
    zeroZero:['0p → 0', ['keep','Сохранить'],['wash','Смыть'],['mix','Смешать']],
    zeroEmpty:['0 → ∅', ['bare','Ноль'],['skip','Пустота'],['carry','Перенос']],
    pair:['Две 1', ['trace','След на 0'],['retain','Бит цели'],['drop','Без цвета']],
    noInk:['Без цвета', ['keep','Сохранить'],['wash','Смыть'],['fade','Ослабить']],
    charge:['Заряд', ['tip','Вершины'],['birth','Рождение 1'],['first','Один раз']],
    clock:['Обновлять', ['row','По строкам'],['frame','По кадрам'],['pass','По ширине']],
    order:['Слои', ['forward','Вход на цель'],['reverse','Цель на вход'],['together','Вместе']],
    palette:['Палитра', ['layer','По слою'],['roles','По ролям'],['phase','По фазе'],['time','По времени']],
    mix:['Смешение', ['mean','Среднее'],['sum','Сумма'],['max','Максимум'],['xor','XOR'],['first','Вход'],['last','Цель']]
  };
  function mix(o,a,b=0,c=0) {
    if (!a) {a=b;b=c;c=0;}
    if (!b) {b=c;c=0;}
    if (!a) return b;
    if (!b || o.mix==='first') return a;
    if (o.mix==='last') return c || b;
    if (o.mix==='xor') return P|((a^b^c)&RGB);
    let out=P;
    for (let k=0;k<=16;k+=8) {
      const x=(a>>k)&255, y=(b>>k)&255, z=(c>>k)&255;
      const value=o.mix==='sum' ? Math.min(255,x+y+z) : o.mix==='max' ? Math.max(x,y,z) :
        Math.round((x+y+z)/(c ? 3 : 2));
      out |= value<<k;
    }
    return out;
  }
  const fade=v=>v ? P|((v&0xfefefe)>>>1) : 0;
  function collision(o,incoming,target,raw,a,b,donor=0) {
    if (!incoming) return target;
    if (!target) {
      if (one(incoming)) return ONE|(o.empty==='strip'?0:o.empty==='fade'?fade(a):a);
      return o.zeroEmpty==='skip'?0:ZERO|(o.zeroEmpty==='carry'?a:0);
    }
    if (!one(incoming)) {
      const option=one(target)?o.zeroOne:o.zeroZero;
      if (a && option==='kill') return ZERO|b;
      if (a && option==='wash') return ZERO;
      if (a && (option==='mix' || o.transfer==='weighted')) {
        return (one(target)?ONE:ZERO)|mix(o,a,b,o.transfer==='weighted' && one(target)?b:0);
      }
      if (donor) return (one(target)?ONE:ZERO)|donor;
      return (one(target)?ONE:ZERO)|(o.noInk==='wash'?0:o.noInk==='fade'?fade(b):b);
    }
    if (one(target)) {
      if (!!a!==!!b) {
        if (o.pale==='erase') return ZERO;
        if (o.pale==='charge') return ONE|(a||b);
      }
      return ZERO|mix(o,a,b);
    }
    if (!a) return ZERO|(o.noInk==='wash'?0:o.noInk==='fade'?fade(b):b);
    if (b && o.repeat==='lock') return ZERO|b;
    const bit=o.zero==='activate' || (o.zero==='rule' && raw===1) ? ONE : ZERO;
    return bit|(b && o.repeat==='mix' ? mix(o,a,b) : a);
  }

  // Сначала объединяются два родителя, затем их вклад встречается
  // с прежней клеткой. Пигмент от погасшей пары действует один раз.
  function contact(o,left,right,target,raw) {
    if (!left && !right) return target;
    const roles=o.palette==='roles', L=one(left), R=one(right);
    const u=painted(left)?(roles?o.red:pigment(left)):0;
    const v=painted(right)?(roles?o.green:pigment(right)):0;
    const b=painted(target)?(roles && one(target)?o.blue:pigment(target)):0;
    if (L && R) {
      if (o.pair==='drop' || !(u||v)) return collision(o,ZERO,target,raw,0,b);
      if (!target) return o.zeroEmpty==='skip'?0:ZERO|(o.zeroEmpty==='carry'?mix(o,u,v):0);
      const retained=one(target) && o.pair==='retain';
      const color=one(target) || o.repeat==='mix' ? mix(o,u,v,b) :
        b && o.repeat==='lock' ? b : mix(o,u,v);
      return (retained?ONE:ZERO)|color;
    }
    let a=L?u:R?v:mix(o,u,v);
    if (o.transfer==='weighted' && (L||R) && (L?v:u)) a=mix(o,a,a,L?v:u);
    if (o.transfer==='both' && one(target) && b && !a && (L||R)) a=b;
    const incoming=(L||R?ONE:ZERO)|a;
    if (o.order==='reverse' && target) return collision(o,target,incoming,raw,b,a);
    if (o.order==='together' && target) {
      const color=mix(o,(L||R||o.transfer==='weighted')?a:0,one(target)||o.transfer==='weighted'?b:0);
      return (raw===1?ONE:ZERO)|(color || b);
    }
    return collision(o,incoming,target,raw,a,b,o.transfer==='both' && one(target)?b:0);
  }

  const palettes={
    classic:['Исходная'],
    bw:['Ч/Б','#000000','#ffffff','#ffffff','#000000'],
    gray:['Серые','#202020','#454545','#6a6a6a','#909090','#b5b5b5','#dadada','#fafafa'],
    ice:['Лёд','#7ffbff','#3dadf5','#8276fb','#b7dafa','#43cfbc','#4678dc'],
    fire:['Огонь','#fff29b','#ffc04b','#ff8333','#ec4641','#b72466','#ff9383'],
    rainbow:['Радуга','#ff5252','#ff9c34','#ffe14d','#54da76','#49d7ec','#527dff','#be76f4']
  };
  // Inclusive intervals also cover levels that have not yet appeared on screen.
  const lastLevel=0xffffffff;
  const bitAt=(n,depth)=>(n >>> (depth-1)) & 1;
  function mergeRanges(list) {
    const result=[];
    for (const [a,b] of list.sort((x,y)=>x[0]-y[0])) {
      const last=result.at(-1);
      if (last && last[1]+1>=a) last[1]=Math.max(last[1],b);
      else result.push([a,b]);
    }
    return result;
  }
  // Stored palettes use inclusive hidden intervals. The grid edits their
  // complement, including future levels, without enumerating the 32-bit axis.
  function complementRanges(ranges) {
    const result=[];
    let start=0;
    for (const [lo,hi] of ranges) {
      if (start<lo) result.push([start,lo-1]);
      start=hi+1;
    }
    if (start<=lastLevel) result.push([start,lastLevel]);
    return result;
  }
  // Two adjacent entries per group, indexed by the displayed bit.
  const ageKeys=['freshZero','freshOne','oldZero','oldOne'];
  function colorSettings(saved) {
    const ranges=Array.isArray(saved?.hiddenLevels) ? saved.hiddenLevels : [];
    const hiddenLevels=mergeRanges(ranges.filter(r=>Array.isArray(r) && r.length===2 &&
      r.every(Number.isInteger) && r[0]>=0 && r[0]<=r[1] && r[1]<=lastLevel));
    const validPalette=key=>key==='gradient' || Object.hasOwn(palettes,key);
    const levelPalette=validPalette(saved?.levelPalette) ? saved.levelPalette : 'classic';
    // Older presets used the ones' settings for both palettes.
    const readDepth=value=>Number.isInteger(value) && value>=1 && value<=32 ? value : 2;
    const nestedParity=saved?.nestedParity===true, parityDepth=readDepth(saved?.parityDepth);
    const zeroNestedParity=(saved?.zeroNestedParity ?? nestedParity)===true;
    const zeroParityDepth=readDepth(saved?.zeroParityDepth ?? parityDepth);
    const readColors=values=>Object.fromEntries(Object.entries(values || {}).filter(([n,color])=>
      /^(0|[1-9][0-9]*)$/.test(n) && +n<=lastLevel && typeof color==='string' && /^#[0-9a-f]{6}$/i.test(color)));
    const colors=readColors(saved?.colors);
    // Old presets used one palette and manual swatch for both bits.
    const legacy=saved?.zeroPalette===undefined;
    const zeroPalette=legacy && levelPalette!=='classic' ? levelPalette :
      saved?.zeroPalette==='linked' || validPalette(saved?.zeroPalette) ? saved.zeroPalette : 'solid';
    const zeroColors=legacy ? {...colors} : readColors(saved.zeroColors);
    const zeroColor=typeof saved?.zeroColor==='string' && /^#[0-9a-f]{6}$/i.test(saved.zeroColor) ? saved.zeroColor : '#000000';
    const zeroBrightness=Number.isInteger(saved?.zeroBrightness) && saved.zeroBrightness>=1 && saved.zeroBrightness<=99
      ? saved.zeroBrightness : 50;
    const fresh=saved?.fresh===true, old=saved?.old===true;
    const ageOnly=(fresh || old) && saved?.ageOnly===true;
    const ageRule=saved?.ageRule==='incoming'?'incoming':'flip';
    const steadyOpacity=Number.isInteger(saved?.steadyOpacity) && saved.steadyOpacity>=0 && saved.steadyOpacity<=100 ? saved.steadyOpacity : 100;
    const freshColor=/^#[0-9a-f]{6}$/i.test(saved?.freshColor)?saved.freshColor:'#ffbd47';
    const oldColor=/^#[0-9a-f]{6}$/i.test(saved?.oldColor)?saved.oldColor:'#38d8ff';
    const ageSettings={};
    for (const key of ageKeys) {
      const color=saved?.[key+'Color'], palette=saved?.[key+'Palette'];
      const fallback=key.startsWith('old') ? oldColor : freshColor;
      ageSettings[key+'Color']=/^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
      ageSettings[key+'Palette']=Object.hasOwn(palettes,palette) ? palette : 'solid';
    }
    const hiddenBits=Number.isInteger(saved?.hiddenBits) ? saved.hiddenBits & 3 : 0;
    const gradients=[0,1].map(bit=>['#000000','#ffffff'].map((fallback,i)=>{
      const color=saved?.gradients?.[bit]?.[i];
      return typeof color==='string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback;
    }));
    const followDepth=[0,1].map(bit=>saved?.followDepth?.[bit]===true);
    const followMinus=[0,1].map(bit=>{
      const offset=saved?.followMinus?.[bit];
      return Number.isInteger(offset) && offset>=0 && offset<=31 ? offset : 1;
    });
    const only=saved?.parityOnly;
    const parityOnly=Number.isInteger(only?.depth) && only.depth>=1 && only.depth<=32 && [0,1].includes(only.side)
      ? {depth:only.depth,side:only.side,fixed:only.fixed===true} : null;
    const rankMix={enabled:saved?.rankMix?.enabled===true,masks:[0,1].map(side=>{
      const mask=saved?.rankMix?.masks?.[side];
      return Number.isInteger(mask) && mask>=0 && mask<=lastLevel ? mask : 0;
    })};
    return {followDepth,followMinus,gradients,parityOnly,rankMix,monochrome:saved?.monochrome===true,scaleSelection:saved?.scaleSelection===true,levelPalette,nestedParity,parityDepth,zeroNestedParity,zeroParityDepth,
      hiddenBits,hiddenLevels,colors,zeroPalette,zeroColor,zeroColors,zeroBrightness,
      fresh,old,ageOnly,ageRule,steadyOpacity,freshColor,oldColor,...ageSettings};
  }

  function settings(saved={}) {
    const o={...defaults};
    for (const [key,menu] of Object.entries(menus)) {
      if (menu.slice(1).some(pair=>pair[0]===saved?.[key])) o[key]=saved[key];
    }
    for (const k of ['a','b','c']) if (/^#[0-9a-f]{6}$/i.test(saved?.[k])) o[k]=saved[k];
    Object.assign(o,colorSettings(saved));
    // The strip panel belongs to the current page, never to a preset.
    o.parityStrip=false;
    o.red=fromHex(o.a); o.green=fromHex(o.b); o.blue=fromHex(o.c);
    return o;
  }

  // Index zero is a written zero without any incoming ones, never an empty cell.
  const levelPalette=['#000000','#ffffff','#f3b639','#3478ff','#ef5975','#3bd4bb','#ae80ff','#e8ec57','#ff8941'];
  function autoColor(n) {
    if (n<levelPalette.length) return levelPalette[n];
    const h=(137*n)%360;
    return '#'+[0,8,4].map(offset=>{
      const k=(offset+h/30)%12;
      const value=150-94*Math.max(-1,Math.min(k-3,9-k,1));
      return Math.round(value).toString(16).padStart(2,'0');
    }).join('');
  }

  function create({storage='zerk.romb2.ink.v1',levelsOnly=false}={}) {
    let o=settings(), branch=0, at=0, drew=false, refreshControls;
    if (storage) try {
      const saved=JSON.parse(localStorage.getItem(storage));
      o=settings(saved);
      // Import the old preview checkmarks once, keeping their absolute ranks.
      if (!saved?.rankMix) {
        const previous=JSON.parse(localStorage.getItem(storage+'.strip'));
        if (Array.isArray(previous?.keys)) for (const key of previous.keys) {
          if (!Number.isInteger(key) || key<2 || key>65) continue;
          const masks=o.rankMix.masks, side=key&1;
          masks[side]=(masks[side] | 1<<((key>>1)-1))>>>0;
        }
      }
    } catch {}
    // Older drafts could leave level colouring active behind a closed palette.
    if (storage && !levelsOnly) try {
      if (localStorage.getItem(storage+'.folded')==='1') {
        if (o.mode==='levels') {
          o.mode='off';
          localStorage.setItem(storage,JSON.stringify(o));
        }
        localStorage.removeItem(storage+'.folded');
      }
    } catch {}
    if (levelsOnly && o.mode!=='levels') o.mode='off';
    const levelInks=new Map();
    let table, paintTable, current, exportJob, historyJob, rememberLevel;
    let tableOpen=()=>false, needsDepths=()=>false, refreshDepths, strip, previewGrid=false;
    const grayShades=new Map(), limits=[1,1];
    let five=false, stripStep=null, stripActive=false;
    const firstPart={side:1,depth:1};
    // Closing the strip hides controls only. Keep the effective filter on the
    // live field without replacing the user's saved ranges or queue.
    let heldView=null;
    const soloLevel=()=>heldView ? heldView.level : stripStep?.level;
    const mixing=()=>heldView ? heldView.mix : stripActive && !stripStep && o.rankMix.enabled;
    const monochrome=()=>o.mode==='levels' && o.monochrome && (heldView ? heldView.mono : !stripStep && !mixing());
    const singlePart=()=>heldView ? heldView.part : stripStep ? (stripStep.depth ? stripStep : null) :
      mixing() || monochrome() ? null : o.parityOnly || (stripActive && !o.scaleSelection ? firstPart : null);
    const recent=new Map();
    function stopHistory() {
      historyJob?.abort();
      historyJob=null;
    }
    function clearHistory() {
      exportJob?.abort();
      stopHistory();
      recent.clear();
      current=null;
      limits.fill(1);
      strip?.clear();
      grayShades.clear();
      levelInks.clear();
    }
    function countLevels(sources,trackBits=false) {
      const bins=new Map();
      for (const source of sources) {
        if (!source?.ink) continue;
        const {ink,val}=source;
        for (let i=0;i<val.length;i++) {
          if (val[i]<0) continue;
          const n=ink[i];
          let counts=bins.get(n);
          if (!counts) bins.set(n,counts=[0,0]);
          counts[val[i]]++;
          // Four combinations of flip/incoming flags for each bit. Keep CSV counts unchanged.
          if (trackBits) counts.flags|=1<<((val[i]<<2)|(source.inkInput?.[i]&3));
        }
      }
      return bins;
    }
    const grouped=key=>key==='gray' || key==='gradient';
    const usesGrayGroups=()=>o.levelPalette==='gradient' || o.zeroPalette==='gradient' ||
      (o.nestedParity && o.levelPalette==='gray') || (o.zeroNestedParity && o.zeroPalette==='gray');
    function ramp(bit,key,rank) {
      const [start,end]=key==='gradient' ? o.gradients[bit] : ['#000000','#ffffff'];
      if (!rank || !rank[0]) return start;
      const [index,last]=rank;
      if (index===last) return end;
      // Keep the exact rank fraction until the final 8-bit display channels.
      return '#'+[1,3,5].map(pos=>{
        const a=parseInt(start.slice(pos,pos+2),16), b=parseInt(end.slice(pos,pos+2),16);
        return Math.round((a*(last-index)+b*index)/last).toString(16).padStart(2,'0');
      }).join('');
    }
    function shadesAtDepth(depth) {
      // Split on the low bits. Only allocate groups present in this frame.
      const stride=2**depth, groups=new Map(), shades=new Map();
      for (const n of current.bins.keys()) {
        const key=n%stride;
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(n);
      }
      for (const group of groups.values()) {
        group.sort((a,b)=>a-b);
        const last=Math.max(1,group.length-1);
        group.forEach((n,i)=>shades.set(n,[i,last]));
      }
      return shades;
    }
    // Stop once all subsequent depths give the same colour as the first rank.
    // A gap between occupied levels can make two intermediate depths look identical.
    function depthLimit(bit,palette) {
      if (!current) return 1;
      const colors=bit ? o.colors : o.zeroColors;
      const linked=bit && o.zeroPalette==='linked';
      let mask=0;
      for (let flags=0;flags<4;flags++) {
        const fresh=!!(flags & (o.ageRule==='incoming'?2:1));
        if (!hiddenByStep(fresh) && !(fresh ? o.fresh : o.old)) mask|=1<<flags;
      }
      const targets=new Map();
      let highest=0;
      for (const [n,counts] of current.bins) {
        if (colors[n] || levelHidden(n)) continue;
        const direct=counts.flags & (mask<<(bit*4));
        if (!direct && !(linked && (counts.flags & mask))) continue;
        highest=Math.max(highest,n);
        if (grouped(palette)) targets.set(n,!!direct);
      }
      const bits=32-Math.clz32(highest);
      if (!grouped(palette)) return Math.min(32,bits+1);
      // At depth bits every target is already first in its group. Check lower
      // depths against the same shades as the field, including linked zeros.
      const first=ramp(bit,palette,null);
      const indirect=linked && zeroAt(0,first);
      for (let d=bits-1;d>=1;d--) {
        const shades=grayShades.get(d) ?? shadesAtDepth(d);
        for (const [n,direct] of targets) {
          const shade=ramp(bit,palette,shades.get(n));
          if (direct ? shade!==first : zeroAt(n,shade)!==indirect) return d+1;
        }
      }
      return 1;
    }
    // The parity filter and tracking are independent of the colour ramp.
    function following(bit) {
      return !previewGrid && o.followDepth[bit] && (bit ? o.nestedParity : o.zeroNestedParity);
    }
    function selectedDepth(bit) {
      // Retain the requested offset even when a small frame clamps the result to 1.
      if (following(bit)) return Math.max(1,limits[bit]-o.followMinus[bit]);
      return bit ? o.parityDepth : o.zeroParityDepth;
    }
    function preparePalettes() {
      // Derive both limits from the new frame before producing any colour or label.
      grayShades.clear();
      for (const bit of [0,1]) {
        const key=bit ? o.levelPalette : o.zeroPalette;
        const before=selectedDepth(bit);
        limits[bit]=depthLimit(bit,key);
        const depth=selectedDepth(bit);
        if (depth!==before) levelInks.clear();
        const part=o.parityOnly;
        if (current && following(bit) && part?.side===bit && !part.fixed && part.depth!==depth)
          o.parityOnly={side:bit,depth};
      }
      if (!current || !usesGrayGroups()) return;
      for (const [key,depth] of [[o.levelPalette,o.nestedParity?selectedDepth(1):0],
          [o.zeroPalette,o.zeroNestedParity?selectedDepth(0):0]]) {
        if ((key==='gradient' || (key==='gray' && depth)) && !grayShades.has(depth))
          grayShades.set(depth,shadesAtDepth(depth));
      }
      levelInks.clear();
    }
    function updateTable(sources,kind,number,revision) {
      const open=tableOpen(), tracking=following(0) || following(1);
      const showStrip=strip?.isOpen();
      if (showStrip && o.mode==='levels') strip.queue?.frame(kind,number,revision);
      if (o.mode!=='levels' || (!tracking && !open && !showStrip && !usesGrayGroups() && !needsDepths())) return;
      // Keep references to the displayed field so a paused frame is ready on open.
      const fields=strip ? sources.filter(f=>f?.ink && f.val && f.W>0 && f.H>0) : [];
      if (current && current.kind===kind && current.number===number && current.revision===revision &&
          current.sources.length===fields.length && fields.every((f,i)=>f===current.sources[i])) return;
      exportJob?.abort();
      if (current && (current.kind!==kind || current.number===number)) recent.clear();
      current={kind,number,revision,sources:fields,bins:countLevels(sources,!!refreshDepths || tracking)};
      preparePalettes();
      if (open) paintTable();
      else refreshDepths?.();
    }
    function paletteColor(key,n) {
      const palette=palettes[key];
      return key==='classic' ? autoColor(n) : palette[1+n%(palette.length-1)];
    }
    function baseColor(key,n,depth,bit) {
      if (depth && key==='bw') return bitAt(n,depth) ? '#ffffff' : '#000000';
      if (key==='gradient' || (depth && key==='gray')) return ramp(bit,key,grayShades.get(depth || 0)?.get(n));
      return paletteColor(key,n);
    }
    function colorAt(n) {
      return o.colors[n] ?? baseColor(o.levelPalette,n,o.nestedParity && selectedDepth(1),1);
    }
    function zeroAt(n,oneColor) {
      if (o.zeroPalette==='linked') {
        return oneColor.replace(/[0-9a-f]{2}/gi,part=>
          Math.round(parseInt(part,16)*o.zeroBrightness/100).toString(16).padStart(2,'0'));
      }
      return o.zeroColors[n] ?? (o.zeroPalette==='solid' ? o.zeroColor :
        baseColor(o.zeroPalette,n,o.zeroNestedParity && selectedDepth(0),0));
    }
    function levelHidden(n) {
      // Masks are sorted, disjoint inclusive ranges, even for sparse selections.
      const ranges=o.hiddenLevels;
      let left=0, right=ranges.length;
      while (left<right) {
        const mid=(left+right)>>>1;
        if (ranges[mid][1]<n) left=mid+1;
        else right=mid;
      }
      return left<ranges.length && ranges[left][0]<=n;
    }
    function levelWord(n,bit=1,force=false) {
      // A solo level can be hidden in the manual palette. Keep its temporary
      // colour separate from the normal cache used by all the thumbnails.
      const key=force ? -1-n : n;
      let pair=levelInks.get(key);
      if (!pair) {
        const hidden=!force && levelHidden(n);
        const oneColor=colorAt(n);
        const colors=[zeroAt(n,oneColor),oneColor];
        for (const key of ageKeys) {
          const palette=o[key+'Palette'];
          colors.push(palette==='solid' ? o[key+'Color'] : paletteColor(palette,n));
        }
        pair=colors.map(value=>hidden ? 0 : (0xff000000|fromHex(value))>>>0);
        levelInks.set(key,pair);
      }
      return pair[bit];
    }
    function withoutRange(ranges,a,b) {
      return ranges.flatMap(([lo,hi])=>{
        if (lo>b || hi<a) return [[lo,hi]];
        const parts=[];
        if (lo<a) parts.push([lo,a-1]);
        if (b<hi) parts.push([b+1,hi]);
        return parts;
      });
    }
    function visibleRange(a,b,show) {
      o.hiddenLevels=show ? withoutRange(o.hiddenLevels,a,b) : mergeRanges([...o.hiddenLevels,[a,b]]);
      levelInks.clear();
    }
    // Keep both last-step flags in the checkpoint's spare ink plane.
    // A new cell can receive a one, but it has no previous bit to flip.
    function changeFlags(old,bit,incoming) {
      return bit<0 ? 0 : Number(old>=0 && old!==bit) | (incoming ? 2 : 0);
    }
    function finishLevels({val,ink,inkInput}) {
      for (let i=0;i<val.length;i++) {
        const before=inkInput[i];
        inkInput[i]=changeFlags((before&3)-1,val[i],ink[i]>(before>>>2));
      }
    }
    function changed(f,k) {
      const mask=o.ageRule==='incoming'?2:1;
      return !!(f.inkInput?.[k]&mask);
    }
    // Visibility applies to the final bit, independently of level numbers and colours.
    function hidesBit(bit) {
      return !monochrome() && paletteHidesBit(bit);
    }
    function paletteHidesBit(bit) {
      return o.mode==='levels' && bit>=0 && !!(o.hiddenBits & (1<<bit));
    }
    function outsideParity(n) {
      const level=soloLevel();
      if (level!==undefined) return n!==level;
      if (mixing()) {
        // Each source cell is included once if any selected bit matches.
        const masks=o.rankMix.masks;
        return ((~n & masks[0]) | (n & masks[1]))===0;
      }
      const only=singlePart();
      return only && bitAt(n,only.depth)!==only.side;
    }
    function originalInk(f,k,force=false) {
      if (paletteHidesBit(f.val[k])) return 0;
      const v=f.ink[k];
      const isNew=changed(f,k);
      if (hiddenByStep(isNew)) return 0;
      const offset=isNew && o.fresh ? 2 : !isNew && o.old ? 4 : 0;
      const ink=levelWord(v,offset+f.val[k],force);
      if (!ink || isNew || o.steadyOpacity===100) return ink;
      return ((ink&0xffffff)|(Math.round(o.steadyOpacity*255/100)<<24))>>>0;
    }
    function hiddenByStep(isNew) {
      return (!isNew && !o.steadyOpacity) || (o.ageOnly && !(isNew?o.fresh:o.old));
    }
    function seedLevels(f) {
      for (let i=0;i<f.val.length;i++) f.ink[i]=Number(f.val[i]===1);
    }
    function reset(f) {
      f.ink=o.mode==='off'?null:new Uint32Array(f.val.length);
      f.inkInput=o.mode==='levels'?new Uint32Array(f.val.length):null;
    }
    function restore(f,saved,w,h,copy) {
      reset(f);
      if (!f.ink || !saved?.ink) return;
      copy(saved.ink,w,h,{W:f.W,H:f.H,val:f.ink});
      if (saved.inkInput) {
        f.inkInput??=new Uint32Array(f.val.length);
        copy(saved.inkInput,w,h,{W:f.W,H:f.H,val:f.inkInput});
      }
    }
    function begin(f,t) {
      at=t; branch=0; drew=false;
      if (!f.ink) reset(f);
      if (o.mode==='levels') {
        // Save the original bit and level until all passes of this step finish.
        const {inkInput,ink,val}=f;
        for (let i=0;i<val.length;i++) inkInput[i]=(ink[i]<<2)+(val[i]+1);
        return;
      }
      if (o.clock==='frame' || (o.clock==='pass' && (!f.inkInput || t%f.W===0))) f.inkInput=f.ink.slice();
    }
    function tint(x,y) {
      const i=o.palette==='phase'?((x&1)+2*(y&1)) : o.palette==='time'?at : o.palette==='layer'?branch:0;
      return i===3 && o.palette==='phase'?mix(o,o.red,o.green,o.blue) : i%3===0?o.red:i%3===1?o.green:o.blue;
    }
    function apply(f,k,l,r,tip,x,y) {
      const bit=f.val[k], old=f.ink[k];
      if (bit<0) { f.ink[k]=0; return; }
      let next;
      if (tip) {
        const emit=o.charge==='tip'||(o.charge==='first' && at===0)||o.charge==='birth';
        next=ONE|(emit?tint(x,y):pigment(old));
      } else {
        next=contact(o,l,r,old,bit);
        if (!l && !r && !old) next=bit?ONE:ZERO;
        if (o.charge==='birth' && bit===1 && !one(old)) next=ONE|tint(x,y);
      }
      f.ink[k]=next;
      if (o.mode==='bits') f.val[k]=!next?-1:one(next)?1:0;
    }
    function pass(f,g) {
      if (!f.ink) reset(f);
      const {W,H}=f, {depth:d,rows,upper,lower,top,bottom,corner,up,side,band,mapX,mapY}=g;
      const input=f.inkInput || f.ink;
      const address=(x,y)=>{
        if (x<0 || x>=W) { if (!mapX) return -1; x=mapX(x); }
        if (y<0 || y>=H) { if (!mapY) return -1; y=mapY(y); }
        return y*W+x;
      };
      const read=(x,y)=>input[address(x,y)] || 0;
      const across=!band && (corner===1 || corner===2);
      if (across) {
        const sign=corner===1?-1:1;
        for (let distance=0;distance<2*d-1;distance++) {
          const offset=sign*(distance-d+1);
          if ((side==='left' && offset>0)||(side==='right' && offset<0)) continue;
          const radius=d-1-Math.abs(offset);
          for (let r=d-1-radius;r<=Math.min(rows-1,d-1+radius);r+=2) {
            const x=(r<d?upper:lower)+offset,y=(r<d?top:bottom)+r,k=address(x,y);
            if (k>=0 && !g.skipped?.[k]) apply(f,k,read(x-sign,y-1),read(x-sign,y+1),distance===0,x,y);
          }
        }
      } else {
        let previousCenter=0,previousY=0;
        for (let step=0;step<(g.oneTip?d:rows);step++) {
          const r=up ? rows-1-step:step;
          const center=r<d?upper:lower, y=(r<d?top:bottom)+r;
          const bounds=band?.(r), radius=bounds?bounds.span:r<d?r:rows-1-r;
          const same=step && previousY===y && input===f.ink;
          const row=same?input.slice(y*W,(y+1)*W):null;
          for (let off=-radius;off<=radius;off+=2) {
            if (bounds && Math.abs(off)<bounds.gap) continue;
            if ((side==='left' && off>0)||(side==='right' && off<0)) continue;
            const x=center+off,k=address(x,y);
            if (k<0 || g.skipped?.[k]) continue;
            const seed=bounds ? Math.abs(off)===bounds.distance : step===0;
            const parent=previousCenter+off;
            const duplicate=rows===2*d && step===d;
            const left=parent-(duplicate?0:1);
            const l=!step?0:row?row[left]||0:read(left,previousY);
            const right=!step||duplicate?0:row?row[parent+1]||0:read(parent+1,previousY);
            apply(f,k,l,right,seed,x,y);
          }
          previousCenter=center; previousY=y;
        }
      }
      branch++;
      drew=true;
    }
    // У готовых сборок нет единого маршрута вершин. Применяем контакты
    // к их фактическим занятым клеткам сверху вниз.
    function finish(f) {
      if (drew || o.mode==='levels') return;
      if (!f.ink) reset(f);
      const {W,val}=f,input=f.inkInput||f.ink;
      for (let k=0;k<val.length;k++) {
        if (val[k]<0) { f.ink[k]=0; continue; }
        const x=k%W, y=Math.floor(k/W);
        const l=y && x ? input[k-W-1]:0, r=y && x+1<W?input[k-W+1]:0;
        apply(f,k,l,r,!l && !r && val[k]===1,x,y);
      }
    }
    function join(f,before,first,zeroPairEmpty=false) {
      for (let k=0;k<first.length;k++) {
        if (zeroPairEmpty && f.val[k]<0) { f.ink[k]=0; continue; }
        if (first[k]===before[k]) continue;
        const second=f.ink[k];
        if (second===before[k]) f.ink[k]=first[k];
        else f.ink[k]=contact(o,second,0,first[k],f.val[k]);
        if (o.mode==='bits') f.val[k]=!f.ink[k]?-1:one(f.ink[k])?1:0;
      }
    }


    // Аниматрица берёт один вход из соседней строки. Состояние хранится
    // у своего блока и проходит тот же маршрут, что и значения битов.
    function waveStep(block, prior, rewind, pass, up, wrap, index, preview=false) {
      const source=block.source, {W,H}=source, size=W*H;
      const seed=block.seed.ink;
      const previous=prior?.ink;
      const opt=o;
      const current=source.ink=preview && previous ? previous.slice() : new Uint32Array(size);
      if (opt.mode==='levels') {
        const before=prior?.inkInput;
        const age=source.inkInput=preview && before ? before.slice() : new Uint32Array(size);
        return (i,input,old,bit)=>{
          current[i]=rewind ? seed?.[i] ?? Number(bit===1) : (previous?.[i] ?? 0)+Number(input===1);
          age[i]=rewind ? 0 : changeFlags(old,bit,input===1);
          return bit;
        };
      }
      const offset=up ? W : -W;
      // При открытой границе первый проход не получает вход с обратного края.
      const held=opt.clock==='pass' && !rewind ?
        ((pass-1)%W===0 ? previous : prior?.inkInput ?? previous) : null;
      source.inkInput=held;
      const zero=ZERO, unit=ONE;
      const layerColor=index%3===0 ? opt.red : index%3===1 ? opt.green : opt.blue;
      const timeColor=pass%3===0 ? opt.red : pass%3===1 ? opt.green : opt.blue;
      function paint(i) {
        if (opt.palette==='layer') return layerColor;
        if (opt.palette==='time') return timeColor;
        if (opt.palette==='roles') return up ? opt.green : opt.red;
        const phase=(i%W&1)+2*(Math.floor(i/W)&1);
        return phase===0?opt.red:phase===1?opt.green:phase===2?opt.blue:mix(opt,opt.red,opt.green,opt.blue);
      }
      if (rewind) return (i,input,old,bit)=>{
        if (bit<0) return bit;
        const original=seed?.[i] || 0;
        current[i]=original && block.seed.val[i]===bit ? original :
          (bit===1?unit:zero)|(pigment(original) || (bit===1 && opt.charge==='birth'?paint(i):0));
        return bit;
      };
      return (i,input,old,bit)=>{
        const target=old<0?0:previous?.[i] || (old===1?unit:zero);
        let state=target;
        let p=i+offset;
        const edge=p<0 || p>=size;
        if (edge && wrap) p+=p<0?size:-size;
        if (input>=0 && (!edge || wrap)) {
          const donors=held || (opt.clock==='frame' || edge ? previous : current);
          const priorState=donors?.[p] || 0;
          const moving=priorState || (input===1 ? unit : zero);
          state=up ? contact(opt,0,moving,target,bit) : contact(opt,moving,0,target,bit);
        }
        if (opt.charge==='birth' && bit===1 && old!==1) state=unit|paint(i);
        if (opt.charge==='tip' && input<0 && bit===1 && !painted(state)) state=unit|paint(i);
        if (opt.mode==='bits') bit=!state ? -1 : one(state)?1:0;
        current[i]=bit<0 ? 0 : state;
        return bit;
      };
    }

    function mount(anchor,change,levels,replayLevels,tableButton,bindWindowTab,dockTabPanel,grid=null,redraw,traceFieldOutline) {
      previewGrid=!!grid;
      const gridItems=[];
      const el=(tag,attrs={})=>Object.assign(document.createElement(tag),attrs);
      const box=el('div',{id:'romb-ink-lab',className:'romb-control-group'});
      box.dataset.rombGroup='pigment';
      box.setAttribute('role','group'); box.setAttribute('aria-label','Краска');
      const heading=el('div',{className:'romb-group-title',textContent:'Краска'});
      heading.dataset.icon='◒';
      const css=el('style',{textContent:`
        #romb-paint-group[inert]{opacity:.38;filter:grayscale(.75)}
        #romb-ink-lab{--ink-edge:#67dedb}
        #romb-ink-lab #romb-ink-reset{height:24px;min-height:24px;max-height:24px;flex:none}
        #romb-ink-lab .ink-list{display:flex;flex-direction:column;gap:2px;width:120px}
        #romb-ink-lab .ink-list[hidden]{display:none}
        #romb-ink-lab .ink-select{box-sizing:border-box;position:relative;display:flex;align-items:center;width:120px;height:24px;min-height:24px;background:#1b2430;color:#e3eff5;clip-path:polygon(10px 0,110px 0,120px 50%,110px 100%,10px 100%,0 50%);font:11px/1.1 "Segoe UI",sans-serif;user-select:none}
        #romb-ink-lab .ink-select:focus-within,#romb-ink-lab .ink-select:hover{background:var(--ink-edge)}
        #romb-ink-lab .ink-select span{position:absolute;display:flex;align-items:center;justify-content:space-between;gap:2px;inset:1px;padding:0 9px;background:#1b2430;clip-path:inherit;pointer-events:none}
        #romb-ink-lab .ink-select b{font-weight:400;white-space:nowrap;color:#92dbeb}
        #romb-ink-lab .ink-select i{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-style:normal;color:#ffdc8a}
        #romb-ink-lab .ink-select select{appearance:auto;display:block;opacity:0;position:absolute;inset:0;width:120px;height:24px;cursor:pointer;font:14px "Segoe UI",sans-serif;color:#e3eff5;background:#16202c}
        #romb-ink-lab .ink-trio{display:flex;gap:2px;height:24px}
        #romb-ink-lab .ink-trio>*{flex:1;min-width:0;width:38px;height:24px;cursor:pointer;border:0;padding:0;background:#1b2430;color:white;font:12px monospace}
        #romb-ink-lab .ink-result{display:block;width:120px;text-align:center;font:12px/24px monospace;height:24px;background:#101824;color:#eee}
      `});
      document.head.append(css);
      box.append(heading);
      const list=el('div',{className:'ink-list'}), body=el('div',{className:'ink-list'});
      const elements={}, sample=[2,0,3];
      const compact={'Только цвет':'Цвет','Менять биты':'Биты','Единицы и цель':'1 + цель',
        '1 и 0 (2 к 1)':'1×2 + 0','Единицы':'1','Обесцветить':'1т','Передать':'Цвет',
        'Окрасить 0':'0p','Снять цвет':'∅ RGB','Зарядить 1':'1 RGB','По правилу':'Бит',
        'Сохранить':'Хран.','Оставить 1':'1','Блокировка':'Запрет','Перенос':'Цвет',
        'След на 0':'0p','Без цвета':'∅ RGB','Рождение 1':'Все 1','Вершины':'Все',
        'Обновлять':'Такт','По строкам':'Строка','По кадрам':'Кадр','По ширине':'Проход',
        'Вход на цель':'Вход ↓','Цель на вход':'Цель ↑','Вместе':'Вместе',
        'По времени':'Время','По ролям':'Роли','По фазе':'Фаза','По слою':'Слой',
        'Палитра':'RGB','Смешение':'Смесь','Максимум':'Max','Один раз':'Старт','Доноры':'Донор'};
      const short=s=>window.HubButtonText?.plain ? s : window.HubButtonText?.shortCaption(compact[s]||s)??(compact[s]||s);
      const states=['∅','1т','1','0','0p'];
      const demo=el('div',{className:'ink-trio'}), result=el('output',{id:'romb-ink-output',className:'ink-result'});
      function preview() {
        const bits=sample.map((n,i)=>{
          const color=[o.red,o.green,o.blue][i];
          const item=demo.children[i];
          item.textContent=states[n];
          item.style.color=(n===2 || n===4)?hex(color):'#d6ebf5';
          return [0,ONE,ONE|color,ZERO,ZERO|color][n];
        });
        const [l,r,t]=bits, raw=Number(one(l))^Number(one(r))^Number(one(t));
        const v=contact(o,l,r,t,raw);
        const name=!v?'∅':one(v)?painted(v)?'1':'1т':painted(v)?'0p':'0';
        result.textContent='→ '+name+(painted(v)?' '+hex(v):'');
        result.style.color=painted(v)?hex(v):'#e0ebef';
        result.style.background=painted(v) && ((v&255)+((v>>8)&255)*2+((v>>16)&255))<280?'#e7f2f5':'#101824';
        result.title='Проба контакта. Два входа слева, принимающая клетка справа. Цифра на поле при раздельной краске определяется построением.';
      }
      function update(next) {
        const prior=o.mode;
        heldView=null;
        o=settings(next);
        if (!levelsOnly && prior!=='levels' && o.mode==='levels') previousMode=prior;
        levelInks.clear();
        try { localStorage.setItem(storage,JSON.stringify(o)); } catch {}
        render();
        if (prior!=='off' || o.mode!=='off') change();
      }
      for (const [key,[label,...choices]] of Object.entries(menus)) {
        const wrap=el('label',{className:'ink-select'}), face=el('span');
        const select=el('select',{id:'romb-ink-'+key});
        select.setAttribute('aria-label',label);
        for (const [val,text] of choices) select.add(new Option(text,val));
        select.onchange=()=>update({...o,[key]:select.value});
        face.append(el('b',{textContent:short(label)}),el('i'));
        wrap.append(face,select);
        (key==='mode'?list:body).append(wrap);
        elements[key]=select;
      }
      const colors=el('div',{className:'ink-trio'});
      for (const [i,key] of ['a','b','c'].entries()) {
        const input=el('input',{id:'romb-ink-'+key,type:'color',title:['A · левый вход','B · правый вход','C · принимающая клетка'][i]});
        input.setAttribute('aria-label',input.title);
        input.onchange=()=>update({...o,[key]:input.value});
        elements[key]=input;
        colors.append(input);
        const b=el('button',{type:'button',title:input.title+' · сменить состояние'});
        b.setAttribute('aria-label',b.title);
        b.onclick=()=>{sample[i]=(sample[i]+1)%states.length;preview();};
        demo.append(b);
      }
      const resetBtn=el('button',{id:'romb-ink-reset',className:'gz-hx',type:'button',title:'Сбросить только экспериментальную краску и выключить её'});
      resetBtn.append(el('span',{className:'gz-nm',textContent:short('Сброс краски')}));
      resetBtn.onclick=()=>update(defaults);
      body.append(colors,demo,result,resetBtn);
      list.append(body); box.append(list);
      function render() {
        for (const [key,s] of Object.entries(elements)) {
          s.value=o[key];
          if (s.tagName!=='SELECT') continue;
          const value=s.selectedOptions[0].text;
          s.parentNode.querySelector('i').textContent=short(value);
          s.title=s.parentNode.title=menus[key][0]+' · '+value;
          s.setAttribute('aria-description',value);
        }
        const enabled=o.mode==='levels';
        anchor.inert=enabled;
        body.hidden=o.mode==='off' || enabled;
        levels.setAttribute('aria-pressed',String(enabled));
        if (levelGroups) {
          stripButton.hidden=!enabled;
          levels.toggleAttribute('data-level-pair',enabled && !!grid);
          const opening=enabled && levelGroups.hidden;
          levelGroups.hidden=!enabled;
          if (!enabled) closePresetMenu?.();
          for (const group of gridItems) group.hidden=!enabled;
          if (enabled) {
            if (opening) strip.showControls();
            stripButton.setAttribute('aria-pressed',String(strip.isOpen()));
            syncPalettes();
            positionGroups();
          }
          syncTableButton();
        }
        if (!enabled) {
          strip?.close();
          clearHistory();
        }
        if (!enabled && isOpen()) closeTable();
        preview();
      }
      refreshControls=render;
      const simple=el('div',{id:'romb-simple-ink',className:'romb-control-group'});
      simple.dataset.rombGroup='simple-ink';
      simple.setAttribute('role','group');
      simple.setAttribute('aria-label','Чёрно-белая краска');
      const label=el('div',{className:'romb-group-title',textContent:'Краска ЧБ'});
      label.dataset.icon='◐';
      simple.append(label);
      for (const [code,name,white] of [
        ['П','Пустота · изначально чёрная',false],
        ['1Б','Белая единица · исходный цвет',true],
        ['1Ч','Чёрная единица',false],
        ['0Б','Белый ноль',true],
        ['0Ч','Чёрный ноль · исходный цвет',false]
      ]) {
        const b=el('button',{type:'button',disabled:true,className:'gz-hx',title:name+' · пока неактивно'});
        b.setAttribute('aria-label',b.title);
        const chip=el('span',{className:'gz-ic'});
        chip.setAttribute('aria-hidden','true');
        chip.style.cssText='width:12px;height:12px;border:1px solid #82959c;background:'+(white?'#fff':'#000');
        const face=el('span',{className:'gz-nm',textContent:code});
        face.dataset.userLabel='';
        b.append(chip,face);
        simple.append(b);
      }
      let previousMode='off';
      table=el('dialog',{id:'romb-level-table',className:'romb-paint-group'});
      table.setAttribute('aria-label','Уровни единиц');
      table.innerHTML=`
        <div class="level-head"><strong>Уровни 1</strong>
          <button type="button" class="level-five" data-user-label aria-pressed="false" title="Показать текущий и четыре предыдущих кадра">5 кадров</button>
          <span class="level-wait" role="status"></span><output></output>
          <button type="button" class="level-close" aria-label="Закрыть таблицу уровней">×</button>
        </div>
        <form class="level-range">
          <label><span>Кадров</span> <input type="number" min="1" step="1" placeholder="Все" title="Сколько кадров взять назад, включая текущий. Пусто — все до 0"></label>
          <button type="submit" data-user-label title="Скачать таблицу уровней в CSV">Скачать</button>
          <output role="status" aria-live="polite"></output>
        </form>
        <div class="level-tools">
          <div class="level-groups">
            <section class="level-zeros" aria-label="Палитра нулей">
              <b>0 · Нули</b>
              <input type="color" class="level-zero-color" aria-label="Один цвет для всех нулей" title="Один цвет для всех нулей">
              <label class="level-brightness" hidden>Яркость
                <input type="range" min="1" max="99" step="1" aria-label="Яркость нуля в процентах от единицы"><span></span>
              </label>
            </section>
            <section class="level-palettes" aria-label="Палитра единиц"><b>1 · Единицы</b></section>
          </div>
          <div class="level-parity" role="group" hidden>
            <button type="button" data-user-label aria-pressed="false" aria-label="Вложенная чётность" title="Разряд 1 разделяет чётные и нечётные уровни. Следующий делит каждую группу ещё раз. Ч/Б — по выбранному разряду. Серые — от чёрного к белому внутри группы.">Влож. чёт.</button>
            <div>
              <button type="button" aria-label="Уменьшить разряд" title="Уменьшить разряд">−</button>
              <output aria-live="polite"></output>
              <button type="button" aria-label="Увеличить разряд" title="Увеличить разряд">+</button>
            </div>
            <div class="level-follow">
              <button type="button" data-user-label aria-pressed="false">Следить</button>
              <label>−<input type="number" min="0" max="31" step="1" value="1" inputmode="numeric"></label>
            </div>
            <span title="Разность номеров соседних уровней одной группы"></span>
          </div>
          <div class="level-visibility" role="group" aria-label="Заготовки видимости уровней"></div>
          <div class="level-age" role="group" aria-label="Подсветка по времени изменения">
            <div><button type="button" data-user-label data-age="fresh" title="Подсветить изменения последнего шага по выбранному правилу">Сейчас</button>
              <input type="color" data-tint="fresh" aria-label="Один цвет для всех изменившихся битов" title="Задать общий цвет изменившихся нулей и единиц"></div>
            <div><button type="button" data-user-label data-age="old" title="Подсветить остальные непустые ячейки">Давние</button>
              <input type="color" data-tint="old" aria-label="Один цвет для всех давних битов" title="Задать общий цвет давних нулей и единиц"></div>
            <button type="button" data-user-label data-rule="flip" title="Только переходы 0 → 1 и 1 → 0 за последний шаг">0 ↔ 1</button>
            <button type="button" data-user-label data-rule="incoming" title="В ячейку на последнем шаге пришла хотя бы одна единица">Пришла 1</button>
            <button type="button" data-user-label data-age="ageOnly" title="Скрыть всё, кроме подсвеченных битов">Только</button>
          </div>
          <section class="level-changed" aria-label="Цвета изменившихся битов">
            <b>Изменились</b>
            <div data-fresh="freshZero"><span>0</span></div>
            <div data-fresh="freshOne"><span>1</span></div>
          </section>
          <section class="level-changed level-older" aria-label="Цвета давних битов">
            <b>Давние</b>
            <div data-old="oldZero"><span>0</span></div>
            <div data-old="oldOne"><span>1</span></div>
          </section>
          <div class="level-steady">
            <label>Давние <input type="range" min="0" max="100" step="1" aria-label="Видимость неизменившихся битов в процентах"><span></span></label>
            <button type="button" data-user-label title="Полностью скрыть неизменившиеся биты. Повторное нажатие вернёт видимость.">Только изменения</button>
          </div>
          <form class="level-filter">
            <span>Уровни</span>
            <input type="number" min="0" max="4294967295" placeholder="От" aria-label="От уровня включительно">
            <input type="number" min="0" max="4294967295" placeholder="До" aria-label="До уровня включительно">
            <button type="submit" data-user-label title="Слить уровни с фоном. Пустые границы — все уровни">Без цвета</button>
            <button type="submit" data-user-label value="show" title="Вернуть цвет в диапазоне. Пустые границы — все уровни">Вернуть</button>
          </form>
          <div class="level-saved"></div>
        </div>
        <div class="level-scroll" tabindex="0" aria-label="Уровни текущего кадра">
          <table><thead><tr><th rowspan="2" aria-label="Уровень">№</th><th rowspan="2" title="Цвет нуля и единицы">0 · 1</th><th rowspan="2"><button type="button" class="level-auto" aria-label="Вернуть автоматические цвета всех уровней">Авто</button></th><th rowspan="2" title="Показывать уровень на поле">Вкл</th></tr><tr></tr></thead><tbody></tbody></table>
        </div>`;
      css.textContent+=`
        #romb-simple-ink [hidden]{display:none!important}
        #romb-level-table{position:fixed;inset:calc(78px + env(safe-area-inset-top,0px)) 8px auto auto;margin:0;padding:3px;z-index:100;
          box-sizing:border-box;max-height:calc(100dvh - 84px - env(safe-area-inset-top,0px));color:#d6efff;
          background:#0c1923;border:1px solid #476773;font:13px/1.35 system-ui,sans-serif;box-shadow:0 8px 28px #0008}
        #romb-level-table[open]{display:flex;flex-direction:column;gap:2px}
        .romb-zen:not(.romb-zen-controls) #romb-level-table[open]{display:none}
        #romb-level-table .level-head{display:flex;align-items:center;gap:5px;font:12px/15px system-ui,sans-serif;
          cursor:grab;user-select:none;touch-action:none}
        #romb-level-table .level-head:active{cursor:grabbing}
        #romb-level-table strong{color:#8de6e3;margin-right:auto}
        #romb-level-table .level-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#578290 #0c1923}
        #romb-level-table table{width:max-content;border-spacing:0;font:12px/13px monospace;font-variant-numeric:tabular-nums}
        #romb-level-table :is(td,th){box-sizing:border-box;text-align:right;padding:0 2px;white-space:nowrap;border-bottom:1px solid #1b313d}
        #romb-level-table thead{position:sticky;top:0;z-index:2;background:#162e3c;color:#b8d8df}
        #romb-level-table th{text-align:center}
        #romb-level-table :is(th[rowspan],td:nth-child(-n+4)){position:sticky;z-index:1;background:#102330;text-align:center}
        #romb-level-table :is(th[rowspan],td):nth-child(1){left:0;width:36px;min-width:36px}
        #romb-level-table :is(th[rowspan],td):nth-child(2){left:36px;width:36px;min-width:36px}
        #romb-level-table :is(th[rowspan],td):nth-child(3){left:72px;width:44px;min-width:44px}
        #romb-level-table :is(th[rowspan],td):nth-child(4){left:116px;width:30px;min-width:30px}
        #romb-level-table th[colspan]{border-left:1px solid #486775}
        #romb-level-table :is(th,td).zero{color:#76cfef;border-left:1px solid #385866}
        #romb-level-table :is(th,td).one{color:#ffcf7d}
        #romb-level-table :is(.zero,.one){min-width:4ch}
        #romb-level-table input{box-sizing:border-box;display:block;margin:0 auto;width:12px;height:12px;cursor:pointer}
        #romb-level-table input[type=color]{width:24px;border:0;background:transparent;padding:0}
        #romb-level-table input[type=color]::-webkit-color-swatch-wrapper{padding:1px 0}
        @media(pointer:coarse){
          #romb-level-table input{width:18px;height:18px}
        }
        #romb-level-table{--edge:#91e7ef;container-type:inline-size;width:min(540px,calc(100vw - 16px))}
        :is(#romb-level-table,#romb-level-groups) button{
          --tip:12px;--line:1px;isolation:isolate;position:relative;display:block;box-sizing:border-box;
          width:120px;height:24px;flex:none;margin:0;padding:0 var(--tip);overflow:hidden;text-overflow:ellipsis;
          white-space:nowrap;border:0;color:#dfe6f5;background:#465460;font:12px/24px "Zerk Teletype",monospace;
          cursor:pointer;clip-path:polygon(var(--tip) 0,calc(100% - var(--tip)) 0,100% 50%,calc(100% - var(--tip)) 100%,var(--tip) 100%,0 50%)}
        :is(#romb-level-table,#romb-level-groups) button::before{content:"";position:absolute;z-index:-1;inset:var(--line);clip-path:inherit;
          background:radial-gradient(ellipse at 50% 50%,#10151e 0%,#17202c 42%,#344351 100%)}
        :is(#romb-level-table,#romb-level-groups) button:is(:hover,:focus-visible){background:var(--edge);color:white}
        :is(#romb-level-table,#romb-level-groups) button[aria-pressed=true]{--line:2px;background:var(--edge);color:white}
        :is(#romb-level-table,#romb-level-groups) button:active{--line:2px;background:white}
        #romb-level-table :is(.level-close,.level-saved button:last-child){--tip:6px;width:28px;font-size:15px}
        #romb-level-table .level-auto{--tip:4px;width:40px}
        #romb-level-table .level-range{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin:2px 0;color:#a7ccda;font-size:12px}
        #romb-level-table .level-range label{display:flex;align-items:center;gap:4px}
        #romb-level-table .level-range input{width:7ch;min-width:68px;height:24px;background:#081820;color:#fff;border:1px solid #416675;text-align:center;cursor:text;font:inherit}
        #romb-level-table .level-range input::placeholder{color:#aed2db}
        #romb-level-table .level-range output{color:#8de6e3}
        #romb-level-table .level-save{margin-left:auto}
        #romb-level-table .level-tools{display:grid;gap:4px;flex:none;max-height:55dvh;overflow:auto;scrollbar-width:thin}
        #romb-level-table .level-tools :is(form,.level-saved){margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:12px}
        #romb-level-table .level-changed{margin:0;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:3px 14px;
          background:#0e1116;border-block:1px solid #477a72;padding:4px 0;color:#83d9bc;font-size:12px}
        #romb-level-table .level-older{color:#93cbe4;border-color:#446a80}
        #romb-level-table .level-changed b{font-weight:400;width:100px;text-align:center}
        #romb-level-table .level-changed div{display:flex;align-items:center;gap:4px;color:#76cfef}
        #romb-level-table .level-changed div:last-child{color:#ffcf7d}
        #romb-level-table .level-changed input{height:20px}
        #romb-level-table .level-changed input.has-palette::-webkit-color-swatch{background:var(--swatches)!important}
        #romb-level-table .level-changed input.has-palette::-moz-color-swatch{background:var(--swatches)!important}
        #romb-level-table .level-changed select{width:110px;background:#101923;color:inherit;border:1px solid #486775;cursor:pointer;font:inherit;height:23px}
        @container (max-width:445px) {
          #romb-level-table .level-changed b{width:100%;text-align:center}
          #romb-level-table .level-changed select{width:94px}
        }
        #romb-level-table .level-steady{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px;--edge:#83d9bc}
        #romb-level-table .level-steady label{display:flex;align-items:center;flex:1;min-width:166px;gap:4px;color:#a7ccda;font-size:12px}
        #romb-level-table .level-steady span{width:4ch;text-align:right;color:#91e7ef}
        #romb-level-table .level-steady input{height:20px;width:70px;min-width:0;flex:1;accent-color:#83d9bc;
          background:linear-gradient(#45828a,#45828a) center / 100% 2px no-repeat!important}
        #romb-level-table .level-steady button{width:168px}
        #romb-level-table .level-age{--edge:#83d9bc;font-size:12px;color:#c2e5db}
        #romb-level-table .level-age div{display:flex;gap:2px;align-items:center;justify-content:center}
        #romb-level-table .level-age div button{width:94px}
        #romb-level-table .level-age input[type=color]{height:20px;margin:0}
        #romb-level-table .level-age>button{width:90px;--tip:8px}
        #romb-level-table .level-age [data-rule]{--edge:#ffce81}
        #romb-level-table .level-age button:disabled{opacity:.45;cursor:default}
        :is(#romb-level-table,#romb-level-groups) .level-parity:not([hidden]){display:flex;flex-wrap:wrap;align-items:center;justify-content:center;
          gap:3px 10px;color:var(--edge);font-size:12px}
        :is(#romb-level-table,#romb-level-groups) .level-parity[data-bit="0"]{--edge:#76cfef}
        :is(#romb-level-table,#romb-level-groups) .level-parity[data-bit="1"]{--edge:#ffcf7d}
        :is(#romb-level-table,#romb-level-groups) .level-parity>button{color:var(--edge)}
        :is(#romb-level-table,#romb-level-groups) .level-parity div{display:flex;align-items:center;gap:2px}
        :is(#romb-level-table,#romb-level-groups) .level-parity div button{--tip:6px;width:32px;font-size:16px}
        :is(#romb-level-table,#romb-level-groups) .level-parity button:disabled{opacity:.42;cursor:default}
        :is(#romb-level-table,#romb-level-groups) .level-parity output{width:10ch;text-align:center}
        :is(#romb-level-table,#romb-level-groups) .level-parity span{color:#a7ccda}
        #romb-level-table .level-visibility{display:grid;grid-template-columns:repeat(4,120px);gap:2px 6px;justify-content:center}
        #romb-level-table .level-age{display:flex;flex-wrap:wrap;gap:2px 4px;justify-content:center}
        @container (max-width:529px) {
          #romb-level-table .level-age>button{width:84px}
        }
        @container (max-width:505px) {
          #romb-level-table .level-visibility{grid-template-columns:repeat(2,120px)}
          #romb-level-table .level-age{max-width:300px;justify-self:center}
        }
        #romb-level-table .level-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px}
        #romb-level-table .level-groups section{margin:0;display:grid;grid-template-columns:repeat(2,120px);align-content:start;
          justify-content:center;gap:2px 6px;position:relative;padding:2px 2px 6px;background:#0e1116;
          border-block:1px solid var(--edge);clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 6px,100% calc(100% - 6px),calc(100% - 6px) 100%,6px 100%,0 calc(100% - 6px),0 6px)}
        #romb-level-table .level-zeros{--edge:#76cfef}
        #romb-level-table .level-palettes{--edge:#ffcf7d}
        #romb-level-table .level-groups b{grid-column:1/-1;text-align:center;font:12px/24px "Zerk Teletype",monospace;color:var(--edge)}
        #romb-level-table .level-zero-color{position:absolute;top:4px;right:10px;height:20px;width:28px;margin:0}
        #romb-level-table .level-brightness:not([hidden]){order:2;grid-column:1/-1;display:flex;align-items:center;gap:4px;font-size:12px;color:#8de6e3}
        #romb-level-table [data-zero-palette]:is([data-zero-palette=solid],[data-zero-palette=linked]){order:1}
        @container (max-width:505px) {
          #romb-level-table .level-groups section{grid-template-columns:120px}
          #romb-level-table .level-brightness:not([hidden]){flex-wrap:wrap;justify-content:center}
          #romb-level-table .level-brightness input{min-width:70px}
          #romb-level-table .level-zero-color{right:5px;width:18px}
          #romb-level-table .level-filter span{display:none}
        }
        #romb-level-table .level-brightness input{width:100px;flex:1;height:20px;accent-color:#62d4df;
          background:linear-gradient(#45828a,#45828a) center / 100% 2px no-repeat!important}
        #romb-level-table .level-brightness span{width:4ch;text-align:right}
        #romb-level-table .level-swatches{display:flex;gap:2px}
        #romb-level-table .level-swatches input{width:15px;flex:1}
        #romb-level-table .level-swatches input:disabled{opacity:1;cursor:default}
        #romb-level-table button[style*="--swatches"]::after{content:"";position:absolute;bottom:3px;left:16px;right:16px;
          height:2px;background:var(--swatches);pointer-events:none}
        #romb-level-table .level-filter input{display:inline-block;font:inherit;margin:0;width:62px;height:24px;background:#081820;border:1px solid #416675;color:#fff;cursor:text;text-align:center}
        @container (max-width:505px) {
          #romb-level-table :is(.level-range,.level-tools .level-filter){gap:2px}
          #romb-level-table .level-range input{width:56px;min-width:0}
          #romb-level-table .level-range output:empty{display:none}
          #romb-level-table .level-filter input{width:54px}
        }
        #romb-level-table .level-filter input::placeholder{color:#aed2db}
        #romb-level-table .level-tools .level-saved:empty{display:none}
        #romb-level-table .level-saved{max-height:54px;overflow:auto}
        #romb-level-table .level-saved span{display:flex}
        #romb-level-table .level-saved button:last-child{color:#ffae94}
        #romb-level-table tr[data-muted] :is(td:first-child,input[type=color]){opacity:.45}
        #romb-level-table .level-on{accent-color:#52e7c9}
        #romb-level-table .level-wait{color:#97dcd9}
        #romb-level-table .level-wait:empty{display:none}
        #rhomb-pendulum #romb-parity-launcher{
          position:fixed;z-index:65;width:31px;height:31px;box-sizing:border-box;margin:0;padding:0;border:0;
          display:grid;place-items:center;pointer-events:auto;touch-action:manipulation;cursor:pointer;
          clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);--tab-edge:#85e4e7;
          background:linear-gradient(90deg,#ffcf7d 50%,#76cfef 50%);color:#dffaff;
          font:400 16px/15px "Zerk Serp Mini","Zerk Teletype",monospace}
        #rhomb-pendulum #romb-parity-launcher::before{
          content:"";position:absolute;inset:2px;clip-path:inherit;background:#132532;z-index:-1}
        #rhomb-pendulum #romb-parity-launcher:is(:hover,:focus-visible){color:white;background:var(--tab-edge)}
        #rhomb-pendulum #romb-parity-launcher:is([aria-pressed=true],:active) span{
          position:absolute;inset:4px;clip-path:inherit;display:grid;place-items:center;isolation:isolate;
          background:linear-gradient(90deg,#ffcf7d 50%,#76cfef 50%)}
        #rhomb-pendulum #romb-parity-launcher:is([aria-pressed=true],:active) span::before{
          content:"";position:absolute;inset:2px;clip-path:inherit;background:#132532;z-index:-1}
        #rhomb-pendulum #romb-parity-launcher[hidden],
        #rhomb-pendulum.romb-zen:not(.romb-zen-controls) #romb-parity-launcher{display:none}
        #romb-level-groups{position:fixed;z-index:64;display:grid;grid-template-columns:repeat(2,124px);
          --summary-height:24px;--bar-height:calc(3 * var(--summary-height) + 4px);align-items:start;gap:2px;pointer-events:none;
          font:12px/1.25 "Zerk Teletype",monospace;color:#d6efff;max-width:100vw}
        #romb-level-groups[hidden],#romb-level-groups [hidden],
        .romb-zen:not(.romb-zen-controls) #romb-level-groups{display:none!important}
        #romb-level-groups .level-summary{grid-column:1/-1;grid-row:1;display:grid;grid-template-columns:repeat(2,124px);
          gap:2px;place-items:center;pointer-events:auto;background:#0e1116;--edge:#8be6cc}
        #romb-level-groups .level-summary[data-mask="some"]{--edge:#ffcf7d}
        #romb-level-groups .level-summary[data-mask="all"]{--edge:#ff9486}
        #romb-level-groups .level-summary button{height:var(--summary-height);line-height:var(--summary-height);
          touch-action:manipulation;font-size:11px}
        #romb-level-groups .level-summary button:active{background:white;--line:3px}
        #romb-level-groups .level-summary output{color:var(--edge);font-size:11px;white-space:nowrap}
        #romb-level-groups .level-filter{grid-column:1/-1;width:100%;display:grid;grid-template-columns:repeat(6,1fr);
          gap:2px;margin:0;--edge:#8be6cc}
        #romb-level-groups .level-filter label{grid-column:span 3;display:flex;gap:4px;align-items:center;justify-content:center;font-size:11px}
        #romb-level-groups .level-filter button{grid-column:span 2;width:100%;--tip:7px}
        #romb-level-groups .level-filter button[aria-expanded=true]{background:var(--edge);--line:2px}
        #romb-level-groups form input[type=number]{box-sizing:border-box;user-select:text;height:var(--summary-height);width:90px;
          font:12px monospace;text-align:center;padding:0;margin:0;background:#081820;border:1px solid #416675;color:#eefbff;
          appearance:textfield;-moz-appearance:textfield}
        #romb-level-groups input[type=number]::-webkit-inner-spin-button{appearance:none}
        #romb-level-groups input[type=number]::placeholder{color:#9ebdc9}
        #romb-level-groups input:focus-visible{outline:1px solid #8be6cc;outline-offset:-1px}
        #romb-level-list{position:fixed;z-index:4;width:min(250px,100vw);display:flex;flex-direction:column;box-sizing:border-box;
          height:min(440px,calc(100dvh - 8px));background:#0e151e;border:1px solid #416675;
          pointer-events:auto;--edge:#8be6cc;font:12px monospace;font-variant-numeric:tabular-nums}
        #romb-level-list .level-grip{display:flex;align-items:center;justify-content:space-between;flex:none;
          padding-left:8px;background:#192f3c;color:#90e4ff;cursor:move;touch-action:none;user-select:none}
        #romb-level-list .level-grip button{width:26px;height:max(18px,var(--summary-height));padding:0;--tip:5px}
        #romb-level-list .level-resize{position:absolute;z-index:2;touch-action:none}
        #romb-level-list .level-resize[data-edge=n]{left:5px;right:5px;top:-4px;height:7px}
        #romb-level-list .level-resize[data-edge=s]{left:5px;right:5px;bottom:-4px;height:7px}
        #romb-level-list .level-resize[data-edge=e]{top:5px;bottom:5px;right:-4px;width:7px}
        #romb-level-list .level-resize[data-edge=w]{top:5px;bottom:5px;left:-4px;width:7px}
        #romb-level-list .level-resize[data-edge=nw]{left:-4px;top:-4px}
        #romb-level-list .level-resize[data-edge=ne]{right:-4px;top:-4px}
        #romb-level-list .level-resize[data-edge=sw]{left:-4px;bottom:-4px}
        #romb-level-list .level-resize[data-edge=se]{right:-4px;bottom:-4px;border:solid #86e2ff;border-width:0 2px 2px 0}
        #romb-level-list .level-resize.corner{width:10px;height:10px}
        #romb-level-list form{margin:2px;display:flex;align-items:center;justify-content:space-between;gap:2px}
        #romb-level-list form button{width:28px;--tip:5px;height:var(--summary-height);font:20px/1 monospace}
        #romb-level-list form button:disabled{opacity:.4;cursor:default}
        #romb-level-list output{color:#a7ccda;font:11px monospace}
        #romb-level-list .level-rows{flex:1;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#578290 #0e151e}
        #romb-level-list table{width:100%;table-layout:fixed;border-spacing:0;color:#d6efff;font:inherit;text-align:center}
        #romb-level-list th:first-child{width:34%}
        #romb-level-list th:nth-child(3){width:52px}
        #romb-level-list th:last-child{width:32px}
        #romb-level-list tr[data-selected]{background:#173644;box-shadow:inset 2px 0 #8be6cc}
        #romb-level-list thead{position:sticky;top:0;z-index:1;background:#1a303c}
        #romb-level-list :is(th,td){height:var(--summary-height);padding:0 1px;border-bottom:1px solid #243745}
        #romb-level-list th button{width:50px;--tip:6px;font-size:11px;margin:auto;height:var(--summary-height)}
        #romb-level-list tr[data-absent] td:first-child{color:#89a0b0}
        #romb-level-list tr[data-muted] td:first-child{color:#ffbf79;text-decoration:line-through}
        #romb-level-list tr[data-muted] .level-swatches{opacity:.45}
        #romb-level-list tbody tr:is(:hover,:focus-within){background:#1e3644}
        #romb-level-list .level-swatches{display:grid;grid-template-columns:repeat(2,1fr);gap:3px}
        #romb-level-list .level-swatches span:first-child{color:#76cfef}
        #romb-level-list .level-swatches span:last-child{color:#ffcf7d}
        #romb-level-list input[type=color]{display:block;width:100%;min-width:28px;height:var(--summary-height);
          border:0;padding:0;margin:0;background:transparent;cursor:pointer}
        #romb-level-list input[type=color]::-webkit-color-swatch-wrapper{padding:3px 1px}
        #romb-level-list input:disabled{cursor:default;opacity:.65}
        #romb-level-list input[type=checkbox]{vertical-align:middle;cursor:pointer;width:16px;height:16px;margin:0;accent-color:#8be6cc}
        @media (pointer:coarse) {
          #romb-level-groups{--summary-height:32px}
        }
      `;
      const levelGroups=levelsOnly ? null : table.querySelector('.level-groups');
      const handle=table.querySelector('.level-head');
      let drag=null, popup=null;
      const isOpen=()=>table.open || !!popup;
      tableOpen=isOpen;
      function placeTable(x,y) {
        const rect=table.getBoundingClientRect();
        if (!rect.width) return;
        table.style.right='auto';
        table.style.left=Math.max(0,Math.min(x??rect.left,innerWidth-rect.width))+'px';
        table.style.top=Math.max(0,Math.min(y??rect.top,innerHeight-rect.height))+'px';
      }
      handle.onpointerdown=e=>{
        if (popup || e.button!==0 || drag || e.target.closest('button')) return;
        const rect=table.getBoundingClientRect();
        handle.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
      };
      handle.onpointermove=e=>{
        if (drag?.id===e.pointerId) placeTable(e.clientX-drag.x,e.clientY-drag.y);
      };
      handle.onlostpointercapture=e=>{if (drag?.id===e.pointerId) drag=null;};
      const keepVisible=()=>{if (table.style.left && table.open) placeTable();};
      window.addEventListener('resize',keepVisible);
      new ResizeObserver(keepVisible).observe(table);
      const tbody=table.querySelector('tbody');
      const [frames,bits]=table.querySelector('thead').rows;
      const captionOutput=table.querySelector('output');
      const scroller=table.querySelector('.level-scroll');
      const tools=table.querySelector('.level-tools');
      const lines=new Map();
      function setColor(n,colors,value) {
        if (value) colors[n]=value;
        else delete colors[n];
        levelInks.delete(n); levelInks.delete(-1-n);
        saveColors();
      }
      function saveColors(showOriginal=false) {
        // Changing a colour or filter returns to the palette without modifying
        // its saved values when the original bitmap is selected.
        o.monochrome=showOriginal;
        if (heldView && !heldView.plain && (heldView.ranges!==o.hiddenLevels || heldView.selection!==o.parityOnly ||
            heldView.ranks!==o.rankMix)) heldView=null;
        preparePalettes();
        renderTable();
        try { localStorage.setItem(storage,JSON.stringify(o)); } catch {}
        change(true);
      }
      function addLevel(n,rows=lines) {
        const row=el('tr');
        row.insertCell().textContent=n;
        const pair=el('div',{className:'level-swatches'});
        const zero=el('input',{type:'color',className:'level-zero',title:'Цвет нуля уровня '+n});
        const color=el('input',{type:'color',className:'level-one',title:'Цвет единицы уровня '+n});
        for (const swatch of [zero,color]) swatch.setAttribute('aria-label',swatch.title);
        pair.append(zero,color);
        row.insertCell().append(pair);
        const auto=el('input',{type:'checkbox',title:'Автоматический цвет уровня '+n});
        const enabled=el('input',{type:'checkbox',className:'level-on',title:'Показывать уровень '+n});
        for (const input of [auto,enabled]) {
          input.setAttribute('aria-label',input.title);
          row.insertCell().append(input);
        }
        zero.oninput=()=>setColor(n,o.zeroColors,zero.value);
        color.oninput=()=>setColor(n,o.colors,color.value);
        auto.onchange=()=>{
          if (auto.checked) delete o.zeroColors[n];
          else if (!zero.disabled) o.zeroColors[n]=zero.value;
          setColor(n,o.colors,auto.checked?null:color.value);
        };
        enabled.onchange=()=>{visibleRange(n,n,enabled.checked);saveColors();};
        const entry={row,zero,color,auto,enabled};
        rows.set(n,entry);
        return entry;
      }
      function syncLevelRow(n,{row,zero,color,auto,enabled}) {
        const swatch=colorAt(n), zeroSwatch=zeroAt(n,swatch);
        if (color.value!==swatch) color.value=swatch;
        if (zero.value!==zeroSwatch) zero.value=zeroSwatch;
        const linked=o.zeroPalette==='linked';
        if (zero.disabled!==linked) {
          zero.disabled=linked;
          zero.title=linked ? 'В режиме «0 от 1» цвет нуля зависит от цвета единицы' : zero.getAttribute('aria-label');
        }
        auto.checked=!Object.hasOwn(o.colors,n) && !Object.hasOwn(o.zeroColors,n);
        enabled.checked=levelWord(n)!==0;
        row.toggleAttribute('data-muted',!enabled.checked);
      }
      function autoColors() {
        o.colors={};
        o.zeroColors={};
        levelInks.clear();
        saveColors();
      }
      function showCount(row,column,bit,value) {
        const cell=row.cells[column] ?? row.insertCell();
        const text=String(value || '—');
        if (!cell.className) cell.className=bit?'one':'zero';
        if (cell.textContent!==text) cell.textContent=text;
      }
      const range=table.querySelector('.level-range'), quantity=range.querySelector('input');
      const download=range.querySelector('button'), status=range.querySelector('output');
      const presets=tools.querySelector('.level-palettes'), saved=tools.querySelector('.level-saved');
      const filter=tools.querySelector('.level-filter');
      const filters=[];
      let syncRange;
      function restoreRangeInputs(hidden) {
        const ranges=grid ? complementRanges(hidden) : hidden;
        if (ranges.length===1 && (!grid || hidden.length)) setBounds(...ranges[0]);
        else setBounds('','');
      }
      function setBounds(lo,hi) {
        for (const [from,to] of filters) {
          if (from.value!==String(lo)) from.value=lo;
          if (to.value!==String(hi)) to.value=hi;
          to.setCustomValidity('');
        }
        syncRange?.();
      }
      function bindFilter(form) {
        const [from,to]=form.querySelectorAll('input');
        filters.push([from,to]);
        if (form===filter) form.oninput=()=>to.setCustomValidity('');
        form.onsubmit=e=>{
          e.preventDefault();
          const a=from.value==='' ? 0 : from.valueAsNumber, b=to.value==='' ? lastLevel : to.valueAsNumber;
          if (a>b || (form!==filter && !from.value && !to.value)) {
            to.setCustomValidity(a>b ? 'Конец диапазона меньше начала' : 'Укажите хотя бы одну границу');
            to.reportValidity();
            return;
          }
          setBounds(from.value,to.value);
          visibleRange(a,b,e.submitter?.value==='show');
          saveColors();
        };
      }
      bindFilter(filter);
      function paletteButton(parent,text,title,action) {
        const button=el('button',{type:'button',textContent:text,title,onclick:action});
        button.dataset.userLabel='';
        parent.append(button);
        return button;
      }
      const zeros=tools.querySelector('.level-zeros'), picker=zeros.querySelector('input');
      const brightness=tools.querySelector('.level-brightness'), slider=brightness.querySelector('input');
      const paletteList=el('div',{className:'level-palette-list'});
      paletteList.setAttribute('role','group');
      paletteList.setAttribute('aria-label','Выбор палитры для единиц и нулей');
      function paletteRow(name,strip) {
        const row=el('div',{className:'level-palette-row'});
        const label=el('span');
        // Measure only the caption between the two palette samples.
        label.append(el('span',{className:'level-palette-name',textContent:name}));
        if (strip) label.style.setProperty('--swatches',strip);
        const pair=el('div',{className:'level-palette-pair'});
        pair.setAttribute('role','group');
        pair.setAttribute('aria-label',name);
        row.append(label,pair);
        paletteList.append(row);
        return pair;
      }
      function toggleVisibility(bit) {
        o.hiddenBits^=1<<bit;
        saveColors();
      }
      const visibilityPair=levelGroups && paletteRow('Скрыть');
      const bitVisibility=levelGroups ? [1,0].map(bit=>{
        const button=paletteButton(visibilityPair,'','',()=>toggleVisibility(bit));
        button.setAttribute('aria-label',bit?'Скрыть все единицы':'Скрыть все нули');
        return ()=>{
          const hidden=hidesBit(bit);
          if (button.getAttribute('aria-pressed')===String(hidden)) return;
          button.title=(hidden?'Показать':'Скрыть')+(bit?' все единицы':' все нули')+' на поле, сохранив настройки';
          button.setAttribute('aria-pressed',String(hidden));
        };
      }) : [];
      // Hide keeps the last palette. Choosing a colour reveals just that bit.
      function selectPalette(bit,key) {
        o.hiddenBits&=~(1<<bit);
        if (bit) o.levelPalette=key;
        else {
          o.zeroPalette=key;
          if (key!=='gradient') o.zeroColors={};
        }
        levelInks.clear();
        saveColors();
      }
      picker.oninput=()=>{o.zeroColor=picker.value;selectPalette(0,'solid');};
      slider.oninput=()=>{
        o.zeroBrightness=slider.valueAsNumber;
        levelInks.clear();
        saveColors();
      };
      const zeroButtons=[];
      function zeroButton(key,label,title) {
        const b=paletteButton(zeros,label,title,()=>selectPalette(0,key));
        b.dataset.zeroPalette=key;
        zeroButtons.push(b);
        return b;
      }
      if (!grid) zeroButton('solid',levelGroups?'Один цвет':'Один','Применить выбранный цвет ко всем нулям');
      const linked=zeroButton('linked','0 от 1','Цвет единицы своего уровня с уменьшенной яркостью');
      const strips={};
      for (const [key,[name,...colors]] of Object.entries(palettes)) {
        const button=paletteButton(presets,name,'Палитра для уровней с галочкой «Авто»',()=>selectPalette(1,key));
        button.dataset.palette=key;
        const strip='linear-gradient(90deg,'+(colors.length?colors:levelPalette).join(',')+')';
        strips[key]=strip;
        const zero=zeroButton(key,name,'Палитра для всех нулей');
        if (levelGroups) {
          const pair=paletteRow(name,strip);
          for (const choice of [button,zero]) {
            choice.textContent='';
            choice.title=name+(choice===button?' для единиц':' для нулей');
            choice.setAttribute('aria-label',choice.title);
            pair.append(choice);
          }
        } else {
          for (const choice of [button,zero]) choice.style.setProperty('--swatches',strip);
        }
      }
      const gradientPair=levelGroups && paletteRow('Градиент');
      const gradientColors=levelGroups && el('div',{className:'level-gradient-colors'});
      const zeroParity=tools.querySelector('.level-parity'), oneParity=zeroParity.cloneNode(true);
      if (levelGroups) {
        zeros.append(zeroParity);
        presets.append(oneParity);
      } else zeroParity.after(oneParity);
      const gradientSync=[];
      function syncDepths() {
        // Palette depth is capped independently for each ink. The strip
        // can show both halves of every rank, including higher empty bits.
        let maxDepth=Math.max(...limits);
        if (current && (grid || strip?.isOpen())) for (const n of current.bins.keys()) maxDepth=Math.max(maxDepth,32-Math.clz32(n));
        if (grid) maxDepth=Math.max(maxDepth,32-Math.clz32(o.rankMix.masks[0] | o.rankMix.masks[1]));
        maxDepth=Math.max(maxDepth,o.parityOnly?.depth || 1,stripStep?.depth || 1);
        const depths=[syncZeroParity(maxDepth),syncOneParity(maxDepth)];
        strip?.sync(current,maxDepth);
        return depths;
      }
      function togglePart(part) {
        const old=o.parityOnly;
        o.parityOnly=part && old?.depth===part.depth && old.side===part.side ? null : part;
        saveColors();
      }
      function bindParity(panel,bit,paletteKey,enabledKey,depthKey) {
        panel.dataset.bit=bit;
        const name=bit ? 'единиц' : 'нулей';
        const [toggle,minus,plus,follow]=panel.querySelectorAll('button');
        const offset=panel.querySelector('.level-follow input');
        const nestedLabel=levelGroups || window.HubButtonText?.plain ? 'Вложенная чётность' : 'Влож. чёт.';
        toggle.textContent=levelGroups ? nestedLabel : bit+' '+nestedLabel;
        panel.setAttribute('aria-label','Вложенная чётность '+name);
        for (const button of [toggle,minus,plus])
          button.setAttribute('aria-label',button.getAttribute('aria-label')+' для '+name);
        const output=panel.querySelector('output');
        const depthLabel=output;
        const strideLabel=panel.querySelector('span');
        follow.title='Следить за последним разрядом для '+name+' с заданным отступом. Повторное нажатие фиксирует текущий разряд.';
        follow.setAttribute('aria-label','Следить за разрядом для '+name);
        offset.title='Максимальный разряд минус N для '+name+'. От 0 до 31, минимум — первый разряд.';
        offset.setAttribute('aria-label','Отступ N от максимального разряда для '+name);
        function setParity(enabled,depth) {
          if (o.parityOnly?.side===bit && depth!==o[depthKey]) o.parityOnly={depth,side:bit};
          o[enabledKey]=enabled;
          o[depthKey]=depth;
          levelInks.clear();
          saveColors();
        }
        let depth=1, limit=1;
        const section=bit ? presets : zeros;
        const setGradient=()=>{
          o[enabledKey]=true;
          selectPalette(bit,'gradient');
        };
        const solo=el('button',{className:'level-only',type:'button'});
        const soloText=solo.appendChild(document.createTextNode(''));
        solo.dataset.userLabel='';
        solo.onclick=()=>togglePart(o.parityOnly?.side===bit ? null : {depth,side:bit});
        if (levelGroups) {
          section.prepend(solo);
          const gradient=paletteButton(gradientPair,'','Градиент для '+name+' от левого цвета к правому',setGradient);
          gradient.setAttribute('aria-label','Градиент для '+name);
          const rampRow=el('div',{className:'level-gradient'});
          const endpoints=[0,1].map(i=>{
            const title=(i?'До':'От')+' · цвет градиента для '+name;
            const input=el('input',{type:'color',title});
            input.setAttribute('aria-label',title);
            input.oninput=()=>{o.gradients[bit][i]=input.value;setGradient();};
            return input;
          });
          rampRow.append(endpoints[0],String(bit),endpoints[1]);
          // The zero branch binds first. Display ones on the left in every row.
          gradientPair.prepend(gradient);
          gradientColors.prepend(rampRow);
          gradientSync.push(()=>{
            const colors=o.gradients[bit];
            endpoints.forEach((input,i)=>{if(input.value!==colors[i])input.value=colors[i];});
            gradientPair.parentElement.style.setProperty('--gradient-'+bit,'linear-gradient(90deg,'+colors.join(',')+')');
            gradient.setAttribute('aria-pressed',String(!hidesBit(bit) && o[paletteKey]==='gradient'));
          });
        }
        // The shared grid uses the two fixed rank scales, not branch panels.
        if (grid) return ()=>o[enabledKey] ? Math.min(selectedDepth(bit),limits[bit]) : 0;
        function setOffset(n) {
          if (o.followMinus[bit]===n) return;
          o.followMinus[bit]=n;
          levelInks.clear();
          saveColors();
        }
        const offsetSteps=[];
        if (levelGroups) for (const delta of [-1,1]) {
          const title=(delta<0 ? 'Уменьшить' : 'Увеличить')+' отступ для '+name;
          const arrow=el('button',{type:'button',title,textContent:delta<0 ? '◀' : '▶'});
          arrow.setAttribute('aria-label',title);
          arrow.onclick=()=>setOffset(Math.min(31,Math.max(0,o.followMinus[bit]+delta)));
          offset.parentElement[delta<0 ? 'before' : 'after'](arrow);
          offsetSteps.push(arrow);
        }
        offset.oninput=()=>{
          if (offset.value!=='' && offset.validity.valid) setOffset(offset.valueAsNumber);
        };
        offset.onblur=()=>{offset.value=o.followMinus[bit];};
        offset.onkeydown=event=>{
          event.stopPropagation();
          if (event.key==='Enter' || event.key==='Escape') {
            event.preventDefault();
            offset.blur();
          }
        };
        follow.onclick=()=>{
          o.followDepth[bit]=!following(bit);
          if (o.parityOnly?.side===bit) o.parityOnly={depth,side:bit};
          setParity(true,depth);
        };
        toggle.onclick=()=>{
          const held=following(bit) ? depth : o[depthKey];
          o.followDepth[bit]=false;
          setParity(!o[enabledKey],held);
        };
        function stepDepth(delta) {
          const next=depth+delta;
          if (next<1 || next>limit) return;
          if (following(bit)) setOffset(limit-next);
          else setParity(true,next);
        }
        minus.onclick=()=>stepDepth(-1);
        plus.onclick=()=>stepDepth(1);

        panel.hidden=levelsOnly;
        if (levelsOnly) return ()=>0;
        const steps=output.parentElement;
        steps.className='level-steps';
        output.replaceWith(strideLabel);
        steps.before(output);
        const choices=el('div',{className:'level-depth-list'});
        choices.setAttribute('role','group');
        choices.setAttribute('aria-label','Разряды для '+name);
        panel.append(choices);
        function syncChoices(count) {
          while (choices.childElementCount>count) choices.lastElementChild.remove();
          while (choices.childElementCount<count) {
            const n=choices.childElementCount+1;
            const title='Разряд '+n+' для '+name+' · шаг '+(2**n);
            const item=paletteButton(choices,String(n),title,()=>stepDepth(n-depth));
            item.dataset.depth=n;
            item.className='gz-hx';
            item.setAttribute('aria-label',title);
          }
          for (const item of choices.children)
            item.setAttribute('aria-pressed',String(item===choices.children[depth-1]));
        }
        return maxDepth=>{
          limit=limits[bit];
          depth=Math.min(selectedDepth(bit),limit);
          const selected=o.parityOnly?.side===bit;
          const parity=levelGroups || window.HubButtonText?.plain ? (bit?'Нечётные':'Чётные') : (bit?'Нечёт.':'Чёт.');
          const soloLabel=selected ? 'Все части' : parity+' · '+depth;
          if (soloText.data!==soloLabel) soloText.data=soloLabel;
          solo.title=selected ? 'Снять фильтр разряда '+o.parityOnly.depth :
            'Показать только '+(bit?'нечётные':'чётные')+' уровни в разряде '+depth;
          solo.setAttribute('aria-pressed',String(selected));
          toggle.setAttribute('aria-pressed',String(o[enabledKey]));
          follow.setAttribute('aria-pressed',String(following(bit)));
          if (offset.ownerDocument.activeElement!==offset && offset.valueAsNumber!==o.followMinus[bit])
            offset.value=o.followMinus[bit];
          if (offsetSteps.length) {
            offsetSteps[0].disabled=o.followMinus[bit]===0;
            offsetSteps[1].disabled=o.followMinus[bit]===31;
          }
          const label='Разряд '+depth+' из '+limit;
          if (depthLabel.textContent!==label) {
            depthLabel.textContent=label;
            depthLabel.setAttribute('aria-label',label+' для '+name);
            minus.disabled=depth<=1;
            plus.disabled=depth>=limit;
            strideLabel.textContent=depth>13 ? '2^'+depth : 'Шаг '+(2**depth);
            plus.title=plus.disabled ? 'Максимальный разряд для '+name+' сейчас — '+limit :
              'Увеличить разряд до '+(depth+1)+' из '+limit;
          }
          syncChoices(limit);
          return o[enabledKey] ? depth : 0;
        };
      }
      let syncLevelSummary, syncLevelList, placeLevelList, closeLevelList, positionGroups;
      let listOpen=false, afterReturn, levelRail, paletteBounds, repositionPalettes;
      const levelDock=grid && levelGroups ? el('div',{id:'romb-level-dock'}) : null;
      if (levelDock) {
        levelDock.setAttribute('role','group');
        levelDock.setAttribute('aria-label','Лента и палитры');
        levelGroups.append(levelDock);
      }
      const syncZeroParity=bindParity(zeroParity,0,'zeroPalette','zeroNestedParity','zeroParityDepth');
      const syncOneParity=bindParity(oneParity,1,'levelPalette','nestedParity','parityDepth');
      if (levelGroups) {
        needsDepths=()=>!levelGroups.hidden;
        refreshDepths=()=>{syncDepths();syncRange?.();syncLevelList?.();};
      }
      const ageControls=Array.from(tools.querySelectorAll('[data-fresh],[data-old]'),group=>{
        const age=group.dataset.old ? 'old' : 'fresh';
        const key=group.dataset[age], bit=group.textContent;
        const name=(age==='old' ? 'давних ' : 'изменившихся ')+bit;
        const swatch=el('input',{type:'color',title:'Один цвет для '+name});
        const select=el('select',{title:'Палитра '+name+' по уровням'});
        for (const control of [swatch,select]) control.setAttribute('aria-label',control.title);
        select.add(new Option('Один цвет','solid'));
        for (const [value,[name]] of Object.entries(palettes)) select.add(new Option(name,value));
        group.append(swatch,select);
        function activate(palette) {
          o[key+'Palette']=palette;
          o[age]=true;
          levelInks.clear();
          saveColors();
        }
        select.onchange=()=>activate(select.value);
        swatch.oninput=()=>{
          o[key+'Color']=swatch.value;
          activate('solid');
        };
        return {age,key,swatch,select};
      });
      const steady=tools.querySelector('.level-steady');
      const opacity=steady.querySelector('input'),changesOnly=steady.querySelector('button');
      let previousOpacity=100;
      function setOpacity(value) {
        o.steadyOpacity=value;
        o.ageOnly=false;
        saveColors();
      }
      opacity.oninput=()=>setOpacity(opacity.valueAsNumber);
      opacity.onpointerdown=()=>{if (o.steadyOpacity) previousOpacity=o.steadyOpacity;};
      changesOnly.onclick=()=>{
        if (o.steadyOpacity) previousOpacity=o.steadyOpacity;
        setOpacity(o.steadyOpacity ? 0 : previousOpacity);
      };
      const ageTools=tools.querySelector('.level-age');
      for (const button of ageTools.querySelectorAll('[data-rule]')) {
        button.onclick=()=>{
          o.ageRule=button.dataset.rule;
          if (!o.fresh && !o.old) o.fresh=true;
          saveColors();
        };
      }
      for (const button of ageTools.querySelectorAll('[data-age]')) {
        const key=button.dataset.age;
        button.onclick=()=>{
          o[key]=!o[key];
          if (key==='ageOnly' && o.ageOnly && !o.steadyOpacity) o.steadyOpacity=previousOpacity;
          if (!o.fresh && !o.old) o.ageOnly=false;
          saveColors();
        };
      }
      for (const input of ageTools.querySelectorAll('[data-tint]')) {
        const key=input.dataset.tint;
        input.oninput=()=>{
          o[key+'Color']=input.value;
          for (const item of ageControls) {
            if (item.age!==key) continue;
            o[item.key+'Color']=input.value;
            o[item.key+'Palette']='solid';
          }
          o[key]=true;
          levelInks.clear();
          saveColors();
        };
      }
      const visibility=tools.querySelector('.level-visibility');
      function setLevelRange(limit) {
        // The palette shortcut and the table share the same filter and reset path.
        o.hiddenLevels=limit<0?[]:[[0,limit]];
        restoreRangeInputs(o.hiddenLevels);
        levelInks.clear();
        saveColors();
      }
      if (levelGroups) {
        const bar=el('div',{className:'level-summary'});
        const colors=el('div',{className:'romb-control-group'});
        const levelsPanel=el('div',{className:'romb-control-group'});
        for (const [group,id,name] of [[colors,'colors','Цвета'],[levelsPanel,'levels','Уровни']]) {
          group.dataset.rombGroup=id;
          group.setAttribute('role','group');
          group.setAttribute('aria-label',name);
          group.append(el('div',{className:'romb-group-title',textContent:name}));
          bar.append(group);
        }
        const status=el('output',{id:'romb-level-visibility-status'});
        status.setAttribute('aria-live','polite');
        const all=paletteButton(colors,'Все уровни','Показать все уровни, сохранив остальные настройки',()=>setLevelRange(-1));
        all.setAttribute('aria-describedby',status.id);
        levelsPanel.append(status);
        levelGroups.append(bar);
        const bounds=filter.cloneNode(true);
        bounds.querySelector('span').remove();
        for (const field of bounds.querySelectorAll('input')) {
          const label=el('label',{textContent:field.placeholder});
          field.before(label);
          field.inputMode='numeric';
          field.placeholder=field===bounds.querySelector('input') ? '0' : '∞';
          label.append(field);
        }
        const [hide,show]=bounds.querySelectorAll('button');
        hide.remove();
        if (grid) {
          show.value='hide';
          show.textContent='Убрать';
          show.title='Исключить указанный диапазон из видимых уровней';
        } else show.title='Вернуть видимость только в указанном диапазоне';
        afterReturn=show;
        bindFilter(bounds);
        const [from,to]=bounds.querySelectorAll('input');
        const stats=el('output',{className:'level-stats'});
        status.after(stats);
        const track=el('div',{className:'level-interval',title:grid ?
          'Показать уровни между бегунками. Крайнее правое положение включает будущие уровни.' :
          'Уровни между бегунками скрываются сразу. Крайнее правое положение — без верхней границы.'});
        show.before(track);
        const handles=[from,to].map((field,i)=>{
          const handle=el('input',{type:'range',step:'1',min:'0'});
          handle.setAttribute('aria-label',field.getAttribute('aria-label'));
          handle.oninput=()=>adjust(i,handle.valueAsNumber);
          track.append(handle);
          return handle;
        });
        let limit=1, pointer, lastBins=null, peak=0, drawn, refreshCells, revealLevel;
        // Reserve one position after the highest level for an open upper bound.
        function drawRange() {
          const lo=Math.max(0,Math.min(limit-1,from.valueAsNumber || 0));
          const hi=to.value==='' ? limit : Math.max(lo,Math.min(limit,to.valueAsNumber));
          const state=lo+'/'+hi+'/'+limit;
          if (drawn===state) return;
          drawn=state;
          handles[0].max=Math.min(limit-1,hi);
          handles[1].max=limit;
          handles[1].min=lo;
          handles[0].value=lo;
          handles[1].value=hi;
          handles[1].setAttribute('aria-valuetext',hi===limit ? 'Без ограничения' : String(hi));
          track.style.setProperty('--lo',lo/limit);
          track.style.setProperty('--hi',hi/limit);
        }
        syncRange=()=>{
          const bins=current?.bins;
          if (lastBins!==bins) {
            lastBins=bins;
            peak=0;
            if (bins) for (const n of bins.keys()) peak=Math.max(peak,n);
            const info=bins?.size ? 'Ур. '+bins.size+' макс. '+peak : 'Нет уровней';
            if (stats.textContent!==info) {
              stats.textContent=info;
              stats.title=bins?.size ? 'Разных уровней в кадре с учётом скрытых — '+bins.size+'. Наибольший номер — '+peak : info;
            }
          }
          if (pointer) return;
          const high=to.valueAsNumber;
          limit=1+Math.min(lastLevel,Math.max(peak,from.valueAsNumber || 0,high===lastLevel ? 0 : high || 0));
          if (high===lastLevel) to.value='';
          drawRange();
          refreshCells?.();
        };
        // Rebuild from the independent filters on every change, never from
        // the previous drag position. Coalesce expensive repaints per frame.
        let fixedRanges=[], liveMask, rangePaint;
        function applySelection() {
          to.setCustomValidity('');
          if (!from.validity.valid || !to.validity.valid) return;
          const lo=from.valueAsNumber || 0, hi=to.value==='' ? lastLevel : to.valueAsNumber;
          if (lo>hi) {
            to.setCustomValidity('Конец диапазона меньше начала');
            return;
          }
          const selected=from.value==='' && to.value==='' ? fixedRanges.slice() : mergeRanges([...fixedRanges,[lo,hi]]);
          const next=grid ? complementRanges(selected) : selected;
          setBounds(from.value,to.value);
          if (next.length===o.hiddenLevels.length &&
              next.every(([a,b],i)=>o.hiddenLevels[i][0]===a && o.hiddenLevels[i][1]===b)) return;
          liveMask=o.hiddenLevels=next;
          levelInks.clear();
          rangePaint??=requestAnimationFrame(()=>{
            rangePaint=undefined;
            if (liveMask===o.hiddenLevels) saveColors();
          });
        }
        for (const field of [from,to]) field.addEventListener('input',()=>{
          applySelection();
          if (field.value!=='') revealLevel?.(field.valueAsNumber);
        });
        // Enter in a number input must not trigger the remaining submit button.
        bounds.addEventListener('keydown',e=>{
          if (e.key==='Enter' && e.target.matches('input')) {
            e.preventDefault();
            bounds.reportValidity();
          }
        });
        function adjust(i,n) {
          const handle=handles[i];
          const value=Math.max(+handle.min,Math.min(+handle.max,n));
          if (i===0) from.value=value;
          else to.value=value===limit ? '' : value;
          if (from.value==='') from.value=0;
          drawRange();
          applySelection();
          revealLevel?.(value);
        }
        function levelAt(e) {
          const box=track.getBoundingClientRect();
          return Math.round(limit*(e.clientX-box.left-8)/Math.max(1,box.width-16));
        }
        track.onpointerdown=e=>{
          if (!e.isPrimary || e.button!==0) return;
          e.preventDefault();
          const n=levelAt(e), [low,high]=handles.map(h=>h.valueAsNumber);
          if (e.shiftKey && levelRail?.closest('#romb-parity-strip')) {
            revealLevel(n);
            return;
          }
          const i=n*2===low+high ?
            Number(e.clientY>=track.getBoundingClientRect().top+track.clientHeight/2) : Number(n*2>low+high);
          pointer={id:e.pointerId,i};
          track.setPointerCapture(e.pointerId);
          handles[i].focus({preventScroll:true});
          adjust(i,n);
        };
        track.onpointermove=e=>{
          if (pointer?.id===e.pointerId) adjust(pointer.i,levelAt(e));
        };
        track.onlostpointercapture=e=>{
          if (pointer?.id!==e.pointerId) return;
          pointer=null;
          syncRange();
        };
        if (grid) {
          levelRail=el('div',{className:'level-rail'});
          const numbers=window.RhombParityStrip.numberRow(levelRail,{
            label:'Уровни',name:'Уровень',min:0,max:()=>Math.max(99,limit-1),
            state:n=>!levelHidden(n),active:()=>stripStep?.level,queue:()=>strip?.queue,
            startFresh:()=>!o.hiddenLevels.length,
            moveRange:n=>o.hiddenLevels.length && complementRanges(o.hiddenLevels).find(([a,b])=>a<=n && n<=b),
            apply(lo,hi,add,move){
              const marked=add && !o.hiddenLevels.length ? [] : complementRanges(o.hiddenLevels);
              const others=move ? withoutRange(marked,...move) : marked;
              fixedRanges=withoutRange(others,lo,hi);
              liveMask=o.hiddenLevels=complementRanges(add ? mergeRanges([...fixedRanges,[lo,hi]]) : fixedRanges);
              setBounds(add ? lo : '',add && hi!==lastLevel ? hi : '');
              levelInks.clear();
              saveColors();
            }
          });
          refreshCells=numbers.refresh;
          revealLevel=numbers.reveal;
          if (window.RhombLevelScale) {
            const scale=paletteButton(bounds,'Шкала','Шкала вложенной чётности. Выбрать числа или целые ряды',()=>{
              window.RhombLevelScale.open({
                peak, visible:n=>!levelHidden(n),
                apply(ranges) {
                  strip?.queue?.stop();
                  o.rankMix.enabled=false;
                  o.parityOnly=null;
                  // A row selection may contain both parities. Do not apply
                  // the strip's default odd thumbnail over this selection.
                  o.scaleSelection=true;
                  o.hiddenLevels=complementRanges(ranges);
                  levelInks.clear();
                  saveColors();
                }
              });
            });
            scale.className='gz-hx';
            scale.setAttribute('aria-haspopup','dialog');
          }
          // Keep the normal range inputs in the palette. The field has only
          // the two number rows until the user opens the optional queue.
          const queueButton=paletteButton(bounds,'Очередь','Показать или скрыть очередь автошага под разрядами',()=>{
            if (!strip?.isOpen()) strip?.open();
            showQueue(!levelRail.hasAttribute('data-queue'));
          });
          queueButton.className='gz-hx';
          queueButton.setAttribute('aria-controls','romb-level-queue');
          function showQueue(visible) {
            levelRail.toggleAttribute('data-queue',visible);
            queueButton.setAttribute('aria-expanded',String(visible));
            if (storage) try { localStorage.setItem(storage+'.queue-visible',visible ? '1' : '0'); } catch {}
          }
          let visible=false;
          if (storage) try { visible=localStorage.getItem(storage+'.queue-visible')==='1'; } catch {}
          showQueue(visible);
        }
        const editor=el('div',{id:'romb-level-list',hidden:true});
        const listButton=paletteButton(bounds,'Список','Цвета и видимость каждого уровня',()=>setList(!listOpen));
        listButton.setAttribute('aria-controls',editor.id);
        listButton.setAttribute('aria-expanded','false');
        colors.append(paletteList);
        levelsPanel.append(bounds,gradientColors);
        if (levelDock) {
          listButton.dataset.mark='☷';
          levelDock.append(listButton);
        }
        for (const button of [all,show,listButton]) button.classList.add('gz-hx');
        if (grid) {
          bar.hidden=true;
          for (const group of [colors,levelsPanel]) {
            group.classList.add('level-grid-item','level-grid-palette');
            gridItems.push(group);
            grid.append(group);
          }
        } else window.MayatnikRhombGroups.mount([colors,levelsPanel],'romb-level-summary');
        levelGroups.append(editor);
        editor.setAttribute('role','dialog');
        editor.innerHTML=`
          <div class="level-grip"><span>Список уровней</span><button type="button" aria-label="Свернуть список уровней">×</button></div>
          <form>
            <button type="button" aria-label="Предыдущие уровни">‹</button>
            <label>№ <input type="number" min="0" step="1" value="0" inputmode="numeric" aria-label="Перейти к уровню"></label>
            <output></output>
            <button type="button" aria-label="Следующие уровни">›</button>
          </form>
          <div class="level-rows" tabindex="0" aria-label="Цвета и видимость по уровням">
            <table><thead><tr><th>№</th><th><div class="level-swatches"><span>0</span><span>1</span></div></th>
              <th><button type="button" data-user-label title="Вернуть общую раскраску всех уровней">Авто</button></th>
              <th title="Показывать уровень">Вкл</th></tr></thead><tbody></tbody></table>
          </div>`;
        const nav=editor.querySelector('form'), jump=nav.querySelector('input'), maximum=nav.querySelector('output');
        const [prev,next]=nav.querySelectorAll('button');
        const scroll=editor.querySelector('.level-rows'), listBody=editor.querySelector('tbody');
        editor.querySelector('th button').onclick=autoColors;
        // Keep DOM size bounded even if a preset contains a very high isolated level.
        const rows=new Map(), pageSize=64;
        let selected=0, highest=0;
        syncLevelList=()=>{
          if (!listOpen || levelGroups.hidden) return;
          highest=0;
          if (current) for (const n of current.bins.keys()) highest=Math.max(highest,n);
          for (const colors of [o.zeroColors,o.colors])
            for (const n of Object.keys(colors)) highest=Math.max(highest,Number(n));
          selected=Math.min(selected,highest);
          const first=selected-selected%pageSize, last=Math.min(highest,first+pageSize-1);
          if (jump.max!==String(highest)) {
            jump.max=highest;
            maximum.textContent='из '+highest;
          }
          if (document.activeElement!==jump && jump.value!==String(selected)) jump.value=selected;
          prev.disabled=first===0;
          next.disabled=last===highest;
          for (const [n,entry] of rows) if (n<first || n>last) {
            entry.row.remove();
            rows.delete(n);
          }
          for (let n=first;n<=last;n++) {
            let entry=rows.get(n);
            if (!entry) {
              entry=addLevel(n,rows);
              listBody.append(entry.row);
            }
            syncLevelRow(n,entry);
            entry.row.toggleAttribute('data-absent',!current?.bins.has(n));
            entry.row.toggleAttribute('data-selected',n===selected);
          }
        };
        function go(n) {
          if (!listOpen || levelGroups.hidden || !Number.isInteger(n)) return;
          selected=Math.max(0,Math.min(n,highest));
          syncLevelList();
          jump.value=selected;
          scroll.scrollTop=rows.get(selected).row.offsetTop-listBody.rows[0].offsetTop;
        }
        prev.onclick=()=>go(selected-selected%pageSize-pageSize);
        next.onclick=()=>go(selected-selected%pageSize+pageSize);
        nav.onsubmit=e=>{
          e.preventDefault();
          if (jump.value!=='') go(jump.valueAsNumber);
        };
        jump.onchange=()=>{if (jump.value!=='' && jump.validity.valid) go(jump.valueAsNumber);};
        const grip=editor.querySelector('.level-grip');
        grip.querySelector('button').onclick=()=>closeLevelList();
        let savedWindow;
        function placeWindow({left,top,width,height}) {
          width=Math.min(innerWidth,Math.max(238,width));
          height=Math.min(innerHeight,Math.max(110,height));
          left=Math.max(0,Math.min(left,innerWidth-width));
          top=Math.max(0,Math.min(top,innerHeight-height));
          Object.assign(editor.style,{width:width+'px',height:height+'px',left:left+'px',top:top+'px'});
        }
        function dragWindow(handle,edge) {
          handle.addEventListener('pointerdown',e=>{
            if (!e.isPrimary || e.button!==0 || e.target.closest('button')) return;
            e.preventDefault();
            e.stopPropagation();
            const box=editor.getBoundingClientRect();
            handle.setPointerCapture(e.pointerId);
            handle.onpointermove=event=>{
              if (event.pointerId!==e.pointerId) return;
              const dx=event.clientX-e.clientX,dy=event.clientY-e.clientY;
              let {left,right,top,bottom}=box;
              if (edge.includes('w')) left=Math.max(0,Math.min(right-238,left+dx));
              if (edge.includes('e')) right=Math.min(innerWidth,Math.max(left+238,right+dx));
              if (edge.includes('n')) top=Math.max(0,Math.min(bottom-110,top+dy));
              if (edge.includes('s')) bottom=Math.min(innerHeight,Math.max(top+110,bottom+dy));
              if (!edge) {left+=dx;right+=dx;top+=dy;bottom+=dy;}
              placeWindow({left,top,width:right-left,height:bottom-top});
              savedWindow=editor.getBoundingClientRect();
            };
            handle.onlostpointercapture=()=>{handle.onpointermove=null;};
          });
        }
        dragWindow(grip,'');
        for (const edge of ['n','s','e','w','nw','ne','sw','se']) {
          const handle=el('div',{className:'level-resize'+(edge.length===2?' corner':'')});
          handle.dataset.edge=edge;
          handle.style.cursor=edge+'-resize';
          editor.append(handle);
          dragWindow(handle,edge);
        }
        function setList(open) {
          listOpen=open;
          editor.hidden=!open;
          editor.style.width='';
          editor.setAttribute('aria-label','Цвета и видимость каждого уровня');
          listButton.setAttribute('aria-expanded',String(open));
          listButton.textContent=open?'Свернуть':'Список';
          if (open) {
            change(true);
            syncLevelList();
          }
          positionGroups();
        }
        closeLevelList=()=>{
          setList(false);
          listButton.focus({preventScroll:true});
        };
        paletteBounds=()=>{
          const b=levelsPanel.getBoundingClientRect();
          if (!bar.hasAttribute('data-joined')) return b;
          const a=colors.getBoundingClientRect();
          return {left:a.left,right:b.right,top:b.top,bottom:Math.max(a.bottom,b.bottom),
            width:b.right-a.left,height:Math.max(a.height,b.height)};
        };
        placeLevelList=()=>{
          if (!listOpen) return;
          if (savedWindow) return placeWindow(savedWindow);
          const box=paletteBounds(), width=editor.offsetWidth, room=innerWidth-width;
          const right=box.right+2<=room, left=box.left>=width+2;
          const below=innerHeight-box.bottom-2, above=box.top-2;
          const space=right || left ? innerHeight : Math.max(below,above,140);
          const h=Math.min(440,innerHeight,space);
          const x=right ? box.right+2 : left ? box.left-width-2 : box.right-width;
          const y=right || left ? box.top : below>=above ? box.bottom+2 : box.top-h-2;
          placeWindow({left:x,top:y,width,height:h});
          if (editor.offsetWidth) savedWindow=editor.getBoundingClientRect();
        };
        if (grid) {
          repositionPalettes=placeLevelList;
          grid.addEventListener('romb-tab-layout',placeLevelList);
          grid.addEventListener('scroll',placeLevelList);
        } else repositionPalettes=window.RhombParityStrip.bindPair({
          panel:bar,columns:[colors,levelsPanel],handle:'.zgh-head',
          key:()=> 'romb-level-panel-position',
          frame(){
            if (levelGroups.hidden || !bar.offsetWidth) return null;
            const {left:x,top:y}=bar.getBoundingClientRect();
            return {x,y,width:document.documentElement.clientWidth,height:innerHeight,initial:{x,y}};
          },
          onPlace(){placeLevelList();strip?.reposition();}
        });
        let previous, previousSettings;
        syncLevelSummary=()=>{
          syncRange();
          const ranges=o.hiddenLevels;
          if (previous===ranges) return;
          const selected=grid ? complementRanges(ranges) : ranges;
          if (previousSettings!==o || (grid && ranges!==liveMask)) {
            restoreRangeInputs(ranges);
            previousSettings=o;
          }
          if (ranges!==liveMask) {
            // Preserve all independent intervals outside the editable one.
            const lo=from.valueAsNumber || 0, hi=to.value==='' ? lastLevel : to.valueAsNumber;
            fixedRanges=selected.some(([a,b])=>a<=lo && hi<=b) ? withoutRange(selected,lo,hi) : selected;
            liveMask=ranges;
          }
          previous=ranges;
          const full=ranges.length===1 && ranges[0][0]===0 && ranges[0][1]===lastLevel;
          bar.dataset.mask=full?'all':ranges.length?'some':'none';
          if (grid) colors.dataset.mask=levelsPanel.dataset.mask=bar.dataset.mask;
          const list=selected.map(([a,b])=>a===b ? String(a) : a+'–'+(b===lastLevel?'∞':b)).join(', ');
          if (grid) {
            status.textContent=full ? 'Нет видимых' : !ranges.length ? 'Видны все' :
              list.length<=9 ? 'Видны '+list : 'Видна часть';
            status.title=full ? 'Нет видимых уровней. Нажмите «Все уровни» или отметьте номера на шкале.' :
              ranges.length ? 'Видимые уровни — '+list : 'Видны все уровни. Выделите первый диапазон на шкале.';
            return;
          }
          const short=(ranges.length===1 && ranges[0][0]===ranges[0][1] ? 'Скрыт ' : 'Скрыты ')+list;
          status.textContent=full ? 'Скрыты все' : !ranges.length ? 'Нет скрытых' :
            short.length<=15 ? short : 'Часть скрыта';
          status.title=full ? 'Скрыты все уровни. Нажмите «Все уровни», чтобы вернуть их.' :
            ranges.length ? 'Скрытые уровни — '+list : 'Фильтр уровней снят';
        };
      }
      for (const limit of [1,79,119,-1]) {
        const label=limit<0?'Все':'Без 0–'+limit;
        const hint=limit<0?'Показать все уровни':'Показать с уровня '+(limit+1)+'. Остальные слить с фоном';
        const button=paletteButton(visibility,label,hint,()=>setLevelRange(limit));
        button.dataset.hideThrough=limit;
      }
      // Saved palettes belong to the browser, independently of the open scene.
      const presetKey=storage+'.palettes';
      function presetsInBrowser() {
        try {
          const list=JSON.parse(localStorage.getItem(presetKey));
          if (Array.isArray(list)) return list.filter(p=>typeof p?.name==='string');
        } catch {}
        return [];
      }
      function writePresets(list) {
        try { localStorage.setItem(presetKey,JSON.stringify(list)); }
        catch { range.ownerDocument.defaultView.alert('Не удалось сохранить заготовку.');return; }
        renderPresets();
      }
      let stripButton, quickList, closePresetMenu, placePresetMenu;
      function renderPresets() {
        const items=presetsInBrowser();
        for (const list of [saved,quickList]) {
          if (!list) continue;
          list.replaceChildren();
          for (const item of items) {
            const group=el('span');
            const apply=paletteButton(group,item.name,'Применить палитры, разряды, градиенты и видимость',()=>{
              Object.assign(o,colorSettings(item));
              restoreRangeInputs(o.hiddenLevels);
              levelInks.clear();
              saveColors();
              if (list===quickList) closePresetMenu();
            });
            const remove=paletteButton(group,'×','Удалить '+item.name,()=>{
              if (list.ownerDocument.defaultView.confirm('Удалить заготовку «'+item.name+'»?'))
                writePresets(presetsInBrowser().filter(p=>p.name!==item.name));
            });
            remove.setAttribute('aria-label',remove.title);
            if (levelDock && list===quickList) {
              apply.removeAttribute('title');
              apply.setAttribute('aria-label',item.name);
              const label=item.name.replace(/^Схема (\d+)$/, '$1');
              apply.replaceChildren(el('span',{textContent:label}));
              remove.removeAttribute('title');
            }
            list.append(group);
          }
        }
      }
      const savePalette=paletteButton(range,'+ Сохранить','Сохранить цвета нулей и единиц, яркость и скрытые уровни',()=>{
        const win=presets.ownerDocument.defaultView, list=presetsInBrowser();
        const name=win.prompt('Название расцветки','Схема '+(list.length+1))?.trim();
        if (!name || (list.some(p=>p.name===name) && !win.confirm('Заменить «'+name+'»?'))) return;
        writePresets([...list.filter(p=>p.name!==name),{name,...colorSettings(o)}]);
      });
      savePalette.className='level-save';
      range.insertBefore(savePalette,status);
      if (levelGroups) {
        const board=document.getElementById('romb-board');
        // These are the original controls, shared with the field and its palettes.
        const settings=el('div',{className:'parity-settings'});
        if (grid) {
          presets.remove();
          zeros.remove();
        } else for (const bit of [1,0]) {
          const section=bit ? presets : zeros;
          const title=section.querySelector('b');
          title.className='level-branch-title';
          title.textContent=bit ? '1 · Нечётные' : '0 · Чётные';
          section.id='romb-level-branch-'+bit;
          const branch=el('div',{className:'level-branch'});
          branch.dataset.bit=bit;
          branch.append(title,section);
          settings.append(branch);
        }
        const pickerLabel=el('label',{className:'level-zero-picker',textContent:'Цвет 0'});
        pickerLabel.append(picker);
        const zeroTools=el('div',{className:'parity-zero'});
        zeroTools.append(pickerLabel);
        if (!grid) zeroTools.append(zeros.querySelector('[data-zero-palette="solid"]'));
        zeroTools.append(linked,brightness);
        if (grid) {
          linked.classList.add('gz-hx');
          paletteList.after(zeroTools);
        } else settings.append(zeroTools);
        strip=window.RhombParityStrip.mount({
          board,settings,levelGroups,levelDock,afterReturn,levelRail,paletteBounds,grid,gridItems,redraw,traceFieldOutline,bitAt,originalInk,
          outsideParity,
          setActive(active,plain=false){
            if (active) heldView=null;
            else if (stripActive && o.mode==='levels') {
              // Show the full coloured field without changing the live strip selection.
              heldView=plain ? {plain:true,part:null,mono:false,mix:false} :
                {mono:monochrome(),level:stripStep?.level,part:singlePart(),mix:mixing(),
                ranges:o.hiddenLevels,selection:o.parityOnly,ranks:o.rankMix};
            }
            stripActive=!!grid && active;
          },
          options:()=>({...o,monochrome:monochrome(),parityOnly:singlePart(),mixing:mixing(),queueLevel:stripStep?.level}),
          setMix(masks,enabled){
            o.rankMix={masks,enabled};
            saveColors();
          },
          activateStep(step,inFrame){
            if (step===stripStep) return;
            stripStep=step;
            if (!inFrame) { syncRange?.(); syncDepths(); redraw(); }
          },
          previewStorage:grid && storage ? storage+'.strip' : null,
          onOpenChange(open) {
            stripButton.setAttribute('aria-pressed',String(open));
            syncDepths();
            if (grid || (open && !current?.sources.length)) change(true);
          },
          select(part) {
            o.scaleSelection=false;
            o.parityOnly=part && {...part,fixed:true};
            // In the on-field grid, the unfiltered card is the raw B/W source.
            const showOriginal=!!grid && part===null;
            if (showOriginal) o.rankMix.enabled=false;
            saveColors(showOriginal);
          },
          colour(n,bit) {
            const one=colorAt(n);
            return (0xff000000|fromHex(bit ? one : zeroAt(n,one)))>>>0;
          }
        });
        quickList=el('div',{className:'level-saved'});
        const actions=levelDock || el('div',{className:'level-palette-actions'});
        actions.setAttribute('role','group');
        actions.setAttribute('aria-label','Общие действия с палитрами');
        if (levelDock) {
          const menu=el('div',{id:'romb-palette-menu',hidden:true});
          menu.setAttribute('role','group');
          menu.setAttribute('aria-label','Палитры в браузере');
          const save=paletteButton(menu,'','Сохранить текущую палитру',savePalette.onclick);
          save.append(el('span',{textContent:'Сохр.'}));
          save.setAttribute('aria-label',save.title);
          save.removeAttribute('title');
          menu.append(quickList);
          levelGroups.append(menu);
          const presetsButton=paletteButton(actions,'Пресеты','Список палитр в этом браузере',()=>{
            if (!menu.hidden) return closePresetMenu();
            renderPresets();
            menu.hidden=false;
            presetsButton.setAttribute('aria-expanded','true');
            placePresetMenu();
            menu.scrollTop=0;
          });
          presetsButton.setAttribute('aria-controls',menu.id);
          presetsButton.setAttribute('aria-expanded','false');
          presetsButton.dataset.mark='★';
          for (const item of actions.children) {
            item.dataset.userLabel='';
            if (item.title) item.setAttribute('aria-description',item.title);
            item.removeAttribute('title');
          }
          closePresetMenu=()=>{
            menu.hidden=true;
            presetsButton.setAttribute('aria-expanded','false');
          };
          placePresetMenu=()=>{
            if (menu.hidden) return;
            const rect=presetsButton.getBoundingClientRect();
            const span=Math.max(rect.width,rect.height), depth=Math.min(rect.width,rect.height);
            const above=rect.top>innerHeight-rect.bottom;
            menu.toggleAttribute('data-above',above);
            menu.style.width=span+'px';
            menu.style.setProperty('--depth',depth+'px');
            menu.style.left=Math.max(0,Math.min(rect.left+(rect.width-span)/2,innerWidth-span))+'px';
            menu.style.top=above ? 'auto' : rect.bottom+2+'px';
            menu.style.bottom=above ? innerHeight-rect.top+2+'px' : 'auto';
            menu.style.maxHeight=Math.max(0,(above ? rect.top : innerHeight-rect.bottom)-2)+'px';
          };
          menu.addEventListener('wheel',e=>e.stopPropagation());
          document.addEventListener('pointerdown',e=>{
            if (!menu.hidden && !menu.contains(e.target) && !presetsButton.contains(e.target)) closePresetMenu();
          },true);
          document.addEventListener('keydown',e=>{
            if (menu.hidden || e.key!=='Escape') return;
            e.stopPropagation();
            closePresetMenu();
            presetsButton.focus({preventScroll:true});
          },true);
        } else {
          const presetDialog=el('dialog',{id:'romb-colour-presets'});
          closePresetMenu=()=>presetDialog.close();
          presetDialog.setAttribute('aria-label','Пресеты палитр в этом браузере');
          presetDialog.addEventListener('keydown',event=>event.stopPropagation());
          const head=el('header');
          head.append(el('strong',{textContent:'Палитры в браузере'}));
          paletteButton(head,'+ Сохранить','Сохранить текущую палитру',savePalette.onclick);
          paletteButton(head,'×','Закрыть',closePresetMenu);
          presetDialog.append(head,quickList);
          board.append(presetDialog);
          gradientColors.before(actions);
          paletteButton(actions,'Сохранить','Сохранить настройки обеих палитр в браузере',savePalette.onclick);
          paletteButton(actions,'Пресеты','Список палитр в этом браузере',()=>{
            renderPresets();
            presetDialog.showModal();
          });
          for (const button of actions.children) button.classList.add('gz-hx');
        }
        stripButton=el('button',{id:'romb-parity-launcher',type:'button',hidden:true,onclick:strip.open});
        stripButton.toggleAttribute('data-level-pair',!!grid);
        stripButton.innerHTML='<span aria-hidden="true">Л</span>';
        stripButton.dataset.userLabel='';
        stripButton.setAttribute('aria-label','Показать или скрыть ленту разрядов на поле');
        if (grid) stripButton.setAttribute('aria-description','Esc — закрыть ленту и оставить выбранную раскраску на поле.');
        stripButton.setAttribute('aria-controls','romb-parity-strip');
        stripButton.setAttribute('aria-pressed','false');
        window.addEventListener('storage',e=>{if (e.key===presetKey) renderPresets();});
      }
      renderPresets();
      const toggle=table.querySelector('.level-five'), wait=table.querySelector('.level-wait');
      if (!levelsOnly) {
        const resetLevels=paletteButton(range,'Сброс',
          'Вернуть настройки «Уровни 1» по умолчанию. Текущий кадр и сохранённые схемы останутся',()=>{
            Object.assign(o,colorSettings());
            levelInks.clear();
            previousOpacity=o.steadyOpacity;
            setBounds('','');
            quantity.value='';
            if (!exportJob) status.textContent='';
            five=false;
            fillHistory();
            scroller.scrollLeft=0;
            saveColors();
          });
        resetLevels.setAttribute('aria-label','Сбросить настройки «Уровни 1» по умолчанию');
        range.insertBefore(resetLevels,savePalette);
      }
      // Retain counts only. The underlying bit planes are reused by the player.
      function remember(number,bins) {
        recent.set(number,bins);
        for (const n of recent.keys()) if (n>number || n<number-4) recent.delete(n);
      }
      rememberLevel=(source,number)=>{
        if (isOpen() && o.mode==='levels') remember(number,countLevels([source]));
      };
      // The controls stay live on the field even when no table rows are requested.
      function syncPalettes() {
        syncLevelSummary?.();
        syncLevelList?.();
        for (const sync of bitVisibility) sync();
        for (const b of (gridItems[0] || levelGroups || presets).querySelectorAll('[data-palette]'))
          b.setAttribute('aria-pressed',String(!hidesBit(1) && b.dataset.palette===o.levelPalette));
        for (const b of zeroButtons)
          b.setAttribute('aria-pressed',String(!hidesBit(0) && b.dataset.zeroPalette===o.zeroPalette));
        if (picker.value!==o.zeroColor) picker.value=o.zeroColor;
        picker.toggleAttribute('data-apply-solid',o.zeroPalette!=='solid' || hidesBit(0));
        brightness.hidden=o.zeroPalette!=='linked';
        slider.value=o.zeroBrightness;
        brightness.querySelector('span').textContent=o.zeroBrightness+'%';
        for (const sync of gradientSync) sync();
        return syncDepths();
      }
      function renderTable() {
        const depths=syncPalettes();
        const depthKey=depths.join('/');
        if (!current || !isOpen()) return;
        const {kind,number}=current;
        const columns=five ? Math.min(5,number+1) : 1;
        captionOutput.textContent=kind+' '+number;
        toggle.textContent=kind==='Проход' ? '5 проходов' : '5 кадров';
        toggle.setAttribute('aria-pressed',String(five));
        quantity.max=number+1;
        range.querySelector('span').textContent=kind==='Проход' ? 'Проходов' : 'Кадров';
        for (const {key,swatch,select} of ageControls) {
          if (swatch.value!==o[key+'Color']) swatch.value=o[key+'Color'];
          if (swatch.dataset.paletteKey!==o[key+'Palette']) {
            swatch.dataset.paletteKey=o[key+'Palette'];
            select.value=o[key+'Palette'];
            swatch.classList.toggle('has-palette',select.value!=='solid');
            swatch.style.setProperty('--swatches',strips[select.value] || '');
          }
        }
        opacity.value=o.steadyOpacity;
        steady.querySelector('span').textContent=o.steadyOpacity+'%';
        changesOnly.setAttribute('aria-pressed',String(o.steadyOpacity===0));
        for (const b of ageTools.querySelectorAll('[data-age]')) {
          b.setAttribute('aria-pressed',String(o[b.dataset.age]));
          b.disabled=b.dataset.age==='ageOnly' && !o.fresh && !o.old;
        }
        for (const input of ageTools.querySelectorAll('[data-tint]')) {
          const color=o[input.dataset.tint+'Color'];
          if(input.value!==color) input.value=color;
        }
        for (const b of ageTools.querySelectorAll('[data-rule]'))
          b.setAttribute('aria-pressed',String(o.ageRule===b.dataset.rule));
        const hidden=o.hiddenLevels;
        const limit=!hidden.length ? -1 : hidden.length===1 && hidden[0][0]===0 ? hidden[0][1] : null;
        for (const b of visibility.children)
          b.setAttribute('aria-pressed',String(Number(b.dataset.hideThrough)===limit));
        const visible=new Set([...Object.keys(o.colors),...Object.keys(o.zeroColors)].map(Number));
        while (frames.cells.length>4+columns) {
          frames.deleteCell(-1); bits.deleteCell(-1); bits.deleteCell(-1);
        }
        for (let i=0;i<columns;i++) {
          if (!frames.cells[4+i]) {
            frames.append(el('th',{colSpan:2,scope:'colgroup'}));
            bits.append(el('th',{textContent:'0',className:'zero'}),el('th',{textContent:'1',className:'one'}));
          }
          frames.cells[4+i].textContent=number-i;
          const bins=recent.get(number-i);
          if (bins) for (const n of bins.keys()) visible.add(n);
        }
        for (const [n,entry] of lines) if (!visible.has(n)) {entry.row.remove();lines.delete(n);}
        let next=tbody.firstElementChild;
        for (const n of [...visible].sort((a,b)=>a-b)) {
          const entry=lines.get(n)??addLevel(n);
          const {row}=entry;
          if (row.groupDepth!==depthKey) {
            row.groupDepth=depthKey;
            const labels=depths.map((depth,bit)=>depth && (bit+' · группа '+(n%(2**depth))+
              ' · разряд '+depth+' = '+((n >>> (depth-1))&1))).filter(Boolean);
            if (labels.length) row.cells[0].title=labels.join('\n');
            else row.cells[0].removeAttribute('title');
          }
          if (row!==next) tbody.insertBefore(row,next);
          next=row.nextElementSibling;
          while (row.cells.length>4+2*columns) row.deleteCell(-1);
          for (let i=0;i<columns;i++) {
            const bins=recent.get(number-i), counts=bins?.get(n);
            showCount(row,4+2*i,0,bins ? counts?.[0] : '…');
            showCount(row,5+2*i,1,bins ? counts?.[1] : '…');
          }
          syncLevelRow(n,entry);
        }
      }
      // Reconstruct missing frames after a jump without seeking the visible player.
      function fillHistory() {
        stopHistory();
        wait.textContent='';
        if (!five || !current || !current.number) return;
        const {kind,number}=current, first=Math.max(0,number-4);
        let missing=first;
        while (missing<number && recent.has(missing)) missing++;
        if (missing===number) return;
        const job=historyJob=new AbortController();
        const timer=setTimeout(async()=>{
          wait.textContent='Расчёт…';
          try {
            await replayLevels(kind,missing,number,job.signal,(n,sources)=>{
              if (!job.signal.aborted && !recent.has(n)) recent.set(n,countLevels(sources));
            },true);
            if (!job.signal.aborted) { wait.textContent='';renderTable(); }
          } catch (error) {
            if (!job.signal.aborted) wait.textContent=error.message;
          }
        },120);
        job.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
      }
      toggle.onclick=()=>{
        five=!five;
        renderTable();
        fillHistory();
        scroller.scrollLeft=0;
      };
      paintTable=()=>{
        remember(current.number,current.bins);
        if (!exportJob) status.textContent='';
        fillHistory();
        renderTable();
      };
      range.onsubmit=async event=>{
        event.preventDefault();
        if (exportJob) { exportJob.abort(); return; }
        if (!current) return;
        const {kind,number:last,bins}=current;
        const first=quantity.value==='' ? 0 : last+1-quantity.valueAsNumber;
        if (!Number.isSafeInteger(first) || first<0 || first>last) return;
        const job=exportJob=new AbortController();
        quantity.disabled=true;
        download.textContent='Стоп';
        status.textContent='Расчёт…';
        // Replay forwards once, keeping only the CSV rows. A blank field still has a frame.
        const rows=[];
        function add(n,bins) {
          const levels=[...bins.keys()].sort((a,b)=>a-b);
          rows.push(levels.length ? levels.map(level=>[n,level,...bins.get(level)].join(';')+'\r\n').join('') : n+';;0;0\r\n');
        }
        try {
          if (first<last) await replayLevels(kind,first,last,job.signal,(n,sources)=>{
            job.signal.throwIfAborted();
            add(n,countLevels(sources));
            status.textContent=rows.length+' / '+(last-first+1);
          });
          job.signal.throwIfAborted();
          add(last,bins);
          rows.push('\uFEFF'+kind+';Уровень;0;1\r\n');
          const file=new Blob(rows.reverse(),{type:'text/csv;charset=utf-8'});
          const url=URL.createObjectURL(file);
          const link=range.ownerDocument.createElement('a');
          link.href=url;
          link.download='romb-levels-'+(kind==='Проход'?'passes':'frames')+'-'+last+'-'+first+'.csv';
          range.append(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),60000);
          status.textContent='CSV · '+last+' → '+first;
        } catch (error) {
          status.textContent=job.signal.aborted ? 'Отменено' : error.message;
        } finally {
          exportJob=null;
          download.textContent='Скачать';
          quantity.disabled=false;
        }
      };
      range.addEventListener('input',()=>{status.textContent='';});
      table.addEventListener('close',()=>{stopHistory();exportJob?.abort();});
      table.querySelector('.level-auto').onclick=autoColors;
      // Leave the fallback dialog in the board so fullscreen layout changes
      // never pull the live rows and controls out of their own window.
      function parkTable() {
        popup=null;
        exportJob?.abort();
        stopHistory();
        table.append(handle,range,tools,scroller);
        syncTableButton();
      }
      function closeTable() {
        if (popup) {
          const child=popup;
          parkTable();
          child.close();
        } else if (table.open) table.close();
      }
      function escape(e) {
        if (e.key!=='Escape') return;
        e.preventDefault();
        e.stopPropagation();
        closeTable();
      }
      function openTable() {
        const data=document.documentElement.dataset;
        const width=Math.min(screen.availWidth,Math.max(280,Number(data.levelsWidth)||540));
        const height=Math.min(screen.availHeight,Math.max(180,Number(data.levelsHeight)||720));
        const child=window.open('','_blank','popup,resizable=yes,scrollbars=yes,width='+width+',height='+height);
        if (!child) { table.show(); return; }
        popup=child;
        function rememberSize() {
          if (popup!==child || levelsOnly || !child.innerWidth || !child.innerHeight) return;
          data.levelsWidth=child.innerWidth;
          data.levelsHeight=child.innerHeight;
        }
        child.addEventListener('resize',rememberSize);
        rememberSize();
        const doc=child.document;
        window.ZerkColor.install(doc);
        doc.documentElement.lang='ru';
        doc.title=levelsOnly?'Уровни 1 · Плеер':'Уровни 1 · Ромб‑2';
        const style=doc.createElement('style');
        style.textContent=css.textContent+`
          @font-face{font-family:"Zerk Teletype";src:url("../_fonts/ZerkTeletype.ttf") format("truetype");font-display:swap}
          html,body{margin:0;height:100%;overflow:hidden;background:#0c1923;color-scheme:dark}
          body *{font-family:"Zerk Teletype",monospace!important;font-synthesis:none}
          #romb-level-table{display:flex;flex-direction:column;gap:2px;position:static;
            width:100%;height:100%;max-height:none;border:0;box-shadow:none}
          #romb-level-table .level-scroll{flex:1}
          #romb-level-table .level-head,#romb-level-table .level-head:active{cursor:default}
        `;
        doc.head.append(style);
        const host=doc.createElement('main');
        host.id=table.id;
        doc.body.append(host);
        host.append(handle,range,tools,scroller);
        doc.addEventListener('keydown',escape);
        child.addEventListener('pagehide',()=>{if (popup===child) parkTable();},{once:true});
        scroller.focus({preventScroll:true});
      }
      table.querySelector('.level-close').onclick=closeTable;
      document.addEventListener('click',e=>{
        if (table.open && !table.contains(e.target) && !levelGroups?.contains(e.target) && !gridItems.some(group=>group.contains(e.target)) && !stripButton?.contains(e.target) &&
            !tableButton?.contains(e.target) && !levels.contains(e.target)) table.close();
      },true);
      window.addEventListener('pagehide',closeTable);
      if (levelGroups) {
        // Only the palette summary and level list stay with the field.
        levelGroups.id='romb-level-groups';
        levelGroups.hidden=true;
        levelGroups.setAttribute('role','group');
        levelGroups.setAttribute('aria-label','Палитры уровней нулей и единиц');
        positionGroups=()=>{
          if (levelGroups.hidden || !levels.offsetWidth) return;
          const edge=levels.dataset.tabEdge;
          levelGroups.dataset.edge=stripButton.dataset.tabEdge=edge;
          if (levelDock) {
            // The two halves share a base even when the tab is dragged to a corner.
            const side=edge==='left' || edge==='right';
            const box=levels.getBoundingClientRect();
            const span=side ? box.height : box.width;
            const depth=parseFloat(levels.style.getPropertyValue('--tab-depth')) || (side ? box.width : box.height);
            let start=side ? box.top : box.left;
            let cross=edge==='top' ? box.bottom : edge==='bottom' ? box.top-depth :
              edge==='left' ? box.right : box.left-depth;
            const space=side ? innerHeight : document.documentElement.clientWidth;
            const actions=[...levelDock.children].filter(item=>!item.hidden);
            // The three diamonds of the constructor extend 32px beyond the exit on each side.
            // Keep the palette together and clear of them, even after dragging either tab.
            const exit=document.getElementById('romb-builder-exit');
            if(exit && !exit.hidden && exit.dataset.edge===edge) {
              const rect=exit.getBoundingClientRect();
              const lo=(side?rect.top:rect.left)-36,hi=(side?rect.bottom:rect.right)+36;
              const pad=Math.ceil(actions.length/2)*(span/2+2);
              if(start-pad<hi && start+span+pad>lo) {
                const right=hi+pad,left=lo-pad-span;
                if(right+span+pad<=space && (left<pad || start>=lo)) start=right;
                else if(left>=pad) start=left;
                else cross+=(edge==='top' || edge==='left' ? 1 : -1)*34;
              }
            }
            stripButton.style.setProperty('--pair-span',span+'px');
            stripButton.style.setProperty('--pair-depth',depth+'px');
            stripButton.style.left=(side ? cross+depth/2 : start+span/2)+'px';
            stripButton.style.top=(side ? start+span/2 : cross+depth/2)+'px';

            // Alternate the triangles at half-width intervals. The nearest
            // one follows the sloping side of the strip half of the diamond.
            const count=actions.length, preferred=Math.ceil(count/2), gap=2, tail=space-start-span;
            // Keep both pairs balanced unless an edge would cut off a button.
            let before=0, pitch=0;
            for (let i=0;i<=count;i++) {
              const fits=Math.min(span/2+gap,i ? start/i : Infinity,i<count ? tail/(count-i) : Infinity);
              if (fits>pitch || (fits===pitch && Math.abs(i-preferred)<Math.abs(before-preferred))) {
                before=i;
                pitch=fits;
              }
            }
            // Keep the diamond full size even if a narrow viewport limits
            // the width of the four actions. Only subsequent steps get shorter.
            actions.forEach((button,i)=>{
              const left=i<before, step=left ? before-1-i : i-before;
              const distance=span/2+gap+step*pitch;
              button.style.setProperty('--along',(left ? -distance : distance)+'px');
              button.toggleAttribute('data-inward',step%2===1);
            });
            levelDock.style.setProperty('--action-span',Math.max(1,2*(pitch-gap))+'px');
            levelDock.style.setProperty('--action-depth',depth+'px');
            levelDock.dataset.edge=edge;
            levelDock.style.left=stripButton.style.left;
            levelDock.style.top=stripButton.style.top;
            placePresetMenu();
            placeLevelList();
            return;
          }
          const tip=dockTabPanel(levels,stripButton.offsetWidth,stripButton.offsetHeight);
          stripButton.style.left=tip.x+'px';
          stripButton.style.top=tip.y+'px';
          const free=edge==='bottom' ? tip.y-2 : edge==='top' ? innerHeight-tip.y-stripButton.offsetHeight-2 : innerHeight;
          levelGroups.style.setProperty('--level-space',Math.max(0,free)+'px');
          const pos=dockTabPanel(stripButton,levelGroups.offsetWidth,levelGroups.offsetHeight);
          levelGroups.style.left=pos.x+'px';
          levelGroups.style.top=pos.y+'px';
          repositionPalettes();
        };
        levels.after(stripButton,levelGroups);
        window.addEventListener('resize',positionGroups);
        const groupSize=new ResizeObserver(positionGroups);
        groupSize.observe(levelGroups);
        groupSize.observe(stripButton);
        // Opening a separate window hides one action. Close its slot immediately.
        if (levelDock) new MutationObserver(positionGroups).observe(levelDock,{
          childList:true,subtree:true,attributes:true,attributeFilter:['hidden']
        });
        document.getElementById('romb-controls').addEventListener('romb-top-tabs-moved',positionGroups);
        const builderExit=document.getElementById('romb-builder-exit');
        if(builderExit) groupSize.observe(builderExit);
        for (const group of [levelGroups,...gridItems]) group.addEventListener('keydown',e=>{
          if (e.target.matches('input,select')) e.stopPropagation();
          if (e.key==='Escape' && listOpen && !e.target.matches('select')) {
            e.stopPropagation();
            closeLevelList();
          }
        });
      }
      anchor.closest('main').append(table);
      const tableTrigger=levelsOnly ? tableButton : levels;
      function syncTableButton() {
        const open=isOpen();
        tableTrigger.setAttribute('aria-expanded',String(open || (!!grid && levelGroups?.hidden===false)));
        if (levelsOnly) tableButton.setAttribute('aria-pressed',String(open));
      }
      tableTrigger.setAttribute('aria-controls',levelGroups ? table.id+' '+levelGroups.id : table.id);
      tableTrigger.setAttribute('aria-haspopup','dialog');
      syncTableButton();
      function enableLevels() {
        previousMode=o.mode;
        update({...o,mode:'levels'});
      }
      function showTable(inPage=false) {
        if (isOpen()) {
          if (popup) popup.focus();
          else scroller.focus({preventScroll:true});
          return;
        }
        clearHistory();
        if (inPage) table.show();
        else openTable();
        syncTableButton();
        if (o.mode==='levels') change(true);
        else enableLevels();
      }
      function single() {
        if (heldView?.plain) return strip.open();
        if (window.RhombRanks?.focused && grid && o.mode==='levels') {
          document.documentElement.classList.toggle('rank-palette-hidden');
          redraw();
          return;
        }
        if (o.mode!=='levels') return enableLevels();
        update({...o,mode:grid ? 'off' : previousMode});
      }
      if (levelsOnly) {
        const toggleTable=()=>isOpen() ? closeTable() : showTable();
        levels.setAttribute('aria-description','Включить или выключить окраску. Двойной щелчок или ромб рядом открывает и закрывает таблицу.');
        const cancelTabClick=bindWindowTab(levels,{
          defer:()=>o.mode==='levels',
          single,
          double:toggleTable
        });
        tableButton.onclick=()=>{ cancelTabClick(); toggleTable(); };
      } else {
        levels.setAttribute('aria-description',grid
          ? 'Нажатие включает палитру и окраску по уровням. Повторное нажатие отключает окраску и закрывает ленту. Выбранные цвета сохраняются. Двойной щелчок или удержание пальцем открывает таблицу уровней.'
          : 'Нажатие переключает окраску и группы 0 · Чёт и 1 · Нечёт. Двойной щелчок или удержание пальцем открывает таблицу уровней.');
        bindWindowTab(levels,{
          defer:()=>o.mode==='levels',
          single,
          double:()=>showTable(),
          // A delayed touch gesture cannot reliably open a new browser window.
          hold:()=>showTable(true)
        });
      }
      table.onclose=syncTableButton;
      table.onkeydown=escape;
      if (!levelsOnly) anchor.after(box,simple);
      render();
    }
    return {mount,reset,restore,begin,pass,finish,join,waveStep,seedLevels,finishLevels,
      get levels(){return o.mode==='levels';},
      clearHistory,
      rememberLevel:(...args)=>rememberLevel?.(...args),
      updateTable,
      setStripOutline:outline=>strip?.setMainOutline(outline),
      ensureStrip(){if (strip && !strip.isOpen()) strip.open();},
      showPlainField(){strip?.close(true);},
      setStripScale:(scale,fit,width,height)=>strip?.setScale(scale,fit,width,height),
      panStrip:(dx,dy)=>strip?.pan(dx,dy),
      stripViewport:()=>strip?.viewport(),
      capture:()=>({...o}),load:(value,{persist=true}={})=>{
        heldView=null;
        o=settings(value);
        clearHistory();
        levelInks.clear();
        if (refreshControls) {
          refreshControls();
          if (persist && storage) try { localStorage.setItem(storage,JSON.stringify(o)); } catch {}
        }
      },
      get active(){return o.mode!=='off';},
      get holdsInput(){return o.mode==='levels' || (o.mode!=='off' && o.clock==='pass');},
      get changesBits(){return o.mode==='bits';},
      get bytes(){return o.mode==='off'?0:o.mode==='levels'||o.clock!=='row'?8:4;},
      hidesBit,
      // Colour, opacity and the level palette never change the sound.
      soundBit(f,k){
        if (o.mode==="levels" && !monochrome() && !f.rankComposite && f.ink && outsideParity(f.ink[k])) return -1;
        return f.val[k];
      },
      hides(f,k) {
        return o.mode==='levels' && !monochrome() && f.ink && ((!f.rankComposite && outsideParity(f.ink[k])) || (soloLevel()===undefined && o.hiddenLevels.length>0 && levelWord(f.ink[k])===0) ||
          ((o.ageOnly || !o.steadyOpacity) && hiddenByStep(changed(f,k))));
      },
      ink(f,k) {
        const v=f.ink?.[k];
        if (o.mode==='levels') {
          if (f.val[k]<0) return 0;
          if (monochrome()) return f.val[k] ? 0xffffffff : 0xff000000;
          if (v===undefined || (!f.rankComposite && outsideParity(v))) return 0;
          return originalInk(f,k,soloLevel()!==undefined);
        }
        return painted(v)?(0xff000000|(v&RGB))>>>0:0;
      }};
  }
  window.RhombInkLab={create,settings,contact,mix,rainbow:palettes.rainbow.slice(1)};
})();
