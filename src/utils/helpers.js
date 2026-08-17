// 通用工具函数

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

export function formatMoney(num) {
  if (num === null || num === undefined || num === '') return '-';
  const n = Number(num);
  if (isNaN(n)) return '-';
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function formatDate(dateStr) {
  if (!dateStr) return '-';
  return dateStr;
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr + 'T23:59:59');
  const now = new Date();
  const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  return diff;
}

export function ddlInfo(dateStr, status) {
  if (status === 'done') return { text: '已完成', color: '#00C853', cls: 'done' };
  if (!dateStr) return { text: '-', color: '#888888', cls: 'none' };
  const d = daysUntil(dateStr);
  if (d === null) return { text: '-', color: '#888888', cls: 'none' };
  if (d < 0) return { text: `逾期${Math.abs(d)}天`, color: '#D32F2F', cls: 'overdue' };
  if (d === 0) return { text: '今天截止', color: '#FF2442', cls: 'urgent' };
  if (d <= 3) return { text: `${d}天`, color: '#FFB800', cls: 'warning' };
  return { text: `${d}天`, color: '#333333', cls: 'normal' };
}

export function todayStr() {
  return new Date().toISOString().split('T')[0];
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}
