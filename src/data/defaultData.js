// 默认数据模型
// 结构说明：
//   rebates[A/B]     平台合作返点记录
//   underwater[A/B]  水下合作金额（含结款状态）
//   cases[A/B]       合作案例库（笔记链接+截图+AI分析）
//   schedules[A/B]   档期任务（关联订单+闹钟提醒）
//   blacklist        避雷品牌（全局）
//   styleProfile     写作风格画像（全局）
//   bannedWords      违禁词库（全局）

export function getDefaultData() {
  return {
    accountNames: { A: '账号A', B: '账号B' },
    currentAccount: 'A',
    rebates: { A: [], B: [] },
    underwater: { A: [], B: [] },
    cases: { A: [], B: [] },
    schedules: { A: [], B: [] },
    blacklist: [],
    styleProfile: {
      homepage: '',       // 小红书主页链接
      bio: '',            // 个人简介
      samples: [],        // 历史文案样本 [{text, date}]
      traits: {},         // 分析出的风格特征
    },
    bannedWords: [
      '最好', '最强', '第一', '顶级', '国家级', '世界级', '全网最低', '销量第一',
      '绝无仅有', '独一无二', '百分百', '100%', '万能', '永久', '彻底', '根治',
      '包治', '立竿见影', '药到病除', '绝对', '百分百有效', '无副作用',
      '专家推荐', '医生推荐', '权威认证', '央视推荐', '纯天然', '纯植物',
      '无任何化学成分', '安全无副作用', '吃不死', '马上见效', '速效',
    ],
    profileLinks: [],   // 用户笔记链接列表（用于风格分析）
    lastWritingResult: '',
  };
}
