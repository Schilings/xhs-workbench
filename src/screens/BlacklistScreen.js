import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import {
  Screen, Card, EmptyState, ModalBox, Field, TextField, RowActions, Badge,
  PrimaryButton, Segmented, confirmDelete, Ionicons,
} from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { uid, todayStr } from '../utils/helpers';

const severityMap = {
  high: { label: '严重', icon: 'alert-circle', color: colors.danger, bg: colors.danger + '14' },
  medium: { label: '中等', icon: 'help-circle', color: colors.warning, bg: colors.warning + '14' },
  low: { label: '轻微', icon: 'information-circle', color: colors.success, bg: colors.success + '14' },
};

export default function BlacklistScreen() {
  const { db, addBlacklist, updateBlacklist, removeBlacklist } = useData();
  const list = db.blacklist || [];

  const [modal, setModal] = useState({ visible: false, editing: null });
  const [form, setForm] = useState({});

  const openAdd = () => {
    setForm({ brand: '', reason: '', severity: 'high', date: todayStr() });
    setModal({ visible: true, editing: null });
  };

  const openEdit = (item) => {
    setForm({ ...item });
    setModal({ visible: true, editing: item });
  };

  const save = () => {
    if (!form.brand) { Alert.alert('提示', '请填写品牌名称'); return; }
    if (!form.reason) { Alert.alert('提示', '请填写避雷原因'); return; }
    const item = { ...form, id: modal.editing ? modal.editing.id : uid() };
    if (modal.editing) updateBlacklist(item.id, item);
    else addBlacklist(item);
    setModal({ visible: false });
  };

  const sorted = [...list].sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return (order[a.severity] ?? 3) - (order[b.severity] ?? 3);
  });

  return (
    <Screen>
      <View style={{ marginTop: spacing.md }}>
        <PrimaryButton title="添加避雷品牌" icon="add" onPress={openAdd} />
      </View>

      {sorted.length === 0 ? (
        <Card>
          <EmptyState icon="shield-checkmark-outline" text="暂无避雷品牌" sub="遇到坑货品牌就记下来，下次不接" />
        </Card>
      ) : (
        sorted.map((b) => {
          const sev = severityMap[b.severity] || severityMap.medium;
          return (
            <Card key={b.id}>
              <View style={styles.rowTop}>
                <Text style={styles.brand}>{b.brand}</Text>
                <Badge text={sev.label} icon={sev.icon} color={sev.color} bg={sev.bg} />
              </View>
              <Text style={styles.reason}>{b.reason}</Text>
              <View style={styles.dateRow}>
                <Ionicons name="calendar-outline" size={12} color={colors.textTertiary} />
                <Text style={styles.date}>{b.date || '-'}</Text>
              </View>
              <View style={styles.actions}>
                <RowActions
                  onEdit={() => openEdit(b)}
                  onDelete={() => confirmDelete(() => removeBlacklist(b.id), '确定移除该避雷品牌吗？')}
                />
              </View>
            </Card>
          );
        })
      )}

      <ModalBox
        visible={modal.visible}
        title={modal.editing ? '编辑避雷品牌' : '添加避雷品牌'}
        onClose={() => setModal({ visible: false })}
      >
        <Field label="品牌名称" required>
          <TextField value={form.brand || ''} onChangeText={v => setForm(f => ({ ...f, brand: v }))} placeholder="品牌名称" />
        </Field>
        <Field label="避雷原因" required>
          <TextField value={form.reason || ''} onChangeText={v => setForm(f => ({ ...f, reason: v }))} placeholder="如：不结款、PR态度差、虚假宣传..." multiline />
        </Field>
        <Field label="严重程度">
          <Segmented
            value={form.severity}
            onChange={v => setForm(f => ({ ...f, severity: v }))}
            options={[
              { label: '严重', value: 'high' },
              { label: '中等', value: 'medium' },
              { label: '轻微', value: 'low' },
            ]}
          />
        </Field>
        <Field label="添加日期">
          <TextField value={form.date || ''} onChangeText={v => setForm(f => ({ ...f, date: v }))} placeholder="YYYY-MM-DD" />
        </Field>
        <PrimaryButton title="保存" icon="checkmark" onPress={save} />
      </ModalBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  brand: { fontSize: font.heading, fontWeight: '700', color: colors.text, flex: 1, marginRight: spacing.sm },
  reason: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 20, marginTop: 2 },
  dateRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm, gap: 4 },
  date: { fontSize: font.tiny, color: colors.textTertiary },
  actions: { alignItems: 'flex-end', marginTop: spacing.xs },
});
