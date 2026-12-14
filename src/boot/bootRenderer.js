// KAIRA boot and shutdown scene: a small self-contained WebGL2 renderer with no
// dependencies. Geometry is generated here; frame(seconds, shuttingDown) draws it.
export const BOOT_SECONDS = 6.4;
const INTRO = 3.4; // cinematic approach before the machine comes apart
export const SHUTDOWN_SECONDS = INTRO + 4.95;

export function createBootRenderer(cv, ov, G_) {
const PI=Math.PI;let W=1440,H=900,VW=1440,VH=900,K=1;const gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'});
if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw new Error('WebGL2 unavailable');
const V=[],GR=[];let cur=null;function G(type,d={}){cur={type,s:V.length/7,...d};GR.push(cur)}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nz=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function tri(a,b,c,m){const n=nz(cr(sub(b,a),sub(c,a)));for(const p of[a,b,c])V.push(...p,...n,m)}
const quad=(a,b,c,d,m)=>{tri(a,b,c,m);tri(a,c,d,m)};
function ears(p){const idx=p.map((_,i)=>i),res=[];const area=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let g=0;while(idx.length>3&&g++<999){for(let i=0;i<idx.length;i++){const a=idx[(i+idx.length-1)%idx.length],b=idx[i],c=idx[(i+1)%idx.length];if(area(p[a],p[b],p[c])<=0)continue;
 if(idx.some(k=>k!=a&&k!=b&&k!=c&&area(p[a],p[b],p[k])>=0&&area(p[b],p[c],p[k])>=0&&area(p[c],p[a],p[k])>=0))continue;res.push([a,b,c]);idx.splice(i,1);break}}res.push(idx.slice(0,3));return res}
// extruded polygon with chamfered edges; map(u,v,d) -> world
function solid(poly,map,d0,d1,m,bev=3){let s=0;poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length];s+=p[0]*q[1]-q[0]*p[1]});if(s<0)poly=poly.slice().reverse();const n=poly.length;
 const inner=poly.map((p,i)=>{const a=poly[(i+n-1)%n],c=poly[(i+1)%n],e=nz([p[0]-a[0],p[1]-a[1],0]),f=nz([c[0]-p[0],c[1]-p[1],0]),n1=[-e[1],e[0]],n2=[-f[1],f[0]],k=bev/Math.max(.35,1+n1[0]*n2[0]+n1[1]*n2[1]);return[p[0]+(n1[0]+n2[0])*k,p[1]+(n1[1]+n2[1])*k]});
 const o=map(0,0,0),h=sub(map(0,0,1),o),flip=dot(cr(sub(map(1,0,0),o),sub(map(0,1,0),o)),h)<0;const T=(a,b,c)=>flip?tri(a,c,b,m):tri(a,b,c,m),Q=(a,b,c,d)=>{T(a,b,c);T(a,c,d)};
 for(let i=0;i<n;i++){const j=(i+1)%n,p=poly[i],q=poly[j];Q(map(...p,d0),map(...q,d0),map(...q,d1-bev),map(...p,d1-bev));Q(map(...p,d1-bev),map(...q,d1-bev),map(...inner[j],d1),map(...inner[i],d1))}
 for(const[a,b,c]of ears(inner))T(map(...inner[a],d1),map(...inner[b],d1),map(...inner[c],d1));
 for(const[a,b,c]of ears(poly))T(map(...poly[c],d0),map(...poly[b],d0),map(...poly[a],d0))}
const ngon=(r,n,o=0,x=0,y=0)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(o+i*2*PI/n),y+r*Math.sin(o+i*2*PI/n)]);
const wall=z=>(u,v,d)=>[u,v,z+d],floor=(u,v,d)=>[u,d,v];
const rnd=i=>{const v=Math.sin(i*127.1+311.7)*43758.5453;return v-Math.floor(v)};
function ring(r0,r1,y0,y1,n,rot,m,gap=0,bev=2.5){for(let i=0;i<n;i++){const a=rot+i*2*PI/n+gap,b=rot+(i+1)*2*PI/n-gap,P=(t,r)=>[Math.cos(t)*r,Math.sin(t)*r],c=(a+b)/2;solid([P(a,r0),P(a,r1),P(c,r1),P(b,r1),P(b,r0),P(c,r0)],floor,y0,y1,m,bev)}}
function bolt(map,u,v,d,r=5){solid(ngon(r,10,0,u,v),map,d,d+3,2,1);solid(ngon(r*.45,6,0,u,v),map,d+3,d+4.5,1,.5)}
const Y=-300;
G('slab');solid(ngon(300,48),floor,Y-40,Y,1,6);ring(246,292,Y,Y+8,24,0,0,.012);
G('tier',{k:1,spin:0});ring(150,255,Y,Y+30,16,.1,0,.015,5);ring(150,240,Y+30,Y+34,64,0,1,.004,1);
for(let i=0;i<64;i++){const a=i*PI/32;if(i%4<3)solid([[256,-3],[262,-3],[262,3],[256,3]].map(([u,v])=>[u*Math.cos(a+.1)-v*Math.sin(a+.1),u*Math.sin(a+.1)+v*Math.cos(a+.1)]),floor,Y+8,Y+22,i%8<4?3:2,1)}
G('tier',{k:2});ring(60,206,Y+34,Y+58,20,-.2,1,.02,4);ring(120,196,Y+58,Y+66,10,.1,2,.03,3);ring(100,112,Y+58,Y+70,48,0,0,.006);
G('tier',{k:3});ring(86,93,Y+58,Y+64,1,0,3,0,1);G('blades',{k:3});ring(40,82,Y+56,Y+68,24,0,2,.045,2);G('tier',{k:4});solid(ngon(40,32),floor,Y+56,Y+76,0,4);solid(ngon(24,32),floor,Y+76,Y+82,3,3);ring(197,201,Y+58,Y+61,1,0,3,0,.5);
G('tier',{k:2});for(let i=0;i<48;i++){const a=i*PI/24;bolt(floor,Math.cos(a)*228,Math.sin(a)*228,Y+34,3.5);if(i%2==0)bolt(floor,Math.cos(a)*180,Math.sin(a)*180,Y+66,3)}
for(let i=0;i<8;i++){const a=i*PI/4+PI/8;G('leg',{a,i});const R=(u,v)=>[u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a)];solid([R(270,-20),R(352,-12),R(352,12),R(270,20)],floor,Y-14,Y+8,0,4);
 const p=R(345,0);solid(ngon(26,24,0,...p),floor,Y-40,Y-18,1,4);solid(ngon(15,20,0,...p),floor,Y-18,Y+14,2,2);solid(ngon(18,20,0,...p),floor,Y+14,Y+22,0,3);for(const o of[-6,6])solid([R(262,o-2),R(335,o-2),R(335,o+2),R(262,o+2)],floor,Y+8,Y+13,2,1.5)}
