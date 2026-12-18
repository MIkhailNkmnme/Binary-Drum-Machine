// Node + playwright-core. Read the same binary field as the interactive study.
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');
(async()=>{
  const browser = await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../../issledovanie/romb-down-256/five-phases/index.html')).href);
    const {images,stats} = await page.evaluate(async()=>{
      const {input,frame} = await largeTest.readShot(6);
      const addr = (i,j,k)=>(i+j+k)*511+255+i-j;
      const fields = [256,255].map((n,k)=>Uint8Array.from({length:n*n},(_,p)=>{
        const value = input[addr(p%n,Math.floor(p/n),k)];
        if(value!==0 && value!==1)throw Error('Пустота в квадрате');
        return value;
      }));
      let count=0;
      for(let y=0;y<511;y++)for(let x=0;x<511;x++){
        const occupied=Math.abs(x-255)+Math.abs(y-255)<=255;
        const k=(x+y+1)%2,n=256-k,i=(x-255+y-k)/2,j=(255-x+y-k)/2;
        const inside=i>=0&&i<n&&j>=0&&j<n;
        if(inside!==occupied || input[y*511+x] !== (inside?fields[k][j*n+i]:2))throw Error('Ошибка сборки');
        if(inside)count++;
      }
      if(count!==130561)throw Error('Число битов');
      // Each B cell has an A neighbour directly below it in the original diamond.
      const match=(a,b)=>b.every((v,p)=>v===a[(1+Math.floor(p/255))*256+1+p%255]);
      if(!match(...fields))throw Error('Различие с нижним соседом на снимке 6');
      const differing=[],centerCounts=[[0,0],[0,0]],exactAbove=[0,0];
      for(let shot=1;shot<=256;shot++){
        const data=(await largeTest.readShot(shot)).input;
        centerCounts[shot%2][data[255*511+255]]++;
        let errors=0,above=0;
        for(let j=0;j<255;j++)for(let i=0;i<255;i++){
          const p=addr(i,j,1);
          if(data[p]!==data[p+511])errors++;
          if(data[p]!==data[p-511])above++;
        }
        if(above===0)exactAbove[shot%2]++;
        if(errors)differing.push([shot,errors]);
      }
      if(differing.length!==128||differing.some(([s],i)=>s!==2*i+1))throw Error('Чётность снимков');
      if(exactAbove[0]!==0||exactAbove[1]!==128||centerCounts.some(row=>row[0]!==128))
        throw Error('Верхние соседи или центральный бит');
      const canvas=(w,h)=>{
        const c=document.createElement('canvas');c.width=w;c.height=h;
        return c.getContext('2d');
      };
      const images={},stats=[];
      const g=canvas(1152,920),bg='#08141e',light='#e6eff6',muted='#a4bbc9';
      g.fillStyle=bg;g.fillRect(0,0,1152,920);
      g.imageSmoothingEnabled=false;
      const label=(t,x,y,s,c=light,bold=600)=>{
        g.textAlign='center';g.font=bold+' '+s+'px "Segoe UI",sans-serif';g.fillStyle=c;g.fillText(t,x,y);
      };
      for(let k=0;k<2;k++){
        const n=256-k,bits=fields[k],cx=294+564*k,c=k?'#ffce73':'#74dfd2';
        const raw=canvas(n,n);
        bits.forEach((v,p)=>{
          raw.fillStyle=v?'#fff':'#000';
          raw.fillRect(p%n,Math.floor(p/n),1,1);
        });
        images['-'+n]=raw.canvas.toDataURL();
        const initial=k?'Б':'А';
        label(initial+'   ·   '+n+' × '+n,cx,40,28,c);
        label(k?'65 025 битов':'65 536 битов',cx,71,19,muted);
        g.fillStyle='#345161';g.fillRect(cx-n-1,351-n,2*n+2,2*n+2);
        g.drawImage(raw.canvas,cx-n,352-n,2*n,2*n);
        label(k?'Центр в одной клетке':'Центр между четырьмя клетками',cx,651,22,c);
        const m=6+k,s=28,cy=772,offset=(n-m)/2;
        const values=[];
        for(let y=0;y<m;y++)for(let x=0;x<m;x++){
          const bit=bits[(offset+y)*n+offset+x];
          const central=Math.abs(x-(m-1)/2)<=.5 && Math.abs(y-(m-1)/2)<=.5;
          const px=cx+(x-m/2)*s,py=cy+(y-m/2)*s;
          g.fillStyle=central?c:bit?'#d7e6ed':'#203744';g.fillRect(px+1,py+1,s-2,s-2);
          label(String(bit),px+14,py+20,17,central||bit?bg:light);
          if(central)values.push(bit);
        }
        if(!k){
          g.beginPath();g.arc(cx,cy,4,0,2*Math.PI);g.fillStyle=bg;g.fill();
          g.strokeStyle='white';g.lineWidth=1.5;g.stroke();
        }
        label(k?'(127, 127)   ·   бит '+values[0]:'(127½, 127½)',cx,901,19,muted);
        stats.push({n,values,ones:bits.reduce((s,b)=>s+b,0)});
      }
      images['']=g.canvas.toDataURL();
      return {images,stats:{frame,count,fields:stats,centerCounts,exactAbove,differing:differing.length}};
    });
    for(const [suffix,data] of Object.entries(images)){
      fs.writeFileSync(path.join(__dirname,'chess-pair'+suffix+'.png'),Buffer.from(data.split(',')[1],'base64'));
    }
    console.log(JSON.stringify(stats));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
