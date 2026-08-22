// 文件解析模块：从 PDF / Word / PPT / txt / 图片 等文件提取文本与图片
// 目标：把 BF 文件（常含文字 + 图片）完整交给 AI 多模态解析
//  - Web 端：<input type=file> + FileReader；PDF 用打包内置 pdfjs-dist 渲染页面为图片
//  - 原生端：expo-document-picker 选文件 + expo-file-system 读取；PDF 同样用打包内置 pdfjs-dist 抽文字
// 说明：pdfjs-dist 已打包进 bundle（不再依赖 CDN，也绕开 GFW 对 cdnjs 的墙），Web/原生共用同一解析路径
import { Platform } from 'react-native';
import JSZip from 'jszip';

// 按文件名识别文件类型
export function detectFileType(fileName) {
  const name = (fileName || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (name.endsWith('.doc')) return 'doc';
  if (name.endsWith('.pptx')) return 'pptx';
  if (name.endsWith('.ppt')) return 'ppt';
  if (name.endsWith('.txt') || name.endsWith('.md')) return 'txt';
  if (/\.(png|jpe?g|webp|bmp|gif)$/.test(name)) return 'image';
  return 'unknown';
}

export const FILE_TYPE_LABEL = {
  pdf: 'PDF 文档',
  docx: 'Word 文档',
  doc: 'Word 老版',
  pptx: 'PPT 演示',
  ppt: 'PPT 老版',
  txt: '文本文件',
  image: '图片',
  unknown: '未知格式',
};

// ========== Web 端文件选择 ==========
function pickFileWeb() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // 关键点：移动端（尤其微信/QQ 等 App 内置 WebView）下，accept='*/*' 或 'image/*'
    // 会被系统/WebView 直接路由到「相册」，导致无法选文档。
    // 改用具体文档类型（文档优先、不含 image/* 通配），才能稳定唤出「文件/文档」选择器；
    // 同时保留图片扩展名，方便直接选 BF 截图。选完后在 detectFileType 阶段对不支持类型给提示。
    input.accept = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.md,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown,.png,.jpg,.jpeg,.webp';
    input.style.display = 'none';
    document.body.appendChild(input);
    let settled = false;
    let timer = null;
    const done = (file) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try { document.body.removeChild(input); } catch (e) {}
      resolve(file || null);
    };
    input.onchange = () => {
      const file = input.files && input.files[0];
      done(file);
    };
    input.oncancel = () => done(null);
    input.click();
    timer = setTimeout(() => done(null), 180000);
  });
}

// ========== PDF 解析（Web + 原生统一，使用打包内置的 pdfjs-dist，不依赖浏览器 DOM / CDN） ==========
// Hermes / 老环境兼容：补 Promise.withResolvers（pdfjs 内部会用到，部分 Hermes 版本缺失）
if (typeof Promise !== 'undefined' && typeof Promise.withResolvers !== 'function') {
  Promise.withResolvers = function () {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

let pdfjsModPromise = null;
function getPdfJs() {
  if (pdfjsModPromise) return pdfjsModPromise;
  // 导入 vendored 补丁版 pdf.mjs（src/vendor/pdfjs/，已移除 Node 内置模块的动态 import，
  // 否则 Hermes 编译 release bundle 时报 "Invalid expression encountered"）；
  // 同时加载 pdf.worker.mjs 挂到 globalThis.pdfjsWorker，作为 Hermes 主线程 fake worker
  // （原生端无 Web Worker，必须走 fake worker 路径才能解析 PDF 文字）
  pdfjsModPromise = (async () => {
    const [pdfjs, worker] = await Promise.all([
      import('../vendor/pdfjs/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.mjs'),
    ]);
    if (typeof globalThis !== 'undefined') {
      globalThis.pdfjsWorker = globalThis.pdfjsWorker || worker;
    }
    return pdfjs;
  })();
  return pdfjsModPromise;
}

// 从 ArrayBuffer 解析 PDF，返回 { text, images }
//  - text：所有页文字拼接（纯 JS，Web / 原生通用）—— 直接交给 AI 总结 BF 要求
//  - images：仅在 Web（有 canvas）时把每页渲染为图片；原生端无 canvas，返回 []（文字仍可用）
async function parsePdfBuffer(arrayBuffer) {
  const pdfjs = await getPdfJs();
  const doc = await pdfjs.getDocument({
    data: arrayBuffer,
    isEvalSupported: false,
    useWorkerFetch: false,
  }).promise;
  const text = await extractPdfText(doc);
  let images = [];
  if (Platform.OS === 'web') {
    try { images = await extractPdfImages(doc); } catch (e) { images = []; }
  }
  return { text, images };
}

async function extractPdfText(doc) {
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const pageText = tc.items.map(it => it.str || '').join('');
    if (pageText.trim()) text += pageText.trim() + '\n';
  }
  return text.trim();
}

// 把 PDF 每一页渲染为图片（JPEG dataURL），供 AI 多模态读取版面与图片
async function extractPdfImages(doc, maxPages = 8) {
  const n = Math.min(doc.numPages, maxPages);
  const images = [];
  for (let i = 1; i <= n; i++) {
    try {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1.4 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      images.push(canvas.toDataURL('image/jpeg', 0.72));
    } catch (e) { /* 单页渲染失败跳过 */ }
  }
  return images;
}

// ========== docx / pptx 解析（jszip 解压 XML） ==========
function decodeXmlEntities(s) {
  return s
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
    .replace(/&#\d+;/g, (m) => {
      try { return String.fromCharCode(parseInt(m.slice(2, -1), 10)); } catch (e) { return m; }
    });
}

