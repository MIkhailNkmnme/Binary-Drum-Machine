// Two N=1024 experiments. Coordinates use a one-cell empty border.
// Indices: 0 background, 1 zero, 2 one, 3/4 painted bits, 5 neighbours.
#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <vector>
using namespace std;
using Pixel=unsigned char;
constexpr int W=2047, H=1023, S=W+2, A=(H+2)*S;
using Grid=vector<Pixel>;
const int dirs[]={-1,1,-S,S,-S-1,-S+1,S-1,S+1};

// The first occupied row of each parity defines the axes (mask 3).
vector<int> seeds(const Grid& g){
    vector<int> cols, axes;
    int found=0;
    for(int y=1;y<=H && found!=3;y++){
        cols.clear();
        for(int x=1;x<=W;x++) if(g[y*S+x]) cols.push_back(x);
        int n=int(cols.size()), kind=n%2?2:1;
        if(!n || (found&kind)) continue;
        found|=kind;
        axes.push_back(cols[n/2]);
        if(kind==1) axes.push_back(cols[n/2-1]);
    }
    return axes;
}

void colour(Grid& g, int degree, Pixel* dst){
    vector<int> pending;
    pending.reserve(W*H/4);
    auto spread=[&](int start,Pixel target){
        const Pixel source=g[start];
        pending.push_back(start);
        g[start]=target;
        while(!pending.empty()){
            const int i=pending.back();
            pending.pop_back();
            for(int k=0;k<degree;k++){
                int j=i+dirs[k];
                if(g[j]==source){g[j]=target;pending.push_back(j);}
            }
        }
    };
    for(int x:seeds(g)) for(int y=1;y<=H;y++){
        int i=y*S+x;
        if(g[i]==1||g[i]==2) spread(i,Pixel(g[i]+2));
    }
    // Only the original painted components may seed a neighbouring component.
    for(int y=1;y<=H;y++)for(int i=y*S+1;i<=y*S+W;i++){
        if(g[i]!=1 && g[i]!=2) continue;
        for(int k=0;k<degree;k++){
            Pixel p=g[i+dirs[k]];
            if(p==3 || p==4){spread(i,5);break;}
        }
    }
    for(int y=1;y<=H;y++) copy_n(&g[y*S+1],W,dst+(y-1)*W);
}

void advanceFrame(Grid& g,int t,bool pairOne){
    // Two alternating tips, bouncing between columns 511 and 1535 (zero-based).
    int offset=(t/2)%2048;
    if(offset>512)offset=1024-offset;
    if(offset< -512)offset=-1024-offset;
    int x=1024+((t&1)?offset:-offset);
    g[S+x]=2;
    // Both scenes skip a zero in an empty cell. Only the 0,0 entry differs.
    const Pixel next[3][2]={{0,2},{Pixel(pairOne?2:0),2},{2,1}};
    for(int y=1;y<H;y++){
        int radius=min(y,H-1-y), end=(y+1)*S+x+radius;
        for(int i=end-2*radius;i<=end;i+=2){
            int bit=(g[i-S-1]==2)^(g[i-S+1]==2);
            g[i]=next[g[i]][bit];
        }
    }
}

int main(int argc,char** argv){
    if(argc!=5) return 1;
    bool one=atoi(argv[1])==1;
    int first=atoi(argv[2]),step=atoi(argv[3]);
    if(first<1||step<1)return 2;
    FILE* out=fopen(argv[4],"wbx");
    if(!out) return 3;
    Grid field(A);
    constexpr int batch=8;
    vector<Grid> work(batch);
    Grid pixels(size_t(batch)*H*W);
    int t=0;
    for(int base=0;base<4096;base+=batch){
        for(int i=0;i<batch;i++){
            while(t<first+(base+i)*step)advanceFrame(field,++t,one);
            work[i]=field;
        }
        #pragma omp parallel for num_threads(4) schedule(dynamic)
        for(int i=0;i<batch;i++)colour(work[i],one?8:4,pixels.data()+i*W*H);
        if(fwrite(pixels.data(),1,pixels.size(),out)!=pixels.size())return 4;
        if((base+batch)%128==0){printf("%d / 4096 frame %d\n",base+batch,t);fflush(stdout);}
    }
    return fclose(out);
}
