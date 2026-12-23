// Binary Puzzle. All coordinates here are zero-based. The field before the
// first pass is state 0. Run in a scratch directory (see report for commands).
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { W=1023, D=256, H=511, Q=16, T=4096, ANCHOR=1025, PERIOD=2097152, END=ANCHOR+PERIOD };
typedef uint64_t U;
typedef struct {U b[W][Q],occupied[W][Q]; int last;} Field;
static Field f[5],start[5];
static int fold(int x){ x=(x%1024+1024)%1024;return x>512?1024-x:x; }
static void step(Field *a,int k,int direction,int manual,int grow){
  int radius=(k+3)/4,dx=0,dy=0;
  if(manual && (k==1||k==2)) dx=-manual*k;
  else switch(k%4){
    case 1:dy=-radius;break; case 2:dx=radius*direction;break;
    case 3:dy=radius;break; default:dx=-radius*direction;
  }
  int x=255+fold(D-dx),y=fold(D-dy),w=x/64;
  U flag=1ULL<<(x%64);
  if(grow && !(a->occupied[y][w]&flag)){
    a->occupied[y][w]|=flag;a->b[y][w]|=flag;a->last=k+1;
  }
  U save=a->b[y][w];
  a->b[y][w]|=flag;
  for(int r=1;r<H;r++){
    int span=r<D?r:510-r, l=x-span, h=x+span;
    int first=l/64,last=h/64;
    U pattern=(l&1)?0xaaaaaaaaaaaaaaaaULL:0x5555555555555555ULL;
    U *parent=a->b[y+r-1],*row=a->b[y+r],*present=a->occupied[y+r];
    for(int j=first;j<=last;j++){
      U mask=pattern;
      if(j==first)mask&=~0ULL<<(l&63);
      if(j==last)mask&=~0ULL>>(63-(h&63));
      U z=parent[j],next=(z<<1)^(z>>1);
      if(j)next^=parent[j-1]>>63;
      if(j+1<Q)next^=parent[j+1]<<63;
      row[j]^=next&mask;
      if(grow && (present[j]&mask)!=mask){present[j]|=mask;a->last=k+1;}
    }
  }
  a->b[y][w]=save;
}
static int equal(Field *a,Field *b){
  return !memcmp(a->b,b->b,sizeof a->b)&&!memcmp(a->occupied,b->occupied,sizeof a->occupied);
}
static int diff(Field *a,Field *b){
  int n=0;
  for(int y=0;y<W;y++)for(int j=0;j<Q;j++)
    n+=__builtin_popcountll((a->b[y][j]^b->b[y][j])|(a->occupied[y][j]^b->occupied[y][j]));
  return n;
}
static int state(Field *a,int x,int y){
  U bit=1ULL<<(x%64);
  return (a->occupied[y][x/64]&bit)?!!(a->b[y][x/64]&bit):-1;
}
static void sample(int frame){
  char name[64];snprintf(name,sizeof name,"frame-%d.bin",frame);
  FILE *out=fopen(name,"wb");if(!out)exit(2);
  int holes=0,ones=0;
  for(int y=0;y<W;y++)for(int x=0;x<W;x++){
    int v=state(f,x,y);
    holes+=(v<0);ones+=(v==1);
    fputc((v+1)|((state(f+1,x,y)+1)<<2)|((state(f+2,x,y)+1)<<4),out);
  }
  fclose(out);
  printf("%d,%d,%d,%d,%d,%d\n",frame,W*W-holes,ones,diff(f,f+1),diff(f,f+2),diff(f+3,f+4));
}
// Observe the time each cell first becomes occupied in the actual run.
// A fixed slot at the right and bottom pads the board to 1024 square.
static void write_times(void){
  static uint16_t times[1024][1024];
  static Field original;
  U seen[W][Q]={0};
  for(int k=0;k<ANCHOR;k++){
    step(&original,k,1,1,1);
    for(int y=0;y<W;y++)for(int w=0;w<Q;w++){
      U fresh=original.occupied[y][w]^seen[y][w];
      seen[y][w]=original.occupied[y][w];
      while(fresh){
        times[y][w*64+__builtin_ctzll(fresh)]=k+1;
        fresh&=fresh-1;
      }
    }
  }
  FILE *out=fopen("growth.bin","wb"); if(!out)exit(2);
  fwrite(times,sizeof times,1,out); fclose(out);
}
int main(int argc,char **argv){
  write_times();
  if(argc==2 && !strcmp(argv[1],"growth"))return 0;
  // A=CW, B=CCW, C=mirror(B) via reflected manual prefix followed by CW.
  // Two controls are CW and CCW with the automatic route from the start.
  int targets[]={0,1,2,3,4,5,6,7,8,16,64,336,500,1024,1025,1200,4096,5120,6256,6272,6273,6274,6275,6276,6288,8192,16384,32768,47984};
  int n=0,last[3]={-2,-2,-2};
  FILE *intervals=fopen("matches.csv","w");if(!intervals)return 1;
  puts("step,occupied,ones,direct,reflected,automatic");
  for(int k=0;k<=END;k++){
    if(n<(int)(sizeof targets/sizeof targets[0]) && k==targets[n]){sample(k);n++;fflush(stdout);}
    for(int j=0;j<3;j++){
      int eq=j==2?equal(f+3,f+4):equal(f,f+1+j);
      if(eq!=last[j]){fprintf(intervals,"%d,%d,%d\n",k,j,eq);last[j]=eq;}
    }
    if(k==ANCHOR)memcpy(start,f,sizeof start);
    int shift=k-ANCHOR;
    if(shift>=T && !(shift&(shift-1))){
      fprintf(stderr,"%d",shift);
      for(int i=0;i<5;i++)fprintf(stderr,",%d",diff(f+i,start+i));
      fprintf(stderr,"\n");
    }
    if(k==END)break;
    for(int i=0;i<5;i++)step(f+i,k,(i==1||i==4)?-1:1,i>=3?0:i==2?-1:1,k<T+3);
  }
  fclose(intervals);
  for(int i=0;i<5;i++)if(f[i].last>ANCHOR || !equal(f+i,start+i)){
    fprintf(stderr,"Unconfirmed period, trajectory %d\n",i);
    return 1;
  }
}