async function extractDocxText(zip) {
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('不是有效的 Word 文件（缺少 document.xml）');
  const xml = await entry.async('string');
  const text = xml
    .replace(/<w:p\b[^>]*>/g, '\n')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return decodeXmlEntities(text);
}

async function extractPptxText(zip) {
  const slideFiles = Object.keys(zip.files)
    .filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => parseInt(a.match(/slide(\d+)/)[1], 10) - parseInt(b.match(/slide(\d+)/)[1], 10));
  if (slideFiles.length === 0) throw new Error('不是有效的 PPT 文件（未找到幻灯片内容）');
  let text = '';
  for (const f of slideFiles) {
    const xml = await zip.file(f).async('string');
    const strs = [];
    const re = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
    let m;
    while ((m = re.exec(xml))) {
      const t = decodeXmlEntities(m[1]).trim();
      if (t) strs.push(t);
    }
    if (strs.length > 0) text += `【第${slideFiles.indexOf(f) + 1}页】${strs.join(' ')}\n`;
  }
  return text.trim();
}

// 抽取 docx/pptx 内嵌媒体图片（BF 里的产品图/示意），限制数量避免 payload 过大
async function extractZipImages(zip, maxImages = 10) {
  const mediaFiles = Object.keys(zip.files)
    .filter(f => /\/(media|embeddings)\/[^/]+\.(png|jpe?g|webp|gif|bmp)$/i.test(f))
    .slice(0, maxImages);
  const images = [];
  for (const f of mediaFiles) {
    try {
      const base64 = await zip.file(f).async('base64');
      const ext = (f.match(/\.(png|jpe?g|webp|gif|bmp)$/i) || [, 'png'])[1].toLowerCase();
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      images.push(`data:image/${mime};base64,${base64}`);
    } catch (e) { /* 跳过单个损坏图片 */ }
  }
  return images;
}

// 安全解压：无效 zip 直接抛友好错误，而不是底层 "end of central directory"
async function safeLoadZip(bufOrBase64, isBase64) {
  try {
    const zip = isBase64 ? await JSZip.loadAsync(bufOrBase64, { base64: true }) : await JSZip.loadAsync(bufOrBase64);
    // 校验是不是 Office 文档（含 document.xml / ppt/ 等），避免把普通文件当 zip 解
    const keys = Object.keys(zip.files);
    if (!keys.some(k => /word\/document\.xml|ppt\/slides|xl\/worksheets/i.test(k))) {
      throw new Error('该文件不是有效的 Word / PPT 文档');
    }
    return zip;
  } catch (e) {
    if (/end of central directory|not a zip|invalid|corrupt/i.test(e.message || '')) {
      throw new Error('文件无法解析：可能不是有效的 Word/PPT（请确认后缀名正确，或另存为 docx/pptx 后重试）');
    }
    throw e;
  }
}

// ========== 原生端 ArrayBuffer 辅助（expo-file-system v57 的 File 只有 arrayBuffer()，无 base64()/text()） ==========
// 不依赖 btoa / TextDecoder，兼容 Hermes
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < binary.length; i += 3) {
    const c1 = binary.charCodeAt(i);
    const c2 = i + 1 < binary.length ? binary.charCodeAt(i + 1) : 0;
    const c3 = i + 2 < binary.length ? binary.charCodeAt(i + 2) : 0;
    out += chars[c1 >> 2];
    out += chars[((c1 & 3) << 4) | (c2 >> 4)];
    out += i + 1 < binary.length ? chars[((c2 & 15) << 2) | (c3 >> 6)] : '=';
    out += i + 2 < binary.length ? chars[c3 & 63] : '=';
  }
  return out;
}

