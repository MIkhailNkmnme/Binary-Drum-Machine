const {read,grid,empty:E,recover}=require('../../issledovanie/romb-down-256/diamond-xor/grid.js'),assert=require('node:assert/strict');
const rows=read('diamond'), mask=rows.map(r=>r.map(b=>b!==E));
const groups=new Map(),s5=new Set(),s4=new Set();
// Fixed support: 13 occupied sites of an upright diamond. Only rule A.
// Axes run diagonally from the top towards the right and left respectively.
function test(R,example){
 const edges=grid(R), expanded=Array.from({length:8},()=>Array(8).fill(E));
 for(const e of edges)if(e.keep!==E){
   const i=(e.x+e.y-3)/2+1,j=(e.y-e.x+5)/2+1;assert.equal(expanded[j][i],E);expanded[j][i]=e.keep;
 }
 assert.equal(expanded.flat().filter(x=>x!==E).length,36);
 // Pool all 16 groups of four. Empty sites contribute no parity.
 const A=Array.from({length:4},(_,v)=>Array.from({length:4},(_,u)=>{
   let z=0;for(let y=2*v;y<2*v+2;y++)for(let x=2*u;x<2*u+2;x++)z^=Number(expanded[y][x]===1);return z;
 }));
 // Positions in the fifth phase: top/right on row 0, left/bottom on row 1.
 const C=[[R[1][2],R[2][3]],[R[2][1],R[3][2]]];
 const key=A.flat().join(''); groups.set(key,(groups.get(key)||0)+1);s5.add(key+C.flat().join(''));s4.add(expanded.flat().join(''));
 // Decode from the four phase blocks and C alone, without the original samples.
 const out=Array.from({length:5},()=>Array(5).fill(E));
 out[0][2]=A[0][0];out[1][1]=out[0][2]^A[1][0];out[1][3]=out[0][2]^A[0][1];out[2][0]=A[3][0];out[2][4]=A[0][3];out[4][2]=A[3][3];out[3][1]=out[4][2]^A[3][2];out[3][3]=out[4][2]^A[2][3];out[2][2]=A[1][1]^out[0][2]^out[1][1]^out[1][3];
 out[1][2]=C[0][0];out[2][3]=C[0][1];out[2][1]=C[1][0];out[3][2]=C[1][1];
 assert.deepEqual(out,R);
 // Independently decode only the retained 6x6 diamond values.
 const B=edges.map(e=>({x:e.x,y:e.y,keep:expanded[(e.y-e.x+5)/2+1]?.[(e.x+e.y-3)/2+1]??E}));
 assert.deepEqual(recover(B,mask,'keep'),R);
 if(example) {
   const phases=[[1,1],[0,1],[1,0],[0,0]].map(([x,y])=>
     [y,y+2].map(j=>[A[j][x],A[j][x+2]]));
   console.log(JSON.stringify({large:A,phases,centres:C}));
 }
}
for(let b=0;b<8192;b++){let k=0;test(rows.map(r=>r.map(v=>v===E?E:(b>>k++)&1)))}
assert.equal(groups.size,512);
assert.deepEqual([...new Set(groups.values())],[16]);
assert.equal(s5.size,8192);
assert.equal(s4.size,8192);
console.log({big:groups.size,n:[...new Set(groups.values())],fifth:s5.size,small:s4.size});test(rows,true);
