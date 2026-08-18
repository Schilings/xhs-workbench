// ============================================================
// 更多：入口汇总
// ============================================================
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useData } from '../data/DataContext';
import { Screen, MenuItem, Badge, Ionicons } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';

const MENU = [
  { screen: 'Cases', icon: 'library-outline', tint: colors.purple, title: '合作案例库', desc: '笔记链接、截图与爆文分析' },
  { screen: 'Blacklist', icon: 'shield-outline', tint: colors.danger, title: '避雷品牌', desc: '记录踩坑品牌，避免再次合作' },
  { screen: 'Writing', icon: 'color-wand-outline', tint: colors.primary, title: '写作助手', desc: '人设 + BF + 风格合集，AI 生成文案' },
  { screen: 'StyleTrain', icon: 'sparkles-outline', tint: colors.purple, title: '风格训练', desc: '博主人设 + 风格合集，提炼写作风格' },
  { screen: 'Library', icon: 'book-outline', tint: colors.info, title: '词库管理', desc: '常用话题词 + 违禁词库 + 违禁词检查' },
  { screen: 'AIHub', icon: 'sparkles-outline', tint: colors.warning, title: 'AI 中心', desc: '多套 API 配置切换 · 调用历史 · 自定义 Prompt' },
  { screen: 'Settings', icon: 'settings-outline', tint: colors.info, title: '设置与数据管理', desc: '备份恢复 · 使用说明' },
];

export default function MoreScreen({ navigation }) {
  const { db } = useData();
  const accountName = db.accountNames[db.currentAccount];
  const aiEnabled = !!(db.aiSettings && db.aiSettings.enabled);
  const providerName = aiEnabled
    ? ({ deepseek: 'DeepSeek', kimi: 'Kimi', qwen: '通义千问', siliconflow: '硅基流动', custom: '自定义' })[db.aiSettings.provider] || 'AI'
    : '';

  return (
    <Screen>
      {/* 头部品牌区：点击进入账号管理 */}
      <TouchableOpacity style={styles.hero} activeOpacity={0.85} onPress={() => navigation.navigate('Accounts')}>
        <View style={styles.heroLogo}>
          <Ionicons name="book" size={26} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>小红书博主工作台</Text>
          <Text style={styles.heroSub}>当前账号：{accountName}</Text>
          <Text style={styles.heroManage}>点击管理账号 ›</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {aiEnabled && (
            <View style={styles.aiChip}>
              <Ionicons name="sparkles" size={12} color={colors.white} style={{ marginRight: 4 }} />
              <Text style={styles.aiChipText}>AI {providerName}</Text>
            </View>
          )}
          <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} style={{ marginTop: 8 }} />
        </View>
      </TouchableOpacity>

      {/* 今日概览 */}
      <View style={styles.overview}>
        <Text style={styles.overviewTitle}>工作台状态</Text>
        <OverviewStat
          icon="calendar-outline"
          count={(db.schedules[db.currentAccount] || []).filter(s => s.status !== 'done').length}
          label="待办档期"
          tint={colors.primary}
        />
        <OverviewStat
          icon="hourglass-outline"
          count={(db.rebates[db.currentAccount] || []).filter(r => r.rebated !== true).length + (db.underwater[db.currentAccount] || []).filter(u => u.paid !== true).length}
          label="未结订单"
          tint={colors.warning}
        />
        <OverviewStat
          icon="albums-outline"
          count={(db.styleSets || []).length}
          label="风格合集"
          tint={colors.purple}
        />
      </View>

      {MENU.map(m => (
        <MenuItem
          key={m.screen}
          icon={m.icon}
          tint={m.tint}
          title={m.title}
          desc={m.desc}
          onPress={() => navigation.navigate(m.screen)}
        />
      ))}

      <Text style={styles.footer}>数据保存在手机本地 · 建议定期在「设置」中导出备份</Text>
    </Screen>
  );
}

function OverviewStat({ icon, count, label, tint }) {
  return (
    <View style={styles.ovStat}>
      <View style={[styles.ovIcon, { backgroundColor: tint + '14' }]}>
        <Ionicons name={icon} size={16} color={tint} />
      </View>
      <Text style={[styles.ovCount, { color: tint }]}>{count}</Text>
      <Text style={styles.ovLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  heroLogo: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  heroTitle: { fontSize: font.title, fontWeight: '800', color: colors.text },
  heroSub: { fontSize: font.caption, color: colors.textSecondary, marginTop: 4 },
  heroManage: { fontSize: font.small, color: colors.primary, marginTop: 6, fontWeight: '600' },
  aiChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  aiChipText: { color: colors.white, fontSize: font.tiny, fontWeight: '700' },

  overview: {
    backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg,
    marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  overviewTitle: { fontSize: font.body, fontWeight: '700', marginBottom: spacing.md, color: colors.text },
  ovStat: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  ovIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  ovCount: { fontSize: font.heading, fontWeight: '800', marginRight: spacing.sm, minWidth: 28 },
  ovLabel: { fontSize: font.caption, color: colors.textSecondary },

  footer: { fontSize: font.small, color: colors.textTertiary, textAlign: 'center', marginTop: spacing.md, paddingHorizontal: spacing.xl },
});
