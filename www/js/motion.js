// Opt-in local demos only. The installed app always follows the system setting.
const url=globalThis.location;
export const previewMode=url?.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)
  ? new URLSearchParams(url.search).get('preview') : null;
export const motionPreference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
export const allowsMotion=()=>previewMode==='studio'||!motionPreference?.matches;

// Animate just the changed part. The time remains a single readable label.
export function updateNumber(el,value){
  const before=el.textContent;
  if(before===value)return;
  if(!allowsMotion()||document.hidden||!before){
    el.textContent=value;
    return;
  }
  let start=0;
  while(start<value.length&&before[start]===value[start])start++;
  let end=value.length;
  while(end>start&&before[before.length-(value.length-end)-1]===value[end-1])end--;
  const part=document.createElement('span');
  part.style.display='inline-block';
  part.style.whiteSpace='pre';
  part.textContent=value.slice(start,end);
  el.replaceChildren(value.slice(0,start),part,value.slice(end));
  part.animate([{opacity:.42,transform:'translateY(.16em)'},{opacity:1,transform:'none'}],
    {duration:255,easing:'cubic-bezier(.22,.75,.22,1)'});
}
