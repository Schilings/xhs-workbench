// ============================================================
// AI 模型调用层：多服务商（OpenAI 兼容接口）+ 场景函数
// 仅前端直连，无需后端。原生 APP 无 CORS 限制；
// Web 版请选择支持 CORS 的服务商（Kimi / 硅基流动）。
// ============================================================
import {
  parseBriefPrompt,
  styleProfilePrompt,
  generatePostPrompt,
  viralPostAnalysisPrompt,
} from './prompts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { aiCallBus } from './aiCallBus';

// ============ 服务商配置 ============
export const PROVIDERS = [
  {
    id: 'kimi',
    name: 'Kimi',
    desc: 'Web 预览版可直连 · 支持图文',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'kimi-k2.6',
    modelHint: 'kimi-k2.6（推理模型）',
    webCors: true,
    price: '推理模型 · 256K 上下文',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    desc: '性价比标杆 · Web/手机均可直连',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-v4-flash',
    modelHint: 'deepseek-v4-flash（V4）/ deepseek-chat（V3）/ deepseek-reasoner（R1）',
    webCors: true,
    price: '约 2~4 元/百万字',
  },
  {
    id: 'qwen',
    name: '通义千问',
    desc: '超便宜 · Web/手机均可直连',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-turbo',
    modelHint: 'qwen-turbo / qwen-plus / qwen-max',
    webCors: true,
    price: '约 0.3 元/百万字起',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    desc: '聚合平台 · 模型选择多',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
    modelHint: 'deepseek-ai/DeepSeek-V3 等（任意列表内模型）',
    webCors: true,
    price: '新用户送额度',
  },
  {
    id: 'custom',
    name: '自定义',
    desc: '任意 OpenAI 兼容服务',
    baseUrl: '',
    model: '',
    modelHint: '按服务商文档填写模型名',
    webCors: true,
    price: '视服务商而定',
  },
];

export function getProvider(id) {
  return PROVIDERS.find(p => p.id === id) || PROVIDERS[0];
}

// 判断模型是否支持视觉（图片输入）。用于 BF 多模态解析时决定是否送图。
export function supportsVision(model) {
  if (!model) return false;
  return /vl|vision|qwen2?\.?5?-vl|glm-4v|kimi-vl|gpt-4o|gpt-4-turbo|claude-|gemini|doubao-vision|step-1v|internvl|minicpm-v|qwen-vl/i.test(model);
}

// ============ AI 场景清单（Prompt 管理界面用） ============
export const PROMPT_SCENES = [
  {
    key: 'briefParse',
    name: 'BF 合作简报解析',
    desc: '把品牌方合作简报文本解析成结构化信息（品牌 / 产品 / 合作要求 / 卖点 / 违禁词）',
    vars: [
      { name: 'text', desc: 'BF 合作简报的完整原文' },
    ],
  },
  {
    key: 'styleProfile',
    name: '风格画像提炼',
    desc: '从博主多篇笔记中提炼排版与内容的风格共性',
    vars: [
      { name: 'samples', desc: '博主的历史笔记原文（已编号）' },
      { name: 'persona', desc: '博主定位描述（可能为空）' },
      { name: 'notes', desc: '你补充的风格方向（可能为空）' },
    ],
  },
  {
    key: 'postGenerate',
    name: '风格写作（生成文案）',
    desc: '按 人设 + 风格画像 + BF 合作信息 + 我的要求 生成小红书笔记',
    vars: [
      { name: 'persona', desc: '人设名称与简介' },
      { name: 'traits', desc: '风格画像（称呼 / 口头禅 / 排版 / 内容）' },
      { name: 'brief', desc: 'BF 合作信息（品牌 / 产品 / 要求 / 卖点）' },
      { name: 'myRequirements', desc: '你的额外要求' },
      { name: 'commonTags', desc: '常用话题词（#开头）' },
      { name: 'samples', desc: '参考案例原文（few-shot，可能为空）' },
      { name: 'bannedWords', desc: '违禁词库列表（已自动注入 system 规则，也可在 user 模板中引用）' },
    ],
  },
  {
    key: 'viralAnalysis',
    name: '爆文分析',
    desc: '分析一篇笔记为什么能火，并给出可执行的改进建议',
    vars: [
      { name: 'title', desc: '笔记标题' },
      { name: 'content', desc: '笔记正文' },
      { name: 'stats', desc: '数据表现（点赞 / 收藏）' },
    ],
  },
];

