// ============================================================
// 写作助手：风格写作 / 违禁词检查 / 风格训练 / 词库管理
// AI 模式（大模型）与本地规则引擎双引擎，无 key 自动回落本地
// ============================================================
import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useData } from '../data/DataContext';
import {
  Screen, Card, CardTitle, Badge, Tag,
  PrimaryButton, OutlineButton, GhostButton, DangerButton,
  ModalBox, Field, TextField, RowActions, EmptyState, confirmDelete, Ionicons,
} from '../components/ui';
import { colors, spacing, radius, font } from '../theme';
import { uid } from '../utils/helpers';
import { pickAndExtractForAI } from '../utils/fileParser';
import { mergeBannedWords, checkBannedWordsRich, buildHighlightSegments, RISK_META, BANNED_CATEGORIES, CATEGORY_LIST } from '../data/builtinBannedWords';
import { generatePostByStyle, analyzeStyleSet, analyzeHomepage, parseBrief, checkBannedWords, rewriteText, suggestReplacement } from '../utils/ai';
import { parseBriefByAI, analyzeStyleSetByAI, generatePostByAI, getProvider, normalizeBrief, normalizePost, extractJSON } from '../utils/aiModel';
import { parseBriefPrompt, generatePostPrompt, mergePromptForAI } from '../utils/prompts';
import { applyCustomPrompt } from '../utils/aiModel';

export default function WritingScreen() {
  return <WriteTab />;
}

// 风格训练：作为与「写作助手」同级的顶级入口（见 StyleTrainScreen）
export { StyleTab };
// 词库管理（违禁词检查 + 词库库）：作为与「写作助手」同级的顶级入口（见 LibraryScreen）
export { CheckTab, WordsTab };

// 当前 AI 模式提示条（用于各卡片内提示当前引擎）
function AiBadge({ aiEnabled }) {
  return aiEnabled ? (
    <Badge text="AI 大模型" icon="sparkles" color={colors.primary} bg={colors.primarySoft} size="sm" />
  ) : (
    <Badge text="本地引擎" icon="cube-outline" color={colors.textSecondary} bg={colors.graySoft} size="sm" />
  );
}

