// Keep the Watch icon identical to the official iPhone icon.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
function save(target,name,png){
  const dir='ios/App/'+target+'/Assets.xcassets/'+name+'.appiconset';
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/Icon.png',png);
  writeFileSync(dir+'/Contents.json',JSON.stringify({images:[{filename:'Icon.png',idiom:'universal',platform:target==='App'?'ios':'watchos',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));
}

save('BraceWatch','AppIcon',readFileSync('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));
for(const name of ['Mint','Ocean','Sand','Coral']){
  save('App',name,readFileSync('www/icons/'+name+'.png'));
}
