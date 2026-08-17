// ============================================================
// AI 调用详情：查看每一次真实 AI 调用的完整输入输出
//  - 输入：发给 AI 的完整 Prompt（system + user 原文）
//  - 输出：AI 的原始回复全文 / 报错信息 / 解析结果
// 全局浮动按钮 AICallLogFAB 挂载在 App 根，任何页面都能点开
// ============================================================
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ModalBox } from './ui';
import { colors, spacing, radius, font } from '../theme';
import { useData } from '../data/DataContext';
import { getAICallLogs, clearAICallLogs, extractJSON, loadAICallHistory } from '../utils/aiModel';

// 截断长文本，点击展开全部（避免渲染数千字导致卡顿）
const TEXT_LIMIT = 600;
function TruncatedText({ text, style, selectable }) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const isLong = text.length > TEXT_LIMIT;
  const display = expanded || !isLong ? text : text.slice(0, TEXT_LIMIT);
  return (
    <View>
      <Text style={style} selectable={selectable}>{display}</Text>
      {isLong ? (
        <TouchableOpacity onPress={() => setExpanded(!expanded)} hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }} style={{ marginTop: 4 }}>
          <Text style={styles.expandBtn}>{expanded ? '收起' : '展开全部（' + text.length + ' 字）'}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// 把 ISO 时间转成易读格式
function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function prettyJSON(obj) {
  try { return JSON.stringify(obj, null, 2); } catch (e) { return String(obj); }
}

// ============ 单条调用详情（导出供 AI 中心复用） ============
export function LogItem({ log, expanded, onToggle }) {
  const parsed = log.ok ? extractJSON(log.raw) : null;
  const errMsg = log.error && (log.error.message || (log.error.type ? `类型：${log.error.type}` : ''));

  return (
    <View style={styles.item}>
      <TouchableOpacity style={styles.itemHead} onPress={onToggle} activeOpacity={0.8}>
        <View style={[styles.statusDot, { backgroundColor: log.ok ? colors.success : colors.danger }]}>
          <Ionicons name={log.ok ? 'checkmark' : 'close'} size={11} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.itemScene} numberOfLines={1}>{log.scene || 'AI 调用'}</Text>
          <Text style={styles.itemMeta} numberOfLines={1}>
            {log.model || '未知模型'} · {fmtTime(log.time)} · {((log.elapsed || 0) / 1000).toFixed(1)}s
          </Text>
        </View>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textTertiary} />
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.itemBody}>
          {/* 请求：完整 Prompt */}
          <Text style={styles.bodyLabel}>① 发给 AI 的完整 Prompt（输入）</Text>
          <View style={styles.promptBlock}>
            {(log.messages || []).map((m, i) => (
              <View key={i} style={styles.msgBlock}>
                <Text style={[styles.msgRole, { color: m.role === 'system' ? colors.primary : colors.warning }]}>
                  {m.role === 'system' ? 'System（角色设定）' : 'User（任务内容）'}
                </Text>
                <TruncatedText text={m.content} style={styles.msgText} selectable />
              </View>
            ))}
          </View>

          {/* 输出：AI 原始回复 */}
          <Text style={styles.bodyLabel}>② AI 原始回复（输出全文）</Text>
          <View style={[styles.rawBlock, !log.ok && { borderLeftColor: colors.danger }]}>
            {log.ok ? (
              <TruncatedText text={log.raw} style={styles.rawText} selectable />
            ) : (
              <>
                <Text style={styles.errText}>✗ 调用未成功{errMsg ? '：' + errMsg : ''}</Text>
                {log.raw ? <TruncatedText text={log.raw} style={styles.rawText} selectable /> : null}
              </>
            )}
          </View>

          {/* 解析结果 */}
          {parsed ? (
            <>
              <Text style={styles.bodyLabel}>③ 解析后的结构化结果</Text>
              <View style={styles.parseBlock}>
                <Text style={styles.parseText} selectable>{prettyJSON(parsed)}</Text>
              </View>
            </>
          ) : log.ok ? (
            <Text style={styles.errText}>未能从回复中解析出 JSON（可复制上方原文核对）</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// ============ AI 调用日志弹窗 ============
export function AICallLogModal({ visible, onClose }) {
  const [logs, setLogs] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    if (visible) {
      setLogs(getAICallLogs());
      setExpandedId(null);
    }
  }, [visible]);

  const clearAll = () => {
    clearAICallLogs();
    setLogs([]);
  };

  return (
    <ModalBox visible={visible} title="AI 调用详情" onClose={onClose} width={680}>
      <Text style={styles.tip}>
        这里能看到每一次真实 AI 调用的完整记录：发给 AI 的 Prompt 原文 + AI 的原始回复全文 + 解析结果，用于核对确实是 AI 的回复。
      </Text>

      {logs.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="cloud-offline-outline" size={30} color={colors.textTertiary} />
          <Text style={styles.emptyText}>还没有 AI 调用记录</Text>
          <Text style={styles.emptySub}>去写作助手、案例分析或设置里执行一次 AI 操作，返回这里就能看到完整输入输出</Text>
        </View>
      ) : (
        <>
          {logs.map((log) => (
            <LogItem
              key={log.id}
              log={log}
              expanded={expandedId === log.id}
              onToggle={() => setExpandedId(expandedId === log.id ? null : log.id)}
            />
          ))}
          <TouchableOpacity style={styles.clearBtn} onPress={clearAll} activeOpacity={0.8}>
            <Ionicons name="trash-outline" size={14} color={colors.danger} />
            <Text style={styles.clearBtnText}>清空全部记录（{logs.length} 条）</Text>
          </TouchableOpacity>
        </>
      )}
    </ModalBox>
  );
}

