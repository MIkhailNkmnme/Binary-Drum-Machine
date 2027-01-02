'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {build,state,size,directions,toggleDirection}=require('../center-shells.js');
const colors=[...'ABCDEF'];
const model=(params,opaque)=>build(state(params),colors,opaque);
const byPosition=(a,b)=>a.x-b.x||a.y-b.y||a.z-b.z;
test('Из центра · шаг 0, полные оболочки и размер 127³',()=>{
 for(let radius=0;radius<=9;radius++){
  const {cubes,count}=model({radius});
  assert.equal(count,(2*radius+1)**3);
  assert.equal(new Set(cubes.map(c=>[c.x,c.y,c.z].join())).size,count);
  for(const {x,y,z,shell} of cubes)assert.equal(Math.max(Math.abs(x),Math.abs(y),Math.abs(z)),shell);
 }
 const full=model({radius:63},true);
 assert.equal(full.count,127**3);
 assert.equal(full.cubes.length,size(63));
 assert.deepEqual([1,3,63].map(mask=>model({radius:1,mask}).count),[9,15,27]);
});
test('Из центра · сравнение всех наборов A–F с шестью направлениями пирамиды',()=>{
 const radius=3;
 for(let mask=0;mask<64;mask++){
  const expected=new Map();
  for(const [i,[dx,dz]] of [[0,0],[0,0],[-1,0],[1,0],[0,-1],[0,1]].entries()){
   if(!(mask&(1<<i)))continue;
   const start=i?1:0;
   for(let d=0;d<=radius-start;d++){
    for(let u=-d;u<=d;u+=2)for(let v=-d;v<=d;v+=2)for(const s of [-1,1]){
     const x=u+dx,y=s*(d+start),z=v+dz;
     for(const p of [[x,y,z],[y,x,z],[x,z,y]]){
      const key=p.join();
      if(!expected.has(key))expected.set(key,new Set());
      expected.get(key).add(colors[i]);
     }
    }
   }
  }
  const {cubes,count}=model({radius,mask});
  assert.equal(count,expected.size);
  for(const {x,y,z,members} of cubes){
   const key=[x,y,z].join();
   assert.equal(members,[...expected.get(key)].join(''));
   expected.delete(key);
  }
  assert.equal(expected.size,0);
 }
});
test('Из центра · скрытие произвольных слоёв, внешней оболочки и центра',()=>{
 const params={radius:4,hidden:[1,3]};
 assert.equal(model(params).count,485);
 const cut=model({...params,slice:true},true);
 assert.equal(cut.count,49);
 assert.ok(cut.cubes.every(c=>c.y===0&&[0,2,4].includes(c.shell)));
 const outer=model({radius:4,hidden:[4,2,0]},true);
 assert.equal(outer.count,244);
 assert.ok(outer.cubes.every(c=>c.shell===3));
 assert.deepEqual(model({radius:2,hidden:[0,1,2]}),{count:0,cubes:[]});
});
test('Из центра · срезы X, Y, Z совпадают с фильтрацией полного объёма',()=>{
 const radius=3;
 for(const mask of [63,1,2,4,8,16,32,37,0]){
  const full=model({radius,mask}).cubes;
  for(const hidden of [[],[0,2],[1,3]])for(const axis of ['X','Y','Z']){
   const key=axis.toLowerCase();
   for(let offset=-radius;offset<=radius;offset++){
    const expected=full.filter(c=>c[key]===offset&&!hidden.includes(c.shell)).sort(byPosition);
    const params={radius,mask,hidden,slice:true,axis,offset};
    const actual=model(params,true);
    assert.equal(actual.count,expected.length,JSON.stringify(params));
    assert.deepEqual(actual.cubes.sort(byPosition),expected,JSON.stringify(params));
   }
  }
 }
});
test('Из центра · крайние срезы, ограничение смещения и скрытая грань',()=>{
 for(const axis of ['X','Y','Z'])for(const sign of [-1,1]){
  const params={radius:4,slice:true,axis,offset:sign*4};
  const edge=model(params);
  assert.equal(edge.count,81);
  assert.ok(edge.cubes.every(c=>c[axis.toLowerCase()]===sign*4&&c.shell===4));
  const beyond={...params,offset:sign*100};
  assert.equal(state(beyond).offset,sign*4);
  assert.deepEqual(model(beyond),edge);
  assert.deepEqual(model({...params,hidden:[4]}),{count:0,cubes:[]});
  assert.deepEqual(model({...params,radius:0}),model({radius:0}));
 }
});
test('Из центра · старое сохранение без оси и смещения открывает центральный срез Y',()=>{
 const saved={radius:4,hidden:[1,3],slice:true};
 assert.equal(state(saved).axis,'Y');
 assert.equal(state(saved).offset,0);
 assert.deepEqual(model(saved),model({...saved,axis:'Y',offset:0}));
 assert.deepEqual(model({...saved,axis:'X',offset:2,slice:false}),model({radius:4,hidden:[1,3]}));
});
test('Из центра · выбор углов A–F даёт объединение дочерних пирамид на шести гранях',()=>{
 const radius=4;
 // Строим от дочерних вершин с шагом 2, не используя алгоритм отбора на грани.
 for(const corners of ['A1.A3.B2','A1.B2.C3.D4.E1.F2','A4.B3.C2.D1.E4.F3','A2.B1.C4.D3.E2.F1','A3.B4.C1.D2.E3.F4']){
  const expected=new Map();
  for(const [i,[dx,dz]] of [[0,0],[0,0],[-1,0],[1,0],[0,-1],[0,1]].entries()){
   const selected=corners.split('.').filter(c=>c[0]===colors[i]).map(c=>Number(c[1]));
   function add(x,y,z){
    for(const sign of [-1,1])for(const p of [[x,sign*y,z],[sign*y,x,z],[x,z,sign*y]]){
     const key=p.join();
     if(!expected.has(key))expected.set(key,new Set());
     expected.get(key).add(colors[i]);
    }
   }
   const start=i?1:0;
   add(dx,start,dz);
   for(const c of selected.length?selected:[1,2,3,4]){
    for(let d=0;d<radius-start;d++)for(let u=-d;u<=d;u+=2)for(let v=-d;v<=d;v+=2){
     add(dx+(c%2?-1:1)+u,start+1+d,dz+(c<3?-1:1)+v);
    }
   }
  }
  const {cubes,count}=model({radius,corners},true);
  assert.equal(count,expected.size);
  for(const {x,y,z,members} of cubes){
   const key=[x,y,z].join();
   assert.equal(members,[...expected.get(key)].join(''),key+' '+corners);
   expected.delete(key);
  }
  assert.equal(expected.size,0);
  for(const axis of ['X','Y','Z']){
   const cut=model({radius,corners,axis,slice:true,offset:-2,hidden:[3]},true);
   const wanted=cubes.filter(c=>c[axis.toLowerCase()]===-2&&c.shell!==3);
   assert.equal(cut.count,wanted.length);
   assert.deepEqual(new Set(cut.cubes),new Set(wanted));
  }
 }
 assert.deepEqual(model({radius,corners:'A1.A2.A3.A4'}),model({radius}));
});
test('Из центра · непрозрачная сборка сохраняет все открытые грани при выборе углов',()=>{
 const params={radius:11,corners:'A1.B2.C3.D4.E1.F2',hidden:[6,9]};
 const full=model(params),render=model(params,true);
 const keys=({cubes})=>new Set(cubes.map(c=>[c.x,c.y,c.z].join()));
 const all=keys(full),drawn=keys(render);
 assert.equal(render.count,full.count);
 assert.ok(drawn.size<all.size);
 for(const {x,y,z} of full.cubes)if(!drawn.has([x,y,z].join())){
  for(const d of [-1,1])for(const p of [[x+d,y,z],[x,y+d,z],[x,y,z+d]])assert.ok(all.has(p.join()));
 }
});
test('Из центра · пересечения явно выбранных углов разных букв по координатам',()=>{
 const radius=5,key=c=>[c.x,c.y,c.z].join();
 // Независимый эталон: каждая точка привязана к наборам отдельных направлений.
 // Оболочки и срез применяем к полным множествам уже после их пересечения.
 const singles=new Map();
 for(const [i,letter] of colors.entries())for(let n=1;n<=4;n++){
  const corners=letter+n;
  singles.set(corners,new Set(model({radius,mask:1<<i,corners}).cubes.map(key)));
 }
 const volume=model({radius}).cubes;
 for(const [corners,mask] of [
  ['C1.C2.D1',63],['C1.C2.C3.C4.D1',63],['C1.C2.D1.E3.F2',63],
  ['C1.C2.D1.E3.F2',12],['D4.E1.F3',56],['A1.B1',63]
 ]){
  const selected=corners.split('.').filter(name=>mask&(1<<colors.indexOf(name[0])));
  for(const common of ['any','all']){
   const points=volume.filter(c=>{
    const hits=selected.filter(name=>singles.get(name).has(key(c)));
    return common==='all'?hits.length===selected.length:new Set(hits.map(name=>name[0])).size>=2;
   });
   for(const view of [{},{hidden:[1,3,5]},{slice:true,axis:'Y',offset:-2},
     {slice:true,axis:'X',offset:1,hidden:[2,4]},{slice:true,axis:'Z',offset:0,hidden:[1]}]){
    const params={radius,mask,corners,common,...view};
    const expected=points.filter(c=>!view.hidden?.includes(c.shell)&&
     (!view.slice||c[view.axis.toLowerCase()]===view.offset)).map(key);
    const {count,cubes}=model(params,true);
    assert.equal(count,expected.length,JSON.stringify(params));
    assert.equal(cubes.length,count,JSON.stringify(params));
    assert.deepEqual(new Set(cubes.map(key)),new Set(expected),JSON.stringify(params));
   }
  }
 }
});
test('Из центра · Без отдельных углов сравниваются целые шахматки только включённых букв',()=>{
 const radius=4,key=c=>[c.x,c.y,c.z].join();
 for(const even of [false,true]){
  // Для каждой координаты собираем список букв из шести независимых объёмов.
  const singles=colors.map((_,i)=>model({radius,even,mask:1<<i}).cubes);
  const mid=even ? .5 : 0;
  for(const [mask,corners] of [[63],[12],[48],[60],[28],[37],[3],[12,'A1.B2'],[3,'C1.D1']]){
   const hits=new Map(),enabled=colors.filter((_,i)=>mask&(1<<i));
   for(const letter of enabled)for(const c of singles[colors.indexOf(letter)]){
    const id=key(c);
    if(!hits.has(id))hits.set(id,{...c,members:''});
    hits.get(id).members+=letter;
   }
   for(const common of ['any','all']){
    const minimum=common==='any'?2:enabled.length;
    const points=[...hits.values()].filter(c=>c.members.length>=minimum);
    for(const view of [{},{hidden:[0,2,4]},{slice:true,axis:'X',offset:mid},
      {slice:true,axis:'Y',offset:-2-mid,hidden:[3]},{slice:true,axis:'Z',offset:4+mid}]){
     const params={radius,even,mask,corners,common,...view},label=JSON.stringify(params);
     const expected=points.filter(c=>!view.hidden?.includes(c.shell)&&
      (!view.slice||c[view.axis.toLowerCase()]===view.offset));
     const record=c=>[key(c),c.members];
     assert.equal(state(params).common,common,label);
     const {count,cubes}=model(params,true);
     assert.equal(count,expected.length,label);
     assert.equal(cubes.length,count,label);
     assert.deepEqual(new Map(cubes.map(record)),new Map(expected.map(record)),label);
    }
   }
  }
 }
});
test('Из центра · одна буква сбрасывает фильтр, разные буквы могут не пересекаться',()=>{
 for(const common of ['any','all']){
  for(const params of [{radius:4,mask:0},{radius:4,mask:1},{radius:4,mask:32,even:true},
    {radius:4,corners:'C1.C2'},{radius:4,corners:'C1.C2.D1',mask:7},{radius:4,corners:'C1.C2.C3.C4'}]){
   assert.equal(state({...params,common}).common,'');
   assert.deepEqual(model({...params,common}),model(params));
  }
  assert.deepEqual(model({radius:4,corners:'A1.B1',common}),{count:0,cubes:[]});
 }
});
test('Из центра · чётный куб начинается с восьми A и растёт целыми оболочками до 254³',()=>{
 const center=model({radius:0,even:true});
 assert.equal(center.count,8);
 assert.ok(center.cubes.every(c=>c.members==='A'&&c.shell===0));
 for(let r=0;r<=63;r++)assert.equal(size(r,true),8*size(r));
 const {cubes,count}=model({radius:6,even:true});
 assert.equal(count,26**3);
 assert.equal(new Set(cubes.map(c=>[c.x,c.y,c.z].join())).size,count);
 const shells=Array(7).fill(0);
 for(const {x,y,z,shell} of cubes){
  assert.ok([x,y,z].every(v=>Number.isInteger(v+.5)));
  assert.equal(Math.floor((Math.max(Math.abs(x),Math.abs(y),Math.abs(z))+1)/2),shell);
  shells[shell]++;
 }
 assert.deepEqual(shells,shells.map((_,r)=>size(r,true)));
 const max=model({radius:63,even:true},true);
 assert.equal(max.count,254**3);
 assert.equal(max.cubes.length,254**3-252**3);
 assert.ok(max.cubes.every(c=>c.shell===63));
 const hidden=model({radius:4,even:true,hidden:[0,2,4]},true);
 assert.equal(hidden.count,size(1,true)+size(3,true));
 assert.equal(hidden.cubes.length,14**3-12**3);
 assert.ok(hidden.cubes.every(c=>c.shell===3));
});
// Размножаем готовые нечётные клетки, сохраняя принадлежность и оформление.
// Скрытие оболочек и срез применяются только к полученному чётному объёму.
function expandedOdd(params){
 const values=v=>[2*v-.5,2*v+.5];
 const expanded=[];
 for(const c of model(params).cubes){
  for(const x of values(c.x))for(const y of values(c.y))for(const z of values(c.z)){
   expanded.push({...c,x,y,z});
  }
 }
 return expanded.sort(byPosition);
}
function compareEven(params,expected){
 const actual=model({...params,even:true},params.slice===true);
 assert.equal(actual.count,expected.length,JSON.stringify(params));
 assert.deepEqual(actual.cubes.sort(byPosition),expected,JSON.stringify(params));
}
test('Из центра · чётный куб сохраняет все 64 маски, углы и пересечения направлений',()=>{
 for(let mask=0;mask<64;mask++){
  const params={radius:2,mask};
  compareEven(params,expandedOdd(params));
 }
 for(const [corners,mask] of [['C1.C2.D1',63],['C1.C2.C3.C4.D1',63],['C1.C2.D1.E3.F2',12],
   ['D4.E1.F3',56],['A1.B1',63]])for(const common of ['','any','all']){
  const params={radius:4,corners,mask,common},full=expandedOdd(params);
  compareEven(params,full);
  compareEven({...params,hidden:[0,2,4]},full.filter(c=>c.shell===1||c.shell===3));
 }
});
test('Из центра · чётные срезы по полуцелым координатам от грани до грани',()=>{
 for(const radius of [0,3]){
  const defaults={radius,even:true,slice:true};
  assert.equal(state(defaults).offset,.5);
  assert.deepEqual(model(defaults),model({...defaults,axis:'Y',offset:.5}));
  for(const filter of [{},{mask:37},{corners:'C1.C2.D1',common:'any'},{corners:'C1.D1',common:'all'}]){
   const params={radius,...filter},full=expandedOdd(params);
   for(const axis of ['X','Y','Z'])for(let offset=-2*radius-.5;offset<=2*radius+.5;offset++){
    const plane=full.filter(c=>c[axis.toLowerCase()]===offset);
    for(const hidden of [[],[0,radius]]){
     compareEven({...params,slice:true,axis,offset,hidden},plane.filter(c=>!hidden.includes(c.shell)));
    }
   }
  }
 }
 for(const sign of [-1,1]){
  const edge={radius:4,even:true,slice:true,offset:sign*100.5};
  assert.equal(state(edge).offset,sign*8.5);
  assert.equal(model(edge).count,18**2);
  assert.deepEqual(model({...edge,hidden:[4]}),{count:0,cubes:[]});
 }
});
test('Из центра · «Дырки» с внешней оболочкой у A и E дополняют 359 кубиков до 729',()=>{
 assert.equal(state().holes,false);
 assert.equal(state({holes:true}).holes,true);
 assert.equal(state({holes:true}).includeOuter,false);
 assert.equal(state({holes:true,includeOuter:true}).includeOuter,true);
 const params={radius:4,mask:17};
 for(const opaque of [false,true]){
  assert.equal(model(params,opaque).count,359);
  assert.equal(model({...params,holes:true,includeOuter:true},opaque).count,370);
  for(const even of [false,true])for(const radius of [0,4]){
   const empty={radius,even,mask:0,holes:true};
   const inside=radius?((2*radius-1)*(even?2:1))**3:0;
   assert.equal(model(empty,opaque).count,inside);
   assert.equal(model({...empty,hidden:[radius]},opaque).count,inside);
   assert.equal(model({...empty,includeOuter:true},opaque).count,((2*radius+1)*(even?2:1))**3);
  }
 }
});
test('Из центра · «Дырки» точно дополняют выбор в видимых оболочках и срезах',()=>{
 const key=c=>[c.x,c.y,c.z].join();
 const filters=[{mask:0},{mask:63},{mask:17},{mask:37,corners:'A1.C2.F3'},
  {corners:'A1.B2.C3.D4.E1.F2'}];
 for(const common of ['any','all']){
  filters.push({common},{mask:12,common},{mask:60,common,corners:'C1.C2.D1.E3.F2'},
   {mask:12,common,corners:'C1.D1'},{common,corners:'A1.B1'});
 }
 for(const even of [false,true]){
  const radius=5,mid=even ? .5 : 0;
  const full=model({radius,even}).cubes;
  for(const view of [{},{hidden:[0,2,5]},{slice:true,axis:'X',offset:mid},
    {slice:true,axis:'Y',offset:-2-mid,hidden:[3,5]},{slice:true,axis:'Z',offset:5+mid},
    {slice:true,axis:'X',offset:5+mid,hidden:[5]}]){
   const visible=full.filter(c=>!view.hidden?.includes(c.shell)&&
    (!view.slice||c[view.axis.toLowerCase()]===view.offset));
   for(const filter of filters){
    const params={radius,even,...view,...filter},label=JSON.stringify(params);
    // Вычитаем занятые адреса из полного вида до оптимизации непрозрачных граней.
    const unused=new Map(visible.map(c=>[key(c),c]));
    const selected=model(params,false);
    for(const c of selected.cubes)assert.ok(unused.delete(key(c)),label);
    assert.equal(selected.count+unused.size,visible.length,label);
    assert.equal(model(params,true).count,selected.count,label);
    for(const includeOuter of [false,true])for(const opaque of [false,true]){
     const remaining=new Map();
     for(const [id,c] of unused)if(includeOuter||c.shell<radius)remaining.set(id,c.tint);
     const {count,cubes}=model({...params,holes:true,includeOuter},opaque);
     assert.equal(count,remaining.size,label);
     for(const d of cubes){
      const id=key(d);
      assert.equal(d.hole,true,label);
      assert.equal(d.tint,remaining.get(id),label);
      assert.ok(remaining.delete(id),label);
     }
     // Непрозрачная оболочка может закрывать внутренние кубики.
     if(!opaque||view.slice)assert.equal(remaining.size,0,label);
     else if(count)assert.ok(cubes.length>0,label);
    }
   }
  }
 }
});
test('Из центра · каждая буква переключает весь столбец, номера меняют ровно один угол',()=>{
 for(let i=0;i<6;i++)for(let bits=0;bits<=15;bits++){
  const initial=()=>state({radius:4,mask:bits?63:63^(1<<i),
   corners:[1,2,3,4].filter(n=>bits&(1<<(n-1))).map(n=>colors[i]+n).join('.')});
  for(const j of [undefined,0,1,2,3]){
   const s=initial(),expected=j===undefined?(bits===15?0:15):bits^(1<<j);
   toggleDirection(s,i,j);
   assert.equal(directions(s,i),expected);
   assert.equal(s.mask,expected?63:63^(1<<i));
   if(j===undefined||!expected)assert.equal(s.choices[i],0);
   for(let k=0;k<6;k++)if(k!==i)assert.equal(directions(s,k),15);
  }
 }
});
test('Из центра · выключенная буква допускает один угол, последний угол отключает букву',()=>{
 const s=state({radius:4,mask:0});
 const count=()=>build(s,colors).count;
 toggleDirection(s,2,0);toggleDirection(s,2,1);toggleDirection(s,3,0);
 assert.equal(s.mask,12);
 s.common='any';assert.equal(count(),86);
 toggleDirection(s,3,0);assert.equal(s.common,'');assert.equal(s.mask,4);
 toggleDirection(s,2);toggleDirection(s,3);
 assert.equal(s.mask,12);assert.ok(s.choices.every(n=>!n));
 s.common='all';assert.equal(count(),140);
 toggleDirection(s,2);toggleDirection(s,3);
 assert.equal(s.mask,0);assert.equal(count(),0);
});
test('Из центра · 12 рёбер куба и квадрат среза по внешним краям клеток',()=>{
 const {edges,side}=require('../center-shells.js');
 for(const radius of [0,1,4,63])for(const even of [false,true]){
  const s=state({radius,even,mask:0,hidden:[radius],holes:true,outline:true});
  const r=side(s)/2;
  for(const axis of ['','X','Y','Z'])for(const offset of [-r+.5,even ? .5 : 0,r-.5]){
   const segments=edges({...s,slice:!!axis,axis,offset,cut:'eq'}),points=new Set(),seen=new Set();
   assert.equal(segments.length,axis?4:12);
   for(const [a,b] of segments){
    assert.equal(a.filter((v,i)=>v!==b[i]).length,1);
    assert.equal(Math.hypot(...a.map((v,i)=>v-b[i])),2*r);
    for(const p of [a,b]){
     points.add(p.join());
     p.forEach((v,i)=>assert.ok(axis==='XYZ'[i]?v===offset:Math.abs(v)===r));
    }
    seen.add([a.join(),b.join()].sort().join('/'));
   }
   assert.equal(points.size,axis?4:8);
   assert.equal(seen.size,segments.length);
  }
 }
});
test('Из центра · цвет каждой грани дырки определяется одним соседом в объёме',()=>{
 for(const even of [false,true])for(const filter of [
  {mask:0},{mask:17},{mask:62},{mask:63,corners:'A3.C2.E4.F3'},
  {mask:60,common:'any'},{corners:'C1.C2.D1',common:'all'}]){
  for(const hidden of [[],[0,2,4]]){
   const base={radius:4,even,hidden,...filter};
   const board=new Map(model(base).cubes.map(c=>[[c.x,c.y,c.z].join(),c.tint]));
   for(const includeOuter of [false,true])for(const axis of ['','X','Y','Z']){
    const p={...base,includeOuter,holes:true,slice:!!axis,axis,offset:even?-.5:1};
    const plain=model(p),colored=model({...p,contacts:true});
    assert.equal(plain.count,colored.count);
    assert.equal(plain.cubes.length,colored.cubes.length);
    colored.cubes.forEach(({contacts,...c},i)=>{
     assert.deepEqual(c,plain.cubes[i]);
     const expected=[];
     for(let j=0;j<3;j++)for(const sign of [-1,1]){
      const point=[c.x,c.y,c.z];point[j]+=sign;
      expected.push(board.get(point.join())??null);
     }
     assert.deepEqual(contacts,expected);
    });
   }
  }
 }
});
test('Из центра · у центра шесть соседей B на наружной оболочке, скрытый слой не даёт цвета',()=>{
 const p={radius:1,mask:2,holes:true,contacts:true};
 assert.deepEqual(model(p).cubes[0].contacts,Array(6).fill('B'));
 assert.deepEqual(model({...p,hidden:[1]}).cubes[0].contacts,Array(6).fill(null));
});

