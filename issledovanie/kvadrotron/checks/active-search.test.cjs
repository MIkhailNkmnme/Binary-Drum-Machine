'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {cyclePlan,cycleRows,snakePlan,snakePosition,snakeSide,fieldPosition,matchField,matchRanges,fieldCycle}=require('../spiral-layout.js');
const {sierpinski}=require('../spiral-sources.js');

test('АктвПоиск · повтор всего цикла меняется после каждой полной строки',()=>{
 const rows=['11','00','010','11'],plan=cyclePlan(rows);
 assert.equal(plan.side,5);
 let expected='010';
 for(let i=0;i<=rows.length;i++){
  assert.equal(plan.prefix(i),expected);
  const lines=cycleRows(plan.prefix(i),plan.side);
  assert.equal(lines.length,5);
  for(let y=0;y<5;y++){
   assert.equal(lines[y].length,5);
   for(let x=0;x<5;x++)assert.equal(lines[y][x],expected[(5*y+x)%expected.length]);
  }
  if(i<rows.length)expected+=rows[i];
 }
 assert.equal(plan.total,expected.length);
});

test('АктвПоиск · размер по всем битам, включая 010, минимальный нечётный квадрат',()=>{
 for(const length of [1,5,6,7,21,22,23,65536,1000000]){
  const {side,total}=cyclePlan(['1'.repeat(length)]);
  assert.equal(total,length+3);
  assert.equal(side%2,1);
  assert.ok((side-2)**2<total&&total<=side**2);
 }
 const plan=cyclePlan(sierpinski('serp90',256));
 assert.equal(plan.total,65539);
 assert.equal(plan.side,257);
 for(const i of [0,1,2,127,255,256]){
  const period=plan.prefix(i),bits=cycleRows(period,plan.side).join('');
  assert.equal(period.length,3+i*i);
  assert.equal(bits.length,66049);
  for(let j=0;j<bits.length;j++)assert.equal(bits[j],period[j%period.length]);
 }
});

test('АктивПоиск2 · 01 → 011, полная искомая строка справа, без изменения первого режима',()=>{
 const rows=['1','101','0001','10','1'],plan=cyclePlan(rows,'01');
 assert.equal(plan.prefix(0),'01');
 assert.equal(plan.prefix(1),'011');
 assert.equal(plan.prefix(2),'011101');
 for(let i=0;i<=rows.length;i++){
  const prefix='01'+rows.slice(0,i).join('');
  assert.equal(plan.prefix(i),prefix);
  const stream=cycleRows(prefix,plan.side).join('');
  assert.equal(stream.length,plan.side**2);
  for(let j=0;j<stream.length;j++)assert.equal(stream[j],prefix[j%prefix.length]);
 }
 assert.equal(cyclePlan(rows).prefix(0),'010');
 assert.equal(cyclePlan(['1111111'],'01').side,3);
 assert.equal(cyclePlan(['1111111']).side,5);
 const full=cyclePlan(sierpinski('serp90',256),'01');
 assert.equal(full.total,65538);assert.equal(full.side,257);
 assert.equal(full.prefix(256),'01'+sierpinski('serp90',256).join(''));
});

test('Оба цикла · реверс, инверсия и совместный вариант меняют следующие префиксы',()=>{
 const rows=['100','101','001','000'];
 for(const seed of ['01','010']){
  const plan=cyclePlan(rows,seed);
  plan.append(0,'001');plan.append(1,'010');plan.append(2,'011');
  assert.equal(plan.prefix(0),seed);
  assert.equal(plan.prefix(1),seed+'001');
  assert.equal(plan.prefix(2),seed+'001010');
  assert.equal(plan.prefix(3),seed+'001010011');
  assert.equal(plan.prefix(4),seed+'001010011000');
  assert.throws(()=>plan.append(3,'00'));
  assert.equal(cycleRows(plan.prefix(3),plan.side).join('').slice(0,seed.length+9),seed+'001010011');
 }
 assert.deepEqual(rows,['100','101','001','000']);
});

