// 全局数据管理 Context + AsyncStorage 持久化
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDefaultData } from './defaultData';
import { cancelOrderAlarm } from '../utils/notifications';
import { uid } from '../utils/helpers';

const STORAGE_KEY = 'xhs_workbench_v2';

const DataContext = createContext(null);

// 根据 aiProfiles 派生当前激活的 aiSettings（兼容所有旧调用点直接读 db.aiSettings）
// profiles 为空时用旧 aiSettings 兜底创建 profile
function ensureAiSettings(prev) {
  const profiles = prev.aiProfiles || [];
  let next = prev;
  if (profiles.length === 0) {
    const old = prev.aiSettings || {};
    next = {
      ...prev,
      aiProfiles: [{
        id: 'profile-default',
        name: '默认配置',
        provider: old.provider || 'deepseek',
        apiKey: old.apiKey || '',
        model: old.model || 'deepseek-v4-flash',
        baseUrl: old.baseUrl || '',
        createdAt: new Date().toISOString().split('T')[0],
      }],
      activeProfileId: 'profile-default',
    };
  }
  const list = next.aiProfiles || [];
  const active = list.find(p => p.id === next.activeProfileId) || list[0];
  if (!active) return next;
  return {
    ...next,
    activeProfileId: active.id,
    aiSettings: {
      ...(next.aiSettings || {}),
      provider: active.provider,
      apiKey: active.apiKey,
      model: active.model,
      baseUrl: active.baseUrl,
    },
  };
}

