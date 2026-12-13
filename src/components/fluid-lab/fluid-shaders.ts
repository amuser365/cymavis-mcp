// Original implementation of semi-Lagrangian advection + MAC pressure projection.
// Square periodic domain: cell-centred pressure/dye, right/top face velocities in RG.
export const FLUID_VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
}`;
export const FLUID_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
// Float simulation textures need high-precision samples as well as highp arithmetic.
// sampler2D otherwise defaults to lowp on GLES hardware (including float texture lookups).
precision highp sampler2D;
uniform sampler2D a;
uniform sampler2D b;
uniform sampler2D c;
uniform int mode;
uniform float n;
uniform float m;
uniform float dt;
uniform float alpha;
uniform vec4 push;
uniform vec4 ink;
uniform vec3 colour0;
uniform vec3 colour1;
uniform vec2 res;
uniform int view;
uniform float exposure;
uniform float silk;
out vec4 outColor;
const float PI = 3.141592653589793;
vec4 atA(ivec2 q) { ivec2 N=max(textureSize(a,0),ivec2(1)); return texelFetch(a,(q%N+N)%N,0); }
vec4 atB(ivec2 q) { ivec2 N=max(textureSize(b,0),ivec2(1)); return texelFetch(b,(q%N+N)%N,0); }
vec4 bilerpA(vec2 p) {
 vec2 g=fract(p)*vec2(textureSize(a,0))-0.5; ivec2 q=ivec2(floor(g)); vec2 f=fract(g);
 return mix(mix(atA(q),atA(q+ivec2(1,0)),f.x),mix(atA(q+ivec2(0,1)),atA(q+ivec2(1,1)),f.x),f.y);
}
vec4 bilerpB(vec2 p) {
 vec2 g=fract(p)*vec2(textureSize(b,0))-0.5; ivec2 q=ivec2(floor(g)); vec2 f=fract(g);
 return mix(mix(atB(q),atB(q+ivec2(1,0)),f.x),mix(atB(q+ivec2(0,1)),atB(q+ivec2(1,1)),f.x),f.y);
}
vec2 velocityA(vec2 p) { return vec2(bilerpA(p-vec2(0.5/n,0)).r,bilerpA(p-vec2(0,0.5/n)).g); }
vec2 velocityB(vec2 p) { return vec2(bilerpB(p-vec2(0.5/n,0)).r,bilerpB(p-vec2(0,0.5/n)).g); }
vec2 distanceTo(vec2 p,vec2 centre) { vec2 d=abs(p-centre); return min(d,1.0-d); }
float blob(vec2 p) { vec2 d=distanceTo(p,push.xy); return exp(-dot(d,d)/(ink.x*ink.x)); }
void main() {
  ivec2 q=ivec2(gl_FragCoord.xy); vec2 p=(vec2(q)+0.5)/m;
  vec4 here=atA(q); vec4 L=atA(q-ivec2(1,0)),R=atA(q+ivec2(1,0));
  vec4 B=atA(q-ivec2(0,1)),T=atA(q+ivec2(0,1));
  if(mode==0) { outColor=vec4(0); return; }
  if(mode==1) { // impulse at each face
    vec2 f=vec2(blob(p+vec2(0.5/n,0)),blob(p+vec2(0,0.5/n)));
    outColor=vec4(clamp(here.rg+push.zw*f,vec2(-1.5),vec2(1.5)),0,0); return;
  }
  if(mode==2) { // passive dye impulse, never changes fluid density
    float k=blob(p)*ink.y; outColor=vec4(min(here.rg+vec2(ink.z,1.0-ink.z)*k,vec2(4)),0,0); return;
  }
  if(mode==3) { // backtrace each MAC face, midpoint integration
    vec2 px=p+vec2(0.5/n,0),py=p+vec2(0,0.5/n);
    vec2 vx=velocityA(px),vy=velocityA(py);
    vec2 bx=px-dt*velocityA(px-0.5*dt*vx),by=py-dt*velocityA(py-0.5*dt*vy);
    outColor=vec4(velocityA(bx).x,velocityA(by).y,0,0); return;
  }
  if(mode==4) { // implicit physical viscosity; b is immutable RHS
    outColor=vec4((atB(q).rg+alpha*(L.rg+R.rg+B.rg+T.rg))/(1.0+4.0*alpha),0,0); return;
  }
  if(mode==5) { // MAC divergence
    outColor=vec4((here.r-L.r+here.g-B.g)*n,0,0,0); return;
  }
  if(mode==6) { // pressure Poisson, b is divergence
    outColor=vec4((L.r+R.r+B.r+T.r-atB(q).r/(n*n))*0.25,0,0,0); return;
  }
  if(mode==7) { // forward pressure gradient, b is pressure
    float pc=atB(q).r;
    outColor=vec4(here.rg-n*vec2(atB(q+ivec2(1,0)).r-pc,atB(q+ivec2(0,1)).r-pc),0,0); return;
  }
  if(mode==8) { // dye advection; alpha is fade only, not viscosity
    vec2 v=velocityB(p); vec2 mid=p-0.5*dt*v;
    outColor=bilerpA(p-dt*velocityB(mid))*exp(-dt/alpha); return;
  }
  if(mode==9) { outColor=here; return; }
  // Display is evaluated at canvas resolution, independent of the calculation grid.
  vec2 uv=gl_FragCoord.xy/res;
  vec2 dye=max(bilerpA(uv).rg,vec2(0));
  vec3 base=vec3(0.018,0.033,0.055);
  float density=dye.r+dye.g;
  // Preserve the chosen hues as ink overlaps instead of driving both towards white.
  vec3 pigment=(colour0*dye.r+colour1*dye.g)/max(density,0.00001);
  float opacity=1.0-exp(-density*2.4*exposure);
  vec3 rgb=mix(base,pigment,opacity);
  if(silk>0.5 && view!=1) {
    // Artistic relief from the tracer gradient. It does not feed back into the flow solver.
    vec2 h=1.0/vec2(textureSize(a,0));
    vec2 dR=bilerpA(uv+vec2(h.x,0)).rg,dL=bilerpA(uv-vec2(h.x,0)).rg;
    vec2 dT=bilerpA(uv+vec2(0,h.y)).rg,dB=bilerpA(uv-vec2(0,h.y)).rg;
    vec2 grad=0.5*vec2(dR.r+dR.g-dL.r-dL.g,dT.r+dT.g-dB.r-dB.g);
    vec3 normal=normalize(vec3(-grad*14.0,1.0));
    vec3 light=normalize(vec3(-0.45,0.7,1.0));
    float diffuse=max(dot(normal,light),0.0);
    float glint=pow(max(dot(normal,normalize(light+vec3(0,0,1))),0.0),24.0);
    // Keep the light tinted by the selected ink; no additive white specular band.
    vec3 surface=pigment*(0.72+0.23*diffuse+0.08*glint);
    rgb=mix(base,surface,opacity);
  }
  if(view==1) {
    // Cell-centred curl from reconstructed centre velocities.
    float h=1.0/n;
    float curl=(velocityB(uv+vec2(h,0)).y-velocityB(uv-vec2(h,0)).y
      -velocityB(uv+vec2(0,h)).x+velocityB(uv-vec2(0,h)).x)*0.5*n;
    float k=1.0-exp(-abs(curl)*0.32);
    rgb=base+mix(vec3(0.25,0.62,0.95),vec3(0.98,0.54,0.28),step(0.0,curl))*k;
  }
  if(view==2) {
    rgb=base+0.45*(rgb-base);
    vec2 tile=floor(uv*18.0), centre=(tile+0.5)/18.0;
    vec2 cv=velocityB(centre); float speed=length(cv);
    vec2 dir=cv/max(speed,0.00001); vec2 z=(uv-centre)*18.0;
    vec2 rot=vec2(dot(z,dir),dot(z,vec2(-dir.y,dir.x)));
    float len=clamp(speed*1.4,0.03,0.32);
    float shaft=(1.0-smoothstep(0.018,0.038,abs(rot.y)))*step(-len,rot.x)*step(rot.x,len);
    float head=(1.0-smoothstep(0.018,0.035,abs(abs(rot.y)-(len-rot.x)*0.6)))*step(len-0.14,rot.x)*step(rot.x,len);
    rgb+=vec3(0.6,0.87,0.95)*max(shaft,head)*smoothstep(0.003,0.025,speed);
  }
  float vignette=1.0-0.24*dot(uv-0.5,uv-0.5);
  outColor=vec4(rgb*vignette,1);
}`;
