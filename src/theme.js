// ============================================================
// 设计系统：小红书博主工作台
// 设计语言：小红书风格（白底 + 品牌红强调 + 线性图标 + 卡片 + 圆角 + 留白）
// 目标平台：手机原生 APP（同时兼容 Web 预览）
// ============================================================

export const colors = {
  // 品牌色
  primary: '#FF2442',          // 小红书红
  primaryDark: '#E01E3C',
  primarySoft: '#FFE7EB',      // 浅红底（选中态/浅背景）
  primaryFaint: '#FFF5F6',     // 极浅红底

  // 中性色
  bg: '#F7F7F9',               // 页面暖白背景
  card: '#FFFFFF',
  text: '#1D1D1F',             // 主文字（深灰黑）
  textSecondary: '#8A8A8E',    // 次级文字
  textTertiary: '#B8B8BD',     // 弱文字/占位
  border: '#F0F0F2',           // 极浅边框
  divider: '#F4F4F6',          // 分割线

  // 功能色
  success: '#34C759',
  warning: '#FF9F0A',
  danger: '#FF3B30',
  info: '#0A84FF',

  // 状态色（不同业务）
  green: '#34C759',
  greenSoft: '#E8F9EE',
  orange: '#FF9F0A',
  orangeSoft: '#FFF4E0',
  blue: '#0A84FF',
  blueSoft: '#E8F2FF',
  purple: '#AF52DE',
  purpleSoft: '#F6EAFB',
  gray: '#8A8A8E',
  graySoft: '#F0F0F2',

  white: '#FFFFFF',
  overlay: 'rgba(17,17,20,0.55)',
  shadow: 'rgba(17,17,20,0.06)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const font = {
  title: 20,
  heading: 17,
  body: 15,
  caption: 13,
  small: 12,
  tiny: 11,
};

// 通用组件样式（供 screens 复用）
export const styles = {
  screen: { flex: 1, backgroundColor: colors.bg },

  // 页面容器：默认横向留白
  page: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingTop: spacing.md },

  // 卡片：白底、圆角、细边框、极淡阴影
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },

  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  cardTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text, flex: 1 },
  cardSub: { fontSize: font.caption, color: colors.textSecondary, marginTop: 3 },

  // 区块标题（页面内）
  sectionTitle: {
    fontSize: font.body,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },

  // 主按钮
  btnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: { color: colors.white, fontSize: font.body, fontWeight: '600' },
  btnPrimaryDisabled: { opacity: 0.45 },

  // 描边按钮
  btnOutline: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnOutlineText: { color: colors.primary, fontSize: font.body, fontWeight: '600' },

  // 次级按钮（灰底）
  btnGhost: {
    backgroundColor: colors.graySoft,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnGhostText: { color: colors.text, fontSize: font.body, fontWeight: '600' },

  // 危险按钮
  btnDanger: {
    backgroundColor: colors.primaryFaint,
    borderWidth: 1,
    borderColor: '#FFD9DC',
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnDangerText: { color: colors.danger, fontSize: font.body, fontWeight: '600' },

  // 表单
  label: { fontSize: font.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
  fieldHint: { fontSize: font.small, color: colors.textTertiary, marginTop: 2, marginBottom: 6, lineHeight: 16 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: font.body,
    backgroundColor: colors.white,
    color: colors.text,
  },
  inputFocused: { borderColor: colors.primary },

  // 文本
  hint: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 20 },
  smallHint: { fontSize: font.small, color: colors.textTertiary, lineHeight: 18 },
};