function arrayBufferToUtf8(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const c = bytes[i++];
    if (c < 0x80) {
      out += String.fromCharCode(c);
    } else if (c < 0xe0) {
      out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (c < 0xf0) {
      out += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    } else {
      const c2 = bytes[i++], c3 = bytes[i++], c4 = bytes[i++];
      let cp = ((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

// ========== 原生端：expo-document-picker + expo-file-system ==========
async function pickAndParseNative() {
  const DocumentPicker = require('expo-document-picker');
  const { File } = require('expo-file-system');

  // type 用 '*/*' 放开所有文件，选完后在 detectFileType 阶段对不支持的类型给出友好提示
  const res = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory:  true,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) return null;
  const asset = res.assets[0];
  const type = detectFileType(asset.name);
  if (type === 'unknown') {
    return { error: `暂不支持 ${asset.name}，请转成 PDF / Word / PPT / 图片 / txt 后重试` };
  }
  if (type === 'doc' || type === 'ppt') {
    return { error: `${asset.name} 是老版格式，请用 Office 另存为 docx / pptx 后再上传` };
  }
  const file = new File(asset.uri);
  let text = '';
  let images = [];
  try {
    if (type === 'image') {
      const buf = await file.arrayBuffer();
      const base64 = arrayBufferToBase64(buf);
      const ext = (asset.name.match(/\.(png|jpe?g|webp|gif|bmp)$/i) || [, 'png'])[1].toLowerCase();
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      images = [`data:image/${mime};base64,${base64}`];
    } else if (type === 'txt') {
      const buf = await file.arrayBuffer();
      text = arrayBufferToUtf8(buf);
    } else if (type === 'docx' || type === 'pptx') {
      const buf = await file.arrayBuffer();
      const zip = await safeLoadZip(buf, false);
      text = type === 'docx' ? await extractDocxText(zip) : await extractPptxText(zip);
      images = await extractZipImages(zip);
    } else if (type === 'pdf') {
      // 原生端：用打包内置 pdfjs-dist 抽文字（无 canvas，跳过图片），文字直接送 AI 总结 BF
      const buf = await file.arrayBuffer();
      let parsed;
      try {
        parsed = await parsePdfBuffer(buf);
      } catch (e) {
        return { error: `PDF 解析失败：${e.message || '请确认文件是有效的 PDF'}` };
      }
      if (!parsed.text.trim() && parsed.images.length === 0) {
        return { error: '未能从 PDF 提取到内容（可能是纯图片扫描版）。App 目前只能读取 PDF 中的文字，如需 AI 读取版面图片，请用网页版上传 PDF，或直接发送图片文件。' };
      }
      return { name: asset.name, type, text: parsed.text.trim(), images: parsed.images };
    }
  } catch (e) {
    return { error: `文件解析失败：${e.message || '未知错误'}` };
  }
  text = (text || '').trim();
  if (!text && images.length === 0) return { error: '未能从文件中提取到文字或图片内容' };
  return { name: asset.name, type, text, images };
}

// ========== 统一入口（供 AI 多模态解析使用） ==========
// 返回：null（取消）| { error } | { name, type, text, images }
export async function pickAndExtractForAI() {
  try {
    if (Platform.OS === 'web') {
      const file = await pickFileWeb();
      if (!file) return null;
      const type = detectFileType(file.name);
      if (type === 'unknown') {
        return { error: `暂不支持 ${file.name}，请转成 PDF / Word / PPT / 图片 / txt 后重试` };
      }
      if (type === 'doc' || type === 'ppt') {
        return { error: `${file.name} 是老版格式，请用 Office 另存为 docx / pptx 后再上传` };
      }
      if (type === 'image') {
        const dataUrl = await fileToDataUrl(file);
        return { name: file.name, type: 'image', text: '', images: [dataUrl] };
      }
      if (type === 'txt') {
        const text = (await file.text()).trim();
        if (!text) return { error: '文件为空' };
        return { name: file.name, type, text, images: [] };
      }
      if (type === 'docx' || type === 'pptx') {
        const buf = await file.arrayBuffer();
        let zip;
        try { zip = await safeLoadZip(buf, false); }
        catch (e) { return { error: `文件解析失败：${e.message}` }; }
        const text = type === 'docx' ? await extractDocxText(zip) : await extractPptxText(zip);
        const images = await extractZipImages(zip);
        if (!text.trim() && images.length === 0) return { error: '未能从文件中提取到文字或图片内容' };
        return { name: file.name, type, text: text.trim(), images };
      }
      if (type === 'pdf') {
        const buf = await file.arrayBuffer();
        let parsed;
        try {
          parsed = await parsePdfBuffer(buf);
        } catch (e) {
          return { error: `PDF 解析失败：${e.message || '请确认文件是有效的 PDF'}` };
        }
        if (!parsed.text.trim() && parsed.images.length === 0) {
          return { error: '未能从 PDF 中提取到内容，可能是扫描图片版，请直接上传图片文件' };
        }
        return { name: file.name, type, text: parsed.text.trim(), images: parsed.images };
      }
      return { error: `暂不支持 ${file.name}` };
    }
    return await pickAndParseNative();
  } catch (e) {
    return { error: `文件解析失败：${e.message || '未知错误'}` };
  }
}

// Web 端把图片文件转成 dataURL
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(file);
  });
}

// ========== 兼容旧调用：仅返回文本 ==========
export async function pickAndExtractText() {
  const r = await pickAndExtractForAI();
  if (!r || r.error) return r;
  return { name: r.name, type: r.type, text: r.text || '' };
}
