import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import {
  Screen, Card, EmptyState, ModalBox, Field, TextField, RowActions, Badge,
  PrimaryButton, OutlineButton, confirmDelete, Ionicons,
} from '../components/ui';
import DateField from '../components/DateField';
import { colors, spacing, radius, font } from '../theme';
import { formatMoney, uid, todayStr, ddlInfo } from '../utils/helpers';

// 水下合作：只记 PR微信名/微信号 + 金额 + 是否打款
export default function UnderwaterScreen() {
  const { db, account, addItem, updateItem, removeItem, completeLinkedSchedules } = useData();
  const list = db.underwater[account] || [];

  const [modal, setModal] = useState({ visible: false, editing: null });
  const [form, setForm] = useState({});

  const openAdd = () => {
    setForm({ prWechat: '', amount: '', type: '', date: todayStr(), isPaid: 'no', paymentDate: '', note: '' });
    setModal({ visible: true, editing: null });
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModal({ visible: true, editing: item });
  };

  const save = () => {
    if (!form.prWechat) { Alert.alert('提示', '请填写PR微信名称'); return; }
    if (!form.amount) { Alert.alert('提示', '请填写合作金额'); return; }
    const wasPaid = modal.editing ? modal.editing.isPaid : 'no';
    const item = {
      ...form,
      id: modal.editing ? modal.editing.id : uid(),
      amount: Number(form.amount),
    };
    if (modal.editing) updateItem('underwater')(item.id, item);
    else addItem('underwater')(item);
    // 已打款 → 自动完成关联档期并清理待办
    if (item.isPaid === 'yes' && wasPaid !== 'yes') {
      completeLinkedSchedules('underwater', item.id);
    }
    setModal({ visible: false });
  };

  const togglePaid = (item) => {
    const next = item.isPaid === 'yes' ? 'no' : 'yes';
    updateItem('underwater')(item.id, {
      isPaid: next,
      paymentDate: next === 'yes' ? item.paymentDate || todayStr() : item.paymentDate,
    });
    if (next === 'yes') completeLinkedSchedules('underwater', item.id);
  };

  // 按未结款优先排序
  const sorted = [...list].sort((a, b) => {
    if (a.isPaid !== b.isPaid) return a.isPaid === 'no' ? -1 : 1;
    return (b.date || '').localeCompare(a.date || '');
  });

  const total = list.reduce((s, u) => s + (Number(u.amount) || 0), 0);
  const paidTotal = list.filter(u => u.isPaid === 'yes').reduce((s, u) => s + (Number(u.amount) || 0), 0);
  const unpaidTotal = total - paidTotal;

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      {/* 金额摘要 */}
      <Card>
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{list.length}</Text>
            <Text style={styles.summaryLabel}>合作单数</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{formatMoney(total)}</Text>
            <Text style={styles.summaryLabel}>合作总额</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: colors.success }]}>{formatMoney(paidTotal)}</Text>
            <Text style={styles.summaryLabel}>已打款</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: unpaidTotal > 0 ? colors.danger : colors.success }]}>{formatMoney(unpaidTotal)}</Text>
            <Text style={styles.summaryLabel}>待结款</Text>
          </View>
        </View>
        {unpaidTotal > 0 && (
          <View style={styles.pendingRow}>
            <Ionicons name="card-outline" size={13} color={colors.danger} />
            <Text style={styles.pendingText}>还有 {formatMoney(unpaidTotal)} 未到账，记得催款</Text>
          </View>
        )}
      </Card>

      <PrimaryButton title="添加水下合作" icon="add" onPress={openAdd} />

      {sorted.length === 0 ? (
        <Card>
          <EmptyState icon="water-outline" text="暂无水下合作记录" sub="只记 PR 微信、金额和打款状态，简单不占地" />
        </Card>
      ) : (
        sorted.map((u) => {
          const overdue = u.isPaid === 'no' && u.paymentDate && ddlInfo(u.paymentDate, 'pending').cls === 'overdue';
          const paid = u.isPaid === 'yes';
          const badge = paid
            ? { text: '已打款', icon: 'checkmark-circle', color: colors.success, bg: colors.success + '14' }
            : overdue
              ? { text: '结款逾期', icon: 'alert-circle', color: colors.danger, bg: colors.danger + '14' }
              : { text: '未打款', icon: 'time', color: colors.warning, bg: colors.warning + '14' };
          return (
            <Card key={u.id}>
              <View style={styles.rowTop}>
                <View style={{ flex: 1, marginRight: spacing.sm }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>{u.prWechat}</Text>
                  <Text style={styles.amount}>¥ {formatMoney(u.amount)}</Text>
                </View>
                <Badge text={badge.text} icon={badge.icon} color={badge.color} bg={badge.bg} />
              </View>
              <View style={styles.metaRow}>
                {u.type ? (
                  <View style={styles.metaChip}>
                    <Ionicons name="film-outline" size={12} color={colors.textSecondary} />
                    <Text style={styles.metaText}>{u.type}</Text>
                  </View>
                ) : null}
                {u.date ? (
                  <View style={styles.metaChip}>
                    <Ionicons name="calendar-outline" size={12} color={colors.textSecondary} />
                    <Text style={styles.metaText}>合作 {u.date}</Text>
                  </View>
                ) : null}
              </View>
              {u.isPaid === 'yes' && u.paymentDate && (
                <View style={styles.dateRow}>
                  <Ionicons name="checkmark-circle-outline" size={12} color={colors.success} />
                  <Text style={[styles.dateText, { color: colors.success }]}>打款 {u.paymentDate}</Text>
                </View>
              )}
              {u.isPaid === 'no' && u.paymentDate && (
                <View style={styles.dateRow}>
                  <Ionicons name="time-outline" size={12} color={colors.textTertiary} />
                  <Text style={styles.dateText}>预计结款 {u.paymentDate}</Text>
                </View>
              )}
              {u.note ? <Text style={styles.itemNote}>{u.note}</Text> : null}
              <View style={styles.actions}>
                <OutlineButton
                  title={paid ? '撤销打款' : '标记已打款'}
                  icon={paid ? 'arrow-undo-outline' : 'checkmark-done-outline'}
                  small
                  style={{ flex: 1, marginRight: spacing.sm }}
                  onPress={() => togglePaid(u)}
                />
                <RowActions
                  onEdit={() => openEdit(u)}
                  onDelete={() => confirmDelete(() => removeItem('underwater')(u.id), '确定删除这条水下合作记录吗？')}
                />
              </View>
            </Card>
          );
        })
      )}

      <ModalBox
        visible={modal.visible}
        title={modal.editing ? '编辑水下合作' : '添加水下合作'}
        onClose={() => setModal({ visible: false })}
      >
        <Field label="PR微信名 / 微信号" required>
          <TextField value={form.prWechat || ''} onChangeText={v => setForm(f => ({ ...f, prWechat: v }))} placeholder="只记录PR的微信名或微信号" />
        </Field>
        <Field label="合作金额 (¥)" required>
          <TextField value={form.amount !== '' && form.amount != null ? String(form.amount) : ''} onChangeText={v => setForm(f => ({ ...f, amount: v }))} placeholder="如 3000" keyboardType="numeric" />
        </Field>
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <Field label="合作形式">
              <TextField value={form.type || ''} onChangeText={v => setForm(f => ({ ...f, type: v }))} placeholder="图文/视频/直播" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="合作日期">
              <DateField value={form.date || ''} onChange={v => setForm(f => ({ ...f, date: v }))} placeholder="选择合作日期" />
            </Field>
          </View>
        </View>
        <Field label="结款状态">
          <View style={styles.segRow}>
            {[{ v: 'no', label: '未打款', icon: 'time' }, { v: 'yes', label: '已打款', icon: 'checkmark-circle' }].map(opt => {
              const active = form.isPaid === opt.v;
              return (
                <TouchableOpacity key={opt.v} style={[styles.segBtn, active && styles.segBtnActive]} onPress={() => setForm(f => ({ ...f, isPaid: opt.v }))} activeOpacity={0.8}>
                  <Ionicons name={opt.icon} size={14} color={active ? colors.white : colors.textSecondary} style={{ marginRight: 4 }} />
                  <Text style={[styles.segText, active && styles.segTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Field>
        <Field label="结款时间 / 预计结款时间">
          <DateField value={form.paymentDate || ''} onChange={v => setForm(f => ({ ...f, paymentDate: v }))} placeholder="选择结款时间（对私打款或云账户到账较慢）" />
        </Field>
        <Field label="备注">
          <TextField value={form.note || ''} onChangeText={v => setForm(f => ({ ...f, note: v }))} placeholder="打款方式、云账户等补充信息..." multiline />
        </Field>
        <PrimaryButton title="保存" icon="checkmark" onPress={save} />
      </ModalBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // 摘要
  summary: { flexDirection: 'row', alignItems: 'center' },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryValue: { fontSize: font.heading, fontWeight: '800', color: colors.text },
  summaryLabel: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 4 },
  summaryDivider: { width: 1, height: 32, backgroundColor: colors.divider },
  pendingRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: spacing.md, paddingTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.divider, gap: 5,
  },
  pendingText: { fontSize: font.small, color: colors.danger },

  // 列表卡片
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  itemTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  amount: { fontSize: font.body, fontWeight: '700', color: colors.primary, marginTop: 2 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, gap: 4 },
  metaText: { fontSize: font.tiny, color: colors.textSecondary },
  dateRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: 4 },
  dateText: { fontSize: font.tiny, color: colors.textTertiary },
  itemNote: { fontSize: font.small, color: colors.textSecondary, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.sm, lineHeight: 18 },

  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },

  // 表单
  formRow: { flexDirection: 'row', gap: spacing.sm },
  segRow: { flexDirection: 'row', gap: spacing.sm },
  segBtn: {
    flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
  },
  segBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  segText: { fontSize: font.caption, color: colors.textSecondary },
  segTextActive: { color: colors.white, fontWeight: '700' },
});
