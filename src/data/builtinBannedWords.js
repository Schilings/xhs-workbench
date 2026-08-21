// ============================================================
// 内置高危词库（默认常在，无需用户手动配置）
// 来源：用户提供的《高危词表》PDF（广告法 / 平台限流高风险词）
// 已剔除 PDF 表格多栏混排产生的碎片与日常误伤词（如 安全/产品/面膜/买房 等）
// 该列表在「违禁词检查」与「AI 生成」时自动合并生效，不会污染用户自己的可编辑词库
//
// 本文件在旧版「扁平数组」基础上升级为「分类 + 风险等级」结构：
//   - BANNED_CATEGORIES：按语义分类，带 risk（high/mid）
//   - BUILTIN_BANNED_WORDS：扁平数组（向下兼容，供 mergeBannedWords / AI 改写使用）
//   - WORD_META：词 -> { cat, catLabel, risk } 反查表
//   - checkBannedWordsRich / buildHighlightSegments：带分类、风险、内联高亮的检测
// 注意：已移除纯单字「最 / 极 / 绝 / 领」，避免「最后 / 领口」等正常语境被误报，
//      其含义已由「最高 / 极致 / 绝版 / 领先」等多字词覆盖。
// ============================================================

// 分类元信息（label 用于界面展示，risk 用于风险等级）
export const CATEGORY_LIST = [
  { key: 'absolute', label: '绝对化用语', risk: 'high', desc: '广告法明令禁止的绝对化表述，限流/违规高风险' },
  { key: 'authority', label: '国家形象/权威背书', risk: 'high', desc: '借国家、党政军、权威机构背书，涉嫌误导' },
  { key: 'promise', label: '承诺/保证/风险', risk: 'high', desc: '保本、保证收益、根治、100%有效等承诺性表述' },
  { key: 'finance', label: '金融投资', risk: 'high', desc: '理财、收益、众筹等金融类禁用表述' },
  { key: 'medical', label: '医疗保健', risk: 'high', desc: '普通商品/化妆品涉嫌医疗功效、疾病名称的表述' },
  { key: 'superstition', label: '封建迷信', risk: 'mid', desc: '风水、算命、转运等迷信导向表述' },
  { key: 'realestate', label: '房地产', risk: 'mid', desc: '学区房、升值、绝版地段等房地产专项禁用表述' },
  { key: 'education', label: '教育培训', risk: 'high', desc: '保过、押题、提高成绩等教育类禁用表述' },
  { key: 'maternal', label: '母婴/食品宣称', risk: 'mid', desc: '母乳化、食品医疗化宣称等' },
  { key: 'platform', label: '平台限流词', risk: 'high', desc: '站外导流、诱导交易、夸张承诺等平台限流词' },
];

