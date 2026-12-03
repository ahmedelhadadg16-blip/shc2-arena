// Draft-room comfort: "your turn" sound, desktop notification, and the player's own choices (saved in this browser).

export interface Prefs { sound: boolean; notify: boolean; confirm: boolean }
const KEY = 'shc2arena:prefs';
const DEF: Prefs = { sound: true, notify: false, confirm: true };

export function getPrefs(): Prefs {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEF; }
}
export function savePrefs(p: Partial<Prefs>): Prefs {
  const next = { ...getPrefs(), ...p };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}

let ctx: AudioContext | null = null;

/** Browsers only allow sound after the page was clicked once: call this from a click. */
export function unlockAudio() {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume(); } catch { ctx = null; }
}

/** A short two-note chime ('turn') or one soft tick ('tick'). Made in the browser — no sound file needed. */
export function chime(kind: 'turn' | 'tick' = 'turn') {
  if (!getPrefs().sound) return;
  try {
    ctx ??= new AudioContext();
    const notes = kind === 'turn' ? [660, 990] : [540];
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator(), g = ctx!.createGain();
      const t = ctx!.currentTime + i * 0.17;
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(kind === 'turn' ? 0.2 : 0.08, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(ctx!.destination);
      o.start(t); o.stop(t + 0.18);
    });
  } catch { /* no audio on this device */ }
}

export const canNotify = () => typeof Notification !== 'undefined';

export async function askNotify(): Promise<boolean> {
  if (!canNotify()) return false;
  const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  return p === 'granted';
}

/** Desktop notification — only when the tab is in the background (the player is in the game or on Discord). */
export function notify(title: string, body: string) {
  if (!getPrefs().notify || !canNotify() || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const n = new Notification(title, { body, tag: 'shc2arena-turn' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* some browsers only allow notifications from a service worker */ }
}
