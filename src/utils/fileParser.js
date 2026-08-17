// 文件解析模块：从 PDF / Word / PPT / txt 等文件提取文本
//  - Web 端：<input type=file> + FileReader，PDF 用 CDN pdf.js 解析
//  - 原生端：expo-document-picker 选文件 + expo-file-system 读取，docx/pptx 用 jszip 解压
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
  return 'unknown';
}

export const FILE_TYPE_LABEL = {
  pdf: 'PDF 文档',
  docx: 'Word 文档',
  doc: 'Word 老版',
  pptx: 'PPT 演示',
  ppt: 'PPT 老版',
  txt: '文本文件',
  unknown: '未知格式',
};

// ========== Web 端文件选择 ==========
// 关键坑：用户取消选择时 onchange 不触发，若不处理 Promise 永远悬挂，
// 导致页面一直显示「上传中」。这里用 oncancel + 超时兜底解除等待。
function pickFileWeb() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.md,application/pdf,text/plain';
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
    // 部分浏览器支持 cancel 事件（用户取消文件选择）
    input.oncancel = () => done(null);
    input.click();
    // 兜底：3 分钟内未选文件（如被浏览器拦截弹窗），解除等待避免卡「上传中」
    timer = setTimeout(() => done(null), 180000);
  });
}

// ========== PDF 解析（仅 Web，动态加载 CDN pdf.js） ==========
let pdfjsPromise = null;
function loadPdfJs() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('PDF 解析仅支持浏览器端，手机上请用网页版或直接复制文本'));
  }
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = new Promise((resolve, reject) => {
    const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    const script = document.createElement('script');
    script.src = CDN + 'pdf.min.js';
    script.onload = () => {
      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js';
        resolve(window.pdfjsLib);
      } catch (e) { reject(e); }
    };
    script.onerror = () => reject(new Error('PDF 解析库加载失败，请检查网络后重试'));
    document.head.appendChild(script);
  });
  return pdfjsPromise;
}

async function extractPdfText(arrayBuffer) {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const pageText = tc.items.map(it => it.str || '').join('');
    if (pageText.trim()) text += pageText.trim() + '\n';
  }
  return text.trim();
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
  // 用段落标记分行，再剥掉所有标签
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

// ========== 原生端：expo-document-picker + expo-file-system ==========
async function pickAndParseNative() {
  const DocumentPicker = require('expo-document-picker');
  const { File } = require('expo-file-system');

  const res = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
    ],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) return null;
  const asset = res.assets[0];
  const type = detectFileType(asset.name);
  if (type === 'unknown') {
    return { error: `暂不支持 ${asset.name}，请转成 PDF / Word / PPT / txt 后重试` };
  }
  if (type === 'doc' || type === 'ppt') {
    return { error: `${asset.name} 是老版格式，请用 Office 另存为 docx / pptx 后再上传` };
  }
  const file = new File(asset.uri);
  let text = '';
  try {
    if (type === 'txt') {
      text = await file.text();
    } else if (type === 'docx' || type === 'pptx') {
      const base64 = await file.base64();
      const zip = await JSZip.loadAsync(base64);
      text = type === 'docx' ? await extractDocxText(zip) : await extractPptxText(zip);
    } else if (type === 'pdf') {
      return { error: '手机上暂不支持解析 PDF 内容，请使用浏览器在线版上传，或直接复制 PDF 文字粘贴进来' };
    }
  } catch (e) {
    return { error: `文件解析失败：${e.message || '未知错误'}` };
  }
  text = (text || '').trim();
  if (!text) return { error: '未能从文件中提取到文字内容' };
  return { name: asset.name, type, text };
}

// ========== 统一入口 ==========
// 返回：null（取消）| { error } | { name, type, text }
export async function pickAndExtractText() {
  try {
    if (Platform.OS === 'web') {
      const file = await pickFileWeb();
      if (!file) return null;
      const type = detectFileType(file.name);
      if (type === 'unknown') {
        return { error: `暂不支持 ${file.name}，请转成 PDF / Word / PPT / txt 后重试` };
      }
      if (type === 'doc' || type === 'ppt') {
        return { error: `${file.name} 是老版格式，请用 Office 另存为 docx / pptx 后再上传` };
      }
      let text = '';
      if (type === 'txt') {
        text = await file.text();
      } else if (type === 'docx' || type === 'pptx') {
        const buf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);
        text = type === 'docx' ? await extractDocxText(zip) : await extractPptxText(zip);
      } else if (type === 'pdf') {
        const buf = await file.arrayBuffer();
        text = await extractPdfText(buf);
      }
      text = (text || '').trim();
      if (!text) return { error: '未能从文件中提取到文字内容，文件可能是扫描图片版' };
      return { name: file.name, type, text };
    }
    return await pickAndParseNative();
  } catch (e) {
    return { error: `文件解析失败：${e.message || '未知错误'}` };
  }
}
