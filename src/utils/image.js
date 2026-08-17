// 图片持久化工具：Web 端 expo-image-picker 返回的是 blob: 临时地址，
// 刷新页面后失效导致图片变灰。这里统一转成自包含的 data URL（base64）再存储。

// 把 uri（Web 上通常是 blob: 临时地址）转成自包含的 data URL
export function uriToDataUrl(uri) {
  return new Promise((resolve, reject) => {
    if (!uri) return reject(new Error('empty uri'));
    if (typeof uri === 'string' && uri.indexOf('data:') === 0) return resolve(uri);
    // 非 Web 环境（原生端）保留原 uri，原生端 file:// 可持久
    if (typeof document === 'undefined') return resolve(uri);
    fetch(uri)
      .then((r) => r.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error('read error'));
        reader.readAsDataURL(blob);
      })
      .catch(reject);
  });
}

// 用 canvas 缩放 + 压缩，避免 data URL 体积过大撑爆 localStorage 配额
export function shrinkDataUrl(dataUrl, maxW = 1080, quality = 0.72) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxW) {
        height = Math.round((height * maxW) / width);
        width = maxW;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (e) {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

// 把选中的图片资产处理成可持久化的 data URL（优先用 expo 直接给的 base64，否则转换 + 压缩）
export async function assetToStoredUrl(asset) {
  if (!asset) return null;
  let du;
  if (asset.base64) {
    du = `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`;
  } else if (asset.uri) {
    du = await uriToDataUrl(asset.uri);
  } else {
    return null;
  }
  return await shrinkDataUrl(du);
}
