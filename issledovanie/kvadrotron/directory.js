// Квадротрон. Каталоги I и II читаются раздельно, без переноса записей.
(()=>{
 'use strict';
 const id=name=>document.getElementById(name);
 const first='kvadrotron/index.html?v=341',second='kvadrotron-quarters/index.html?v=167';
 const rows=n=>n+(n%10===1&&n%100!==11?' ряд':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?' ряда':' рядов');
 const left=id('left'),right=id('right'),pair=document.querySelector('.pair-link'),scene=document.querySelector('.scene');
 // Заполненный ромб 1t4 и квадрат 1×4 из шести шахматок.
 // Порядок слоёв и шаги по X и Z соответствуют rowPoints в nesting.js.
 function pyramid(canvas,n,diamond){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  const c=canvas.getContext('2d');
  const point=(x,y,z)=>[.8*x-.6*z,.27*x+.36*z+Math.sqrt(1-.45**2)*y];
  const inside=(x,y,z)=>y>=0&&y<n&&(diamond?Math.abs(x)+Math.abs(z):Math.max(Math.abs(x),Math.abs(z)))<=y;
  const faces=[
   [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],1],
   [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]],.64],
   [[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],.82]
  ];
  const pieces=[[89,220,255],[134,237,170],[255,186,89],[255,130,157],[197,160,255],[245,237,118],[255,168,135],[232,206,255]];
  function tint(x,y,z){
   if(diamond)return (x+z+y)%2?[120,176,236]:[105,230,224];
   if((x+y)%2===0)return (z+y)%2===0?pieces[0]:pieces[x===-y?2:x===y?3:6];
   return (z+y)%2?pieces[1]:pieces[z===-y?4:z===y?5:7];
  }
  const visible=[];
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let y=0;y<n;y++)for(let x=-y;x<=y;x++){
   const extent=diamond?y-Math.abs(x):y;
   for(let z=-extent;z<=extent;z++){
    if(inside(x,y-1,z)&&inside(x+1,y,z)&&inside(x,y,z+1))continue;
    const color=tint(x,y,z);
    for(const [[dx,dy,dz],corners,shade] of faces){
     if(inside(x+dx,y+dy,z+dz))continue;
     const xy=corners.map(([i,j,k])=>point(x+i,y+j,z+k));
     for(const [u,v] of xy){
      minX=Math.min(minX,u);maxX=Math.max(maxX,u);minY=Math.min(minY,v);maxY=Math.max(maxY,v);
     }
     visible.push({xy,color:'rgb('+color.map(v=>Math.round(v*shade)).join(',')+')',depth:3*x-2.5*y+4*z});
    }
   }
  }
  const s=.87*Math.min(w/(maxX-minX),h/(maxY-minY));
  c.scale(ratio,ratio);c.translate(w/2-s*(minX+maxX)/2,h/2-s*(minY+maxY)/2);c.scale(s,s);
  c.strokeStyle='#0a1721b3';c.lineWidth=Math.min(.14,.8/s);c.lineJoin='round';
  visible.sort((a,b)=>a.depth-b.depth);
  for(const face of visible){
   c.beginPath();
   for(const [u,v] of face.xy)c.lineTo(u,v);
   c.closePath();c.fillStyle=face.color;c.fill();c.stroke();
  }
  canvas.nextElementSibling.querySelector('span').textContent=rows(n);
 }
 function update(){
  const valid=left.validity.valid&&right.validity.valid;
  for(const a of [pair,scene]){
   if(valid)a.href=first+'&nest=pyramids&left='+left.valueAsNumber+'&right='+right.valueAsNumber+'&sample=1';
   else a.removeAttribute('href');
  }
  if(!valid){pair.textContent='Введите от 1 до 64 рядов';return}
  const l=left.valueAsNumber,r=right.valueAsNumber;
  pair.textContent='Сравнить '+l+' и '+rows(r)+' ↗';
  id('manual').href=first+'&nest=pyramids&right='+r;
  id('manual').textContent='Редактор A–F · '+rows(r)+' ↗';
  pyramid(id('diamond'),l,true);pyramid(id('quad'),r,false);
 }
 document.querySelector('form').addEventListener('input',update);
 new ResizeObserver(update).observe(scene);
 update();

 // Список построений от вершины и вариантов сборки общий с двумя редакторами.
 const groups=id('groups');
 function group(title,base,entries){
  const box=document.createElement('div'),head=document.createElement('strong');
  head.textContent=title;box.append(head);
  for(const [path,name] of entries){
   const a=document.createElement('a');a.href=base+path;a.textContent=name;box.append(a);
  }
  groups.append(box);
 }
 group('Кватроскоп I · Спираль','kvadrotron/spiral-1.html?v=341',[
  ['&find=open#spiral/cycle3/183/33489/both/0/0','Актив 3 · Змейка с 0'],
  ['&find=open&cycleSteps=70#spiral/cycle2/51/2601/both/0/01','АктивПоиск2 · От 01 по шагам'],
  ['&grid=0&digits=0&overview=1#spiral/serp-carpet/7/4782969/both/0','Ковёр Серпинского · 2187 × 2187'],
  ['&grid=0&digits=0&overview=1#spiral/serp-carpet/6/531441/both/0','Ковёр Серпинского · 729 × 729'],
  ['&grid=0&digits=0&overview=1#spiral/serp-carpet/5/59049/both/0','Ковёр Серпинского · 243 × 243'],
  ['&chess=below&bAxis=h#spiral/serp/512/131328/both/936','Шахматка · пятое окно под четырьмя'],
  ['&chess=only&sourceHidden=1&bAxis=h#spiral/serp/512/131328/both/936','Шахматка · одно окно вместо четырёх'],
  ['&triangles=history&wide=four&historyZoom=2&stride=16&find=open&field=1&triRows=3#spiral/serp/128/8256/both/7277','Поиск · Первые N строк треугольника'],
  ['&triangles=joined&wide=four&historyZoom=1#spiral/pend/1024/1048576/both/0/1/pend/rhomb','Маятник · 1024 ряда · Слитная история'],
  ['&triangles=nested&wide=four&historyZoom=3&nestInvert=1#spiral/serp/84/3570/both/1062','Вложить · Инверсия битов ▽'],
  ['&triangles=nested&wide=four&historyZoom=2&nestField=swap&nestSector=2&overview=1#spiral/serp/256/32896/both/241','Вложить · Противоположные секторы A и B'],
  ['&triangles=joined&wide=four&historyZoom=1&overview=1#spiral/serp/84/3570/both/880','Слитная история · Левая грань'],
  ['&triangles=joined&joinLeft=1&wide=four&historyZoom=1&historyPan=0,4144#spiral/pend/1024/1048576/both/768/1/pend/rhomb','Слитно · Ряды A+B по левому краю'],
  ['&triangles=joined&joinRight=1&wide=four&historyZoom=1#spiral/pend/1024/1048576/both/0/1/pend/rhomb','Слитно · По правому краю'],
  ['&triangles=overlay&layer=8&layers=8,86,-218,2,40&wide=four&triDiamond=1&bAxis=h&stride=45#spiral/serp90/256/130561/both/79269/bottom=0','Слои · Ручное наложение ромбов'],
  ['&triangles=joined&wide=four&historyZoom=2&serpEdge=4&edgeEdit=1&triParity=1&historyPan=auto,4978&bAxis=diag&compact=1#spiral/serp90/256/65536/both/1350','Серп · Линия от первой строки до последней'],
  ['&triangles=joined&tapeField=3-anti-2.mirror.&tapeJoin=1&wide=four&historyZoom=1&compact=1#spiral/serp90/256/65536/both/1043','Поле A+B · Совместить с зеркалом'],
  ['&triangles=joined&tapeField=1-2..&tapeAppend=1&wide=a&historyZoom=3&compact=1#spiral/serp90/256/65536/both/4695','Поле ленты · Добавлять вниз и сравнивать варианты'],
  ['&triangles=joined&tapeField=1-2.mirror.mirror&tapeLayers=2,4,3&wide=a&historyZoom=3&compact=1#spiral/serp90/256/65536/both/4695','Поле A · B, XOR и A+B с зеркальными копиями'],
  ['&triangles=joined&tapeField=1-2.mirror.mirror&tapeLayers=2,4,3&tapeXor=1&tapeSwing=-64,64&tapeAt=1&wide=a&historyZoom=3&compact=1#spiral/serp90/256/65536/both/4695','Аниматрица · XOR и Маятник на четырёх лентах'],
  ['&triangles=joined&tapeField=4-v-0.mirror.turn&wide=four&historyZoom=2&serpEdge=0&edgeRows=4-v-0:6&edgePick=4-v-0&historyPan=auto,12576&compact=1#spiral/serp90/256/65536/both/1350','Поле ленты XOR · Сверху зеркало, снизу поворот на 180°'],
  ['&triangles=joined&wide=four&historyZoom=3&serpEdge=0&edgePick=1-0&compact=1#spiral/serp90/64/4096/both/4095','Серп · От нуля к отрицательным наклонам'],
  ['&triangles=joined&wide=four&historyZoom=2&serpEdge=4&edgeRows=2-anti-3:10,3-anti-0:30&edgeEarly=2-anti-3:10,3-anti-0:6,3-anti-0:22&edgePick=3-anti-0&triParity=1&historyPan=auto,4978&bAxis=diag&compact=1#spiral/serp90/256/65536/both/1350','Серп · От 7½ к 8, 9, 10 и дальше'],
  ['&triangles=joined&wide=four&historyZoom=2&serpEdge=4&edgeRows=2-anti-3:10,3-anti-0:14&edgeEarly=2-anti-3:10,3-anti-0:6,3-anti-0:22&edgePick=3-anti-0&triParity=1&historyPan=auto,4978&bAxis=diag&compact=1#spiral/serp90/256/65536/both/1350','Кадр 1350 · Кнопки у каждого ряда и уровни Серп'],
  ['&triangles=joined&wide=ab&historyZoom=2&serpEdge=4&edgeRows=3-diag-0:8&edgePick=3-diag-0&triParity=1&joinRight=1&compact=1#spiral/serp90/256/65536/both/2279','Серп · Выпрямить границы двух рядов разными наклонами'],
  ['&triangles=history&wide=ab&historyZoom=2&joinUp=1&triParity=2&triRowParity=2&triAlternate=1&swapCols=2&swapRows=1&stride=2&bAxis=anti&compact=1#spiral/serp90/256/65536/both/256','История · Обмен между кадрами и выравнивание вверх'],
  ['&triangles=history&wide=ab&historyZoom=2&joinUp=1&bAxis=anti&compact=1#spiral/serp90/256/65536/both/256','Вверх · Столбцы по верхнему краю'],
  ['&triangles=history&wide=ab&historyZoom=2&joinRight=1&triParity=2&triRowParity=2&triAlternate=1&stride=2&bAxis=anti&compact=1#spiral/serp90/256/65536/both/256','История · Чередование чётности через кадр'],
  ['&triangles=history&wide=ab&historyZoom=2&joinRight=1&triParity=2&triRowParity=2&bAxis=anti&compact=1#spiral/serp90/256/65536/both/256','История · Сначала чётные столбцы и строки'],
  ['&triangles=only&triRowParity=1&compact=1&wide=four&triDiamond=1&bAxis=h&stride=45#spiral/serp90/256/130561/both/79269/bottom=0','Нечётные и чётные строки'],
  ['&triangles=1&triParity=1&wide=four&overview=1#spiral/serp/84/3570/both/40','Нечётные и чётные столбцы'],
  ['&triangles=1&triDiamond=1&wide=four&overview=1#spiral/serp/84/3570/both/40','Ромбы под спиралями'],
  ['&triangles=history&triDiamond=1&wide=four&historyZoom=1#spiral/pend/1024/1048576/both/0/1/pend/rhomb','История · Столбцы к середине'],
  ['&triangles=history&wide=b&overview=1#spiral/serp/128/8256/both/241','История треугольников · Все оси B'],
  ['&triangles=only&overview=1#spiral/serp/128/8256/both/241','Только треугольники'],
  ['#spiral/custom/1/7/both/0/1001100','Своя последовательность · 1001100'],
  ['#spiral/serp/40/820/both/0','Серпи · Сжатый · 820 бит'],
  ['#spiral/serp90/16/256/both/0','Серпи · Правило 90'],
  ['#spiral/serp-up/16/136/both/0','Серпи · Перевёрнутый'],
  ['#spiral/serp-not/16/136/both/0','Серпи · Инверсия'],
  ['#spiral/serp-rhomb/16/481/both/0','Серпи · Ромб'],
  ['#spiral/serp-down/16/481/both/0','Серпи · Ромб ↓ 90'],
  ['#spiral/serp-carpet/3/729/both/0','Серпи · Ковёр 27×27'],
  ['#spiral/triangle/39/820/both/0','Треугольник −1 · 0–39 · Навстречу'],
  ['#spiral/initial/8/25/mirror/0','Начальная · 5×5 · Зеркало и XOR'],
  ['#spiral/initial/8/29/both/0','Начальная · 29 бит · Навстречу']
 ]);
 group('Кватроскоп I · Отдельные страницы','kvadrotron/',[
  ['center.html?v=341','Из центра'],['abcdef.html?v=341','ABCDEF'],['six.html?v=341','Шесть направлений'],
  ['layers.html?v=341','Полосы'],['cross.html?v=341','Крест'],['table.html?v=341','Таблица'],['direct.html?v=341','Прямой 3D'],
  ['compare.html?v=341','Сравнение'],['k103.html?v=341','Квадротрон 0.103'],['dock.html?v=341','Стыковка'],
  ['levels.html?v=341','9 уровней'],['stream.html?v=341','Поток Ромба‑2'],['nesting.html?v=341','Начало'],
  ['../spiral-0/index.html#spiral/serp/512/131328/both/3505','Спираль 0'],['spiral-1.html?v=341','Спираль 1'],
  ['../spiral-3/index.html?v=3#spiral/serp/512/131328/both/0','Спираль 3'],
  ['spiral-four.html?v=341','Четыре спирали'],['spiral-search.html?v=341','Поиск в спирали']
 ]);
 group('Кватроскоп I · Крест',first,[
  ['#compare','Три креста рядом · I, II и 0.103'],['#cross2','Крест · Уровень 2'],['#table2','Таблица · Уровень 2'],
  ['#direct2','Прямой 3D из таблицы'],['#rowCross2','Крест сверху по рядам · X и Z'],
  ['#levels4','Радуга · Уровни 1, 2 и 4'],['#rhomb4','Ромб в цветах верхних рядов']
 ]);
 group('Кватроскоп II · Четверти',second,[
  ['#units4','Единицы в рамках 2×2'],['#even4','Чётная шахматка'],['#cubes4','Кубы 2×2×2'],
  ['#front4','Спереди · 4 ряда'],['#levels4','Уровни 1, 2 и 4'],['#xor1','Общий бит · 1 ⊕ 1 = 0']
 ]);
 group('Квадротрон 0.103',first,[
  ['#k103','Крест в 3D · 256 рядов'],['#k103-table','Исходная таблица на 256 рядов'],
  ['#k103-match','Соответствие битов и кубиков'],['#k103-5','Пять рядов в таблице и 3D'],['#k103-7','Сравнение на семи рядах']
 ]);
 group('ABCDEF в основном 3D',first,[
  ['&radius=0&even=1#abcdef-center','Из центра · Чётный куб · 2×2×2'],
  ['&radius=0&menger=1#abcdef-center','Из центра · 3×3 · 20 из 27'],
  ['&radius=4&menger=1#abcdef-center','Из центра · 3×3 · 14 580 кубиков'],
  ['&radius=4#abcdef-center','Из центра · 9³ · 729 кубиков'],
  ['&radius=4&pieces=AE&holes=1#abcdef-center','Из центра · Дырки внутри оболочки 4 для A и E'],
  ['&radius=4&pieces=AE&holes=1&contacts=1&outline=1#abcdef-center','Из центра · Соседние грани дырок'],
  ['&radius=4&common=any#abcdef-center','Из центра · Общие кубики целых шахматок A–F'],
  ['&radius=4&corners=C1.C2.D1&common=any#abcdef-center','Из центра · Общие кубики C1, C2 и D1'],
  ['&radius=4&even=1&slice=X&cut=gt#abcdef-center','Из центра · Плоскость сечения X > 0'],
  ['&radius=4&corners=A1.A3.B2&slice=X&cut=eq&offset=-2#abcdef-center','Из центра · Срез X = −2 · Углы A1, A3 и B2'],
  ['#abcdef','Пирамида · 455 кубиков'],['#abcdef-six','Шесть направлений · 595 кубиков'],
  ['&rows=17&path=1#abcdef','Путь чисел 1–16'],['&rows=8&path=1&bits=1001100#abcdef','Зеркальные пары 1001100'],
  ['&rows=8&path=1&bits=1001100#abcdef-six','Пары 1001100 в шести направлениях']
 ]);
 group('Рамки, ряды и ракурсы',first,[
  ['#pyramid256','Пирамида · 256 рядов'],['#atlas','Карта рамок 1×1 – 256×256'],['#maps16','Сравнение уровней 2, 4, 8 и 16'],
  ['#views16','Четыре ракурса'],['#strips','Таблица с проекциями'],['#rows16','Ряды 4–8 из 16'],['#iso16','Изометрия +−−'],
  ['#origin8','Вид сверху · Начало осей']
 ]);
 group('Построения в 3D',first,[
  ['#branch16','Пирамида от выбранного кубика'],['#down16','Достройка вниз'],['#mirror16','Достройка и отражение'],
  ['#centers16','Центры кубиков · Уровень 0'],['#cut16','Сечение · Уровни 1 и 4'],
  ['#rainbow32','Радуга · Вращение на 32 рядах'],['#bits8','Цифры на гранях 1×1']
 ]);
 group('Ромб · 3D','',[
  ['filmoskop/index.html?v=4','♫ Зеркалиус · Фильмоскоп · Девять уровней ромба'],
  [first+'&four=127#four45','Квадроромб · Ромб-2 · +127 и −127'],
  [first+'#four45','Квадроромб · Квадрат из четырёх дыр под 45°'],
  [first+'#fourpm','Ромб-2 · Антиход +3 и −3'],
  [first+'#four','Серп · Кадр и предыдущий в четырёх направлениях'],
  [first+'#dock35','Кадры 3 и 5 · Обратный ход ЛевПрав и ПравЛев'],
  [first+'#dock','Стыковка · Углы кубов и треугольники Маятника'],
  [first+'#levels9','9 уровней · Единицы в ячейке за последние N кадров'],
  [first+'#premiere','♫ Премьера · Девять уровней · Цикл 36 секунд'],
  ['kvadrotron-rhomb.html?v=3','Вращать ромб · 384 + 383 ряда · Ходы единиц'],
  [first+'#rhomb3d','Открыть в Кватроскопе I']
 ]);
 group('Ромб · Таблица',first,[
  ['#rhomb256','256 + 255 рядов · Девять уровней'],['#cycle256','256 + 255 рядов · Вместе · Кадр 4']
 ]);
 group('Ромб · 384 + 383 ряда · Две шахматки · Фазы',first,[1,2].flatMap(board=>['↙','↗','↘','↖'].map((arrow,i)=>
  ['#phase-'+board+'-'+(i+1),'Шахматка '+board+' · Фаза '+(i+1)+' '+arrow])));
 group('Кадропуск',first,[
  ['#moves4','Номера единиц в 3D · 4 ряда'],['#anti4','Антиход · Противоположные четверти'],
  ['#transfer','Четыре положения единицы'],['#transfer8','Восемь шагов со следами нулей'],['#frames','Все девять уровней'],
  ['#alternate8','Ход шахматок по очереди'],['#text8','Текст из восьми рядов'],['#strobe4','Кадропускатор · 4×4'],['#solid4','Только единицы · 4×4']
 ]);
 group('Обычный Маятник · Заготовки','../mayatnik/Zerkalius-mayatnik.html?',[
  ['v=1111&chisto=1&preset=kv256&n=256&s=256&k=4&mode=pend&zerkalo=0&anim=0','Кватроскоп I · Ромб 256 · Кадр 4 · Вместе'],
  ...[1,2].map(board=>['v=1111&chisto=1&preset=kv384&n=384&s=384&k=2&mode=pend&zerkalo=0&anim=0&board='+board,
    'Кватроскоп I · Ромб 384 · Шахматка '+board+' · Кадр 2'])
 ]);
 group('Кватроскоп в Ромбе‑2','../mayatnik/romb-2.html?v=1251&kvgrid=',[
  ['grid','Сетка в Маятнике'],['xor','XOR · различия'],['and','AND · общие единицы'],['xnor','XNOR · совпадения']
 ]);
 const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[хx×]/g,'x');
 function filter(){
  const words=normalize(id('search').value).split(/\s+/).filter(Boolean);
  let count=0;
  for(const box of groups.children){
   let found=0;
   for(const a of box.querySelectorAll('a')){
    const text=normalize(box.firstElementChild.textContent+' '+a.textContent);
    a.hidden=!words.every(word=>text.includes(word));
    if(!a.hidden)found++;
   }
   box.hidden=!found;count+=found;
  }
  id('total').textContent=count;id('empty').hidden=!!count;
 }
 id('search').addEventListener('input',filter);
 filter();

 function saved(){
  const works=id('works'),entries=[];
  let blocked=false;
  for(const [base,ns,label] of [[first,'kvadrotron:classic:','I'],[second,'kvadrotron:','II']]){
   try{
    const data=JSON.parse(localStorage.getItem(ns+'catalog:v1')||'[]');
    for(const entry of data){
     if(!entry||typeof entry.code!=='string'||!/^[A-Za-z0-9_-]+$/.test(entry.code))continue;
     entries.push({...entry,href:base+'#kv1='+entry.code,label});
    }
   }catch{blocked=true}
   try{
    const last=JSON.parse(localStorage.getItem(ns+'v1')||(base===second&&localStorage.getItem('kvatrotron:v1'))||'null');
    if(last?.modelContent?.rowLimit){
     entries.push({name:'Продолжить работу',href:base,rows:last.modelContent.rowLimit,label});
    }
    if(localStorage.getItem(ns+'nesting:v1')){
     entries.push({name:'Ручная сборка от точки',href:base+'&nest=1',label});
    }
   }catch{blocked=true}
   try{
    const prefix=ns+'nesting:v1:pyramids:right';
    for(const key of Object.keys(localStorage)){
     if(!key.startsWith(prefix))continue;
     const match=/^(:cube)?:(\d+)(?::pieces-(\d+))?(?::compact)?:poses$/.exec(key.slice(prefix.length));
     if(!match)continue;
     const n=Number(match[2]);if(n<1||n>64)continue;
     const parts=[...'ABCDEF'].filter((_,i)=>Number(match[3])&(1<<i)).join('');
     const href=base+'&nest=pyramids&right='+n+(match[1]?'&layout=cube':'')+(parts?'&rightPieces='+parts:'');
     entries.push({name:(match[1]?'Сборка куба':'Редактор')+' · '+(parts||'A–F'),href,rows:n,label});
    }
   }catch{blocked=true}
  }
  works.replaceChildren();
  for(const entry of entries.sort((a,b)=>(b.date||0)-(a.date||0))){
   const link=document.createElement('a'),name=document.createElement('span'),info=document.createElement('small');
   link.href=entry.href;name.textContent=entry.name||'Без названия';
   info.textContent='Кватроскоп '+entry.label+(entry.rows?' · '+rows(Number(entry.rows)):'')+
    (entry.date?' · '+new Date(entry.date).toLocaleDateString('ru-RU'):'');
   if(/^data:image\/(webp|png);base64,/.test(entry.thumb)){
    const img=new Image();img.src=entry.thumb;img.alt='';link.append(img);
   }
   name.append(info);link.append(name);works.append(link);
  }
  id('saved-count').textContent=entries.length;
  id('storage-note').textContent=blocked?'Часть локальных сохранений недоступна в этом браузере.':
   entries.length?'':'Здесь появятся сохранённые построения обоих Кватроскопов и сборки из редактора A–F.';
 }
 window.addEventListener('pageshow',()=>{saved();filter();update()});
 window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith('kvadrotron:'))saved()});
 saved();
})();
