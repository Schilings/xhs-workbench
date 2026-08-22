// ============================================================
// AI 中心：一站式管理所有 AI 相关配置
//   ① API 配置 —— 多套 Key/模型并存，一键切换，无需重填
//   ② 调用历史 —— 每一次请求的完整输入输出（持久化）
//   ③ Prompt 管理 —— 每个场景可自定义/修改系统默认 Prompt
// ============================================================
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Switch, ActivityIndicator, Alert } from 'react-native';
import { useData } from '../data/DataContext';
import { Screen, Card, CardTitle, SectionHeader, Field, TextField, Segmented, ModalBox,
         OutlineButton, PrimaryButton, GhostButton, DangerButton, EmptyState, Badge, Ionicons, confirmDelete } from '../components/ui';
import { LogItem } from '../components/AICallLog';
import { colors, spacing, radius, font } from '../theme';
import { PROVIDERS, getProvider, PROMPT_SCENES, testConnection,
         getAICallLogs, clearAICallLogs } from '../utils/aiModel';
import { parseBriefPrompt, styleProfilePrompt, generatePostPrompt, viralPostAnalysisPrompt } from '../utils/prompts';
import { parseBrief, analyzeStyleSet, generatePostByStyle, checkBannedWords } from '../utils/ai';

// 本地引擎自检用的内置示例（不依赖用户数据，保证可复现）
const SAMPLE_BF = '品牌：元气森林\n产品：外星人电解质水\n要求：标题带「实测」；正文提及补水、电解质与运动场景；突出0糖0卡；禁止出现「最好」「第一」等词\n卖点：0糖0卡、含电解质、运动后快速补水';
const SAMPLE_SAMPLES = [
  { text: '姐妹们！这个宝藏我挖到了！！用了真的会谢，谁懂啊！\n第一步：看成分表\n第二步：查备案\n第三步：对比价格\n真的绝了，冲就完事！ #好物分享 #学生党 #平价' },
  { text: '家人们谁懂啊，实测一周来反馈了！\n先说结论：值得买！\n✅ 质地清爽不油腻\n✅ 持妆一整天不脱\n⚠️ 色号偏白要注意\n有问题评论区见～ #测评 #亲测 #好物推荐' },
];

// 各场景默认 User 模板骨架（{{变量}} 占位，与系统内置生成逻辑一致）
const DEFAULT_USER_SKELETON = {
  briefParse: '以下是品牌方合作简报的完整文本，请解析：\n\n{{text}}',
  styleProfile: '博主的历史笔记如下{{persona}}：\n\n{{samples}}{{notes}}\n\n请提炼其风格共性。',
  postGenerate: '{{persona}}\n\n{{traits}}\n\n{{brief}}\n\n我的额外要求：{{myRequirements}}\n{{commonTags}}\n\n{{samples}}\n\n请按上述创作要求生成笔记。',
  viralAnalysis: '请分析下面这篇小红书笔记：\n\n【标题】\n{{title}}\n\n【正文】\n{{content}}\n\n【数据表现】\n{{stats}}\n\n请输出 JSON 分析结果。',
};

// 取某场景的系统默认模板（system 用内置原文，user 用 {{变量}} 骨架）
function getSceneDefault(key) {
  let def = { system: '' };
  try {
    if (key === 'briefParse') def = parseBriefPrompt('');
    else if (key === 'styleProfile') def = styleProfilePrompt([], null, '');
    else if (key === 'postGenerate') def = generatePostPrompt({});
    else if (key === 'viralAnalysis') def = viralPostAnalysisPrompt('', '', null);
  } catch (e) {}
  return { system: def.system || '', user: DEFAULT_USER_SKELETON[key] || '' };
}

function maskKey(key) {
  if (!key) return '未填 Key';
  const k = String(key);
  if (k.length <= 10) return k.slice(0, 2) + '****';
  return `${k.slice(0, 5)}****${k.slice(-4)}`;
}