test('Из центра · стороны сечения без потерь собираются в исходный объём',()=>{
 const {side,edges}=require('../center-shells.js');
 for(const even of [false,true])for(const radius of [0,2])for(const filter of [
   {},{hidden:[1]},{mask:17,holes:true,contacts:true,includeOuter:true},
   {mask:45,corners:'C1.D2',common:'any'},{mask:0,holes:true}]){
  const params={radius,even,...filter};
  const full=model(params).cubes.sort(byPosition),limit=side(state(params))/2;
  for(const axis of ['X','Y','Z'])for(let offset=-limit;offset<=limit;offset++){
   const joined=[],key=axis.toLowerCase();
   for(const cut of ['lt','gt']){
    const p={...params,slice:true,axis,offset,cut};
    assert.equal(edges(state(p)).length,12);
    const expected=full.filter(c=>cut==='lt'?c[key]<offset:c[key]>offset);
    const part=model(p),opaque=model(p,true);
    assert.equal(part.count,expected.length);
    assert.equal(opaque.count,expected.length);
    assert.deepEqual(part.cubes.sort(byPosition),expected);
    const cap=c=>Math.abs(c[key]-offset)===.5;
    assert.deepEqual(opaque.cubes.filter(cap).sort(byPosition),expected.filter(cap));
    joined.push(...part.cubes);
   }
   assert.deepEqual(joined.sort(byPosition),full);
  }
 }
});
test('Из центра · каждая ячейка 9³ делится на восемь в тех же границах',()=>{
 const {side,edges}=require('../center-shells.js');
 const odd=state({radius:4}),even=state({radius:4,even:true});
 assert.equal(side(odd),9);assert.equal(side(even),18);
 assert.deepEqual(edges(even).map(pair=>pair.map(p=>p.map(v=>v/2))),edges(odd));
 assert.equal(build(even,colors).count,5832);
 assert.equal(build({...even,slice:true,axis:'X',cut:'gt',offset:0},colors,true).count,2916);
});

