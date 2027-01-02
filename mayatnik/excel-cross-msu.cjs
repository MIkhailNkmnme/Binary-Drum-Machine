// node mayatnik/excel-cross-msu.cjs
// Схема полной развёртки N=34, без обрезки основания.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const rows=34,cell=16,cx=600,top=120,height=cell*rows;
const box=height*450/240,base=cell*63;
assert.equal(box,1020);
assert.equal(base,1008);
const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760" font-family="Arial,sans-serif" fill="#e8f5fa">
<title>Габаритная рамка Главного здания МГУ и развёртка креста при одинаковой высоте</title>
<rect width="1200" height="760" fill="#0a1721"/>
<text x="52" y="45" font-size="29" font-weight="bold">Рекурсивный крест и Главное здание МГУ</text>
<text x="53" y="78" font-size="21" fill="#a9c4d4">Высота одинакова. Одна клетка по обеим осям равна 120/17 м.</text>
<rect x="${cx-box/2}" y="${top}" width="${box}" height="${height}" stroke="#ffc672" stroke-width="2" fill="none"/>
<text x="1110" y="109" text-anchor="end" font-size="18" fill="#ffc672">Габариты МГУ 450 × 240 м</text>
<text transform="translate(64 392) rotate(-90)" text-anchor="middle" font-size="20">34 ряда</text>`];
function bits(n){
  if(n===1)return '1';
  const side=bits((n-n%2)/2);
  return side+(n%2)+side;
}
for(let i=1;i<=rows;i++){
  const row=bits(i), y=top+(i-1)*cell;
  assert.equal(row.length,2**(Math.floor(Math.log2(i))+1)-1);
  assert.equal(row.split('1').length-1,i);
  const left=cx-row.length*cell/2;
  for(const [j,b] of [...row].entries()){
    const color=b==='0'?'#264455':i%2?'#74dfff':'#ffa967';
    svg.push(`<rect x="${left+j*cell}" y="${y}" width="16" height="16" fill="${color}" stroke="#0a1721" stroke-width="0.8"/>`);
  }
  if((i&(i-1))===0&&i<=16){
    const x=cx+row.length*cell/2;
    const label=i===1?'1 клетка':i===2?'3 клетки':row.length+(i===16?' клетка':' клеток');
    const ty=top+(i-1)*cell+i*cell/2;
    svg.push(`<path d="M${x+6} ${ty}h36" stroke="#96b6ca"/><text x="${x+50}" y="${ty+6}" font-size="18">${label}</text>`);
  }
}
svg.push(`<path d="M96 676v9H1104v-9" stroke="#74dfff" fill="none" stroke-width="2"/>
<text x="600" y="715" font-size="21" text-anchor="middle">63 клетки · ширина 444 12/17 м</text>
<text x="600" y="744" font-size="18" fill="#adc4d0" text-anchor="middle">Рамка показывает только общие размеры здания. Уступы относятся к развёртке.</text></svg>`);
fs.writeFileSync(path.join(__dirname,'excel-cross-msu.svg'),svg.join('\n')+'\n');