export function DataProvider({ children }) {
  const [db, setDb] = useState(getDefaultData());
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef(null);
  const quotaWarned = useRef(false);

  // 首次加载
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const def = getDefaultData();
          const merged = { ...def, ...parsed };
          // 旧版 styleProfile 数据迁移到 personas
          const sp = merged.styleProfile || {};
          const legacyHasData = (sp.samples && sp.samples.length > 0) || sp.homepage || sp.bio;
          if (legacyHasData && (!merged.personas || merged.personas.length === 0)) {
            merged.personas = [{
              id: 'persona-legacy',
              name: '我的主账号',
              homepage: sp.homepage || '',
              bio: sp.bio || '（由历史数据迁移，请手动完善定位）',
              traits: sp.traits || {},
              createdAt: new Date().toISOString().split('T')[0],
            }];
            // 历史样本归入该人设下的"默认风格"
            if (sp.samples && sp.samples.length > 0) {
              merged.styleSets = [{
                id: 'set-legacy',
                personaId: 'persona-legacy',
                title: '默认风格',
                summary: '（由历史样本迁移，可修改标题和概述）',
                samples: sp.samples,
                traits: {},
              }];
            }
          }
          // 旧版 cases 是按账号隔离的对象（{A:[],B:[]}），拍平成全局共享数组
          if (merged.cases && !Array.isArray(merged.cases)) {
            const flat = [];
            Object.keys(merged.cases).forEach(k => {
              (merged.cases[k] || []).forEach(c => {
                if (c && c.id && !flat.find(f => f.id === c.id)) flat.push(c);
              });
            });
            merged.cases = flat;
          }
          if (!Array.isArray(merged.cases)) merged.cases = [];
          // 旧版单套 aiSettings 迁移到 aiProfiles（多配置）
          const migrated = ensureAiSettings(merged);
          setDb(migrated);
        }
      } catch (e) {}
      setLoaded(true);
    })();
  }, []);

  // 数据变化自动保存（防抖）；保存前自动派生 aiSettings（保证与激活的 aiProfile 一致）
  const persist = (updater) => {
    setDb(prev => {
      const next = ensureAiSettings(typeof updater === 'function' ? updater(prev) : updater);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next))
          .then(() => { quotaWarned.current = false; })
          .catch((err) => {
            const msg = (err && err.message) || '';
            if (/quota|exceeded|reach|size/i.test(msg) && !quotaWarned.current) {
              quotaWarned.current = true;
              setTimeout(() => { quotaWarned.current = false; }, 5000);
              Alert.alert(
                '本地存储空间已满',
                '数据保存失败：图片等数据体积已超出浏览器本地存储上限。请删除部分案例截图，或到「设置 - 数据管理」导出备份，否则刷新页面后数据可能丢失。',
              );
            } else {
              console.error('[persist] 保存失败', err);
            }
          });
      }, 300);
      return next;
    });
  };

  const account = db.currentAccount;
  const accountName = db.accountNames[account];
  // 当前激活的 AI 配置（多配置里选中的那套）
  const aiProfiles = db.aiProfiles || [];
  const activeProfile = aiProfiles.find(p => p.id === db.activeProfileId) || aiProfiles[0] || null;

  // ===== 账号操作 =====
  const switchAccount = (acc) => persist(prev => ({ ...prev, currentAccount: acc }));
  const renameAccount = (acc, name) => persist(prev => ({
    ...prev,
    accountNames: { ...prev.accountNames, [acc]: name },
  }));
  // 新增账号：自动生成 id，初始化该账号独立的返点/水下/档期数据；案例库等全局数据不随账号复制
  const addAccount = (name) => persist(prev => {
    const id = uid();
    const label = (name && name.trim()) || `账号${Object.keys(prev.accountNames).length + 1}`;
    return {
      ...prev,
      accountNames: { ...prev.accountNames, [id]: label },
      rebates: { ...prev.rebates, [id]: [] },
      underwater: { ...prev.underwater, [id]: [] },
      schedules: { ...prev.schedules, [id]: [] },
      currentAccount: id,
    };
  });
  // 删除账号：清理其独立数据并取消关联闹钟；至少保留一个账号
  const removeAccount = (id) => persist(prev => {
    const keys = Object.keys(prev.accountNames);
    if (keys.length <= 1) return prev;
    (prev.schedules[id] || []).forEach(s => cancelOrderAlarm(s.id));
    const accountNames = { ...prev.accountNames };
    delete accountNames[id];
    const rebates = { ...prev.rebates };
    delete rebates[id];
    const underwater = { ...prev.underwater };
    delete underwater[id];
    const schedules = { ...prev.schedules };
    delete schedules[id];
    let currentAccount = prev.currentAccount;
    if (currentAccount === id) currentAccount = Object.keys(accountNames)[0];
    return { ...prev, accountNames, rebates, underwater, schedules, currentAccount };
  });

  // ===== 通用列表操作 =====
  const addItem = (key) => (item) => persist(prev => ({
    ...prev,
    [key]: { ...prev[key], [account]: [...(prev[key][account] || []), item] },
  }));

  const updateItem = (key) => (id, patch) => persist(prev => ({
    ...prev,
    [key]: {
      ...prev[key],
      [account]: (prev[key][account] || []).map(it => it.id === id ? { ...it, ...patch } : it),
    },
  }));

  const removeItem = (key) => (id) => persist(prev => ({
    ...prev,
    [key]: {
      ...prev[key],
      [account]: (prev[key][account] || []).filter(it => it.id !== id),
    },
  }));

  // 当返点单已返点 / 水下单已打款时，自动完成关联的档期任务并取消其闹钟
  const completeLinkedSchedules = (orderType, orderId) => {
    const targets = (db.schedules[account] || []).filter(
      s => s.linkedOrderType === orderType && s.linkedOrderId === orderId && s.status !== 'done'
    );
    targets.forEach(s => cancelOrderAlarm(s.id));
    persist(prev => {
      const acc = prev.currentAccount;
      const nextSchedules = (prev.schedules[acc] || []).map(s =>
        s.linkedOrderType === orderType && s.linkedOrderId === orderId && s.status !== 'done'
          ? { ...s, status: 'done', alarmEnabled: false }
          : s
      );
      return { ...prev, schedules: { ...prev.schedules, [acc]: nextSchedules } };
    });
  };

  // ===== 合作案例库（全局共享，所有账号共用） =====
  const addCase = (item) => persist(prev => ({ ...prev, cases: [...(prev.cases || []), item] }));
  const updateCase = (id, patch) => persist(prev => ({
    ...prev,
    cases: (prev.cases || []).map(c => c.id === id ? { ...c, ...patch } : c),
  }));
  const removeCase = (id) => persist(prev => ({
    ...prev,
    cases: (prev.cases || []).filter(c => c.id !== id),
  }));

  // ===== 避雷品牌（全局） =====
  const addBlacklist = (item) => persist(prev => ({ ...prev, blacklist: [...prev.blacklist, item] }));
  const updateBlacklist = (id, patch) => persist(prev => ({
    ...prev,
    blacklist: prev.blacklist.map(it => it.id === id ? { ...it, ...patch } : it),
  }));
  const removeBlacklist = (id) => persist(prev => ({
    ...prev,
    blacklist: prev.blacklist.filter(it => it.id !== id),
  }));

  // ===== 风格画像（全局，兼容旧版） =====
  const updateStyleProfile = (patch) => persist(prev => ({
    ...prev,
    styleProfile: { ...prev.styleProfile, ...patch },
  }));
  const addSample = (text) => persist(prev => ({
    ...prev,
    styleProfile: {
      ...prev.styleProfile,
      samples: [...prev.styleProfile.samples, { text, date: new Date().toISOString().split('T')[0] }],
    },
  }));
  const removeSample = (idx) => persist(prev => ({
    ...prev,
    styleProfile: {
      ...prev.styleProfile,
      samples: prev.styleProfile.samples.filter((_, i) => i !== idx),
    },
  }));

  // ===== 人设（博主定位） =====
  const addPersona = (p) => persist(prev => ({ ...prev, personas: [...prev.personas, p] }));
  const updatePersona = (id, patch) => persist(prev => ({
    ...prev,
    personas: prev.personas.map(p => p.id === id ? { ...p, ...patch } : p),
  }));
  const removePersona = (id) => persist(prev => ({
    ...prev,
    personas: prev.personas.filter(p => p.id !== id),
    // 删除人设时连带删除其风格合集
    styleSets: prev.styleSets.filter(s => s.personaId !== id),
  }));

  // ===== 风格合集（笔记集合小分类） =====
  const addStyleSet = (s) => persist(prev => ({ ...prev, styleSets: [...prev.styleSets, s] }));
  const updateStyleSet = (id, patch) => persist(prev => ({
    ...prev,
    styleSets: prev.styleSets.map(s => s.id === id ? { ...s, ...patch } : s),
  }));
  const removeStyleSet = (id) => persist(prev => ({
    ...prev,
    styleSets: prev.styleSets.filter(s => s.id !== id),
  }));
  const addSetSample = (setId, text) => persist(prev => ({
    ...prev,
    styleSets: prev.styleSets.map(s => s.id === setId
      ? { ...s, samples: [...s.samples, { text, date: new Date().toISOString().split('T')[0] }] }
      : s),
  }));
  const removeSetSample = (setId, idx) => persist(prev => ({
    ...prev,
    styleSets: prev.styleSets.map(s => s.id === setId
      ? { ...s, samples: s.samples.filter((_, i) => i !== idx) }
      : s),
  }));
  // 批量添加样本（用于「从案例库选择」一次归入多篇）
  const addSetSamples = (setId, items) => persist(prev => ({
    ...prev,
    styleSets: prev.styleSets.map(s => s.id === setId
      ? { ...s, samples: [...s.samples, ...items] }
      : s),
  }));

  // ===== BF 合作简报 =====
  const addBrief = (b) => persist(prev => ({ ...prev, briefs: [...prev.briefs, b] }));
  const updateBrief = (id, patch) => persist(prev => ({
    ...prev,
    briefs: prev.briefs.map(b => b.id === id ? { ...b, ...patch } : b),
  }));
  const removeBrief = (id) => persist(prev => ({
    ...prev,
    briefs: prev.briefs.filter(b => b.id !== id),
  }));

  // ===== 生成文案历史记录 =====
  const addPostHistory = (item) => persist(prev => ({
    ...prev,
    postHistory: [item, ...(prev.postHistory || [])].slice(0, 200),
  }));
  const removePostHistory = (id) => persist(prev => ({
    ...prev,
    postHistory: (prev.postHistory || []).filter(p => p.id !== id),
  }));
  const clearPostHistory = () => persist(prev => ({ ...prev, postHistory: [] }));

  // ===== 违禁词 =====
  const addBannedWord = (word) => persist(prev => ({
    ...prev,
    bannedWords: [...new Set([...prev.bannedWords, word])],
  }));
  const removeBannedWord = (word) => persist(prev => ({
    ...prev,
    bannedWords: prev.bannedWords.filter(w => w !== word),
  }));

  // ===== 常用话题词（全局，写作时默认附加） =====
  const addCommonTag = (tag) => persist(prev => {
    const clean = tag.trim().replace(/^#+/, '');
    if (!clean) return prev;
    return { ...prev, commonTags: [...new Set([...prev.commonTags, clean])] };
  });
  const removeCommonTag = (tag) => persist(prev => ({
    ...prev,
    commonTags: prev.commonTags.filter(t => t !== tag),
  }));

  // ===== AI 大模型设置（多套配置，aiSettings 由激活配置派生） =====
  // 兼容旧调用：只改 enabled 开关，或旧代码直接写 key/model（同步到激活配置）
  const updateAiSettings = (patch) => persist(prev => {
    const keyFields = ['provider', 'apiKey', 'model', 'baseUrl'];
    const hasKeyField = keyFields.some(k => k in patch);
    if (!hasKeyField) {
      return { ...prev, aiSettings: { ...prev.aiSettings, ...patch } };
    }
    // 同步到当前激活 profile
    const list = prev.aiProfiles || [];
    const active = list.find(p => p.id === prev.activeProfileId) || list[0];
    if (!active) return { ...prev, aiSettings: { ...prev.aiSettings, ...patch } };
    return {
      ...prev,
      aiProfiles: list.map(p => p.id === active.id ? { ...p, ...patch } : p),
    };
  });

  // 新增一套 API 配置（支持多品牌 Key + 模型并存）
  const addAiProfile = (profile) => persist(prev => ({
    ...prev,
    aiProfiles: [...(prev.aiProfiles || []), profile],
  }));

  const updateAiProfile = (id, patch) => persist(prev => ({
    ...prev,
    aiProfiles: (prev.aiProfiles || []).map(p => p.id === id ? { ...p, ...patch } : p),
  }));

  const removeAiProfile = (id) => persist(prev => {
    const list = (prev.aiProfiles || []).filter(p => p.id !== id);
    let activeProfileId = prev.activeProfileId;
    if (activeProfileId === id) {
      activeProfileId = list.length ? list[0].id : '';
    }
    return { ...prev, aiProfiles: list, activeProfileId };
  });

  // 切换当前使用的 AI 来源
  const setActiveAiProfile = (id) => persist(prev => ({ ...prev, activeProfileId: id }));

  // ===== AI 场景自定义 Prompt =====
  // key: briefParse / styleProfile / postGenerate / viralAnalysis
  const updateAiPrompt = (key, value) => persist(prev => ({
    ...prev,
    aiPrompts: { ...(prev.aiPrompts || {}), [key]: value },
  }));
  const resetAiPrompt = (key) => persist(prev => {
    const prompts = { ...(prev.aiPrompts || {}) };
    delete prompts[key];
    return { ...prev, aiPrompts: prompts };
  });

  // ===== 数据管理 =====
  const importData = (data) => {
    const def = getDefaultData();
    const merged = { ...def, ...data };
    // 旧备份里 cases 可能是按账号隔离的对象，导入时统一拍平为全局数组
    if (merged.cases && !Array.isArray(merged.cases)) {
      const flat = [];
      Object.keys(merged.cases).forEach(k => {
        (merged.cases[k] || []).forEach(c => {
          if (c && c.id && !flat.find(f => f.id === c.id)) flat.push(c);
        });
      });
      merged.cases = flat;
    }
    if (!Array.isArray(merged.cases)) merged.cases = [];
    setDb(merged);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
  };
  const clearAccount = () => persist(prev => ({
    ...prev,
    rebates: { ...prev.rebates, [account]: [] },
    underwater: { ...prev.underwater, [account]: [] },
    schedules: { ...prev.schedules, [account]: [] },
  }));
  const clearAll = () => {
    const def = getDefaultData();
    setDb(def);
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  };

  const value = {
    db, loaded, account, accountName,
    aiProfiles, activeProfile,
    switchAccount, renameAccount, addAccount, removeAccount,
    addItem, updateItem, removeItem,
    completeLinkedSchedules,
    addCase, updateCase, removeCase,
    addBlacklist, updateBlacklist, removeBlacklist,
    updateStyleProfile, addSample, removeSample,
    addPersona, updatePersona, removePersona,
    addStyleSet, updateStyleSet, removeStyleSet, addSetSample, removeSetSample, addSetSamples,
    addBrief, updateBrief, removeBrief,
    addPostHistory, removePostHistory, clearPostHistory,
    addBannedWord, removeBannedWord,
    addCommonTag, removeCommonTag,
    updateAiSettings, addAiProfile, updateAiProfile, removeAiProfile, setActiveAiProfile,
    updateAiPrompt, resetAiPrompt,
    importData, clearAccount, clearAll,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
