// ── 配置 ──
const CONFIG = {
  focus: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

const CIRCUMFERENCE = 2 * Math.PI * 100;

// ── 状态 ──
let state = {
  mode: 'focus',
  timeLeft: CONFIG.focus,
  totalTime: CONFIG.focus,
  isRunning: false,
  timerId: null,
  pomodoroCount: 0,
  sessionStart: null, // Date.now() when session started/resumed
};

// ── DOM ──
const timerEl = document.getElementById('timer');
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const sessionLabel = document.getElementById('sessionLabel');
const pomodoroCount = document.getElementById('pomodoroCount');
const progressBar = document.querySelector('.progress-bar');
const modeBtns = document.querySelectorAll('.mode-btn');

// ── 窗口控制 ──
document.getElementById('closeBtn').addEventListener('click', () => {
  window.electronAPI.close();
});

document.getElementById('minBtn').addEventListener('click', () => {
  window.electronAPI.minimize();
});

// ── 工具 ──
function formatTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// ── 持久化 ──
function loadState() {
  try {
    const saved = localStorage.getItem('pomodoroCount');
    if (saved) state.pomodoroCount = parseInt(saved, 10) || 0;
  } catch (_) {}
}
function saveState() {
  try {
    localStorage.setItem('pomodoroCount', String(state.pomodoroCount));
  } catch (_) {}
}

// ── UI 更新 ──
function updateDisplay() {
  timerEl.textContent = formatTime(state.timeLeft);

  const progress = state.totalTime > 0 ? state.timeLeft / state.totalTime : 0;
  progressBar.style.strokeDasharray = CIRCUMFERENCE;
  progressBar.style.strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  progressBar.style.stroke = state.mode === 'focus' ? '#e94560' : '#4ecca3';

  const labels = {
    focus: '⏳ 专注时间',
    shortBreak: '☕ 休息一下',
    longBreak: '🌿 长休息',
  };
  sessionLabel.textContent = labels[state.mode];
}

// ── 音频（单例，自动恢复）──
let audioCtx = null;
function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}
function playBeep() {
  try {
    const ctx = getAudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
  } catch (_) {}
}

// ── 桌面通知 ──
function timerComplete() {
  playBeep();

  const titles = {
    focus: '专注时间到！休息一下吧 🌟',
    shortBreak: '休息结束，继续专注 🚀',
    longBreak: '长休息结束，开始专注 🚀',
  };
  try {
    window.electronAPI.showNotification(titles[state.mode]);
  } catch (_) {}
}

// ── 计时核心（基于壁钟时间，消除漂移）──
function scheduleNextTick() {
  const elapsed = Date.now() - state.sessionStart;
  const delay = 1000 - (elapsed % 1000);
  state.timerId = setTimeout(tick, delay);
}

function tick() {
  if (!state.isRunning) return;

  const elapsed = Math.floor((Date.now() - state.sessionStart) / 1000);
  state.timeLeft = Math.max(0, state.totalTime - elapsed);

  // 先更新显示，让 completion 分支也能同步到 00:00
  updateDisplay();

  if (state.timeLeft <= 0) {
    clearTimeout(state.timerId);
    state.timerId = null;
    state.isRunning = false;
    state.sessionStart = null;

    startBtn.textContent = '开始';
    startBtn.classList.remove('running');

    if (state.mode === 'focus') {
      state.pomodoroCount++;
      pomodoroCount.textContent = `🍅 ${state.pomodoroCount}`;
      saveState();
    }

    timerComplete();
    return;
  }

  scheduleNextTick();
}

function startTimer() {
  if (state.timerId) return;
  state.isRunning = true;
  state.sessionStart = Date.now();
  scheduleNextTick();
  startBtn.textContent = '暂停';
  startBtn.classList.add('running');
}

function pauseTimer() {
  clearTimeout(state.timerId);
  state.timerId = null;
  state.isRunning = false;
  state.totalTime = state.timeLeft;
  state.sessionStart = null;
  startBtn.textContent = '继续';
  startBtn.classList.remove('running');
}

function resetTimer() {
  clearTimeout(state.timerId);
  state.timerId = null;
  state.isRunning = false;
  state.sessionStart = null;
  state.timeLeft = state.totalTime;
  startBtn.textContent = '开始';
  startBtn.classList.remove('running');
  updateDisplay();
}

// ── 切换模式 ──
function switchMode(mode) {
  if (state.isRunning) return;

  state.mode = mode;
  state.totalTime = CONFIG[mode];
  state.timeLeft = CONFIG[mode];

  modeBtns.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  resetTimer();
}

// ── 事件绑定 ──
startBtn.addEventListener('click', () => {
  if (state.timeLeft <= 0) {
    resetTimer();
  }
  if (state.isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
});

resetBtn.addEventListener('click', resetTimer);

modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchMode(btn.dataset.mode);
  });
});

// ── 键盘快捷键 ──
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    startBtn.click();
  }
  if (e.code === 'KeyR') {
    resetBtn.click();
  }
});

// ── 初始化 ──
loadState();
pomodoroCount.textContent = `🍅 ${state.pomodoroCount}`;
updateDisplay();
