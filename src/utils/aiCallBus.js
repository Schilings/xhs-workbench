// 全局 AI 调用状态总线
// 让任意屏幕都能订阅「当前 AI 调用」的流式输出，从而渲染右下角悬窗。
// 与 react-native 解耦，纯 JS 模块，aiModel.js 可直接引用。
let listeners = [];
let state = { busy: false, scene: '', text: '', reasoning: '', error: null };

function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (e) {}
  }
}

export const aiCallBus = {
  subscribe(fn) {
    listeners.push(fn);
    fn(state);
    return () => { listeners = listeners.filter((l) => l !== fn); };
  },
  startCall(scene) {
    state = { busy: true, scene: scene || 'AI 调用', text: '', reasoning: '', error: null };
    emit();
  },
  appendStream(scene, delta, isReasoning) {
    if (isReasoning) {
      state = { ...state, reasoning: (state.reasoning || '') + (delta || '') };
    } else {
      state = { ...state, text: (state.text || '') + (delta || '') };
    }
    emit();
  },
  setError(msg) {
    state = { ...state, error: msg };
    emit();
  },
  endCall() {
    state = { ...state, busy: false };
    emit();
  },
  getState() {
    return state;
  },
};