export default function AIHubScreen() {
  const { db, aiProfiles, activeProfile, setActiveAiProfile,
          addAiProfile, updateAiProfile, removeAiProfile,
          updateAiSettings, updateAiPrompt, resetAiPrompt } = useData();
  const [tab, setTab] = useState('config');   // config / history / prompts

  return (
    <Screen>
      <Segmented
        options={[{ label: 'API 配置', value: 'config' }, { label: '调用历史', value: 'history' }, { label: 'Prompt 管理', value: 'prompts' }]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'config' && <ConfigTab {...{ db, aiProfiles, activeProfile, setActiveAiProfile, addAiProfile, updateAiProfile, removeAiProfile, updateAiSettings }} />}
      {tab === 'history' && <HistoryTab />}
      {tab === 'prompts' && <PromptTab {...{ db, updateAiPrompt, resetAiPrompt }} />}
    </Screen>
  );
}

// ============================================================
// Tab 1：API 配置管理
// ============================================================
function ConfigTab({ db, aiProfiles, activeProfile, setActiveAiProfile, addAiProfile, updateAiProfile, removeAiProfile, updateAiSettings }) {
  const [editing, setEditing] = useState(null);   // null=列表 / {}=新增 / profile=编辑
  const [localCheck, setLocalCheck] = useState(null); // null | { running, results }
  const aiEnabled = !!(db.aiSettings && db.aiSettings.enabled);
  const aiSettings = db.aiSettings || {};

  // ===== 高级参数：max_tokens / 超时时间（用户可选配置） =====
  const [maxTokensInput, setMaxTokensInput] = useState('');
  const [timeoutInput, setTimeoutInput] = useState('');
  useEffect(() => {
    setMaxTokensInput(aiSettings.maxTokens ? String(aiSettings.maxTokens) : '');
    setTimeoutInput(aiSettings.timeoutMs ? String(Math.round(aiSettings.timeoutMs / 1000)) : '');
  }, [aiSettings.maxTokens, aiSettings.timeoutMs]);

  const saveAdvanced = () => {
    const mt = parseInt(maxTokensInput, 10);
    const ts = parseInt(timeoutInput, 10);
    if (maxTokensInput.trim() && !(mt > 0)) { Alert.alert('max_tokens 格式不对', '请填正整数，如 16000'); return; }
    if (timeoutInput.trim() && !(ts > 0)) { Alert.alert('超时时间格式不对', '请填正整数（秒），如 600'); return; }
    updateAiSettings({
      maxTokens: mt > 0 ? mt : null,
      timeoutMs: ts > 0 ? ts * 1000 : null,
    });
    Alert.alert('已保存', mt > 0 || ts > 0 ? '高级参数已对所有 AI 调用生效' : '已清空自定义，恢复系统默认值');
  };

  const resetAdvanced = () => {
    setMaxTokensInput('');
    setTimeoutInput('');
    updateAiSettings({ maxTokens: null, timeoutMs: null });
    Alert.alert('已恢复默认', 'max_tokens 默认 16000\n超时默认 600 秒（10 分钟）\n推理模型自动用更大值（≥32000 / ≥15 分钟）');
  };

  // ===== 本地引擎自检：用内置示例跑四个模块，验证免费引擎可用 =====
  const runLocalCheck = () => {
    setLocalCheck({ running: true, results: null });
    setTimeout(() => {
      const results = [];
      let traits = null;
      try {
        const brief = parseBrief(SAMPLE_BF);
        const ok = !!(brief && brief.brand && brief.requirements.length > 0);
        results.push({ name: 'BF 合作简报解析', icon: 'document-text-outline', ok, detail: ok ? `品牌「${brief.brand}」· 产品「${brief.product}」· 要求 ${brief.requirements.length} 条` : '未识别到品牌/要求' });
      } catch (e) { results.push({ name: 'BF 合作简报解析', icon: 'document-text-outline', ok: false, detail: String(e) }); }
      try {
        traits = analyzeStyleSet(SAMPLE_SAMPLES);
        const ok = !!(traits && traits.layoutSummary && traits.contentSummary);
        results.push({ name: '风格共性提炼', icon: 'sparkles-outline', ok, detail: ok ? `${(traits.contentSummary || '').slice(0, 36)}…` : '未提炼出共性' });
      } catch (e) { results.push({ name: '风格共性提炼', icon: 'sparkles-outline', ok: false, detail: String(e) }); }
      try {
        const out = generatePostByStyle({ persona: { name: '测评博主', bio: '垂直美妆测评，真实实测不吹不黑' }, setTraits: traits, brief: null, myRequirements: '', commonTags: ['好物推荐'] });
        const ok = !!(out && out.content && out.titles.length >= 3);
        results.push({ name: '文案生成（标题/正文/话题）', icon: 'color-wand-outline', ok, detail: ok ? `标题 ×${out.titles.length} · 正文 ${out.content.length} 字 · 话题 ${out.tags.length} 个` : '生成失败' });
      } catch (e) { results.push({ name: '文案生成（标题/正文/话题）', icon: 'color-wand-outline', ok: false, detail: String(e) }); }
      try {
        const found = checkBannedWords('这个产品绝对最好用', []);
        const ok = found.length > 0;
        results.push({ name: '违禁词检查', icon: 'shield-checkmark-outline', ok, detail: ok ? `示例命中「${found.join('、')}」` : '未命中（异常）' });
      } catch (e) { results.push({ name: '违禁词检查', icon: 'shield-checkmark-outline', ok: false, detail: String(e) }); }
      const allOk = results.every(r => r.ok);
      results.push({ name: allOk ? '本地引擎：正常可用' : '本地引擎：存在异常', icon: allOk ? 'checkmark-circle' : 'alert-circle', ok: allOk, detail: allOk ? '4 个模块全部通过，可完全离线免费使用' : '部分模块异常，请联系我们反馈' });
      setLocalCheck({ running: false, results });
    }, 60);
  };

  return (
    <>
      <SectionHeader icon="hardware-chip-outline" title="AI 总开关" subtitle="关闭时所有场景使用本地免费引擎" />
      <Card style={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowTitle}>{aiEnabled ? '已启用 AI 大模型' : '当前使用本地引擎（免费）'}</Text>
          <Text style={s.rowDesc}>
            {aiEnabled
              ? `生效配置：${activeProfile ? activeProfile.name : '无'} · ${activeProfile ? getProvider(activeProfile.provider).name : ''} ${activeProfile ? (activeProfile.model || getProvider(activeProfile.provider).model) : ''}`
              : '开启后写作助手 / BF 解析 / 爆文分析将调用大模型'}
          </Text>
        </View>
        <Switch
          value={aiEnabled}
          onValueChange={v => updateAiSettings({ enabled: v })}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.white}
        />
      </Card>

      <SectionHeader
        icon="server-outline"
        title={`API 配置（${aiProfiles.length} 套）`}
        subtitle="保存多套不同品牌/模型的 Key，一键切换，无需重填"
        right={
          <TouchableOpacity style={s.addBtn} onPress={() => setEditing({})} activeOpacity={0.8}>
            <Ionicons name="add" size={15} color={colors.white} />
            <Text style={s.addBtnText}>新增</Text>
          </TouchableOpacity>
        }
      />

      {aiProfiles.length === 0 ? (
        <EmptyState icon="server-outline" text="还没有 API 配置" sub="点右上角「新增」添加第一套 API Key" />
      ) : aiProfiles.map(p => {
        const prov = getProvider(p.provider);
        const isActive = activeProfile && activeProfile.id === p.id;
        return (
          <Card key={p.id} style={[s.profileCard, isActive && { borderColor: colors.primary, borderWidth: 1.5 }]}>
            <View style={s.profileHead}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={s.profileName} numberOfLines={1}>{p.name || '未命名配置'}</Text>
                  {isActive ? (
                    <Badge text="使用中" icon="checkmark-circle" size="sm" />
                  ) : !prov.webCors ? (
                    <Badge text="需手机版直连" color={colors.warning} size="sm" />
                  ) : null}
                </View>
                <Text style={s.profileMeta} numberOfLines={1}>
                  {prov.name} · 模型 {p.model || prov.model}
                </Text>
                <Text style={s.profileMeta} numberOfLines={1}>{maskKey(p.apiKey)} · {(p.baseUrl || prov.baseUrl).replace(/^https?:\/\//, '')}</Text>
              </View>
            </View>
            <View style={s.profileActions}>
              {!isActive ? (
                <OutlineButton small title="切换为当前" icon="swap-horizontal-outline" onPress={() => setActiveAiProfile(p.id)} />
              ) : (
                <View style={s.activeTag}><Text style={s.activeTagText}>✓ 当前生效</Text></View>
              )}
              <OutlineButton small title="编辑" icon="create-outline" onPress={() => setEditing(p)} />
              <DangerButton small title="删除" icon="trash-outline"
                onPress={() => confirmDelete(() => removeAiProfile(p.id), `删除配置「${p.name}」后不可恢复（Key 只存本地），确定吗？`)} />
            </View>
          </Card>
        );
      })}

      <Text style={s.tipText}>
        提示：Web 预览版受浏览器跨域限制，只有 Kimi 和硅基流动可直连；DeepSeek / 通义千问请在手机原生 APP 中使用。Key 只保存在你的设备本地。
      </Text>

      <SectionHeader
        icon="options-outline"
        title="高级参数（可选）"
        subtitle="max_tokens 上限与超时时间，对所有 AI 调用生效"
      />
      <Card style={{ padding: spacing.lg }}>
        <Field label={`max_tokens（单次最大输出 token 数，留空用默认 16000${aiSettings.maxTokens ? `，当前：${aiSettings.maxTokens}` : ''}）`}>
          <TextField
            value={maxTokensInput}
            onChangeText={setMaxTokensInput}
            placeholder="如 16000 / 32000"
            keyboardType="numeric"
          />
        </Field>
        <Field label={`超时时间（秒，留空用默认 600 = 10 分钟${aiSettings.timeoutMs ? `，当前：${Math.round(aiSettings.timeoutMs / 1000)} 秒` : ''}）`}>
          <TextField
            value={timeoutInput}
            onChangeText={setTimeoutInput}
            placeholder="如 600 / 1200"
            keyboardType="numeric"
          />
        </Field>
        <View style={{ flexDirection: 'row', marginTop: spacing.sm }}>
          <OutlineButton title="恢复默认" icon="refresh-outline" onPress={resetAdvanced} style={{ flex: 1, marginRight: spacing.sm }} />
          <PrimaryButton title="保存参数" icon="checkmark" onPress={saveAdvanced} style={{ flex: 1 }} />
        </View>
        <Text style={s.tipText}>
          说明：推理模型（deepseek-reasoner / kimi-k2 / v4-flash 等）会自动使用更大的保底值（max_tokens ≥ 32000、超时 ≥ 15 分钟），与你设置的值取较大者。若服务商模型的输出上限低于设置值可能报错，届时把 max_tokens 调小即可。
        </Text>
      </Card>

      <SectionHeader
        icon="eye-outline"
        title="界面体验"
        subtitle="控制 AI 调用过程中的实时展示方式"
      />
      <Card style={{ padding: spacing.lg, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, marginRight: spacing.md }}>
          <Text style={s.rowTitle}>AI 调用悬窗</Text>
          <Text style={s.rowDesc}>开启后，任意页面发起 AI 调用都会在右下角浮窗实时显示生成过程，并保留常驻的「调用日志」浮动按钮；关闭后两者都不再显示，调用日志可到「AI 中心 - 调用历史」查看。</Text>
        </View>
        <Switch
          value={db.aiSettings ? db.aiSettings.showFloating !== false : true}
          onValueChange={(v) => updateAiSettings({ showFloating: v })}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.white}
        />
      </Card>

      <SectionHeader icon="cube-outline" title="本地引擎自检" subtitle="无需 API Key，验证免费离线引擎可用" />
      <Card style={{ padding: spacing.lg }}>
        <GhostButton title="运行本地引擎自检（无需 Key）" icon="cube-outline" onPress={runLocalCheck} />
        <Text style={s.tipText}>
          用内置示例数据跑全部 4 个模块（BF 解析 / 风格提炼 / 文案生成 / 违禁词检查），确认免费引擎正常可用。完全离线运行，不发送任何数据。
        </Text>
      </Card>

      {/* 本地引擎自检弹窗 */}
      <ModalBox visible={!!localCheck} title="本地引擎自检" onClose={() => setLocalCheck(null)}>
        {localCheck && localCheck.running ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={s.tipText}>正在用示例数据运行本地规则引擎…</Text>
          </View>
        ) : (
          <>
            <Text style={s.tipText}>以下全部在本机运行，无需联网、无需 API Key，用于确认免费本地引擎可用：</Text>
            {localCheck && localCheck.results.map((r, i) => (
              <View key={i} style={[s.checkRow, r.ok && { backgroundColor: colors.greenSoft }]}>
                <Ionicons name={r.icon} size={18} color={r.ok ? colors.success : colors.danger} />
                <View style={{ flex: 1, marginLeft: 8 }}>
                  <Text style={[s.checkTitle, { color: r.ok ? colors.success : colors.danger }]}>{r.name}</Text>
                  <Text style={s.checkDetail}>{r.detail}</Text>
                </View>
              </View>
            ))}
            <PrimaryButton title="完成" icon="checkmark" onPress={() => setLocalCheck(null)} />
          </>
        )}
      </ModalBox>

      <ProfileEditModal
        visible={!!editing}
        profile={editing}
        isNew={!editing || !editing.id}
        onClose={() => setEditing(null)}
        onSave={(data) => {
          if (editing && editing.id) updateAiProfile(editing.id, data);
          else addAiProfile({ id: `profile-${Date.now()}`, createdAt: new Date().toISOString().split('T')[0], ...data });
          setEditing(null);
        }}
      />
    </>
  );
}

