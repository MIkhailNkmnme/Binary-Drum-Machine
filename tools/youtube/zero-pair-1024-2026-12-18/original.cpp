// Full-resolution XNOR layer for the supplied scene only. Sides, side columns,
// two axis contact colours, unpainted neighbours and previous-frame apex paint.
#include <algorithm>
#include <vector>
using namespace std;
using Byte=unsigned char;
#ifdef CENTER_2048
constexpr int W=4095,H=2047,S=W+2,N=S*(H+2);
#else
constexpr int W=2047,H=1023,S=W+2,N=S*(H+2);
#endif
constexpr int delta[]={-1,1,S,-S};
extern "C" __declspec(dllexport) void original(const Byte *in, Byte *out) {
    vector<Byte> g(N),marks(N);
    vector<vector<int>> axes;
    vector<int> columns,stack;
    int found=0;
    for(int y=1;y<=H;y++){
        columns.clear();
        for(int x=1;x<=W;x++){
            int i=y*S+x;
            g[i]=in[(y-1)*W+x-1]&3;
            if(found!=3 && g[i]) columns.push_back(x);
        }
        int n=(int)columns.size(),kind=n%2?2:1;
        if(n && !(found&kind)){
            int c=columns[n/2];
            if(kind==1) axes.push_back({columns[n/2-1],c});
            else axes.push_back({c-1,c+1});
            found|=kind;
        }
    }
    // Mark 1 = ordinary area. Mark 2 = contact after a gap, grows only
    // horizontally or downwards inside the area. Mark 3 = neighbouring region.
    auto spread=[&](int seed,int layer) {
        Byte bit=g[seed],before=layer==2?1:0;
        if(!bit || marks[seed]!=before)return;
        marks[seed]=Byte(layer);
        stack.push_back(seed);
        while(!stack.empty()){
            int i=stack.back();stack.pop_back();
            for(int k=0;k<(layer==2?3:4);k++){
                int j=i+delta[k];
                if(g[j]==bit && marks[j]==before){
                    marks[j]=Byte(layer);
                    stack.push_back(j);
                }
            }
        }
    };
    for(auto& axis:axes)for(int x:axis)for(int y=1;y<=H;y++) spread(y*S+x,1);
    for(auto& axis:axes)for(int x:axis)for(int side:{-1,1}){
        if(find(axis.begin(),axis.end(),x+side)!=axis.end())continue;
        bool mismatch=false,alternate[3]={};
        for(int y=1;y<=H;y++){
            int i=y*S+x,j=i+side;
            int bit=g[i];
            if(!bit || !g[j])continue;
            if(g[j]!=bit){mismatch=true;continue;}
            if(mismatch){alternate[bit]=!alternate[bit];mismatch=false;}
            if(alternate[bit] && marks[i] && marks[j]){spread(i,2);spread(j,2);}
        }
    }
    for(int y=1;y<=H;y++)for(int x=1;x<=W;x++){
        int i=y*S+x;
        if(g[i] && !marks[i])for(int d:delta){
            if(marks[i+d]==1 || marks[i+d]==2){spread(i,3);break;}
        }
    }
    for(int y=1;y<=H;y++)for(int x=1;x<=W;x++){
        int i=y*S+x,j=(y-1)*W+x-1;
        int apex=in[j]>>2;
        out[j]=Byte(!g[i]?0:apex?7+apex:marks[i]==3?5:marks[i]==2?5+g[i]:marks[i]==1?2+g[i]:g[i]);
    }
}
