// ============================================================
// Prompt 模板：BF 解析 / 风格画像 / 风格写作
// 所有输出均要求 JSON，由 aiModel.js 统一解析
// ============================================================

// ============ 1. BF 合作简报解析 ============
export function parseBriefPrompt(text) {
  const system = `你是一个资深小红书商业合作运营，擅长解读品牌方合作简报（BF）。
请从合作简报文本中提取关键信息，并严格只输出一个 JSON 对象，不要输出任何其他文字或代码块标记。
JSON 结构：
{
  "brand": "品牌名称（若未提及则为空字符串）",
  "product": "本次合作推广的产品名称",
  "targetAudience": "目标人群描述（如：25-35岁女性）",
  "requirements": ["合作要求列表，把简报中的标题要求、正文要求、话题要求、露出要求、语气要求等逐条列出"],
  "sellingPoints": ["产品核心卖点/亮点，供写作时突出"],
  "forbidden": ["简报中明确禁止的事项，如违禁词、不能出现的内容"]
}
注意：
- 品牌名不要带"品牌："前缀
- requirements 要尽量完整保留原始要求的意思，合并相似项，不要编造简报里没有的内容
- 若某字段简报中确实没有，用空字符串或空数组`;

  const user = `以下是品牌方合作简报的完整文本，请解析：\n\n${text}`;
  // vars：自定义 Prompt 模板可引用的变量（见 AI 中心 - Prompt 管理）
  return { system, user, vars: { text } };
}

// ============ 2. 风格画像提炼 ============
export function styleProfilePrompt(samples, persona, notes) {
  const sampleText = samples.map((s, i) => `【示例${i + 1}】\n${s.text}`).join('\n\n');
  const personaLine = persona && persona.bio
    ? `\n博主定位：${persona.name} —— ${persona.bio.split('\n').slice(0, 3).join(' / ')}`
    : '';
  const notesLine = notes && String(notes).trim()
    ? `\n用户补充的风格方向（务必作为重要参考融入提炼）：${String(notes).trim()}`
    : '';

  const system = `你是一个小红书内容风格分析师。请仔细阅读博主的多篇历史笔记，从【排版】和【内容】两个维度提炼其写作风格共性。
只输出一个 JSON 对象，不要输出任何其他文字或代码块标记。
JSON 结构：
{
  "greeting": ["常用称呼，如：姐妹们、宝子们，最多3个"],
  "toneWords": ["口头禅/高频语气词，如：绝了、真的会谢，最多5个"],
  "openingHabits": ["开头方式总结，1-2句话"],
  "closingHabits": ["结尾习惯总结，1-2句话，如引导关注/提问互动"],
  "contentTypes": ["内容类型，如：好物分享、测评、教程干货，最多3个"],
  "topics": ["博主常写的话题方向，最多5个"],
  "expression": ["表达手法，如：反向种草、真实实测感、清单式，最多3个"],
  "topTags": ["高频使用的话题标签，带#号，最多8个"],
  "layout": "排版习惯总结（段落数、段落长度、emoji密度、是否用列表/小标题、换行习惯等）",
  "contentSummary": "内容风格总结（语气、称呼、内容类型、表达特点）",
  "layoutSummary": "排版总结一句话",
  "styleDescription": "整体风格的一句话描述，用于别人快速了解这种风格"
}`;

  const user = `博主的历史笔记如下${personaLine}：\n\n${sampleText}${notesLine}\n\n请提炼其风格共性。`;
  // vars：自定义 Prompt 模板可引用的变量
  return { system, user, vars: { samples: sampleText, persona: personaLine, notes: notesLine } };
}

// ============ 免 Key 兜底：合并为单条可粘贴 Prompt ============
// 免费 AI 网页版（豆包/Kimi/DeepSeek）只有一个输入框，
// 把 system + user 合并成一段可直接发送的完整指令。
export function mergePromptForAI(system, user) {
  return [
    '【你的角色与任务】',
    system,
    '',
    '【需要处理的内容】',
    user,
    '',
    '【输出要求】',
    '严格按任务要求输出，只输出结果本身，不要输出多余的解释、开场白或代码块标记。',
  ].join('\n');
}

