import { allowsMotion } from './motion.js';

// All geometry is in the 220 × 220 coordinate system of the wear dial.
// Travel around the dial and roll around the tube are independent. Positive
// depth is on the viewer's side of the glass.
const {sin,cos,PI}=Math;
const radius=91.5;

export function cometPoint(t, index) {
  const phase=index*2.85;
  const angle=t*.72 + phase + .18*sin(1.34*t+phase) + .05*sin(2.4*t+index) + .22*sin(.48*t+phase);
  const twist=t*(index ? 2.19 : 2.68) + phase + .33*sin(1.79*t+phase);
  const distance=radius + (12.7 + 1.4*sin(t*1.77+phase))*cos(twist);
  return {x:110+distance*sin(angle), y:110-distance*cos(angle), z:sin(twist)};
}

// A repeatable emission pattern means no pops when the app redraws the view.
function noise(n) {
  const x=sin(n*78.233)*43758.5453;
  return x-Math.floor(x);
}

function dot(c,x,y,size,color,alpha) {
  c.fillStyle=color;
  c.globalAlpha=alpha;
  c.beginPath();
  c.arc(x,y,size,0,2*PI);
  c.fill();
}

function drawComet(layers,t,index,tint) {
  const layer=p=>p.z<0 ? layers.back : layers.front;
  const head=cometPoint(t,index);
  const near=cometPoint(t-.02,index);
  const heading=Math.atan2(head.y-near.y,head.x-near.x);
  const size=(index ? .84 : 1)*(.95+.22*head.z+.08*sin(7*t+index));
  // Trace the recent path of the head. Draw each segment on the correct
  // side of the tube, including when a single tail wraps around the rim.
  let p=head, wisp=head;
  const samples=28;
  for(let i=1;i<=samples;i++){
    const age=i/samples, fade=1-age;
    const q=cometPoint(t-.86*age,index);
    const c=layer(q);
    c.beginPath();
    c.moveTo(p.x,p.y);
    c.lineTo(q.x,q.y);
    const width=fade*(1.45+.4*q.z)*(index ? .8 : 1);
    c.strokeStyle=tint;
    c.lineWidth=width*4+.3;
    c.globalAlpha=.16*fade;
    c.stroke();
    c.lineWidth=width*1.7+.12;
    c.globalAlpha=.83*fade;
    c.stroke();
    c.strokeStyle='white';
    c.lineWidth=width*.92+.08;
    c.globalAlpha=.98*fade*fade;
    c.stroke();

    // A filament peels away from the core and curls back into the tail.
    const curl=1.5*sin(PI*age)*sin(age*8-t*5+index);
    const next={x:q.x+(p.y-q.y)*curl,y:q.y-(p.x-q.x)*curl};
    c.beginPath();
    c.moveTo(wisp.x,wisp.y);
    c.lineTo(next.x,next.y);
    c.lineWidth=.55;
    c.globalAlpha=.6*fade;
    c.strokeStyle=tint;
    c.stroke();
    wisp=next;
    p=q;
  }

  // Each spark keeps its launch point and a small backwards velocity.
  // Never randomise a live spark from one frame to the next.
  const rate=29;
  for(let i=0;i<34;i++){
    const id=Math.floor(t*rate)-i, birth=id/rate, age=t-birth;
    const seed=id*5+index*197;
    const life=.44+noise(seed)*.7;
    if(age>=life)continue;
    const u=age/life;
    const pos=cometPoint(birth,index);
    const earlier=cometPoint(birth-.04,index);
    const dx=pos.x-earlier.x,dy=pos.y-earlier.y;
    const drift=(noise(seed+1)-.5)*7*u;
    const recoil=(1.2+noise(seed+2)*4)*u;
    const x=pos.x-dx*recoil+dy*drift, y=pos.y-dy*recoil-dx*drift;
    const s=(.45+noise(seed+3)*.84)*(1-u*.7);
    const edge=Math.min(1,(109-Math.hypot(x-110,y-110))/4);
    if(edge<=0)continue;
    const alpha=edge*(1-u*u)*(.74+.24*sin(u*12+seed));
    const c=layer(pos);
    dot(c,x,y,2.1*s,tint,.24*alpha);
    dot(c,x,y,s,id%2===0 ? tint : 'white',alpha);
    if(noise(seed+4)>.82){
      c.globalAlpha=alpha;
      c.strokeStyle='white';
      c.lineWidth=.48;
      c.beginPath();
      c.moveTo(x-2*s,y); c.lineTo(x+2*s,y);
      c.moveTo(x,y-2.6*s); c.lineTo(x,y+2.6*s);
      c.stroke();
    }
  }

  const c=layer(head);
  c.save();
  c.translate(head.x,head.y);
  c.rotate(heading);
  c.scale(size,size);
  const glow=c.createRadialGradient(0,0,0,0,0,9);
  glow.addColorStop(0,'white');
  glow.addColorStop(.24,tint);
  glow.addColorStop(.62,'#ffffff2a');
  glow.addColorStop(1,'#ffffff00');
  dot(c,0,0,9,glow,.86);
  dot(c,0,0,3.15,tint,.96);
  // A short, flickering plume follows the local tangent.
  c.globalAlpha=.89;
  c.fillStyle='white';
  const plume=7+1.6*sin(14*t+index);
  c.beginPath();
  c.moveTo(0,-1.7);
  c.quadraticCurveTo(-3,-1.5,-plume,0);
  c.quadraticCurveTo(-3,1.3,0,1.7);
  c.fill();
  dot(c,0,0,2.16,'white',1);
  c.restore();
}