test('АктивПоиск2 · возврат от 212 бит к 01 и повтор 20 шагов без потери найденных вариантов',()=>{
 const added='0 11 111 1000 10101 110001 1100110 00011111 111010011 1011111110 10010000011 101001111011 0101110011111 11110011011010 110100011110011 1001001101101100 10111011001001111 101100000001000011 1010111010010011111 01010101110010110100'.split(' ');
 const rows=Array.from({length:70},(_,i)=>'1'.repeat(i+1));
 const plan=cyclePlan(rows,'01');
 assert.equal(plan.side,51);assert.equal(plan.total,2487);
 added.forEach((word,i)=>plan.append(i,word));
 for(const direction of [-1,1])for(let k=0;k<=20;k++){
  const n=direction<0?20-k:k,period=plan.prefix(n);
  assert.equal(period,'01'+added.slice(0,n).join(''));
  assert.equal(period.length,2+n*(n+1)/2);
  const cells=cycleRows(period,plan.side).join('');
  assert.equal(cells.length,2601);
  for(let i=0;i<cells.length;i++)assert.equal(cells[i],period[i%period.length]);
 }
 plan.append(20,'0'.repeat(21));
 assert.equal(plan.prefix(21),plan.prefix(20)+'0'.repeat(21));
});

test('Актив 3 · оба размера начинают с нуля, поиск через стык',()=>{
 const snake=snakePlan(['1','11']);
 for(const [i,bits] of ['0','01','101','11101'].entries()){
  if(i)snake.step('first');
  assert.equal(snake.ring,bits);
  assert.equal(snakeSide(bits.length,false),183);
  assert.equal(snakeSide(bits.length,true),i?3:1);
 }
 assert.equal(snake.index,2);
 assert.equal(snake.log[2].pos,2);
 assert.equal(snake.log[2].wrap,true);
 assert.deepEqual(snakePosition('01','10101'),{pos:1,wrap:true});
 assert.equal(snakePosition('01','11'),null);
 assert.equal(snakeSide(10,true),5);
});

test('Актив 3 · правки, возврат, новая ветка и восстановление',()=>{
 const s=snakePlan(['1','11']);
 s.step('first');s.step('first');s.step('first');s.seek(2);
 assert.equal(s.ring,'101');assert.equal(s.index,1);
 s.replace('001');s.add('00');s.add('11',true);
 assert.equal(s.ring,'1100100');
 const copy=snakePlan(s.rows,s.log);
 copy.seek(2);assert.equal(copy.ring,'101');
 copy.seek(3);assert.equal(copy.ring,'001');
 assert.throws(()=>copy.replace('10x'));
 copy.add('1');assert.equal(copy.ring,'0011');assert.equal(copy.log.length,4);
 copy.step('first');assert.equal(copy.ring,'110011');
});

test('Актив 3 · четыре способа продления после промаха',()=>{
 for(const [rule,expected] of [['invert','0110'],['first','011'],['next','010'],['row','0100']]){
  const s=snakePlan(['11']);
  s.step('first');s.step(rule);assert.equal(s.ring,expected);
  s.seek(1);assert.equal(s.misses,1);
 }
});

test('Актив 3 · промах повторяет всю новую змейку до полного квадрата, находка только слева',()=>{
 const s=snakePlan(['1','11','00000']);
 s.step('first',true);
 assert.equal(s.ring,'010101010');assert.equal(s.index,0);
 assert.equal(s.log[0].bits.length,8);assert.equal(s.log[0].side,3);
 s.step('first',true);
 assert.equal(s.ring,'1010101010');assert.equal(s.index,1);
 s.step('first',true);
 assert.equal(s.ring,'10101010100'.repeat(3).slice(0,25));
 assert.equal(s.log[2].side,5);
 const copy=snakePlan(s.rows,s.log);
 copy.seek(1);assert.equal(copy.ring,'010101010');
 copy.seek(0);copy.step('first',false);assert.equal(copy.ring,'01');
});
test('Актив 3 · повторные промахи, длинная инверсия и ручные биты',()=>{
 const s=snakePlan(['1111111111']);
 for(const side of [3,5,7]){
  const period=s.ring+'1';
  s.step('first',true);
  assert.equal(s.ring,period.repeat(Math.ceil(side**2/period.length)).slice(0,side**2));
 }
 s.seek(0);s.step('row',true);assert.equal(s.ring,'0'.repeat(25));
 s.replace('0001');s.step('next',true);assert.equal(s.ring,'000110001');
});

