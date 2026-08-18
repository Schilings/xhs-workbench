// AI分析模块：爆文分析、风格模仿写作、违禁词检查
// 注意：本地规则引擎，无需外部API即可运行

import { mergeBannedWords } from '../data/builtinBannedWords';

// ========== 违禁词检查 ==========

export function checkBannedWords(text, customBannedWords) {
  // 内置《高危词表》+ 平台通用违禁词 + 用户自定义词，全部合并去重生效
  const all = mergeBannedWords([
    ...(customBannedWords || []),
    // 补充常见平台违禁词
    '加微信', '加V', 'V信', '威❤', '扫码', '淘宝', '天猫', '拼多多', '京东',
    '公众号', '抖音号', '快手号', '引流', '私聊', '私信我', '点击链接', '复制链接',
    '全款', '返现', '现金红包', '立减', '秒杀', '清仓', '亏本', '跳楼价', '赔本',
    '致癌', '致死', '毒', '害人', '副作用极大', '绝对安全', '保证有效', '特效',
  ]);

  const banned = [...new Set(all.map(w => w.trim()).filter(w => w))];
  const found = [];
  const lower = text || '';
  for (const w of banned) {
    if (lower.includes(w)) {
      found.push(w);
    }
  }
  return found;
}

export function suggestReplacement(word) {
  const map = {
    '最好': '很不错', '最强': '很能打', '第一': '头部', '顶级': '出色',
    '国家级': '大牌', '世界级': '国际范儿', '全网最低': '性价比高',
    '销量第一': '卖得很好', '绝无仅有': '很难得', '独一无二': '很特别',
    '百分百': '基本', '100%': '九成', '万能': '很全能', '永久': '长期',
    '彻底': '基本', '根治': '缓解', '包治': '改善', '立竿见影': '很快就感觉到',
    '绝对': '基本', '速效': '见效快', '特效': '效果不错', '纯天然': '成分简单',
    '加微信': '看主页', '扫码': '查看商品卡', '私信我': '评论区聊聊',
  };
  return map[word] || '（替换为更合规的说法）';
}

// ========== 爆文分析 ==========

