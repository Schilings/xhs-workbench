import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useData } from '../data/DataContext';
import { Screen, SectionHeader, Card, StatCard, EmptyState, Badge, Ionicons } from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { formatMoney, ddlInfo } from '../utils/helpers';

export default function DashboardScreen({ navigation }) {
  const { db, account, accountName } = useData();

  // 关联订单是否已完成（钱已到手，档期自动视为完成）
  const isLinkedDone = (s) => {
    if (s.linkedOrderType === 'rebate') {
      const r = (db.rebates[account] || []).find(x => x.id === s.linkedOrderId);
      return r ? r.isRebated === 'yes' : false;
    }
    if (s.linkedOrderType === 'underwater') {
      const u = (db.underwater[account] || []).find(x => x.id === s.linkedOrderId);
      return u ? u.isPaid === 'yes' : false;
    }
    return false;
  };

  const stats = useMemo(() => {
    const rebates = db.rebates[account] || [];
    const underwater = db.underwater[account] || [];
    const schedules = db.schedules[account] || [];
    const cases = db.cases || [];

    const totalOrder = rebates.reduce((s, r) => s + (Number(r.orderAmount) || 0), 0);
    const rebateEarned = rebates
      .filter(r => r.isRebated === 'yes')
      .reduce((s, r) => s + (Number(r.orderAmount) || 0) * (Number(r.rebatePercent) || 0) / 100, 0);
    const underwaterTotal = underwater.reduce((s, u) => s + (Number(u.amount) || 0), 0);
    const unpaidUnderwater = underwater.filter(u => u.isPaid === 'no');
    const unpaidAmount = unpaidUnderwater.reduce((s, u) => s + (Number(u.amount) || 0), 0);
    const pendingSchedules = schedules.filter(s => s.status === 'pending' && !isLinkedDone(s));
    const overdueSchedules = pendingSchedules.filter(s => ddlInfo(s.ddl, s.status).cls === 'overdue');

    return {
      rebateCount: rebates.length,
      totalOrder,
      rebateEarned,
      underwaterCount: underwater.length,
      underwaterTotal,
      unpaidCount: unpaidUnderwater.length,
      unpaidAmount,
      caseCount: cases.length,
      pendingCount: pendingSchedules.length,
      overdueCount: overdueSchedules.length,
      blacklistCount: db.blacklist.length,
    };
  }, [db, account]);

  // DDL 提醒
  const ddlAlerts = useMemo(() => {
    const schedules = (db.schedules[account] || [])
      .filter(s => s.status === 'pending' && !isLinkedDone(s) && s.ddl)
      .map(s => ({ ...s, info: ddlInfo(s.ddl, s.status) }))
      .filter(s => s.info.cls === 'urgent' || s.info.cls === 'overdue' || s.info.cls === 'warning');
    const order = { overdue: 0, urgent: 1, warning: 2 };
    return schedules.sort((a, b) => order[a.info.cls] - order[b.info.cls]);
  }, [db, account]);

  const linkName = (s) => {
    if (!s.linkedOrder) return '';
    if (s.linkedOrderType === 'rebate') {
      const r = (db.rebates[account] || []).find(x => x.id === s.linkedOrderId);
      return r ? `关联返点单：${r.brand || r.prWechat} ${formatMoney(r.orderAmount)}` : '';
    }
    const u = (db.underwater[account] || []).find(x => x.id === s.linkedOrderId);
    return u ? `关联水下单：${u.prWechat} ${formatMoney(u.amount)}` : '';
  };

  // 待办事项
  const todos = useMemo(() => {
    const items = [];
    (db.rebates[account] || []).filter(r => r.isRebated === 'no').slice(0, 2).forEach(r =>
      items.push({ icon: 'cash-outline', tint: colors.warning, text: `待返点：${r.brand || r.prWechat} ${formatMoney(r.orderAmount)}` })
    );
    (db.underwater[account] || []).filter(u => u.isPaid === 'no').slice(0, 2).forEach(u =>
      items.push({ icon: 'card-outline', tint: colors.danger, text: `待结款：${u.prWechat} ${formatMoney(u.amount)}${u.paymentDate ? `（${u.paymentDate}）` : ''}` })
    );
    (db.schedules[account] || [])
      .filter(s => s.status === 'pending' && !isLinkedDone(s))
      .sort((a, b) => (a.ddl || '9999').localeCompare(b.ddl || '9999'))
      .slice(0, 3)
      .forEach(s => {
        const info = ddlInfo(s.ddl, s.status);
        items.push({ icon: 'calendar-outline', tint: colors.info, text: `${s.title}${info.cls !== 'none' && info.cls !== 'normal' ? `（${info.text}）` : ''}` });
      });
    return items;
  }, [db, account]);

  const alertIcon = { overdue: 'alert-circle', urgent: 'alarm', warning: 'time' };
  const alertBg = { overdue: '#FFEBEE', urgent: colors.primaryFaint, warning: colors.orangeSoft };
  const alertColor = { overdue: colors.danger, urgent: colors.primary, warning: colors.orange };

  const quickEntries = [
    { name: '返点记录', icon: 'cash-outline', screen: 'Rebate', tint: colors.warning },
    { name: '水下合作', icon: 'water-outline', screen: 'Underwater', tint: colors.blue },
    { name: '档期任务', icon: 'calendar-outline', screen: 'Schedule', tint: colors.info },
    { name: '案例库', icon: 'images-outline', screen: 'Cases', tint: colors.purple },
    { name: '避雷品牌', icon: 'shield-outline', screen: 'Blacklist', tint: colors.danger },
    { name: '写作助手', icon: 'color-wand-outline', screen: 'Writing', tint: colors.primary },
  ];

  const statItems = [
    { value: stats.rebateCount, label: '返点单数', icon: 'receipt-outline', tint: colors.primary },
    { value: formatMoney(stats.totalOrder), label: '下单总额', icon: 'cart-outline', tint: colors.primary },
    { value: formatMoney(stats.rebateEarned), label: '已获返点', icon: 'cash-outline', tint: colors.success },
    { value: stats.underwaterCount, label: '水下合作', icon: 'water-outline', tint: colors.blue },
    { value: formatMoney(stats.underwaterTotal), label: '合作总额', icon: 'wallet-outline', tint: colors.blue },
    { value: stats.unpaidCount, label: '未结款单数', icon: 'card-outline', tint: stats.unpaidCount > 0 ? colors.danger : colors.success },
    { value: formatMoney(stats.unpaidAmount), label: '待结款总额', icon: 'time-outline', tint: stats.unpaidAmount > 0 ? colors.danger : colors.success },
    { value: stats.caseCount, label: '案例库篇数', icon: 'images-outline', tint: colors.purple },
    { value: stats.pendingCount, label: '待完成档期', icon: 'calendar-outline', tint: stats.pendingCount > 0 ? colors.warning : colors.success },
    { value: stats.overdueCount, label: '已逾期档期', icon: 'warning-outline', tint: stats.overdueCount > 0 ? colors.danger : colors.success },
    { value: stats.blacklistCount, label: '避雷品牌', icon: 'shield-outline', tint: colors.danger },
  ];

  return (
    <Screen>
      {/* DDL 提醒 */}
      {ddlAlerts.length > 0 && (
        <View>
          <SectionHeader
            icon="alarm-outline"
            title="DDL 提醒"
            tint={colors.danger}
            right={ddlAlerts.length > 3 ? <Badge text={`${ddlAlerts.length} 条`} color={colors.danger} /> : null}
          />
          {ddlAlerts.slice(0, 3).map(s => (
            <TouchableOpacity
              key={s.id}
              style={[styles.alertItem, { backgroundColor: alertBg[s.info.cls], marginHorizontal: spacing.lg }]}
              onPress={() => navigation.navigate('Schedule')}
              activeOpacity={0.7}
            >
              <View style={[styles.alertIconWrap, { backgroundColor: colors.white }]}>
                <Ionicons name={alertIcon[s.info.cls]} size={18} color={alertColor[s.info.cls]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.alertTitle}>{s.title}</Text>
                <Text style={styles.alertText} numberOfLines={1}>
                  DDL {s.ddl}（{s.info.text}）{linkName(s)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* 数据总览 */}
      <SectionHeader icon="stats-chart-outline" title={`${accountName} 数据总览`} />
      <View style={styles.statsGrid}>
        {statItems.map((it, i) => (
          <StatCard key={i} value={it.value} label={it.label} icon={it.icon} tint={it.tint} />
        ))}
      </View>

      {/* 待办事项 */}
      <SectionHeader icon="list-outline" title="待办事项" subtitle="钱到手就自动消失" />
      <Card>
        {todos.length === 0 ? (
          <EmptyState icon="checkmark-done-outline" text="暂无待办事项" sub="该返点的返了、该结款的结了，真棒" />
        ) : (
          todos.map((item, i) => (
            <View key={i} style={[styles.todoItem, i < todos.length - 1 && styles.todoDivider]}>
              <View style={[styles.todoIconWrap, { backgroundColor: item.tint + '14' }]}>
                <Ionicons name={item.icon} size={16} color={item.tint} />
              </View>
              <Text style={styles.todoText} numberOfLines={1}>{item.text}</Text>
            </View>
          ))
        )}
      </Card>

      {/* 快捷入口 */}
      <SectionHeader icon="apps-outline" title="快捷入口" />
      <View style={styles.quickGrid}>
        {quickEntries.map(item => (
          <TouchableOpacity key={item.screen} style={styles.quickItem} onPress={() => navigation.navigate(item.screen)} activeOpacity={0.7}>
            <View style={[styles.quickIconWrap, { backgroundColor: item.tint + '14' }]}>
              <Ionicons name={item.icon} size={20} color={item.tint} />
            </View>
            <Text style={styles.quickName}>{item.name}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },

  // 待办
  todoItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  todoDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  todoIconWrap: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  todoText: { fontSize: font.body, color: colors.text, flex: 1 },

  // 快捷入口
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: spacing.lg, gap: spacing.sm },
  quickItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 150,
    flex: 1,
  },
  quickIconWrap: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  quickName: { fontSize: font.body, fontWeight: '600', color: colors.text },

  // DDL 提醒
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  alertIconWrap: {
    width: 36, height: 36, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', marginRight: spacing.md,
  },
  alertTitle: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  alertText: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 2 },
});
