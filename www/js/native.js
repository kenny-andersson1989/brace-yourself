// Små hjälpare runt Capacitor. I en vanlig webbläsare finns inga plugins, och då gör de ingenting.

export const isNative = () => !!window.Capacitor?.isNativePlatform?.();

export const plugin = (name) => (isNative() ? window.Capacitor?.Plugins?.[name] || window.Capacitor?.registerPlugin?.(name) : null);

export async function haptic(style = 'LIGHT') {
  try { await plugin('Haptics')?.impact({ style }); } catch { /* inte viktigt */ }
}

// Sparar en fil och öppnar delningsmenyn (iPhone), eller laddar ner den (webbläsare).
export async function shareFile(filename, blob, title) {
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');
  if (Filesystem && Share) {
    const data = await blobToBase64(blob);
    const res = await Filesystem.writeFile({ path: filename, data, directory: 'CACHE' });
    await Share.share({ title, files: [res.uri] });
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
