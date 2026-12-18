// One cell spans two coordinate units. Its centre is (2x,2y).
const diamondXor = (() => {
  const empty = '∅';
  const patterns = {
    five: ['.1.', '010', '.0.'],
    diamond: ['..1..', '.101.', '00110', '.100.', '..0..'],
    square: ['01011', '11001', '10101', '00011', '01010']
  };
  function read(name) {
    return patterns[name].map(row => Array.from(row, v => v === '.' ? empty : Number(v)));
  }
  function combine(a,b,keep) {
    if(a !== empty && b !== empty) return a ^ b;
    if(a === 1 || b === 1) return 1;
    if(keep && (a === 0 || b === 0)) return 0;
    return empty;
  }
  function grid(rows) {
    const n=rows.length, edges=[];
    const at=(x,y)=>rows[y]?.[x] ?? empty;
    function add(x,y,dx,dy) {
      const a=at(x,y), b=at(x+dx,y+dy);
      edges.push({x:2*x+dx,y:2*y+dy,a,b,keep:combine(a,b,true),drop:combine(a,b,false)});
    }
    for(let y=0;y<n;y++) for(let x=-1;x<n;x++) add(x,y,1,0);
    for(let y=-1;y<n;y++) for(let x=0;x<n;x++) add(x,y,0,1);
    return edges;
  }
  // Given the original footprint, decode left to right. An empty edge
  // cannot touch a 1 under either rule. A missing input has parity zero.
  function recover(edges,mask,mode) {
    const left=new Map(edges.filter(e=>e.x%2).map(e=>[e.x+','+e.y,e[mode]]));
    return mask.map((row,y)=>{
      let prev=0;
      return row.map((present,x)=>{
        if(!present){prev=0;return empty;}
        const value=left.get((2*x-1)+','+2*y);
        if(value===undefined) throw Error('Missing edge');
        prev ^= Number(value===1);
        return prev;
      });
    });
  }
  return {empty,read,grid,recover,combine};
})();
if(typeof module !== 'undefined') module.exports = diamondXor;
