// ============================================================
// 设置：账号 / 数据备份 / 使用说明
// AI 相关配置请在「AI 中心」页面管理（更多 → AI 中心）
// ============================================================
import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, Share, Switch } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useData } from '../data/DataContext';
import { Screen, Card, CardTitle, PrimaryButton, OutlineButton } from '../components/ui';
import { colors, spacing, font } from '../theme';
import { BACKUP_MODULES, ALL_MODULE_KEYS, exportBackup, parseBackup } from '../utils/backup';

export default function SettingsScreen({ navigation }) {
  const { db, importData } = useData();
  // 模块选择：默认全选
  const [selected, setSelected] = useState(() => new Set(ALL_MODULE_KEYS));

  const toggleModule = (key) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const doImport = (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      Alert.alert('格式不正确', '这不是工作台导出的备份文件');
      return;
    }
    Alert.alert('确认导入', '导入将覆盖当前对应模块的数据，是否继续？', [
      { text: '取消', style: 'cancel' },
      { text: '确认导入', style: 'destructive', onPress: () => { importData(data); Alert.alert('成功', '数据已导入'); } },
    ]);
  };

  const importFromText = async (text) => {
    const r = await parseBackup(text, 'json');
    if (!r.ok) {
      Alert.alert('导入失败', r.reason === 'bad-json' ? '内容不是有效的 JSON 数据' : (r.error || '解析失败'));
      return;
    }
    doImport(r.data);
  };

  // ===== 导出备份（zip / 模块可选） =====
  const exportData = async () => {
    if (selected.size === 0) {
      Alert.alert('提示', '请至少勾选一个备份模块');
      return;
    }
    try {
      const keys = ALL_MODULE_KEYS.filter(k => selected.has(k));
      const r = await exportBackup(db, keys);
      if (!r.ok) {
        if (r.reason === 'no-module') Alert.alert('提示', '请至少勾选一个备份模块');
        else Alert.alert('导出失败', r.error || r.reason || '未知错误');
        return;
      }
      if (r.text) {
        // 原生端（小数据）：文本分享
        await Share.share({ message: r.text, title: '小红书工作台数据备份' });
        return;
      }
      if (r.zipUri) {
        // 原生端大备份：尝试用系统分享分享 zip 文件（Android 需系统支持）
        try {
          await Share.share({ url: r.zipUri, message: '小红书工作台数据备份（zip）' });
        } catch (e) {
          Alert.alert('已生成备份文件', `文件较大，请用 Web 版下载 zip 备份，或在文件管理中查看：\n${r.zipUri}`);
        }
        return;
      }
      Alert.alert('已导出', '备份文件已下载，请妥善保存；之后到新环境用「选择备份文件导入」恢复');
    } catch (e) {
      Alert.alert('导出失败', String(e));
    }
  };

  // ===== 导入备份（zip / json） =====
  const importFromFile = () => {
    if (typeof document === 'undefined' || !document.createElement) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,.json,application/zip,application/json';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const isZip = /\.zip$/i.test(file.name) || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          let r;
          if (isZip) {
            r = await parseBackup(reader.result, 'zip');
          } else {
            r = await parseBackup(String(reader.result || ''), 'json');
          }
          if (!r.ok) {
            Alert.alert('导入失败', r.reason === 'bad-zip' ? '不是有效的备份 zip 文件' : (r.error || '解析失败'));
            return;
          }
          doImport(r.data);
        } catch (e) {
          Alert.alert('导入失败', String(e));
        }
      };
      reader.onerror = () => Alert.alert('读取失败', '无法读取该文件');
      if (isZip) reader.readAsArrayBuffer(file);
      else reader.readAsText(file);
    };
    input.click();
  };

  const tryImport = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text && text.trim()) { importFromText(text); return; }
      Alert.alert('剪贴板为空', '请先从旧环境「导出数据」并复制，或点「选择备份文件导入」读取备份文件');
    } catch (e) {
      Alert.alert('导入失败', '剪贴板中没有有效的JSON数据');
    }
  };

  return (
    <Screen>
      {/* ===== 数据备份与恢复 ===== */}
      <Card>
        <CardTitle title="数据备份与恢复" icon="cloud-download-outline" subtitle="换机/重装前务必先导出备份；Web 版导出为 zip 文件（含图片）" />
        <Text style={styles.hint}>勾选要备份的模块（默认全部），导出 zip 文件后妥善保存；恢复时选「选择备份文件导入」。</Text>

        {/* 模块选择 */}
        <View style={styles.moduleHead}>
          <Text style={styles.moduleTitle}>备份内容（{selected.size}/{ALL_MODULE_KEYS.length}）</Text>
          <View style={styles.moduleActions}>
            <OutlineButton title="全选" icon="checkmark-done-outline" onPress={() => setSelected(new Set(ALL_MODULE_KEYS))} />
            <View style={{ width: spacing.sm }} />
            <OutlineButton title="清空" icon="close-outline" onPress={() => setSelected(new Set())} />
          </View>
        </View>
        <View style={styles.moduleList}>
          {BACKUP_MODULES.map(m => (
            <View key={m.key} style={styles.moduleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.moduleLabel}>{m.label}</Text>
                <Text style={styles.moduleDesc} numberOfLines={2}>{m.desc}</Text>
              </View>
              <Switch
                value={selected.has(m.key)}
                onValueChange={() => toggleModule(m.key)}
                trackColor={{ true: colors.primary }}
                thumbColor={colors.white}
              />
            </View>
          ))}
        </View>

        <PrimaryButton title="导出数据（下载 zip 备份）" icon="share-outline" onPress={exportData} />
        <View style={{ height: spacing.sm }} />
        {/* Web 端：文件导入 + 剪贴板导入都提供 */}
        {typeof document !== 'undefined' ? (
          <View>
            <OutlineButton title="选择备份文件导入（zip / json）" icon="cloud-upload-outline" onPress={importFromFile} />
            <View style={{ height: spacing.sm }} />
            <OutlineButton title="从剪贴板导入（旧版 json）" icon="clipboard-outline" onPress={tryImport} />
          </View>
        ) : (
          <OutlineButton title="从剪贴板导入" icon="cloud-upload-outline" onPress={tryImport} />
        )}
      </Card>

      {/* ===== 使用说明 ===== */}
      <Card>
        <CardTitle title="使用说明" icon="help-circle-outline" />
        <Text style={styles.hint}>
          · 平台合作返点：记录 PR 微信名、返点比例、下单金额与返点状态{"\n"}
          · 水下合作：只需 PR 微信名/微信号，结款状态直接内嵌{"\n"}
          · 案例库：存笔记链接 + 截图，AI 分析爆文原因{"\n"}
          · 档期任务：关联返点/水下订单，按金额定优先级，DDL 当天闹钟提醒{"\n"}
          · 写作助手：人设 + BF 解析 + 风格合集，AI 生成文案并检测违禁词{"\n"}
          · 内置高危词库：AI 写作时自动注入「违禁词红线」，主动规避敏感/违规词
        </Text>
      </Card>

    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 20, marginBottom: spacing.md },
  moduleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  moduleTitle: { fontSize: font.caption, fontWeight: '600', color: colors.textSecondary },
  moduleActions: { flexDirection: 'row' },
  moduleList: { marginBottom: spacing.md },
  moduleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.graySoft,
  },
  moduleLabel: { fontSize: font.caption, fontWeight: '600', color: colors.text },
  moduleDesc: { fontSize: font.tiny, color: colors.textTertiary, marginTop: 2 },
});