// 应用用户自定义 Prompt：{{变量名}} 会被替换为实际内容
// custom 为空或字段为空时回落到系统默认
export function applyCustomPrompt(custom, def, vars) {
  if (!custom) return def;
  const fill = (tpl) => {
    if (!tpl || !String(tpl).trim()) return '';
    return String(tpl).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => {
      const v = vars && vars[k];
      return v === undefined || v === null ? m : String(v);
    });
  };
  return {
    system: custom.system && String(custom.system).trim() ? fill(custom.system) : def.system,
    user: custom.user && String(custom.user).trim() ? fill(custom.user) : def.user,
  };
}

// ============ AI 调用日志（调试：查看完整输入输出，验证确实是 AI 的回复） ============
// 持久化到 AsyncStorage，刷新/重进 App 后仍可查看全部历史请求
const MAX_AI_LOG = 100;                    // 内存 + 存储最多保留 100 条
const AI_HISTORY_KEY = 'xhs_ai_history_v1';
let aiCallLog = [];
let saveTimer = null;

function persistAILog() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { AsyncStorage.setItem(AI_HISTORY_KEY, JSON.stringify(aiCallLog)); } catch (e) {}
  }, 400);
}

// App 启动时调用：把历史请求从磁盘加载进内存
export async function loadAICallHistory() {
  try {
    const raw = await AsyncStorage.getItem(AI_HISTORY_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) aiCallLog = list.slice(0, MAX_AI_LOG);
    }
  } catch (e) {}
  return getAICallLogs();
}

export function recordAICall(entry) {
  aiCallLog.unshift(entry);
  if (aiCallLog.length > MAX_AI_LOG) aiCallLog.length = MAX_AI_LOG;
  persistAILog();
}

export function getAICallLogs() {
  return aiCallLog.map(e => ({ ...e, messages: (e.messages || []).map(m => ({ ...m })) }));
}

export function clearAICallLogs() {
  aiCallLog = [];
  if (saveTimer) clearTimeout(saveTimer);
  try { AsyncStorage.removeItem(AI_HISTORY_KEY); } catch (e) {}
}