for(let i=0;i<6;i++){G('pylon',{i});const a=i*PI/3+.5,p=[Math.cos(a)*215,Math.sin(a)*215];solid(ngon(11,6,0,...p),floor,Y+30,Y+78,0,2);solid(ngon(6,16,0,...p),floor,Y+78,Y+102,2,1);solid(ngon(8,16,0,...p),floor,Y+102,Y+108,3,2)}
// hex K
{const R=13,S=(ax,ay,bx,by)=>(x,y)=>{const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),u=((x-ax)*dx+(y-ay)*dy)/L/L;return Math.abs(dx*(ay-y)-(ax-x)*dy)/L<37&&u>-.03&&u<1.03};
 const K=[S(-105,-170,-105,200),S(-75,0,115,195),S(-25,40,125,-167)];let row=0,i=0;for(let y=-175;y<=205;y+=R*1.52,row++)for(let x=-160+(row%2)*R*.87;x<=170;x+=R*1.76)if(K.some(f=>f(x,y))){i++;const z=rnd(i)>.7?9:0,lit=rnd(i+9)>.91;G('cell',{i,x,y,lit});
 solid(ngon(12.4,6,PI/6,x,y),wall(z),-20,18,i%5?0:1,3);if(lit)solid(ngon(7.5,6,PI/6,x,y),wall(z),18,21,3,2);else{solid(ngon(8,6,PI/6,x,y),wall(z),18,20,1,1);solid(ngon(3,12,0,x,y),wall(z),20,23,2,1.2)}}}
// clamp arms
for(const sd of[-1,1]){G('arm',{sd});const m=(u,v,d)=>[sd*u,v+10,d];const P=[[215,235],[300,235],[345,190],[345,75],[318,48],[318,-48],[345,-75],[345,-190],[300,-235],[215,-235],[215,-200],[283,-200],[305,-175],[305,-90],[262,-55],[262,55],[305,90],[305,175],[283,200],[215,200]];
 solid(P,m,-45,10,0,6);solid([[316,232],[336,210],[340,190],[340,85],[316,62],[311,95],[311,180],[290,206],[222,206],[222,229]].map(p=>p),m,10,18,1,3);solid([[316,-232],[222,-229],[222,-206],[290,-206],[311,-180],[311,-95],[316,-62],[340,-85],[340,-190],[336,-210]],m,10,18,1,3);
 for(let i=0;i<9;i++)solid([[274,-42+i*10],[308,-42+i*10],[308,-37+i*10],[274,-37+i*10]],m,10,19,i%3?3:2,1.5);
 for(const v of[217,-217]){solid(ngon(9,20,0,0,0),(a,b,d)=>m(d,v+a,-18+b),140,222,2,1);solid([[188,v-17],[220,v-17],[220,v+17],[188,v+17]],m,-38,4,1,5);solid([[128,v-13],[150,v-13],[150,v+13],[128,v+13]],m,-32,-2,0,4);bolt(m,204,v,4,8)}
 for(const[u,v]of[[322,180],[325,64],[240,218],[325,140],[325,110]]){bolt(m,u,v,18,5);bolt(m,u,-v,18,5)}}
// gears
function gear(r,t,th,z,m){const p=[];for(let i=0;i<t;i++)for(const[f,q]of[[0,r],[.18,r+th],[.48,r+th],[.66,r]]){const a=(i+f)*2*PI/t;p.push([Math.cos(a)*q,Math.sin(a)*q])}
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],ka=(r-24)/Math.hypot(...a),kb=(r-24)/Math.hypot(...b);solid([a,b,[b[0]*kb,b[1]*kb],[a[0]*ka,a[1]*ka]],wall(z),-18,0,m,.5)}
 for(let i=0;i<t;i+=3){const a=i*2*PI/t;bolt(wall(z),Math.cos(a)*(r-12),Math.sin(a)*(r-12),0,4)}}
