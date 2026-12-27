import { buildTray } from './trayMesh.js';
import { tint, zones } from './trayMarks.js';
const meshes=new Map();
const {sin,cos,abs,min,max}=Math;
const sq=x=>x*x;
const softbox=(x,y)=>1/(1+sq(x*x)+sq(y*y));

// Reflections from broad studio lights, narrow side strips and the polished lip.
// Light passes through the front layer, so a second wall can still catch light.
function highlight(x,y,z,edge){
  const u=2*x*z,v=2*y*z,w=2*z*z-1;
  const fresnel=sq(1-abs(z));
  const top=softbox((u+.22)*1.3,(v-.79)*9)*(.65+.35*w);
  const side=softbox((u+.85)*14,(v-.1)*1.65)+.72*softbox((u-.92)*16,(v+.3)*2.5);
  const strip=softbox((u-.15)*1.7,(v+.8)*17);
  const gleam=softbox((u+.3*v-.26)*24,(v-.12)*1.5);
  return .11+.085*v+.08*abs(u)+.04*w+.48*top+.46*side+.34*strip+.52*fresnel+.37*edge+.19*gleam;
}

// A small, on-demand triangle renderer. It also works in web views without WebGL.
// Store the nearest surface for hit testing, plus the transmitted highlights
// from deeper surfaces. No sorting when the near and far sides change places.
export function trayRenderer(canvas,jaw="upper"){
  const context=canvas.getContext('2d');
  if(!context)return null;
  if(!meshes.has(jaw))meshes.set(jaw,buildTray(jaw));
  const mesh=meshes.get(jaw);
  const {position,normal,region,edge}=mesh;
  const X=new Float32Array(region.length),Y=X.slice(),Z=X.slice(),light=X.slice();
  let image,depth,front,through,hit;
  function size(w,h){
    if(image && w===canvas.width && h===canvas.height)return;
    canvas.width=w;canvas.height=h;
    image=context.createImageData(w,h);
    depth=new Float32Array(w*h);
    front=new Float32Array(w*h);
    through=new Float32Array(w*h);
    hit=new Uint8Array(w*h);
  }
  let lastView;
  function draw(yaw,pitch,marks={},selected){
    const W=canvas.clientWidth,H=canvas.clientHeight;
    const indices=mesh.indices;
    if(!W||!H)return;
    const dark=canvas.ownerDocument?.documentElement.dataset.mode!=='light';
    const view=[yaw,pitch,JSON.stringify(marks),selected,W,H,dark].join('/');
    if(view===lastView)return;
    lastView=view;
    const density=min(2.6,Math.sqrt(660000/(W*H)));
    const width=Math.round(W*density),height=Math.round(H*density);
    size(width,height);
    depth.fill(-Infinity); through.fill(0); hit.fill(0);
    const ca=cos(yaw),sa=sin(yaw),cb=cos(pitch),sb=sin(pitch);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;

    for(let i=0;i<region.length;i++){
      const n=3*i;
      const x=position[n],y=position[n+1],z=position[n+2];
      const rotated=ca*z-sa*x;
      const viewZ=sb*y+cb*rotated;
      const perspective=178/(178-viewZ);
      X[i]=(ca*x+sa*z)*perspective;
      Y[i]=(sb*rotated-cb*y)*perspective;
      Z[i]=viewZ;
      left=min(left,X[i]);right=max(right,X[i]);top=min(top,Y[i]);bottom=max(bottom,Y[i]);
      const nx=normal[n],ny=normal[n+1],nz=normal[n+2];
      const rz=ca*nz-sa*nx;
      light[i]=highlight(ca*nx+sa*nz,cb*ny-sb*rz,sb*ny+cb*rz,edge[i]);
    }
    const scale=min(width*.93/(right-left),height*.94/(bottom-top),width/64,height/31);
    const centerX=(left+right)*.5,centerY=(top+bottom)*.5;
    for(let i=0;i<region.length;i++){
      X[i]=width*.5+scale*(X[i]-centerX);
      Y[i]=height*.5+scale*(Y[i]-centerY);
    }
    for(let f=0;f<indices.length;f+=3){
      const a=indices[f],b=indices[f+1],c=indices[f+2];
      const x=X[a],y=Y[a],ux=X[b]-x,uy=Y[b]-y,vx=X[c]-x,vy=Y[c]-y;
      const det=ux*vy-uy*vx;
      if(abs(det)<.001)continue;
      const x0=max(0,Math.ceil(min(x,X[b],X[c]))),x1=min(width-1,max(x,X[b],X[c]));
      const y0=max(0,Math.ceil(min(y,Y[b],Y[c]))),y1=min(height-1,max(y,Y[b],Y[c]));
      if(x0>x1 || y0>y1)continue;
      const du=vy/det,dv=-uy/det;
      const za=Z[a],zb=Z[b]-za,zc=Z[c]-za;
      const la=light[a],lb=light[b]-la,lc=light[c]-la;
      const zone=region[a];
      for(let py=y0;py<=y1;py++){
        let u=(x0-x)*du-(py-y)*vx/det,v=(x0-x)*dv+(py-y)*ux/det;
        const row=py*width;
        for(let px=x0;px<=x1;px++,u+=du,v+=dv){
          if(u<0||v<0||u+v>1)continue;
          const i=row+px;
          const z=za+u*zb+v*zc;
          const intensity=la+u*lb+v*lc;
          through[i]+=intensity;
          if(z>depth[i]){
            depth[i]=z;
            front[i]=intensity;
            hit[i]=zone;
          }
        }
      }
    }
    const pixels=image.data;
    const colors=Array.from({length:Math.max(...zones)+1},(_,id)=>id===selected?[30,220,210,.85]:tint(marks[id]));
    for(let i=0;i<hit.length;i++){
      const n=i*4;
      if(!hit[i]){pixels[n+3]=0;continue;}
      const l=front[i]+min(.26,(through[i]-front[i])*.145);
      const base=dark?115:42;
      pixels[n]=base+165*l;
      pixels[n+1]=base+49+148*l;
      pixels[n+2]=base+50+131*l;
      pixels[n+3]=dark?45+208*l:145+92*l;
      const color=colors[hit[i]];
      if(color){
        // Keep the glass highlights visible over the colored surface.
        const mix=color[3]*(1-.35*min(1,l));
        for(let c=0;c<3;c++)pixels[n+c]+=(color[c]-pixels[n+c])*mix;
        pixels[n+3]=max(pixels[n+3],175);
      }
    }
    context.putImageData(image,0,0);
  }
  function pick(clientX,clientY){
    if(!hit)return 0;
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor((clientX-rect.left)*canvas.width/rect.width);
    const y=Math.floor((clientY-rect.top)*canvas.height/rect.height);
    if(x<0||y<0||x>=canvas.width||y>=canvas.height)return 0;
    return hit[y*canvas.width+x];
  }
  return {draw,pick};
}