export const BANNED_CATEGORIES = {
  absolute: [
    '最高', '最佳', '最大', '最好', '最新', '最爱', '最赚', '最先', '最具', '最优',
    '最低', '最低价', '最优秀', '最便宜', '最先进', '最奢侈', '最时尚', '最流行', '最科学',
    '最符合', '最聚拢', '最舒适', '最高档', '最高端', '最高级', '极致', '极品', '极佳', '极具',
    '终极', '绝版', '绝对', '绝对值', '绝后', '绝不再有', '绝无仅有', '空前', '空前绝后',
    '独一无二', '无与伦比', '无人能及', '史无前例', '前所未有', '前无古人', '举世无双',
    '世所罕见', '屈指可数', '首屈一指', '唯一', '唯一在售', '仅此一次', '仅此一款',
    '不二选择', '数一数二', '万能', '全能', '完美', '百分之百', '100%', '顶级', '顶尖',
    '顶端', '顶流', '鼎冠', '鼎级', '至臻', '臻品', '臻致', '致极', '问鼎', '定鼎', '王者',
    '王牌', '金牌', '冠军', '销冠', '销量冠军', '销量第一', '排名第一', '全国第一',
    '全网第一', '中国第一', '第一品牌', '第一', '首个', '首款', '首家', '首选', '首席',
    '首府', '首次', '首创', 'NO.1', 'TOP', 'TOP.1', 'TOP级', '领先', '遥遥领先', '世界领先',
    '领袖', '领导品牌', '领袖品牌', '创领', '创领品牌', '领航', '引领', '国家级', '世界级',
    '全球级', '宇宙级', '千万级', '百万级', '甲级', '特级', '超甲级', '冠级', '独家', '独创',
    '独有', '永久', '无敌', '无双',
  ],
  authority: [
    '国家免检', '中国驰名', '驰名商标', '国宴', '国酒', '国宅', '御制', '宫廷', '皇室',
    '元祖', '老字号', '特供', '专供', '免检', '免抽检', '质量免检', '国家领导人', '领导人',
    '解放军', '武警', '部队',
  ],
  promise: [
    '无效退款', '不满意退款', '零风险', '包回报', '保底收益', '固定回报', '无风险回报',
    '返本销售', '年化收益', '收益率', '投资回报', '保本稳赚', '保证收益', '成功率', '失败率',
    '升值', '众筹', '快速回报', '保证', '彻底解决', '根治', '承诺保底', '承诺户口', '承诺移民',
    '0首付', '0成本', '0距离', '终身', '免费治疗', '免费赠送', '包退', '包换', '100%有效',
    '无效', '包治',
  ],
  finance: [
    '返本销售', '年化收益', '保本稳赚', '保底收益', '固定回报', '融资租赁', '融资担保',
    '保险公司', '投资首选', '炒股不如',
  ],
  medical: [
    '药方', '药用', '药物', '中药', '中医', '西医', '西药', '处方', '复方', '抗生素', '抗菌',
    '抗炎', '消炎', '抗癌', '防癌', '激素', '荷尔蒙', '中枢神经', '免疫力', '细胞再生',
    '细胞分化', '细胞增殖', '治疗', '治愈', '治愈率', '医治', '诊疗', '诊治', '就诊', '医院',
    '医疗', '医疗服务', '医院自制', '注射', '化疗', '理疗', '手术', '整形', '吸脂', '祛疤',
    '祛皱', '祛瘀', '祛风', '生发', '生黑发', '毛发再生', '毛发新生', '脱发', '脂溢性脱发',
    '病变性脱发', '毛囊激活', '毛囊炎', '活血', '解毒', '排毒', '清热', '清热解毒', '清热袪湿',
    '润燥', '镇定', '镇静', '抑菌', '杀菌', '灭菌', '消毒', '防菌', '除菌', '抗敏', '防敏',
    '脱敏', '褪敏', '止痒', '消肿', '止痛', '止咳', '退热', '退烧', '抗病毒', '杀毒', '疗程',
    '疗效', '疗效最佳', '药妆', '保健', '延年益寿', '滋阴补阳', '壮阳', '补肾', '补血', '益气',
    '安神', '助眠', '舒眠', '养脑', '益智', '促进睡眠', '改善睡眠', '改善视力', '恢复视力',
    '治愈近视', '降低度数', '近视克星', '康复视力', '降血压', '防治高血压', '治疗糖尿病',
    '美容治疗', '消除斑点', '祛除皱纹', '生物除皱', '注射除皱', '刷酸治疗', '修复受损肌肤',
    '皮肤感染', '癌症', '肿瘤', 'botox', '肉毒', '干细胞', '胎盘', '细胞提取液', '表皮生长因子',
    '水光针', '美白针', '瘦脸针', '童颜针', '冻龄术', '逆龄术', '起死回生', '返老还童', '不反弹',
    '不复发', '无副作用', '无依赖', '无添加', '纯天然', '纯植物', '中药精华', '中草药',
    '中西医结合', '雌性激素', '雄性激素', '细菌', '真菌', '念珠菌', '厌氧菌', '毛细血管',
    '淋巴液', '淋巴毒', '关节痛', '冻疮', '冻伤', '肌痛', '经痛', '头痛', '腹痛', '腹胀', '腹泻',
    '便秘', '哮喘', '支气管炎', '消化不良', '烧伤', '烫伤', '刀伤', '痤疮', '丘疹', '脓疱',
    '脚气', '脚癣', '手癣', '头癣', '体癣', '股癣', '甲癣', '花斑癣', '牛皮癣', '传染性湿疹',
    '皮肤炎', '皮炎', '疤痕', '疮痈', '伤风感冒', '癣', '瘤', '炎症', '红肿', '毛囊炎',
    '毛囊寄生虫', '治疗体臭', '治疗腋臭', '治疗阴臭', '治疗斑秃', '治疗近视',
  ],
  superstition: [
    '带来好运气', '化解小人', '增强第六感', '增加事业运', '提升运气', '护身', '调和气压',
    '消除精神压力', '健康富贵', '逢凶化吉', '万事亨通', '时来运转', '助吉避凶', '旺人', '旺财',
    '聚财纳气', '转富招福', '看相', '上风上水', '男尊女卑', '女德', '包办婚姻', '冥婚',
    '指腹为婚', '一夫一妻多妾制', '童养媳', '功德成仙', '十八地狱', '宿命论', '轮回转世',
    '投胎', '五行相生相克', '风水', '算命', '占卜', '塔罗', '求签', '拜佛', '还愿', '开光',
    '超度', '放生', '画符', '做法', '跳大神', '养小鬼', '下蛊', '泰国佛牌', '古曼童', '泰国钱母',
    '化太岁', '御守', '巫毒娃娃', '护身符', '运势', '算八字', '面相', '手相',
  ],
  realestate: [
    '学区房', '商住公寓', '顶级公寓', '顶级楼盘', '顶级写字', '黄金地段', '黄金旺铺', '黄金价值',
    '城市中央', '城市核心', '内环价格', '极品房源', '最佳位置', '最佳板块', '坐拥地铁', '即将售罄',
    '即将通车', '年内地铁', '价值洼地', '价值翻倍', '价值天成', '买到即赚', '不限购', '不限贷',
    '免首付', '免费住', '售后包租', '包租', '返租', '承诺户口', '蓝印户口', '入住学区', '优先入学',
    '让孩子赢', '在起跑线', '国际品质', '龙脉', '龙脉之地', '皇室领地', '府邸', '宝地', '圣地',
    '地段', '千亿价值',
  ],
  education: [
    '保过', '包过', '必过', '必考', '押题', '原题', '出题人', '命题人', '命中率', '提高成绩',
    '提高竞争', '增强竞争', '提高竞争力', '改善成绩', '教育培训', '优先入学', '让孩子赢', '在起跑线',
    '提高记忆力', '保护记忆力', '促进睡眠', '促进消化', '增强体力',
  ],
  maternal: [
    '接近母乳', '母乳化', '替代母乳', '替代哺乳', '婴幼儿奶粉', '妈妈般亲和', '延年益寿',
    '促进人体新陈代谢', '吸附铅汞', '排毒', '祛湿', '排毒（仅针对食品）',
  ],
  platform: [
    '加微信', '加V', 'V信', '威❤', '扫码', '淘宝', '天猫', '拼多多', '京东',
    '公众号', '抖音号', '快手号', '引流', '私聊', '私信我', '点击链接', '复制链接',
    '全款', '返现', '现金红包', '立减', '秒杀', '清仓', '亏本', '跳楼价', '赔本',
    '致癌', '致死', '毒', '害人', '副作用极大', '绝对安全', '保证有效', '特效',
  ],
};