G('gear',{z:-110,sp:.55,k:0});gear(305,36,17,-110,1);G('gear',{z:-190,sp:-.3,k:1});gear(395,60,13,-190,0);
for(let i=0;i<8;i++){G('strut',{i});const a=i*PI/4+.35,R=(u,v)=>[u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a)];solid([R(280,-7),R(500,-5),R(500,5),R(280,7)],wall(-225),-14,0,1,3);solid(ngon(20,6,a,...R(505,0)),wall(-225),-10,14,0,4);bolt(wall(-225),...R(505,0),14,7)}
// orbit rings and floor
G('orbit',{sp:.5,dy:-500});ring(300,318,-205,-190,22,.1,0,.03);G('orbit',{sp:-.4,dy:600});ring(335,347,222,234,26,0,1,.035,2);
G('floor');const nSolid=V.length/7;solid([[-9000,-9000],[9000,-9000],[9000,9000],[-9000,9000]],floor,Y-70,Y-40,4,0);
// ---- GL
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o};
const prog=(v,f)=>{const p=gl.createProgram();gl.attachShader(p,sh(35633,v));gl.attachShader(p,sh(35632,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,35714))throw gl.getProgramInfoLog(p);return p};
const mul=(a,b)=>{const r=new Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)r[j*4+i]+=a[k*4+i]*b[j*4+k];return r};
const look=(e,t)=>{const f=nz(sub(t,e)),s=nz(cr(f,[0,1,0])),u=cr(s,f);return[s[0],u[0],-f[0],0,s[1],u[1],-f[1],0,s[2],u[2],-f[2],0,-dot(s,e),-dot(u,e),dot(f,e),1]};
const persp=(fv,a,n,f)=>{const t=1/Math.tan(fv/2);return[t/a,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]};
const ortho=(r,n,f)=>[1/r,0,0,0,0,1/r,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1];
let eye=[-430,230,1420],VP,PW=1;const LD=nz([-.45,.8,.5]),LP=mul(ortho(720,100,3000),look(LD.map(v=>v*1500),[0,-60,0]));
const GID=new Float32Array(V.length/7);GR.forEach((g,n)=>GID.fill(n,g.s,n+1<GR.length?GR[n+1].s:GID.length));
const vao=gl.createVertexArray();gl.bindVertexArray(vao);const bf=gl.createBuffer();gl.bindBuffer(34962,bf);gl.bufferData(34962,new Float32Array(V),35044);
[[0,3,0],[1,3,12],[2,1,24]].forEach(([i,n,o])=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,5126,false,28,o)});
const gb=gl.createBuffer();gl.bindBuffer(34962,gb);gl.bufferData(34962,GID,35044);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,1,5126,false,4,0);
// one 4-texel row per moving part: three rows of its affine transform, then flags
const XF=new Float32Array(GR.length*16),xt=gl.createTexture();gl.activeTexture(33984+5);gl.bindTexture(3553,xt);gl.texStorage2D(3553,1,34836,4,GR.length);for(const p of[10241,10240])gl.texParameteri(3553,p,9728);
const VS=`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in float m;layout(location=3)in float g;uniform highp sampler2D xf;uniform mat4 vp;uniform float mir;out vec3 P,N;out float M;
void main(){int i=int(g+.5);vec4 a=texelFetch(xf,ivec2(0,i),0),b=texelFetch(xf,ivec2(1,i),0),c=texelFetch(xf,ivec2(2,i),0);vec4 h=vec4(p,1.);
vec3 q=vec3(dot(a,h),dot(b,h),dot(c,h)),k=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));if(mir>.5){q.y=-680.-q.y;k.y=-k.y;}P=q;N=k;M=texelFetch(xf,ivec2(3,i),0).x>.5?3.:m;gl_Position=vp*vec4(q,1.);}`;
const FS=`in vec3 P,N;in float M;uniform vec3 eye,L;uniform mat4 lp;uniform sampler2DShadow sm;uniform sampler2D refl;uniform float mir,pw;uniform vec2 res;out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float no(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+1.),f.x),f.y),f.z);}
float box(vec3 r,vec3 d,float w,float s){return smoothstep(w,w+s,dot(r,normalize(d)));}
vec3 env(vec3 r,float ro){vec3 c=mix(vec3(.011),vec3(.085),smoothstep(-.3,.9,r.y));float s=.02+ro*.35;
c+=vec3(5.)*box(r,vec3(-.6,.7,.35),.9,s);c+=vec3(2.1)*box(r,vec3(.95,.15,-.25),.88,s);c+=vec3(1.8)*box(r,vec3(-.95,.05,-.1),.94,s);
c+=vec3(1.6)*smoothstep(.07+s,.0,abs(r.y-.22))*smoothstep(.1,.8,r.z);c+=vec3(.9)*smoothstep(.05+s,.0,abs(r.x-.45))*step(0.,r.y);return c;}
void main(){vec3 n=normalize(N),v=normalize(eye-P);if(dot(n,v)<0.)n=-n;int m=int(M+.5);
float wear=no(P*.045)*.6+no(P*.17)*.4,br=no(vec3(length(P.xz)*1.6,P.y*1.6,P.z*.03)),sc=smoothstep(.74,.8,no(vec3(P.x*.5+P.y*.35,P.y*.012,P.z*.5)));
vec3 base=vec3(.16);float ro=.38;if(m==1){base=vec3(.042);ro=.5;}if(m==2){base=vec3(.72);ro=.2;}if(m==4){base=vec3(.018);ro=.16+.3*smoothstep(.4,.7,no(P*.012));}
base*=.7+.55*wear+.12*br;base+=sc*.12;ro=clamp(ro+(wear-.5)*.3+(br-.5)*.1-sc*.1,.08,.9);
if(m<3)n=normalize(n+(vec3(no(P*.9),no(P*.9+7.),no(P*.9+13.))-.5)*.045);
vec4 q=lp*vec4(P,1.);vec3 s=q.xyz/q.w*.5+.5;float sd=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)sd+=texture(sm,vec3(s.xy+vec2(x,y)/1500.,s.z-.0016));sd/=9.;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)sd=1.;
vec3 r=reflect(-v,n);float nv=max(dot(n,v),.001),nl=max(dot(n,L),0.);vec3 F=base+(1.-base)*pow(1.-nv,5.)*(1.-ro);
vec3 H=normalize(L+v);float a=ro*ro,nh=max(dot(n,H),0.),D=a*a/(3.1416*pow(nh*nh*(a*a-1.)+1.,2.));
float ao=mix(.35,1.,smoothstep(-345.,-170.,P.y))*mix(.7,1.,wear);
vec3 c=env(r,ro)*F*ao*(.45+.55*sd)+base*(.12*nl*sd+.025*(n.y+1.))*ao+F*D*nl*sd*.9;
float d=length(P.xz);c+=pw*vec3(.8)*base*2.6*max(0.,dot(n,normalize(vec3(0,-205,0)-P)))*exp(-length(P-vec3(0,-205,0))/130.);
c+=pw*vec3(.6)*base*.8*exp(-abs(P.y+292.)/30.)*step(240.,d)*step(d,320.);
if(m==3)c=mix(c*.3,vec3(2.7)*(.75+.5*no(P*.25)),pw);
if(m==4){vec2 uv=gl_FragCoord.xy/res;vec3 rf=vec3(0);float b=1.5+ro*12.;for(int i=0;i<10;i++){float t=float(i)*2.4,k=sqrt(float(i)/10.);rf+=texture(refl,uv+vec2(cos(t),sin(t))*k*b/vec2(1440,900)*(1.+vec2(0,2))).rgb;}c=c*.5+rf/10.*.42*exp(-d/900.);
float g=min(abs(fract(P.x/160.+.5)-.5),abs(fract(P.z/160.+.5)-.5));c*=mix(.35,1.,smoothstep(.0,.012,g));c*=exp(-max(0.,d-450.)/420.);}
float fog=smoothstep(1500.,2600.,length(P-eye));vec2 bd=(gl_FragCoord.xy/res-vec2(.5,.56))*vec2(1.6,1.);if(mir>.5)bd=vec2(9);if(m==4)fog=max(fog,smoothstep(500.,1500.,length(P.xz)));vec3 bc=vec3(.0015)+vec3(.011)*exp(-dot(bd,bd)*7.);c=mix(c,bc,fog);
if(mir>.5&&P.y>-340.)discard;o=vec4(c,1.);}`;
const main=prog(VS,FS),depth=prog(VS,'out vec4 o;void main(){o=vec4(0);}');
const quadV='out vec2 u;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);u=p;gl_Position=vec4(p*2.-1.,0,1);}';
const bg=prog(quadV,'in vec2 u;out vec4 o;void main(){vec2 d=(u-vec2(.5,.56))*vec2(1.6,1.);o=vec4(vec3(.0015)+vec3(.011)*exp(-dot(d,d)*7.),1);gl_FragDepth=.999999;}');
const blur=prog(quadV,'in vec2 u;out vec4 o;uniform sampler2D t;uniform vec2 d;uniform float cut;void main(){vec3 c=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float k=exp(-float(i*i)/14.);c+=max(texture(t,u+d*float(i)).rgb-cut,0.)*k;w+=k;}o=vec4(c/w,1);}');
const comp=prog(quadV,`in vec2 u;out vec4 o;uniform sampler2D t,a,b;void main(){vec2 d=u-.5;vec3 c=texture(t,u).rgb+texture(a,u).rgb*.18+texture(b,u).rgb*.22;c*=1.3*(1.-dot(d,d)*.7);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));float l=dot(c,vec3(.2126,.7152,.0722));l+=(fract(sin(dot(u,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(vec3(l),1);}`);
function tex(w,h,fmt){const t=gl.createTexture();gl.activeTexture(33984);gl.bindTexture(3553,t);gl.texStorage2D(3553,1,fmt,w,h);for(const p of[10241,10240])gl.texParameteri(3553,p,9729);for(const p of[10242,10243])gl.texParameteri(3553,p,33071);return t}
function rbuf(w,h,fmt,s){const r=gl.createRenderbuffer();gl.bindRenderbuffer(36161,r);gl.renderbufferStorageMultisample(36161,s,fmt,w,h);return r}
function target(w,h,depthBuf){const t=tex(w,h,34842),f=gl.createFramebuffer();gl.bindFramebuffer(36160,f);gl.framebufferTexture2D(36160,36064,3553,t,0);const rb=depthBuf?[rbuf(w,h,33190,0)]:[];if(depthBuf)gl.framebufferRenderbuffer(36160,36096,36161,rb[0]);return{t,f,w,h,rb}}
function msaa(w,h){const s=Math.min(2,gl.getParameter(36183)),f=gl.createFramebuffer(),c=rbuf(w,h,34842,s),d=rbuf(w,h,33190,s);gl.bindFramebuffer(36160,f);gl.framebufferRenderbuffer(36160,36064,36161,c);gl.framebufferRenderbuffer(36160,36096,36161,d);return{f,w,h,rb:[c,d]}}
function shadowMap(n){const t=tex(n,n,33190),f=gl.createFramebuffer();gl.texParameteri(3553,34892,34894);gl.bindFramebuffer(36160,f);gl.framebufferTexture2D(36160,36096,3553,t,0);return{t,f,w:n,h:n}}
const shadow=shadowMap(1024),dummy=shadowMap(4);let T=[],refl,ms,hdr,h1,h2,q1,q2;
function allocate(w,h){for(const x of T){gl.deleteFramebuffer(x.f);if(x.t)gl.deleteTexture(x.t);for(const r of x.rb||[])gl.deleteRenderbuffer(r)}
 const d=(v,n)=>Math.max(2,Math.round(v/n));refl=target(d(w,2),d(h,2),true);ms=msaa(w,h);hdr=target(w,h,false);h1=target(d(w,4),d(h,4));h2=target(d(w,4),d(h,4));q1=target(d(w,8),d(h,8));q2=target(d(w,8),d(h,8));T=[refl,ms,hdr,h1,h2,q1,q2]}
