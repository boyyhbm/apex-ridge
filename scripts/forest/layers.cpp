#include <cmath>
#include <algorithm>
using namespace std;
struct P {float x,y,z;};
struct V {float u,v;};
const int W=900,H=1500;
extern "C" void draw(const P *p,const V *uv,const unsigned *idx,int len,const unsigned char *tex, float h, float *depth,unsigned char *out,int view,int leaf) {
 auto point=[&](int i) {
  P a=p[i];
  if(view) a={-a.z,a.y,a.x};
  return P{W*.5f+a.x*(H-32)/h,H-12-a.y*(H-32)/h,a.z/h};
 };
 for(int k=0;k<len;k+=3) {
  unsigned i=idx[k],j=idx[k+1],m=idx[k+2];
  P a=point(i),b=point(j),c=point(m);
  int l=max(0,(int)floor(min({a.x,b.x,c.x}))),r=min(W-1,(int)ceil(max({a.x,b.x,c.x})));
  int lo=max(0,(int)floor(min({a.y,b.y,c.y}))),hi=min(H-1,(int)ceil(max({a.y,b.y,c.y})));
  b.x-=a.x;b.y-=a.y;c.x-=a.x;c.y-=a.y;
  float det=b.x*c.y-c.x*b.y;
  if(abs(det)<.001f)continue;
  for(int y=lo;y<=hi;y++) for(int x=l;x<=r;x++) {
   float f=((x-a.x)*c.y-(y-a.y)*c.x)/det,g=(b.x*(y-a.y)-b.y*(x-a.x))/det,e=1-f-g;
   if(e<0||f<0||g<0)continue;
   float z=e*a.z+f*b.z+g*c.z;
   int t=(z<-.054f?0:z>.054f?2:1)*W*H+y*W+x;
   if(depth[t]>z)continue;
   int u=int(floor(1024*(uv[i].u*e+uv[j].u*f+uv[m].u*g)))&1023;
   int v=int(floor(1024*(uv[i].v*e+uv[j].v*f+uv[m].v*g)))&1023;
   auto color=tex+4*(v*1024+u);
   if(color[3]<100)continue;
   float canopy=leaf?min(1.f,.55f+2.2f*sqrt(z*z+powf((x-W*.5f)/H,2))+.12f*(1.f-y/float(H))):.65f;
   for(int a=0;a<3;a++)out[4*t+a]=min(255.f,color[a]*canopy);
   out[4*t+3]=255;depth[t]=z;
  }
 }
}