// 分类 label/risk 查表
const CAT_META = {};
CATEGORY_LIST.forEach(c => { CAT_META[c.key] = c; });

// 词 -> { cat, catLabel, risk }
export const WORD_META = {};
Object.keys(BANNED_CATEGORIES).forEach(cat => {
  const meta = CAT_META[cat];
  (BANNED_CATEGORIES[cat] || []).forEach(w => {
    const t = String(w || '').trim();
    if (t && !WORD_META[t]) WORD_META[t] = { cat, catLabel: meta.label, risk: meta.risk };
  });
});

// 扁平数组（向下兼容）
export const BUILTIN_BANNED_WORDS = Object.values(BANNED_CATEGORIES).flatMap(list => list);

// 合并用户自定义词库与内置词库，去重
export function mergeBannedWords(userWords) {
  const set = new Set();
  (BUILTIN_BANNED_WORDS || []).forEach(w => { const t = String(w || '').trim(); if (t) set.add(t); });
  (userWords || []).forEach(w => { const t = String(w || '').trim(); if (t) set.add(t); });
  return Array.from(set);
}

// 取单个词的分类元信息（用于用户自定义词）
export function getWordMeta(word, fallbackCat = 'custom', fallbackLabel = '我的词库') {
  const t = String(word || '').trim();
  return WORD_META[t] || { cat: fallbackCat, catLabel: fallbackLabel, risk: 'mid' };
}

// 高危词检测（增强版）：返回带分类 / 风险 / 命中位置 的结果数组
// hits: [{ word, cat, catLabel, risk, count, indices:[number] }]
export function checkBannedWordsRich(text, customWords) {
  const all = mergeBannedWords(customWords || []);
  const lower = (text || '').toLowerCase();
  const words = [...new Set(all.map(w => String(w || '').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length); // 长词优先，避免被短词抢先匹配
  const hits = [];
  for (const w of words) {
    const lw = w.toLowerCase();
    let idx = lower.indexOf(lw);
    const indices = [];
    while (idx !== -1) {
      indices.push(idx);
      idx = lower.indexOf(lw, idx + lw.length);
    }
    if (indices.length > 0) {
      const meta = WORD_META[w] || { cat: 'custom', catLabel: '我的词库', risk: 'mid' };
      hits.push({ word: w, cat: meta.cat, catLabel: meta.catLabel, risk: meta.risk, count: indices.length, indices });
    }
  }
  return hits;
}

// 将命中结果转换为可渲染的文本片段（用于原文内联高亮）
// 返回 [{ text, hit|null }]，hit 命中时为对应 hit 对象
export function buildHighlightSegments(text, hits) {
  const spans = [];
  const lower = (text || '').toLowerCase();
  for (const h of hits) {
    const wl = h.word.toLowerCase();
    let idx = lower.indexOf(wl);
    while (idx !== -1) {
      spans.push({ start: idx, end: idx + h.word.length, hit: h });
      idx = lower.indexOf(wl, idx + wl.length);
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const out = [];
  let pos = 0;
  for (const s of spans) {
    if (s.start < pos) continue; // 跳过重叠
    if (s.start > pos) out.push({ text: text.slice(pos, s.start), hit: null });
    out.push({ text: text.slice(s.start, s.end), hit: s.hit });
    pos = s.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), hit: null });
  return out;
}

// 风险等级 -> 展示样式
export const RISK_META = {
  high: { label: '高危', color: '#E5484D', bg: '#FDECEC' },
  mid: { label: '注意', color: '#D97706', bg: '#FEF3E2' },
};