const U=(p,n)=>gl.getUniformLocation(p,n),bind=(i,t)=>{gl.activeTexture(33984+i);gl.bindTexture(3553,t)},to=x=>{gl.bindFramebuffer(36160,x?x.f:null);gl.viewport(0,0,x?x.w:W,x?x.h:H)};
function scene(p,m,mir,count,size){gl.useProgram(p);gl.uniformMatrix4fv(U(p,'vp'),false,m);gl.uniform1f(U(p,'mir'),mir);gl.uniform1i(U(p,'xf'),5);if(p==main){gl.uniform2f(U(p,'res'),size.w,size.h);gl.uniform3fv(U(p,'eye'),eye);gl.uniform1f(U(p,'pw'),PW);gl.uniform3fv(U(p,'L'),LD);gl.uniformMatrix4fv(U(p,'lp'),false,LP);gl.uniform1i(U(p,'sm'),0);gl.uniform1i(U(p,'refl'),1)}gl.drawArrays(4,0,count)}
function pass(p,x,set){to(x);gl.disable(2929);gl.useProgram(p);set();gl.drawArrays(4,0,3)}
function render(){const all=V.length/7;gl.enable(2929);bind(0,dummy.t);bind(1,null);
 to(shadow);gl.clear(256);scene(depth,LP,0,nSolid);bind(0,shadow.t);
 const back=()=>{gl.clear(256|16384);gl.useProgram(bg);gl.drawArrays(4,0,3)};
 to(refl);back();scene(main,VP,1,nSolid,refl);
 to(ms);back();bind(1,refl.t);scene(main,VP,0,all,ms);
 gl.bindFramebuffer(36008,ms.f);gl.bindFramebuffer(36009,hdr.f);gl.blitFramebuffer(0,0,ms.w,ms.h,0,0,ms.w,ms.h,16384,9728);bind(1,null);
 const bl=(src,x,dx,dy,cut)=>pass(blur,x,()=>{bind(2,src.t);gl.uniform1i(U(blur,'t'),2);gl.uniform2f(U(blur,'d'),dx,dy);gl.uniform1f(U(blur,'cut'),cut)});
 bl(hdr,h1,1.5/360,0,1.4);bl(h1,h2,0,1.5/225,0);bl(h2,q1,2/180,0,0);bl(q1,q2,0,2/112,0);
 pass(comp,null,()=>{bind(2,hdr.t);bind(3,h2.t);bind(4,q2.t);gl.uniform1i(U(comp,'t'),2);gl.uniform1i(U(comp,'a'),3);gl.uniform1i(U(comp,'b'),4)})}

