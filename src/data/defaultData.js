// 默认数据模型
// 结构说明：
//   rebates[A/B]     平台合作返点记录
//   underwater[A/B]  水下合作金额（含结款状态）
//   cases            合作案例库（笔记链接+截图+AI分析，全局共享）
//   schedules[A/B]   档期任务（关联订单+闹钟提醒）
//   blacklist        避雷品牌（全局）
//   personas         人设列表（博主定位，可多个账号/他人账号）
//   styleSets        风格合集（笔记集合小分类，归属某个人设，提炼共性）
//   briefs           BF合作简报（原文+解析出的合作要求）
//   bannedWords      违禁词库（全局）
//   commonTags       常用话题词（全局，写作时默认附加到生成结果）

export function getDefaultData() {
  return {
    accountNames: { A: '账号A', B: '账号B' },
    currentAccount: 'A',
    rebates: { A: [], B: [] },
    underwater: { A: [], B: [] },
    // 案例库全局共享：所有账号共用同一份案例，不按账号隔离
    cases: [],
    schedules: { A: [], B: [] },
    blacklist: [],
    // 人设：博主定位（可以是自己的账号，也可以是模仿对象的账号）
    personas: [],
    // 风格合集：属于某个人设的笔记集合分类，提炼该类笔记的共性
    styleSets: [],
    // BF 合作简报
    briefs: [],
    // AI/本地 生成文案历史记录（全局）
    // [{ id, date, persona, brief, output, source }]
    postHistory: [],
    // 兼容旧版数据（用于迁移到 personas）
    styleProfile: {
      homepage: '',       // 小红书主页链接
      bio: '',            // 个人简介
      samples: [],        // 历史文案样本 [{text, date}]
      traits: {},         // 分析出的风格特征
    },
    // AI 大模型设置（多服务商，key 仅存本地）
    // aiSettings 由当前激活的 aiProfile 派生（enabled 为 AI 总开关），兼容旧版调用点
    aiSettings: {
      enabled: false,        // false=本地规则引擎（免费） true=AI 大模型
      provider: 'deepseek',  // deepseek / kimi / qwen / siliconflow / custom（默认 DeepSeek）
      apiKey: '',
      model: 'deepseek-v4-flash',
      baseUrl: '',
      showFloating: false,   // 是否显示 AI 调用实时悬窗（右下角），默认关闭
    },
    // AI 多套 API 配置（可保存多品牌的 Key + 模型，切换来源不用重填）
    aiProfiles: [
      {
        id: 'profile-default',
        name: '默认配置',
        provider: 'deepseek',
        apiKey: '',
        model: 'deepseek-v4-flash',
        baseUrl: '',
        createdAt: '',
      },
    ],
    activeProfileId: 'profile-default',
    // 各 AI 场景自定义 Prompt：{ briefParse: {system,user}, styleProfile: {...}, postGenerate: {...}, viralAnalysis: {...} }
    // 支持 {{变量名}} 占位符，未配置的字段回落到系统默认
    aiPrompts: {},
    bannedWords: [
      '最好', '最强', '第一', '顶级', '国家级', '世界级', '全网最低', '销量第一',
      '绝无仅有', '独一无二', '百分百', '100%', '万能', '永久', '彻底', '根治',
      '包治', '立竿见影', '药到病除', '绝对', '百分百有效', '无副作用',
      '专家推荐', '医生推荐', '权威认证', '央视推荐', '纯天然', '纯植物',
      '无任何化学成分', '安全无副作用', '吃不死', '马上见效', '速效',
    ],
    // 常用话题词（全局，写作生成时默认附加）
    commonTags: [],
    profileLinks: [],   // 用户笔记链接列表（用于风格分析）
    lastWritingResult: '',
  };
}