export function analyzeViralPost(title, content, stats) {
  const analysis = [];
  let score = 60;
  const tips = [];

  // 标题分析
  if (title) {
    const hookWords = ['绝了', '救命', '真的会谢', '天花板', '后悔', '秘密', '宝藏', '逆袭', '亲测', '实测', '踩雷', '避雷', '新手', '保姆级', '手把手', '一看就会', '快码住', '不允许还有人不知道', '含泪分享', '蹲', '火了', '爆火'];
    const hit = hookWords.filter(w => title.includes(w));
    if (hit.length > 0) {
      score += 15;
      analysis.push(`✅ 标题包含爆款钩子词：${hit.join('、')}`);
    } else {
      tips.push('标题可加入"绝了/亲测/保姆级/踩雷"等钩子词提升点击');
    }
    if (title.length >= 10 && title.length <= 25) {
      score += 5;
      analysis.push('✅ 标题长度适中（10-25字），符合平台推荐区间');
    } else {
      tips.push('标题建议控制在10-25字，太短缺信息量，太长会被截断');
    }
    if (/[\d.]+%|\d+个|\d+年|\d+天|\d+元/.test(title)) {
      score += 5;
      analysis.push('✅ 标题含数字，增强具体感与可信度');
    }
    if (/[?!！？]/.test(title)) {
      score += 5;
      analysis.push('✅ 标题带情绪符号（？！），更有冲击力');
    }
  }

  // 正文分析
  if (content) {
    const len = content.length;
    if (len >= 300 && len <= 800) {
      score += 10;
      analysis.push(`✅ 正文字数 ${len} 字，处于黄金区间（300-800字）`);
    } else if (len < 300) {
      tips.push('正文偏短，建议补充使用感受或场景描述到300字以上');
    } else if (len > 1000) {
      tips.push('正文偏长，小红书用户耐心有限，建议精简到800字内');
    }

    const emojiCount = (content.match(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}]/gu) || []).length;
    if (emojiCount >= 5 && emojiCount <= 20) {
      score += 8;
      analysis.push(`✅ emoji使用 ${emojiCount} 个，间隔得当增强可读性`);
    } else if (emojiCount > 20) {
      tips.push('emoji过多会显杂乱，建议控制在20个以内');
    } else if (emojiCount < 3) {
      tips.push('可适当加入emoji，让排版更有呼吸感');
    }

    const paragraphs = content.split('\n').filter(p => p.trim()).length;
    if (paragraphs >= 3 && paragraphs <= 8) {
      score += 7;
      analysis.push(`✅ 正文分 ${paragraphs} 段，段落清晰易读`);
    } else {
      tips.push('建议分成3-8个短段落，用换行留白');
    }

    const hashtags = content.match(/#[^#\s]+/g) || [];
    if (hashtags.length >= 3 && hashtags.length <= 8) {
      score += 5;
      analysis.push(`✅ 含 ${hashtags.length} 个话题标签，覆盖精准流量`);
    } else if (hashtags.length < 3) {
      tips.push('话题标签建议3-8个，叠加流量词+垂直词');
    } else {
      tips.push('标签过多会稀释权重，建议精简到8个内');
    }

    if (/踩雷|避雷|不要买|后悔/.test(content)) {
      score += 8;
      analysis.push('✅ 含"踩雷/避雷"反向种草表达，真实感强易引发共鸣');
    }
    if (/实测|亲测|用了\d+天|打卡/.test(content)) {
      score += 5;
      analysis.push('✅ 有实测/打卡痕迹，可信度高');
    }
    if (/姐妹|宝子|集美|家人们/.test(content)) {
      score += 5;
      analysis.push('✅ 有亲切称呼（姐妹/宝子），拉近距离');
    }
    if (/不吹不黑|实话实说|纯分享/.test(content)) {
      score += 5;
      analysis.push('✅ 有"不吹不黑/纯分享"声明，更显真诚');
    }
  }

  // 数据表现分析
  if (stats) {
    const likes = parseInt((stats.likes || '0').replace(/\D/g, '')) || 0;
    const saves = parseInt((stats.saves || '0').replace(/\D/g, '')) || 0;
    const ratio = likes > 0 ? (saves / likes * 100).toFixed(0) : 0;
    if (ratio > 15) {
      score += 8;
      analysis.push(`✅ 收藏/点赞比 ${ratio}%，收藏率高，说明内容有"收藏价值"`);
    } else {
      tips.push('收藏率偏低，可增加清单式、教程式内容提升收藏');
    }
  }

  const finalScore = Math.min(99, Math.max(40, score));
  const grade = finalScore >= 85 ? '🔥 爆文潜力股' : finalScore >= 70 ? '👍 优质笔记' : finalScore >= 55 ? '🙂 中规中矩' : '⚠️ 需要改进';

  return {
    score: finalScore,
    grade,
    analysis,
    tips,
  };
}

// ========== 风格模仿写作 ==========

// 分析用户的文案风格特征
export function analyzeStyle(samples) {
  const texts = samples.map(s => s.text).join('\n');
  if (!texts.trim()) return null;

  const traits = {};

  // 平均段落长度
  const paras = texts.split('\n').filter(p => p.trim());
  traits.avgParagraph = paras.length > 0 ? Math.round(texts.length / paras.length) : 0;

  // emoji使用密度
  const emojiCount = (texts.match(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}]/gu) || []).length;
  traits.emojiPerNote = Math.round(emojiCount / Math.max(1, samples.length));

  // 常见语气词
  const toneWords = ['绝了', '真的会谢', '救命', '天呐', '我哭了', '笑死', '太爱', '冲', '家人们', '姐妹们', '宝子们', '集美', '必须', '推荐', '亲测', '踩雷', '挖到宝', '闭眼入', '冲冲冲'];
  traits.toneWords = toneWords.filter(w => texts.includes(w));

  // 标点习惯
  traits.exclaimRatio = (texts.match(/！/g) || []).length / Math.max(1, texts.length) * 100;
  traits.questionCount = (texts.match(/？/g) || []).length;

  // 常用开头词
  const openings = paras.map(p => p.trim().slice(0, 4)).slice(0, 20);
  traits.commonOpenings = [...new Set(openings)].slice(0, 8);

  // 话题标签使用
  const tags = texts.match(/#[^#\s]+/g) || [];
  traits.tagCount = new Set(tags).size;

  return traits;
}

// ========== 风格训练：笔记集合共性提炼 ==========