const cl=v=>Math.max(0,Math.min(1,v)),sg=(t,a,b)=>cl((t-a)/(b-a)),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,out=x=>1-Math.pow(1-x,3),back=x=>1+2.2*Math.pow(x-1,3)+1.2*Math.pow(x-1,2);
function xf(g,t,off){ // returns [scale, rotX, rotY, rotZ, pivot, translate]
 let s=1,rx=0,ry=0,rz=0,c=[0,0,0],d=[0,0,0],lit=null;const gone=(a,b)=>off?io(sg(t,a,b)):0;
 if(g.type=='slab'){const k=off?gone(3.1,4):1-out(sg(t,0,1.1));d=[0,-420*k,0];ry=k*1.5}
 if(g.type=='tier'||g.type=='blades'){const k=off?gone(3-g.k*.22,3.8-g.k*.16):1-back(sg(t,.25+g.k*.25,1.35+g.k*.25));d=[0,-(110+g.k*55)*k-(off?330*gone(3.2,4):0),0];ry=k*(g.k%2?2.4:-2.4);
   if(g.type=='blades')ry+=off?-6*(1-Math.exp(-t*.8)):-t*1.4}
 if(g.type=='leg'){const k=off?gone(1.9+g.i*.06,2.7+g.i*.06):1-back(sg(t,.9+g.i*.07,1.7+g.i*.07));d=[-Math.cos(g.a)*150*k,-(off?380*gone(3.2,4):0)-(off?0:420*(1-out(sg(t,0,1.1)))),-Math.sin(g.a)*150*k]}
 if(g.type=='pylon'){const k=off?gone(1.5+g.i*.08,2.4+g.i*.08):1-back(sg(t,2.1+g.i*.1,2.9+g.i*.1));d=[0,-135*k-(off?330*gone(3.2,4):0),0]}
 if(g.type=='cell'){const r=rnd(g.i),r2=rnd(g.i+99),r3=rnd(g.i+7);let k;if(!off){const a=1.1+(g.y+175)/380*1.5+r*.5;k=1-out(sg(t,a,a+1.15))}else k=io(sg(t,.9+r*.6+(g.y<0?.4:0),1.9+r*.6+(g.y<0?.4:0)));
   const an=r*2*PI+t*.7*(r2-.5),rad=380+r2*600;c=[g.x,g.y,0];d=[Math.cos(an)*rad*k,Math.sin(an)*rad*.65*k,(r3-.5)*1100*k];rx=k*r*9;ry=k*r2*8;s=1-.25*k;
   if(!off&&t<.8+r)s=0;if(off){const q=io(sg(t,2.3+r*.5,3.3+r*.4)),px=g.x+d[0],py=g.y+d[1];d=[d[0]-px*q,d[1]-(py+215)*q,d[2]*(1-q)];s*=1-sg(q,.8,1)}
   const wave=!off&&t>4.1?Math.pow(Math.max(0,Math.sin(t*3.2-(g.x+g.y)*.018)),8):0;d[2]+=wave*26;lit=wave>.78||(!off&&k>.02&&k<.05)}
 if(g.type=='arm'){const k=off?gone(.5,1.7):1-back(sg(t,2.3,3.6));d=[g.sd*(900*k+(off?0:Math.max(0,Math.sin((t-4.4)*2.2))*9*sg(t,4.4,4.8))),0,-260*k];ry=g.sd*k*.5;if(k>.93)s=0}
 if(g.type=='gear'){const k=off?gone(1+g.k*.25,2.4+g.k*.25):1-back(sg(t,1.7+g.k*.3,3.2+g.k*.3));rz=(off?g.sp*4*(1-Math.exp(-t*.8)):g.sp*t-g.sp*5*Math.exp(-t*.9))+k*3;c=[0,0,g.z];s=1-.75*k;d=[0,-200*k,-500*k];if(k>.99)s=0}
 if(g.type=='strut'){const k=off?gone(.8+g.i*.05,1.7+g.i*.05):1-back(sg(t,3+g.i*.07,3.8+g.i*.07));c=[0,0,-225];s=1-.62*k;d=[0,0,-k*80];if(off&&k>.99||!off&&t<3)s=0}
 if(g.type=='orbit'){const k=off?gone(.3,1.6):1-out(sg(t,2.6,4));d=[0,g.dy*k,0];ry=g.sp*t+k*4;if(k>.995)s=0}
 return{s,rx,ry,rz,c,d,lit}}
