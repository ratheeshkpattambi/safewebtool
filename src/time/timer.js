import { Tool } from '../common/base.js';

const SETTINGS_KEY = 'safewebtool.timer.settings';
const SESSION_KEY = 'safewebtool.timer.session';
const DISMISS_KEY = 'safewebtool.timer.iosInstallBannerDismissed';
const FAVORITES_KEY = 'safewebtool.timer.favorites';
/** Raise when a default changes, so people who never picked a value get the new one. */
const SETTINGS_VERSION = 4;
const MAX_FAVORITES = 8;
const EXTRA_SECONDS = 10;

const MAX_MINUTES = 99;
const WHEEL_ROW = 40;
const LOOP_MS = 100;
const SAMPLE_RATE = 16000;
/** Longer workouts are rendered in pieces, to keep a piece under 10 MB. */
const TRACK_MS = 5 * 60 * 1000;
/** Silence before the first sound, so a slow speaker cannot swallow it. */
const LEAD_IN_MS = 150;
/** Room for the finish chime after the last second. */
const TAIL_MS = 1500;
/** Outside a workout the screen is only held awake for a while, not forever. */
const IDLE_AWAKE_MS = 5 * 60 * 1000;
const FINISHED_SESSION_TTL_MS = 10 * 60 * 1000;
const RING_LENGTH = 2 * Math.PI * 46;

const PRESETS = [30, 60, 90, 120, 180, 300];

const options = (values, format) => values
  .map((value) => `<option value="${value}">${format(value)}</option>`).join('');

