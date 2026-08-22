// ============================================================
// 数据备份工具：按模块导出/导入（zip 或 JSON）
//  - Web 端：导出 zip 文件下载；导入支持 zip 与旧版 .json
//  - 原生端：fallback 到 JSON 文本分享（未引入 expo-sharing 前）
// 图片以 base64 dataURL 存在案例对象内，zip 中随 JSON 一起备份
// ============================================================
import { Platform } from 'react-native';
import JSZip from 'jszip';

// 备份格式版本
export const BACKUP_FORMAT = 2;
const APP_TAG = 'xhs-workbench';

// 可备份模块定义：key = db 字段（或组合），label = 用户可见名，desc = 说明
// group: 'account'（按账号独立）/ 'global'（全局共享）/ 'config'（配置类）
export const BACKUP_MODULES = [
  { key: 'accountNames', label: '账号列表', desc: '账号 A/B 名称与当前账号', group: 'config', data: db => db.accountNames, set: (v, merged) => { merged.accountNames = v; } },
  { key: 'cases', label: '合作案例库', desc: '笔记链接、截图图片、AI 分析（图片以 base64 含在备份中）', group: 'global', data: db => db.cases, set: (v, merged) => { merged.cases = Array.isArray(v) ? v : []; } },
  { key: 'personas', label: '人设', desc: '博主定位（多账号/模仿对象）', group: 'global', data: db => db.personas, set: (v, merged) => { merged.personas = Array.isArray(v) ? v : []; } },
  { key: 'styleSets', label: '风格合集', desc: '各人设下的笔记集合与风格提炼', group: 'global', data: db => db.styleSets, set: (v, merged) => { merged.styleSets = Array.isArray(v) ? v : []; } },
  { key: 'styleProfile', label: '风格画像（旧版）', desc: '历史风格画像数据（迁移用）', group: 'global', data: db => db.styleProfile, set: (v, merged) => { merged.styleProfile = v || {}; } },
  { key: 'rebates', label: '返点记录', desc: '各账号的平台合作返点', group: 'account', data: db => db.rebates, set: (v, merged) => { merged.rebates = v || {}; } },
  { key: 'underwater', label: '水下合作', desc: '各账号的水下合作金额与结款状态', group: 'account', data: db => db.underwater, set: (v, merged) => { merged.underwater = v || {}; } },
  { key: 'schedules', label: '档期 DDL', desc: '各账号的档期任务（含 DDL 与提醒开关）', group: 'account', data: db => db.schedules, set: (v, merged) => { merged.schedules = v || {}; } },
  { key: 'blacklist', label: '避雷品牌', desc: '黑名单品牌列表', group: 'global', data: db => db.blacklist, set: (v, merged) => { merged.blacklist = Array.isArray(v) ? v : []; } },
  { key: 'briefs', label: 'BF 合作简报', desc: '简报原文与解析出的合作要求', group: 'global', data: db => db.briefs, set: (v, merged) => { merged.briefs = Array.isArray(v) ? v : []; } },
  { key: 'postHistory', label: '生成文案历史', desc: 'AI/本地生成的文案记录', group: 'global', data: db => db.postHistory, set: (v, merged) => { merged.postHistory = Array.isArray(v) ? v : []; } },
  { key: 'bannedWords', label: '违禁词库', desc: '自定义违禁词（内置高危词库自动合并生效，无需备份）', group: 'global', data: db => db.bannedWords, set: (v, merged) => { merged.bannedWords = Array.isArray(v) ? v : []; } },
  { key: 'commonTags', label: '常用话题词', desc: '写作时默认附加的话题词', group: 'global', data: db => db.commonTags, set: (v, merged) => { merged.commonTags = Array.isArray(v) ? v : []; } },
  { key: 'profileLinks', label: '笔记链接', desc: '用户笔记链接列表（风格分析用）', group: 'global', data: db => db.profileLinks, set: (v, merged) => { merged.profileLinks = Array.isArray(v) ? v : []; } },
  { key: 'aiConfig', label: 'AI 配置', desc: 'AI 开关、多套 API Key/模型、Prompt 模板', group: 'config', data: db => ({
    aiSettings: db.aiSettings,
    aiProfiles: db.aiProfiles,
    activeProfileId: db.activeProfileId,
    aiPrompts: db.aiPrompts || {},
  }), set: (v, merged) => {
    if (v.aiSettings) merged.aiSettings = v.aiSettings;
    if (v.aiProfiles) merged.aiProfiles = v.aiProfiles;
    if (v.activeProfileId) merged.activeProfileId = v.activeProfileId;
    if (v.aiPrompts) merged.aiPrompts = v.aiPrompts;
  } },
];