let IT=1; // 0..1 progress of the shutdown entry
function pose(t,off){GR.forEach((g,n)=>{const x=xf(g,t,off);
 const cx=Math.cos(x.rx),sx=Math.sin(x.rx),cy=Math.cos(x.ry),sy=Math.sin(x.ry),cz=Math.cos(x.rz),sz=Math.sin(x.rz),k=x.s,o=n*16;
 const m=[cz*cy*k,(cz*sy*sx-sz*cx)*k,(cz*sy*cx+sz*sx)*k,sz*cy*k,(sz*sy*sx+cz*cx)*k,(sz*sy*cx-cz*sx)*k,-sy*k,cy*sx*k,cy*cx*k];
 for(let r=0;r<3;r++){XF[o+r*4]=m[r*3];XF[o+r*4+1]=m[r*3+1];XF[o+r*4+2]=m[r*3+2];XF[o+r*4+3]=x.c[r]+x.d[r]-(m[r*3]*x.c[0]+m[r*3+1]*x.c[1]+m[r*3+2]*x.c[2])}
 XF[o+12]=x.lit===true?1:0});
 bind(5,xt);gl.texSubImage2D(3553,0,0,0,4,GR.length,6408,5126,XF);
 const u=off?io(sg(t,0,4)):io(sg(t,0,4.2)),yawA=off?-.29-.75*u:-1.25+.96*u+Math.sin((t-4.2)*.6)*.09*sg(t,4.2,5.5),dist=(off?1480+250*u:1900-420*u)*Math.max(1,1.55/(W/H)),h=off?230+230*u:620-390*u;
 const lk=off?0:sg(t,4,4.7),sh=lk>0&&lk<.6?(1-lk/.6)*7:0;const q=1-io(sg(IT,.05,1));
 const ya=yawA-1.35*q,di=dist+1500*q,he=h-170*q+60*Math.sin(q*PI);
 eye=[Math.sin(ya)*di+Math.sin(t*91)*sh,he+Math.cos(t*77)*sh,Math.cos(ya)*di];VP=mul(persp(.6,W/H,50,9000),look(eye,[0,-45,0]));
 PW=off?sg(IT,.3,.85)*(1-sg(t,2.9,3.9))*(t>1&&t<2.6&&rnd(Math.floor(t*18))>.72?.3:1):sg(t,.5,1.8)+(t>4&&t<4.5?(1-sg(t,4,4.5))*1.2:0)}
