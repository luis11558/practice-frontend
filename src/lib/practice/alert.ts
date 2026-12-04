/**
 * Goal-reached alert: a short sound, vibration where supported, and a local notification only if the user
 * already granted the permission (it is never requested here). Everything is best-effort: the visual state is
 * the reliable channel (doc 05 §3: browsers may suspend background tabs).
 */
export function playGoalAlert(): void {
  try {
    navigator.vibrate?.([200, 100, 200])
  } catch {
    // unsupported
  }
  try {
    const Ctx = window.AudioContext
    const ctx = new Ctx()
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9)
    gain.connect(ctx.destination)
    for (const [index, frequency] of [880, 1175].entries()) {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = frequency
      osc.connect(gain)
      osc.start(ctx.currentTime + index * 0.3)
      osc.stop(ctx.currentTime + index * 0.3 + 0.3)
    }
    window.setTimeout(() => void ctx.close(), 1500)
  } catch {
    // autoplay policy or no Web Audio
  }
}

export function notifyGoal(title: string, body: string): void {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body, tag: 'practice-goal' })
    }
  } catch {
    // some mobile browsers only allow notifications through a service worker
  }
}