// ============ 4. 爆文分析 ============
export function viralPostAnalysisPrompt(title, content, stats) {
  const statsLine = (() => {
    const likes = String((stats && stats.likes) || '').trim();
    const saves = String((stats && stats.saves) || '').trim();
    if (!likes && !saves) return '（未填写数据）';
    return `点赞 ${likes || '未填'}，收藏 ${saves || '未填'}`;
  })();

  const system = `你是一个资深小红书爆文分析师，精通平台流量逻辑和用户心理。
请分析这篇小红书笔记为什么能火、以及可以怎么改进，从标题吸引力、正文内容、排版节奏、数据表现等维度给出客观分析。
只输出一个 JSON 对象，不要输出任何其他文字或代码块标记。
JSON 结构：
{
  "score": "爆文潜力评分，0-99的整数",
  "grade": "一句话评级，如：🔥 爆文潜力股 / 优质笔记 / 中规中矩 / 需要改进",
  "analysis": ["做得好的点，每条一句话并给出明确结论，最多6条"],
  "tips": ["可改进的点，每条一句具体可落地的建议，最多6条"]
}
要求：
- 必须基于笔记真实内容逐条点评，不要空话套话
- analysis 给明确结论（如：标题含数字+钩子词，点击率有保障）
- tips 给可执行的具体修改建议（如：结尾加一句引导收藏的话术，提升收藏率）
- score 要能真实反映质量，好笔记给高分，普通笔记给中低分`;

  const user = `请分析下面这篇小红书笔记：\n\n【标题】\n${title || '（未填写）'}\n\n【正文】\n${content || '（未填写）'}\n\n【数据表现】\n${statsLine}\n\n请输出 JSON 分析结果。`;
  // vars：自定义 Prompt 模板可引用的变量
  return { system, user, vars: { title: title || '（未填写）', content: content || '（未填写）', stats: statsLine } };
}

