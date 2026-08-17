// ============================================================
// 全局 Alert 兼容层
// react-native-web 的 Alert.alert() 是空实现，Web 版上所有提示 /
// 确认框都会静默失效（表现为"按钮点了没反应"）。
// 这里在 Web 端用自绘 Modal 接管 Alert.alert：
//   - 无按钮 → 提示弹窗（一个「确定」按钮）
//   - 有按钮 → 确认弹窗（取消 + 动作按钮，destructive 显示为红色）
// 原生端（Expo Go）保持系统 Alert 不变。
//
// 用法：
//   1. 入口文件顶层调用 setupAlertPatch()
//   2. 根组件里渲染 <GlobalAlertHost />
// ============================================================
import React, { useEffect, useState } from 'react';
import { Platform, View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, spacing, radius, font } from '../theme';

let activeItems = [];
let hostListener = null;

function sync() {
  if (hostListener) hostListener([...activeItems]);
}

// Web 端替换 Alert.alert；原生端跳过
export function setupAlertPatch() {
  if (Platform.OS !== 'web') return;
  const { Alert } = require('react-native');
  if (Alert.__patched) return;
  Alert.__patched = true;
  Alert.alert = (title, message, buttons) => {
    activeItems = [{ title, message, buttons }];
    sync();
  };
}

function dismiss() {
  activeItems = [];
  sync();
}

// 挂到根组件的宿主，负责渲染当前提示
export function GlobalAlertHost() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    hostListener = setItems;
    sync();
    return () => { hostListener = null; };
  }, []);

  if (Platform.OS !== 'web') return null;

  const top = items[0];
  if (!top) return null;

  const buttons = top.buttons || [];
  const cancelBtn = buttons.find(b => b.style === 'cancel');
  const actionBtn = buttons.find(b => b.style !== 'cancel');
  const destructive = !!(actionBtn && actionBtn.style === 'destructive');

  const onAction = () => {
    // 先关掉当前弹窗，再执行动作；动作内若再弹 Alert 会作为新条目展示
    activeItems = [];
    sync();
    if (actionBtn && actionBtn.onPress) actionBtn.onPress();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.mask}>
        <View style={styles.box}>
          <View style={styles.iconWrap}>
            <Ionicons name={destructive ? 'alert-circle' : 'information-circle'} size={24} color={destructive ? colors.danger : colors.primary} />
          </View>
          {top.title ? <Text style={styles.title}>{top.title}</Text> : null}
          {top.message ? <Text style={styles.msg}>{top.message}</Text> : null}
          <View style={styles.btnRow}>
            {cancelBtn ? (
              <TouchableOpacity style={styles.btnGhost} onPress={dismiss} activeOpacity={0.8}>
                <Text style={styles.btnGhostText}>{cancelBtn.text || '取消'}</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.btnPrimary, destructive && styles.btnDanger]}
              onPress={actionBtn ? onAction : dismiss}
              activeOpacity={0.85}
            >
              <Text style={styles.btnPrimaryText}>
                {actionBtn ? actionBtn.text || '确定' : '确定'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  box: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  iconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  title: { fontSize: font.body, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 4 },
  msg: { fontSize: font.caption, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: spacing.md },
  btnRow: { flexDirection: 'row', gap: spacing.sm, alignSelf: 'stretch', marginTop: 4 },
  btnGhost: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.graySoft,
  },
  btnGhostText: { fontSize: font.caption, fontWeight: '700', color: colors.textSecondary },
  btnPrimary: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  btnDanger: { backgroundColor: colors.danger },
  btnPrimaryText: { fontSize: font.caption, fontWeight: '700', color: colors.white },
});
