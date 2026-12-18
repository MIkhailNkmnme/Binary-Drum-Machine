// Build with cl /O2 /EHsc /std:c++17 center-color.cpp
#define CENTER_2048
#include "original.cpp"
#include <cstdio>
int main(int argc,char** argv){
    if(argc!=3)return 1;
    vector<Byte> in(W*H),out(W*H);
    auto f=fopen(argv[1],"rb");
    if(!f || fread(in.data(),1,in.size(),f)!=in.size())return 2;
    fclose(f);
    original(in.data(),out.data());
    f=fopen(argv[2],"wb");
    if(!f || fwrite(out.data(),1,out.size(),f)!=out.size())return 3;
    fclose(f);
}