export const template = `
  <style>
    .timer-focus-page { max-width: none; padding: 0; }
    .timer-focus-page > div { background: transparent; box-shadow: none; border: 0; border-radius: 0; overflow: visible; }
    .timer-focus-page > div > div:first-child { display: none; }
    .timer-focus-page > div > div:nth-child(2) { padding: 0; }
    .timer-focus-page .tool-content-area { width: 100%; }
    body.timer-app-mode header, body.timer-app-mode footer { display: none; }
    body.timer-app-mode main { padding: 0; max-width: none; }
    body.timer-app-mode { overflow-x: hidden; }
    /* No scrolling, bouncing or pull-to-refresh under a sweaty hand mid-workout. */
    html.timer-locked, html.timer-locked body { overflow: hidden; overscroll-behavior: none; }

    .timer-app {
      --ready: #ffd60a; --work: #30d158; --rest: #ff453a; --phase: var(--work);
      display: flex; flex-direction: column;
      min-height: 100vh; min-height: 100svh;
      padding: calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 16px)
               calc(env(safe-area-inset-bottom) + 14px) calc(env(safe-area-inset-left) + 16px);
      color: #fff; background: #000;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
      -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
      -webkit-tap-highlight-color: transparent; touch-action: manipulation;
    }
    .timer-app [hidden] { display: none !important; }
    .timer-app:not([data-state="idle"]) { position: fixed; inset: 0; z-index: 60; height: 100dvh; min-height: 0; }
    .timer-app[data-phase="ready"] { --phase: var(--ready); }
    .timer-app[data-phase="rest"] { --phase: var(--rest); }

    .timer-column { width: 100%; max-width: 430px; margin: 0 auto; }
    .timer-bar { display: flex; align-items: center; justify-content: space-between; min-height: 40px; }
    .timer-bar strong { font-size: 17px; font-weight: 600; }
    .timer-back-link, .timer-bar span { min-width: 84px; font-size: 17px; }
    .timer-back-link { color: #ff9f0a; padding: 8px 0; }

    .timer-wheels { position: relative; display: flex; justify-content: center; gap: 4px; height: ${WHEEL_ROW * 5}px; margin: 4px 0 10px; padding-right: 26px; }
    .timer-wheels::before {
      content: ''; position: absolute; left: 0; right: 0; top: ${WHEEL_ROW * 2}px; height: ${WHEEL_ROW}px;
      border-radius: 9px; background: #1c1c1e;
    }
    .timer-wheel-group { position: relative; display: flex; align-items: center; }
    .timer-wheel {
      width: 78px; height: 100%; overflow-y: scroll; scroll-snap-type: y mandatory; overscroll-behavior: contain;
      scrollbar-width: none; touch-action: pan-y; padding: ${WHEEL_ROW * 2}px 0; border-radius: 9px;
      -webkit-mask-image: linear-gradient(transparent, #000 40%, #000 60%, transparent);
      mask-image: linear-gradient(transparent, #000 40%, #000 60%, transparent);
    }
    .timer-wheel::-webkit-scrollbar { display: none; }
    .timer-wheel:focus-visible { outline: 2px solid #ff9f0a; }
    .timer-wheel div {
      height: ${WHEEL_ROW}px; line-height: ${WHEEL_ROW}px; scroll-snap-align: center; cursor: pointer;
      text-align: right; padding-right: 14px; font-size: 25px; font-variant-numeric: tabular-nums; color: #98989f;
    }
    .timer-wheel div.on { color: #fff; }
    .timer-wheel-group span { font-size: 17px; font-weight: 600; min-width: 42px; }

    .timer-presets { display: grid; grid-template-columns: repeat(6, 1fr); gap: 7px; margin-bottom: 14px; }
    .timer-presets button {
      min-height: 44px; border-radius: 22px; background: #1c1c1e; color: #fff; font-size: 15px; font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .timer-presets button[aria-pressed="true"] { background: #ff9f0a; color: #000; font-weight: 600; }

    .timer-favorites { display: flex; gap: 7px; overflow-x: auto; scrollbar-width: none; margin: 0 -16px 14px; padding: 0 16px; }
    .timer-favorites::-webkit-scrollbar { display: none; }
    .timer-favorites button { flex: none; min-height: 44px; padding: 0 16px; border-radius: 22px; background: #1c1c1e; color: #fff; font-size: 15px; font-weight: 500; font-variant-numeric: tabular-nums; }
    .timer-favorites button[aria-pressed="true"] { background: #ff9f0a; color: #000; }
    .timer-favorites #saveBtn { background: transparent; color: #ff9f0a; padding: 0 8px; }

    .timer-list { border-radius: 12px; background: #1c1c1e; overflow: hidden; }
    .timer-row { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 46px; padding: 0 14px; font-size: 17px; }
    .timer-row + .timer-row { border-top: 1px solid #2f2f33; }
    .timer-row small { display: block; font-size: 13px; color: #98989f; line-height: 1.3; padding-bottom: 6px; }
    .timer-row select {
      appearance: none; -webkit-appearance: none; background: transparent; color: #98989f; border: 0; font-size: 17px;
      text-align: right; text-align-last: right; min-height: 44px; padding: 0 0 0 40px; cursor: pointer;
    }
    .timer-row select:focus-visible { outline: 2px solid #ff9f0a; }
    .timer-row option { color: #000; background: #fff; }
    .timer-switch { flex: none; appearance: none; -webkit-appearance: none; position: relative; width: 51px; height: 31px; border-radius: 16px; background: #39393d; cursor: pointer; transition: background-color .2s; }
    .timer-switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 50%; background: #fff; transition: transform .2s; }
    .timer-switch:checked { background: #30d158; }
    .timer-switch:checked::after { transform: translateX(20px); }
    .timer-switch:focus-visible { outline: 2px solid #ff9f0a; outline-offset: 2px; }
    .timer-note { margin: 10px 4px 0; font-size: 13px; line-height: 1.4; color: #98989f; }
    .timer-note button { color: #ff9f0a; padding: 6px; }

    .timer-face { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; }
    #timerPhase { font-size: 30px; line-height: 1.1; font-weight: 700; color: var(--phase); }
    #timerSet { font-size: 20px; font-weight: 600; min-height: 26px; color: #d1d1d6; }
    .timer-ring { position: relative; width: min(100%, 50svh, 520px); aspect-ratio: 1; container-type: inline-size; display: grid; place-items: center; }
    .timer-ring svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
    .timer-ring circle { fill: none; stroke-width: 5; stroke: #1c1c1e; }
    .timer-ring #timerProgress { stroke: var(--phase); stroke-linecap: round; stroke-dasharray: ${RING_LENGTH}; transition: stroke-dashoffset ${LOOP_MS}ms linear; }
    #timerDisplay { position: relative; font-size: 34cqw; line-height: 1; font-weight: 600; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
    #timerDisplay[data-size="long"] { font-size: 28cqw; }
    #timerDisplay[data-size="single"] { font-size: 56cqw; color: var(--phase); }
    #timerStatus { font-size: 15px; line-height: 1.35; min-height: 20px; text-align: center; color: #98989f; }
    .timer-app[data-state="paused"] #timerDisplay { opacity: .5; }
    .timer-extras { display: flex; gap: 12px; min-height: 44px; }
    .timer-extras button { min-height: 44px; min-width: 96px; padding: 0 18px; border-radius: 22px; background: #1c1c1e; color: #fff; font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .timer-extras button:active { opacity: .7; }
    /* Readable from the floor, and with the sound off. */
    .timer-app[data-state="done"] { background: #0a3d1a; }
    .timer-app[data-state="done"] :is(#timerPhase, #timerSet, #timerStatus) { color: #fff; }
    .timer-app[data-state="done"] #timerProgress { stroke: #fff; }
    @media (prefers-reduced-motion: no-preference) {
      .timer-app[data-state="done"] { animation: timer-done .5s ease-in-out 6 alternate; }
      @keyframes timer-done { from { background: #0a3d1a; } to { background: #1f9d43; } }
    }

    .timer-actions { position: sticky; bottom: 0; display: flex; gap: 12px; padding: 14px 0 calc(env(safe-area-inset-bottom) + 2px); background: #000; }
    .timer-app:not([data-state="idle"]) .timer-actions { background: transparent; }
    .timer-actions button { flex: 1; min-height: 62px; border-radius: 31px; font-size: 22px; font-weight: 600; background: #2c2c2e; color: #fff; }
    .timer-actions #startPauseBtn { flex: 2; background: #30d158; color: #00240b; }
    .timer-app[data-state="running"] #startPauseBtn { background: #ff9f0a; color: #2b1900; }
    .timer-actions button:active { opacity: .7; }
    .timer-actions button:disabled { opacity: .35; }
    .timer-actions button:focus-visible, .timer-presets button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }

    /* Phone on its side: give the width to the digits and use a slim bar as progress. */
    @media (orientation: landscape) and (max-height: 520px) {
      .timer-app:not([data-state="idle"]) .timer-column { max-width: none; }
      .timer-face { gap: 0; }
      #timerPhase { font-size: 24px; }
      #timerSet { font-size: 16px; min-height: 0; }
      .timer-ring { width: 100%; aspect-ratio: auto; container-type: normal; }
      .timer-ring svg { display: none; }
      .timer-ring #timerDisplay { font-size: min(30vw, 50svh); }
      .timer-extras { position: absolute; top: 8px; right: calc(env(safe-area-inset-right) + 16px); }
      .timer-actions { padding-top: 6px; }
      .timer-actions button { min-height: 50px; font-size: 19px; }
    }
  </style>

  <div class="tool-container">
    <div id="timerApp" class="timer-app" data-state="idle" data-phase="work">
      <div id="timerSetup" class="timer-column" style="flex: 1">
        <div class="timer-bar">
          <a href="/time" class="timer-back-link" aria-label="Back to Time tools">&lsaquo; Tools</a>
          <strong>Timer</strong>
          <span></span>
        </div>

        <div class="timer-wheels" role="group" aria-label="Duration">
          <div class="timer-wheel-group"><div id="minutesWheel" class="timer-wheel" tabindex="0" role="spinbutton" aria-label="Minutes" aria-valuemin="0" aria-valuemax="${MAX_MINUTES}"></div><span aria-hidden="true">min</span></div>
          <div class="timer-wheel-group"><div id="secondsWheel" class="timer-wheel" tabindex="0" role="spinbutton" aria-label="Seconds" aria-valuemin="0" aria-valuemax="59"></div><span aria-hidden="true">sec</span></div>
        </div>

        <div class="timer-presets" role="group" aria-label="Quick durations">
          ${PRESETS.map((s) => `<button type="button" class="presetBtn" data-seconds="${s}">${formatClock(s)}</button>`).join('')}
        </div>

        <div id="favorites" class="timer-favorites" role="group" aria-label="Saved workouts"></div>

        <div class="timer-list">
          <label class="timer-row"><span>Get ready</span>
            <select id="readySelect">${options([0, 2, 3, 5, 10, 15], (s) => (s ? `${s} sec` : 'Off'))}</select></label>
          <label class="timer-row"><span>Sets</span>
            <select id="setsSelect">${options(Array.from({ length: 20 }, (_, i) => i + 1), (n) => n)}</select></label>
          <label class="timer-row" id="restRow"><span>Rest between sets</span>
            <select id="restSelect">${options([0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180], (s) => (s ? formatClock(s) : 'None'))}</select></label>
          <label class="timer-row"><span>Show</span>
            <select id="directionSelect"><option value="down">Time left</option><option value="up">Time passed</option></select></label>
          <label class="timer-row"><span>Sound</span>
            <select id="soundSelect"><option value="clear">Clear</option><option value="soft">Soft</option><option value="loud">Loud</option><option value="off">Off</option></select></label>
          <label class="timer-row"><span>Halfway signal</span>
            <input id="halfToggle" type="checkbox" class="timer-switch"></label>
          <label class="timer-row"><span>Tick every second</span>
            <input id="tickToggle" type="checkbox" class="timer-switch"></label>
          <label class="timer-row" id="silentRow"><span style="padding-top: 8px">Sound in silent mode<small>Turn off to keep your music playing.</small></span>
            <input id="silentToggle" type="checkbox" class="timer-switch"></label>
        </div>

        <p id="iosInstallBanner" class="timer-note" hidden>Use it like an app: Share &rarr; Add to Home Screen.
          <button id="dismissInstallBanner" type="button" aria-label="Dismiss install tip">Hide</button></p>
      </div>

      <div id="timerFace" class="timer-face timer-column" hidden>
        <div id="timerPhase" role="status"></div>
        <div class="timer-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle id="timerProgress" cx="50" cy="50" r="46"/></svg>
          <div id="timerDisplay" role="timer"></div>
        </div>
        <div id="timerSet"></div>
        <div class="timer-extras">
          <button id="extraBtn" type="button" aria-label="Add ${EXTRA_SECONDS} seconds">+${EXTRA_SECONDS} sec</button>
          <button id="skipBtn" type="button">Skip</button>
        </div>
        <div id="timerStatus"></div>
      </div>

      <div class="timer-actions timer-column">
        <button id="endBtn" type="button" hidden>End</button>
        <button id="startPauseBtn" type="button">Start</button>
      </div>
    </div>

    <div hidden>
      <button id="logHeader" type="button">Logs</button>
      <textarea id="logContent" readonly></textarea>
    </div>
  </div>
`;

