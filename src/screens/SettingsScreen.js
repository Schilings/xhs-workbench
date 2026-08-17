// ============================================================
// 设置：账号 / 数据备份 / 使用说明
// AI 相关配置请在「AI 中心」页面管理（更多 → AI 中心）
// ============================================================
import React from 'react';
import { View, Text, StyleSheet, Alert, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useData } from '../data/DataContext';
import { Screen, Card, CardTitle, PrimaryButton, OutlineButton } from '../components/ui';
import { colors, spacing, font } from '../theme';

export default function SettingsScreen({ navigation }) {
  const { db, importData } = useData();

  const doImport = (text) => {
    let parsed;
    try { parsed = JSON.parse(text); } catch (e) {
      Alert.alert('导入失败', '内容不是有效的 JSON 数据');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      Alert.alert('格式不正确', '这不是工作台导出的备份文件');
      return;
    }
    Alert.alert('确认导入', '导入将覆盖当前所有数据，是否继续？', [
      { text: '取消', style: 'cancel' },
      { text: '确认导入', style: 'destructive', onPress: () => { importData(parsed); Alert.alert('成功', '数据已导入'); } },
    ]);
  };

  const exportData = async () => {
    try {
      const json = JSON.stringify(db, null, 2);
      // Web 端：直接下载为文件（Share.share 在 Web 不可靠）
      if (typeof document !== 'undefined' && document.createElement) {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `xhs-workbench-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        Alert.alert('已导出', '备份文件已下载，请妥善保存；之后到新环境用「选择文件导入」恢复');
        return;
      }
      await Share.share({ message: json, title: '小红书工作台数据备份' });
    } catch (e) {
      Alert.alert('导出失败', String(e));
    }
  };

  // Web 端：选择本地备份文件导入
  const importFromFile = () => {
    if (typeof document === 'undefined' || !document.createElement) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => doImport(String(reader.result || ''));
      reader.onerror = () => Alert.alert('读取失败', '无法读取该文件');
      reader.readAsText(file);
    };
    input.click();
  };

  const tryImport = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (text && text.trim()) { doImport(text); return; }
      Alert.alert('剪贴板为空', '请先从旧环境「导出数据」并复制，或点「选择文件导入」读取备份文件');
    } catch (e) {
      Alert.alert('导入失败', '剪贴板中没有有效的JSON数据');
    }
  };

  return (
    <Screen>
      {/* ===== 数据备份与恢复 ===== */}
      <Card>
        <CardTitle title="数据备份与恢复" icon="cloud-download-outline" subtitle="数据保存在手机本地，建议定期导出备份" />
        <Text style={styles.hint}>换机、重装或更换体验链接前务必先导出备份，之后到新环境用「从剪贴板导入」恢复。</Text>
        <PrimaryButton title="导出数据（下载备份文件）" icon="share-outline" onPress={exportData} />
        <View style={{ height: spacing.sm }} />
        {/* Web 端：文件导入 + 剪贴板导入都提供（部分旧环境无法文件导出，可用 DevTools 复制后粘入） */}
        {typeof document !== 'undefined' ? (
          <View>
            <OutlineButton title="选择备份文件导入" icon="cloud-upload-outline" onPress={importFromFile} />
            <View style={{ height: spacing.sm }} />
            <OutlineButton title="从剪贴板导入" icon="clipboard-outline" onPress={tryImport} />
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
          · 写作助手：人设 + BF 解析 + 风格合集，AI 生成文案并检测违禁词
        </Text>
      </Card>

    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 20, marginBottom: spacing.md },
  label: { fontSize: font.caption, fontWeight: '600', color: colors.textSecondary, marginBottom: 6 },
});
