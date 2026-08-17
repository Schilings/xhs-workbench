import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Switch, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import {
  Screen, Card, EmptyState, ModalBox, Field, TextField, RowActions, Badge,
  PrimaryButton, OutlineButton, confirmDelete, Ionicons,
} from '../components/ui';
import DateField from '../components/DateField';
import TimeField from '../components/TimeField';
import { colors, spacing, radius, font } from '../theme';
import { uid, todayStr, formatMoney, ddlInfo } from '../utils/helpers';
import { scheduleAlarm, cancelOrderAlarm, ensureNotificationPermission } from '../utils/notifications';

export default function ScheduleScreen() {
  const { db, account, addItem, updateItem, removeItem } = useData();
  const list = (db.schedules[account] || []).slice();
  const rebates = db.rebates[account] || [];
  const underwater = db.underwater[account] || [];

  const [modal, setModal] = useState({ visible: false, editing: null });
  const [form, setForm] = useState({});

  const openAdd = () => {
    setForm({ title: '', linkedOrderType: '', linkedOrderId: '', postDate: '', ddl: '', alarmTime: '09:00', status: 'pending', alarmEnabled: true, note: '' });
    setModal({ visible: true, editing: null });
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModal({ visible: true, editing: item });
  };

  // 根据关联订单金额排序，金额大优先
  const getOrderAmount = (s) => {
    if (s.linkedOrderType === 'rebate') {
      const r = rebates.find(x => x.id === s.linkedOrderId);
      return r ? Number(r.orderAmount) || 0 : 0;
    }
    if (s.linkedOrderType === 'underwater') {
      const u = underwater.find(x => x.id === s.linkedOrderId);
      return u ? Number(u.amount) || 0 : 0;
    }
    return 0;
  };

  const sorted = [...list].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
    const amtDiff = getOrderAmount(b) - getOrderAmount(a);
    if (amtDiff !== 0) return amtDiff;
    return (a.ddl || '9999').localeCompare(b.ddl || '9999');
  });

  const getOrderDesc = (s) => {
    if (s.linkedOrderType === 'rebate') {
      const r = rebates.find(x => x.id === s.linkedOrderId);
      return r ? `返点单 · ${r.brand || r.prWechat} · ${formatMoney(r.orderAmount)}` : null;
    }
    if (s.linkedOrderType === 'underwater') {
      const u = underwater.find(x => x.id === s.linkedOrderId);
      return u ? `水下单 · ${u.prWechat} · ${formatMoney(u.amount)}` : null;
    }
    return null;
  };

  const save = async () => {
    if (!form.title) { Alert.alert('提示', '请填写任务标题'); return; }
    if (!form.ddl) { Alert.alert('提示', '请填写DDL日期'); return; }
    const item = {
      ...form,
      id: modal.editing ? modal.editing.id : uid(),
    };

    // 设置闹钟（可自定义提醒时间点）
    if (form.alarmEnabled && form.ddl) {
      const time = form.alarmTime || '09:00';
      const perm = await ensureNotificationPermission();
      if (!perm.granted && perm.reason && perm.reason !== 'web' && perm.reason !== 'unsupported') {
        Alert.alert('无法设置闹钟', '请在系统设置中允许通知权限，才能使用 DDL 提醒功能');
      } else {
        await cancelOrderAlarm(item.id);
        const r = await scheduleAlarm({
          orderId: item.id,
          title: `DDL提醒：${item.title}`,
          body: getOrderDesc(item) || '今天有任务需要完成',
          alarmDate: `${form.ddl}T${time}:00`,
        });
        if (r && r.reason === 'unsupported') {
          Alert.alert('当前环境不支持系统闹钟', '请使用手机原生 App 开启 DDL 系统级闹钟提醒');
        }
      }
    } else {
      await cancelOrderAlarm(item.id);
    }

    if (modal.editing) updateItem('schedules')(item.id, item);
    else addItem('schedules')(item);
    setModal({ visible: false });
  };

  const toggleStatus = async (item) => {
    const next = item.status === 'done' ? 'pending' : 'done';
    // 恢复待办前检查：关联订单若已返点/已结款，则无需恢复
    if (next === 'pending' && item.linkedOrderType && item.linkedOrderId) {
      const linkedDone =
        item.linkedOrderType === 'rebate'
          ? (rebates.find(x => x.id === item.linkedOrderId) || {}).isRebated === 'yes'
          : (underwater.find(x => x.id === item.linkedOrderId) || {}).isPaid === 'yes';
      if (linkedDone) {
        Alert.alert('无需恢复', '关联的订单已返点/已结款，此档期任务已自动完成');
        return;
      }
    }
    updateItem('schedules')(item.id, { status: next });
    if (next === 'done') await cancelOrderAlarm(item.id);
  };

  const toggleAlarmBtn = async (item) => {
    const nextEnabled = !item.alarmEnabled;
    if (nextEnabled && item.ddl) {
      const time = item.alarmTime || '09:00';
      const perm = await ensureNotificationPermission();
      if (!perm.granted && perm.reason && perm.reason !== 'web' && perm.reason !== 'unsupported') {
        Alert.alert('无法设置闹钟', '请在系统设置中允许通知权限');
        return;
      }
      const r = await scheduleAlarm({
        orderId: item.id,
        title: `DDL提醒：${item.title}`,
        body: getOrderDesc(item) || '今天有任务需要完成',
        alarmDate: `${item.ddl}T${time}:00`,
      });
      if (r && r.reason === 'unsupported') {
        Alert.alert('当前环境不支持系统闹钟', '请使用手机原生 App 开启 DDL 系统级闹钟提醒');
        updateItem('schedules')(item.id, { alarmEnabled: false });
        return;
      }
    } else {
      await cancelOrderAlarm(item.id);
    }
    updateItem('schedules')(item.id, { alarmEnabled: nextEnabled });
  };

  const totalPending = list.filter(s => s.status === 'pending').length;
  const overdueCount = list.filter(s => s.status === 'pending' && ddlInfo(s.ddl, s.status).cls === 'overdue').length;

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      {/* 摘要 */}
      <Card>
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{totalPending}</Text>
            <Text style={styles.summaryLabel}>待完成</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: overdueCount > 0 ? colors.danger : colors.success }]}>{overdueCount}</Text>
            <Text style={styles.summaryLabel}>已逾期</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{list.length}</Text>
            <Text style={styles.summaryLabel}>全部档期</Text>
          </View>
        </View>
        <View style={styles.hintRow}>
          <Ionicons name="information-circle-outline" size={13} color={colors.textTertiary} />
          <Text style={styles.hintText}>已返点 / 已结款的单子会自动完成，不会出现在待办</Text>
        </View>
      </Card>

      <PrimaryButton title="添加档期任务" icon="add" onPress={openAdd} />

      {sorted.length === 0 ? (
        <Card>
          <EmptyState icon="calendar-outline" text="暂无档期任务" sub="可关联返点单或水下单，按金额自动排序优先级" />
        </Card>
      ) : (
        sorted.map((s) => {
          const info = ddlInfo(s.ddl, s.status);
          const orderDesc = getOrderDesc(s);
          const amount = getOrderAmount(s);
          const done = s.status === 'done';
          const badge = done
            ? { text: '已完成', icon: 'checkmark-circle', color: colors.success, bg: colors.success + '14' }
            : info.cls === 'overdue'
              ? { text: '已逾期', icon: 'alert-circle', color: colors.danger, bg: colors.danger + '14' }
              : info.cls === 'urgent'
                ? { text: '今天截止', icon: 'alarm', color: colors.danger, bg: colors.danger + '14' }
                : info.cls === 'warning'
                  ? { text: info.text, icon: 'time', color: colors.warning, bg: colors.warning + '14' }
                  : { text: '待完成', icon: 'calendar-outline', color: colors.info, bg: colors.info + '14' };
          return (
            <Card key={s.id}>
              <View style={styles.rowTop}>
                <View style={{ flex: 1, marginRight: spacing.sm }}>
                  <Text style={[styles.itemTitle, done && styles.itemTitleDone]} numberOfLines={1}>{s.title}</Text>
                  {orderDesc ? (
                    <View style={styles.orderRow}>
                      <Ionicons name={s.linkedOrderType === 'rebate' ? 'cash-outline' : 'water-outline'} size={12} color={colors.primary} />
                      <Text style={styles.orderDesc}>{orderDesc}</Text>
                    </View>
                  ) : null}
                </View>
                <Badge text={badge.text} icon={badge.icon} color={badge.color} bg={badge.bg} />
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaChip}>
                  <Ionicons name="megaphone-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.metaText}>发布 {s.postDate || '-'}</Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="alarm-outline" size={12} color={info.cls === 'overdue' ? colors.danger : colors.textSecondary} />
                  <Text style={styles.metaText}>DDL {s.ddl || '-'}</Text>
                </View>
              </View>

              {amount > 0 && (
                <View style={styles.amountTag}>
                  <Ionicons name="diamond-outline" size={12} color={colors.purple} />
                  <Text style={styles.amountText}>关联金额 {formatMoney(amount)}，金额大优先</Text>
                </View>
              )}
              {s.note ? <Text style={styles.itemNote}>{s.note}</Text> : null}

              <View style={styles.actions}>
                <View style={styles.leftActions}>
                  <OutlineButton
                    title={done ? '恢复待办' : '标记完成'}
                    icon={done ? 'refresh-outline' : 'checkmark-outline'}
                    small
                    onPress={() => toggleStatus(s)}
                  />
                  <TouchableOpacity
                    style={[styles.alarmBtn, s.alarmEnabled && styles.alarmBtnOn]}
                    onPress={() => toggleAlarmBtn(s)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={s.alarmEnabled ? 'notifications' : 'notifications-off-outline'}
                      size={15}
                      color={s.alarmEnabled ? colors.success : colors.textSecondary}
                    />
                    <Text style={[styles.alarmBtnText, s.alarmEnabled && styles.alarmBtnTextOn]}>
                      {s.alarmEnabled ? '提醒开' : '提醒关'}
                    </Text>
                  </TouchableOpacity>
                </View>
                <RowActions
                  onEdit={() => openEdit(s)}
                  onDelete={() => { cancelOrderAlarm(s.id); confirmDelete(() => removeItem('schedules')(s.id), '确定删除这个档期任务吗？'); }}
                />
              </View>
            </Card>
          );
        })
      )}

      <ModalBox
        visible={modal.visible}
        title={modal.editing ? '编辑档期任务' : '添加档期任务'}
        onClose={() => setModal({ visible: false })}
      >
        <Field label="任务标题" required>
          <TextField value={form.title || ''} onChangeText={v => setForm(f => ({ ...f, title: v }))} placeholder="如：完美日记图文发布" />
        </Field>
        <Field label="关联订单（决定优先级）">
          <View style={styles.orderPicker}>
            {[
              { v: '', label: '不关联', icon: 'link-outline' },
              { v: 'rebate', label: '返点单', icon: 'cash-outline' },
              { v: 'underwater', label: '水下单', icon: 'water-outline' },
            ].map(opt => {
              const active = form.linkedOrderType === opt.v;
              return (
                <TouchableOpacity key={opt.v} style={[styles.orderOpt, active && styles.orderOptActive]} onPress={() => setForm(f => ({ ...f, linkedOrderType: opt.v, linkedOrderId: '' }))} activeOpacity={0.8}>
                  <Ionicons name={opt.icon} size={13} color={active ? colors.white : colors.textSecondary} style={{ marginRight: 3 }} />
                  <Text style={[styles.orderOptText, active && styles.orderOptTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Field>
        {form.linkedOrderType ? (
          <Field label="选择具体订单（金额大优先级高）">
            <View style={styles.orderList}>
              {(form.linkedOrderType === 'rebate' ? rebates : underwater)
                .slice()
                .sort((a, b) => (Number(b.orderAmount || b.amount) || 0) - (Number(a.orderAmount || a.amount) || 0))
                .map(o => {
                  const amt = form.linkedOrderType === 'rebate' ? o.orderAmount : o.amount;
                  const label = form.linkedOrderType === 'rebate'
                    ? `${o.brand || o.prWechat} · ${formatMoney(o.orderAmount)}`
                    : `${o.prWechat} · ${formatMoney(o.amount)}`;
                  const active = form.linkedOrderId === o.id;
                  return (
                    <TouchableOpacity key={o.id} style={[styles.orderItem, active && styles.orderItemActive]} onPress={() => setForm(f => ({ ...f, linkedOrderId: o.id }))} activeOpacity={0.8}>
                      <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={15} color={active ? colors.primary : colors.textTertiary} style={{ marginRight: 6 }} />
                      <Text style={[styles.orderItemText, active && styles.orderItemTextActive]} numberOfLines={1}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              {(form.linkedOrderType === 'rebate' ? rebates : underwater).length === 0 && (
                <Text style={styles.hint}>暂无{form.linkedOrderType === 'rebate' ? '返点' : '水下'}记录，请先到对应页面添加</Text>
              )}
            </View>
          </Field>
        ) : null}
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <Field label="发布日期">
              <DateField value={form.postDate || ''} onChange={v => setForm(f => ({ ...f, postDate: v }))} placeholder="选择发布日期" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="DDL截止日期" required>
              <DateField value={form.ddl || ''} onChange={v => setForm(f => ({ ...f, ddl: v }))} placeholder="选择截止日期" />
            </Field>
          </View>
        </View>
        <View style={styles.alarmRow}>
          <View style={styles.alarmRowLeft}>
            <Ionicons name={form.alarmEnabled ? 'notifications' : 'notifications-off-outline'} size={16} color={colors.primary} />
            <Text style={styles.alarmLabel}>手机闹钟提醒（DDL 当天）</Text>
          </View>
          <Switch value={!!form.alarmEnabled} onValueChange={v => setForm(f => ({ ...f, alarmEnabled: v }))} trackColor={{ true: colors.primary }} thumbColor={colors.white} />
        </View>
        {form.alarmEnabled ? (
          <View style={styles.alarmTimeRow}>
            <Text style={styles.alarmTimeLabel}>提醒时间点</Text>
            <View style={styles.alarmTimePicker}>
              <TimeField value={form.alarmTime || '09:00'} onChange={v => setForm(f => ({ ...f, alarmTime: v }))} placeholder="选择时间" />
            </View>
          </View>
        ) : null}
        <Text style={styles.alarmHint}>手机原生 App 会设置系统级闹钟；Web 预览版为浏览器内提醒（需保持页面打开）。</Text>
        <Field label="备注">
          <TextField value={form.note || ''} onChangeText={v => setForm(f => ({ ...f, note: v }))} placeholder="注意事项、素材要求..." multiline />
        </Field>
        <PrimaryButton title={form.alarmEnabled && form.ddl ? '保存并设置闹钟' : '保存'} icon="checkmark" onPress={save} />
      </ModalBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // 摘要
  summary: { flexDirection: 'row', alignItems: 'center' },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: font.title, fontWeight: '800', color: colors.text },
  summaryLabel: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 4 },
  summaryDivider: { width: 1, height: 34, backgroundColor: colors.divider },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider, gap: 5 },
  hintText: { fontSize: font.tiny, color: colors.textTertiary },

  // 列表卡片
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  itemTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  itemTitleDone: { color: colors.textSecondary, textDecorationLine: 'line-through' },
  orderRow: { flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 4 },
  orderDesc: { fontSize: font.small, color: colors.primary },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, gap: 4 },
  metaText: { fontSize: font.tiny, color: colors.textSecondary },
  amountTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.purpleSoft, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 5, marginTop: spacing.sm, alignSelf: 'flex-start', gap: 4 },
  amountText: { fontSize: font.tiny, color: colors.purple },
  itemNote: { fontSize: font.small, color: colors.textSecondary, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.sm, lineHeight: 18 },

  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  leftActions: { flexDirection: 'row', gap: 6 },
  alarmBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  alarmBtnOn: { backgroundColor: colors.success + '14' },
  alarmBtnText: { fontSize: font.tiny, fontWeight: '600', color: colors.textSecondary },
  alarmBtnTextOn: { color: colors.success },

  // 表单
  orderPicker: { flexDirection: 'row', gap: 6 },
  orderOpt: {
    flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 9, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
  },
  orderOptActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  orderOptText: { fontSize: font.tiny, color: colors.textSecondary },
  orderOptTextActive: { color: colors.white, fontWeight: '700' },
  orderList: { marginTop: spacing.xs, gap: 4 },
  orderItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  orderItemActive: { backgroundColor: colors.primaryFaint, borderColor: colors.primary },
  orderItemText: { fontSize: font.caption, color: colors.text, flex: 1 },
  orderItemTextActive: { color: colors.primary, fontWeight: '600' },
  formRow: { flexDirection: 'row', gap: spacing.sm },
  alarmRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: spacing.xs, backgroundColor: colors.primaryFaint, borderRadius: radius.md, padding: spacing.md,
  },
  alarmRowLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alarmLabel: { fontSize: font.caption, fontWeight: '600', color: colors.primary },
  alarmTimeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs },
  alarmTimeLabel: { fontSize: font.caption, color: colors.textSecondary, fontWeight: '600' },
  alarmTimePicker: { width: 140 },
  alarmHint: { fontSize: font.tiny, color: colors.textTertiary, lineHeight: 16, marginTop: spacing.xs },
  hint: { fontSize: font.tiny, color: colors.textTertiary, lineHeight: 16 },
});