// ============ 统一调用 ============
// 返回 { ok, data } 或 { ok:false, error }（error 含分类与中文提示）
// 每次调用都会记录完整输入（messages/prompt）与输出（原始回复/错误），供「AI 调用详情」查看
// Web 端自动使用流式请求（stream:true），避免长文本生成时浏览器连接超时
export async function chatCompletion({ baseUrl, apiKey, model, messages, temperature = 0.7, maxTokens = 16000, timeoutMs = 600000, scene = '', onStream }) {
  const startedAt = Date.now();
  let lastText = '';
  const finish = (result) => {
    try {
      recordAICall({
        id: `${startedAt}-${Math.random().toString(36).slice(2, 6)}`,
        time: new Date().toISOString(),
        scene: scene || '通用对话',
        baseUrl: baseUrl || '',
        model: model || '',
        messages: Array.isArray(messages)
          ? messages.map(m => ({
              role: (m && m.role) || 'user',
              content: Array.isArray(m && m.content)
                ? (m.content.filter(p => p && p.type === 'text').map(p => p.text || '').join('') || '[图片内容]')
                : String((m && m.content) || ''),
            }))
          : [],
        ok: !!result.ok,
        error: result.ok ? null : (result.error || { type: 'unknown', message: '未知错误' }),
        raw: result.ok ? result.data : (lastText || null),
        elapsed: Date.now() - startedAt,
      });
    } catch (e) {}
    return result;
  };

  if (!baseUrl || !apiKey || !model) {
    return finish({ ok: false, error: { type: 'config', message: '请先在「AI 中心」中填写 API 地址、密钥和模型名' } });
  }
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  // kimi-k2.x 等推理模型只允许 temperature=1，其他值会报 400
  const temp = /kimi-k2/i.test(model) ? 1 : temperature;
  // 推理模型（deepseek-reasoner / kimi-k2 / v4-flash / o1 / o3 等）先输出 reasoning_content 再输出 content
  // 需要更高的 max_tokens 和更长的超时，否则推理过程耗尽 token，content 始终为 null
  const isReasoning = /reasoner|r1|kimi-k2|v4-flash|o1|o3|thinking/i.test(model);
  const finalMaxTokens = isReasoning ? Math.max(maxTokens, 32000) : maxTokens;
  const finalTimeout = isReasoning ? Math.max(timeoutMs, 900000) : timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), finalTimeout);
  // Web 端使用流式请求，避免长文本生成时浏览器连接超时断开
  const canStream = typeof ReadableStream !== 'undefined';

  try {
    // max_tokens 自动降级：不同服务商/模型的输出上限不同（如 8192 / 16384），
    // 请求值超过上限会直接返回 400。此时从错误信息中提取实际上限重试；
    // 提取不到就依次降为 8192 → 不传该参数（用服务商默认值）
    let mt = finalMaxTokens;
    let res = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const bodyObj = { model, messages, temperature: temp, stream: canStream };
      if (mt) bodyObj.max_tokens = mt;
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(bodyObj),
        signal: controller.signal,
      });
      if (res.ok) break;

      lastText = await res.text();
      let json = null;
      try { json = JSON.parse(lastText); } catch (e) {}
      const errMsg = (json && json.error && json.error.message) || lastText.slice(0, 300);

      // max_tokens 超限 → 降级重试
      const overLimit = res.status === 400 && /max_tokens|max.?tokens|token[\s\S]{0,30}(limit|large|exceed)|less than or equal|不得超过|最大/i.test(errMsg);
      if (overLimit && attempt < 2) {
        const m = errMsg.match(/(\d{3,6})/); // 错误信息里通常带上限值，如 "must be less than or equal to 8192"
        if (m && parseInt(m[1], 10) < mt) {
          mt = Math.max(1024, parseInt(m[1], 10));
        } else if (attempt === 0) {
          mt = 8192;
        } else {
          mt = null; // 最后一次不传 max_tokens，用服务商默认
        }
        continue;
      }

      if (res.status === 401 || res.status === 403 || /invalid.*key|auth/i.test(json && json.error && json.error.message || '')) {
        return finish({ ok: false, error: { type: 'auth', message: 'API Key 无效或没有权限，请检查设置' } });
      }
      if (res.status === 402 || /quota|balance|insufficient|credit/i.test(json && json.error && json.error.message || '')) {
        return finish({ ok: false, error: { type: 'quota', message: '账户余额不足或额度已用完，请到服务商平台充值' } });
      }
      if (res.status === 429 || /rate.?limit/i.test(json && json.error && json.error.message || '')) {
        return finish({ ok: false, error: { type: 'rate', message: '请求过于频繁，请稍后再试' } });
      }
      if (/model.*not.*exist|model_not_found/i.test(json && json.error && json.error.message || '')) {
        return finish({ ok: false, error: { type: 'model', message: `模型不存在：${model}，请在 AI 中心修改模型名` } });
      }
      const msg = json && json.error && json.error.message ? json.error.message : `HTTP ${res.status}`;
      return finish({ ok: false, error: { type: 'api', message: `服务商返回错误：${msg}` } });
    }

    // ===== 流式响应：逐块读取，实时回调 onStream，最后完整解析 =====
    if (canStream && res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let rawText = '';
      let fullContent = '';
      let reasoningContent = '';
      let finishReason = null;
      let streamError = null; // 流式错误，设置后跳出循环
      let lineBuffer = ''; // SSE 可能跨 chunk，用缓冲拼接完整行

      // 辅助：解析一行 SSE data，提取 delta 并回调 onStream
      const processLine = (line) => {
        if (streamError) return;
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) return;
        const data = trimmed.slice(5).trim();
        if (data === '[DONE]') return;
        try {
          const chunk = JSON.parse(data);
          const choices = chunk.choices || [];
          if (choices[0] && choices[0].delta) {
            const delta = choices[0].delta;
            if (delta.content) {
              fullContent += delta.content;
              if (typeof onStream === 'function') onStream(delta.content, false);
            }
            if (delta.reasoning_content) {
              reasoningContent += delta.reasoning_content;
              if (typeof onStream === 'function') onStream(delta.reasoning_content, true);
            }
          }
          if (choices[0] && choices[0].finish_reason) {
            finishReason = choices[0].finish_reason;
          }
          if (chunk.error) {
            const errMsg = chunk.error.message || JSON.stringify(chunk.error);
            streamError = { type: 'api', message: '服务商流式错误：' + errMsg };
          }
        } catch (e) {}
      };

      // 逐块读取：保持连接活跃 + 实时回调
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunkStr = decoder.decode(value, { stream: true });
        rawText += chunkStr;
        // 按 \n 拆行，最后一段可能不完整，留到下次
        lineBuffer += chunkStr;
        const lines = lineBuffer.split('\n');
        lineBuffer = lines.pop() || ''; // 最后一段可能不完整
        for (const line of lines) processLine(line);
        if (streamError) break;
      }
      // flush decoder + 处理最后残留行
      const tail = decoder.decode();
      if (tail) { rawText += tail; lineBuffer += tail; }
      if (!streamError && lineBuffer.trim()) processLine(lineBuffer);

      // 流式错误优先返回
      if (streamError) {
        lastText = rawText;
        return finish({ ok: false, error: streamError });
      }

      if (fullContent) {
        lastText = fullContent;
        return finish({ ok: true, data: fullContent });
      }

      // content 为空但有 reasoning_content —— 推理过程耗尽了 token
      if (reasoningContent) {
        lastText = reasoningContent;
        if (finishReason === 'length') {
          return finish({ ok: false, error: { type: 'api', message: '模型推理过程过长，耗尽了 token 限额（本次 max_tokens=' + (mt || '服务商默认') + '），未输出实际内容。建议：① 换用非推理模型（如 deepseek-chat）② 或减少输入内容后重试' } });
        }
        // finish_reason 为 stop 但没有 content，尝试从 reasoning_content 中提取 JSON
        const extracted = extractJSON(reasoningContent);
        if (extracted) {
          return finish({ ok: true, data: typeof extracted === 'string' ? extracted : JSON.stringify(extracted) });
        }
        return finish({ ok: false, error: { type: 'api', message: '模型只返回了推理过程（' + reasoningContent.length + ' 字），未输出实际内容。finish_reason: ' + (finishReason || 'unknown') + '。建议重试或换用非推理模型' } });
      }

      // 尝试 2：SSE 没拿到内容，可能是普通 JSON 响应（有些代理/服务商不支持流式但返回 200）
      lastText = rawText;
      try {
        const json = JSON.parse(rawText);
        const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
        if (content) {
          return finish({ ok: true, data: content });
        }
        // JSON 但没有 content
        if (json.error) {
          return finish({ ok: false, error: { type: 'api', message: `服务商返回错误：${json.error.message || JSON.stringify(json.error)}` } });
        }
      } catch (e) {}

      // 两种解析都失败
      const preview = rawText.slice(0, 300);
      return finish({ ok: false, error: { type: 'api', message: `模型未返回有效内容。原始响应前 300 字：${preview}` } });
    }

    // ===== 非流式响应（原生 APP 兜底） =====
    lastText = await res.text();
    let json = null;
    try { json = JSON.parse(lastText); } catch (e) {}

    const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!content) {
      return finish({ ok: false, error: { type: 'api', message: '模型未返回有效内容' } });
    }
    return finish({ ok: true, data: content });
  } catch (e) {
    if (e && e.name === 'AbortError') {
      return finish({ ok: false, error: { type: 'timeout', message: '请求超时，请检查网络或稍后重试' } });
    }
    const errMsg = String((e && e.message) || e);
    const isCors = /CORS|cross-origin|Access-Control/i.test(errMsg);
    const isNetwork = /Failed to fetch|Network request failed|load failed/i.test(errMsg);

    if (isCors) {
      return finish({ ok: false, error: { type: 'cors', message: '跨域受限：Web 预览版请换用支持直连的服务商（Kimi 或硅基流动），或安装手机原生 APP 使用任意服务商' } });
    }
    if (isNetwork) {
      return finish({ ok: false, error: { type: 'network', message: '网络连接失败，可能原因：\n① 生成内容较长导致超时，请重试\n② 当前服务商可能不支持 Web 直连，请换用 Kimi 或硅基流动\n③ 网络不稳定，请检查网络后重试' } });
    }
    return finish({ ok: false, error: { type: 'network', message: `网络错误：${errMsg}` } });
  } finally {
    clearTimeout(timer);
  }
}

