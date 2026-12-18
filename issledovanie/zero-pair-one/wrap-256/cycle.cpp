// Specialization of moveBranch, coneRows, drawLowerPass, accumulateBit for scene.json.
// -1 is empty, 0/1 are occupied. Coordinates start at 0.
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <vector>
using namespace std;
constexpr int W=1023,H=255,D=128,M=W-2*(D-1),P=2*M,F=42839;
using Field=array<int8_t,W*H>;
int tip(int t){
    int offset=(t%2?1:-1)*(t/2);
    return 127+((384+offset)%M+M)%M;
}
void advance(Field& a,int t){
    int x=tip(t);
    a[x]=1;
    const int8_t rule[3][2]={{-1,1},{1,1},{1,0}};
    for(int y=1;y<H;y++){
        int d=min(y,H-1-y);
        for(int i=y*W+x-d;i<=y*W+x+d;i+=2){
            // When x-d==0 or x+d==W-1 the outer parent is outside
            // the field. It contributes 0.
            int c=i-y*W;
            int b=(c>0 && a[i-W-1]==1)^(c<W-1 && a[i-W+1]==1);
            a[i]=rule[a[i]+1][b];
        }
    }
}
uint64_t fingerprint(const Field& a){
    uint64_t h=14695981039346656037ull;
    for(auto x:a)h=(h^uint8_t(x))*1099511628211ull;
    return h;
}
int diff(const Field& a,const Field& b){
    int n=0;
    for(size_t i=0;i<a.size();i++)n+=a[i]!=b[i];
    return n;
}
void writeField(const Field& a,int t){
    char name[64];sprintf(name,"f%d.bin",t);
    FILE* f=fopen(name,"wb");if(!f)exit(1);fwrite(a.data(),1,a.size(),f);fclose(f);
}
int main(){
    vector<Field> pool(3);
    Field &a=pool[0],&b=pool[1],&saved=pool[2];
    a.fill(-1);b=a;
    map<uint64_t,int> seen;
    int period=0;
    // At t=1+kP the tips and the next branch coincide. A hash match
    // is only a candidate. Replay below compares every byte.
    for(int t=1;t<=2000000;t++){
        advance(a,t);
        if((t-1)%P)continue;
        auto h=fingerprint(a);
        if(seen.count(h)){
            period=t-seen[h];printf("candidate %d and %d period %d\n",seen[h],t,period);fflush(stdout);break;
        }
        seen[h]=t;
    }
    if(!period)return 2;
    a.fill(-1);
    for(int t=1;t<=period;t++)advance(b,t);
    int first=-1,previous=-1;
    FILE* csv=fopen("trace.csv","w");
    fprintf(csv,"frame,tip,ones,zeros,empty,delta\n");
    for(int t=0;t<=max(F+period,seen.rbegin()->second+period);t++){
        if(t){advance(a,t);advance(b,t+period);}
        bool pending=first<0;
        if(pending||t==F||t==F+period){
            int n=diff(a,b);
            if(!n && pending){first=t;printf("first %d prior diff %d\n",first,previous);writeField(a,t);writeField(b,t+period);}
            if(pending && n)saved=a;
            if(pending && !n && t>0)writeField(saved,t-1);
            previous=n;
            if(t%32==0||!n||t==F)printf("t %d difference %d\n",t,n);
        }
        if(first>0 && t==first+period-1){
            writeField(a,t);
            for(int i=0;i<W*H;i++)if(a[i]!=saved[i])
                printf("x=%d y=%d %d -> %d\n",i%W,i/W,saved[i],a[i]);
        }
        if(t==F || t==F+period || t==F-P || (first>=0 && t==first+(F-first)%period))writeField(a,t);
        if(t==F)saved=a;
        if(t==F+period)printf("return F diff %d\n",diff(a,saved));
        if(pending || t<=first+period || t==F || t==F+period){
            int one=0,zero=0;
            for(auto v:a){one+=v==1;zero+=v==0;}
            fprintf(csv,"%d,%d,%d,%d,%d,%d\n",t,t?tip(t):-1,one,zero,W*H-one-zero,pending?previous:diff(a,b));
        }
    }
    fclose(csv);
    if(first<0)return 3;
    printf("START %d PERIOD %d EQUIVALENT %d\n",first,period,first+(F-first)%period);
}
