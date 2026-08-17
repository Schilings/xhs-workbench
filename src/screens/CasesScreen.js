import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Linking, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useData } from '../data/DataContext';
import {
  Screen, Card, EmptyState, ModalBox, Field, TextField, RowActions, Badge,
  PrimaryButton, OutlineButton, confirmDelete, Ionicons,
} from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { uid, todayStr } from '../utils/helpers';
import { assetToStoredUrl } from '../utils/image';
import { parseNoteLink } from '../utils/ai';
import { analyzeViralPostByAI } from '../utils/aiModel';

export default function CasesScreen() {
  const { db, addCase, updateCase, removeCase } = useData();
  const list = (db.cases || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const [modal, setModal] = useState({ visible: false, editing: null });
  const [form, setForm] = useState({});
  const [analyzing, setAnalyzing] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [streamReasoning, setStreamReasoning] = useState('');
  const [expandedCases, setExpandedCases] = useState({});
  const toggleCase = (id) => setExpandedCases(p => ({ ...p, [id]: !p[id] }));

  const aiSettings = db.aiSettings || {};
  const aiReady = !!(aiSettings.enabled && aiSettings.apiKey);

  const openAdd = () => {
    setForm({ title: '', noteLink: '', screenshots: [], content: '', likes: '', saves: '', date: todayStr() });
    setModal({ visible: true, editing: null });
  };

  const openEdit = (item) => {
    setForm({ ...item, screenshots: item.screenshots || [] });
    setModal({ visible: true, editing: item });
  };

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('提示', '需要相册权限来上传截图'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: 6,
    });
    if (!result.canceled && result.assets && result.assets.length) {
      try {
        const urls = await Promise.all(result.assets.map(assetToStoredUrl));
        const valid = urls.filter(Boolean);
        setForm(f => ({ ...f, screenshots: [...(f.screenshots || []), ...valid] }));
      } catch (e) {
        Alert.alert('图片处理失败', (e && e.message) || String(e));
      }
    }
  };

  const removeScreenshot = (idx) => {
    setForm(f => ({ ...f, screenshots: (f.screenshots || []).filter((_, i) => i !== idx) }));
  };

  const save = () => {
    if (!form.title) { Alert.alert('提示', '请填写案例标题'); return; }
    const item = {
      ...form,
      id: modal.editing ? modal.editing.id : uid(),
    };
    if (modal.editing) {
      updateCase(item.id, item);
      Alert.alert('已保存', '案例已更新');
    } else {
      addCase(item);
      Alert.alert('已添加', '合作案例已加入案例库');
    }
    setModal({ visible: false });
  };

  const runAnalysis = async () => {
    const title = form.title || '';
    const content = form.content || '';
    if (!title && !content) { Alert.alert('提示', '请先填写标题或正文内容再进行爆文分析'); return; }
    if (!aiReady) {
      Alert.alert('未配置 AI', '爆文分析需要真实 AI。请先到「设置 - AI 设置」填写并启用 API Key，再回来分析。');
      return;
    }
    setAnalyzing(true);
    setStreamText('');
    setStreamReasoning('');
    try {
      const stats = { likes: form.likes, saves: form.saves };
      const res = await analyzeViralPostByAI(aiSettings, { title, content, stats }, db.aiPrompts, (delta, isReasoning) => {
        if (isReasoning) setStreamReasoning(r => r + delta);
        else setStreamText(t => t + delta);
      });
      if (!res.ok) {
        Alert.alert('AI 分析失败', res.error.message);
        return;
      }
      setForm(f => ({ ...f, analysis: JSON.stringify(res.data) }));
    } catch (e) {
      Alert.alert('AI 分析出错', (e && e.message) || String(e));
    } finally {
      setAnalyzing(false);
    }
  };

  const openLink = (url) => {
    if (!url) return;
    const parsed = parseNoteLink(url);
    if (parsed.valid) Linking.openURL(url).catch(() => Alert.alert('提示', '无法打开链接'));
    else Alert.alert('提示', '链接格式不正确，请输入小红书笔记链接');
  };

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      <PrimaryButton title="添加合作案例" icon="add" onPress={openAdd} />

      {list.length === 0 ? (
        <Card>
          <EmptyState icon="images-outline" text="暂无案例" sub="添加后可查看链接、截图和 AI 爆文分析，作为写作风格的历史素材" />
        </Card>
      ) : (
        list.map((c) => {
          let analysis = null;
          try { analysis = c.analysis ? JSON.parse(c.analysis) : null; } catch (e) {}
          return (
            <Card key={c.id}>
              <View style={styles.rowTop}>
                <View style={{ flex: 1, marginRight: spacing.sm }}>
                  <Text style={styles.itemTitle} numberOfLines={1}>{c.title}</Text>
                  <View style={styles.metaRow}>
                    {c.date ? (
                      <View style={styles.metaChip}>
                        <Ionicons name="calendar-outline" size={12} color={colors.textSecondary} />
                        <Text style={styles.metaText}>{c.date}</Text>
                      </View>
                    ) : null}
                    {c.likes ? (
                      <View style={styles.metaChip}>
                        <Ionicons name="heart-outline" size={12} color={colors.danger} />
                        <Text style={styles.metaText}>{c.likes}</Text>
                      </View>
                    ) : null}
                    {c.saves ? (
                      <View style={styles.metaChip}>
                        <Ionicons name="bookmark-outline" size={12} color={colors.warning} />
                        <Text style={styles.metaText}>{c.saves}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <RowActions
                  onEdit={() => openEdit(c)}
                  onDelete={() => confirmDelete(() => { removeCase(c.id); Alert.alert('已删除', '案例已从案例库移除'); }, '确定删除这个案例吗？')}
                />
              </View>

              {c.noteLink ? (
                <TouchableOpacity style={styles.linkBox} onPress={() => openLink(c.noteLink)} activeOpacity={0.8}>
                  <Ionicons name="link-outline" size={14} color={colors.primary} />
                  <Text style={styles.linkText} numberOfLines={1}>{c.noteLink}</Text>
                  <Ionicons name="open-outline" size={13} color={colors.textTertiary} />
                </TouchableOpacity>
              ) : null}

              {c.screenshots && c.screenshots.length > 0 ? (
                <ScrollView horizontal style={styles.shotsRow} showsHorizontalScrollIndicator={false}>
                  {c.screenshots.map((uri, i) => (
                    <Image key={i} source={{ uri }} style={styles.shot} />
                  ))}
                </ScrollView>
              ) : null}

              {c.content ? (
                <Text style={styles.itemNote}>{c.content.length > 150 ? c.content.slice(0, 150) + '...' : c.content}</Text>
              ) : null}

              {analysis ? (
                analysis.source === 'ai' ? (
                  <View style={styles.analysisBox}>
                    <TouchableOpacity style={styles.analysisHead} onPress={() => toggleCase(c.id)} activeOpacity={0.8}>
                      <View style={styles.analysisTitleRow}>
                        <View style={styles.aiIconWrap}>
                          <Ionicons name="sparkles" size={13} color={colors.purple} />
                        </View>
                        <Text style={styles.analysisTitle}>AI 爆文分析</Text>
                      </View>
                      <View style={styles.scoreRow}>
                        <Text style={styles.score}>{analysis.score}</Text>
                        <Badge text={analysis.grade} color={colors.purple} bg={colors.purpleSoft} size="sm" />
                        <Ionicons name={expandedCases[c.id] ? 'chevron-up-outline' : 'chevron-down-outline'} size={16} color={colors.textSecondary} />
                      </View>
                    </TouchableOpacity>
                    {expandedCases[c.id] ? (
                      <View style={{ marginTop: spacing.sm }}>
                        {analysis.analysis.map((a, i) => (
                          <View key={i} style={styles.analysisLine}>
                            <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                            <Text style={styles.analysisGood}>{a}</Text>
                          </View>
                        ))}
                        {analysis.tips.map((t, i) => (
                          <View key={i} style={styles.analysisLine}>
                            <Ionicons name="bulb-outline" size={14} color={colors.warning} />
                            <Text style={styles.analysisTip}>{t}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.legacyBox}>
                    <Ionicons name="alert-circle-outline" size={14} color={colors.warning} />
                    <Text style={styles.legacyText}>此案例的旧分析来自本地规则引擎，已不再展示。点右上角编辑，用真实 AI 重新分析。</Text>
                  </View>
                )
              ) : null}
            </Card>
          );
        })
      )}

      <ModalBox
        visible={modal.visible}
        title={modal.editing ? '编辑合作案例' : '添加合作案例'}
        onClose={() => setModal({ visible: false })}
      >
        <Field label="案例标题" required>
          <TextField value={form.title || ''} onChangeText={v => setForm(f => ({ ...f, title: v }))} placeholder="如：完美日记口红爆文" />
        </Field>
        <Field label="小红书笔记链接（选填）">
          <TextField value={form.noteLink || ''} onChangeText={v => setForm(f => ({ ...f, noteLink: v }))} placeholder="选填：粘贴笔记链接，方便点击跳回原文" />
          <Text style={styles.hint}>链接仅用于回看原文，不会自动抓取内容；正文与截图才是案例内容。支持 xhslink.com 短链 或 xiaohongshu.com/explore/ 长链</Text>
        </Field>
        <Field label="笔记截图">
          <TouchableOpacity style={styles.pickBtn} onPress={pickImage} activeOpacity={0.8}>
            <Ionicons name="images-outline" size={16} color={colors.primary} />
            <Text style={styles.pickBtnText}>从相册选择截图（最多 6 张）</Text>
          </TouchableOpacity>
          {form.screenshots && form.screenshots.length > 0 ? (
            <View style={styles.thumbRow}>
              {form.screenshots.map((uri, i) => (
                <View key={i} style={styles.thumbWrap}>
                  <Image source={{ uri }} style={styles.thumb} />
                  <TouchableOpacity style={styles.thumbDel} onPress={() => removeScreenshot(i)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                    <Ionicons name="close" size={11} color={colors.white} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </Field>
        <Field label="文案正文（用于 AI 分析）">
          <TextField value={form.content || ''} onChangeText={v => setForm(f => ({ ...f, content: v }))} placeholder="粘贴文案正文，供 AI 分析爆文原因" multiline />
        </Field>
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <Field label="点赞数">
              <TextField value={form.likes || ''} onChangeText={v => setForm(f => ({ ...f, likes: v }))} keyboardType="numeric" placeholder="如 5000" />
            </Field>
          </View>
          <View style={{ flex: 1 }}>
            <Field label="收藏数">
              <TextField value={form.saves || ''} onChangeText={v => setForm(f => ({ ...f, saves: v }))} keyboardType="numeric" placeholder="如 1200" />
            </Field>
          </View>
        </View>
        <View style={{ marginBottom: spacing.md }}>
          <OutlineButton
            title={analyzing ? '分析中…' : 'AI 分析为什么能成为爆文'}
            icon="sparkles"
            onPress={runAnalysis}
            disabled={analyzing}
          />
          {analyzing ? (
            <StreamBox text={streamText} reasoning={streamReasoning} label="AI 正在分析爆文…" />
          ) : null}
          {!aiReady ? (
            <Text style={styles.hint}>当前未配置 AI，点击会提示前往「设置 - AI 设置」；配置好 API Key 后即为真实 AI 分析</Text>
          ) : null}
        </View>
        {form.analysis ? (
          <View style={styles.modalAnalysis}>
            <View style={styles.analysisTitleRow}>
              <Ionicons name="sparkles" size={13} color={colors.purple} />
              <Text style={{ fontSize: font.caption, fontWeight: '700', color: colors.purple }}>
                {(() => { try { const a = JSON.parse(form.analysis); return `${a.grade}（${a.score}分）`; } catch (e) { return '分析结果'; } })()}
              </Text>
            </View>
            <Text style={styles.hint}>分析结果将随案例一起保存</Text>
          </View>
        ) : null}
        <PrimaryButton title="保存案例" icon="checkmark" onPress={save} />
      </ModalBox>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // 列表
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  itemTitle: { fontSize: font.heading, fontWeight: '700', color: colors.text },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  metaChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, gap: 3 },
  metaText: { fontSize: font.tiny, color: colors.textSecondary },

  linkBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryFaint, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 8, marginTop: spacing.sm, gap: 6 },
  linkText: { color: colors.primary, fontSize: font.small, flex: 1 },

  shotsRow: { marginTop: spacing.sm },
  shot: { width: 90, height: 120, borderRadius: radius.sm, marginRight: spacing.sm, backgroundColor: colors.bg },

  itemNote: { fontSize: font.small, color: colors.textSecondary, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.sm, lineHeight: 18 },

  // AI 分析
  analysisBox: { marginTop: spacing.md, backgroundColor: colors.purpleSoft, borderRadius: radius.md, padding: spacing.md },
  analysisHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  analysisTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  aiIconWrap: { width: 22, height: 22, borderRadius: 7, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  analysisTitle: { fontSize: font.caption, fontWeight: '700', color: colors.purple },
  legacyBox: { marginTop: spacing.md, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.orangeSoft, borderRadius: radius.md, padding: spacing.md },
  legacyText: { fontSize: font.small, color: colors.textSecondary, flex: 1, lineHeight: 18 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  score: { fontSize: font.title, fontWeight: '800', color: colors.purple },
  analysisLine: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 4, gap: 6 },
  analysisGood: { fontSize: font.small, color: '#4CAF50', flex: 1, lineHeight: 18 },
  analysisTip: { fontSize: font.small, color: '#E67E22', flex: 1, lineHeight: 18 },

  // 表单
  pickBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, gap: 6 },
  pickBtnText: { color: colors.primary, fontSize: font.caption, fontWeight: '600' },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  thumbWrap: { position: 'relative' },
  thumb: { width: 70, height: 90, borderRadius: radius.sm },
  thumbDel: { position: 'absolute', top: -6, right: -6, backgroundColor: colors.danger, borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  formRow: { flexDirection: 'row', gap: spacing.sm },
  modalAnalysis: { backgroundColor: colors.purpleSoft, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  hint: { fontSize: font.tiny, color: colors.textTertiary, marginTop: 4, lineHeight: 16 },

  // 流式输出
  streamBox: { marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm, borderWidth: 1, borderColor: colors.primaryFaint },
  streamHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  streamHeaderText: { fontSize: font.caption, color: colors.textSecondary, flex: 1 },
  streamCount: { fontSize: font.tiny, color: colors.primary, fontWeight: '700' },
  streamReasoningBox: { backgroundColor: colors.graySoft, borderRadius: radius.sm, padding: spacing.sm, marginBottom: 6 },
  streamReasoningLabel: { fontSize: font.tiny, color: colors.textSecondary, fontWeight: '700', marginBottom: 2 },
  streamReasoningText: { fontSize: font.small, color: colors.textSecondary, lineHeight: 18 },
  streamScroll: { maxHeight: 180 },
  streamText: { fontSize: font.small, color: colors.text, lineHeight: 19 },
  streamPlaceholder: { fontSize: font.small, color: colors.textTertiary, fontStyle: 'italic', paddingVertical: 8 },
});

// 流式输出展示：AI 分析过程中实时显示文字，替代纯 spinner
function StreamBox({ text, reasoning, label }) {
  const hasText = text && text.length > 0;
  const hasReasoning = reasoning && reasoning.length > 0;
  return (
    <View style={styles.streamBox}>
      <View style={styles.streamHeader}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.streamHeaderText}>{label || 'AI 正在输出…'}</Text>
        {hasText ? <Text style={styles.streamCount}>{text.length} 字</Text> : null}
      </View>
      {hasReasoning ? (
        <View style={styles.streamReasoningBox}>
          <Text style={styles.streamReasoningLabel}>💭 思考过程</Text>
          <Text style={styles.streamReasoningText} numberOfLines={12}>{reasoning.slice(-800)}</Text>
        </View>
      ) : null}
      {hasText ? (
        <ScrollView style={styles.streamScroll} nestedScrollEnabled>
          <Text style={styles.streamText}>{text}</Text>
        </ScrollView>
      ) : (
        !hasReasoning ? <Text style={styles.streamPlaceholder}>等待 AI 响应…</Text> : null
      )}
    </View>
  );
}
