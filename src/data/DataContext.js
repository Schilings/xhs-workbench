// 全局数据管理 Context + AsyncStorage 持久化
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDefaultData } from './defaultData';

const STORAGE_KEY = 'xhs_workbench_v2';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [db, setDb] = useState(getDefaultData());
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef(null);

  // 首次加载
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const def = getDefaultData();
          setDb({ ...def, ...parsed });
        }
      } catch (e) {}
      setLoaded(true);
    })();
  }, []);

  // 数据变化自动保存（防抖）
  const persist = (updater) => {
    setDb(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      }, 300);
      return next;
    });
  };

  const account = db.currentAccount;
  const accountName = db.accountNames[account];

  // ===== 账号操作 =====
  const switchAccount = (acc) => persist(prev => ({ ...prev, currentAccount: acc }));
  const renameAccount = (acc, name) => persist(prev => ({
    ...prev,
    accountNames: { ...prev.accountNames, [acc]: name },
  }));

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

  // ===== 风格画像（全局） =====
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

  // ===== 违禁词 =====
  const addBannedWord = (word) => persist(prev => ({
    ...prev,
    bannedWords: [...new Set([...prev.bannedWords, word])],
  }));
  const removeBannedWord = (word) => persist(prev => ({
    ...prev,
    bannedWords: prev.bannedWords.filter(w => w !== word),
  }));

  // ===== 数据管理 =====
  const importData = (data) => {
    const def = getDefaultData();
    setDb({ ...def, ...data });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...def, ...data })).catch(() => {});
  };
  const clearAccount = () => persist(prev => ({
    ...prev,
    rebates: { ...prev.rebates, [account]: [] },
    underwater: { ...prev.underwater, [account]: [] },
    cases: { ...prev.cases, [account]: [] },
    schedules: { ...prev.schedules, [account]: [] },
  }));
  const clearAll = () => {
    const def = getDefaultData();
    setDb(def);
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  };

  const value = {
    db, loaded, account, accountName,
    switchAccount, renameAccount,
    addItem, updateItem, removeItem,
    addBlacklist, updateBlacklist, removeBlacklist,
    updateStyleProfile, addSample, removeSample,
    addBannedWord, removeBannedWord,
    importData, clearAccount, clearAll,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
