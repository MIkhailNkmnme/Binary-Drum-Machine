const assert=require("node:assert/strict");
const {orient,search}=require("../../mayatnik/mayatnik-rhomb-wave-match.js")();
let seed=1217;
function grid(width,height) {
  return {width,height,cells:Uint8Array.from({length:width*height},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)%3)};
}
function brute(a,b){
  const options=[];
  for(let dy=1-a.height;dy<b.height;dy++)for(let dx=1-a.width;dx<b.width;dx++){
    let zeros=0,ones=0,different=0;
    for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
      const u=a.cells[y*a.width+x],X=x+dx,Y=y+dy;
      if(!u||X<0||Y<0||X>=b.width||Y>=b.height)continue;
      const v=b.cells[Y*b.width+X];
      if(!v)continue;
      if(u!==v)different++;
      else if(u===1)zeros++;
      else ones++;
    }
    const score=zeros+ones-different;
    if(score>0)options.push({dx,dy,score,zeros,ones,different,distance:dx*dx+dy*dy});
  }
  return options.sort((a,b)=>b.score-a.score||a.distance-b.distance).slice(0,3);
}
for(let i=0;i<300;i++){
  const a=grid(i%13+1,i%7+1),b=grid(i%9+1,i%11+1);
  assert.deepEqual(search(a,b),brute(a,b));
}
const g={width:3,height:2,cells:[1,2,0,0,1,2]};
assert.deepEqual([...orient({...g,matrix:[0,1,-1,0]}).cells],[0,1,1,2,2,0]);
assert.deepEqual([...orient({...g,matrix:[-1,0,0,1]}).cells],[0,2,1,2,1,0]);
assert.deepEqual(search({width:1,height:1,cells:[0]},g),[]);
console.log("OK 300 exhaustive shift comparisons, rotations, mirrors and holes");
