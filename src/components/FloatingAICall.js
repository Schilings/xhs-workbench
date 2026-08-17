// 全局 AI 调用悬窗：右下角实时显示 AI 生成过程
// 是否显示由「AI 中心 - 界面体验 - AI 调用悬窗」开关控制（db.aiSettings.showFloating）
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useData } from '../data/DataContext';
import { aiCallBus } from '../utils/aiCallBus';
import { colors, spacing, radius, font } from '../theme';

export function FloatingAICall() {
  const { db } = useData();
  const enabled = db.aiSettings ? db.aiSettings.showFloating !== false : true;
  const [state, setState] = useState(aiCallBus.getState());
  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const scrollRef = useRef(null);
  const hideTimer = useRef(null);

  // 订阅全局 AI 调用状态
  useEffect(() => {
    const unsub = aiCallBus.subscribe(setState);
    return unsub;
  }, []);

  // 控制显隐：调用中立即显示；结束后保留 3 秒再隐藏
  useEffect(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    if (state.busy) {
      setVisible(true);
    } else if (state.text || state.reasoning || state.error) {
      hideTimer.current = setTimeout(() => setVisible(false), 3000);
    } else {
      setVisible(false);
    }
    return () => { if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [state]);

  // 流式内容增长时自动滚到最新
  useEffect(() => {
    if (scrollRef.current && (state.text || state.reasoning)) {
      setTimeout(() => { try { scrollRef.current.scrollToEnd({ animated: false }); } catch (e) {} }, 0);
    }
  }, [state.text, state.reasoning]);

  if (!enabled) return null;
  if (!visible) return null;

  const hasContent = !!state.text || !!state.reasoning;

  return (
    <View style={styles.panel} pointerEvents="box-none">
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <Ionicons name="sparkles" size={14} color={colors.white} />
          <Text style={styles.title} numberOfLines={1}>
            {state.scene || 'AI 调用'}{state.busy ? '…' : ' · 完成'}
          </Text>
          {state.busy ? <View style={styles.dot} /> : null}
        </View>
        <View style={styles.headRight}>
          <TouchableOpacity onPress={() => setCollapsed((c) => !c)} style={styles.iconBtn} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Ionicons name={collapsed ? 'chevron-up' : 'chevron-down'} size={15} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { setVisible(false); }} style={styles.iconBtn} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Ionicons name="close" size={15} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      {!collapsed && (
        <ScrollView
          ref={scrollRef}
          style={styles.body}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
        >
          {state.error ? (
            <Text style={styles.errText}>✗ {state.error}</Text>
          ) : (
            <>
              {state.reasoning ? (
                <View style={styles.reasonBox}>
                  <Text style={styles.reasonLabel}>💭 思考过程</Text>
                  <Text style={styles.reasonText}>{state.reasoning}</Text>
                </View>
              ) : null}
              {state.text ? (
                <Text style={styles.text}>{state.text}</Text>
              ) : (
                <Text style={styles.placeholder}>{hasContent ? '' : (state.busy ? '正在连接模型…' : '已完成')}</Text>
              )}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    right: 16,
    bottom: 150,
    width: 300,
    maxWidth: '92%',
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    zIndex: 1000,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  headLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 6 },
  title: { color: colors.white, fontSize: font.tiny, fontWeight: '700', marginLeft: 6, flex: 1 },
  dot: {
    width: 7, height: 7, borderRadius: 4, backgroundColor: colors.white,
    marginLeft: 6, opacity: 0.9,
  },
  headRight: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { paddingHorizontal: 4, paddingVertical: 2 },
  body: { maxHeight: 240, padding: spacing.md },
  text: { fontSize: font.small, color: colors.text, lineHeight: 20 },
  placeholder: { fontSize: font.small, color: colors.textTertiary, fontStyle: 'italic' },
  reasonBox: {
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  reasonLabel: { fontSize: font.tiny, color: colors.textSecondary, fontWeight: '700', marginBottom: 4 },
  reasonText: { fontSize: font.small, color: colors.textSecondary, lineHeight: 19 },
  errText: { fontSize: font.small, color: colors.danger, lineHeight: 19, fontWeight: '600' },
});
