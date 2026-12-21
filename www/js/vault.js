// Portabel krypterad JSON. En ny nyckel härleds för varje export.
const bytes = new TextEncoder();
const encode = value => {
  let s = '';
  for(let i=0;i<value.length;i+=16384) s+=String.fromCharCode(...value.subarray(i,i+16384));
  return btoa(s);
};
const decode = s => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function keyFor(password,salt) {
  const key=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(json,password) {
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await keyFor(password,salt);
  const result=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.encode(json));
  return JSON.stringify({format:'brace-vault-1',salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(result))});
}
export async function unseal(file,password) {
  if(file?.format!=='brace-vault-1')throw Error('format');
  const salt=decode(file.salt),iv=decode(file.iv);
  if(salt.length!==16||iv.length!==12)throw Error('format');
  const key=await keyFor(password,salt);
  const result=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,decode(file.data));
  return JSON.parse(new TextDecoder().decode(result));
}