// 从一组笔记样本中提炼共性特征（从排版 + 内容 两个维度总结）
export function analyzeStyleSet(samples) {
  const texts = samples.map(s => s.text).join('\n');
  if (!texts.trim()) return null;

  const base = analyzeStyle(samples) || {};
  const traits = { ...base };

  // ================= 内容特征 =================
  // 常见称呼
  const greetings = ['姐妹们', '宝子们', '集美', '家人们', '友友们', '刘亦菲们', '美女们', '宝儿', '朋友们'];
  traits.greeting = greetings.filter(g => texts.includes(g));

  // 内容类型判断
  const typeKeywords = [
    ['干货/教程', ['教程', '步骤', '方法', '干货', '保姆级', '手把手', '一看就会', '公式', '新手']],
    ['测评/亲测', ['测评', '实测', '亲测', '用了', '体验', '打卡', '使用感受']],
    ['好物分享/种草', ['好物', '种草', '宝藏', '挖到', '闭眼入', '安利']],
    ['避雷/拔草', ['避雷', '踩雷', '不要买', '后悔', '劝退', '拔草']],
    ['清单/合集', ['清单', '合集', '整理', '盘点', 'top', 'TOP', '合集']],
    ['穿搭/搭配', ['穿搭', '搭配', '上身', '显瘦', '显高', 'OOTD']],
    ['探店/出行', ['探店', '打卡', '店', '餐厅', '周末去哪', '攻略']],
    ['情感/生活记录', ['生活', '日常', '记录', '碎碎念', '心情']],
  ];
  traits.contentTypes = typeKeywords
    .filter(([, kws]) => kws.some(k => texts.includes(k)))
    .map(([label]) => label);

  // 常用标签（去品牌词后取高频）
  const tags = texts.match(/#[^#\s]+/g) || [];
  const tagFreq = {};
  tags.forEach(t => { tagFreq[t] = (tagFreq[t] || 0) + 1; });
  traits.topTags = Object.entries(tagFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t);

  // 常用结尾
  const endings = texts.split('\n').map(p => p.trim()).filter(p => p.length > 0);
  const closingCues = ['记得', '关注', '收藏', '码住', '留言', '评论', '蹲', '冲', '下次', '主页', '有问题'];
  traits.endings = endings.filter(p => closingCues.some(c => p.includes(c))).slice(0, 3);

  // 表达手法
  const expression = [];
  if (/踩雷|避雷|不要买|后悔|劝退/.test(texts)) expression.push('反向种草（踩雷/避雷）');
  if (/实测|亲测|用了\d+天|打卡|使用感受/.test(texts)) expression.push('真实实测感');
  if (/不吹不黑|实话实说|纯分享/.test(texts)) expression.push('真诚声明');
  if (/第一步|第二步|步骤|教程|公式|方法/.test(texts)) expression.push('步骤教程化');
  if (/省|便宜|性价比|平替|学生党/.test(texts)) expression.push('性价比种草');
  traits.expression = expression;

  // ================= 排版特征 =================
  const paraLenAll = [];
  const emojiPerSample = [];
  let totalParas = 0;
  let listCheck = 0, listNum = 0, listDash = 0, headingNotes = 0, emojiBulletNotes = 0;
  const EMOJI_RE = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;

  for (const s of samples) {
    const paras = s.text.split('\n').map(p => p.trim()).filter(p => p.length > 0);
    totalParas += paras.length;
    paras.forEach(p => paraLenAll.push(p.length));
    emojiPerSample.push((s.text.match(EMOJI_RE) || []).length);

    if (/[✅☑💯⭐✨]/.test(s.text)) listCheck++;
    if (/^\s*\d+[.、)）]|^[①②③④⑤⑥⑦⑧⑨⑩]/.test(s.text)) listNum++;
    if (/^[•·\-–]\s/.test(s.text)) listDash++;
    if (/【.+】|^[一二三四五六七八九十]+[、.，]/.test(s.text)) headingNotes++;
    // emoji 行首做分段符号
    if (/^[^\S\n]*[\u{1F300}-\u{1F9FF}]/u.test(s.text)) emojiBulletNotes++;
  }

  const sampleCount = Math.max(1, samples.length);
  const avgParaLen = paraLenAll.length > 0 ? Math.round(paraLenAll.reduce((a, b) => a + b, 0) / paraLenAll.length) : 0;
  const avgParas = Math.round(totalParas / sampleCount);
  const rawAvgEmoji = emojiPerSample.reduce((a, b) => a + b, 0) / sampleCount;
  const avgEmoji = rawAvgEmoji > 0 ? Math.max(1, Math.round(rawAvgEmoji * 10) / 10) : 0;

  // 列表样式判定
  let listStyle = '无列表，靠自然分段';
  if (listCheck >= sampleCount * 0.6) listStyle = '✅ 勾选式列表（✅/⭐ 开头分条）';
  else if (listNum >= sampleCount * 0.5) listStyle = '🔢 序号列表（1. 2. 3.）';
  else if (listDash >= sampleCount * 0.5) listStyle = '• 点分列表';
  else if (emojiBulletNotes >= sampleCount * 0.5) listStyle = 'emoji 行首分段';

  const hasHeading = headingNotes >= Math.max(1, Math.round(sampleCount * 0.5));

  const lenDesc = avgParaLen <= 15 ? '非常简短' : avgParaLen <= 30 ? '简短' : avgParaLen <= 50 ? '中等' : '偏长';
  traits.layout = {
    avgParagraphs: avgParas,
    avgParagraphLen: avgParaLen,
    avgEmoji: avgEmoji,
    listStyle,
    hasHeading,
    breaks: `${lenDesc}段落（平均${avgParaLen}字/段）`,
  };

  // ================= 汇总 =================
  // 排版总结
  const layoutParts = [];
  layoutParts.push(`每篇约${avgParas}段、平均每段${avgParaLen}字，段落${lenDesc}、靠换行留白`);
  layoutParts.push(`每篇约${avgEmoji}个 emoji`);
  layoutParts.push(`列表样式：${listStyle}`);
  if (hasHeading) layoutParts.push('含小标题/分区');
  else layoutParts.push('无小标题，通篇顺叙');
  traits.layoutSummary = layoutParts.join('，') + '。';

  // 内容总结
  const contentParts = [];
  if (traits.contentTypes && traits.contentTypes.length > 0) {
    contentParts.push(`内容以「${traits.contentTypes.slice(0, 2).join('、')}」为主`);
  }
  if (traits.greeting && traits.greeting.length > 0) {
    contentParts.push(`称呼常用「${traits.greeting.slice(0, 2).join('、')}」`);
  }
  if (traits.toneWords && traits.toneWords.length > 0) {
    contentParts.push(`口头禅「${traits.toneWords.slice(0, 3).join('、')}」`);
  }
  if (traits.expression && traits.expression.length > 0) {
    contentParts.push(traits.expression.slice(0, 2).join('、'));
  }
  if (traits.topTags && traits.topTags.length > 0) {
    contentParts.push(`高频标签 ${traits.topTags.slice(0, 3).join(' ')}`);
  }
  traits.contentSummary = contentParts.length > 0
    ? contentParts.join('，') + '。'
    : '样本较少，建议多添加几篇同类型笔记再分析';

  // 兼容字段：一句话概述
  traits.summary = `【排版】${traits.layoutSummary}\n【内容】${traits.contentSummary}`;

  return traits;
}

