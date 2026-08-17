// ============================================================
// 通用 UI 组件库（图标化、现代化）
// 基于 Ionicons 线性图标 + 卡片式设计语言
// ============================================================
import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView, Modal, TextInput, Pressable, Dimensions,
} from 'react-native';
import { Alert } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, spacing, radius, font, styles as t } from '../theme';

export { Ionicons };

// ============ 页面容器 ============
export function Screen({ children, style, contentStyle, scroll = true }) {
  if (!scroll) {
    return <View style={[t.screen, style]}>{children}</View>;
  }
  return (
    <ScrollView
      style={[t.screen, style]}
      contentContainerStyle={[{ paddingBottom: 40 }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}

// ============ 区块标题 ============
export function SectionHeader({ title, subtitle, right, icon, tint = colors.primary }) {
  return (
    <View style={s.sectionHeader}>
      {icon ? (
        <View style={[s.sectionIconWrap, { backgroundColor: tint + '1A' }]}>
          <Ionicons name={icon} size={15} color={tint} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={s.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={s.sectionSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

// ============ 卡片 ============
export function Card({ children, style }) {
  return <View style={[t.card, style]}>{children}</View>;
}

// 带标题的卡片
export function CardTitle({ title, icon, tint = colors.primary, right, subtitle }) {
  return (
    <View style={t.cardHeader}>
      {icon ? (
        <View style={[s.cardIconWrap, { backgroundColor: tint + '14' }]}>
          <Ionicons name={icon} size={17} color={tint} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[t.cardTitle, icon ? { marginLeft: spacing.sm } : null]}>{title}</Text>
        {subtitle ? <Text style={[t.cardSub, icon ? { marginLeft: spacing.sm } : null]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

// ============ 空状态 ============
export function EmptyState({ icon = 'file-tray-outline', text = '暂无数据', sub }) {
  return (
    <View style={s.empty}>
      <View style={s.emptyIconWrap}>
        <Ionicons name={icon} size={30} color={colors.textTertiary} />
      </View>
      <Text style={s.emptyText}>{text}</Text>
      {sub ? <Text style={s.emptySub}>{sub}</Text> : null}
    </View>
  );
}

// ============ 统计卡片 ============
export function StatCard({ value, label, icon, tint = colors.primary, style }) {
  return (
    <View style={[s.statCard, style]}>
      {icon ? (
        <View style={[s.statIconWrap, { backgroundColor: tint + '14' }]}>
          <Ionicons name={icon} size={16} color={tint} />
        </View>
      ) : null}
      <Text style={[s.statValue, { color: tint }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{value}</Text>
      <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ============ 徽章 / 状态胶囊 ============
export function Badge({ text, color = colors.primary, bg, icon, size = 'md' }) {
  const bkg = bg || color + '14';
  const isSm = size === 'sm';
  return (
    <View style={[s.badge, isSm && s.badgeSm, { backgroundColor: bkg }]}>
      {icon ? <Ionicons name={icon} size={isSm ? 10 : 12} color={color} style={{ marginRight: 3 }} /> : null}
      <Text style={[s.badgeText, isSm && s.badgeTextSm, { color }]}>{text}</Text>
    </View>
  );
}

// 标签 chip（可点选）
export function Tag({ text, selected, onPress, color }) {
  const active = selected;
  const c = color || (active ? colors.primary : colors.textSecondary);
  return (
    <Pressable
      onPress={onPress}
      style={[s.tag, active ? { backgroundColor: colors.primarySoft, borderColor: colors.primary } : { backgroundColor: colors.graySoft, borderColor: colors.border }]}
    >
      <Text style={[s.tagText, { color: c }]} numberOfLines={1}>{text}</Text>
    </Pressable>
  );
}

// ============ 按钮 ============
export function PrimaryButton({ title, onPress, icon, disabled, loading, style }) {
  return (
    <TouchableOpacity
      style={[t.btnPrimary, disabled && t.btnPrimaryDisabled, style]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      {loading ? (
        <ActivityIndicatorMini />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={colors.white} style={{ marginRight: 6 }} />
      ) : null}
      <Text style={t.btnPrimaryText}>{title}</Text>
    </TouchableOpacity>
  );
}

export function OutlineButton({ title, onPress, icon, small, style, disabled }) {
  return (
    <TouchableOpacity
      style={[t.btnOutline, small && { paddingVertical: 9, borderRadius: radius.sm }, style, disabled && { opacity: 0.45 }]}
      onPress={onPress}
      activeOpacity={0.85}
      disabled={disabled}
    >
      {icon ? <Ionicons name={icon} size={16} color={colors.primary} style={{ marginRight: 6 }} /> : null}
      <Text style={[t.btnOutlineText, small && { fontSize: font.caption }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function GhostButton({ title, onPress, icon, small, style }) {
  return (
    <TouchableOpacity
      style={[t.btnGhost, small && { paddingVertical: 9, borderRadius: radius.sm }, style]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {icon ? <Ionicons name={icon} size={16} color={colors.text} style={{ marginRight: 6 }} /> : null}
      <Text style={[t.btnGhostText, small && { fontSize: font.caption }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function DangerButton({ title, onPress, icon, small, style }) {
  return (
    <TouchableOpacity
      style={[t.btnDanger, small && { paddingVertical: 9, borderRadius: radius.sm }, style]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      {icon ? <Ionicons name={icon} size={16} color={colors.danger} style={{ marginRight: 6 }} /> : null}
      <Text style={[t.btnDangerText, small && { fontSize: font.caption }]}>{title}</Text>
    </TouchableOpacity>
  );
}

function ActivityIndicatorMini() {
  const { ActivityIndicator } = require('react-native');
  return <ActivityIndicator size="small" color={colors.white} style={{ marginRight: 8 }} />;
}

// ============ 弹窗 ============
export function ModalBox({ visible, title, onClose, children, width, scroll = true }) {
  // 弹窗内容区高度上限：桌面 560px，手机取屏幕高度的 62%，取较小值
  const maxH = Math.min(560, Dimensions.get('window').height * 0.62);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[s.modalContent, width ? { maxWidth: width, width: '100%' } : null]}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={s.modalCloseBtn}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: maxH }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </View>
    </Modal>
  );
}

// ============ 表单 ============
export function Field({ label, children, required, hint }) {
  return (
    <View style={s.field}>
      {label ? <Text style={[t.label, required && { color: colors.primary }]}>{label}{required ? ' *' : ''}</Text> : null}
      {hint ? <Text style={t.fieldHint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

export function TextField({ value, onChangeText, placeholder, keyboardType, multiline, style, secureTextEntry, onFocus, onBlur }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <TextInput
      style={[t.input, multiline ? s.inputMultiline : null, focused && t.inputFocused, style]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textTertiary}
      keyboardType={keyboardType}
      multiline={multiline}
      secureTextEntry={secureTextEntry}
      onFocus={(e) => { setFocused(true); onFocus && onFocus(e); }}
      onBlur={(e) => { setFocused(false); onBlur && onBlur(e); }}
    />
  );
}

// ============ 行内操作 ============
export function RowActions({ onEdit, onDelete, extra, editIcon = 'create-outline', deleteIcon = 'trash-outline' }) {
  return (
    <View style={s.rowActions}>
      {extra}
      {onEdit ? (
        <TouchableOpacity onPress={onEdit} style={s.iconBtn} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
          <Ionicons name={editIcon} size={17} color={colors.textSecondary} />
        </TouchableOpacity>
      ) : null}
      {onDelete ? (
        <TouchableOpacity onPress={onDelete} style={s.iconBtn} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
          <Ionicons name={deleteIcon} size={17} color={colors.danger} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// ============ 菜单项（More 页 / 设置列表） ============
export function MenuItem({ icon, title, desc, onPress, tint = colors.primary, chevron = true, badge, right }) {
  return (
    <TouchableOpacity style={s.menuItem} onPress={onPress} activeOpacity={0.7}>
      <View style={[s.menuIconWrap, { backgroundColor: tint + '12' }]}>
        <Ionicons name={icon} size={20} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.menuTitle}>{title}</Text>
        {desc ? <Text style={s.menuDesc}>{desc}</Text> : null}
      </View>
      {badge ? <Badge text={badge} size="sm" style={{ marginRight: 4 }} /> : null}
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
    </TouchableOpacity>
  );
}

// ============ 分段选择器 ============
export function Segmented({ options, value, onChange, size }) {
  return (
    <View style={s.segWrap}>
      {options.map((opt, i) => {
        const active = opt === value;
        const isObj = typeof opt === 'object';
        const label = isObj ? opt.label : opt;
        return (
          <TouchableOpacity
            key={i}
            style={[s.segItem, active && s.segItemActive, size === 'sm' && { paddingVertical: 6 }]}
            onPress={() => onChange(isObj ? opt.value : opt)}
            activeOpacity={0.8}
          >
            <Text style={[s.segText, active && s.segTextActive]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ============ 可展开项 ============
export function Collapsible({ title, icon, tint, children, defaultOpen }) {
  const [open, setOpen] = React.useState(!!defaultOpen);
  return (
    <View style={[t.card, { paddingVertical: 6 }]}>
      <TouchableOpacity style={s.collapseHeader} onPress={() => setOpen(o => !o)} activeOpacity={0.7}>
        {icon ? <Ionicons name={icon} size={17} color={tint || colors.primary} style={{ marginRight: 8 }} /> : null}
        <Text style={{ flex: 1, fontSize: font.body, fontWeight: '600', color: colors.text }}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.textTertiary} />
      </TouchableOpacity>
      {open ? <View style={{ paddingTop: 8 }}>{children}</View> : null}
    </View>
  );
}

// ============ 确认删除 ============
export function confirmDelete(onConfirm, msg = '确定要删除这条记录吗？') {
  Alert.alert('确认删除', msg, [
    { text: '取消', style: 'cancel' },
    { text: '删除', style: 'destructive', onPress: onConfirm },
  ]);
}

const s = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.xs },
  sectionIconWrap: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  sectionTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  sectionSub: { fontSize: font.small, color: colors.textSecondary, marginTop: 2 },

  cardIconWrap: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  empty: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24 },
  emptyIconWrap: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.graySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  emptyText: { color: colors.textSecondary, fontSize: font.body, fontWeight: '600' },
  emptySub: { color: colors.textTertiary, fontSize: font.caption, marginTop: 6, textAlign: 'center', lineHeight: 18 },

  statCard: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    flexBasis: '46%',
    flexGrow: 1,
  },
  statIconWrap: { width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  statValue: { fontSize: 20, fontWeight: '700', color: colors.text },
  statLabel: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 3, textAlign: 'center' },

  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
  badgeSm: { paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: font.tiny, fontWeight: '700' },
  badgeTextSm: { fontSize: 10 },

  tag: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill,
    borderWidth: 1, marginRight: 6, marginBottom: 6, maxWidth: 180,
  },
  tagText: { fontSize: font.caption, fontWeight: '500' },

  modalOverlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', paddingHorizontal: spacing.xl },
  modalContent: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl, width: '100%', maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  modalTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  modalCloseBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.graySoft, alignItems: 'center', justifyContent: 'center' },

  field: { marginBottom: spacing.md },
  inputMultiline: { minHeight: 88, textAlignVertical: 'top', lineHeight: 21 },

  rowActions: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { paddingHorizontal: 7, paddingVertical: 4 },

  menuItem: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  menuIconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  menuTitle: { fontSize: font.body, fontWeight: '600', color: colors.text },
  menuDesc: { fontSize: font.caption, color: colors.textSecondary, marginTop: 3 },

  segWrap: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: radius.md, padding: 3 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: radius.sm, alignItems: 'center' },
  segItemActive: { backgroundColor: colors.white, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: font.caption, fontWeight: '600', color: colors.textSecondary },
  segTextActive: { color: colors.text, fontWeight: '700' },

  collapseHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
});