function formatClock(totalSeconds) {
  const seconds = Math.max(0, totalSeconds);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function readStored(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key));
  } catch {
    return null;
  }
}

function store(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or full storage: the timer still works, it just forgets.
  }
}

function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isIosSafari() {
  const ua = window.navigator.userAgent;
  return isIos() && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

function isStandaloneMode() {
  return window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

/** Phases placed one after the other: `start` and `end` are seconds into the workout. */
function placePhases(phases) {
  let start = 0;
  return phases.map((phase) => {
    const placed = { ...phase, start, end: start + phase.seconds };
    start = placed.end;
    return placed;
  });
}

/** The whole workout as back-to-back phases, each a whole number of seconds. */
function buildPhases({ seconds, ready, sets, rest }) {
  const phases = ready ? [{ type: 'ready', seconds: ready, set: 1 }] : [];
  for (let set = 1; set <= sets; set += 1) {
    phases.push({ type: 'work', seconds, set, half: seconds >= 20 ? Math.ceil(seconds / 2) : null });
    if (rest && set < sets) phases.push({ type: 'rest', seconds: rest, set: set + 1 });
  }
  return placePhases(phases);
}

function describeWorkout({ seconds, sets, rest }) {
  if (sets === 1) return formatClock(seconds);
  return `${sets} × ${formatClock(seconds)}${rest ? ` / ${formatClock(rest)}` : ''}`;
}

/** Which sound, if any, belongs to a whole second of the workout. */
function cueAt(phases, second, { tick, half }) {
  const total = phases.at(-1).end;
  if (second >= total) return second === total ? 'finish' : null;
  const phase = phases.find((p) => second < p.end);
  const left = phase.end - second;
  if (second === phase.start && phase.type === 'work') return 'go';
  if (second === phase.start && phase.type === 'rest') return 'rest';
  if (left <= 3) return 'countdown';
  if (half && phase.half && second === phase.start + phase.half) return 'half';
  return tick ? 'tick' : null;
}

/** Loud adds overtones, which carry over music better than volume alone. */
const SOUNDS = {
  clear: { wave: 'sine', pitch: 1, gain: 1 },
  soft: { wave: 'sine', pitch: 0.6, gain: 0.5 },
  loud: { wave: 'square', pitch: 1.35, gain: 1.25 },
};

/** [frequency Hz, start s, length s, volume] */
const CUES = {
  tick: [[1100, 0, 0.07, 0.7]],
  countdown: [[740, 0, 0.12, 0.6]],
  go: [[1175, 0, 0.45, 0.7]],
  rest: [[587, 0, 0.18, 0.6], [440, 0.2, 0.3, 0.6]],
  half: [[880, 0, 0.09, 0.45], [880, 0.15, 0.09, 0.45]],
  finish: [[880, 0, 0.18, 0.7], [1109, 0.22, 0.18, 0.7], [1319, 0.44, 0.6, 0.75]],
};

/** Turns [[second, cue], ...] into a WAV file; seconds are counted from the file's start. */
function renderWav(cues, seconds, sound) {
  const samples = Math.ceil(seconds * SAMPLE_RATE);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const ascii = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples * 2, true);

  const pcm = new Int16Array(buffer, 44);
  for (const [at, cue] of cues) {
    for (const [frequency, offset, length, level] of CUES[cue]) {
      const first = Math.round((at + offset) * SAMPLE_RATE);
      const count = Math.round(length * SAMPLE_RATE);
      const fade = Math.min(count / 4, SAMPLE_RATE * 0.01);
      const step = (2 * Math.PI * frequency * sound.pitch) / SAMPLE_RATE;
      const peak = Math.min(1, level * sound.gain) * 32767;
      for (let i = 0; i < count && first + i < samples; i += 1) {
        const wave = Math.sin(step * i);
        const envelope = Math.min(1, i / fade, (count - i) / fade);
        pcm[first + i] = (sound.wave === 'square' ? Math.sign(wave) : wave) * envelope * peak;
      }
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

class TimerTool extends Tool {
  constructor() {
    super({
      id: 'timer',
      name: 'Timer',
      category: 'time',
      needsFileUpload: false,
      hasOutput: false,
      needsProcessButton: false,
      template
    });

    this.settings = this.loadSettings();
    this.phases = [];
    /** Wall-clock start, moved forward by pauses. Real time, so a locked phone cannot slow it. */
    this.startedAt = 0;
    this.pausedElapsed = null;
    this.state = 'idle';
    this.loopId = null;
    /** Where in the workout, in ms, the current sound track begins. */
    this.trackFrom = 0;
    this.trackEnd = 0;
    this.soundOkAt = 0;
    this.soundTriedAt = 0;
    this.wakeLock = null;
    this.wakeLockPending = false;
    this.awakeTimeoutId = null;
    this.destroyed = false;
  }

  getElementsMap() {
    return Object.fromEntries([
      'timerApp', 'timerSetup', 'timerFace', 'timerPhase', 'timerDisplay', 'timerSet', 'timerStatus',
      'timerProgress', 'minutesWheel', 'secondsWheel', 'readySelect', 'setsSelect', 'restSelect', 'restRow',
      'directionSelect', 'soundSelect', 'halfToggle', 'favorites', 'extraBtn', 'skipBtn', 'tickToggle', 'silentToggle', 'silentRow', 'startPauseBtn', 'endBtn',
      'iosInstallBanner', 'dismissInstallBanner', 'logHeader', 'logContent'
    ].map((id) => [id, id]));
  }

  async setup() {
    document.body.classList.add('timer-app-mode');
    document.querySelector('.tool-page')?.classList.add('timer-focus-page');
    this.dressBrowser();
    this.setupControls();
    this.setupInstallBanner();

    this._onVisible = () => this.handleReturn();
    this._onKey = (event) => this.handleKey(event);
    document.addEventListener('visibilitychange', this._onVisible);
    window.addEventListener('pageshow', this._onVisible);
    document.addEventListener('keydown', this._onKey);

    this.restoreSession();
    this.renderState();
    this.log('Timer ready', 'info');
  }

  /**
   * router.js swaps the page without reloading it, so everything that is not a DOM node
   * has to be stopped here or it keeps beeping on the next page. The session stays stored:
   * coming straight back after an accidental swipe resumes the workout.
   */
  destroy() {
    this.destroyed = true;
    this.stopLoop();
    this.silence();
    this.releaseWakeLock();
    window.clearTimeout(this.awakeTimeoutId);
    document.removeEventListener('visibilitychange', this._onVisible);
    window.removeEventListener('pageshow', this._onVisible);
    document.removeEventListener('keydown', this._onKey);
    document.documentElement.classList.remove('timer-locked');
    this.undressBrowser?.();
    if (this.track) URL.revokeObjectURL(this.track.src);
    this.track = null;
    this.setMediaControls(false);
    if ('audioSession' in navigator) navigator.audioSession.type = 'auto';
  }

  /** Black status bar, and drawing under the notch, for as long as the timer is open. */
  dressBrowser() {
    const theme = document.querySelector('meta[name="theme-color"]');
    const viewport = document.querySelector('meta[name="viewport"]');
    const before = [theme?.content, viewport?.content];
    if (theme) theme.content = '#000000';
    if (viewport) viewport.content = `${viewport.content}, viewport-fit=cover`;
    this.undressBrowser = () => {
      if (theme) theme.content = before[0];
      if (viewport) viewport.content = before[1];
    };
  }

  // ---- Settings ----

  loadSettings() {
    const saved = readStored(SETTINGS_KEY) || {};
    if (saved.version !== SETTINGS_VERSION) {
      delete saved.seconds;
      delete saved.ready;
      delete saved.tick;
      delete saved.silent;
      delete saved.sound;
    }
    const pick = (value, min, max, fallback) => (Number.isInteger(value) && value >= min && value <= max ? value : fallback);
    return {
      version: SETTINGS_VERSION,
      seconds: pick(saved.seconds, 1, MAX_MINUTES * 60 + 59, 120),
      ready: pick(saved.ready, 0, 15, 2),
      sets: pick(saved.sets, 1, 20, 1),
      rest: pick(saved.rest, 0, 180, 15),
      direction: saved.direction === 'up' ? 'up' : 'down',
      sound: saved.sound === 'off' || SOUNDS[saved.sound] ? saved.sound : 'clear',
      half: saved.half !== false,
      tick: saved.tick !== false,
      silent: saved.silent !== false
    };
  }

  changeSettings(changes) {
    Object.assign(this.settings, changes);
    if (this.settings.seconds > 0) store(SETTINGS_KEY, this.settings);
    this.renderSetup();
  }

  setupControls() {
    const el = this.elements;
    this.buildWheel(el.minutesWheel, MAX_MINUTES);
    this.buildWheel(el.secondsWheel, 59);

    const selects = { readySelect: 'ready', setsSelect: 'sets', restSelect: 'rest' };
    for (const [id, key] of Object.entries(selects)) {
      el[id].addEventListener('change', () => this.changeSettings({ [key]: Number(el[id].value) }));
    }
    el.directionSelect.value = this.settings.direction;
    el.directionSelect.addEventListener('change', () => this.changeSettings({ direction: el.directionSelect.value }));
    el.soundSelect.value = this.settings.sound;
    el.soundSelect.addEventListener('change', () => {
      this.changeSettings({ sound: el.soundSelect.value });
      this.previewSound();
    });
    el.halfToggle.checked = this.settings.half;
    el.halfToggle.addEventListener('change', () => this.changeSettings({ half: el.halfToggle.checked }));
    el.tickToggle.checked = this.settings.tick;
    el.tickToggle.addEventListener('change', () => this.changeSettings({ tick: el.tickToggle.checked }));
    // Without this the browser always sounds in silent mode, and there is nothing to choose.
    el.silentRow.hidden = !('audioSession' in navigator);
    el.silentToggle.checked = this.settings.silent;
    el.silentToggle.addEventListener('change', () => this.changeSettings({ silent: el.silentToggle.checked }));

    document.querySelectorAll('.presetBtn').forEach((button) => {
      button.addEventListener('click', () => {
        this.changeSettings({ seconds: Number(button.dataset.seconds) });
        this.positionWheels();
      });
    });

    this.favorites = (readStored(FAVORITES_KEY) || []).filter((f) => f?.seconds > 0 && f.sets > 0);
    el.favorites.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button?.id === 'saveBtn') this.toggleFavorite();
      else if (button) {
        this.changeSettings({ ...this.favorites[Number(button.dataset.index)] });
        this.positionWheels();
      }
    });

    el.extraBtn.addEventListener('click', () => this.addTime());
    el.skipBtn.addEventListener('click', () => this.skipPhase());
    el.startPauseBtn.addEventListener('click', () => this.primaryAction());
    el.endBtn.addEventListener('click', () => this.end());
    // iOS only grants sound and the wake lock inside a tap, and can take both away (a call,
    // Low Power Mode, a reload). Any later touch quietly gets them back.
    // touchend and click are the events iOS accepts as permission to play sound.
    ['touchend', 'click'].forEach((type) => el.timerApp.addEventListener(type, () => this.wakeUp()));
  }

  isCurrent(favorite) {
    return ['seconds', 'ready', 'sets', 'rest'].every((key) => favorite[key] === this.settings[key]);
  }

  toggleFavorite() {
    const others = this.favorites.filter((f) => !this.isCurrent(f));
    if (others.length === this.favorites.length) {
      const { seconds, ready, sets, rest } = this.settings;
      others.unshift({ seconds, ready, sets, rest });
    }
    this.favorites = others.slice(0, MAX_FAVORITES);
    store(FAVORITES_KEY, this.favorites);
    this.renderSetup();
  }

  buildWheel(wheel, max) {
    wheel.innerHTML = Array.from({ length: max + 1 }, (_, i) => `<div aria-hidden="true">${i}</div>`).join('');
    wheel.addEventListener('scroll', () => this.readWheels(), { passive: true });
    wheel.addEventListener('click', (event) => {
      const index = [...wheel.children].indexOf(event.target);
      if (index >= 0) wheel.scrollTo({ top: index * WHEEL_ROW, behavior: 'smooth' });
    });

    let typed = '';
    let typedAt = 0;
    wheel.addEventListener('keydown', (event) => {
      const current = Number(wheel.getAttribute('aria-valuenow'));
      let next = null;
      if (event.key === 'ArrowUp') next = current + 1;
      else if (event.key === 'ArrowDown') next = current - 1;
      else if (/^\d$/.test(event.key)) {
        typed = Date.now() - typedAt < 1000 ? typed + event.key : event.key;
        typedAt = Date.now();
        next = Number(typed) <= max ? Number(typed) : Number(typed = event.key);
      }
      if (next === null) return;
      event.preventDefault();
      wheel.scrollTop = Math.min(max, Math.max(0, next)) * WHEEL_ROW;
    });
  }

  positionWheels() {
    // Taken first: moving one wheel fires a scroll event that re-reads both.
    const { seconds } = this.settings;
    this.positioning = true;
    this.elements.minutesWheel.scrollTop = Math.floor(seconds / 60) * WHEEL_ROW;
    this.elements.secondsWheel.scrollTop = (seconds % 60) * WHEEL_ROW;
    this.positioning = false;
    this.renderSetup();
  }

  readWheels() {
    // A hidden wheel reports 0, which would wipe the chosen time.
    if (this.positioning || this.state !== 'idle') return;
    const { minutesWheel, secondsWheel } = this.elements;
    const seconds = Math.round(minutesWheel.scrollTop / WHEEL_ROW) * 60 + Math.round(secondsWheel.scrollTop / WHEEL_ROW);
    if (seconds !== this.settings.seconds) this.changeSettings({ seconds });
  }

  renderSetup() {
    const { seconds, sets } = this.settings;
    const el = this.elements;
    for (const [wheel, value] of [[el.minutesWheel, Math.floor(seconds / 60)], [el.secondsWheel, seconds % 60]]) {
      wheel.querySelector('.on')?.classList.remove('on');
      wheel.children[value]?.classList.add('on');
      wheel.setAttribute('aria-valuenow', String(value));
    }
    document.querySelectorAll('.presetBtn').forEach((button) => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.seconds) === seconds));
    });
    el.readySelect.value = String(this.settings.ready);
    el.setsSelect.value = String(sets);
    el.restSelect.value = String(this.settings.rest);
    el.restRow.hidden = sets < 2;

    const saved = this.favorites.some((f) => this.isCurrent(f));
    el.favorites.innerHTML = this.favorites.map((f, i) =>
      `<button type="button" data-index="${i}" aria-pressed="${this.isCurrent(f)}">${describeWorkout(f)}</button>`).join('')
      + `<button type="button" id="saveBtn">${saved ? '★ Remove from saved' : '☆ Save this workout'}</button>`;

    if (this.state !== 'idle') return;
    el.startPauseBtn.disabled = seconds === 0;
    const total = buildPhases(this.settings).at(-1).end;
    el.startPauseBtn.textContent = sets > 1 && seconds ? `Start · ${formatClock(total)}` : 'Start';
  }

  setupInstallBanner() {
    if (!isIosSafari() || isStandaloneMode() || readStored(DISMISS_KEY) === true) return;
    this.elements.iosInstallBanner.hidden = false;
    this.elements.dismissInstallBanner.addEventListener('click', () => {
      store(DISMISS_KEY, true);
      this.elements.iosInstallBanner.hidden = true;
    });
  }

  // ---- Running ----

  get elapsedMs() {
    return this.pausedElapsed ?? Date.now() - this.startedAt;
  }

  primaryAction() {
    if (this.state === 'running') this.pause();
    else if (this.state === 'paused') this.resume();
    else this.start();
  }

  start() {
    if (this.settings.seconds < 1) return;
    this.phases = buildPhases(this.settings);
    this.startedAt = Date.now() + LEAD_IN_MS;
    this.pausedElapsed = null;
    this.soundOkAt = Date.now();
    this.playTrack();
    this.enter('running');
    this.log('Timer started', 'info');
  }

  pause() {
    this.pausedElapsed = this.elapsedMs;
    this.silence();
    this.enter('paused');
  }

  resume() {
    this.startedAt = Date.now() - this.pausedElapsed;
    this.pausedElapsed = null;
    this.soundOkAt = Date.now();
    this.playTrack();
    this.enter('running');
  }

  get currentPhase() {
    return this.phases.find((p) => this.elapsedMs < p.end * 1000) || this.phases.at(-1);
  }

  /** The track that is playing belongs to the old plan. */
  reschedule() {
    this.playTrack();
    this.saveSession();
    this.tick();
  }

  addTime() {
    if (this.state !== 'running') return;
    const current = this.currentPhase;
    this.phases = placePhases(this.phases.map((p) => (p === current ? { ...p, seconds: p.seconds + EXTRA_SECONDS } : p)));
    this.reschedule();
  }

  skipPhase() {
    const phase = this.currentPhase;
    if (this.state !== 'running' || phase.type === 'work') return;
    this.startedAt = Date.now() - phase.end * 1000;
    this.reschedule();
  }

  finish() {
    // Reached while the phone was locked: do not play a stale piece of the workout now.
    if (this.elapsedMs - this.phases.at(-1).end * 1000 > TAIL_MS) this.silence();
    this.enter('done');
    if ('vibrate' in navigator) navigator.vibrate([200, 100, 200, 100, 400]);
    this.log('Timer finished', 'success');
  }

  end() {
    this.silence();
    this.enter('idle');
  }

  enter(state) {
    this.state = state;
    this.stopLoop();
    if (state === 'running') this.loopId = window.setInterval(() => this.tick(), LOOP_MS);
    this.saveSession();
    this.renderState();
    if (state === 'running') this.tick();
    this.keepAwake();
  }

  stopLoop() {
    window.clearInterval(this.loopId);
    this.loopId = null;
  }

  tick() {
    if (this.elapsedMs >= this.phases.at(-1).end * 1000) {
      this.finish();
      return;
    }
    this.checkSound();
    this.renderFace();
  }

  saveSession() {
    const { state, phases, startedAt, pausedElapsed } = this;
    store(SESSION_KEY, state === 'running' || state === 'paused' ? { phases, startedAt, pausedElapsed } : null);
  }

  /** iOS throws background pages away and reloads them; pick the workout up where it is now. */
  restoreSession() {
    const session = readStored(SESSION_KEY);
    if (!session?.phases?.length || !Number.isFinite(session.startedAt)) return;
    Object.assign(this, { phases: session.phases, startedAt: session.startedAt, pausedElapsed: session.pausedElapsed ?? null });
    const overdue = this.elapsedMs - this.phases.at(-1).end * 1000;
    if (overdue > FINISHED_SESSION_TTL_MS) {
      store(SESSION_KEY, null);
      return;
    }
    this.enter(this.pausedElapsed !== null ? 'paused' : 'running');
  }

  handleReturn() {
    if (document.visibilityState !== 'visible') return;
    if (this.state === 'running') this.tick();
    if (this.state !== 'idle') this.wakeUp();
  }

  handleKey(event) {
    if (event.key !== ' ' || event.target.closest?.('button, select, input, a')) return;
    event.preventDefault();
    this.primaryAction();
  }

  // ---- Drawing ----

  renderState() {
    const { state, elements: el } = this;
    const idle = state === 'idle';
    el.timerApp.dataset.state = state;
    el.timerSetup.hidden = !idle;
    el.timerFace.hidden = idle;
    document.documentElement.classList.toggle('timer-locked', !idle);

    el.startPauseBtn.textContent = { idle: 'Start', running: 'Pause', paused: 'Resume', done: 'Again' }[state];
    el.startPauseBtn.disabled = false;
    // Hidden while running, so a stray palm or nose can pause a set but never throw it away.
    el.endBtn.hidden = state === 'idle' || state === 'running';
    el.endBtn.textContent = state === 'done' ? 'Close' : 'End';

    if (idle) this.positionWheels();
    else this.renderFace();
  }

  renderFace() {
    const { elements: el, phases, state } = this;
    const total = phases.at(-1).end;
    const elapsed = Math.min(this.elapsedMs / 1000, total);

    el.extraBtn.hidden = state !== 'running';
    el.skipBtn.hidden = state !== 'running' || this.currentPhase.type === 'work';
    if (state === 'done') {
      const worked = phases.filter((p) => p.type === 'work').reduce((sum, p) => sum + p.seconds, 0);
      const late = Math.floor((Date.now() - this.startedAt) / 1000 - total);
      el.timerApp.dataset.phase = 'work';
      this.setText(el.timerPhase, 'Done');
      this.showTime(formatClock(worked));
      this.setText(el.timerSet, phases.at(-1).set > 1 ? `${phases.at(-1).set} sets` : '');
      this.setText(el.timerStatus, late >= 3 ? `Finished ${late < 60 ? `${late} sec` : `${Math.floor(late / 60)} min`} ago` : '');
      el.timerProgress.style.strokeDashoffset = '0';
      return;
    }

    const phase = phases.find((p) => elapsed < p.end) || phases.at(-1);
    const passed = Math.max(0, elapsed - phase.start);
    const left = phase.seconds - passed;
    const sets = phases.at(-1).set;
    el.timerApp.dataset.phase = phase.type;
    const halfway = this.settings.half && phase.half && passed >= phase.half && passed < phase.half + 3;
    this.setText(el.timerPhase, state === 'paused' ? 'Paused' : halfway ? 'Halfway' : { ready: 'Get ready', work: 'Go', rest: 'Rest' }[phase.type]);
    if (phase.type === 'ready') this.showTime(String(Math.ceil(left)));
    else if (phase.type === 'work' && this.settings.direction === 'up') this.showTime(formatClock(Math.floor(passed)));
    else this.showTime(formatClock(Math.ceil(left)));
    this.setText(el.timerSet, sets > 1 ? `${phase.type === 'rest' ? 'Next: set' : 'Set'} ${phase.set} of ${sets}` : '');
    el.timerProgress.style.strokeDashoffset = String(RING_LENGTH * (passed / phase.seconds));
    this.renderHint();
  }

  showTime(text) {
    this.elements.timerDisplay.dataset.size = text.length < 3 ? 'single' : text.length > 4 ? 'long' : 'normal';
    this.setText(this.elements.timerDisplay, text);
  }

  /** Tell people about a problem while they can still do something about it. */
  renderHint() {
    let hint = '';
    if (this.settings.sound !== 'off' && Date.now() - this.soundOkAt > 1500) hint = 'Tap anywhere to turn the sound on';
    else if (!('wakeLock' in navigator)) hint = 'This browser can’t keep the screen on. Raise Auto-Lock in your phone’s settings.';
    else if (this.wakeLock) hint = 'Screen stays on';
    else if (!this.wakeLockPending) hint = 'The screen may turn off. Tap anywhere to keep it on.';
    this.setText(this.elements.timerStatus, hint);
  }

  /** Writing only changes keeps screen readers from repeating themselves ten times a second. */
  setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  // ---- Sound ----

  /*
   * All ticks and beeps are rendered into one sound file that plays from Start to finish,
   * like a song. iOS keeps a playing <audio> element going past the silent switch and
   * through a busy page. The Web Audio API, used before, could look fine and be silent:
   * it obeys the switch and can stay stuck after a pause, a call or a change of setting.
   */

  /** Call straight from a tap, before anything asynchronous. */
  wakeUp() {
    if (this.destroyed) return;
    this.keepAwake();
    if (this.state === 'running' && this.settings.sound !== 'off' && !this.soundIsOk()) this.playTrack();
  }

  getTrack() {
    if (this.track) return this.track;
    const track = new Audio();
    track.preload = 'auto';
    track.setAttribute('playsinline', '');
    track.addEventListener('playing', () => this.alignToTrack());
    track.addEventListener('ended', () => {
      if (this.state === 'running') this.playTrack(this.trackEnd);
    });
    // Some browsers refuse blob: media; the same sound inlined always works.
    track.addEventListener('error', () => {
      if (!this.trackBlob || track.src.startsWith('data:')) return;
      const reader = new FileReader();
      reader.onload = () => this.loadTrack(String(reader.result));
      reader.readAsDataURL(this.trackBlob);
    });
    this.track = track;
    return track;
  }

  loadTrack(src) {
    const track = this.getTrack();
    const old = track.src;
    track.src = src;
    if (old.startsWith('blob:')) URL.revokeObjectURL(old);
    track.muted = false;
    track.volume = 1;
    // Refused outside a tap: checkSound() keeps trying and the screen asks for one.
    track.play()?.catch(() => {});
  }

  /** (Re)start the sound from this moment. Always a fresh file, so there is never a seek. */
  playTrack(from = this.elapsedMs) {
    this.soundTriedAt = Date.now();
    const sound = SOUNDS[this.settings.sound];
    if (!sound) return;
    if ('audioSession' in navigator) navigator.audioSession.type = this.settings.silent ? 'auto' : 'ambient';

    const finish = this.phases.at(-1).end * 1000;
    const whole = finish + TAIL_MS;
    // A cut falls just before a full second, where no sound is playing.
    const cutAt = Math.floor((from + TRACK_MS) / 1000) * 1000 - 50;
    const end = whole <= cutAt + 2000 ? whole : cutAt;
    const cues = [];
    for (let second = Math.max(0, Math.ceil(from / 1000)); second * 1000 < end && second * 1000 <= finish; second += 1) {
      const cue = cueAt(this.phases, second, this.settings);
      if (cue) cues.push([second - from / 1000, cue]);
    }
    this.trackFrom = from;
    this.trackEnd = end;
    this.aligned = false;
    this.trackBlob = renderWav(cues, (end - from) / 1000, sound);
    this.loadTrack(URL.createObjectURL(this.trackBlob));
    this.setMediaControls(true);
  }

  get trackPositionMs() {
    return this.trackFrom + this.track.currentTime * 1000;
  }

  /** Speakers take a moment to start; move the clock so digits and ticks agree. */
  alignToTrack() {
    if (this.aligned || this.state !== 'running') return;
    this.aligned = true;
    const lag = this.elapsedMs - this.trackPositionMs;
    if (Math.abs(lag) > 1500) return;
    this.startedAt += lag;
    this.saveSession();
  }

  soundIsOk() {
    const { track } = this;
    return Boolean(track) && !track.paused && !track.ended && Math.abs(this.elapsedMs - this.trackPositionMs) < 400;
  }

  /** Ten times a second: is sound really coming out, at the right place? If not, restart it. */
  checkSound() {
    if (this.settings.sound === 'off') return;
    const now = Date.now();
    if (this.soundIsOk()) this.soundOkAt = now;
    else if (now - this.soundTriedAt > 2000) this.playTrack();
  }

  /** Lock-screen and headphone buttons pause the timer itself, not just its sound. */
  setMediaControls(on) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = on ? new MediaMetadata({ title: 'Timer', artist: 'SafeWebTool' }) : null;
      navigator.mediaSession.setActionHandler('pause', on ? () => this.state === 'running' && this.pause() : null);
      navigator.mediaSession.setActionHandler('play', on ? () => this.state === 'paused' && this.resume() : null);
    } catch {
      // Older browsers know mediaSession but not these actions.
    }
  }

  previewSound() {
    const sound = SOUNDS[this.settings.sound];
    this.silence();
    if (!sound) return;
    if ('audioSession' in navigator) navigator.audioSession.type = this.settings.silent ? 'auto' : 'ambient';
    this.trackBlob = renderWav([[0.15, 'tick'], [0.6, 'countdown'], [1.1, 'go']], 1.8, sound);
    this.loadTrack(URL.createObjectURL(this.trackBlob));
  }

  silence() {
    this.track?.pause();
  }

  // ---- Screen ----

  keepAwake() {
    window.clearTimeout(this.awakeTimeoutId);
    this.requestWakeLock();
    if (this.state !== 'running') {
      this.awakeTimeoutId = window.setTimeout(() => this.releaseWakeLock(), IDLE_AWAKE_MS);
    }
  }

  async requestWakeLock() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    if (this.wakeLock || this.wakeLockPending) return;
    this.wakeLockPending = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.destroyed) {
        lock.release().catch(() => {});
        return;
      }
      this.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (this.wakeLock === lock) this.wakeLock = null;
      });
    } catch {
      // Refused (often: not inside a tap). The hint asks for one, and the tap tries again.
    } finally {
      this.wakeLockPending = false;
    }
  }

  releaseWakeLock() {
    this.wakeLock?.release().catch(() => {});
    this.wakeLock = null;
  }
}

export function initTool() {
  return new TimerTool().init();
}
