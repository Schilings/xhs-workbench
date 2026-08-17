// ============================================================
// 词库管理：与「写作助手」同级的顶级入口
// 合并「违禁词检查」(CheckTab) 与「词库管理」(WordsTab：常用话题词 + 违禁词库)
// 二者组件本体在 WritingScreen.js，这里统一包裹滚动容器
// ============================================================
import React from 'react';
import { Screen } from '../components/ui';
import { colors, spacing } from '../theme';
import { CheckTab, WordsTab } from './WritingScreen';

export default function LibraryScreen() {
  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      <WordsTab />
      <CheckTab />
    </Screen>
  );
}
