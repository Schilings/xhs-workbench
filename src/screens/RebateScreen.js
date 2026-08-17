import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import {
  Screen, Card, EmptyState, ModalBox, Field, TextField, RowActions, Badge,
  PrimaryButton, OutlineButton, confirmDelete, Ionicons,
} from '../components/ui';
import DateField from '../components/DateField';
import { colors, spacing, radius, font } from '../theme';
import { formatMoney, uid, todayStr } from '../utils/helpers';

export default function RebateScreen() {
  const { db, account, addItem, updateItem, removeItem, completeLinkedSchedules } = useData();
  const list = db.rebates[account] || [];

  const [modal, setModal] = useState({ visible: false, editing: null });
  const [form, setForm] = useState({});

  const openAdd = () => {
    setForm({ brand: '', prWechat: '', rebatePercent: '', orderAmount: '', isRebated: 'no', date: todayStr(), note: '' });
    setModal({ visible: true, editing: null });
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModal({ visible: true, editing: item });
  };

  const save = () => {
    if (!form.brand && !form.prWechat) { Alert.alert('提示', '请填写品牌或PR微信名称'); return; }
    const wasRebated = modal.editing ? modal.editing.isRebated : 'no';
    const item = {
      ...form,
      id: modal.editing ? modal.editing.id : uid(),
      rebatePercent: form.rebatePercent === '' ? null : Number(form.rebatePercent),
      orderAmount: form.orderAmount === '' ? null : Number(form.orderAmount),
    };
    if (modal.editing) updateItem('rebates')(item.id, item);
    else addItem('rebates')(item);
    // 已返点 → 自动完成关联档期并清理待办
    if (item.isRebated === 'yes' && wasRebated !== 'yes') {
      completeLinkedSchedules('rebate', item.id);
    }
    setModal({ visible: false });
  };

  const toggleRebated = (item) => {
    const next = item.isRebated === 'yes' ? 'no' : 'yes';
    updateItem('rebates')(item.id, { isRebated: next });
    if (next === 'yes') completeLinkedSchedules('rebate', item.id);
  };

  const totals = list.reduce((s, r) => s + (Number(r.orderAmount) || 0), 0);
  const earned = list
    .filter(r => r.isRebated === 'yes')
    .reduce((s, r) => s + (Number(r.orderAmount) || 0) * (Number(r.rebatePercent) || 0) / 100, 0);
  const pendingCount = list.filter(r => r.isRebated !== 'yes').length;

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      {/* 收益摘要 */}
      <Card>
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{list.length}</Text>
            <Text style={styles.summaryLabel}>返点单数</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{formatMoney(totals)}</Text>
            <Text style={styles.summaryLabel}>下单总额</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryValue, { color: colors.success }]}>{formatMoney(earned)}</Text>
            <Text style={styles.summaryLabel}>已获返点</Text>
          </View>
        </View>
        {pendingCount > 0 && (
          <View style={styles.pendingRow}>
            <Ionicons name="time-outline" size={13} color={colors.warning} />
            <Text style={styles.pendingText}>{pendingCount} 单待返点，到手后会自动从待办消失</Text>
          </View>
        )}
      </Card>

      <PrimaryButton title="添加返点记录" icon="add" onPress={openAdd} />

      {list.length === 0 ? (
        <Card>
          <EmptyState icon="cash-outline" text="暂无返点记录" sub="记录平台合作的返点单，金额自动汇总" />
        </Card>
      ) : (
        list.map((r) => {
          const rebateAmount = (Number(r.orderAmount) || 0) * (Number(r.rebatePercent) || 0) / 100;
          const done = r.isRebated === 'yes';
          return (
            <Card key={r.id}>
              <View style={styles.rowTop}>
                <Text style={styles.itemTitle} numberOfLines={1}>{r.brand || '未填品牌'}</Text>
                <Badge
                  text={done ? '已返点' : '未返点'}
                  icon={done ? 'checkmark-circle' : 'time'}
                  color={done ? colors.success : colors.warning}
                  bg={done ? colors.success + '14' : colors.warning + '14'}
                />
              </View>
              <View style={styles.metaRow}>
                <View style={styles.metaChip}>
                  <Ionicons name="at-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.metaText}>{r.prWechat || '-'}</Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="percent-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.metaText}>{r.rebatePercent ? r.rebatePercent + '%' : '-'}</Text>
                </View>
                <View style={styles.metaChip}>
                  <Ionicons name="bag-handle-outline" size={12} color={colors.textSecondary} />
                  <Text style={styles.metaText}>{formatMoney(r.orderAmount)}</Text>
                </View>
              </View>
              {rebateAmount > 0 && (
                <Text style={styles.rebateAmt}>预计返点 <Text style={styles.rebateAmtNum}>{formatMoney(rebateAmount)}</Text></Text>
              )}
              {r.date ? (
                <View style={styles.dateRow}>
                  <Ionicons name="calendar-outline" size={12} color={colors.textTertiary} />
                  <Text style={styles.dateText}>下单 {r.date}</Text>
                </View>
              ) : null}
              {r.note ? <Text style={styles.itemNote}>{r.note}</Text> : null}
              <View style={styles.actions}>
                <OutlineButton
                  title={done ? '撤销返点' : '标记已返点'}
                  icon={done ? 'arrow-undo-outline' : 'checkmark-done-outline'}
                  small
                  style={{ flex: 1, marginRight: spacing.sm }}
                  onPress={() => toggleRebated(r)}
                />
                <RowActions
                  onEdit={() => openEdit(r)}
                  onDelete={() => confirmDelete(() => removeItem('rebates')(r.id), '确定删除这条返点记录吗？')}
                />
              </View>
            </Card>
          );
        })
      )}

      <ModalBox
        visible={modal.visible}
        title={modal.editing ? '编辑返点记录' : '添加返点记录'}
        onClose={() => setModal({ visible: false })}
      >
        <Field label="品牌名称">
          <TextField value={form.brand || ''} onChangeText={v => setForm(f => ({ ...f, brand: v }))} placeholder="如：完美日记" />
        </Field>
        <Field label="PR微信名称" required>
          <TextField value={form.prWechat || ''} onChangeText={v => setForm(f => ({ ...f, prWechat: v }))} placeholder="PR的微信号/昵称" />
        </Field>
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <Field label="返点百分比 (%)">
              <TextField value={form.rebatePercent !== null && form.rebatePercent !== undefined && form.rebatePercent !== '' ? String(form.rebatePercent) : ''} onChangeText={v => setForm(f => ({ ...f, rebatePercent: v }))} placeholder="如 15" keyboardType="numeric" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="下单金额 (¥)">
              <TextField value={form.orderAmount !== null && form.orderAmount !== undefined && form.orderAmount !== '' ? String(form.orderAmount) : ''} onChangeText={v => setForm(f => ({ ...f, orderAmount: v }))} placeholder="如 5000" keyboardType="numeric" />
            </Field>
          </View>
        </View>
        <Field label="返点状态">
          <View style={styles.segRow}>
            {[{ v: 'no', label: '未返点', icon: 'time' }, { v: 'yes', label: '已返点', icon: 'checkmark-circle' }].map(opt => {
              const active = form.isRebated === opt.v;
              return (
                <TouchableOpacity key={opt.v} style={[styles.segBtn, active && styles.segBtnActive]} onPress={() => setForm(f => ({ ...f, isRebated: opt.v }))} activeOpacity={0.8}>
                  <Ionicons name={opt.icon} size={14} color={active ? colors.white : colors.textSecondary} style={{ marginRight: 4 }} />
                  <Text style={[styles.segText, active && styles.segTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Field>
        <Field label="下单日期">
          <DateField value={form.date || ''} onChange={v => setForm(f => ({ ...f, date: v }))} placeholder="选择下单日期" />
        </Field>
        <Field label="备注">
          <TextField value={form.note || ''} onChangeText={v => setForm(f => ({ ...f, note: v }))} placeholder="补充信息..." multiline />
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
  summaryValue: { fontSize: font.title, fontWeight: '800', color: colors.text },
  summaryLabel: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 4 },
  summaryDivider: { width: 1, height: 34, backgroundColor: colors.divider },
  pendingRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: spacing.md, paddingTop: spacing.md,
    borderTopWidth: 1, borderTopColor: colors.divider, gap: 5,
  },
  pendingText: { fontSize: font.small, color: colors.warning },

  // 列表卡片
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  itemTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text, flex: 1, marginRight: spacing.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metaChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4, gap: 4 },
  metaText: { fontSize: font.tiny, color: colors.textSecondary },
  rebateAmt: { fontSize: font.caption, marginTop: spacing.sm },
  rebateAmtNum: { color: colors.primary, fontWeight: '700' },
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
