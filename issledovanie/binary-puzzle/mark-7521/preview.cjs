const sharp=require("sharp"), fs=require('fs');
const {frames,palette,size}=JSON.parse(fs.readFileSync(__dirname+'/data.js','utf8').split('=')[1].split(';\n')[0]);
let s='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="414"><rect width="1080" height="414" fill="#091620"/><g font-family="DejaVu Sans,sans-serif" fill="#cbe3ec" font-size="21">';
for(const [n,j] of [15,16,17].entries()){
 const f=frames[j],x0=24+n*354;
 s+='<text x="'+x0+'" y="34" font-weight="bold" fill="'+(n===1?'#ffda83':'#cbe3ec')+'">−7 '+(Math.abs(f.n)-7000)+'</text>';
 for(let i=0;i<1296;i++)s+='<rect x="'+(x0+i%36*9)+'" y="'+(48+Math.floor(i/36)*9)+'" width="9" height="9" fill="#'+palette[f.rgb.charCodeAt(i)-65]+'"/>';
 s+='<path d="M'+(x0+99)+' 41h9l-4.5 6z" fill="#ffda83"/>';
 s+='<text x="'+x0+'" y="399" font-size="17">'+['Совпадает с образцом','Образец','Изменились 259 клеток'][n]+'</text>'
}
sharp(Buffer.from(s+'</g></svg>')).png().toFile(__dirname+'/compare-7521.png');