// ========== 主页链接 → 人设定位建议 ==========

// 基于小红书主页链接生成人设定位草稿（规则模板，供用户手动改写）
export function analyzeHomepage(url, name) {
  const parsed = parseNoteLink(url);
  const typeText = parsed && parsed.type === 'profile'
    ? '已识别为小红书个人主页'
    : parsed && parsed.valid
      ? '链接格式有效，请确认是主页链接'
      : '链接格式无法识别，请检查是否为小红书主页链接';

  const userId = (url || '').match(/user\/profile\/([\w-]+)/);
  const idText = userId ? `用户ID：${userId[1]}` : '';

  const nameLine = name ? `人设名称：${name}\n` : '人设名称：（待填写）\n';

  return `${nameLine}${typeText}${idText ? '｜' + idText : ''}
定位方向：（示例）美妆｜穿搭｜好物｜生活｜探店｜干货，垂直领域见长
内容主张：解决粉丝的___问题 / 陪伴式种草 / 真实测评，不吹不黑
人设标签：#平价种草 #真实测评 #干货分享
语言风格：待分析——请到「风格训练」添加该账号的历史笔记，AI会提炼说话方式

（以上为AI建议草稿，请按真实情况修改）`;
}

// ========== BF 合作简报解析 ==========

// 解析 BF（合作简报）文本，提取品牌、产品与合作要求
export function parseBrief(text) {
  if (!text || !text.trim()) return null;
  const raw = text.trim();
  const lines = raw.split('\n').map(l => l.trim()).filter(l => l);

  // 品牌 / 产品
  let brand = '';
  let product = '';
  const brandMatch = raw.match(/品牌\s*[：:]\s*([^\n，。;,，]{1,30})/) || raw.match(/^(?:本次合作|合作方|金主)?品牌[^\n]{0,4}([^\s：:\n，。]{2,20})/);
  const productMatch = raw.match(/产品\s*[：:]\s*([^\n，。;,，]{1,30})/) || raw.match(/产品名\s*[：:]\s*([^\n，。;,，]{1,30})/);
  if (brandMatch) brand = brandMatch[1].trim();
  if (productMatch) product = productMatch[1].trim();

  // 要求行
  const reqKeywords = ['要求', '需要', '必须', '记得', '别忘', '标题', '正文', '话题', '标签', '挂链', '链接', '提及', '露出', '突出', '强调', '体现', '夸', '禁止', '不要', '不能', '不得', '避免', '严禁', '强调', '加话题', '备注', '注意', '方向', '主打', '卖点', '核心', '种草点', '拍', '出镜', '露出产品'];
  const requirements = [];
  for (const line of lines) {
    const hit = reqKeywords.some(k => line.includes(k));
    if (hit) {
      // 去掉开头编号
      const clean = line.replace(/^[\d①②③④⑤⑥⑦⑧⑨⑩[\]()（）\s.、-]+/, '');
      if (clean.length > 1 && requirements.length < 12) requirements.push(clean);
    }
  }

  // 卖点提取
  const sellingPoints = [];
  const spKeywords = ['卖点', '亮点', '优势', '主打', '种草点', '核心成分', '功效', '特点'];
  for (const line of lines) {
    if (spKeywords.some(k => line.includes(k))) {
      const clean = line.replace(/^[\d①②③④⑤⑥⑦⑧⑨⑩[\]()（）\s.、-]+/, '');
      if (clean.length > 2) sellingPoints.push(clean);
    }
  }

  // 找不到结构化信息时，抽取含"产品/品牌"的整行作为备选
  if (!brand) {
    const line = lines.find(l => /品牌|产品|商品/.test(l));
    if (line) brand = line.slice(0, 30);
  }

  return {
    raw,
    brand,
    product,
    requirements: [...new Set(requirements)].slice(0, 12),
    sellingPoints: [...new Set(sellingPoints)].slice(0, 6),
  };
}