// ============ 全局浮动按钮 ============
export function AICallLogFAB() {
  const { db } = useData();
  // 同样受「AI 调用悬窗」开关控制：关闭后不显示浮动按钮（调用日志仍在「AI 中心 - 调用历史」可见）
  const enabled = db.aiSettings ? db.aiSettings.showFloating !== false : true;
  const [visible, setVisible] = useState(false);

  // 启动时把持久化的历史请求从磁盘加载进内存
  useEffect(() => { loadAICallHistory(); }, []);

  if (!enabled) return null;

  return (
    <>
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setVisible(true)}
        activeOpacity={0.85}
      >
        <Ionicons name="sparkles" size={18} color={colors.white} />
      </TouchableOpacity>
      <AICallLogModal visible={visible} onClose={() => setVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 96,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
    zIndex: 999,
  },
  tip: {
    fontSize: font.caption,
    color: colors.textSecondary,
    lineHeight: 20,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  emptyBox: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: colors.textSecondary, fontSize: font.body, fontWeight: '600', marginTop: 10 },
  emptySub: { color: colors.textTertiary, fontSize: font.caption, marginTop: 6, textAlign: 'center', lineHeight: 18 },

  item: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  itemHead: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, backgroundColor: colors.card },
  statusDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  itemScene: { fontSize: font.caption, fontWeight: '700', color: colors.text },
  itemMeta: { fontSize: font.tiny, color: colors.textTertiary, marginTop: 3 },

  itemBody: { padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg, overflow: 'hidden' },
  bodyLabel: { fontSize: font.small, fontWeight: '700', color: colors.primary, marginBottom: 6, marginTop: 4 },
  promptBlock: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  msgBlock: { marginBottom: 10, minWidth: 0 },
  msgRole: { fontSize: font.tiny, fontWeight: '700', marginBottom: 4 },
  msgText: { fontSize: font.small, color: colors.text, lineHeight: 19, flexShrink: 1 },

  rawBlock: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: colors.success,
    overflow: 'hidden',
  },
  rawText: { fontSize: font.small, color: colors.text, lineHeight: 19, flexShrink: 1 },
  errText: { fontSize: font.caption, color: colors.danger, fontWeight: '600', lineHeight: 19, marginBottom: 6 },

  parseBlock: { backgroundColor: colors.greenSoft, borderRadius: radius.md, padding: spacing.md, overflow: 'hidden' },
  parseText: { fontSize: font.small, color: colors.text, lineHeight: 19, flexShrink: 1 },

  clearBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, marginTop: spacing.sm,
  },
  clearBtnText: { color: colors.danger, fontSize: font.caption, fontWeight: '600', marginLeft: 6 },
  expandBtn: { fontSize: font.tiny, color: colors.primary, fontWeight: '600' },
});
