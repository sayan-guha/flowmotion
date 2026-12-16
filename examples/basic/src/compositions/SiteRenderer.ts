export type V = [number, number, number];
export type Mat = number[];
export const rad = Math.PI / 180;
export const I: Mat = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
export function mul(a: Mat, b: Mat): Mat {
  const m = new Array<number>(16).fill(0);
  for (let c=0;c<4;c++) for (let r=0;r<4;r++) for (let k=0;k<4;k++) m[c*4+r]+=a[k*4+r]*b[c*4+k];
  return m;
}
export function T(x=0,y=0,z=0):Mat { return [1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]; }
export function S(x=1,y=x,z=x):Mat { return [x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1]; }
export function X(deg:number):Mat { const a=deg*rad,c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]; }
export function Y(deg:number):Mat { const a=deg*rad,c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]; }
export function Z(deg:number):Mat { const a=deg*rad,c=Math.cos(a),s=Math.sin(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]; }
export function M(...ms:Mat[]):Mat { return ms.reduce(mul,I); }
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:V):V=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
export function point(m:Mat,p:V):V { const [x,y,z]=p; return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]; }
function normalMatrix(m:Mat):number[] {
  const a:V=[m[0],m[1],m[2]],b:V=[m[4],m[5],m[6]],c:V=[m[8],m[9],m[10]];
  return [...cross(b,c),...cross(c,a),...cross(a,b)];
}
interface Mesh { vertices:number[]; indices:number[] }
function grid(n:number,m:number,fn:(u:number,v:number)=>number[]):Mesh {
  const vertices:number[]=[],indices:number[]=[];
  for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
    vertices.push(...fn(i/n,j/m));
    if(i<n&&j<m){const k=j*(n+1)+i;indices.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);}
  }
  return {vertices,indices};
}
function sphere(half=false):Mesh {
  return grid(28,half?9:18,(u,v)=>{
    const a=u*Math.PI*2,b=(half?v:v*2-1)*Math.PI/2;
    const p=[Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)];return [...p,...p];
  });
}
function cylinder(top=1):Mesh {
  const mesh=grid(24,1,(u,v)=>{
    const a=u*Math.PI*2,r=1+(top-1)*v,x=Math.cos(a),z=Math.sin(a);
    return [x*r,v-.5,z*r,x,1-top,z];
  });
  for(const side of [-1,1]){
    const base=mesh.vertices.length/6,r=side===1?top:1;
    mesh.vertices.push(0,side*.5,0,0,side,0);
    for(let i=0;i<=24;i++){
      const a=i*Math.PI/12;mesh.vertices.push(Math.cos(a)*r,side*.5,Math.sin(a)*r,0,side,0);
      if(i)mesh.indices.push(base,base+i,base+i+1);
    }
  }
  return mesh;
}
function roundedBox(round:number):Mesh {
  const vertices:number[]=[],indices:number[]=[];
  const vals=round?[ -1,-1+round*.3,-1+round,1-round,1-round*.3,1 ]:[-1,1];
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const start=vertices.length/6,n=vals.length;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p:V=[0,0,0];p[axis]=sign;p[(axis+1)%3]=vals[i];p[(axis+2)%3]=vals[j];
      const core=p.map(v=>Math.min(1-round,Math.max(round-1,v))) as V;
      const norm=round?unit(sub(p,core)):[axis===0?sign:0,axis===1?sign:0,axis===2?sign:0];
      vertices.push(...p.map((v,k)=>round?core[k]+norm[k]*round:v),...norm);
      if(i<n-1&&j<n-1){const k=start+j*n+i;indices.push(k,k+1,k+n,k+1,k+n+1,k+n);}
    }
  }
  return {vertices,indices};
}
const meshes:Record<string,Mesh>={ball:sphere(),dome:sphere(true),box:roundedBox(.27),soft:roundedBox(.55),cube:roundedBox(0),cyl:cylinder(),cone:cylinder(.29)};
const vertex=`
attribute vec3 position;
attribute vec3 normal;
uniform mat4 model;
uniform mat3 normals;
uniform mat4 view;
uniform vec4 camera;
uniform vec2 resolution;
varying vec3 N;
varying vec3 P;
varying float depth;
void main(){
 vec4 w=model*vec4(position,1.0);
 vec4 v=view*w;
 float d=max(.01,-v.z);
 vec2 xy=vec2(v.x,v.y)*camera.x+d*vec2(camera.y-resolution.x*.5,resolution.y*.5-camera.z);
 gl_Position=vec4(xy*2.0/resolution,1.002*d-.2002,d);
 N=normalize(normals*normal);P=w.xyz;depth=d;
}`;
const fragment=`
precision highp float;
varying vec3 N;
varying vec3 P;
varying float depth;
uniform vec4 pigment;
uniform vec3 eye;
uniform vec3 material;
uniform float fog;
void main(){
 vec3 n=normalize(N);vec3 v=normalize(eye-P);
 vec3 l=normalize(vec3(-.56,.83,.56));
 float diffuse=max(0.,dot(n,l)*.79+.21);
 float sky=.5+.5*n.y;
 float rim=pow(1.-max(0.,dot(n,v)),3.);
 float shine=pow(max(0.,dot(normalize(l+v),n)),material.y);
 vec3 c=pigment.rgb*(vec3(.45,.49,.57)+vec3(.19,.20,.21)*sky+vec3(.55,.49,.39)*diffuse);
 c+=vec3(1.,.92,.76)*shine*material.x+vec3(.24,.32,.36)*rim*material.x;
 c+=vec3(.15,.13,.08)*max(0.,dot(n,normalize(vec3(.6,.48,-.75))))*rim;
 c=mix(c,pigment.rgb,material.z);
 float mist=fog*smoothstep(15.,53.,depth);
 c=mix(c,vec3(.75,.84,.88),mist*.78);
 gl_FragColor=vec4(c,pigment.a);
}`;
interface Item { shape:string; m:Mat; color:string; spec:number; power:number; alpha:number; flat:number }
interface BufferSet { vertex:WebGLBuffer; index:WebGLBuffer; count:number }
export class Stage {
  gl:WebGLRenderingContext;
  program:WebGLProgram;
  buffers:Record<string,BufferSet>={};
  uniforms:Record<string,WebGLUniformLocation|null>={};
  pos:number;normal:number;
  items:Item[]=[];
  constructor(canvas:HTMLCanvasElement){
    const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl)throw new Error('WebGL is required for the construction site composition.');
    this.gl=gl;
    const compile=(kind:number,source:string)=>{const s=gl.createShader(kind)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Shader error');return s;};
    const p=gl.createProgram()!;gl.attachShader(p,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'Program error');
    this.program=p;gl.useProgram(p);
    this.pos=gl.getAttribLocation(p,'position');this.normal=gl.getAttribLocation(p,'normal');
    for(const name of ['model','normals','view','camera','resolution','pigment','material','eye','fog'])this.uniforms[name]=gl.getUniformLocation(p,name);
    for(const [key,mesh] of Object.entries(meshes)){
      const vertex=gl.createBuffer()!,index=gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER,vertex);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.vertices),gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(mesh.indices),gl.STATIC_DRAW);
      this.buffers[key]={vertex,index,count:mesh.indices.length};
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
    gl.enableVertexAttribArray(this.pos);gl.enableVertexAttribArray(this.normal);
  }
  add(shape:string,m:Mat,color:string,spec=.13,power=30,alpha=1,flat=0){this.items.push({shape,m,color,spec,power,alpha,flat});}
  ball(parent:Mat,p:V,size:V,color:string,spec=.15,alpha=1){this.add('ball',M(parent,T(...p),S(...size)),color,spec,32,alpha);}
  box(parent:Mat,p:V,size:V,color:string,kind='box',spec=.13,alpha=1){this.add(kind,M(parent,T(...p),S(size[0]/2,size[1]/2,size[2]/2)),color,spec,36,alpha);}
  cyl(parent:Mat,p:V,size:V,color:string,spec=.16){this.add('cyl',M(parent,T(...p),S(...size)),color,spec);}
  rod(parent:Mat,a:V,b:V,r:number,color:string,spec=.12,ends=false){
    const d=sub(b,a),length=Math.hypot(...d);if(length<.0001)return;
    const y=unit(d),x=unit(cross(Math.abs(y[2])>.94?[0,1,0]:[0,0,1],y)),z=cross(x,y);
    const mat=[...x,0,...y,0,...z,0,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,1];
    this.add('cyl',M(parent,mat,S(r,length,r)),color,spec);
    if(ends){this.ball(parent,a,[r,r,r],color,spec);this.ball(parent,b,[r,r,r],color,spec);}
  }
  line(parent:Mat,points:V[],r:number,color:string,spec=.15){for(let i=1;i<points.length;i++)this.rod(parent,points[i-1],points[i],r,color,spec);}
  shadow(parent:Mat,x:number,z:number,w:number,d:number,opacity=.2,y=.012){
    for(let i=0;i<3;i++)this.add('ball',M(parent,T(x,y+i*.002,z),S(w*(1-i*.19),.003,d*(1-i*.19))),'#283746',0,1,opacity*(.42+i*.13),1);
  }
  render(width:number,height:number,cx:number,cy:number,scale:number,targetY:number,distance:number,pitch:number,yaw:number,fog=1){
    const gl=this.gl,u=this.uniforms;gl.useProgram(this.program);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const view=M(T(0,0,-distance),X(pitch),Y(yaw),T(0,-targetY,0));
    const eye=point(M(T(0,targetY,0),Y(-yaw),X(-pitch)),[0,0,distance]);
    gl.uniformMatrix4fv(u.view,false,new Float32Array(view));gl.uniform3f(u.eye,...eye);
    gl.uniform4f(u.camera,scale*distance,cx,cy,0);gl.uniform2f(u.resolution,width,height);gl.uniform1f(u.fog,fog);
    let current='';
    const draw=(item:Item)=>{
      const {shape,m,color,spec,power,alpha,flat}=item;
      if(shape!==current){const b=this.buffers[shape];gl.bindBuffer(gl.ARRAY_BUFFER,b.vertex);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.index);gl.vertexAttribPointer(this.pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(this.normal,3,gl.FLOAT,false,24,12);current=shape;}
      const c=parseInt(color.slice(1),16);
      gl.uniform4f(u.pigment,((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255,alpha);
      gl.uniform3f(u.material,spec,power,flat);gl.uniformMatrix4fv(u.model,false,new Float32Array(m));gl.uniformMatrix3fv(u.normals,false,new Float32Array(normalMatrix(m)));
      gl.drawElements(gl.TRIANGLES,this.buffers[shape].count,gl.UNSIGNED_SHORT,0);
    };
    gl.disable(gl.BLEND);for(const item of this.items)if(item.alpha>=1)draw(item);
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    const transparent=this.items.filter(item=>item.alpha<1);
    transparent.sort((a,b)=>point(view,[a.m[12],a.m[13],a.m[14]])[2]-point(view,[b.m[12],b.m[13],b.m[14]])[2]);
    for(const item of transparent)draw(item);
    gl.depthMask(true);this.items=[];
  }
}
const cache=new WeakMap<HTMLCanvasElement,Stage>();
export function stageFor(canvas:HTMLCanvasElement):Stage {let s=cache.get(canvas);if(!s){s=new Stage(canvas);cache.set(canvas,s);}return s;}