// 从模型输出中稳健提取 JSON（容忍 markdown 代码块/前后杂文/推理过程）
export function extractJSON(text) {
  if (!text) return null;
  let s = text.trim();
  // 1. 去掉推理模型的 <think>...</think> 标签（kimi-k2 / deepseek-r 等推理模型会输出思考过程）
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // 2. 去掉 <think> 无闭合标签的情况（有些模型只开头不闭合）
  s = s.replace(/<think>[\s\S]*/i, (m) => {
    // 如果里面有 JSON 就保留 think 后面的部分，否则全删
    const after = m.replace(/<think>/i, '');
    return /\{[\s\S]*\}/.test(after) ? after : '';
  }).trim();
  // 3. 提取 markdown 代码块中的内容
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const target = fenced ? fenced[1].trim() : s;
  // 4. 尝试直接解析
  try { return JSON.parse(target); } catch (e) {}
  // 5. 抓取最后一个 { ... }（贪婪匹配最后一个完整 JSON 对象，避免被思考文字干扰）
  const objMatch = target.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try { return JSON.parse(objMatch[0]); } catch (e) {
      // 6. 尝试修复常见 JSON 格式问题：尾逗号、单引号
      try {
        const fixed = objMatch[0]
          .replace(/,\s*([}\]])/g, '$1')  // 去掉尾逗号
          .replace(/'/g, '"');              // 单引号转双引号
        return JSON.parse(fixed);
      } catch (e2) {}
    }
  }
  // 7. 抓取数组
  const arrMatch = target.match(/\[[\s\S]*\]/);
  if (arrMatch) {
    try { return JSON.parse(arrMatch[0]); } catch (e) {
      try {
        const fixed = arrMatch[0].replace(/,\s*([}\]])/g, '$1').replace(/'/g, '"');
        return JSON.parse(fixed);
      } catch (e2) {}
    }
  }
  return null;
}

