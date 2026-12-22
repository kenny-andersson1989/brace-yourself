// Search near the camera guide. A bright, low-chroma strip with darker
// surroundings estimates the smile's centre, width and angle.
export function locateSmile({data,width:w,height:h}) {
  const scale=Math.min(w/320,h/380)*.94;
  const cx=w/2, cy=h/2+71*scale;
  const scores=new Float32Array(w*h);
  const light=i=>.3*data[i*4]+.55*data[i*4+1]+.15*data[i*4+2];
  const step=Math.round(24*scale);
  if(step<2)return null;
  let peak=0;
  for(let y=Math.max(step,Math.floor(cy-67*scale));y<Math.min(h-step,cy+67*scale);y++){
    for(let x=Math.floor(cx-124*scale);x<cx+124*scale;x++){
      const i=y*w+x;
      const contrast=light(i)-(light(i-step*w)+light(i+step*w))/2;
      const neutral=Math.max(0,1-Math.abs(data[i*4]-data[i*4+2])/86);
      const value=Math.max(0,contrast-15)*neutral*Math.min(1,light(i)/150);
      scores[i]=value;
      peak=Math.max(peak,value);
    }
  }
  if(peak<16)return null;
  let best=0, row=0;
  const bands=new Float32Array(h);
  for(let i=0;i<scores.length;i++) if(scores[i]>peak*.22)bands[Math.floor(i/w)]+=scores[i];
  for(let y=step;y<h-step;y++){
    let sum=0;
    for(let j=-Math.floor(step/2);j<=step/2;j++)sum+=bands[y+j];
    sum/=1+Math.pow((y-cy)/(48*scale),2);
    if(sum>best){best=sum;row=y;}
  }
  let mass=0,x=0,y=0,xx=0,xy=0;
  for(let i=(row-step)*w;i<(row+step)*w;i++){
    const a=i%w,b=Math.floor(i/w),v=scores[i];
    if(!v || v<peak*.22)continue;
    const weight=v/(1+Math.pow((a-cx)/(90*scale),4));
    mass+=weight;x+=a*weight;y+=b*weight;xx+=a*a*weight;xy+=a*b*weight;
  }
  if(mass<peak*scale*scale*120)return null;
  x/=mass;y/=mass;
  const variance=xx/mass-x*x;
  const span=3.6*Math.sqrt(variance);
  if(!(span>48*scale && span<200*scale))return null;
  const angle=Math.atan((xy/mass-x*y)/variance);
  return {x,y,angle:Math.abs(angle)<.32?angle:0,span};
}

export async function preparePhoto(url) {
  const image=new Image();
  image.src=url;
  await image.decode();
  const canvas=document.createElement('canvas');
  const ratio=360/Math.max(image.naturalWidth,image.naturalHeight);
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.drawImage(image,0,0,canvas.width,canvas.height);
  const found=locateSmile(g.getImageData(0,0,canvas.width,canvas.height));
  if(!found)return {image};
  const halfW=found.span*540/610, halfH=found.span*330/610;
  const dx=halfW+Math.abs(Math.sin(found.angle))*halfH;
  const dy=halfH+Math.abs(Math.sin(found.angle))*halfW;
  if(found.x<dx || found.x+dx>canvas.width || found.y<dy || found.y+dy>canvas.height)return {image};
  const crop=document.createElement('canvas');
  crop.width=1080;crop.height=660;
  const pen=crop.getContext('2d');
  const zoom=610*ratio/found.span;
  pen.translate(540,330);
  pen.rotate(-found.angle);
  pen.scale(zoom,zoom);
  pen.drawImage(image,-found.x/ratio,-found.y/ratio);
  return {image,crop};
}

// Render the two complete views side by side, without changing stored photos.
export function comparisonBlob(images,labels) {
  const canvas=document.createElement('canvas');
  canvas.width=2160;
  const height=Math.round(Math.max(...images.map(img=>1080*img.height/img.width)));
  const h=Math.min(1620,height);
  canvas.height=h+112;
  const g=canvas.getContext('2d');
  g.fillStyle='#081316';
  g.fillRect(0,0,canvas.width,canvas.height);
  g.textAlign='center';g.fillStyle='white';g.font='44px sans-serif';
  images.forEach((img,i)=>{
    const k=Math.min(1080/img.width,h/img.height);
    const center=i*1080+540;
    g.drawImage(img,center-img.width*k/2,(h-img.height*k)/2,img.width*k,img.height*k);
    g.fillText(labels[i],center,h+70,1040);
  });
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('JPEG')), 'image/jpeg',.94));
}