// 全选默认模块集合
export const ALL_MODULE_KEYS = BACKUP_MODULES.map(m => m.key);

/**
 * 导出备份
 * @param {object} db      当前数据
 * @param {string[]} keys  选中的模块 key
 * @returns {Promise<{ok:boolean, reason?:string, fileName?:string}>}
 * Web 端下载 zip；原生端返回 base64/JSON 供调用方处理（SettingsScreen 降级为分享 JSON）
 */
export async function exportBackup(db, keys) {
  const selected = BACKUP_MODULES.filter(m => keys.includes(m.key));
  if (selected.length === 0) return { ok: false, reason: 'no-module' };

  // ===== Web 端：导出 zip 文件 =====
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      const zip = new JSZip();
      const manifest = {
        app: APP_TAG,
        format: BACKUP_FORMAT,
        exportedAt: new Date().toISOString(),
        modules: selected.map(m => m.key),
      };
      zip.file('manifest.json', JSON.stringify(manifest, null, 2));
      selected.forEach(m => {
        zip.file(`data/${m.key}.json`, JSON.stringify(m.data(db) ?? null, null, 2));
      });
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `xhs-workbench-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'error', error: String(e) };
    }
  }

  // ===== 原生端：先按所选模块生成 JSON 文本，返回给调用方决定分享方式 =====
  try {
    const obj = {};
    selected.forEach(m => { obj[m.key] = m.data(db) ?? null; });
    const payload = {
      app: APP_TAG,
      format: BACKUP_FORMAT,
      exportedAt: new Date().toISOString(),
      modules: selected.map(m => m.key),
      data: obj,
    };
    // 体积不大时直接给文本；有 base64 图片时文本会很大，用 base64 zip 走文件
    const json = JSON.stringify(payload, null, 2);
    if (json.length > 800 * 1024) {
      // 大备份：生成 zip base64 写入应用缓存目录，返回文件 URI 供分享
      const FileSystem = require('expo-file-system/legacy');
      const zip = new JSZip();
      zip.file('manifest.json', JSON.stringify({
        app: APP_TAG, format: BACKUP_FORMAT, exportedAt: payload.exportedAt, modules: payload.modules,
      }, null, 2));
      Object.keys(payload.data).forEach(k => zip.file(`data/${k}.json`, JSON.stringify(payload.data[k], null, 2)));
      const base64 = await zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
      const uri = `${FileSystem.cacheDirectory}xhs-workbench-backup-${Date.now()}.zip`;
      await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
      return { ok: true, zipUri: uri, size: json.length };
    }
    return { ok: true, text: json, size: json.length };
  } catch (e) {
    return { ok: false, reason: 'error', error: String(e) };
  }
}

/**
 * 解析备份（zip 或旧版 json 文本）
 * @param {ArrayBuffer|string} source
 * @param {string} type 'zip' | 'json'
 * @returns {Promise<{ok:boolean, data?:object, reason?:string}>} data 为可直接 importData 的对象
 */
export async function parseBackup(source, type) {
  try {
    if (type === 'zip') {
      const zip = await JSZip.loadAsync(source);
      const manifestFile = zip.file('manifest.json');
      if (!manifestFile) return { ok: false, reason: 'bad-zip' };
      const manifest = JSON.parse(await manifestFile.async('text'));
      const data = {};
      if (manifest.modules && Array.isArray(manifest.modules)) {
        for (const key of manifest.modules) {
          const f = zip.file(`data/${key}.json`);
          if (f) {
            try { data[key] = JSON.parse(await f.async('text')); } catch (e) { /* 跳过损坏模块 */ }
          }
        }
      }
      return { ok: true, data };
    }
    // json：兼容旧版整库导出
    const parsed = JSON.parse(String(source));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'bad-json' };
    if (parsed.data && parsed.format) return { ok: true, data: parsed.data }; // 新版模块化 json
    return { ok: true, data: parsed }; // 旧版整库
  } catch (e) {
    return { ok: false, reason: 'error', error: String(e) };
  }
}
