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

export async function ensureNotificationPermission() {
  if (Platform.OS === 'web') {
    return { granted: false, reason: 'web' };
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

// 取消某个订单关联的闹钟
export async function cancelOrderAlarm(orderId) {
  try {
    if (Platform.OS === 'web') return;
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
    if (Platform.OS === 'web') return;
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {}
}

/**
 * 设置DDL闹钟提醒
 * @param {object} opt { orderId, title, body, alarmDate, data }
 */
export async function scheduleAlarm({ orderId, title, body, alarmDate }) {
  if (!alarmDate) return { ok: false, reason: 'no-date' };
  if (Platform.OS === 'web') return { ok: false, reason: 'web' };

  const perm = await ensureNotificationPermission();
  if (!perm.granted) return { ok: false, reason: 'no-permission' };

  try {
    const triggerDate = new Date(alarmDate);
    if (isNaN(triggerDate.getTime())) return { ok: false, reason: 'bad-date' };

    // 若时间已过，自动改到1分钟后触发测试
    if (triggerDate.getTime() <= Date.now()) {
      triggerDate.setTime(Date.now() + 60000);
    }

    const identifier = await Notifications.scheduleNotificationAsync({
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
    return { ok: true, identifier };
  } catch (e) {
    return { ok: false, reason: 'error', error: String(e) };
  }
}
