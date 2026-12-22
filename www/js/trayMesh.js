// A generic open tray. Lengths are proportions for the illustration, not scan data.
// Each half of the arch runs from the central incisor to the last molar.
const {sin,cos,PI,exp,sqrt}=Math;
const widths=[8.5,6.7,7.5,7.3,7.1,10.5,10];
const depths=[6.5,6.2,7.2,8.85,9.25,10.9,10.4];
const heights=[10.4,9,10,8.1,7.8,7.1,6.7];
const samples=26, across=48;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const bell=(x,w)=>exp(-((x/w)**2));

function profile(table,i,u){
  const next=u<.5?Math.max(i-1,0):Math.min(i+1,6);
  return mix(table[i],table[next],.5*ease(Math.abs(2*u-1)));
}

// Cross sections run from the inside trim, down across the bite surface
// and back up the outside wall. Interpolate between a blade and a cusped cup.
const incisor=[ [0,0],[.22,.012],[.34,.08],[.43,.22],[.69,.55],[.98,.8],[.91,1] ];
const molar=[ [0,.13],[.36,.085],[.72,.05],[.91,.145],[1.04,.47],[1,.81],[.91,1] ];
function spline(points,t,k){
  const j=Math.min(5,Math.floor(t*6)), f=t*6-j;
  const a=points[Math.max(0,j-1)][k],b=points[j][k],c=points[j+1][k],d=points[Math.min(6,j+2)][k];
  return b+.5*f*((c-a)+f*((2*a-5*b+4*c-d)+f*(3*(b-c)+d-a)));
}

function station(row){
  const n=Math.abs(row)/samples,i=Math.min(6,Math.floor(n)),u=n-i;
  // Sweep the last half of the back tooth around a rounded end.
  const end=i===6?Math.max(0,2*u-1):0;
  let length=widths[i]*(u-end*.5);
  for(let j=0;j<i;j++)length+=widths[j];
  // Continuous tangent through the anterior curve and the straighter sides.
  const bend=1.28, R=21.5, extra=Math.max(0,length-bend*R);
  const a=Math.min(bend,length/R), b=a+extra/146;
  const side=Math.sign(row);
  const x=side*(R*sin(a)+146*(sin(b)-sin(a)));
  const z=20.7+R*(cos(a)-1)+146*(cos(b)-cos(a));
  const posterior= ease(Math.max(0,Math.min(1,(n-2.2)/1.32)));
  const canine=bell(n-2.5,.4);
  const seam=bell(Math.min(u,i===6?1:1-u),.094);
  const round=(1-end)*cos(PI*u)**4;
  const h=profile(heights,i,u);
  const radius=profile(depths,i,u)/2;
  const rim=h*.48-1.11*round-.47*seam-.25*end;
  const cusp=cos((u-.24)*PI*2)**2;
  const base=-h*.52+.43*round+.45*seam-.98*canine+.08*sin(n*PI*2);
  return (col,inner)=>{
    const v=(col/across*2-1)*cos(end*PI*.5);
    const along=sin(end*PI*.5);
    const t=Math.min(1,sqrt(v*v+along*along));
    const r=mix(spline(incisor,t,0),spline(molar,t,0),posterior);
    const rise=mix(spline(incisor,t,1),spline(molar,t,1),posterior);
    const groove=(.12*round+.23*seam)*(.8+.2*sin(PI*rise));
    // Rounded terminal walls, scalloped gum line and individual chewing ridges.
    const wall=inner ? .48 : 0;
    const span=(radius-wall)*(1-groove);
    const line=rim+.13*v+.1*sin(PI*u);
    const crown=posterior*bell(t-.31,.175)*(.56-1.08*cusp)
      +(1-posterior)*.055*cos(6*PI*u)*bell(t,.22);
    const y=line-(line-base-wall-crown)*(1-rise);
    const ridge=.1*cos(4*PI*u)*sin(PI*rise);
    const shift=(1-posterior)*(.8*(1-rise)-.25*rise)+ridge;
    const offset=v*span*r/(t||1)+shift;
    const advance=along*(widths[i]*.5-wall)*r/(t||1);
    return [x+side*(offset*sin(b)+advance*cos(b)),y,z+offset*cos(b)-advance*sin(b)];
  };
}

export function buildTray(){
  const rows=samples*14+1,cols=across+1,count=rows*cols;
  const position=new Float32Array(count*6),normal=new Float32Array(count*6);
  const edge=new Float32Array(count*2),region=new Uint8Array(count*2);
  const indices=[];
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  for(let j=0;j<rows;j++){
    const row=j-7*samples,point=station(row);
    const zone=1+Number(Math.abs(row)>=2*samples)+Number(Math.abs(row)>=3*samples)+Number(Math.abs(row)>=5*samples);
    for(let k=0;k<cols;k++){
      const i=j*cols+k;
      position.set(point(k,false),3*i);
      position.set(point(k,true),3*(i+count));
      region[i]=region[i+count]=zone;
      edge[i]=edge[i+count]=Math.max(0,1-Math.min(k,across-k,j,rows-j-1)/1.26);
      if(j && k){
        quad(i-cols-1,i-1,i,i-cols);
        quad(count+i-cols-1,count+i-cols,count+i,count+i-1);
      }
      if(j && (k===0||k===across))quad(i-cols,i,i+count,i-cols+count);
    }
  }
  for(let i=0;i<2*count;i++){
    const k=i%cols,j=Math.floor(i/cols)%rows;
    const l=3*(j?i-cols:i),r=3*(j<rows-1?i+cols:i);
    const a=3*(k?i-1:i),b=3*(k<across?i+1:i);
    const ux=position[r]-position[l],uy=position[r+1]-position[l+1],uz=position[r+2]-position[l+2];
    const vx=position[b]-position[a],vy=position[b+1]-position[a+1],vz=position[b+2]-position[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    const inv=(i<count?1:-1)/(sqrt(x*x+y*y+z*z)||1);
    normal.set([x*inv,y*inv,z*inv],3*i);
  }
  // A coarser grid while dragging keeps gestures responsive on small devices.
  const coarse=[],sampled=[];
  for(let j=0;j<rows;j+=2){
    for(let k=0;k<cols;k+=2)sampled.push(j*cols+k,j*cols+k+count);
  }
  for(let j=2;j<rows;j+=2){
    for(let k=0;k<cols;k+=2){
      const i=j*cols+k, p=i-2*cols;
      if(k)for(const d of [0,count])coarse.push(p+d-2,i+d-2,i+d,p+d-2,i+d,p+d);
      if(!k||k===across)coarse.push(p,i,i+count,p,i+count,p+count);
    }
  }
  return {position,normal,region,edge,indices:new Uint16Array(indices),coarse:new Uint16Array(coarse),sampled:new Uint16Array(sampled)};
}
