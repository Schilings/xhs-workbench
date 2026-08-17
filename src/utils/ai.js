// AI分析模块：爆文分析、风格模仿写作、违禁词检查
// 注意：本地规则引擎，无需外部API即可运行

// ========== 违禁词检查 ==========

export function checkBannedWords(text, customBannedWords) {
  const all = [...(customBannedWords || []), 
    // 补充常见平台违禁词
    '加微信', '加V', 'V信', '威❤', '扫码', '淘宝', '天猫', '拼多多', '京东',
    '公众号', '抖音号', '快手号', '引流', '私聊', '私信我', '点击链接', '复制链接',
    '全款', '返现', '现金红包', '立减', '秒杀', '清仓', '亏本', '跳楼价', '赔本',
    '致癌', '致死', '毒', '害人', '副作用极大', '绝对安全', '保证有效', '特效',
  ];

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

// 根据风格特征生成新文案
export function generatePostByStyle(traits, params) {
  const {
    brand = '[品牌]', product = '[产品]', point1 = '[卖点1]', point2 = '[卖点2]',
    audience = '姐妹们', price = '[价格]', useCase = '[使用场景]',
  } = params;

  if (!traits) {
    // 无样本时的默认模板
    return `${audience}们！今天必须跟你们分享我最近挖到的宝藏${product} ✨

一开始其实没抱太大期望，毕竟市面上同类的太多了。但是用了几天之后，我真的要回来安利！

✅ 亮点一：${point1}
✅ 亮点二：${point2}

${useCase}，它就是${price}，这个价位真的很难挑出毛病了。

${brand}这个${product}，${audience}们可以闭眼冲！真的不亏～

#好物分享 #宝藏单品 #${product.replace('#', '')}测评 #平价好物`;
  }

  const tone = traits.toneWords && traits.toneWords.length > 0
    ? traits.toneWords[Math.floor(Math.random() * traits.toneWords.length)]
    : '绝了';

  const opening = (traits.commonOpenings && traits.commonOpenings.length > 0)
    ? traits.commonOpenings[Math.floor(Math.random() * traits.commonOpenings.length)]
    : '真的';

  const emoji = Array.from({ length: Math.min(6, Math.max(2, traits.emojiPerNote || 3)) }, () =>
    ['✨', '💕', '🔥', '💡', '🛍️', '🙌', '🌸', '⭐'][Math.floor(Math.random() * 8)]
  ).join('');

  const lines = [
    `${opening}${audience}们！今天必须跟你们分享${brand}这个${product} ${emoji}`,
    '',
    `说实话我是被${point1}吸引来的，结果到手发现${point2}也是绝了！`,
    '',
    `${useCase}，这个${product}真的${tone}，完全超出了我的预期。`,
    `关键是它才${price}，性价比直接拉满 🫶`,
    '',
    `${audience}们冲就完事了，不好用来找我！`,
    '',
  ];

  const tagWords = [`#${brand}`, `#${product}测评`, '#好物分享', '#真实测评', '#宝藏单品', '#种草日记'];
  lines.push(tagWords.join(' '));

  return lines.join('\n');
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
