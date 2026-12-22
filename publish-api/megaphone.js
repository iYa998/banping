// 大喇叭：老师发一句 15 字以内的话，大屏收到后整屏盖住 30 秒。
// 只放内存——它是"现在就要喊"的东西：不落库、不进快照、重启就没了，
// 也不碰 revision（否则老师保存时会被乐观锁误判成冲突）。
//
// 计时口径（2026-12-22 改）：显示时长从大屏收到那一刻算，不从老师发送算。
// 旧版用服务端过期时刻减大屏本机时钟，推送延迟和教室电脑时钟偏快都会
// 吃掉显示时长，实测只剩一两秒。现在 flash 带 id + displayMs，大屏第一次
// 收到就完整显示 displayMs，同一 id 重复拉到不重播；until 仍保留，
// 一是给还没跟版的旧大屏页面兜底，二是服务端只在窗口内下发、过期不复活。
const TEXT_MAX = 15;
const DISPLAY_MS = 30 * 1000;
const WINDOW_MS = 30 * 1000;
const COOLDOWN_MS = 10 * 1000;

export function createMegaphones({ displayMs = DISPLAY_MS, windowMs = WINDOW_MS, cooldownMs = COOLDOWN_MS, now = Date.now } = {}) {
  const activeByClass = new Map(); // classId -> { id, text, until, at, displayMs }
  const lastAt = new Map(); // classId -> 上次发送时刻（冷却用）
  let seq = 0;

  // 仍在下发窗口内的那条；过期的顺手清掉
  function active(classId) {
    const item = activeByClass.get(classId);
    if (!item) return null;
    if (item.until <= now()) {
      activeByClass.delete(classId);
      return null;
    }
    return item;
  }

  function post(classId, raw) {
    const text = String(raw ?? "").replace(/\s+/g, " ").trim();
    const chars = Array.from(text);
    if (!chars.length) return { ok: false, code: "EMPTY", message: "先写要广播的内容" };
    if (chars.length > TEXT_MAX) return { ok: false, code: "TOO_LONG", message: "最多 " + TEXT_MAX + " 个字" };

    const at = now();
    const last = lastAt.get(classId) ?? 0;
    if (at - last < cooldownMs) {
      return { ok: false, code: "COOLDOWN", message: "刚广播过，过几秒再发" };
    }
    lastAt.set(classId, at);
    seq += 1;
    const item = { id: at + "-" + seq, text, until: at + windowMs, at, displayMs };
    activeByClass.set(classId, item);
    return { ok: true, id: item.id, text, until: item.until, displayMs };
  }

  return { post, active, textMax: TEXT_MAX, displayMs, windowMs, cooldownMs };
}