// ============================================================
// 写作 Tab：人设 → BF → 我的要求 → 风格合集 → 生成
// ============================================================
function WriteTab() {
  const { db, addBrief, updateBrief, removeBrief, updateAiSettings, addPostHistory, removePostHistory } = useData();
  const aiEnabled = !!(db.aiSettings && db.aiSettings.enabled);
  const aiSettings = db.aiSettings || {};
  const personas = db.personas || [];
  const styleSets = db.styleSets || [];
  const briefs = db.briefs || [];

  const [selectedPersonaId, setSelectedPersonaId] = useState(null);
  const [selectedSetId, setSelectedSetId] = useState(null);
  const [briefMode, setBriefMode] = useState('existing');
  const [selectedBriefId, setSelectedBriefId] = useState(null);
  const [briefText, setBriefText] = useState('');
  const [parsedBrief, setParsedBrief] = useState(null);
  const [myReq, setMyReq] = useState('');
  const [output, setOutput] = useState(null);
  const [busy, setBusy] = useState('');
  const [fileName, setFileName] = useState('');
  // BF 上传解析出的图片（来自 PDF 页面截图 / docx 内嵌图 / 直接上传图片），用于 AI 多模态解析
  const [briefImages, setBriefImages] = useState([]);
  // 流式输出：AI 生成过程中实时显示文字
  const [streamText, setStreamText] = useState('');
  const [streamReasoning, setStreamReasoning] = useState('');
  // 免 Key 兜底：{ mode:'brief'|'post', title, prompt }
  const [fallbackModal, setFallbackModal] = useState(null);
  // BF 详情弹窗
  const [briefDetail, setBriefDetail] = useState(null);
  // 当前上传/粘贴关联的 BF ID（解析后用于更新同一条记录）
  const [currentBriefId, setCurrentBriefId] = useState(null);
  // 文案历史记录详情弹窗
  const [postDetail, setPostDetail] = useState(null);

  // 是否真正有可用的 AI（开了开关且填了 Key）
  const aiReady = aiEnabled && !!aiSettings.apiKey;

  useEffect(() => {
    if (!selectedPersonaId && personas.length > 0) {
      setSelectedPersonaId(personas[0].id);
      const firstSets = styleSets.filter(s => s.personaId === personas[0].id);
      if (firstSets.length > 0) setSelectedSetId(firstSets[0].id);
    }
  }, [personas, styleSets]);

  const persona = personas.find(p => p.id === selectedPersonaId) || null;
  const sets = styleSets.filter(s => s.personaId === selectedPersonaId);
  const selectedBrief = briefs.find(b => b.id === selectedBriefId) || null;

  const activeBrief = selectedBrief
    ? { brand: selectedBrief.brand, product: selectedBrief.product, requirements: selectedBrief.requirements, sellingPoints: selectedBrief.sellingPoints, forbidden: selectedBrief.forbidden }
    : parsedBrief;

  const pickFile = async () => {
    setBusy('file');
    const result = await pickAndExtractForAI();
    setBusy('');
    if (!result) return;
    if (result.error) { Alert.alert('文件解析失败', result.error); return; }
    setFileName(result.name);
    setBriefText(result.text || '');
    setBriefImages(result.images || []);
    setParsedBrief(null);
    // 上传后自动保存原始 BF 到历史（品牌/产品待解析后补充）
    const newId = uid();
    addBrief({
      id: newId,
      brand: '',
      product: '',
      requirements: [],
      sellingPoints: [],
      forbidden: [],
      content: result.text || '',
      date: new Date().toISOString().split('T')[0],
    });
    setCurrentBriefId(newId);
    setSelectedBriefId(newId);
  };

  // 解析 BF：用户点击按钮触发，AI 模式优先，失败回落本地
  // 解析成功后更新已保存的历史 BF（上传时已自动创建）
  const doParse = async (text) => {
    if (!text.trim() && (!briefImages || !briefImages.length)) { Alert.alert('请先上传 BF 文件，或粘贴 BF 合作简报内容'); return; }
    setBusy('parse');
    setStreamText('');
    setStreamReasoning('');
    try {
      let parsed = null;
      let aiFailed = false;
      let aiError = null;
      let visionNote = '';
      if (aiEnabled) {
        if (!aiSettings.apiKey) {
          Alert.alert('未配置 API Key', '请到「AI 中心」配置 API 密钥；或点下方「复制解析 Prompt」去免费 AI 问答');
          return;
        }
        const res = await parseBriefByAI(aiSettings, { text, images: briefImages }, db.aiPrompts, (chunk, isReasoning) => {
          if (isReasoning) setStreamReasoning(prev => prev + chunk);
          else setStreamText(prev => prev + chunk);
        });
        if (res.ok) {
          parsed = res.data;
          visionNote = res.data && res.data.visionNote ? res.data.visionNote : '';
        } else {
          // AI 失败 → 回落本地，但记住错误信息给用户看
          aiError = res.error;
          parsed = parseBrief(text);
          aiFailed = true;
        }
      } else {
        parsed = parseBrief(text);
      }

      if (!parsed || (!parsed.brand && !parsed.product && (parsed.requirements || []).length === 0)) {
        const errLine = aiFailed && aiError ? `\n\n⚠️ AI 错误：${aiError.message || aiError.type}` : '';
        const visionLine = visionNote ? '\n\n' + visionNote : '';
        Alert.alert('解析完成', '未能自动识别品牌/要求，建议 BF 中写明「品牌：xxx」「要求：xxx」，或开启 AI 模式解析' + errLine + visionLine);
        return;
      }

      setParsedBrief(parsed);

      // 更新历史 BF：有 currentBriefId 就更新，没有就新建
      const briefId = currentBriefId || uid();
      if (currentBriefId) {
        updateBrief(currentBriefId, {
          brand: parsed.brand || '',
          product: parsed.product || '',
          requirements: parsed.requirements || [],
          sellingPoints: parsed.sellingPoints || [],
          forbidden: parsed.forbidden || [],
        });
      } else {
        addBrief({
          id: briefId,
          brand: parsed.brand || '',
          product: parsed.product || '',
          requirements: parsed.requirements || [],
          sellingPoints: parsed.sellingPoints || [],
          forbidden: parsed.forbidden || [],
          content: text,
          date: new Date().toISOString().split('T')[0],
        });
        setCurrentBriefId(briefId);
        setSelectedBriefId(briefId);
      }

      const title = aiFailed ? 'AI 解析未成功，已用本地规则解析' : 'AI 解析完成';
      const errLine = aiFailed && aiError ? `\n\n⚠️ AI 错误：${aiError.message || aiError.type}` : '';
      const visionLine = visionNote ? '\n\n' + visionNote : '';
      Alert.alert(title, `品牌：${parsed.brand || '未识别'}${parsed.product ? '　产品：' + parsed.product : ''}\n合作要求 ${(parsed.requirements || []).length} 条${parsed.forbidden && parsed.forbidden.length ? '\n禁止事项 ' + parsed.forbidden.length + ' 条' : ''}\n✅ 已更新到历史 BF` + errLine + visionLine);
    } catch (e) {
      Alert.alert('解析出错', (e && e.message) || String(e));
    } finally {
      setBusy('');
      setStreamText('');
      setStreamReasoning('');
    }
  };

  // 保存生成记录到历史
  const savePostHistory = (data, source, personaObj, setObj, briefObj) => {
    if (!data) return;
    addPostHistory({
      id: uid(),
      date: new Date().toISOString().replace('T', ' ').slice(0, 16),
      persona: personaObj ? personaObj.name : '',
      styleSet: setObj ? setObj.title : '',
      briefBrand: briefObj ? (briefObj.brand || '') : '',
      briefProduct: briefObj ? (briefObj.product || '') : '',
      output: data,
      source,
    });
  };

  const buildFullText = (o) => [
    '【标题建议】', (o.titles || []).join('\n'), '',
    '【封面建议】', o.cover || '', '',
    '【图片建议】', o.images || '', '',
    '【正文】', o.content || '', '',
    '【话题词】', (o.tags || []).join(' '),
  ].join('\n');

  const generate = async () => {
    if (!persona) { Alert.alert('请先创建博主人设', '到「风格训练」创建并完善一个博主定位（可上传主页链接自动分析）'); return; }
    if (!selectedSetId || !styleSets.find(s => s.id === selectedSetId)) { Alert.alert('请选择风格合集', '到「风格训练」把同一类笔记归为一个合集，再回来选择'); return; }
    const set = styleSets.find(s => s.id === selectedSetId);
    const briefSource = activeBrief;

    if (aiEnabled) {
      if (!aiSettings.apiKey) { Alert.alert('未配置 API Key', 'AI 模式需要先到「设置 - AI 设置」填写密钥；或点下方「复制完整 Prompt」去免费 AI 问答'); return; }
      setBusy('generate');
      setStreamText('');
      setStreamReasoning('');
      try {
        const res = await generatePostByAI(aiSettings, {
          persona,
          setTraits: set.aiTraits || analyzeStyleSet(set.samples),
          brief: briefSource,
          myRequirements: myReq,
          commonTags: db.commonTags,
          samples: set.samples,
          bannedWords: mergeBannedWords(db.bannedWords),
        }, db.aiPrompts, (chunk, isReasoning) => {
          if (isReasoning) setStreamReasoning(prev => prev + chunk);
          else setStreamText(prev => prev + chunk);
        });
        if (res.ok) {
          setOutput(res.data);
          savePostHistory(res.data, 'AI', persona, set, briefSource);
          return;
        }
        Alert.alert('AI 生成未成功', res.error.message);
      } catch (e) {
        Alert.alert('AI 生成出错', (e && e.message) || String(e));
      } finally {
        setBusy('');
        setStreamText('');
        setStreamReasoning('');
      }
      return;
    }

    // 本地规则
    setBusy('generate');
    try {
      const setTraits = analyzeStyleSet(set.samples);
      const result = generatePostByStyle({ persona, setTraits, brief: briefSource, myRequirements: myReq, commonTags: db.commonTags });
      setOutput(result);
      savePostHistory(result, '本地引擎', persona, set, briefSource);
    } catch (e) {
      Alert.alert('生成出错', (e && e.message) || String(e));
    } finally {
      setBusy('');
    }
  };

  const badWords = useMemo(() => {
    if (!output) return [];
    const checkText = [(output.titles || []).join('\n'), output.content || ''].join('\n');
    return checkBannedWords(checkText, db.bannedWords);
  }, [output, db.bannedWords]);

  const copyText = async (text) => {
    await Clipboard.setStringAsync(text);
    Alert.alert('已复制', '已复制到剪贴板');
  };

  // ===== 免 Key 兜底：复制完整 Prompt 去免费 AI =====
  const openBriefFallback = () => {
    if (!briefText.trim()) { Alert.alert('请先粘贴 BF 内容', '在上方输入框粘贴品牌方 BF 全文（可先上传文档自动提取文字），再复制 Prompt'); return; }
    const def = parseBriefPrompt(briefText.trim());
    const { system, user } = applyCustomPrompt(db.aiPrompts && db.aiPrompts.briefParse, def, def.vars);
    setFallbackModal({ mode: 'brief', title: '复制 BF 解析 Prompt（免 Key）', prompt: mergePromptForAI(system, user) });
  };

  const openPostFallback = () => {
    if (!persona) { Alert.alert('请先选择人设'); return; }
    if (!selectedSetId || !styleSets.find(s => s.id === selectedSetId)) { Alert.alert('请选择风格合集'); return; }
    const set = styleSets.find(s => s.id === selectedSetId);
    const def = generatePostPrompt({
      persona,
      setTraits: set.aiTraits || analyzeStyleSet(set.samples),
      brief: activeBrief,
      myRequirements: myReq,
      commonTags: db.commonTags,
      samples: set.samples,
      bannedWords: mergeBannedWords(db.bannedWords),
    });
    const { system, user } = applyCustomPrompt(db.aiPrompts && db.aiPrompts.postGenerate, def, def.vars);
    setFallbackModal({ mode: 'post', title: '复制风格写作 Prompt（免 Key）', prompt: mergePromptForAI(system, user) });
  };

  // 免费 AI 返回结果 → 粘贴回 App → 解析应用
  const applyFallback = (data) => {
    const m = fallbackModal;
    if (!m || !data) return;
    if (m.mode === 'brief') {
      const parsed = { ...normalizeBrief(data), raw: briefText };
      setParsedBrief(parsed);
      // 同步更新历史 BF
      if (currentBriefId) {
        updateBrief(currentBriefId, {
          brand: parsed.brand || '',
          product: parsed.product || '',
          requirements: parsed.requirements || [],
          sellingPoints: parsed.sellingPoints || [],
          forbidden: parsed.forbidden || [],
        });
      } else {
        const newId = uid();
        addBrief({
          id: newId,
          brand: parsed.brand || '',
          product: parsed.product || '',
          requirements: parsed.requirements || [],
          sellingPoints: parsed.sellingPoints || [],
          forbidden: parsed.forbidden || [],
          content: briefText,
          date: new Date().toISOString().split('T')[0],
        });
        setCurrentBriefId(newId);
        setSelectedBriefId(newId);
      }
      Alert.alert('已应用', 'BF 解析结果已更新到历史记录');
    } else {
      setOutput(normalizePost(data));
    }
    setFallbackModal(null);
  };

  const fixBadWords = () => {
    if (!output) return;
    const newTitles = (output.titles || []).map(t => rewriteText(t, db.bannedWords).output);
    const fixedContent = rewriteText(output.content, db.bannedWords);
    const next = { ...output, titles: newTitles, content: fixedContent.output };
    next.fullText = buildFullText(next);
    setOutput(next);
    Alert.alert('已自动改写', fixedContent.fixed.length > 0 ? '替换内容：\n' + fixedContent.fixed.join('\n') : '未找到可自动替换的词，请手动修改');
  };

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      {/* 步骤 1：人设 */}
      <Card>
        <CardTitle title="选择博主人设" icon="person-outline" right={<AiBadge aiEnabled={aiEnabled} />} subtitle="人设 = 账号定位和说话方式，可以是你自己或其他博主的账号" />
        {personas.length === 0 ? (
          <EmptyState icon="person-add-outline" text="还没有人设" sub="请先到「风格训练」创建人设，可上传主页链接自动分析" />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
            {personas.map(p => {
              const active = p.id === selectedPersonaId;
              return (
                <TouchableOpacity key={p.id} style={[styles.pickCard, active && styles.pickCardActive]} onPress={() => {
                  setSelectedPersonaId(p.id);
                  const s = styleSets.filter(x => x.personaId === p.id);
                  setSelectedSetId(s.length > 0 ? s[0].id : null);
                }} activeOpacity={0.8}>
                  <View style={[styles.pickAvatar, active && { backgroundColor: colors.primary }]}>
                    <Ionicons name="person" size={15} color={active ? colors.white : colors.textTertiary} />
                  </View>
                  <Text style={[styles.pickTitle, active && styles.pickTitleActive]} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.pickSub} numberOfLines={2}>{p.bio ? p.bio.split('\n')[0].slice(0, 22) : '未填写定位'}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
        {persona && persona.bio ? (
          <View style={styles.bioBox}>
            <Text style={styles.bioText} numberOfLines={4}>{persona.bio}</Text>
          </View>
        ) : null}
      </Card>

      {/* 步骤 2：BF 合作简报 */}
      <Card>
        <CardTitle title="上传 BF 合作简报" icon="document-text-outline" subtitle="上传 BF 文件自动保存到历史，点击「AI 解析」按钮解析品牌、产品和合作要求" />
        <View style={styles.segRow}>
          {[{ k: 'existing', label: `历史 BF（${briefs.length}）` }, { k: 'new', label: '新建 BF' }].map(s => {
            const active = briefMode === s.k;
            return (
              <TouchableOpacity key={s.k} style={[styles.segBtn, active && styles.segBtnActive]} onPress={() => setBriefMode(s.k)} activeOpacity={0.8}>
                <Text style={[styles.segText, active && styles.segTextActive]}>{s.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {briefMode === 'existing' ? (
          briefs.length === 0 ? (
            <Text style={styles.hint}>还没有保存过的 BF，切换到「新建 BF」上传第一份。</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {briefs.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(b => {
                const active = b.id === selectedBriefId;
                return (
                  <View key={b.id} style={[styles.pickCard, active && styles.pickCardActive]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <TouchableOpacity style={{ flex: 1 }} onPress={() => setSelectedBriefId(active ? null : b.id)} activeOpacity={0.8}>
                        <Text style={[styles.pickTitle, active && styles.pickTitleActive]} numberOfLines={1}>{b.brand || '未识别品牌'}{b.product ? ' · ' + b.product : ''}</Text>
                      </TouchableOpacity>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} onPress={() => setBriefDetail(b)}>
                          <Ionicons name="information-circle-outline" size={15} color={colors.textTertiary} />
                        </TouchableOpacity>
                        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }} onPress={() => confirmDelete(() => {
                          removeBrief(b.id);
                          if (selectedBriefId === b.id) setSelectedBriefId(null);
                          if (currentBriefId === b.id) setCurrentBriefId(null);
                        }, '删除这条 BF 记录？')}>
                          <Ionicons name="close-circle-outline" size={15} color={colors.textTertiary} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedBriefId(active ? null : b.id)} activeOpacity={0.8}>
                      <Text style={styles.pickSub}>{b.date || ''} ｜ {b.requirements ? b.requirements.length : 0} 条要求</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )
        ) : (
          <View>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickFile} disabled={busy === 'file'}>
              <Ionicons name={busy === 'file' ? 'hourglass-outline' : 'attach'} size={20} color={colors.primary} />
              <Text style={styles.uploadBtnText}>{busy === 'file' ? '正在解析文件…' : '上传 BF 文件（PDF / Word / PPT / 图片 / txt）'}</Text>
            </TouchableOpacity>
            {fileName ? (
              <View style={styles.fileInfoBox}>
                <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                <Text style={styles.fileInfoText} numberOfLines={1}>已读取：{fileName}</Text>
                <TouchableOpacity onPress={() => { setFileName(''); setBriefText(''); setParsedBrief(null); setCurrentBriefId(null); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={styles.fileClearText}>清除</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <Text style={styles.smallHint}>上传后自动提取文字与图片并保存到历史 BF。点击下方按钮进行 AI 解析（若配置了支持视觉的模型，AI 会同时读取文件中的图片，完整理解 BF 要求），解析后自动更新历史记录。也可直接粘贴 BF 内容到下方输入框。解析规则可在「AI 中心 → Prompt 管理」自定义（场景：BF 解析）。</Text>
            <Field label="或直接粘贴 BF 内容">
              <TextField
                value={briefText}
                onChangeText={setBriefText}
                placeholder={'例如：\n品牌：某品牌\n产品：散粉\n要求：标题带「亲测」；正文提及控油和持妆；禁止出现「最好」等词'}
                multiline
                style={{ minHeight: 100 }}
              />
            </Field>
            <PrimaryButton
              title={aiEnabled ? 'AI 解析合作要求' : '解析合作要求'}
              icon="scan-outline"
              onPress={() => doParse(briefText)}
              disabled={busy === 'parse'}
            />
            {busy === 'parse' ? <StreamBox text={streamText} reasoning={streamReasoning} label="AI 正在理解 BF 内容…" /> : null}
            {!aiReady && (
              <OutlineButton
                title="没有 AI？复制解析 Prompt，去免费 AI 问"
                icon="copy-outline"
                small
                style={{ marginTop: spacing.sm }}
                onPress={openBriefFallback}
              />
            )}
            {parsedBrief ? (
              <View style={styles.parsedBox}>
                <View style={styles.parsedRow}>
                  <Badge text={parsedBrief.brand ? `品牌：${parsedBrief.brand}` : '未识别品牌'} color={parsedBrief.brand ? colors.primary : colors.textSecondary} bg={parsedBrief.brand ? colors.primarySoft : colors.graySoft} />
                  <Badge text={parsedBrief.product ? `产品：${parsedBrief.product}` : '未识别产品'} color={parsedBrief.product ? colors.primary : colors.textSecondary} bg={parsedBrief.product ? colors.primarySoft : colors.graySoft} />
                </View>
                {parsedBrief.sellingPoints && parsedBrief.sellingPoints.length > 0 && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Text style={styles.parsedLabel}>核心卖点</Text>
                    {parsedBrief.sellingPoints.map((p, i) => <Text key={i} style={styles.parsedItem}>· {p}</Text>)}
                  </View>
                )}
                {parsedBrief.requirements && parsedBrief.requirements.length > 0 && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Text style={styles.parsedLabel}>合作要求（{parsedBrief.requirements.length} 条）</Text>
                    {parsedBrief.requirements.map((r, i) => <Text key={i} style={styles.parsedItem}>· {r}</Text>)}
                  </View>
                )}
                {parsedBrief.forbidden && parsedBrief.forbidden.length > 0 && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Text style={[styles.parsedLabel, { color: colors.danger }]}>禁止事项</Text>
                    {parsedBrief.forbidden.map((r, i) => <Text key={i} style={[styles.parsedItem, { color: colors.danger }]}>· {r}</Text>)}
                  </View>
                )}
                {!parsedBrief.brand && (!parsedBrief.requirements || parsedBrief.requirements.length === 0) ? (
                  <Text style={styles.smallHint}>未识别到明确结构，建议 BF 里用「品牌：」「要求：」分行书写，或开启 AI 模式解析。</Text>
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </Card>

      {/* 步骤 3：我的要求 */}
      <Card>
        <CardTitle title="我的补充要求（可选）" icon="create-outline" subtitle="BF 之外你自己的要求，会一并写进文案" />
        <Field label="我的要求">
          <TextField
            value={myReq}
            onChangeText={setMyReq}
            placeholder="如：开头用悬念、语气再活泼一点、多放使用前后对比、结尾加互动引导…"
            multiline
            style={{ minHeight: 64 }}
          />
        </Field>
      </Card>

      {/* 步骤 4：风格合集 */}
      <Card>
        <CardTitle title="选择模仿的风格合集" icon="albums-outline" subtitle="风格合集 = 同一类笔记的集合，AI 会模仿这类笔记的共性" />
        {sets.length === 0 ? (
          <EmptyState icon="albums-outline" text="当前人设下还没有风格合集" sub="到「风格训练」创建合集并添加历史笔记样本" />
        ) : (
          sets.map(s => {
            const active = s.id === selectedSetId;
            const traits = s.aiTraits || analyzeStyleSet(s.samples);
            return (
              <TouchableOpacity key={s.id} style={[styles.setCard, active && styles.setCardActive]} onPress={() => setSelectedSetId(active ? null : s.id)} activeOpacity={0.85}>
                <View style={styles.setCardTop}>
                  <Text style={[styles.setCardTitle, active && { color: colors.primary }]}>{s.title}</Text>
                  {active ? <Badge text="已选" icon="checkmark" color={colors.white} bg={colors.primary} size="sm" /> : <Badge text={`${s.samples.length} 篇样本`} color={colors.textSecondary} bg={colors.graySoft} size="sm" />}
                </View>
                {s.summary ? <Text style={styles.setCardSummary} numberOfLines={2}>{s.summary}</Text> : null}
                {s.samples.length > 0 ? (
                  <Text style={styles.setCardShot} numberOfLines={1}>
                    {aiEnabled ? 'AI 会直接模仿这 ' + s.samples.length + ' 篇原文写作' : `本地引擎会按这 ${s.samples.length} 篇提炼共性`}
                  </Text>
                ) : null}
                {traits && traits.contentSummary ? (
                  <Text style={styles.setCardTraits} numberOfLines={2}>{traits.contentSummary}</Text>
                ) : null}
              </TouchableOpacity>
            );
          })
        )}
      </Card>

      <View style={{ paddingHorizontal: spacing.lg }}>
        <PrimaryButton
          title={aiEnabled ? 'AI 按要求和风格生成文案' : '按要求和风格生成文案'}
          icon="sparkles"
          onPress={generate}
          loading={busy === 'generate'}
        />
        {busy === 'generate' ? <StreamBox text={streamText} reasoning={streamReasoning} label={aiEnabled ? 'AI 正在模仿风格写作…' : '正在生成文案…'} /> : null}
      </View>

      {!aiReady && (
        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.sm }}>
          <OutlineButton
            title="没有 AI？复制完整 Prompt（含风格和案例）去免费 AI"
            icon="copy-outline"
            onPress={openPostFallback}
          />
        </View>
      )}

      {/* 生成结果 */}
      {output ? (
        <Card style={{ marginTop: spacing.md }}>
          <CardTitle
            title="生成结果"
            icon="document-text-outline"
            right={badWords.length > 0 ? <Badge text={`${badWords.length} 个违禁词`} icon="warning" color={colors.danger} bg={colors.primaryFaint} size="sm" /> : <Badge text="无违禁词" icon="shield-checkmark" color={colors.success} bg={colors.greenSoft} size="sm" />}
          />

          <SectionLabel icon="text-outline" title="标题建议" action="点标题复制" />
          {(output.titles || []).map((t, i) => (
            <TouchableOpacity key={i} style={styles.titleItem} onPress={() => copyText(t)} activeOpacity={0.8}>
              <Text style={styles.titleIndex}>{i + 1}</Text>
              <Text style={styles.titleItemText}>{t}</Text>
            </TouchableOpacity>
          ))}

          <SectionLabel icon="image-outline" title="封面建议" action="点击复制" />
          <TouchableOpacity onPress={() => copyText(output.cover)}>
            <Text style={styles.outputText}>{output.cover}</Text>
          </TouchableOpacity>

          <SectionLabel icon="images-outline" title="图片建议" action="点击复制" />
          <TouchableOpacity onPress={() => copyText(output.images)}>
            <Text style={styles.outputText}>{output.images}</Text>
          </TouchableOpacity>

          <SectionLabel icon="chatbox-ellipses-outline" title="正文" action="点击复制" />
          <TouchableOpacity onPress={() => copyText(output.content)}>
            <Text style={styles.outputText}>{output.content}</Text>
          </TouchableOpacity>

          <SectionLabel icon="pricetags-outline" title={`话题词（${(output.tags || []).length} 个）`} action="点单个复制" />
          <View style={styles.tagWrap}>
            {(output.tags || []).map((t, i) => (
              <TouchableOpacity key={i} style={styles.tagChip} onPress={() => copyText(t)} activeOpacity={0.8}>
                <Text style={styles.tagChipText}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.smallHint}>已自动附加常用话题词</Text>

          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flex: 1 }}>
              <OutlineButton title="复制全部" icon="copy-outline" onPress={() => copyText(output.fullText || buildFullText(output))} />
            </View>
            {badWords.length > 0 && (
              <View style={{ flex: 1 }}>
                <DangerButton title="替换违禁词" icon="build-outline" onPress={fixBadWords} />
              </View>
            )}
          </View>
        </Card>
      ) : null}

      {/* BF 详情弹窗（可编辑） */}
      <BriefDetailModal
        brief={briefDetail}
        onClose={() => setBriefDetail(null)}
        onSave={(patch) => { updateBrief(briefDetail.id, patch); Alert.alert('已保存', 'BF 详情已更新'); }}
      />

      {/* 文案生成历史记录 */}
      {(db.postHistory || []).length > 0 && (
        <Card style={{ marginTop: spacing.md }}>
          <CardTitle title={'生成记录（' + (db.postHistory || []).length + ' 条）'} icon="time-outline" subtitle="点击查看历史生成的文案，防止丢失" />
          {(db.postHistory || []).map((h) => (
            <View key={h.id} style={styles.historyItem}>
              <TouchableOpacity style={{ flex: 1 }} onPress={() => setPostDetail(h)} activeOpacity={0.8}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                  <Badge text={h.source} size="sm" color={h.source === 'AI' ? colors.primary : colors.textSecondary} bg={h.source === 'AI' ? colors.primarySoft : colors.graySoft} />
                  <Text style={styles.historyDate}>{h.date}</Text>
                </View>
                <Text style={styles.historyTitle} numberOfLines={1}>
                  {h.briefBrand ? `${h.briefBrand}${h.briefProduct ? ' · ' + h.briefProduct : ''}` : '无品牌 BF'}
                  {h.persona ? ` · ${h.persona}` : ''}
                </Text>
                <Text style={styles.historyPreview} numberOfLines={2}>
                  {(h.output.titles || []).slice(0, 2).join(' / ') || (h.output.content || '').slice(0, 50)}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => confirmDelete(() => removePostHistory(h.id), '删除这条生成记录？')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle-outline" size={16} color={colors.textTertiary} />
              </TouchableOpacity>
            </View>
          ))}
        </Card>
      )}

      {/* 文案历史详情弹窗 */}
      <PostDetailModal
        post={postDetail}
        onClose={() => setPostDetail(null)}
        onUse={(p) => { setOutput(p.output); setPostDetail(null); Alert.alert('已载入', '历史文案已载入到生成结果区，可查看或复制'); }}
      />

      {/* 免 Key 兜底弹窗 */}
      <FallbackPromptModal
        visible={!!fallbackModal}
        title={fallbackModal ? fallbackModal.title : ''}
        prompt={fallbackModal ? fallbackModal.prompt : ''}
        onClose={() => setFallbackModal(null)}
        onApply={applyFallback}
      />
    </Screen>
  );
}

// ===== BF 详情弹窗：可编辑历史 BF =====
function BriefDetailModal({ brief, onClose, onSave }) {
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (brief) {
      setForm({
        brand: brief.brand || '',
        product: brief.product || '',
        date: brief.date || '',
        sellingPoints: (brief.sellingPoints || []).join('\n'),
        requirements: (brief.requirements || []).join('\n'),
        forbidden: (brief.forbidden || []).join('\n'),
        content: brief.content || '',
      });
    }
  }, [brief]);
  if (!brief || !form) return null;
  const toLines = (s) => (s || '').split('\n').map(x => x.trim()).filter(Boolean);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const save = () => {
    onSave({
      brand: form.brand.trim(),
      product: form.product.trim(),
      date: form.date.trim(),
      sellingPoints: toLines(form.sellingPoints),
      requirements: toLines(form.requirements),
      forbidden: toLines(form.forbidden),
      content: form.content,
    });
    onClose();
  };
  return (
    <ModalBox visible={!!brief} title="编辑 BF 详情" onClose={onClose}>
      <Field label="品牌">
        <TextField value={form.brand} onChangeText={(t) => set('brand', t)} placeholder="如：花西子" />
      </Field>
      <Field label="产品">
        <TextField value={form.product} onChangeText={(t) => set('product', t)} placeholder="如：空气蜜粉" />
      </Field>
      <Field label="日期 / 档期 DDL">
        <TextField value={form.date} onChangeText={(t) => set('date', t)} placeholder="如：2026-08-20" />
      </Field>
      <Field label="核心卖点（每行一条）">
        <TextField multiline value={form.sellingPoints} onChangeText={(t) => set('sellingPoints', t)} placeholder="每行一条卖点" />
      </Field>
      <Field label="合作要求（每行一条）">
        <TextField multiline value={form.requirements} onChangeText={(t) => set('requirements', t)} placeholder="每行一条要求" />
      </Field>
      <Field label="禁止事项（每行一条）">
        <TextField multiline value={form.forbidden} onChangeText={(t) => set('forbidden', t)} placeholder="每行一条禁止事项" />
      </Field>
      <Field label="原始 BF 文本">
        <TextField multiline value={form.content} onChangeText={(t) => set('content', t)} placeholder="BF 原文" />
      </Field>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <OutlineButton title="关闭" onPress={onClose} style={{ flex: 1 }} />
        <PrimaryButton title="保存修改" icon="save-outline" onPress={save} style={{ flex: 1 }} />
      </View>
    </ModalBox>
  );
}

// ===== 文案历史详情弹窗 =====
function PostDetailModal({ post, onClose, onUse }) {
  if (!post) return null;
  const o = post.output || {};
  return (
    <ModalBox visible={!!post} title="生成记录详情" onClose={onClose}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm }}>
        <Badge text={post.source} size="sm" color={post.source === 'AI' ? colors.primary : colors.textSecondary} bg={post.source === 'AI' ? colors.primarySoft : colors.graySoft} />
        <Badge text={post.date} size="sm" color={colors.textSecondary} bg={colors.graySoft} />
        {post.persona ? <Badge text={`人设：${post.persona}`} size="sm" color={colors.primary} bg={colors.primarySoft} /> : null}
        {post.styleSet ? <Badge text={`风格：${post.styleSet}`} size="sm" color={colors.textSecondary} bg={colors.graySoft} /> : null}
      </View>
      {post.briefBrand ? <Text style={styles.parsedLabel}>品牌：{post.briefBrand}{post.briefProduct ? ' · 产品：' + post.briefProduct : ''}</Text> : null}

      {(o.titles || []).length > 0 && (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.parsedLabel}>标题建议</Text>
          {o.titles.map((t, i) => <Text key={i} style={styles.parsedItem}>{i + 1}. {t}</Text>)}
        </View>
      )}
      {o.cover ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.parsedLabel}>封面建议</Text>
          <Text style={styles.outputText}>{o.cover}</Text>
        </View>
      ) : null}
      {o.images ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.parsedLabel}>图片建议</Text>
          <Text style={styles.outputText}>{o.images}</Text>
        </View>
      ) : null}
      {o.content ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.parsedLabel}>正文</Text>
          <Text style={styles.outputText}>{o.content}</Text>
        </View>
      ) : null}
      {(o.tags || []).length > 0 ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text style={styles.parsedLabel}>话题词</Text>
          <View style={styles.tagWrap}>
            {o.tags.map((t, i) => <View key={i} style={styles.tagChip}><Text style={styles.tagChipText}>{t}</Text></View>)}
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        <OutlineButton title="关闭" onPress={onClose} style={{ flex: 1 }} />
        <PrimaryButton title="载入到结果区" icon="arrow-up-circle-outline" onPress={() => onUse(post)} style={{ flex: 1 }} />
      </View>
    </ModalBox>
  );
}

// ===== 免 Key 兜底弹窗：复制完整 Prompt → 免费 AI → 粘贴结果回来解析 =====
function FallbackPromptModal({ visible, title, prompt, onClose, onApply }) {
  const [reply, setReply] = useState('');

  const copyPrompt = async () => {
    await Clipboard.setStringAsync(prompt);
    Alert.alert('已复制', '已把完整 Prompt 复制到剪贴板。去任意免费 AI（豆包 / Kimi / DeepSeek 网页版）粘贴发送即可');
  };

  const applyReply = () => {
    if (!reply.trim()) { Alert.alert('请先粘贴 AI 返回的内容'); return; }
    const data = extractJSON(reply);
    if (!data) {
      Alert.alert('解析失败', '没有识别到可用的结果。请把 AI 的完整输出（包含 { } 的那部分）整段复制回来再粘贴');
      return;
    }
    onApply(data);
    setReply('');
    Alert.alert('已应用', 'AI 返回的结果已解析并填回页面');
  };

  return (
    <ModalBox visible={visible} title={title} onClose={() => { setReply(''); onClose(); }}>
      <Text style={styles.hint}>
        此模式不需要 API Key：复制下方完整 Prompt，粘贴到任意免费 AI（豆包 / Kimi / DeepSeek 网页版）发送；再把 AI 返回的内容整段复制回来，粘贴到下方即可解析应用。
      </Text>
      <Field label="完整 Prompt（已包含你的风格、案例与要求）">
        <View style={styles.promptBox}>
          <Text style={styles.promptText} selectable>{prompt}</Text>
        </View>
      </Field>
      <PrimaryButton title="复制 Prompt" icon="copy-outline" onPress={copyPrompt} />

      <View style={{ height: spacing.lg }} />
      <Field label="粘贴 AI 返回的结果（整段复制）">
        <TextField
          value={reply}
          onChangeText={setReply}
          placeholder={'把免费 AI 输出的完整内容粘贴到这里，例如：\n{\n  "titles": ["..."],\n  "content": "..."\n}'}
          multiline
          style={{ minHeight: 110 }}
        />
      </Field>
      <OutlineButton title="解析结果并应用到页面" icon="sync-outline" onPress={applyReply} />
    </ModalBox>
  );
}

// 小标题 + 右侧说明
function SectionLabel({ icon, title, action }) {
  return (
    <View style={styles.sectionLabelRow}>
      <Ionicons name={icon} size={15} color={colors.primary} style={{ marginRight: 6 }} />
      <Text style={styles.sectionLabelText}>{title}</Text>
      <Text style={styles.sectionLabelAction}>{action}</Text>
    </View>
  );
}

function LoadingLine({ text }) {
  return (
    <View style={styles.loadingRow}>
      <ActivityIndicator size="small" color={colors.primary} />
      <Text style={styles.loadingText}>{text}</Text>
    </View>
  );
}

// 流式输出展示：AI 生成过程中实时显示文字，替代纯 spinner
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

// ============================================================
// 违禁词检查 Tab
// ============================================================
function CheckTab() {
  const { db } = useData();
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);

  const run = () => {
    if (!text.trim()) { Alert.alert('请输入要检查的文案'); return; }
    const found = checkBannedWordsRich(text, db.bannedWords);
    const segments = buildHighlightSegments(text, found);
    setResult({ found, segments, length: text.length });
  };

  const clear = () => { setText(''); setResult(null); };

  const highCount = result ? result.found.filter(h => h.risk === 'high').length : 0;
  const midCount = result ? result.found.length - highCount : 0;

  return (
    <Card style={{ marginTop: spacing.md }}>
      <CardTitle title="高危词检测" icon="shield-checkmark-outline" subtitle="接入《高危词表》内置库 + 你的词库，发布前先排查限流/违规风险" />
      <Field label="待检查文案">
        <TextField value={text} onChangeText={setText} placeholder="粘贴你的小红书文案正文…" multiline style={{ minHeight: 180 }} />
      </Field>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PrimaryButton title="开始检测" icon="search" onPress={run} style={{ flex: 1 }} />
        {!!text && <OutlineButton title="清空" onPress={clear} />}
      </View>

      {result && (
        <View style={[styles.parsedBox, { marginTop: spacing.md }]}>
          {result.found.length === 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={18} color={colors.success} style={{ marginRight: 8 }} />
              <Text style={{ color: colors.success, fontSize: font.body, fontWeight: '600' }}>未发现高危词，可放心发布（共 {result.length} 字）</Text>
            </View>
          ) : (
            <>
              {/* 风险概览 */}
              <View style={styles.checkSummary}>
                <View style={[styles.sumItem, { backgroundColor: highCount ? '#FDECEC' : colors.graySoft }]}>
                  <Text style={[styles.sumNum, { color: highCount ? '#E5484D' : colors.textTertiary }]}>{highCount}</Text>
                  <Text style={styles.sumLabel}>高危</Text>
                </View>
                <View style={[styles.sumItem, { backgroundColor: midCount ? '#FEF3E2' : colors.graySoft }]}>
                  <Text style={[styles.sumNum, { color: midCount ? '#D97706' : colors.textTertiary }]}>{midCount}</Text>
                  <Text style={styles.sumLabel}>注意</Text>
                </View>
                <View style={[styles.sumItem, { backgroundColor: colors.graySoft }]}>
                  <Text style={[styles.sumNum, { color: colors.text }]}>{result.found.length}</Text>
                  <Text style={styles.sumLabel}>命中词</Text>
                </View>
              </View>

              {/* 原文内联高亮 */}
              <View style={styles.hlBox}>
                <Text style={styles.hlText}>
                  {result.segments.map((s, i) => s.hit ? (
                    <Text
                      key={i}
                      style={[
                        styles.hlHit,
                        { color: s.hit.risk === 'high' ? '#E5484D' : '#D97706', backgroundColor: s.hit.risk === 'high' ? '#FDECEC' : '#FEF3E2' },
                      ]}
                    >{s.text}</Text>
                  ) : <Text key={i}>{s.text}</Text>)}
                </Text>
              </View>

              {/* 命中明细 */}
              <Text style={styles.hitListTitle}>命中明细（{result.found.length}）</Text>
              {result.found.map((h, i) => {
                const risk = RISK_META[h.risk] || RISK_META.mid;
                const suggestion = suggestReplacement(h.word);
                return (
                  <View key={i} style={styles.hitCard}>
                    <View style={styles.hitHead}>
                      <Text style={styles.hitWord}>{h.word}</Text>
                      <Badge text={h.catLabel} size="sm" color={colors.textSecondary} bg={colors.graySoft} />
                      <Badge text={risk.label} size="sm" color={risk.color} bg={risk.bg} />
                      {h.count > 1 && <Badge text={`×${h.count}`} size="sm" color={colors.textSecondary} bg={colors.graySoft} />}
                    </View>
                    <Text style={styles.hitSug}>建议替换：{suggestion}</Text>
                  </View>
                );
              })}
            </>
          )}
        </View>
      )}
    </Card>
  );
}

// ============================================================
// 风格训练 Tab：人设管理 + 风格合集
// ============================================================
function StyleTab() {
  const {
    db, addPersona, updatePersona, removePersona,
    addStyleSet, updateStyleSet, removeStyleSet, addSetSample, removeSetSample, addSetSamples,
  } = useData();
  const aiEnabled = !!(db.aiSettings && db.aiSettings.enabled);
  const aiSettings = db.aiSettings || {};
  const personas = db.personas || [];
  const styleSets = db.styleSets || [];
  const caseList = (db.cases || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const [activePersonaId, setActivePersonaId] = useState(null);
  const [pModal, setPModal] = useState({ visible: false, editing: null });
  const [pForm, setPForm] = useState({ name: '', homepage: '', bio: '' });
  const [sModal, setSModal] = useState({ visible: false, editing: null });
  const [sForm, setSForm] = useState({ title: '', summary: '' });
  const [sampleModal, setSampleModal] = useState({ visible: false, setId: null });
  const [sampleText, setSampleText] = useState('');
  const [casePickModal, setCasePickModal] = useState({ visible: false, setId: null });
  const [pickedCaseIds, setPickedCaseIds] = useState([]);
  // 新建/编辑合集弹窗里勾选的案例 id
  const [sCaseIds, setSCaseIds] = useState([]);
  // 新建/编辑合集弹窗里：案例搜索词
  const [sSearch, setSSearch] = useState('');
  const [busySetId, setBusySetId] = useState(null);
  // 风格合集 AI 调用的流式展示（按合集 id 记录，供卡片内实时显示）
  const [aiStreamBySet, setAiStreamBySet] = useState({}); // { [setId]: { text, reason } }
  // 编辑 AI 风格画像弹窗
  const [editTraits, setEditTraits] = useState(null); // null | { setId, setTitle }
  const [editDraft, setEditDraft] = useState({
    styleDescription: '', layoutSummary: '', contentSummary: '',
    greeting: '', toneWords: '', openingHabits: '', closingHabits: '', contentTypes: '', topTags: '',
  });

  useEffect(() => {
    if (!activePersonaId && personas.length > 0) setActivePersonaId(personas[0].id);
  }, [personas]);

  const activePersona = personas.find(p => p.id === activePersonaId) || null;
  const activeSets = styleSets.filter(s => s.personaId === activePersonaId);

  const openPModal = (p) => {
    setPForm(p ? { name: p.name, homepage: p.homepage || '', bio: p.bio || '' } : { name: '', homepage: '', bio: '' });
    setPModal({ visible: true, editing: p });
  };

  const runAnalyzeHomepage = () => {
    if (!pForm.homepage.trim()) { Alert.alert('请先粘贴小红书主页链接'); return; }
    const suggestion = analyzeHomepage(pForm.homepage, pForm.name);
    setPForm(f => ({ ...f, bio: suggestion }));
    Alert.alert('已生成定位草稿', '请按真实情况手动修改后再保存');
  };

  const savePersona = () => {
    if (!pForm.name.trim()) { Alert.alert('请填写人设名称'); return; }
    if (pModal.editing) updatePersona(pModal.editing.id, pForm);
    else addPersona({ id: uid(), ...pForm, createdAt: new Date().toISOString().split('T')[0] });
    setPModal({ visible: false });
  };

  const openSModal = (s) => {
    setSForm(s ? { title: s.title, summary: s.summary || '' } : { title: '', summary: '' });
    setSSearch('');
    if (s) {
      // 编辑时回显之前从案例库加入的样本
      const ids = (s.samples || [])
        .filter(x => x.fromCase)
        .map(x => x.caseId || (caseList.find(c => c.title === x.caseTitle) || {}).id)
        .filter(Boolean);
      setSCaseIds([...new Set(ids)]);
    } else {
      setSCaseIds([]);
    }
    setSModal({ visible: true, editing: s });
  };

  // 把选中的案例 id 转成样本结构（新建合集/追加样本/生成描述共用）
  const buildTempSamples = (ids) => caseList
    .filter(c => ids.includes(c.id))
    .map(c => ({
      text: (c.content || '').trim() || `【案例标题】${c.title}`,
      date: c.date || '',
      fromCase: true,
      caseId: c.id,
      caseTitle: c.title,
    }));

  const saveStyleSet = () => {
    if (!sForm.title.trim()) { Alert.alert('请填写合集标题'); return; }
    if (!activePersona) { Alert.alert('请先选择一个人设'); return; }
    const caseSamples = buildTempSamples(sCaseIds);
    // 风格画像由卡片上的「AI 提炼」生成，本弹窗只负责合集标题、概述与案例选择，故保留原有画像
    const finalTraits = sModal.editing ? sModal.editing.aiTraits : null;
    if (sModal.editing) {
      const existing = sModal.editing.samples || [];
      const seen = new Set(existing.filter(x => x.caseId).map(x => x.caseId));
      const extra = caseSamples.filter(x => !seen.has(x.caseId));
      updateStyleSet(sModal.editing.id, {
        ...sForm,
        samples: [...existing, ...extra],
        aiTraits: finalTraits,
      });
      setSModal({ visible: false });
      const msgs = [];
      if (extra.length > 0) msgs.push(`追加了 ${extra.length} 篇案例样本`);
      if (msgs.length > 0) Alert.alert('已保存', msgs.join('，'));
    } else {
      addStyleSet({
        id: uid(),
        personaId: activePersona.id,
        ...sForm,
        samples: caseSamples,
        aiTraits: finalTraits,
      });
      setSModal({ visible: false });
      const msgs = [];
      if (caseSamples.length > 0) msgs.push(`已收录 ${caseSamples.length} 篇案例样本`);
      Alert.alert('已创建', (msgs.length > 0 ? msgs.join('，') + '，' : '') + '可直接用于风格写作');
    }
  };

  const addSample = () => {
    if (!sampleText.trim()) { Alert.alert('请粘贴一篇笔记正文'); return; }
    addSetSample(sampleModal.setId, sampleText.trim());
    setSampleText('');
    setSampleModal({ visible: false, setId: null });
    Alert.alert('已添加', '样本已归入该风格合集，可点「AI 提炼」生成风格画像');
  };

  // 新建合集弹窗里按标题/正文搜索案例
  const filteredCaseList = useMemo(() => {
    const kw = sSearch.trim().toLowerCase();
    if (!kw) return caseList;
    return caseList.filter(c =>
      (c.title || '').toLowerCase().includes(kw) ||
      (c.content || '').slice(0, 60).toLowerCase().includes(kw)
    );
  }, [caseList, sSearch]);

  // 打开「从案例库选择」弹窗
  const openCasePick = (setId) => {
    setSampleModal({ visible: false });
    setPickedCaseIds([]);
    setCasePickModal({ visible: true, setId });
  };

  const toggleCasePick = (id) => {
    setPickedCaseIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);
  };

  // 把选中的案例正文批量加入风格合集，作为 AI 模仿的 few-shot 参考
  const confirmPickCases = () => {
    const setId = casePickModal.setId;
    if (!setId) return;
    const picked = caseList.filter(c => pickedCaseIds.includes(c.id));
    if (picked.length === 0) { Alert.alert('请先勾选案例'); return; }
    const items = picked.map(c => ({
      text: (c.content || '').trim() || `【案例标题】${c.title}`,
      date: c.date || '',
      fromCase: true,
      caseId: c.id,
      caseTitle: c.title,
    }));
    addSetSamples(setId, items);
    setCasePickModal({ visible: false, setId: null });
    Alert.alert('已加入合集', `已把 ${items.length} 篇案例的正文加入「${styleSets.find(s => s.id === setId)?.title || ''}」，写作时 AI 会直接模仿这些原文`);
  };

  // AI 提炼风格画像
  const runAiAnalyze = async (set) => {
    if (set.samples.length === 0) { Alert.alert('还没有样本', '先添加至少 1 篇笔记正文，再让 AI 提炼'); return; }
    if (!aiSettings.apiKey) { Alert.alert('未配置 API Key', 'AI 模式需要先到「设置 - AI 设置」填写密钥'); return; }
    setBusySetId(set.id);
    setAiStreamBySet(prev => ({ ...prev, [set.id]: { text: '', reason: '' } }));
    try {
      const res = await analyzeStyleSetByAI(aiSettings, set.samples, personas.find(p => p.id === set.personaId) || null, '', db.aiPrompts, (delta, isReasoning) => {
        setAiStreamBySet(prev => {
          const cur = prev[set.id] || { text: '', reason: '' };
          return { ...prev, [set.id]: isReasoning ? { ...cur, reason: cur.reason + delta } : { ...cur, text: cur.text + delta } };
        });
      });
      if (res.ok) {
        updateStyleSet(set.id, { aiTraits: res.data });
        Alert.alert('AI 风格画像已生成', res.data.styleDescription || '已保存到该风格合集');
      } else {
        Alert.alert('AI 提炼失败', res.error.message);
      }
    } catch (e) {
      Alert.alert('AI 提炼出错', (e && e.message) || String(e));
    } finally {
      setBusySetId(null);
    }
  };

  // 打开编辑 AI 风格画像弹窗（展示全部画像字段）
  const openEditTraits = (set) => {
    const t = set.aiTraits || {};
    setEditTraits({ setId: set.id, setTitle: set.title });
    setEditDraft({
      styleDescription: t.styleDescription || '',
      layoutSummary: t.layoutSummary || '',
      contentSummary: t.contentSummary || '',
      greeting: (t.greeting || []).join('、'),
      toneWords: (t.toneWords || []).join('、'),
      openingHabits: (t.openingHabits || []).join('、'),
      closingHabits: (t.closingHabits || []).join('、'),
      contentTypes: (t.contentTypes || []).join('、'),
      topTags: (t.topTags || []).join('、'),
    });
  };
  // 把「、/，/逗号/换行」分隔的文本转成数组（用于称呼、口头禅等多值字段）
  const splitTraitsList = (s) => (s || '')
    .split(/[、，,\n\r]/)
    .map(x => x.trim())
    .filter(Boolean);
  // 保存编辑后的风格画像（写回 aiTraits，生成文案时会作为风格指导喂给 AI）
  const saveEditTraits = () => {
    if (!editTraits) return;
    const target = styleSets.find(s => s.id === editTraits.setId);
    if (!target) return;
    const base = target.aiTraits || {};
    updateStyleSet(editTraits.setId, {
      aiTraits: {
        ...base,
        styleDescription: editDraft.styleDescription.trim(),
        layoutSummary: editDraft.layoutSummary.trim(),
        contentSummary: editDraft.contentSummary.trim(),
        greeting: splitTraitsList(editDraft.greeting),
        toneWords: splitTraitsList(editDraft.toneWords),
        openingHabits: splitTraitsList(editDraft.openingHabits),
        closingHabits: splitTraitsList(editDraft.closingHabits),
        contentTypes: splitTraitsList(editDraft.contentTypes),
        topTags: splitTraitsList(editDraft.topTags),
      },
    });
    setEditTraits(null);
    Alert.alert('已保存', '风格画像已更新，生成文案时会按你修改后的内容模仿写作');
  };

  return (
    <Screen contentStyle={{ paddingTop: spacing.md }}>
      {/* ===== 人设管理 ===== */}
      <Card>
        <CardTitle title="博主人设" icon="people-outline" subtitle="自己或模仿对象的账号，粘贴主页链接生成定位草稿" right={
          <GhostButton title="新人设" icon="add" small onPress={() => openPModal(null)} />
        } />
        {personas.length === 0 ? (
          <EmptyState icon="person-add-outline" text="还没有人设" sub="点击「新人设」创建第一个，可上传主页链接自动分析" />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {personas.map(p => {
              const active = p.id === activePersonaId;
              return (
                <TouchableOpacity key={p.id} style={[styles.personaCard, active && styles.personaCardActive]} onPress={() => setActivePersonaId(p.id)} activeOpacity={0.8}>
                  <View style={[styles.pickAvatar, active && { backgroundColor: colors.primary }]}>
                    <Ionicons name="person" size={15} color={active ? colors.white : colors.textTertiary} />
                  </View>
                  <Text style={[styles.personaName, active && { color: colors.primary }]} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.personaMeta} numberOfLines={1}>{p.homepage ? '已绑主页' : '无主页'} · {styleSets.filter(s => s.personaId === p.id).length} 合集</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {activePersona && (
          <View style={styles.activePersonaBox}>
            <View style={{ flex: 1, marginRight: spacing.sm }}>
              <Text style={styles.personaBioTitle}>{activePersona.name} 的定位</Text>
              <Text style={styles.personaBioText} numberOfLines={5}>{activePersona.bio || '未填写定位，点编辑用主页分析或手动填写。'}</Text>
              {activePersona.homepage ? <Text style={styles.personaLink} numberOfLines={1}>{activePersona.homepage}</Text> : null}
            </View>
            <RowActions
              onEdit={() => openPModal(activePersona)}
              onDelete={() => confirmDelete(() => {
                removePersona(activePersona.id);
                setActivePersonaId(personas.length > 1 ? (personas.find(x => x.id !== activePersona.id) || {}).id || null : null);
              }, '删除该人设？其下的风格合集也会一并删除。')}
            />
          </View>
        )}
      </Card>

      {/* ===== 风格合集管理 ===== */}
      <Card>
        <CardTitle title={`风格合集 · ${activePersona ? activePersona.name : '-'}`} icon="albums-outline" subtitle="把同一类笔记归为一个合集，AI 提炼它们的排版与内容共性" right={
          <GhostButton title="新合集" icon="add" small onPress={() => openSModal(null)} />
        } />
        {!activePersona ? (
          <EmptyState icon="person-outline" text="请先创建人设" sub="风格合集归属于某个人设" />
        ) : activeSets.length === 0 ? (
          <EmptyState icon="albums-outline" text="还没有风格合集" sub="点击「新合集」创建，再往里面添加笔记样本" />
        ) : (
          activeSets.map(s => (
            <StyleSetCard
              key={s.id}
              set={s}
              aiEnabled={aiEnabled}
              busy={busySetId === s.id}
              onEdit={() => openSModal(s)}
              onDelete={() => confirmDelete(() => removeStyleSet(s.id), '确定删除这个风格合集吗？')}
              onAddSample={() => { setSampleText(''); setSampleModal({ visible: true, setId: s.id }); }}
              onAddFromCase={() => openCasePick(s.id)}
              onRemoveSample={(idx) => confirmDelete(() => removeSetSample(s.id, idx), '删除这条样本？')}
              onAiAnalyze={() => runAiAnalyze(s)}
              stream={aiStreamBySet[s.id]}
              onEditTraits={() => openEditTraits(s)}
            />
          ))
        )}
      </Card>

      {/* ===== 人设编辑弹窗 ===== */}
      <ModalBox visible={pModal.visible} title={pModal.editing ? '编辑人设' : '新建人设'} onClose={() => setPModal({ visible: false })}>
        <Field label="人设名称" required>
          <TextField value={pForm.name} onChangeText={v => setPForm(f => ({ ...f, name: v }))} placeholder="如：我的账号A / 模仿对象：美妆博主XX" />
        </Field>
        <Field label="小红书主页链接">
          <TextField value={pForm.homepage} onChangeText={v => setPForm(f => ({ ...f, homepage: v }))} placeholder="https://www.xiaohongshu.com/user/profile/xxx" />
        </Field>
        <OutlineButton title="分析主页，生成定位草稿" icon="sparkles" small onPress={runAnalyzeHomepage} />
        <View style={{ height: spacing.md }} />
        <Field label="人设定位（可手动改写）">
          <TextField value={pForm.bio} onChangeText={v => setPForm(f => ({ ...f, bio: v }))} placeholder="描述这个账号的定位：领域、主张、人设标签、语言风格…" multiline style={{ minHeight: 120 }} />
        </Field>
        <Text style={styles.smallHint}>生成的只是建议草稿，请按真实情况修改。保存后到「风格写作」即可选用。</Text>
        <PrimaryButton title="保存人设" icon="checkmark" onPress={savePersona} />
      </ModalBox>

      {/* ===== 风格合集编辑弹窗（支持从案例库多选 + 生成风格描述） ===== */}
      <ModalBox visible={sModal.visible} title={sModal.editing ? '编辑风格合集' : '新建风格合集'} onClose={() => setSModal({ visible: false })}>
        <Field label="合集标题" required>
          <TextField value={sForm.title} onChangeText={v => setSForm(f => ({ ...f, title: v }))} placeholder="如：干货教程风 / 好物测评风 / 穿搭清单风" />
        </Field>
        <Field label="合集概述（选填）">
          <TextField value={sForm.summary} onChangeText={v => setSForm(f => ({ ...f, summary: v }))} placeholder="一句话概述这个合集的风格，例如：干货教程风，开头痛点+步骤拆解+清单总结；也可留空，由 AI 提炼画像" multiline style={{ minHeight: 64 }} />
        </Field>

        <Text style={styles.sModalSection}>选择案例（可多选 / 可搜索）</Text>
        <Text style={styles.smallHint}>勾选要归入这个合集的案例，它们的正文会作为 AI 模仿的参考样本。编辑已有合集时会自动勾选已选案例，确认保存即更新成员。</Text>
        {caseList.length === 0 ? (
          <View style={styles.sModalEmptyBox}>
            <Ionicons name="images-outline" size={18} color={colors.textTertiary} />
            <Text style={styles.sModalEmptyText}>案例库还是空的，可先保存合集，再到「案例库」添加案例后回来补充</Text>
          </View>
        ) : (
          <>
            <TextField value={sSearch} onChangeText={setSSearch} placeholder="搜索案例标题…" />
            <View style={{ height: spacing.sm }} />
            {filteredCaseList.length === 0 ? (
              <Text style={styles.hint}>没有匹配「{sSearch}」的案例</Text>
            ) : (
              <View style={styles.sCaseList}>
                {filteredCaseList.map(c => {
                  const checked = sCaseIds.includes(c.id);
                  return (
                    <TouchableOpacity key={c.id} style={[styles.casePickItem, checked && { backgroundColor: colors.primarySoft }]} onPress={() => setSCaseIds(ids => ids.includes(c.id) ? ids.filter(x => x !== c.id) : [...ids, c.id])} activeOpacity={0.8}>
                      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={20} color={checked ? colors.primary : colors.textTertiary} />
                      <View style={{ flex: 1, marginLeft: 8 }}>
                        <Text style={styles.casePickTitle} numberOfLines={1}>{c.title}</Text>
                        <Text style={styles.casePickPreview} numberOfLines={1}>{c.content ? c.content.slice(0, 70) : '（未填写正文，将用标题代替）'}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <View style={{ marginTop: spacing.sm }}>
              <Badge text={sCaseIds.length > 0 ? `已选 ${sCaseIds.length} 篇案例` : '还未选择案例'} icon={sCaseIds.length > 0 ? 'checkmark' : 'information-circle-outline'} color={sCaseIds.length > 0 ? colors.primary : colors.textSecondary} bg={sCaseIds.length > 0 ? colors.primarySoft : colors.graySoft} />
            </View>
          </>
        )}

        <View style={{ height: spacing.md }} />
        <PrimaryButton title={sCaseIds.length > 0 ? `保存（含 ${sCaseIds.length} 篇案例样本）` : '保存'} icon="checkmark" onPress={saveStyleSet} />
      </ModalBox>

      {/* ===== 添加样本弹窗 ===== */}
      <ModalBox visible={sampleModal.visible} title="添加笔记样本" onClose={() => setSampleModal({ visible: false })}>
        <Text style={styles.hint}>粘贴一篇属于该风格的笔记正文（文字为主），AI 会从多篇样本中提炼共性。</Text>
        <Field label="笔记正文">
          <TextField value={sampleText} onChangeText={setSampleText} placeholder="粘贴笔记文字（不带链接）…" multiline style={{ minHeight: 130 }} />
        </Field>
        <OutlineButton title="从案例库选择（一次多选）" icon="albums-outline" small onPress={() => openCasePick(sampleModal.setId)} />
        <View style={{ height: spacing.md }} />
        <PrimaryButton title="添加样本" icon="add" onPress={addSample} />
      </ModalBox>

      {/* ===== 编辑 AI 风格画像弹窗（全部字段可编辑） ===== */}
      <ModalBox visible={!!editTraits} title="编辑风格画像" onClose={() => setEditTraits(null)}>
        {editTraits ? (
          <>
            <Text style={styles.hint}>修改 AI 提炼出的完整风格画像，保存后生成文案会按你调整后的内容模仿。当前合集：{editTraits.setTitle}</Text>
            <Field label="整体风格描述">
              <TextField value={editDraft.styleDescription} onChangeText={v => setEditDraft(d => ({ ...d, styleDescription: v }))} placeholder="一句话整体风格、语气、定位…" multiline style={{ minHeight: 60 }} />
            </Field>
            <Field label="排版共性">
              <TextField value={editDraft.layoutSummary} onChangeText={v => setEditDraft(d => ({ ...d, layoutSummary: v }))} placeholder="分段、emoji、标题样式…" multiline style={{ minHeight: 48 }} />
            </Field>
            <Field label="内容共性">
              <TextField value={editDraft.contentSummary} onChangeText={v => setEditDraft(d => ({ ...d, contentSummary: v }))} placeholder="主题、角度、常用词…" multiline style={{ minHeight: 48 }} />
            </Field>
            <Field label="常用称呼" hint="多个用、分隔，如：姐妹们、宝子们">
              <TextField value={editDraft.greeting} onChangeText={v => setEditDraft(d => ({ ...d, greeting: v }))} placeholder="姐妹们、宝子们" multiline style={{ minHeight: 44 }} />
            </Field>
            <Field label="口头禅 / 语气词" hint="多个用、分隔，如：绝了、真的会谢">
              <TextField value={editDraft.toneWords} onChangeText={v => setEditDraft(d => ({ ...d, toneWords: v }))} placeholder="绝了、真的会谢" multiline style={{ minHeight: 44 }} />
            </Field>
            <Field label="开头习惯">
              <TextField value={editDraft.openingHabits} onChangeText={v => setEditDraft(d => ({ ...d, openingHabits: v }))} placeholder="如：先用痛点引入，再抛出结论" multiline style={{ minHeight: 48 }} />
            </Field>
            <Field label="结尾习惯">
              <TextField value={editDraft.closingHabits} onChangeText={v => setEditDraft(d => ({ ...d, closingHabits: v }))} placeholder="如：引导点赞收藏 + 提问互动" multiline style={{ minHeight: 48 }} />
            </Field>
            <Field label="内容类型" hint="多个用、分隔，如：好物分享、测评、教程干货">
              <TextField value={editDraft.contentTypes} onChangeText={v => setEditDraft(d => ({ ...d, contentTypes: v }))} placeholder="好物分享、测评、教程干货" multiline style={{ minHeight: 44 }} />
            </Field>
            <Field label="高频标签" hint="多个用、分隔，带不带 # 均可">
              <TextField value={editDraft.topTags} onChangeText={v => setEditDraft(d => ({ ...d, topTags: v }))} placeholder="#好物推荐、#平价好物" multiline style={{ minHeight: 44 }} />
            </Field>
            <View style={{ height: spacing.md }} />
            <PrimaryButton title="保存画像" icon="checkmark" onPress={saveEditTraits} />
          </>
        ) : null}
      </ModalBox>

      {/* ===== 从案例库选择弹窗（多选） ===== */}
      <ModalBox visible={casePickModal.visible} title="从案例库选择案例" onClose={() => setCasePickModal({ visible: false })}>
        <Text style={styles.hint}>多选案例，把它们的内容加入该风格合集。写作时 AI 会把这些原文作为参考示例（few-shot）直接模仿，适合「把某类爆文存成一种风格」。</Text>
        {caseList.length === 0 ? (
          <EmptyState icon="images-outline" text="案例库还是空的" sub="先到「案例库」添加案例，再回来挑选" />
        ) : (
          <>
            {caseList.map(c => {
              const checked = pickedCaseIds.includes(c.id);
              return (
                <TouchableOpacity key={c.id} style={styles.casePickItem} onPress={() => toggleCasePick(c.id)} activeOpacity={0.8}>
                  <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={20} color={checked ? colors.primary : colors.textTertiary} />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.casePickTitle} numberOfLines={1}>{c.title}</Text>
                    <Text style={styles.casePickPreview} numberOfLines={2}>{c.content ? c.content.slice(0, 90) : '（未填写正文，将用标题代替）'}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            <PrimaryButton
              title={`加入合集（已选 ${pickedCaseIds.length} 篇）`}
              icon="checkmark-done"
              onPress={confirmPickCases}
              disabled={pickedCaseIds.length === 0}
            />
          </>
        )}
      </ModalBox>
    </Screen>
  );
}

// ===== 单个风格合集卡片 =====
function StyleSetCard({ set, aiEnabled, busy, onEdit, onDelete, onAddSample, onAddFromCase, onRemoveSample, onAiAnalyze, stream, onEditTraits }) {
  const [expanded, setExpanded] = useState(false);
  const localTraits = useMemo(() => analyzeStyleSet(set.samples), [set.samples]);
  const traits = set.aiTraits || localTraits;

  return (
    <View style={styles.setBlock}>
      <View style={styles.setBlockTop}>
        <TouchableOpacity style={{ flex: 1 }} onPress={() => setExpanded(!expanded)} activeOpacity={0.8}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.setBlockTitle}>{set.title}</Text>
            <View style={{ marginLeft: 6 }}><Badge text={`${set.samples.length} 篇`} color={colors.textSecondary} bg={colors.graySoft} size="sm" /></View>
            {set.aiTraits ? <View style={{ marginLeft: 4 }}><Badge text="AI 画像" icon="sparkles" color={colors.primary} bg={colors.primarySoft} size="sm" /></View> : null}
          </View>
          {set.summary ? <Text style={styles.setBlockSummary} numberOfLines={2}>{set.summary}</Text> : null}
        </TouchableOpacity>
        <RowActions onEdit={onEdit} onDelete={onDelete} />
      </View>

      {traits ? (
        <View style={styles.traitsBox}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="sparkles" size={14} color={colors.primary} style={{ marginRight: 5 }} />
              <Text style={[styles.traitsLabel, { color: colors.primary }]}>{set.aiTraits ? 'AI 提炼的风格画像' : '本地提炼的共性'}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <TouchableOpacity onPress={onAiAnalyze} disabled={busy} style={styles.aiMiniBtn} activeOpacity={0.8}>
                {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <><Ionicons name="sparkles" size={13} color={colors.primary} style={{ marginRight: 3 }} /><Text style={styles.aiMiniText}>AI 提炼</Text></>}
              </TouchableOpacity>
              {set.aiTraits ? (
                <TouchableOpacity onPress={onEditTraits} style={[styles.aiMiniBtn, { marginLeft: spacing.sm }]} activeOpacity={0.8}>
                  <Ionicons name="create-outline" size={13} color={colors.primary} style={{ marginRight: 3 }} />
                  <Text style={styles.aiMiniText}>编辑画像</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {set.aiTraits ? (
            <>
              {traits.styleDescription ? <Text style={styles.traitsSummary}>{traits.styleDescription}</Text> : null}
              {traits.layoutSummary ? <View style={styles.traitSection}><Text style={styles.traitSubLabel}>排版</Text><Text style={styles.traitsSummary}>{traits.layoutSummary}</Text></View> : null}
              {traits.contentSummary ? <View style={styles.traitSection}><Text style={styles.traitSubLabel}>内容</Text><Text style={styles.traitsSummary}>{traits.contentSummary}</Text></View> : null}
            </>
          ) : (
            <>
              {traits.layoutSummary ? <View style={styles.traitSection}><Text style={styles.traitSubLabel}>排版</Text><Text style={styles.traitsSummary}>{traits.layoutSummary}</Text></View> : null}
              {traits.contentSummary ? <View style={styles.traitSection}><Text style={styles.traitSubLabel}>内容</Text><Text style={styles.traitsSummary}>{traits.contentSummary}</Text></View> : null}
            </>
          )}

          <View style={styles.traitTagRow}>
            {(traits.contentTypes || []).slice(0, 3).map((c, i) => <Tag key={i} text={c} />)}
            {(traits.greeting || []).slice(0, 2).map((g, i) => <Tag key={i} text={g} />)}
            {(traits.topTags || []).slice(0, 4).map((t, i) => <Tag key={i} text={t} />)}
          </View>
        </View>
      ) : null}

      {busy && stream && (stream.text || stream.reason) ? (
        <StreamBox text={stream.text} reasoning={stream.reason} label="AI 正在提炼风格…" />
      ) : null}

      {expanded && (
        <View style={styles.sampleList}>
          {set.samples.length === 0 ? (
            <Text style={styles.hint}>还没有样本，点「添加样本」粘贴笔记正文，或从案例库直接挑选。</Text>
          ) : (
            set.samples.map((s, i) => (
              <View key={i} style={styles.sampleItem}>
                {s.fromCase ? (
                  <View style={styles.sampleSourceRow}>
                    <Ionicons name="albums-outline" size={11} color={colors.textTertiary} />
                    <Text style={styles.sampleSource} numberOfLines={1}>来自案例库：{s.caseTitle || '案例'}</Text>
                  </View>
                ) : null}
                <Text style={styles.sampleText} numberOfLines={3}>{s.text}</Text>
                <View style={styles.sampleActions}>
                  <Text style={styles.sampleDate}>{s.date}</Text>
                  <TouchableOpacity onPress={() => onRemoveSample(i)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                    <Text style={styles.sampleDel}>删除</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <OutlineButton title="添加样本" icon="add" small onPress={onAddSample} />
            </View>
            <View style={{ flex: 1 }}>
              <GhostButton title="从案例库选" icon="albums-outline" small onPress={onAddFromCase} />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

// ============================================================
// 词库管理 Tab
// ============================================================
function WordsTab() {
  const { db, addBannedWord, removeBannedWord, addCommonTag, removeCommonTag } = useData();
  const bannedWords = db.bannedWords || [];
  const commonTags = db.commonTags || [];
  const [newWord, setNewWord] = useState('');
  const [newTag, setNewTag] = useState('');
  const [expandedCat, setExpandedCat] = useState(null);

  const add = () => {
    if (!newWord.trim()) return;
    addBannedWord(newWord.trim());
    setNewWord('');
    Alert.alert('已添加', `「${newWord.trim()}」已加入违禁词库`);
  };

  const addTag = () => {
    if (!newTag.trim()) return;
    addCommonTag(newTag.trim());
    setNewTag('');
    Alert.alert('已添加', `「#${newTag.trim().replace(/^#+/, '')}」已加入常用话题词`);
  };

  return (
    <>
      <Card>
        <CardTitle title={`常用话题词（${commonTags.length}）`} icon="pricetags-outline" subtitle="写作生成时会自动附加，输入「好物推荐」或「#好物推荐」均可" />
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <TextField value={newTag} onChangeText={setNewTag} placeholder="输入常用话题词，如：好物推荐" />
          </View>
          <TouchableOpacity style={styles.addWordBtn} onPress={addTag} activeOpacity={0.8}>
            <Text style={styles.addWordBtnText}>添加</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.wordCloud}>
          {commonTags.length === 0 ? (
            <Text style={styles.hint}>还没有常用话题词，建议添加你的领域高频词（如：好物分享、测评、学生党、平价）</Text>
          ) : (
            commonTags.map((t, i) => (
              <TouchableOpacity key={i} style={styles.tagChip} onPress={() => confirmDelete(() => removeCommonTag(t), `移除常用话题词「#${t}」？`)} activeOpacity={0.8}>
                <Text style={styles.tagChipText}>#{t}</Text>
                <Ionicons name="close-circle" size={14} color={colors.textTertiary} />
              </TouchableOpacity>
            ))
          )}
        </View>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <CardTitle title={`违禁词库（${bannedWords.length}）`} icon="shield-outline" subtitle="写作时会自动检测，建议包含广告法敏感词与平台限制词" />
        <View style={styles.formRow}>
          <View style={{ flex: 1 }}>
            <TextField value={newWord} onChangeText={setNewWord} placeholder="输入要添加的违禁词" />
          </View>
          <TouchableOpacity style={styles.addWordBtn} onPress={add} activeOpacity={0.8}>
            <Text style={styles.addWordBtnText}>添加</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.wordCloud}>
          {bannedWords.map((w, i) => (
            <TouchableOpacity key={i} style={styles.wordPill} onPress={() => confirmDelete(() => removeBannedWord(w), `从词库移除「${w}」？`)} activeOpacity={0.8}>
              <Text style={styles.wordPillText}>{w}</Text>
              <Ionicons name="close-circle" size={14} color={colors.textTertiary} />
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      <Card style={{ marginTop: spacing.md }}>
        <CardTitle
          title="内置高危词库"
          icon="book-outline"
          subtitle={`来自《高危词表》PDF，共 ${Object.values(BANNED_CATEGORIES).reduce((n, l) => n + l.length, 0)} 词，点击分类展开（只读，自动参与检测）`}
        />
        {CATEGORY_LIST.map(cat => {
          const words = BANNED_CATEGORIES[cat.key] || [];
          const open = expandedCat === cat.key;
          const risk = RISK_META[cat.risk] || RISK_META.mid;
          return (
            <TouchableOpacity key={cat.key} onPress={() => setExpandedCat(open ? null : cat.key)} activeOpacity={0.8} style={styles.catRow}>
              <View style={styles.catRowHead}>
                <Badge text={risk.label} size="sm" color={risk.color} bg={risk.bg} />
                <Text style={styles.catRowTitle}>{cat.label}</Text>
                <Text style={styles.catRowCount}>{words.length} 词</Text>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
              </View>
              {open && (
                <View style={styles.catWords}>
                  {words.map((w, i) => <Text key={i} style={styles.catWord}>{w}</Text>)}
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  // 顶部 Tab
  tabBar: { flexDirection: 'row', backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 8 },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.md, marginHorizontal: 3 },
  tabItemActive: { backgroundColor: colors.primaryFaint },
  tabLabel: { fontSize: 11, color: colors.textTertiary, marginTop: 3, fontWeight: '600' },
  tabLabelActive: { color: colors.primary, fontWeight: '700' },

  hint: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 20, marginBottom: spacing.sm },
  smallHint: { fontSize: font.small, color: colors.textTertiary, lineHeight: 18, marginTop: 4, marginBottom: 8 },
  formRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },

  // 选择卡片
  pickCard: {
    backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginRight: spacing.sm,
    borderWidth: 1.5, borderColor: colors.border, width: 130, minHeight: 92,
  },
  pickCardActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaint },
  pickAvatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.graySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  pickTitle: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  pickTitleActive: { color: colors.primary },
  pickSub: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 4, lineHeight: 15 },
  bioBox: { backgroundColor: colors.primaryFaint, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm },

  // 分段
  segRow: { flexDirection: 'row', backgroundColor: colors.graySoft, borderRadius: radius.md, padding: 3, marginBottom: spacing.md },
  segBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
  segBtnActive: { backgroundColor: colors.card },
  segText: { fontSize: font.caption, color: colors.textSecondary, fontWeight: '600' },
  segTextActive: { color: colors.primary, fontWeight: '700' },

  // BF 上传
  uploadBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primaryFaint, borderRadius: radius.md, paddingVertical: 14,
    borderWidth: 1.5, borderColor: colors.primary, borderStyle: 'dashed', marginBottom: spacing.sm,
  },
  uploadBtnText: { color: colors.primary, fontSize: font.body, fontWeight: '700' },
  fileInfoBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.greenSoft, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10, marginBottom: spacing.sm,
  },
  fileInfoText: { color: colors.text, fontSize: font.caption, flex: 1 },
  fileClearText: { color: colors.danger, fontSize: font.caption, fontWeight: '600' },

  // BF 解析结果
  parsedBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  parsedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  parsedLabel: { fontSize: font.caption, fontWeight: '700', color: colors.text, marginBottom: 4 },
  parsedItem: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 19, marginLeft: 8, marginBottom: 1 },

  // 风格合集选择卡
  setCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1.5, borderColor: colors.border },
  setCardActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaint },
  setCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  setCardTitle: { fontSize: font.body, fontWeight: '700' },
  setCardSummary: { fontSize: font.caption, color: colors.text, marginTop: 4, lineHeight: 18 },
  setCardShot: { fontSize: font.small, color: colors.primary, marginTop: 4, fontWeight: '600' },
  setCardTraits: { fontSize: font.small, color: colors.textSecondary, marginTop: 4, lineHeight: 16 },

  // 生成结果
  sectionLabelRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionLabelText: { fontSize: font.body, fontWeight: '700', color: colors.text, flex: 1 },
  sectionLabelAction: { fontSize: font.tiny, color: colors.textTertiary },
  titleItem: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primaryFaint,
    borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm,
  },
  titleIndex: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, color: colors.white, textAlign: 'center', lineHeight: 20, fontSize: 11, fontWeight: '700', marginRight: 8 },
  titleItemText: { fontSize: font.caption, color: colors.text, lineHeight: 20, flex: 1 },
  outputText: { fontSize: font.caption, lineHeight: 22, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md },
  promptBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  promptText: { fontSize: font.small, color: colors.text, lineHeight: 19 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primarySoft,
    borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6,
  },
  tagChipText: { fontSize: font.caption, color: colors.primary, fontWeight: '600' },

  loadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  loadingText: { fontSize: font.caption, color: colors.textSecondary, marginLeft: 8 },

  // 流式输出
  streamBox: { marginTop: spacing.md, backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  streamHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, backgroundColor: colors.primaryFaint },
  streamHeaderText: { fontSize: font.caption, color: colors.primary, marginLeft: 8, fontWeight: '600' },
  streamCount: { fontSize: font.tiny, color: colors.textTertiary, marginLeft: 'auto' },
  streamPlaceholder: { fontSize: font.caption, color: colors.textTertiary, padding: 16, textAlign: 'center' },
  streamScroll: { maxHeight: 320, padding: 12 },
  streamText: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  streamReasoningBox: { padding: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  streamReasoningLabel: { fontSize: font.tiny, color: colors.textTertiary, marginBottom: 4 },
  streamReasoningText: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 18 },

  // 人设卡片
  personaCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginRight: spacing.sm, borderWidth: 1.5, borderColor: colors.border, width: 140 },
  personaCardActive: { borderColor: colors.primary, backgroundColor: colors.primaryFaint },
  personaName: { fontSize: font.body, fontWeight: '700', color: colors.text },
  personaMeta: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 4 },
  activePersonaBox: { marginTop: spacing.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, flexDirection: 'row' },
  personaBioTitle: { fontSize: font.caption, fontWeight: '700', marginBottom: 4, color: colors.text },
  personaBioText: { fontSize: font.caption, color: colors.textSecondary, lineHeight: 19 },
  personaLink: { fontSize: font.small, color: colors.primary, marginTop: 6 },

  // 风格合集卡片
  setBlock: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  setBlockTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  setBlockTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  setBlockSummary: { fontSize: font.caption, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  traitsBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm },
  traitsLabel: { fontSize: font.caption, fontWeight: '700', marginBottom: 4 },
  traitsSummary: { fontSize: font.caption, color: colors.text, lineHeight: 20 },
  traitSection: { marginTop: spacing.sm },
  traitSubLabel: { fontSize: font.small, fontWeight: '700', color: colors.primary, marginBottom: 3 },
  traitTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 0, marginTop: spacing.sm },
  aiMiniBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  aiMiniText: { fontSize: font.small, color: colors.primary, fontWeight: '700' },
  sampleList: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  sampleItem: { borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 8 },
  sampleSourceRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 },
  sampleSource: { fontSize: font.tiny, color: colors.textTertiary },
  sampleText: { fontSize: font.caption, color: colors.text, lineHeight: 19 },
  sampleActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sampleDate: { fontSize: font.tiny, color: colors.textTertiary },
  sampleDel: { fontSize: font.small, color: colors.danger, fontWeight: '600' },

  // 从案例库选择
  casePickItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  casePickTitle: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  casePickPreview: { fontSize: font.small, color: colors.textSecondary, marginTop: 3, lineHeight: 16 },

  // 新建/编辑合集弹窗（案例多选 + 风格描述生成）
  sModalSection: { fontSize: font.body, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: 4 },
  sModalEmptyBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.graySoft, borderRadius: radius.md, padding: spacing.md },
  sModalEmptyText: { fontSize: font.small, color: colors.textTertiary, marginLeft: 8, flex: 1, lineHeight: 17 },
  sCaseList: { maxHeight: 230 },
  sGenBox: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm },
  sGenLabel: { fontSize: font.small, fontWeight: '700', color: colors.primary },
  sGenText: { fontSize: font.caption, color: colors.text, lineHeight: 20, marginTop: 6 },
  sGenSub: { fontSize: font.small, color: colors.textSecondary, lineHeight: 17, marginTop: 4 },

  // 词库
  addWordBtn: { backgroundColor: colors.primary, borderRadius: radius.md, paddingHorizontal: 18, justifyContent: 'center', height: 46 },
  addWordBtnText: { color: colors.white, fontSize: font.body, fontWeight: '600' },
  wordCloud: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.md },
  wordPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.graySoft,
    borderRadius: radius.pill, paddingLeft: 12, paddingRight: 8, paddingVertical: 6,
  },
  wordPillText: { fontSize: font.caption, color: colors.text },
  badItemRow: { marginBottom: 4 },

  // 高危词检测：风险概览
  checkSummary: { flexDirection: 'row', gap: 8, marginTop: spacing.sm },
  sumItem: { flex: 1, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  sumNum: { fontSize: 22, fontWeight: '800', lineHeight: 26 },
  sumLabel: { fontSize: font.tiny, color: colors.textSecondary, marginTop: 2 },
  // 原文内联高亮
  hlBox: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm, borderWidth: 1, borderColor: colors.border },
  hlText: { fontSize: font.body, lineHeight: 24, color: colors.text },
  hlHit: { fontWeight: '700' },
  // 命中明细卡片
  hitListTitle: { fontSize: font.caption, fontWeight: '700', color: colors.textSecondary, marginTop: spacing.md, marginBottom: spacing.sm },
  hitCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  hitHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  hitWord: { fontSize: font.body, fontWeight: '800', color: colors.text, marginRight: 4 },
  hitSug: { fontSize: font.caption, color: colors.textSecondary, marginTop: 8, lineHeight: 18 },

  // 内置高危词库（按分类可展开）
  catRow: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  catRowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catRowTitle: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  catRowCount: { fontSize: font.tiny, color: colors.textTertiary },
  catWords: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  catWord: { fontSize: font.tiny, color: colors.textSecondary, backgroundColor: colors.graySoft, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },

  // 文案历史记录
  historyItem: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg,
    borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, gap: 8,
  },
  historyDate: { fontSize: font.tiny, color: colors.textTertiary, marginLeft: 6 },
  historyTitle: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  historyPreview: { fontSize: font.small, color: colors.textSecondary, marginTop: 3, lineHeight: 17 },
});