const x2=ov.getContext('2d');
function txt(s,x,y,u,a,big,rev=1){const gap=big?2.6:2.2,w=s.length*(4+gap)-gap,n=Math.ceil(s.length*rev);if(a<=0||n<1)return;x2.save();x2.globalAlpha=a;x2.translate(x-w*u/2,y-6*u);x2.scale(u,u);x2.lineCap='square';
 const dr=(c,lw,dx=0)=>{x2.strokeStyle=c;x2.lineWidth=lw;[...s].slice(0,n).forEach((ch,i)=>(G_[ch]||'').split('|').filter(Boolean).forEach(q=>{x2.beginPath();q.split(' ').forEach((p,j)=>{const[a,b]=p.split(',').map(Number);x2[j?'lineTo':'moveTo'](a+i*(4+gap)+dx,b+dx)});x2.stroke()}))};
 if(big){x2.shadowColor='#fff';x2.shadowBlur=14;dr('#fff',1.2);x2.shadowBlur=0;for(let d=5;d>0;d--)dr('#3a3a3a',1.2,d*.07);dr('#f4f4f4',1.2);dr('#000',.38);dr('#fff',.1)}else dr('#fff',.55);x2.restore()}
function P2(p,fill,stroke,lw=1,close=true){x2.beginPath();p.forEach((q,i)=>x2[i?'lineTo':'moveTo'](q[0],q[1]));if(close)x2.closePath();if(fill){x2.fillStyle=fill;x2.fill()}if(stroke){x2.strokeStyle=stroke;x2.lineWidth=lw;x2.stroke()}}
function slashes(x,y,n){for(let i=0;i<n;i++)P2([[x+i*12,y+11],[x+i*12+8,y],[x+i*12+12,y],[x+i*12+4,y+11]],'#fff')}
function left(s,x,y,u,a){txt(s,x+(s.length*6.2-2.2)*u/2,y,u,a,false)}
function widget(i,t,off){const side=i<3?0:1,row=i%3,k=off?(1-io(sg(t,.4+i*.12,1.1+i*.12)))*out(sg(IT,.5+i*.05,.78+i*.04)):out(sg(t,.4+i*.18,1.1+i*.18));if(k<=.01)return;
 const x=(side?VW-286:30)+(side?1:-1)*(1-k)*340,y=VH/2-188+row*160,w=256;const done=off?t<.5+i*.2:t>2.2+i*.33;x2.save();x2.globalAlpha=k;
 const o=[[x+14,y],[x+w-24,y],[x+w,y+24],[x+w,y+108],[x+w-18,y+126],[x+18,y+126],[x,y+108],[x,y+14]];P2(o,'rgba(0,0,0,.88)','#fff',2);
 P2([[x+18,y+6],[x+w-27,y+6],[x+w-6,y+27],[x+w-6,y+105],[x+w-21,y+120],[x+21,y+120],[x+6,y+105],[x+6,y+17]],null,'rgba(255,255,255,.35)');
 for(let a=x+18;a<x+w-14;a+=13)for(let b=y+18;b<y+116;b+=13){x2.fillStyle='rgba(255,255,255,.13)';x2.fillRect(a,b,1.5,1.5)}
 P2([[x,y-20],[x+132,y-20],[x+150,y-2],[x,y-2]],'#fff');slashes(x+158,y-17,6);
 ['CORE','VOICE','HEARING','MEMORY','WIDGETS','LINK'];const nm=['CORE','VOICE','HEARING','MEMORY','WIDGETS','LINK'][i];
 const gap=2.2,u=1.9;x2.save();x2.translate(x+12,y-17);x2.scale(u,u);x2.strokeStyle='#000';x2.lineWidth=.85;x2.lineCap='square';[...nm].forEach((c,n)=>(G_[c]||'').split('|').forEach(q=>{x2.beginPath();q.split(' ').forEach((p,j)=>{const[a,b]=p.split(',').map(Number);x2[j?'lineTo':'moveTo'](a+n*6.2,b)});x2.stroke()}));x2.restore();
 left(off?(done?'ONLINE':'OFFLINE'):(done?'READY':'LINKING'),x+18,y+30,2,k);
 for(let n=0;n<26;n++){const h=4+30*Math.abs(Math.sin(n*1.9+i+t*(done?2.5:9)))*(off&&!done?.12:1);x2.fillStyle=done?'#fff':'#8a8a8a';x2.fillRect(x+18+n*8.4,y+86-h,5,h)}
 const f=off?(done?1:.08):sg(t,.9+i*.2,2.2+i*.33);for(let n=0;n<18;n++){x2.fillStyle=n/18<f?'#fff':'rgba(255,255,255,.15)';x2.fillRect(x+18+n*12,y+99,8,9)}
 for(let n=0;n<6;n++){x2.fillStyle='#fff';x2.fillRect(side?x-10:x+w+4,y+34+n*10,6,4)}x2.restore()}