function errorResult(err, fallback) {
  return { ok: false, error: err, fallback };
}

// 运行一次带 JSON 输出的对话，返回 { ok, data }（data 为解析后的对象）
// settings.maxTokens / settings.timeoutMs 为用户在「AI 中心 - 高级参数」里的配置，优先于场景默认值
async function askJSON(settings, { system, user, temperature = 0.4, maxTokens = 4000, scene = '', onStream }) {
  const provider = getProvider(settings.provider);
  const baseUrl = settings.baseUrl || provider.baseUrl;
  const model = settings.model || provider.model;
  const userMaxTokens = parseInt(settings.maxTokens, 10);
  const userTimeout = parseInt(settings.timeoutMs, 10);
  // 全局悬窗：开始一次 AI 调用
  aiCallBus.startCall(scene);
  const wrappedOnStream = (delta, isReasoning) => {
    if (typeof onStream === 'function') onStream(delta, isReasoning);
    if (delta) aiCallBus.appendStream(scene, delta, isReasoning);
  };
  try {
    const res = await chatCompletion({
      baseUrl,
      apiKey: settings.apiKey,
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature,
      maxTokens: userMaxTokens > 0 ? userMaxTokens : maxTokens,
      timeoutMs: userTimeout > 0 ? userTimeout : undefined,
      scene,
      onStream: wrappedOnStream,
    });
    if (!res.ok) {
      const msg = res.error && (res.error.message || res.error.type) ? (res.error.message || res.error.type) : '调用失败';
      aiCallBus.setError(msg);
      aiCallBus.endCall();
      return res;
    }
    aiCallBus.endCall();
    const parsed = extractJSON(res.data);
    if (!parsed) {
      const preview = String(res.data || '').slice(0, 200);
      aiCallBus.setError('模型返回内容无法解析为 JSON，请重试');
      return { ok: false, error: { type: 'parse', message: `模型返回内容无法解析为 JSON，请重试。模型回复前 200 字：${preview}` }, raw: res.data };
    }
    return { ok: true, data: parsed };
  } catch (e) {
    aiCallBus.setError((e && e.message) || String(e));
    aiCallBus.endCall();
    throw e;
  }
}

