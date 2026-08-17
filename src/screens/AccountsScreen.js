// ============================================================
// 账号管理：罗列所有账号、点击切换（当前高亮）、添加 / 重命名 / 删除
// 账号之间共享：案例库、词库、风格合集、人设、AI 配置
// 账号之间独立：返点、水下合作、档期与 DDL、数据总览
// ============================================================
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import {
  Screen, Card, CardTitle, ModalBox, Field, TextField,
  PrimaryButton, OutlineButton, confirmDelete, Ionicons,
} from '../components/ui';
import { colors, spacing, radius, font } from '../theme';

export default function AccountsScreen() {
  const { db, account, switchAccount, renameAccount, addAccount, removeAccount } = useData();
  const [modal, setModal] = useState({ visible: false, editing: null });
  const [name, setName] = useState('');

  const accounts = Object.entries(db.accountNames || {});

  const openAdd = () => { setName(''); setModal({ visible: true, editing: null }); };
  const openRename = (id) => { setName(db.accountNames[id] || ''); setModal({ visible: true, editing: id }); };

  const save = () => {
    const n = name.trim();
    if (!n) { Alert.alert('请输入账号名称', '请填写账号名称后再保存'); return; }
    if (modal.editing) renameAccount(modal.editing, n);
    else addAccount(n);
    setModal({ visible: false });
  };

  const doDelete = (id) => {
    if (accounts.length <= 1) {
      confirmDelete(() => {}, '至少要保留一个账号，无法删除');
      return;
    }
    confirmDelete(() => {
      removeAccount(id);
      Alert.alert('已删除', '该账号及其返点 / 水下 / 档期数据已移除');
    }, '确定删除这个账号吗？删除后该账号的返点、水下合作、档期数据会一并清除（案例库、词库、风格等共享数据不受影响）');
  };

  return (
    <Screen>
      <Card>
        <CardTitle title="账号管理" icon="people-outline" subtitle="点任意账号即可切换；当前账号以高亮显示" />
        <Text style={styles.hint}>所有账号共享：案例库、词库、风格合集、人设、AI 配置。{'\n'}各账号独立：返点、水下合作、档期 DDL、数据总览。</Text>
      </Card>

      {accounts.map(([id, nm]) => {
        const active = id === account;
        return (
          <TouchableOpacity
            key={id}
            style={[styles.accCard, active && styles.accCardActive]}
            onPress={() => switchAccount(id)}
            activeOpacity={0.85}
          >
            <View style={[styles.accDot, active && styles.accDotActive]} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <Text style={[styles.accName, active && styles.accNameActive]}>{nm}</Text>
              <Text style={styles.accMeta}>{active ? '当前使用账号' : '点击切换使用'}</Text>
            </View>
            {active ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
            <View style={styles.accActions}>
              <TouchableOpacity
                onPress={() => openRename(id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Ionicons name="create-outline" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => doDelete(id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
                style={{ marginLeft: spacing.md }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        );
      })}

      <PrimaryButton title="添加账号" icon="add" onPress={openAdd} />

      <ModalBox visible={modal.visible} title={modal.editing ? '重命名账号' : '添加账号'} onClose={() => setModal({ visible: false })}>
        <Field label={modal.editing ? '账号名称' : '新账号名称'}>
          <TextField value={name} onChangeText={setName} placeholder="如：美妆号 / 穿搭号 / 账号C" />
        </Field>
        <PrimaryButton title={modal.editing ? '保存' : '创建账号'} icon="checkmark" onPress={save} />
        {!modal.editing ? (
          <View style={{ marginTop: spacing.sm }}>
            <OutlineButton title="取消" onPress={() => setModal({ visible: false })} />
          </View>
        ) : null}
      </ModalBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: font.small, color: colors.textSecondary, lineHeight: 19, marginBottom: spacing.sm },
  accCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.md,
    padding: spacing.md, marginBottom: spacing.sm,
    borderWidth: 1.5, borderColor: colors.border,
  },
  accCardActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaint },
  accDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.border },
  accDotActive: { backgroundColor: colors.primary },
  accName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  accNameActive: { color: colors.primary },
  accMeta: { fontSize: font.small, color: colors.textSecondary, marginTop: 3 },
  accActions: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.md },
});
