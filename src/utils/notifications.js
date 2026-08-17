// 手机闹钟/本地通知提醒
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let cachedPermission = null;
// Web 端：保存 setTimeout 句柄，便于取消（仅当前会话内有效）
let webTimers = {};

// 请求/读取通知权限
// 返回 { granted, reason }
//   reason: 'web'          Web 端（用浏览器通知兜底）
//          'unsupported'   当前环境无通知能力
//          'denied'        用户拒绝
export async function ensureNotificationPermission() {
  if (Platform.OS === 'web') {
    if (typeof Notification === 'undefined') return { granted: false, reason: 'unsupported' };
    if (Notification.permission === 'granted') return { granted: true, reason: 'web' };
    if (Notification.permission === 'denied') return { granted: false, reason: 'denied' };
    try {
      const perm = await Notification.requestPermission();
      return { granted: perm === 'granted', reason: perm === 'granted' ? 'web' : 'denied' };
    } catch (e) {
      return { granted: false, reason: 'denied' };
    }
  }
  try {
    if (cachedPermission !== null) return { granted: cachedPermission };
    const current = await Notifications.getPermissionsAsync();
    let status = current.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    const granted = status === 'granted';
    cachedPermission = granted;
    return { granted };
  } catch (e) {
    return { granted: false, reason: 'error' };
  }
}

// 取消某个订单关联的闹钟（native + Web 定时器）
export async function cancelOrderAlarm(orderId) {
  try {
    if (webTimers[orderId]) {
      clearTimeout(webTimers[orderId]);
      delete webTimers[orderId];
    }
  } catch (e) {}
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of scheduled) {
      if (n.content.data && n.content.data.orderId === orderId) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    }
  } catch (e) {}
}

// 取消所有闹钟
export async function cancelAllAlarms() {
  try {
    Object.keys(webTimers).forEach((k) => { clearTimeout(webTimers[k]); delete webTimers[k]; });
  } catch (e) {}
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {}
}

/**
 * 设置 DDL 闹钟提醒
 * @param {object} opt { orderId, title, body, alarmDate }  alarmDate: 'YYYY-MM-DDTHH:mm:ss'
 * @returns { ok, web?, reason? }
 *   ok:true, web:true  Web 端浏览器内提醒（需保持页面打开）
 *   ok:true            原生系统闹钟已设置
 *   ok:false reason    失败原因：no-date / unsupported / no-permission / past
 */
export async function scheduleAlarm({ orderId, title, body, alarmDate }) {
  if (!alarmDate) return { ok: false, reason: 'no-date' };

  // ===== Web 端：用浏览器 Notification 做会话内提醒 =====
  if (Platform.OS === 'web') {
    if (typeof Notification === 'undefined') return { ok: false, reason: 'unsupported' };
    if (Notification.permission !== 'granted') {
      let perm = 'denied';
      try { perm = await Notification.requestPermission(); } catch (e) { perm = 'denied'; }
      if (perm !== 'granted') return { ok: false, reason: 'no-permission' };
    }
    const trigger = new Date(alarmDate).getTime();
    const delay = trigger - Date.now();
    if (delay <= 2000) {
      // 时间已过或太近：跨会话无法补提醒
      return { ok: false, reason: 'past' };
    }
    if (webTimers[orderId]) clearTimeout(webTimers[orderId]);
    webTimers[orderId] = setTimeout(() => {
      try { new Notification(title || '小红书工作台提醒', { body: body || '' }); } catch (e) {}
      delete webTimers[orderId];
    }, delay);
    return { ok: true, web: true };
  }

  // ===== 原生端：系统级本地通知（行为等同手机闹钟提醒） =====
  const perm = await ensureNotificationPermission();
  if (!perm.granted) return { ok: false, reason: 'no-permission' };

  try {
    const triggerDate = new Date(alarmDate);
    if (isNaN(triggerDate.getTime())) return { ok: false, reason: 'bad-date' };

    // 若时间已过，自动改到 1 分钟后触发测试
    if (triggerDate.getTime() <= Date.now()) {
      triggerDate.setTime(Date.now() + 60000);
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: title || '小红书工作台提醒',
        body: body || '你有一个任务需要处理',
        sound: 'default',
        data: { orderId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId: 'default',
      },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: 'error', error: String(e) };
  }
}
