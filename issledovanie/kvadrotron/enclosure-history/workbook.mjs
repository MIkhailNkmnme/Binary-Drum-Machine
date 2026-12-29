// Run with Node and @oai/artifact-tool next to counts.json
import { Workbook, SpreadsheetFile, FileBlob } from '@oai/artifact-tool';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const raw=JSON.parse(await fs.readFile('counts.json','utf8'));
const out='outputs/01a2be7f-3ecc-70e2-924d-81de7892dfff';
await fs.mkdir(out,{recursive:true});
const wb=Workbook.create({defaultFont:'Calibri'});
const [summary,counts,cells]=['Сводка','Области','Клетки'].map(name=>wb.worksheets.add(name));
const ink='#112B41',mint='#116E68',dark='#17455D',frost='#E2F3F1',gray='#546E81',ice='#F0F6FA',white='#FFFFFF';
const letters='CDEFGHIJKLMNOPQRS'.split('');
const gaps=letters.map((_,i)=>i);
const ar=raw.map(row=>row.map(a=>{
 let n=0,t=0;
 for(let i=1;i<a.length;i+=2){n+=a[i+1];t+=a[i]*a[i+1]}
 return [n,t];
}));
const r=(s,ref)=>s.getRange(ref);
function band(s,ref,text,fill,color,size=11,height=22,bold=false){
 const v=r(s,ref);v.merge();v.values=[[text]];
 v.format={fill,font:{name:'Calibri',size,bold,color},horizontalAlignment:'left',verticalAlignment:'center',rowHeight:height};
}
function head(s,ref,row){
 const v=r(s,ref);v.values=[row];v.format={fill:dark,font:{bold:true,size:10,color:white},horizontalAlignment:'center',verticalAlignment:'center',rowHeight:27};
}
function setup(s,last,rows,title,desc){
 s.showGridLines=false;
 r(s,'A1:A'+rows).format.columnWidth=2.5;
 r(s,'A1:'+last+'1').format.rowHeight=8;
 band(s,'B2:'+last+'2','  '+title,ink,white,16,32,true);
 band(s,'B3:'+last+'3','   '+desc,frost,mint,11,24);
 s.freezePanes.freezeRows(5);
}
function body(v){
 v.format={font:{size:10,color:ink},horizontalAlignment:'center',verticalAlignment:'center',rowHeight:17};
 v.setNumberFormat('#,##0;[Red](#,##0);0');
}
for(const [metric,s] of [counts,cells].entries()){
 const name=metric?'Клетки в найденных областях':'Число найденных областей';
 setup(s,'T',773,name+'   /   Кадры 0–767','Квадроромб   •   1 в 0   •   1–50 клеток   •   В каждой колонке ровно указанное число угловых прорех.');
 r(s,'B1:S1').format.columnWidth=8;
 r(s,'T1').format.columnWidth=12;
 band(s,'B4:T4','   Столбец «Всего» суммирует 17 отдельных групп. Ноль означает, что совпадений нет.',ice,gray,10);
 head(s,'B5:T5',['Кадр',...gaps,'Всего']);
 r(s,'C5:S5').setNumberFormat('"= "0');
 body(r(s,'B6:T773'));
 r(s,'B6:S773').values=ar.map((row,k)=>[k,...row.map(v=>v[metric])]);
 r(s,'B6:B773').format.fill=ice;
 r(s,'B6:B773').format.font.bold=true;
 for(const col of letters.filter((_,i)=>i%2===0))r(s,col+'6:'+col+'773').format.fill='#F5F9FB';
 r(s,'T6:T773').formulas=ar.map((_,i)=>['=SUM(C'+(i+6)+':S'+(i+6)+')']);
 r(s,'T6:T773').format.fill=frost;
 r(s,'T6:T773').format.font.bold=true;
 r(s,'C6:S773').conditionalFormats.addCustom('=C6=0',{font:{color:'#94A5B4'}});
 r(s,'C6:S773').conditionalFormats.addCustom('=AND(C6>0,C6=MAX(C$6:C$773))',{fill:'#9EE6D3',font:{bold:true,color:ink}});
}
setup(summary,'K',32,'Квадроромб   /   Когда появляются и исчезают окружения','Маятник ЛевПрав   •   Ось 383   •   ИЛИ   •   0°   •   1 в 0   •   1–50 клеток   •   768 кадров');
r(summary,'B1:K1').format.columnWidth=13.5;
band(summary,'B4:K4','   Прорехи считаются точно. Первый и последний кадры, а также первая пауза указаны по номеру кадра K.',ice,gray,10);
head(summary,'B5:K5',['Прорех','Первый K','Пик, обл.','K пика','Пауза с K','Послед. K','Кадров с 1+','Всего обл.','Пик, кл.','K пика кл.']);
body(r(summary,'B6:K22'));
r(summary,'B6:K22').values=gaps.map(g=>{
 const ns=ar.map(row=>row[g][0]),k=ns.findIndex(Boolean),gap=ns.findIndex((n,i)=>i>k&&!n);
 return [g,k,null,null,gap===-1?'нет':gap,ns.findLastIndex(Boolean),null,null,null,null];
});
for(const g of gaps){
 const row=6+g,col=letters[g],ref="'Области'!"+col+'6:'+col+'773',ref2="'Клетки'!"+col+'6:'+col+'773';
 r(summary,'D'+row+':E'+row).formulas=[['=MAX('+ref+')','=MATCH(D'+row+','+ref+',0)-1']];
 r(summary,'H'+row+':K'+row).formulas=[['=COUNTIF('+ref+',">0")','=SUM('+ref+')','=MAX('+ref2+')','=MATCH(J'+row+','+ref2+',0)-1']];
 if(g%2===0)r(summary,'B'+row+':K'+row).format.fill=ice;
}
r(summary,'B6:B22').format.fill=frost;
r(summary,'B6:B22').format.font.bold=true;
r(summary,'D6:D22').format.font.color=mint;
r(summary,'D6:D22').format.font.bold=true;
band(summary,'B24:K24','  Как читать результаты',dark,white,11,24,true);
[
 'Пик — максимум за один кадр. При совпадении в сводке указан первый кадр пика. В таблицах выделены все максимумы.',
 'Пауза — первый пустой кадр после появления. Последний K = 767 означает, что на конце изученного диапазона есть находки.',
 '«Кадров с 1+» — число кадров с находками. «Всего обл.» учитывает каждое появление, включая повторы на том же месте.',
 'На кадре 21 без прорех найдено 320 областей и 1 000 клеток. С 15 прорехами есть поздний возврат на кадрах 750–752.',
 'С 16 прорехами последний кадр в выборке — 139. Области крупнее 50 клеток встречаются ещё на кадрах 142 и 148.',
 'Слои A и C берут K, B и D берут K−1 с ограничением снизу на 0. Углы слоёв 0°, 90°, 180°, 270°. Общий поворот 0°.',
 'Источник и формы по кадрам   •   https://1001100.online/issledovanie/kvadrotron/enclosure-history/?v=1'
].forEach((t,i)=>band(summary,'B'+(25+i)+':K'+(25+i),'   '+t,i%2?white:ice,ink,10,21));
wb.recalculate();
const filename=out+'/enclosures.xlsx';
const file=await SpreadsheetFile.exportXlsx(wb);await file.save(filename);
const check=await SpreadsheetFile.importXlsx(await FileBlob.load(filename));
const areas=check.worksheets.getItem('Области');
assert.equal(areas.getRange('C27').values[0][0],320);
assert.equal(check.worksheets.getItem('Клетки').getRange('C27').values[0][0],1000);
const errors=await check.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:50}});
console.log(errors.ndjson.slice(0,240));
console.log(check.worksheets.getItem('Сводка').getRange('B6:K6').values);
for(const [i,sheetName] of ['Сводка','Области','Клетки'].entries()){
 const img=await wb.render({sheetName,range:i?'A1:T15':'A1:K31',scale:1,format:'png'});
 await fs.writeFile('preview'+i+'.png',new Uint8Array(await img.arrayBuffer()));
}
r(counts,'C27').values=[[10000]];wb.recalculate();
assert.equal(r(summary,'D6').values[0][0],10000);
console.log('Test edit OK');