test('Из центра · возврат к точной плоскости и подслою после смены чётности',()=>{
 const {switchParity,side}=require('../center-shells.js');
 for(const even of [false,true])for(const cut of ['lt','gt','eq']){
  const radius=4,limit=(side({radius,even})-Number(cut==='eq'))/2;
  for(let offset=-limit;offset<=limit;offset++){
   const s=state({radius,even,slice:true,cut,offset});
   switchParity(s);
   assert.equal(s.even,!even);
   assert.ok(Math.abs(s.offset)<=side(s)/2);
   assert.equal(Number.isInteger(s.offset),s.even===(cut!=='eq'));
   switchParity(s);
   assert.equal(s.offset,offset);
   assert.equal(s.even,even);
  }
 }
});

test('Из центра · 3×3 · шесть граней по восемь, сквозные оси и семь пустот',()=>{
 const p={menger:true},block=model(p);
 assert.equal(block.count,20);
 for(const k of 'xyz')for(const i of [-1,0,1]){
  const layer=block.cubes.filter(c=>c[k]===i);
  assert.equal(layer.length,i?8:4);
  assert.deepEqual(model({...p,slice:true,axis:k.toUpperCase(),cut:'eq',offset:i}).cubes.sort(byPosition),layer.sort(byPosition));
 }
 const holes=model({...p,holes:true,contacts:true,includeOuter:true});
 assert.equal(holes.count,7);
 for(const {x,y,z,contacts} of holes.cubes){
  assert.ok(Math.abs(x)+Math.abs(y)+Math.abs(z)<=1);
  assert.equal(contacts.filter(Boolean).length,x||y||z?4:0);
 }
 const whole=model({menger:true,radius:4},true);
 assert.equal(whole.count,14580);
 assert.equal(whole.cubes.length,14580);
});
test('Из центра · 3×3 · обратная сборка по каждой ячейке пирамид A–F и углам',()=>{
 const {side,edges}=require('../center-shells.js');
 for(const filter of [{},{mask:1},{mask:19,hidden:[1]},{mask:60,common:'any'},{mask:45,corners:'C1.D2',common:'any'}]){
  const p={radius:2,...filter},m={...p,menger:true};
  assert.equal(side(m),15);
  assert.deepEqual(edges(m).map(pair=>pair.map(pt=>pt.map(v=>v/3))),edges(p));
  const parents=model(p).cubes,expected=new Map();
  for(const c of parents)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
   if(Math.abs(i)+Math.abs(j)+Math.abs(k)<2)continue;
   expected.set([3*c.x+i,3*c.y+j,3*c.z+k].join(),c);
  }
  const volume=model(m,true);
  assert.equal(volume.count,20*parents.length);
  for(const {x,y,z,...rest} of volume.cubes){
   const key=[x,y,z].join(),c=expected.get(key);
   assert.ok(c);
   assert.deepEqual({...rest,x:c.x,y:c.y,z:c.z},c);
   expected.delete(key);
  }
  assert.equal(expected.size,0);
  const holes=model({...m,holes:true,includeOuter:true},true);
  assert.equal(volume.count+holes.count,15**3-(filter.hidden?27*size(1):0));
  for(const axis of ['X','Y','Z']){
   const section=cut=>model({...m,axis,cut,slice:true,offset:-2.5},true).cubes;
   assert.deepEqual([...section('lt'),...section('gt')].sort(byPosition),volume.cubes.sort(byPosition));
  }
 }
});
test('Из центра · срез без накопления округлений через все три сетки',()=>{
 const {switchParity,side}=require('../center-shells.js');
 for(const first of [1,2,3])for(const cut of ['lt','gt','eq']){
  const p={radius:2,even:first===2,menger:first===3,slice:true,cut};
  const limit=(side(p)-Number(cut==='eq'))/2;
  for(let offset=-limit;offset<=limit;offset++){
   const s=state({...p,offset});
   for(const next of [2,3,1,3,2,1,first]){
    switchParity(s,next);
    const edge=(side(s)-Number(cut==='eq'))/2;
    assert.ok(Math.abs(s.offset)<=edge&&Number.isInteger(edge+s.offset));
    if(next===first)assert.equal(s.offset,offset);
   }
  }
 }
});