// Paint behind and in front of the SVG so the glass tints the far side.
export function mountComets(ring,motion) {
  const layers={};
  const box=ring.viewBox.baseVal;
  const pixels=Math.max(220,Math.min(660,Math.round(Math.min(ring.clientWidth,ring.clientHeight)*(window.devicePixelRatio || 1))));
  for(const name of ['back','front']){
    const canvas=document.createElement('canvas');
    canvas.className='comets '+name;
    canvas.setAttribute('aria-hidden','true');
    canvas.width=canvas.height=pixels;
    const c=canvas.getContext('2d');
    if(!c)return;
    c.scale(pixels/box.width,pixels/box.height);
    c.translate(-box.x,-box.y);
    c.lineCap='round';
    layers[name]=c;
  }
  ring.before(layers.back.canvas);
  ring.after(layers.front.canvas);
  let frame, lastTime=-Infinity, tint, secondary;
  function paint(time){
    layers.back.clearRect(box.x,box.y,box.width,box.height);
    layers.front.clearRect(box.x,box.y,box.width,box.height);
    drawComet(layers,time,0,tint);
    drawComet(layers,time,1,secondary);
  }
  function step(now){
    if(!ring.isConnected){stop();return;}
    if(now-lastTime>=32){
      paint(now/1000);
      lastTime=now;
    }
    frame=requestAnimationFrame(step);
  }
  function refresh(){
    cancelAnimationFrame(frame);
    if(!ring.isConnected){stop();return;}
    if(document.hidden || document.querySelector('#sheet-root .sheet, #overlay-root .overlay'))return;
    const style=getComputedStyle(layers.front.canvas);
    tint=style.color;
    secondary=style.getPropertyValue('--second-comet').trim()||tint;
    if(!allowsMotion() && !ring.classList.contains('preview-orbits'))paint(.25);
    else {
      lastTime=performance.now();
      paint(lastTime/1000);
      frame=requestAnimationFrame(step);
    }
  }
  function stop(){
    colors.disconnect();
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange',refresh);
    motion?.removeEventListener('change',refresh);
  }
  // The system can switch appearance without remounting the overview.
  const colors=new MutationObserver(refresh);
  colors.observe(document.documentElement,{attributeFilter:['data-theme','data-mode']});
  for (const id of ['sheet-root','overlay-root'])colors.observe(document.getElementById(id),{childList:true});
  motion?.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  refresh();
  return {stop,refresh,tint(color){tint=secondary=color;}};
}
