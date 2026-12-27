// Один список для страницы исследований и каталогов обоих Кватроскопов.
(()=>{
 'use strict';
 const target=document.querySelector('[data-kv-examples]');
 if(!target)return;
 const url=new URL(target.dataset.kvExamples,document.baseURI);
 const pair='pyramids&left=9&right=5';
 const cube='pyramids&right=7&layout=cube';
 const sections=[
  ['Построение от вершины',[
   ['rows','Шаг ½ и 1×2 в одной плоскости'],
   ['compare','1×4 и 1t4 · первые четыре ряда'],
   ['filled','Заполнение пустых мест в каждом слое'],
   ['vertices','Сдвиг на ряд и четыре боковые вершины'],
   ['overlap','Общие кубики · подсветка и отдельный вид']
  ]],
  ['Две пирамиды и статистика',[
   [pair,'1t4 · 9 рядов и 1×4 · 5 рядов'],
   [pair+'&leftPieces=A&rightPieces=A','A · только нечётная'],
   [pair+'&piece=even','B · только чётная'],
   [pair+'&piece=both','AB · без боковых'],
   [pair+'&rightPieces=CD','C и D · пересечения по X'],
   [pair+'&rightPieces=EF','E и F · пересечения по Z'],
   [pair+'&angle=edge','Вид на ребро'],
   ['pyramids&left=9&right=4&angle=xz-1&axes=1','Выбор слоёв и оси · 9 и 4 ряда'],
   ['pyramids&left=9&right=7&rightPieces=BDE&angle=-xz&axes=1','BDE · 7 рядов справа'],
   [pair+'&angle=xz-1','Вид на вершину и заливка A–F']
  ]],
  ['Сборка, повороты и глубина',[
   ['pyramids&right=3&rightPieces=BF&angle=top','BF · 3 ряда сверху'],
   ['pyramids&right=7&rightPieces=ABE&axes=1','ABE · положение по осям'],
   [cube+'&angle=xz-1','Разворот C–F наружу'],
   [cube+'&angle=xz-1&join=ABCD','ABCD · соединение по X'],
   [cube+'&angle=xz-1&join=ABCDEF','ABCDEF · пирамида из 455 кубиков'],
   [cube+'&angle=xz-1&join=six','ABCDEF · 595 кубиков без пересечений в объёме 13³'],
   [cube+'&angle=xz-1&voids=1','Шесть карт пустот · 7 рядов'],
   [cube+'&angle=front&depth=1','Глубина 0/1 · спереди'],
   ['pyramids&right=4&layout=cube&angle=front&voids=1','Карта пустот +Z · 4 ряда спереди']
  ]]
 ];
 for(const [title,items] of sections){
  const group=document.createElement('div'),label=document.createElement('strong');
  label.textContent=title;group.append(label);
  for(const [params,name] of items){
   const link=document.createElement('a');
   link.href=url.href+'&sample=1&nest='+params;
   link.textContent=name;
   link.target='_blank';link.rel='noopener';
   group.append(link);
  }
  target.append(group);
 }
})();
