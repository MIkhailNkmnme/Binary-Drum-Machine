// 2048 XNOR, diagonal connectivity, side columns, two transition levels.
// Indexed pixels, 0 is transparent. Rows outside the actual raster are empty.
#include <algorithm>
#include <vector>
#include <cstdint>
#include <cmath>
using namespace std;
using B=uint8_t;
constexpr int W=4095,H=2047,screen=4096,rows=2160;
struct Axis{int a,b,left,right;};
struct Pool{
  vector<B> bits,mark;
  vector<int> stack,cols,pairs;
  vector<Axis> axes;
  void paint(const int8_t* raw,int lane,B* result,int pitch,int dx,int dy){
    int w=lane<0?W:2048,h=lane<0?H:1024,s=w+2,area=s*(h+2);
    const int d[]={s-1,s+1,-s-1,-s+1};
    bits.assign(area,0);mark.assign(area,0);axes.clear();
    auto g=bits.data(),m=mark.data();
    int found=0,minx=w,maxx=-1;
    for(int y=0;y<h;y++){
      const int yy=lane<0?y:2*y+(lane>>1);
      if(yy>=H)continue;
      const int ox=lane<0?0:lane&1,stride=lane<0?1:2;
      const auto src=raw+yy*W;
      B* row=g+(y+1)*s+1;
      const int n=(W-1-ox)/stride+1;
      for(int x=0;x<n;x++)row[x]=B(src[x*stride+ox]+1);
      int l=0,r=w-1;
      while(l<w&&!row[l])l++;
      if(l==w)continue;
      while(!row[r])r--;
      minx=min(minx,l);maxx=max(maxx,r);
      if(found==3)continue;
      cols.clear();
      for(int x=l;x<=r;x++)if(row[x])cols.push_back(x+1);
      const int size=int(cols.size()),kind=size%2?2:1;
      if(found&kind)continue;
      found|=kind;
      int a=cols[(size-1)/2],b=cols[size/2];
      const int sum=a+b;
      if(kind==2){a--;b++;}
      axes.push_back({a,b,(sum-1)/2,(sum+2)/2});
    }
    auto spread=[&](int seed,B color){
      const B v=g[seed],prior=color==2?1:0;
      if(!v || m[seed]!=prior)return;
      m[seed]=color;stack.push_back(seed);
      while(!stack.empty()){
        int i=stack.back();stack.pop_back();
        for(int z=0;z<(color==2?2:4);z++){
          int j=i+d[z];
          if(g[j]==v && m[j]==prior){m[j]=color;stack.push_back(j);}
        }
      }
    };
    for(auto axis:axes)for(int x:{axis.a,axis.b})if(x>0&&x<=w)
      for(int i=s+x;i<=(h*s+x);i+=s)spread(i,1);
    for(auto axis:axes)for(int x:{axis.a,axis.b})for(int side:{-1,1}){
      if(x<=0||x>w||x+side==axis.a||x+side==axis.b)continue;
      bool mismatch=false,alt[3]={};
      for(int i=s+x;i<=h*s+x;i+=s){
        const int j=i+side;const B v=g[i];
        if(!v||!g[j])continue;
        if(g[j]!=v){mismatch=true;continue;}
        if(mismatch){alt[v]=!alt[v];mismatch=false;}
        if(alt[v] && m[i] && m[j]){spread(i,2);spread(j,2);}
      }
    }
    // Simultaneous seeds on all axes before advancing to the next level.
    vector<int> cursors(axes.size()*h);
    for(B color:{3,4}){
      pairs.clear();int k=0;
      for(auto axis:axes)for(int y=1;y<=h;y++,k++){
        int &off=cursors[k],limit=min(axis.left-1,w-axis.right);
        for(;off<=limit;off++){
          int a=y*s+axis.left-off,b=y*s+axis.right+off;
          if(g[a]&&g[a]==g[b]&&!m[a]&&!m[b]){
            pairs.push_back(a);pairs.push_back(b);off++;break;
          }
        }
      }
      for(int i:pairs)spread(i,color);
    }
    for(int y=1;y<=h;y++)for(int i=y*s+1;i<=y*s+w;i++){
      if(!g[i]||m[i])continue;
      for(int a:d)if(m[i+a]&&m[i+a]<5){spread(i,5);break;}
    }
    // Anchor the outside of each phase. At full width reduce the empty
    // margin rather than cutting bits or downsampling the source.
    if(lane>=0)dx=lane%2 ? max(0,screen-17-maxx) : min(screen-w,16-minx);
    for(int y=0;y<h;y++){
      int row=(y+1)*s+1;
      const int start=max(0,-dx),end=min(w,screen-dx);
      for(int x=start;x<end;x++){
        int i=row+x;
        if(!m[i])continue;
        const B c=m[i]==1?g[i]:m[i]==2?B(2+g[i]):B(m[i]+2);
        result[(y+dy)*pitch+dx+x]=c;
      }
    }
  }
};
extern "C" __declspec(dllexport) void amber(const int8_t* raw,B* frame){
  Pool p;
  for(int lane=0;lane<4;lane++)p.paint(raw,lane,frame,screen+1,0,lane<2?16:1120);
  p.paint(raw,-1,frame,screen+1,0,56);
}
