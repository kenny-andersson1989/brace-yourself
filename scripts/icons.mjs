// Original 1024px RGB app icons. No runtime network or external drawing dependencies.
import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const colors={Mint:[116,242,199],Ocean:[107,182,255],Sand:[248,203,138],Coral:[255,125,124]};
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;};
function chunk(name,data){
  const payload=Buffer.concat([Buffer.from(name),data]);
  let crc=-1;
  for(const byte of payload){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return Buffer.concat([word(data.length),payload,word(~crc)]);
}
function draw(rgb) {
  const size=1024, data=Buffer.alloc(size*(size*3+1));
  const angles=Array.from({length:14},(_,i)=>(i-6.5)*.229);
  const teeth=angles.map(a=>[Math.sin(a),Math.cos(a)]);
  let offset=0;
  for(let y=0;y<size;y++){
    offset++;
    for(let x=0;x<size;x++){
      const u=x-512,v=y-369;
      let d=1e5;
      for(const [sn,cs] of teeth){
        const dx=Math.abs(u*cs-v*sn)-19;
        const dy=Math.abs(u*sn+v*cs-294)-49;
        d=Math.min(d,Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy))-13);
      }
      const spark=Math.sqrt(Math.abs(x-542)/90)+Math.sqrt(Math.abs(y-325)/106);
      const ink=Math.min(1,Math.max(0,.5-Math.min(d,(spark-1)*80)));
      const light=Math.max(0,1-Math.hypot(x-420,y-340)/740);
      for(let c=0;c<3;c++){
        const bg=[5,14,20][c]+rgb[c]*light*.18;
        data[offset++]=Math.round(bg+(rgb[c]+(255-rgb[c])*Math.max(0,.57-y/1150)-bg)*ink);
      }
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([word(size),word(size),Buffer.from([8,2,0,0,0])])),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
function save(target,name,png){
  const dir='ios/App/'+target+'/Assets.xcassets/'+name+'.appiconset';
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/Icon.png',png);
  writeFileSync(dir+'/Contents.json',JSON.stringify({images:[{filename:'Icon.png',idiom:'universal',platform:target==='App'?'ios':'watchos',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
}
for(const [name,rgb] of Object.entries(colors)){
  const png=draw(rgb);
  save('App',name,png);
  if(name==='Mint')save('BraceWatch','AppIcon',png);
}
