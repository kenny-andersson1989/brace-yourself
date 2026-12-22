// Små hjälpare runt Capacitor. I en vanlig webbläsare finns inga plugins, och då gör de ingenting.

export const isNative = () => !!window.Capacitor?.isNativePlatform?.();

export const plugin = (name) => (isNative() ? window.Capacitor?.Plugins?.[name] || window.Capacitor?.registerPlugin?.(name) : null);

export async function haptic(style = 'LIGHT') {
  try { await plugin('Haptics')?.impact({ style }); } catch { /* inte viktigt */ }
}

const activeExports=new Set();
export async function clearExports(){
  const files=plugin('Filesystem');
  if(!files)return;
  try {
    const {files:entries}=await files.readdir({directory:'CACHE',path:''});
    for(const {name} of entries){
      if(!/^Brace-Yourself-(?:(?:rapport|film|vault|sakerhetskopia)-)?\d{4}-\d{2}-\d{2}\.(?:jpg|pdf|json|mp4|webm)$/.test(name)||activeExports.has(name))continue;
      try{await files.deleteFile({directory:'CACHE',path:name});}catch{/* Retry next launch. */}
    }
  } catch {/* Cache unavailable. */}
}

// Sparar en fil och öppnar delningsmenyn (iPhone), eller laddar ner den (webbläsare).
export async function shareFile(filename, blob, title) {
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');
  if (Filesystem && Share) {
    const data = await blobToBase64(blob);
    if(activeExports.has(filename))throw Error('Export in progress');
    activeExports.add(filename);
    const file={path:filename,directory:'CACHE'};
    try {
      const res=await Filesystem.writeFile({...file,data});
      await Share.share({title,files:[res.uri]});
    } finally {
      try { await Filesystem.deleteFile(file); } catch { /* Retry next launch. */ }
      activeExports.delete(filename);
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
