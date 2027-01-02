const Carpet=(()=>{
 'use strict';
 const source=typeof module!=='undefined'?require('../spiral-sources.js'):KvSearchSource;
 function build(n){return source.sierpinski('serp-carpet',n)}
 function zeroAt(n,x,y){
  for(let i=1;i<=n;i++){
   const unit=3**(n-i);
   if(Math.floor(x/unit)%3===1&&Math.floor(y/unit)%3===1)return i;
  }
  return 0;
 }
 return {build,zeroAt,maxLevel:source.maxCarpet};
})();
if(typeof module!=='undefined')module.exports=Carpet;