test('Актив 3 · при промахе 101 + 010, затем повтор результата в растущем поле',()=>{
 for(const grow of [false,true]){
  const s=snakePlan(['000']);
  s.replace('101');s.step('invert',grow);
  assert.equal(s.index,0);
  assert.equal(s.ring,grow?'101010101':'101010');
  const copy=snakePlan(s.rows,s.log);
  copy.seek(1);assert.equal(copy.ring,'101');
  copy.seek(2);assert.equal(copy.ring,s.ring);
 }
});
test('Актив 3 · повторный промах инвертирует всю новую змейку, включая ведущие нули',()=>{
 const s=snakePlan(['11111']);
 s.replace('0010');s.step('invert');assert.equal(s.ring,'00101101');
 s.step('invert');assert.equal(s.ring,'0010110111010010');
 s.seek(1);s.step('invert',true);assert.equal(s.ring,'001011010');
});

test('Актив 3 · замкнутые прямые через края, углы и более одного оборота',()=>{
 const n=5;
 for(const [dir,dx,dy,x,y] of [['→',1,0,4,1],['↓',0,1,2,4],['↘',1,1,4,4],['↗',1,-1,4,0]]){
  const values=new Int8Array(n*n);
  for(let i=0;i<3;i++)values[((y+i*dy+n)%n)*n+(x+i*dx)%n]=1;
  const hit=fieldPosition('11100111001',[{field:'A',width:n,values}]);
  assert.deepEqual(hit,{field:'A',dir,x,y,layer:'',wrap:true});
  assert.equal(fieldPosition('111001111',[{field:'A',width:n,values}]),null);
 }
});
test('Актив 3 · сверка всех прямых с прямым обходом от каждой клетки, в том числе A+B',()=>{
 const n=5,values=Int8Array.from('1000100101100100001101011',Number);
 const b=Int8Array.from('0110110001011010001100001',Number);
 for(const second of [null,b]){
  const field=second?'A+B':'B',paths=new Map();
  for(const [dir,dx,dy] of [['→',1,0],['↓',0,1],['↘',1,1],['↗',1,-1]]){
   for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let start=0;start<(second?2:1);start++){
    let text='',wrap=false,xx=x,yy=y;
    for(let i=start;text.length<11;i++){
     const layer=second?i%2:0;
     text+=(layer?b:values)[yy*n+xx];
     const key=[dir,x,y,layerName(second,start),wrap].join();
     if(!paths.has(text))paths.set(text,new Set());
     paths.get(text).add(key);
     if(!second||layer){
      xx+=dx;yy+=dy;
      if(xx===n||yy===n||yy<0)wrap=true;
      xx%=n;yy=(yy+n)%n;
     }
    }
   }
  }
  function layerName(b,start){return b?start?'B':'A':''}
  for(let value=2;value<4096;value++){
   const row=value.toString(2).slice(1);
   const hit=fieldPosition(row,[{field,width:n,values,second}]);
   if(!paths.has(row))assert.equal(hit,null,row);
   else{
    assert.ok(hit,row);
    assert.ok(paths.get(row).has([hit.dir,hit.x,hit.y,hit.layer,hit.wrap].join()),row);
   }
  }
 }
});
test('Актив 3 · приоритет кольца, находка вместо инверсии, возврат, замкнутый обход спирали',()=>{
 const grid={width:3,field:'XOR',values:Int8Array.from('100000001',Number)};
 const path=[0,1,2,3,4,5,6,7,8];
 const hit=fieldPosition('11',[grid],false,[['↻',path]]);
 assert.deepEqual(hit,{field:'XOR',x:2,y:2,dir:'↻',wrap:true,layer:''});
 const s=snakePlan(['11','11']);s.step('invert',false,()=>hit,2);
 assert.equal(s.ring,'110');assert.equal(s.log[0].grid.field,'XOR');
 s.step('invert',false,()=>assert.fail('уже найдено в змейке'),2);
 assert.equal(s.ring,'11110');
 s.seek(0);s.step('invert',false,()=>null,0);assert.equal(s.ring,'01');
});