function hudFrame(t,off){const k=off?(1-io(sg(t,2.7,3.7)))*out(sg(IT,.35,.7)):out(sg(t,0,1));x2.save();x2.globalAlpha=k;
 for(const[sx,sy]of[[1,1],[-1,1],[1,-1],[-1,-1]]){x2.save();x2.translate(VW/2,VH/2);x2.scale(sx,sy);x2.translate(-VW/2-(1-k)*180,-VH/2-(1-k)*120);
  P2([[20,180],[20,40],[42,18],[400,18],[424,42],[500,42]],null,'#fff',2,false);P2([[32,200],[32,48],[50,30],[390,30],[414,54],[480,54]],null,'rgba(255,255,255,.35)',1,false);
  slashes(54,42,11);P2([[424,18],[492,18],[506,32],[438,32]],'#fff');for(let n=0;n<22;n++){x2.fillStyle='rgba(255,255,255,.7)';x2.fillRect(200+n*7,43,n%4?2:4,9)}x2.restore()}
 const c=VW/2,q=VH-900;P2([[c-258,856+q],[c+258,856+q],[c+276,874+q],[c+258,892+q],[c-258,892+q],[c-276,874+q]],'#000','#fff',2);x2.restore()}
function frame(time,off){IT=off?sg(time,0,INTRO):1;const t=off?Math.max(0,time-INTRO):time;pose(t,off);render();const col=off?io(sg(t,4.1,4.6)):0,c=VW/2;
 cv.style.transform=`scale(${1+col*.12},${Math.max(.004,1-col)})`;
 x2.setTransform(K,0,0,K,0,0);x2.clearRect(0,0,VW,VH);x2.save();x2.translate(c,VH/2);x2.scale(1,Math.max(.004,1-col));x2.translate(-c,-VH/2);x2.globalAlpha=1-col;
 if(IT<1){const g=io(sg(IT,.06,.5)),bar=VH/2*(1-g);x2.fillStyle='#000';x2.fillRect(0,0,VW,bar);x2.fillRect(0,VH-bar,VW,bar);
  if(g<1){x2.fillStyle=`rgba(255,255,255,${sg(IT,0,.05)*(1-g)})`;const lw=VW*out(sg(IT,0,.12));x2.fillRect(c-lw/2,bar,lw,2);x2.fillRect(c-lw/2,VH-bar-2,lw,2)}}
 hudFrame(t,off);x2.globalAlpha=1;if(col<.5)for(let i=0;i<6;i++)widget(i,t,off);
 const ta=off?(1-sg(t,3.2,3.9))*sg(IT,.55,.75):sg(t,3.2,3.5);txt('KAIRA',c,92,7.5,ta,true,off?sg(IT,.55,.95):sg(t,3.2,4.1));txt(off?'SHUTTING DOWN':(t>4.2?'ONLINE':'AWAKENING'),c,124,2.2,off?ta:sg(t,.5,1),false);
 const pr=off?1-sg(t,.3,3.6):sg(t,.4,4.1),pa=(off?(1-sg(t,3.6,4))*sg(IT,.6,.85):sg(t,.2,.7));x2.globalAlpha=pa;for(let i=0;i<40;i++){x2.fillStyle=i/40<pr?'#fff':'rgba(255,255,255,.14)';x2.fillRect(c-240+i*12,VH-34,8,6)}x2.globalAlpha=1;x2.restore();
 const lk=off?0:sg(t,4,4.8);if(lk>0&&lk<1){x2.fillStyle=`rgba(255,255,255,${Math.max(0,.3-lk)})`;x2.fillRect(0,0,VW,VH)}
 if(!off&&t<.5){x2.fillStyle=`rgba(0,0,0,${1-t*2})`;x2.fillRect(0,0,VW,VH)}
 if(col>0){const f=sg(t,4.5,4.95),w=VW*.9*(1-f);x2.fillStyle=`rgba(255,255,255,${col*(1-f)})`;x2.fillRect(c-w/2,VH/2-1,w,3)}}
// cssW x cssH is the window; scale trades 3D sharpness for speed. Text is always native.
function resize(cssW,cssH,dpr,scale){const full=Math.min(dpr,3840/cssW),pw=Math.round(cssW*full),ph=Math.round(cssH*full);
 if(ov.width!==pw||ov.height!==ph){ov.width=pw;ov.height=ph}const u=Math.min(pw/1440,ph/900);K=u;VW=pw/u;VH=ph/u;
 const fit=Math.min(1,Math.sqrt(2.2e6/(pw*ph))),sc=scale*fit,w=Math.max(2,Math.round(pw*sc)),h=Math.max(2,Math.round(ph*sc));if(cv.width!==w||cv.height!==h||!T.length){W=cv.width=w;H=cv.height=h;allocate(w,h)}}
return { frame, resize, dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
