// Букварь Битполя. Карта и оформление из frame.cjs, на выходе NV12 BT.709.
#include <stdint.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <immintrin.h>
enum { N=131841, M=363*363, MAX=3840*2160, VIEWS=8 };
typedef uint8_t byte;
static int W,H,S;
static byte bits[2*N], plane[MAX], frame[MAX*3/2], glass[640*640];
static int cells[M][14];
typedef struct { unsigned p; byte r,g,b,a; } Line;
static struct { int x,y,n; Line *marks; } aim[VIEWS+5];
static byte yuv[3][16];
static void color(int i,double r,double g,double b){
 double y=.2126*r+.7152*g+.0722*b;
 yuv[0][i]=16.5+219*y/255;
 yuv[1][i]=128.5+112*(b-y)/(.9278*255);
 yuv[2][i]=128.5+112*(r-y)/(.7874*255);
}
static void readMap(void *dst,size_t len){
 if(fread(dst,1,len,stdin)!=len){perror("map");exit(1);}
}
static void load(void){
 readMap(bits,N);memcpy(bits+N,bits,N);
 readMap(cells,sizeof cells);
 for(int i=0;i<7;i++){byte c[3];readMap(c,3);color(i,c[0],c[1],c[2]);}
 for(int j=-5;j<VIEWS;j++){
  int i=j<0?VIEWS+5+j:j;
  if(j>=0){readMap(&aim[i].x,4);readMap(&aim[i].y,4);}
  readMap(&aim[i].n,4);
  size_t size=sizeof(Line)*aim[i].n;
  aim[i].marks=malloc(size);readMap(aim[i].marks,size);
 }
 if(getchar()!=EOF)exit(2);
}
static inline void tiles(int *pos,byte c,int scale){
 for(int j=0;j<3;j++){
  byte *d=plane+pos[j];
  d[0]=c;
  if(scale==2)d[1]=d[W]=d[W+1]=c;
 }
}
static void paint(int t,int scale){
 const byte *left=bits+t,*right=bits+N-t;
 for(int i=0;i<M;i++){
  int *m=cells[i];
  byte a=left[m[0]],b=right[m[1]];
  tiles(m+2,1+a,scale);tiles(m+5,3+b,scale);
  tiles(m+8,a==b?0:a?2:4,scale);tiles(m+11,5+(a^b),scale);
 }
}
static void magnify(int t,int v){
 int r=160*S, x=aim[v].x,y=aim[v].y;
 const byte normal[]={0,1,2,3,4,5,6},inv[]={0,2,1,4,3,6,5},pair[]={0,1,4,3,2,5,6};
 const byte *lut=t%60<30?normal:(x<W/2&&y>H/2?pair:inv);
 for(int j=0;j<r;j++)memcpy(glass+j*r,plane+(y-r/2+j)*W+x-r/2,r);
 for(int j=0;j<2*r;j++){
  int d=j<r?r-1-j:j-r;
  byte *out=plane+(H/2-r+j)*W+W/2-r;
  for(int k=d;k<2*r-d;k++)out[k]=lut[glass[j/2*r+k/2]];
 }
}
// Map two adjacent rows of palette indices to luma and centred 2x2 chroma.
static void convert(void){
 const __m128i y=_mm_loadu_si128((void*)yuv[0]),u=_mm_loadu_si128((void*)yuv[1]),v=_mm_loadu_si128((void*)yuv[2]);
 const __m128i even=_mm_setr_epi8(0,2,4,6,8,10,12,14,-1,-1,-1,-1,-1,-1,-1,-1);
 const __m128i odd=_mm_add_epi8(even,_mm_set1_epi8(1));
 for(int row=0;row<H;row+=2)for(int xx=0;xx<W;xx+=16){
  int x=xx>W-16?W-16:xx;
  int p=W*row+x;
  __m128i a=_mm_loadu_si128((void*)(plane+p)),b=_mm_loadu_si128((void*)(plane+p+W));
  __m128i cu=_mm_avg_epu8(_mm_shuffle_epi8(u,a),_mm_shuffle_epi8(u,b));
  __m128i cv=_mm_avg_epu8(_mm_shuffle_epi8(v,a),_mm_shuffle_epi8(v,b));
  cu=_mm_avg_epu8(_mm_shuffle_epi8(cu,even),_mm_shuffle_epi8(cu,odd));
  cv=_mm_avg_epu8(_mm_shuffle_epi8(cv,even),_mm_shuffle_epi8(cv,odd));
  _mm_storeu_si128((void*)(frame+p),_mm_shuffle_epi8(y,a));
  _mm_storeu_si128((void*)(frame+p+W),_mm_shuffle_epi8(y,b));
  _mm_storeu_si128((void*)(frame+W*H+row/2*W+x),_mm_unpacklo_epi8(cu,cv));
 }
}
static void overlay(int v){
 for(int j=0;j<aim[v].n;j++){
  Line l=aim[v].marks[j];
  int p=l.p,q=W*H+(p/W/2)*W+(p%W & ~1);
  color(7,l.r,l.g,l.b);
  frame[p]=(frame[p]*(255-l.a)+yuv[0][7]*l.a+127)/255;
  if(!(p&1)&&!((p/W)&1))for(int k=0;k<2;k++)
   frame[q+k]=(frame[q+k]*(255-l.a)+yuv[1+k][7]*l.a+127)/255;
 }
}
// From the same square at step zero, reveal each disjoint residue class.
// Keep all earlier levels on screen. No resampling, intermediate bitmaps or tweening.
static int build(int t){
 int stage=t<420?0:t<840?1:t<1260?2:3;
 int elapsed=t-stage*420;
 memset(plane,0,W*H);
 for(int i=0;i<M;i++){
  int *m=cells[i],x=i%363,y=i/363;
  byte a=bits[m[0]],b=bits[m[1]];
  byte c[4]={1+a,3+b,a==b?0:a?2:4,5+(a^b)};
  int nx=stage==1?4:stage==2?16:32,ny=stage==1?4:32;
  int phase=(y%ny)*nx+x%nx;
  int next=phase*360<elapsed*nx*ny;
  for(int panel=0;panel<4;panel++){
   if(!stage){
    if((m[panel==1?1:0]%M)*360>=elapsed*M)continue;
    int ox=(panel%2)*W/2+(W/2-363*S)/2,oy=(panel/2)*H/2+(H/2-363*S)/2;
    byte *d=plane+(oy+y*S)*W+ox+x*S;
    d[0]=c[panel];
    if(S==2)d[1]=d[W]=d[W+1]=c[panel];
   }else for(int layer=0;layer<stage-1+next;layer++){
    byte *d=plane+m[2+3*panel+layer];
    d[0]=c[panel];
    if(S==2)d[1]=d[W]=d[W+1]=c[panel];
   }
  }
 }
 return VIEWS+1+stage;
}
int main(int argc,char **argv){
 if(argc!=4)return 1;
 int start=atoi(argv[1]),end=atoi(argv[2]);
 S=atoi(argv[3]);W=S==2?3840:1080;H=S==2?2160:1920;
 if(start<0||end>N+1800||start>=end||(S!=1&&S!=2))return 1;
 load();
 for(int t=start;t<end;t++){
  int v=t/300%VIEWS;
  if(t<N){
   if(S==2)paint(t,2);else paint(t,1);
   magnify(t,v);
  }else v=build(t-N);
  convert();overlay(v);overlay(VIEWS);
  if(fwrite(frame,1,W*H*3/2,stdout)!=(size_t)(W*H*3/2))return 2;
 }
 return fflush(stdout)!=0;
}