// 根据 人设 + 风格集共性 + BF合作要求 + 我的要求 生成新文案
// 入参：{ persona: {name,bio}, setTraits: 风格集分析结果, brief: {brand,product,requirements,sellingPoints}, myRequirements: 字符串, commonTags: 常用话题词数组 }
// 返回：{ titles, cover, images, content, tags, fullText }
export function generatePostByStyle({ persona, setTraits, brief, myRequirements, commonTags }) {
  const brand = (brief && brief.brand) || '[品牌]';
  const product = (brief && brief.product) || '[产品]';

  // 称呼：优先风格集里提炼的，其次常用
  const greeting = (setTraits && setTraits.greeting && setTraits.greeting.length > 0)
    ? setTraits.greeting[0] : '姐妹们';

  // 开头：优先风格集常用开头
  const opening = (setTraits && setTraits.commonOpenings && setTraits.commonOpenings.length > 0)
    ? setTraits.commonOpenings[Math.floor(Math.random() * setTraits.commonOpenings.length)]
    : '今天';

  // 语气词
  const tone = (setTraits && setTraits.toneWords && setTraits.toneWords.length > 0)
    ? setTraits.toneWords[Math.floor(Math.random() * setTraits.toneWords.length)] : '绝了';

  // emoji 密度（参考风格集的排版特征）
  const emojiCount = Math.min(6, Math.max(2, (setTraits && setTraits.layout && setTraits.layout.avgEmoji) || 3));
  const pickEmoji = (n) => {
    const pool = ['✨', '💕', '🔥', '💡', '🛍️', '🙌', '🌸', '⭐', '📝', '🧴'];
    return Array.from({ length: n }, () => pool[Math.floor(Math.random() * pool.length)]).join('');
  };

  // 卖点/要求点
  const points = (brief && brief.sellingPoints && brief.sellingPoints.length > 0)
    ? brief.sellingPoints
    : (brief && brief.requirements && brief.requirements.length > 0 ? brief.requirements : []);

  // 内容类型（用于封面/图片建议）
  const contentTypes = (setTraits && setTraits.contentTypes) || [];
  const isTutorial = contentTypes.some(c => /教程|干货|清单/.test(c));
  const isReview = contentTypes.some(c => /测评|亲测/.test(c));

  // ===== 标题建议 =====
  const titleHooks = ['亲测', '保姆级', '挖到宝', '不吹不黑', '真的会谢', '含泪分享', '新手必看', '无限回购'];
  const hook = titleHooks[Math.floor(Math.random() * titleHooks.length)];
  const title1 = `${brand}${product}${hook}｜${greeting}真的可以冲`;
  const title2 = `${product}怎么选不踩雷？我的真实使用感受说清楚了`;
  const title3 = points.length > 0 ? `${brand}${product}值不值得入？${points[0].slice(0, 12)}...` : title1;

  // ===== 正文 =====
  const lines = [];
  // 第一段：开场（结合人设/定位）
  const bioHint = (persona && persona.bio && persona.bio.length > 3) ? persona.bio.split('\n')[0].slice(0, 30) : '';
  lines.push(`${opening}来跟${greeting}分享我的真实感受，主角是${brand}的${product} ${pickEmoji(2)}`);
  lines.push('');
  lines.push(`${bioHint ? `平时我这边${bioHint}，所以选品一直比较挑，但这个是真的有被惊喜到。` : `这个真的不是广子，是我自己用了一段时间才敢来分享的。`}`);
  lines.push('');

  // 中间段：卖点/要求点（参考风格集排版：列表样式）
  const listStyle = setTraits && setTraits.layout && setTraits.layout.listStyle;
  const useCheckList = /✅/.test(listStyle || '');
  const useNumList = /序号/.test(listStyle || '');
  if (points.length > 0) {
    lines.push('先说说我pick它的几个点：');
    const sample = points.slice(0, 3);
    sample.forEach((p, i) => {
      const clean = p.length > 30 ? p.slice(0, 30) + '...' : p;
      if (useCheckList) lines.push(`✅ ${clean}`);
      else if (useNumList) lines.push(`${i + 1}. ${clean}`);
      else {
        const emo = ['💯', '⭐', '🙌'][i % 3];
        lines.push(`${emo} ${clean}`);
      }
    });
    lines.push('');
  } else {
    lines.push(`先说结论：${product}整体${tone}，该夸的地方我一点没落下，该说的问题也如实讲。`);
    lines.push('');
  }

  // 使用感受段落（模仿口语化表达）
  lines.push(`上脸/上手的第一感觉就两个字：稳。${product}本身做得很扎实，细节经得起细看，用了一周下来没有出现任何翻车的情况。`);
  lines.push('');
  lines.push(`${greeting}关心的几个问题我也一起说：质感、性价比、耐用度都在线，对得起这个价位。真的${tone}，闭眼入不心疼。 ${pickEmoji(1)}`);
  lines.push('');

  // 我的要求嵌入
  if (myRequirements && myRequirements.trim()) {
    const cleanReq = myRequirements.trim();
    lines.push(`${cleanReq.length > 60 ? cleanReq.slice(0, 60) + '...' : cleanReq}`);
    lines.push('');
  }

  // 结尾（模仿风格集结尾习惯）
  const ending = (setTraits && setTraits.endings && setTraits.endings.length > 0)
    ? setTraits.endings[Math.floor(Math.random() * setTraits.endings.length)]
    : null;
  if (ending && ending.length < 40) {
    lines.push(`${ending}，有问题评论区见～ ${pickEmoji(1)}`);
  } else {
    lines.push(`今天的分享就到这里，觉得有用的话记得点赞收藏，给${greeting}一个鼓励～ ${pickEmoji(2)}`);
  }

  // ===== 话题词（带 #，含常用话题词默认附加） =====
  const tags = [];
  if (setTraits && setTraits.topTags && setTraits.topTags.length > 0) {
    setTraits.topTags.slice(0, 3).forEach(t => tags.push(t));
  }
  if (brand !== '[品牌]') tags.push(`#${brand.replace('#', '')}`);
  if (product !== '[产品]') tags.push(`#${product.replace(/[#\s]/g, '')}测评`);
  tags.push('#好物分享', '#真实测评', '#种草日记');
  // 常用话题词默认附加
  (commonTags || []).forEach(t => {
    const clean = String(t).trim().replace(/^#+/, '');
    if (clean) tags.push('#' + clean);
  });
  const finalTags = [...new Set(tags)].slice(0, 12);

  // ===== 封面建议 =====
  const coverLines = [];
  const cp = (brief && brief.sellingPoints && brief.sellingPoints[0]) || (brief && brief.product) || '';
  const cpShort = cp.length > 12 ? cp.slice(0, 12) + '...' : cp;
  coverLines.push('· 主封面：大字标题 + 产品主图，白底红字，标题突出核心卖点');
  if (isTutorial) {
    coverLines.push('· 教程向：封面写「保姆级 / 手把手」+ 步骤关键词，配过程分镜图');
  } else if (isReview) {
    coverLines.push('· 测评向：封面写「真实测评 / 用了一周」+ 使用前后对比图，增强可信度');
  } else {
    coverLines.push('· 种草向：封面写「挖到宝 / 闭眼入」+ 使用场景图，突出生活感');
  }
  if (brand !== '[品牌]' && brand !== '[产品]') {
    coverLines.push(`· 露出品牌：${brand} 的产品包装/瓶身特写，让品牌方有露出点`);
  }
  if (cpShort && cpShort !== '[产品]') {
    coverLines.push(`· 卖点角标：封面角落加「${cpShort}」等卖点文字`);
  }

  // ===== 图片建议 =====
  const imgLines = [];
  imgLines.push('· 图1 主图：光线充足的干净背景，产品居中或手持出镜，首图决定点击率');
  const pointShots = points.slice(0, 3);
  pointShots.forEach((p, i) => {
    const t = p.length > 16 ? p.slice(0, 16) + '...' : p;
    imgLines.push(`· 图${i + 2}：对应「${t}」的实拍/示意图，尽量带场景`);
  });
  if (pointShots.length < 3) {
    imgLines.push(`· 图${pointShots.length + 2}：使用过程/细节特写（质地、包装、上脸/上身效果）`);
  }
  imgLines.push(`· 末图：总结/清单图（卖点回顾或使用建议），方便粉丝收藏`);
  imgLines.push('· 建议共 4-6 张，首图 + 3 张内容图 + 1 张总结图');

  // ===== 组装 fullText =====
  const fullText = [
    '【标题建议】',
    ...title1.split('\n'),
    '',
    '【封面建议】',
    coverLines.join('\n'),
    '',
    '【图片建议】',
    imgLines.join('\n'),
    '',
    '【正文】',
    lines.join('\n').trim(),
    '',
    '【话题词】',
    finalTags.join(' '),
  ].join('\n');

  return {
    titles: [title1, title2, title3],
    cover: coverLines.join('\n'),
    images: imgLines.join('\n'),
    content: lines.join('\n').trim(),
    tags: finalTags,
    fullText,
  };
}

// ========== 文案改写（去违禁词 + 增强） ==========

export function rewriteText(text, bannedWords) {
  if (!text) return { output: '', fixed: [] };
  const found = checkBannedWords(text, bannedWords);
  let output = text;
  const fixed = [];
  for (const w of found) {
    const repl = suggestReplacement(w);
    if (repl && repl !== '（替换为更合规的说法）') {
      output = output.split(w).join(repl);
      fixed.push(`${w} → ${repl}`);
    } else {
      fixed.push(`${w} → 建议删除或改写`);
    }
  }
  return { output, fixed };
}

// 分析笔记链接类型
export function parseNoteLink(url) {
  if (!url) return null;
  if (url.includes('xhslink.com')) return { type: 'short', valid: true };
  if (url.includes('xiaohongshu.com') && url.includes('/explore/')) return { type: 'note', valid: true };
  if (url.includes('xiaohongshu.com') && url.includes('/user/profile/')) return { type: 'profile', valid: true };
  if (/^https?:\/\//.test(url)) return { type: 'other', valid: true };
  return { type: 'invalid', valid: false };
}