// ============ 结果规范化（AI 路径与免 Key 兜底共用） ============
// 把模型返回的原始对象整理成 App 统一结构
export function normalizeBrief(d) {
  return {
    brand: String(d.brand || '').trim(),
    product: String(d.product || '').trim(),
    requirements: Array.isArray(d.requirements) ? d.requirements.map(String).filter(Boolean).slice(0, 15) : [],
    sellingPoints: Array.isArray(d.sellingPoints) ? d.sellingPoints.map(String).filter(Boolean).slice(0, 8) : [],
    targetAudience: String(d.targetAudience || '').trim(),
    forbidden: Array.isArray(d.forbidden) ? d.forbidden.map(String).filter(Boolean).slice(0, 8) : [],
  };
}

export function normalizePost(d) {
  const titles = Array.isArray(d.titles) ? d.titles.map(String).slice(0, 3) : [];
  const tags = Array.isArray(d.tags) ? d.tags.map(String) : [];
  const content = String(d.content || '');
  const cover = String(d.cover || '');
  const images = String(d.images || '');
  const fullText = [
    '【标题建议】',
    ...titles,
    '',
    '【封面建议】',
    cover,
    '',
    '【图片建议】',
    images,
    '',
    '【正文】',
    content,
    '',
    '【话题词】',
    tags.join(' '),
  ].join('\n');
  return { titles, cover, images, content, tags, fullText };
}

// ============ 场景 1：BF 文档解析（多模态：文字 + 图片） ============
// payload: { text, images }；images 为 base64 dataURL 数组（来自 PDF 页面截图 / 内嵌图 / 直接上传图片）
// customPrompts: 用户自定义 Prompt（可空）
// 返回：{ ok, data:{...normalizeBrief, raw}, visionNote } 或 { ok:false, error }
export async function parseBriefByAI(settings, payload, customPrompts, onStream) {
  const text = (payload && payload.text) || '';
  const images = (payload && payload.images) || [];
  const provider = getProvider(settings.provider);
  const model = settings.model || provider.model;
  const vision = supportsVision(model);

  const def = parseBriefPrompt(text);
  const { system, user } = applyCustomPrompt(customPrompts && customPrompts.briefParse, def, def.vars);

  // 构建 user 内容：有图且模型支持视觉 → 多模态；否则仅文字（并在 visionNote 说明降级）
  let userContent;
  let visionNote = '';
  if (images.length && vision) {
    userContent = [
      {
        type: 'text',
        text: text
          ? user
          : '请解析这份品牌方合作简报（下方含图片），完整提取图片与文字里的信息，整理成结构化 BF：品牌、产品、合作要求、卖点、违禁词。',
      },
      ...images.map(src => ({ type: 'image_url', image_url: { url: src } })),
    ];
  } else {
    userContent = user;
    if (images.length && !vision) {
      visionNote = `（当前模型「${model}」不支持图片识别，已仅用文字解析 BF；如需 AI 读取图片，请在「AI 中心」把模型改为支持视觉的，如 通义千问 qwen-vl-max / Kimi-VL / 硅基流动 Qwen2.5-VL）`;
    }
  }

  const res = await askJSON(settings, { system, user: userContent, temperature: 0.2, maxTokens: 4000, scene: 'BF 合作简报解析', onStream });
  if (!res.ok) return res;
  return { ok: true, data: { ...normalizeBrief(res.data), raw: text }, visionNote };
}

