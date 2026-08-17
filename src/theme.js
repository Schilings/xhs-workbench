// 主题色与全局样式常量
export const colors = {
  xhsRed: '#FF2442',
  xhsRedLight: '#FFE7EB',
  xhsRedDark: '#E01E3C',
  xhsPink: '#FFF0F3',
  xhsYellow: '#FFB800',
  xhsGreen: '#00C853',
  xhsBlue: '#1890FF',
  bg: '#F5F5F5',
  card: '#FFFFFF',
  text: '#333333',
  textSecondary: '#888888',
  border: '#EEEEEE',
  danger: '#D32F2F',
  white: '#FFFFFF',
};

export const styles = {
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { backgroundColor: colors.xhsRed, paddingHorizontal: 16, paddingTop: 48, paddingBottom: 12 },
  headerTitle: { color: colors.white, fontSize: 20, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginHorizontal: 12, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginVertical: 12, marginHorizontal: 12 },
  btnPrimary: { backgroundColor: colors.xhsRed, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, alignItems: 'center' },
  btnPrimaryText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  btnOutline: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.xhsRed, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, alignItems: 'center' },
  btnOutlineText: { color: colors.xhsRed, fontSize: 14, fontWeight: '600' },
  btnGhost: { padding: 4, marginHorizontal: 2 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, backgroundColor: colors.white, color: colors.text },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6, color: colors.text },
};