test('Актив 3 · цвет инверсий сохраняется при повторе квадрата, вставках и возврате',()=>{
 const s=snakePlan(['1','11']);
 s.step('invert',true);assert.equal(s.valueAt(1,true),'010101010');
 s.step('invert',true);assert.equal(s.valueAt(2,true),'0010101010');
 s.step('invert',true);assert.equal(s.valueAt(3,true),'0010101010111111111100101');
 s.add('11',true);assert.equal(s.valueAt(4,true),'00'+s.valueAt(3,true));
 s.replace('101');assert.equal(s.valueAt(5,true),'000');
 s.seek(1);s.add('00');assert.equal(s.valueAt(2,true),'01010101000');
 assert.equal(s.valueAt(2),'01010101000');
});
test('Актив 3 · в истории 101 и инверсия 010 окрашены раздельно',()=>{
 const s=snakePlan(['000']);s.replace('101');s.step('invert');
 const loaded=snakePlan(s.rows,s.log);
 assert.equal(loaded.valueAt(1),'101');
 assert.equal(loaded.valueAt(2),'101010');
 assert.equal(loaded.valueAt(2,true),'000111');
});

const {squarePath}=require('../spiral-sources.js');
const axis=require('../spiral-axis.js');
test('Актив 3 · видимые части совпадения по обе стороны стыка',()=>{
 const hit={type:'hit',pos:2,bits:'11'};
 assert.deepEqual(matchRanges(hit,3),[[0,1],[2,3]]);
 assert.deepEqual(matchRanges(hit,5),[[2,4]]);
 assert.deepEqual(matchRanges({...hit,bits:'1111'},3),[[0,3]]);
 assert.deepEqual(matchRanges({...hit,grid:{}},3),[]);
});
test('Актив 3 · ранняя находка на кадре 4 и достройка только после 9 промахов',()=>{
 const path=squarePath(3),mirror=axis.map(3,'diag');
 const job=fieldCycle('01010','110010010',path,mirror,1,true);
 for(let i=0;i<4;i++){job.next();assert.equal(job.done,false)}
 job.next();assert.equal(job.done,true);assert.equal(job.hit.frame,4);
 assert.equal(job.hit.field,'A+B');assert.equal(job.hit.layer,'B');
 const miss=fieldCycle('00000001','1010',path,mirror,1,true);
 for(let i=1;i<=9;i++){
  miss.next();assert.equal(miss.checked,i);assert.equal(miss.done,i===9);assert.equal(miss.hit,null);
 }
});
test('Актив 3 · результат, слой и координаты совпадают с исходным кадром',()=>{
 const n=5,path=squarePath(n),count=n*n;
 for(const id of ['diag','anti','h','v'])for(const both of [true,false])for(const mode of [1,2,3]){
  const mirror=axis.map(n,id),ring='10011001';
  for(const row of ['10111','11000110','000000100','011011','1010','101110001001','00000101001111']){
   const scan=fieldCycle(row,ring,path,mirror,mode,both);
   let expected=null,frame=0;
   for(;frame<count;frame++){
    const a=new Uint8Array(count),b=new Uint8Array(count);
    for(let i=0;i<count;i++){
     a[path[i]]=+ring[((i+(both?frame:0))%count)%ring.length];
     b[mirror(path[i])]=+ring[((i+count-frame)%count)%ring.length];
    }
    const fields=[['A',a],['B',b],['A+B',a,b],['XOR',a.map((v,i)=>v^b[i])]]
     .map(([field,values,second])=>({field,values,second,width:n}));
    expected=fieldPosition(row,fields,mode&1,mode&2?[['↻',path],['↺',path.map(mirror)]]:[]);
    if(expected)break;
   }
   while(!scan.done)scan.next();
   if(!expected){assert.equal(scan.hit,null);continue}
   assert.deepEqual(scan.hit,{...expected,frame,width:n,both});
   const picture=matchField(ring,{bits:row,grid:scan.hit},path,mirror);
   assert.equal(picture.cells.map(c=>c.bit).join(''),row);
   assert.equal(picture.cells[0].x,expected.x);assert.equal(picture.cells[0].y,expected.y);
  }
 }
});
test('Актив 3 · полный повтор периода и укороченная последняя копия',()=>{
 const p=squarePath(3),m=axis.map(3,'h');
 const full=fieldCycle('000000000001','101',p,m,1,true);
 for(let i=0;i<3;i++)full.next();
 assert.equal(full.period,3);assert.equal(full.checked,9);assert.equal(full.done,true);
 assert.equal(fieldCycle('0','1010',p,m,1,true).period,9);
});