// ============ 场景 2：风格画像提炼 ============
// samples: [{text, date}]；customPrompts: 用户自定义 Prompt（可空）
export async function analyzeStyleSetByAI(settings, samples, persona, notes, customPrompts, onStream) {
  const def = styleProfilePrompt(samples, persona, notes);
  const { system, user } = applyCustomPrompt(customPrompts && customPrompts.styleProfile, def, def.vars);
  const res = await askJSON(settings, { system, user, temperature: 0.3, maxTokens: 6000, scene: '风格画像提炼', onStream });
  if (!res.ok) return res;
  const d = res.data || {};
  return {
    ok: true,
    data: {
      greeting: Array.isArray(d.greeting) ? d.greeting.map(String) : [],
      toneWords: Array.isArray(d.toneWords) ? d.toneWords.map(String) : [],
      openingHabits: Array.isArray(d.openingHabits) ? d.openingHabits.map(String) : [],
      closingHabits: Array.isArray(d.closingHabits) ? d.closingHabits.map(String) : [],
      contentTypes: Array.isArray(d.contentTypes) ? d.contentTypes.map(String) : [],
      topics: Array.isArray(d.topics) ? d.topics.map(String) : [],
      expression: Array.isArray(d.expression) ? d.expression.map(String) : [],
      topTags: Array.isArray(d.topTags) ? d.topTags.map(String).filter(Boolean).slice(0, 8) : [],
      layout: typeof d.layout === 'string' ? d.layout : '',
      contentSummary: typeof d.contentSummary === 'string' ? d.contentSummary : '',
      layoutSummary: typeof d.layoutSummary === 'string' ? d.layoutSummary : '',
      styleDescription: typeof d.styleDescription === 'string' ? d.styleDescription : '',
    },
  };
}

// ============ 场景 3：风格写作 ============
export async function generatePostByAI(settings, { persona, setTraits, brief, myRequirements, commonTags, samples, bannedWords }, customPrompts, onStream) {
  const def = generatePostPrompt({ persona, setTraits, brief, myRequirements, commonTags, samples, bannedWords });
  const { system, user } = applyCustomPrompt(customPrompts && customPrompts.postGenerate, def, def.vars);
  const res = await askJSON(settings, { system, user, temperature: 0.9, maxTokens: 8000, scene: '风格写作（生成文案）', onStream });
  if (!res.ok) return res;
  return { ok: true, data: normalizePost(res.data) };
}

// ============ 场景 4：爆文分析 ============
// 返回结构与本地 analyzeViralPost 一致（score/grade/analysis/tips），额外带 source:'ai'
export async function analyzeViralPostByAI(settings, { title, content, stats }, customPrompts, onStream) {
  const def = viralPostAnalysisPrompt(title, content, stats);
  const { system, user } = applyCustomPrompt(customPrompts && customPrompts.viralAnalysis, def, def.vars);
  const res = await askJSON(settings, { system, user, temperature: 0.4, maxTokens: 4000, scene: '爆文分析', onStream });
  if (!res.ok) return res;
  const d = res.data || {};
  const score = Math.min(99, Math.max(0, parseInt(d.score, 10) || 60));
  return {
    ok: true,
    data: {
      score,
      grade: String(d.grade || (score >= 85 ? '🔥 爆文潜力股' : '优质笔记')),
      analysis: Array.isArray(d.analysis) ? d.analysis.map(String).filter(Boolean).slice(0, 6) : [],
      tips: Array.isArray(d.tips) ? d.tips.map(String).filter(Boolean).slice(0, 6) : [],
      source: 'ai',
    },
  };
}

// ============ 测试连接 ============
export async function testConnection(settings) {
  const res = await chatCompletion({
    baseUrl: settings.baseUrl || getProvider(settings.provider).baseUrl,
    apiKey: settings.apiKey,
    model: settings.model || getProvider(settings.provider).model,
    messages: [
      { role: 'system', content: '你是一个连接测试助手。' },
      { role: 'user', content: '请只回复两个字：正常' },
    ],
    temperature: 0,
    maxTokens: 1500,
    timeoutMs: 40000,
    scene: '连接测试（AI 自检）',
  });
  if (!res.ok) return res;
  return { ok: true, data: res.data };
}