// ============ 3. 风格写作 ============
// samples: few-shot 参考案例原文（来自风格合集，可选）
// bannedWords: 违禁词库（全局），会作为 AI 生成规则注入，让模型主动规避
export function generatePostPrompt({ persona, setTraits, brief, myRequirements, commonTags, samples, bannedWords }) {
  const personaLine = persona
    ? `人设名称：${persona.name || ''}\n人设定位/简介：${persona.bio || ''}`
    : '人设：未设置';

  const traitsLine = (() => {
    if (!setTraits) return '风格画像：无';
    const parts = [];
    if (setTraits.styleDescription) parts.push(`整体风格：${setTraits.styleDescription}`);
    if (setTraits.greeting && setTraits.greeting.length) parts.push(`称呼：${setTraits.greeting.join('、')}`);
    if (setTraits.toneWords && setTraits.toneWords.length) parts.push(`口头禅：${setTraits.toneWords.join('、')}`);
    if (setTraits.layoutSummary) parts.push(`排版：${setTraits.layoutSummary}`);
    if (setTraits.contentSummary) parts.push(`内容：${setTraits.contentSummary}`);
    if (setTraits.openingHabits && setTraits.openingHabits.length) parts.push(`开头习惯：${setTraits.openingHabits.join('；')}`);
    if (setTraits.closingHabits && setTraits.closingHabits.length) parts.push(`结尾习惯：${setTraits.closingHabits.join('；')}`);
    if (setTraits.topTags && setTraits.topTags.length) parts.push(`常带标签：${setTraits.topTags.slice(0, 5).join(' ')}`);
    return `风格画像：\n${parts.join('\n')}`;
  })();

  const briefLine = (() => {
    if (!brief) return 'BF：无';
    const parts = [];
    if (brief.brand) parts.push(`品牌：${brief.brand}`);
    if (brief.product) parts.push(`产品：${brief.product}`);
    if (brief.targetAudience) parts.push(`目标人群：${brief.targetAudience}`);
    if (brief.sellingPoints && brief.sellingPoints.length) parts.push(`核心卖点：${brief.sellingPoints.join('；')}`);
    if (brief.requirements && brief.requirements.length) parts.push(`合作要求：\n${brief.requirements.map(r => `- ${r}`).join('\n')}`);
    if (brief.forbidden && brief.forbidden.length) parts.push(`禁止事项：${brief.forbidden.join('；')}`);
    return `BF 合作信息：\n${parts.join('\n')}`;
  })();

  const tagLine = commonTags && commonTags.length
    ? `\n常用话题词（生成话题词时必须全部包含）：${commonTags.map(t => '#' + String(t).replace(/^#+/, '')).join(' ')}`
    : '';

  // few-shot：从风格合集里取参考案例原文（最多 3 篇，每篇截断避免超长）
  const fewShotLine = (() => {
    if (!samples || !samples.length) return '';
    const picked = samples
      .map(s => String((s && s.text) || '').trim())
      .filter(Boolean)
      .slice(0, 3)
      .map(t => t.slice(0, 600));
    if (!picked.length) return '';
    return `以下是博主这类笔记的原文示例，写作时必须以这些原文为准绳，模仿其语气、称呼、口头禅、段落节奏和排版风格，而不是写通用模板：\n\n${picked.map((t, i) => `【参考案例${i + 1}】\n${t}`).join('\n\n')}`;
  })();

  const system = `你是一个小红书爆款文案创作者，擅长模仿特定博主的写作风格，并严格遵循品牌方合作要求。
请根据给定的人设、风格画像、BF合作信息和我的要求，写一篇可以直接发布的小红书笔记。
只输出一个 JSON 对象，不要输出任何其他文字或代码块标记。
JSON 结构：
{
  "titles": ["3个标题建议，要吸引人、符合平台调性"],
  "cover": "封面建议（2-4条，用换行分隔，每条以·开头，包含主标题文案和视觉建议）",
  "images": "配图建议（4-6张的拍摄/选用建议，用换行分隔，每条以·开头）",
  "content": "完整正文（模仿风格画像里的语气、称呼、口头禅、排版习惯，同时完整覆盖BF里的合作要求与卖点；如BF有禁止事项必须避开）",
  "tags": ["话题词数组，全部带#号，包含常用话题词，控制在6-10个"]
}
创作要求：
1. 语气、称呼、口头禅、段落节奏必须模仿风格画像，而不是通用模板
2. 若提供了参考案例原文，正文的措辞习惯、分段方式、emoji使用密度必须贴近参考案例，让成品像博主本人写的
3. 正文必须体现 BF 里的核心卖点和合作要求，自然融入，不生硬
4. 规避所有禁止事项和平台敏感词（不写夸大、绝对化表述）
5. 内容真实自然，像博主本人写的，不要官方腔
6. 正文用换行分短段，符合小红书阅读习惯${bannedWords && bannedWords.length > 0 ? `
7. 【违禁词红线】以下词汇绝对不能出现在标题、正文、封面建议中（包括谐音、拆字变体也不行）：${bannedWords.join('、')}。如果内容确实需要表达相关意思，请用合规的替代措辞（如"很好用"代替"最好用"）` : ''}`;

  const user = [
    personaLine,
    '',
    traitsLine,
    '',
    briefLine,
    '',
    `我的额外要求：${myRequirements || '无'}`,
    tagLine,
    '',
    fewShotLine,
    '',
    '请按上述创作要求生成笔记。',
  ].join('\n');

  // vars：自定义 Prompt 模板可引用的变量
  const vars = {
    persona: personaLine,
    traits: traitsLine,
    brief: briefLine,
    myRequirements: myRequirements || '无',
    commonTags: tagLine,
    samples: fewShotLine,
    bannedWords: bannedWords && bannedWords.length > 0 ? bannedWords.join('、') : '（未设置违禁词）',
  };
  return { system, user, vars };
}