// 新增 / 编辑配置弹窗（含测试连接）
function ProfileEditModal({ visible, profile, isNew, onClose, onSave }) {
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('deepseek');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState(null);

  useEffect(() => {
    if (visible) {
      const p = profile || {};
      setName(p.name || '');
      setProvider(p.provider || 'deepseek');
      setApiKey(p.apiKey || '');
      setModel(p.model || '');
      setBaseUrl(p.baseUrl || '');
      setTestMsg(null);
    }
  }, [visible]);

  const prov = getProvider(provider);
  const isCustom = provider === 'custom';

  const doTest = async () => {
    if (!apiKey.trim()) { setTestMsg({ ok: false, msg: '请先填写 API Key' }); return; }
    setTesting(true); setTestMsg(null);
    try {
      const res = await testConnection({
        provider, apiKey: apiKey.trim(),
        model: model.trim() || prov.model,
        baseUrl: baseUrl.trim() || prov.baseUrl,
      });
      setTestMsg(res.ok
        ? { ok: true, msg: `✓ 连接成功，AI 回复：「${String(res.data).slice(0, 40)}」` }
        : { ok: false, msg: `✗ ${res.error.message}` });
    } catch (e) {
      setTestMsg({ ok: false, msg: `✗ ${(e && e.message) || e}` });
    } finally {
      setTesting(false);
    }
  };

  return (
    <ModalBox visible={visible} title={isNew ? '新增 API 配置' : '编辑 API 配置'} onClose={onClose} width={640}>
      <Field label="配置名称（如：Kimi 主力 / DeepSeek 备用）" required>
        <TextField value={name} onChangeText={setName} placeholder="给这套配置起个名" />
      </Field>

      <Field label="服务商" required>
        <View style={s.providerGrid}>
          {PROVIDERS.map(p => (
            <TouchableOpacity
              key={p.id}
              style={[s.providerItem, provider === p.id && s.providerItemActive]}
              onPress={() => setProvider(p.id)}
              activeOpacity={0.8}
            >
              <Text style={[s.providerName, provider === p.id && { color: colors.primary }]}>{p.name}</Text>
              <Text style={s.providerDesc} numberOfLines={2}>{p.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Field>

      <Field label="API Key" required>
        <TextField value={apiKey} onChangeText={setApiKey} placeholder="粘贴该服务商的 API Key" secureTextEntry />
      </Field>

      <Field label={`模型名（留空用默认：${prov.modelHint || prov.model}）`}>
        <TextField value={model} onChangeText={setModel} placeholder={prov.model || '填写模型名'} />
      </Field>

      {isCustom && (
        <Field label="API 地址（OpenAI 兼容，如 https://xxx/v1）" required>
          <TextField value={baseUrl} onChangeText={setBaseUrl} placeholder="https://api.example.com/v1" />
        </Field>
      )}

      {!prov.webCors && (
        <Text style={s.corsWarn}>
          ⚠ 该服务商在 Web 预览版受浏览器跨域限制无法直连（测试会报网络错误），请在手机原生 APP 中使用，或改选 Kimi / 硅基流动。
        </Text>
      )}

      {testMsg ? (
        <Text style={[s.testMsg, testMsg.ok ? { color: colors.success } : { color: colors.danger }]}>{testMsg.msg}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', marginTop: spacing.sm }}>
        <OutlineButton title={testing ? '测试中…' : '测试连接'} icon="flash-outline" onPress={doTest} disabled={testing} style={{ flex: 1, marginRight: spacing.sm }} />
        <PrimaryButton
          title="保存"
          icon="checkmark"
          disabled={!name.trim() || !apiKey.trim() || (isCustom && !baseUrl.trim())}
          onPress={() => onSave({
            name: name.trim(), provider, apiKey: apiKey.trim(),
            model: model.trim(), baseUrl: isCustom ? baseUrl.trim() : '',
          })}
          style={{ flex: 1 }}
        />
      </View>
    </ModalBox>
  );
}

// ============================================================
// Tab 2：调用历史（持久化，每次请求的完整输入输出）
// ============================================================
function HistoryTab() {
  const [logs, setLogs] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => { setLogs(getAICallLogs()); }, []);

  return (
    <>
      <SectionHeader
        icon="time-outline"
        title={`历史请求（${logs.length} 条）`}
        subtitle="记录保留在本地，重启 App 也能查看"
        right={
          logs.length ? (
            <TouchableOpacity style={s.refreshBtn} onPress={() => setLogs(getAICallLogs())} activeOpacity={0.8}>
              <Ionicons name="refresh" size={14} color={colors.primary} />
              <Text style={s.refreshText}>刷新</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      {logs.length === 0 ? (
        <EmptyState icon="cloud-offline-outline" text="还没有 AI 调用记录" sub="执行任意一次 AI 操作后回到这里查看完整输入输出" />
      ) : (
        <>
          {logs.map(log => (
            <LogItem key={log.id} log={log}
              expanded={expandedId === log.id}
              onToggle={() => setExpandedId(expandedId === log.id ? null : log.id)} />
          ))}
          <TouchableOpacity style={s.clearBtn} onPress={() => { clearAICallLogs(); setLogs([]); }} activeOpacity={0.8}>
            <Ionicons name="trash-outline" size={14} color={colors.danger} />
            <Text style={s.clearText}>清空全部记录（{logs.length} 条）</Text>
          </TouchableOpacity>
        </>
      )}
    </>
  );
}

// ============================================================
// Tab 3：Prompt 管理（每个场景可自定义系统默认 Prompt）
// ============================================================
function PromptTab({ db, updateAiPrompt, resetAiPrompt }) {
  const [editingKey, setEditingKey] = useState(null);
  const aiPrompts = db.aiPrompts || {};

  return (
    <>
      <SectionHeader icon="text-outline" title="场景 Prompt" subtitle="自定义任意场景的系统/用户 Prompt，用 {{变量}} 引用内容" />
      <Text style={s.tipText}>
        留空则使用系统默认；自定义后立即对所有 AI 调用生效（含免 Key 复制场景）。变量的实际内容会在调用时自动填入。
      </Text>

      {PROMPT_SCENES.map(sc => {
        const custom = aiPrompts[sc.key];
        return (
          <Card key={sc.key} style={{ padding: spacing.lg, marginBottom: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Text style={s.rowTitle}>{sc.name}</Text>
              {custom && custom.system || custom && custom.user ? (
                <Badge text="已自定义" color={colors.warning} icon="pencil" size="sm" />
              ) : (
                <Badge text="系统默认" color={colors.success} icon="shield-checkmark" size="sm" />
              )}
            </View>
            <Text style={s.rowDesc}>{sc.desc}</Text>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <OutlineButton small title="编辑 Prompt" icon="create-outline" onPress={() => setEditingKey(sc.key)} style={{ marginRight: spacing.sm }} />
              {custom && (custom.system || custom.user) ? (
                <DangerButton small title="恢复默认" icon="refresh-outline" onPress={() => resetAiPrompt(sc.key)} />
              ) : null}
            </View>
          </Card>
        );
      })}

      <PromptEditModal
        visible={!!editingKey}
        sceneKey={editingKey}
        custom={editingKey ? aiPrompts[editingKey] : null}
        onClose={() => setEditingKey(null)}
        onSave={(v) => { updateAiPrompt(editingKey, v); setEditingKey(null); }}
      />
    </>
  );
}

function PromptEditModal({ visible, sceneKey, custom, onClose, onSave }) {
  const [system, setSystem] = useState('');
  const [user, setUser] = useState('');
  const [hasCustom, setHasCustom] = useState(false);
  useEffect(() => {
    if (visible) {
      const def = getSceneDefault(sceneKey);
      // 用户已自定义 → 用自定义值；否则直接载入默认值作为起点
      const hasC = !!(custom && (custom.system || custom.user));
      setHasCustom(hasC);
      setSystem((custom && custom.system) || def.system);
      setUser((custom && custom.user) || def.user);
    }
  }, [visible, sceneKey, custom]);

  const scene = PROMPT_SCENES.find(s => s.key === sceneKey);
  if (!scene) return null;
  const def = getSceneDefault(sceneKey);

  return (
    <ModalBox visible={visible} title={`自定义 Prompt · ${scene.name}`} onClose={onClose} width={680}>
      <Text style={s.tipText}>{scene.desc}</Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        {hasCustom ? (
          <Badge text="当前使用自定义" color={colors.warning} icon="pencil" size="sm" />
        ) : (
          <Badge text="当前使用系统默认（已载入，可直接修改）" color={colors.success} icon="shield-checkmark" size="sm" />
        )}
      </View>

      <Text style={s.varTitle}>可用变量（调用时自动替换为实际内容）：</Text>
      <View style={s.varBox}>
        {scene.vars.map(v => (
          <Text key={v.name} style={s.varLine}>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>{`{{${v.name}}}`}</Text>
            <Text style={s.rowDesc}>  {v.desc}</Text>
          </Text>
        ))}
      </View>

      <Field label="System Prompt（角色与规则设定）">
        <TextField value={system} onChangeText={setSystem} multiline
          style={{ minHeight: 200 }} />
      </Field>
      <TouchableOpacity style={s.loadDefaultBtn} onPress={() => { setSystem(def.system); }} activeOpacity={0.8}>
        <Ionicons name="refresh-outline" size={13} color={colors.primary} />
        <Text style={s.loadDefaultText}>载入系统默认 System</Text>
      </TouchableOpacity>

      <Field label="User Prompt（任务内容模板）">
        <TextField value={user} onChangeText={setUser} multiline
          style={{ minHeight: 160 }} />
      </Field>
      <TouchableOpacity style={s.loadDefaultBtn} onPress={() => { setUser(def.user); }} activeOpacity={0.8}>
        <Ionicons name="refresh-outline" size={13} color={colors.primary} />
        <Text style={s.loadDefaultText}>载入默认 User 模板骨架（含{'{{变量}}'}占位）</Text>
      </TouchableOpacity>

      <View style={{ flexDirection: 'row', marginTop: spacing.md }}>
        <OutlineButton title="取消" onPress={onClose} style={{ flex: 1, marginRight: spacing.sm }} />
        <PrimaryButton title="保存自定义" icon="checkmark" onPress={() => onSave({ system: system.trim(), user: user.trim() })} style={{ flex: 1 }} />
      </View>
      <Text style={s.tipText}>保存后自定义 Prompt 立即对所有 AI 调用生效。如需恢复系统默认，回到 Prompt 管理列表点「恢复默认」。</Text>
    </ModalBox>
  );
}

const s = StyleSheet.create({
  rowTitle: { fontSize: font.body, fontWeight: '700', color: colors.text },
  rowDesc: { fontSize: font.caption, color: colors.textSecondary, marginTop: 3, lineHeight: 18 },
  tipText: { fontSize: font.small, color: colors.textTertiary, lineHeight: 19, paddingHorizontal: spacing.xs, marginBottom: spacing.md },

  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  addBtnText: { color: colors.white, fontSize: font.tiny, fontWeight: '700', marginLeft: 3 },

  profileCard: { padding: spacing.lg, marginBottom: spacing.md },
  profileHead: { flexDirection: 'row', alignItems: 'flex-start' },
  profileName: { fontSize: font.body, fontWeight: '700', color: colors.text, marginRight: 8 },
  profileMeta: { fontSize: font.caption, color: colors.textSecondary, marginTop: 4 },
  profileActions: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  activeTag: { paddingVertical: 9, paddingHorizontal: 14 },
  activeTagText: { color: colors.success, fontSize: font.caption, fontWeight: '700' },

  providerGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  providerItem: {
    width: '48%', marginRight: '2%', marginBottom: 8,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    padding: spacing.md, backgroundColor: colors.card,
  },
  providerItemActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  providerName: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  providerDesc: { fontSize: font.tiny, color: colors.textTertiary, marginTop: 3, lineHeight: 15 },

  corsWarn: { fontSize: font.caption, color: colors.warning, backgroundColor: colors.warning + '14', borderRadius: radius.md, padding: spacing.md, lineHeight: 19, marginBottom: spacing.md },
  testMsg: { fontSize: font.caption, fontWeight: '600', lineHeight: 19, marginTop: spacing.sm },

  refreshBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  refreshText: { color: colors.primary, fontSize: font.tiny, fontWeight: '700', marginLeft: 4 },
  clearBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, marginTop: spacing.sm },
  clearText: { color: colors.danger, fontSize: font.caption, fontWeight: '600', marginLeft: 6 },

  varTitle: { fontSize: font.small, fontWeight: '700', color: colors.text, marginBottom: 6 },
  varBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  varLine: { fontSize: font.small, lineHeight: 22 },
  loadDefaultBtn: { flexDirection: 'row', alignItems: 'center', marginTop: -4, marginBottom: spacing.md },
  loadDefaultText: { color: colors.primary, fontSize: font.tiny, fontWeight: '600', marginLeft: 4 },

  checkRow: {
    flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.primaryFaint,
    borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm,
  },
  checkTitle: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  checkDetail: { fontSize: font.small, color: colors.textSecondary, marginTop: 2, lineHeight: 16 },
});
