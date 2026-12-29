const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const TILE_SIZE = 40;
const WALL_THICKNESS = 20;

const LEVEL_NAMES = {
  1: "Level 1 — Entryway",
  2: "Level 2 — Security Wing",
  3: "Level 3 — Guard Room",
  4: "Level 4 — Laser Hall",
  5: "Level 5 — The Vault"
};

const LEVEL_OBJECTIVES = {
  1: "Objective: Reach the EXIT undetected",
  2: "Objective: Slip past patrols to the EXIT",
  3: "Objective: Navigate the Guard Room to EXIT",
  4: "Objective: Cross the Laser Hall to EXIT",
  5: "Objective: Infiltrate The Vault EXIT"
};

let gameState = "menu"; // "menu" | "playing"
let currentLevel = 1;
let lastTime = 0;

// Active level state (populated by loadLevel)
let walls = [];
let blockers = [];
let zones = [];
let exitZone = { x: 860, y: 240, w: 60, h: 80 };
let playerStart = { x: 100, y: 280 };
let guards = [];
let levelTimeRemaining = null;
let totalScore = 0;
let hadAlert = false;
let stepSoundTimer = 0;

// Persistent Save & Achievement System
const SAVE_KEY = "vision_cones_save_v1";
const ACHIEVEMENTS = {
  shadow_walker: "Shadow Walker",
  perfect_escape: "Perfect Escape",
  master_of_stealth: "Master of Stealth"
};

let saveData = {
  highScore: 0,
  completedLevels: [],
  achievements: []
};

function loadSaveData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      saveData = {
        highScore: Number(parsed.highScore) || 0,
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
      };
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  updateSaveSummary();
}

function persistSaveData() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
  } catch {
    // Ignore storage errors
  }
  updateSaveSummary();
}

function unlockAchievement(id) {
  if (!saveData.achievements.includes(id)) {
    saveData.achievements.push(id);
  }
}

function updateSaveSummary() {
  if (saveSummaryLabel) {
    const totalAch = Object.keys(ACHIEVEMENTS).length;
    saveSummaryLabel.textContent = `High Score: ${saveData.highScore} | Achievements: ${saveData.achievements.length}/${totalAch}`;
  }
}

loadSaveData();

// Web Audio API Sound & Ambient Music Manager (starts only after user interaction)
const SoundManager = {
  ctx: null,
  enabled: true,
  bgmInterval: null,

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  },

  toggle() {
    this.enabled = !this.enabled;
    btnSoundToggle.textContent = `Sound: ${this.enabled ? "ON" : "OFF"}`;
    if (!this.enabled) {
      this.stopMusic();
    } else if (gameState === "playing") {
      this.startMusic();
    }
  },

  playTone(freq, duration, type = "sine", volume = 0.08) {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },

  playStep(sneaking) {
    this.playTone(sneaking ? 110 : 150, 0.05, "triangle", sneaking ? 0.02 : 0.04);
  },

  playAlert() {
    this.playTone(520, 0.14, "sawtooth", 0.07);
  },

  playComplete() {
    this.playTone(440, 0.15, "sine", 0.09);
    setTimeout(() => this.playTone(554, 0.15, "sine", 0.09), 110);
    setTimeout(() => this.playTone(659, 0.25, "sine", 0.1), 220);
  },

  playFail() {
    this.playTone(260, 0.18, "sawtooth", 0.09);
    setTimeout(() => this.playTone(170, 0.3, "sawtooth", 0.1), 160);
  },

  startMusic() {
    if (!this.enabled || !this.ctx || this.bgmInterval) return;
    const notes = [110, 130.81, 146.83, 130.81];
    let idx = 0;
    this.bgmInterval = setInterval(() => {
      if (this.enabled && gameState === "playing") {
        this.playTone(notes[idx % notes.length], 0.45, "sine", 0.03);
        idx++;
      }
    }, 650);
  },

  stopMusic() {
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }
};

const OUTER_WALLS = [
  { x: 0, y: 0, w: canvas.width, h: WALL_THICKNESS },
  { x: 0, y: canvas.height - WALL_THICKNESS, w: canvas.width, h: WALL_THICKNESS },
  { x: 0, y: 0, w: WALL_THICKNESS, h: canvas.height },
  { x: canvas.width - WALL_THICKNESS, y: 0, w: WALL_THICKNESS, h: canvas.height }
];

const LEVEL_CONFIGS = {
  1: {
    playerStart: { x: 100, y: 280 },
    exitZone: { x: 860, y: 240, w: 60, h: 80 },
    walls: [
      ...OUTER_WALLS,
      { x: 240, y: 120, w: 24, h: 140 },
      { x: 240, y: 340, w: 24, h: 120 },
      { x: 480, y: 200, w: 120, h: 24 },
      { x: 480, y: 336, w: 120, h: 24 },
      { x: 720, y: 100, w: 24, h: 140 },
      { x: 720, y: 320, w: 24, h: 140 }
    ],
    zones: [
      { x: 20, y: 20, w: 220, h: 520, color: "#111720", label: "ENTRY" },
      { x: 240, y: 20, w: 480, h: 520, color: "#0e131b", label: "TRAINING HALL" },
      { x: 720, y: 20, w: 220, h: 520, color: "#111720", label: "EXIT ZONE" }
    ],
    guards: [
      {
        waypoints: [{ x: 380, y: 160 }],
        speed: 0,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 1.1,
        observationTime: 1.6
      },
      {
        waypoints: [{ x: 640, y: 390 }],
        speed: 0,
        initialAngle: -Math.PI / 2,
        lookAngles: [-Math.PI / 2, Math.PI, 0],
        rotationSpeed: 1.0,
        observationTime: 1.8
      }
    ]
  },
  2: {
    timeLimit: 95,
    playerStart: { x: 80, y: 480 },
    exitZone: { x: 860, y: 50, w: 60, h: 70 },
    walls: [
      ...OUTER_WALLS,
      // Left wing corridor dividers
      { x: 180, y: 120, w: 24, h: 320 },
      { x: 180, y: 120, w: 140, h: 24 },
      // Central security maze & restricted chokepoints
      { x: 340, y: 220, w: 24, h: 220 },
      { x: 340, y: 220, w: 180, h: 24 },
      { x: 460, y: 90, w: 24, h: 130 },
      { x: 520, y: 340, w: 140, h: 24 },
      // Right wing corridors
      { x: 680, y: 140, w: 24, h: 280 },
      { x: 680, y: 140, w: 140, h: 24 },
      { x: 800, y: 260, w: 24, h: 180 }
    ],
    zones: [
      { x: 20, y: 20, w: 160, h: 520, color: "#111720", label: "WEST CORRIDOR" },
      { x: 180, y: 20, w: 500, h: 520, color: "#0e131b", label: "SECURITY WING" },
      { x: 680, y: 20, w: 260, h: 520, color: "#111720", label: "NORTH EXIT" }
    ],
    guards: [
      {
        // Guard 1: Stationary rotating lookout at West/Central junction
        waypoints: [{ x: 260, y: 310 }],
        speed: 0,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, -Math.PI / 2, Math.PI],
        rotationSpeed: 1.6,
        observationTime: 1.3
      },
      {
        // Guard 2: Fast horizontal patroller in Central Security Wing
        waypoints: [
          { x: 400, y: 290 },
          { x: 630, y: 290 }
        ],
        speed: 120,
        initialAngle: 0,
        lookAngles: [0, Math.PI / 2, Math.PI],
        rotationSpeed: 3.1,
        observationTime: 0.7
      },
      {
        // Guard 3: L-shaped patrol guarding the lower-right corridor
        waypoints: [
          { x: 750, y: 480 },
          { x: 750, y: 210 },
          { x: 880, y: 210 }
        ],
        speed: 100,
        initialAngle: -Math.PI / 2,
        lookAngles: [-Math.PI / 2, Math.PI, 0],
        rotationSpeed: 2.4,
        observationTime: 1.15
      },
      {
        // Guard 4: Stationary rotating sentry watching the North Exit approach
        waypoints: [{ x: 760, y: 95 }],
        speed: 0,
        initialAngle: Math.PI,
        lookAngles: [Math.PI, Math.PI / 2, 0],
        rotationSpeed: 1.9,
        observationTime: 1.4
      }
    ],
    blockers: [
      {
        // Horizontal sliding security gate in the Security Wing
        x: 220,
        y: 165,
        w: 64,
        h: 22,
        startX: 210,
        startY: 165,
        endX: 380,
        endY: 165,
        speed: 75
      },
      {
        // Vertical sliding security gate near the North Exit corridor
        x: 560,
        y: 110,
        w: 22,
        h: 72,
        startX: 560,
        startY: 60,
        endX: 560,
        endY: 220,
        speed: 85
      }
    ]
  },
  3: {
    timeLimit: 90,
    playerStart: { x: 70, y: 280 },
    exitZone: { x: 860, y: 240, w: 60, h: 80 },
    walls: [
      ...OUTER_WALLS,
      { x: 180, y: 80, w: 24, h: 160 },
      { x: 180, y: 320, w: 24, h: 160 },
      { x: 340, y: 160, w: 24, h: 240 },
      { x: 500, y: 20, w: 24, h: 180 },
      { x: 500, y: 360, w: 24, h: 180 },
      { x: 660, y: 140, w: 24, h: 280 },
      { x: 760, y: 140, w: 80, h: 24 },
      { x: 760, y: 396, w: 80, h: 24 }
    ],
    zones: [
      { x: 20, y: 20, w: 160, h: 520, color: "#111720", label: "ENTRY" },
      { x: 180, y: 20, w: 480, h: 520, color: "#0e131b", label: "GUARD ROOM" },
      { x: 660, y: 20, w: 280, h: 520, color: "#111720", label: "EXIT" }
    ],
    guards: [
      {
        waypoints: [{ x: 260, y: 110 }, { x: 260, y: 450 }],
        speed: 110,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 2.5,
        observationTime: 0.8
      },
      {
        waypoints: [{ x: 420, y: 450 }, { x: 420, y: 110 }],
        speed: 115,
        initialAngle: -Math.PI / 2,
        lookAngles: [-Math.PI / 2, Math.PI, 0],
        rotationSpeed: 2.6,
        observationTime: 0.8
      },
      {
        waypoints: [{ x: 580, y: 130 }, { x: 580, y: 430 }],
        speed: 120,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 2.8,
        observationTime: 0.75
      },
      {
        waypoints: [{ x: 770, y: 280 }],
        speed: 0,
        initialAngle: Math.PI,
        lookAngles: [Math.PI, -Math.PI / 2, Math.PI / 2],
        rotationSpeed: 2.2,
        observationTime: 1.0
      }
    ],
    blockers: [
      { x: 420, y: 270, w: 60, h: 20, startX: 380, startY: 270, endX: 540, endY: 270, speed: 90 }
    ]
  },
  4: {
    timeLimit: 85,
    playerStart: { x: 70, y: 80 },
    exitZone: { x: 860, y: 440, w: 60, h: 70 },
    walls: [
      ...OUTER_WALLS,
      { x: 200, y: 20, w: 24, h: 360 },
      { x: 380, y: 180, w: 24, h: 360 },
      { x: 560, y: 20, w: 24, h: 360 },
      { x: 740, y: 180, w: 24, h: 360 }
    ],
    zones: [
      { x: 20, y: 20, w: 360, h: 520, color: "#111720", label: "LASER HALL WEST" },
      { x: 380, y: 20, w: 360, h: 520, color: "#0e131b", label: "LASER HALL EAST" },
      { x: 740, y: 20, w: 200, h: 520, color: "#111720", label: "EXIT" }
    ],
    guards: [
      {
        waypoints: [{ x: 290, y: 120 }, { x: 290, y: 460 }],
        speed: 125,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 2.9,
        observationTime: 0.7
      },
      {
        waypoints: [{ x: 470, y: 460 }, { x: 470, y: 100 }],
        speed: 130,
        initialAngle: -Math.PI / 2,
        lookAngles: [-Math.PI / 2, 0, Math.PI],
        rotationSpeed: 3.0,
        observationTime: 0.7
      },
      {
        waypoints: [{ x: 650, y: 100 }, { x: 650, y: 460 }],
        speed: 130,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, Math.PI, 0],
        rotationSpeed: 3.1,
        observationTime: 0.65
      },
      {
        waypoints: [{ x: 830, y: 140 }, { x: 830, y: 340 }],
        speed: 115,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, Math.PI],
        rotationSpeed: 2.6,
        observationTime: 0.8
      }
    ],
    blockers: [
      { x: 200, y: 410, w: 24, h: 70, startX: 200, startY: 390, endX: 200, endY: 460, speed: 70 },
      { x: 380, y: 60, w: 24, h: 70, startX: 380, startY: 40, endX: 380, endY: 110, speed: 75 },
      { x: 560, y: 410, w: 24, h: 70, startX: 560, startY: 390, endX: 560, endY: 460, speed: 80 }
    ]
  },
  5: {
    timeLimit: 90,
    playerStart: { x: 70, y: 480 },
    exitZone: { x: 850, y: 240, w: 65, h: 80 },
    walls: [
      ...OUTER_WALLS,
      { x: 180, y: 140, w: 24, h: 280 },
      { x: 320, y: 20, w: 24, h: 200 },
      { x: 320, y: 340, w: 24, h: 200 },
      { x: 460, y: 160, w: 120, h: 24 },
      { x: 460, y: 376, w: 120, h: 24 },
      { x: 640, y: 100, w: 24, h: 150 },
      { x: 640, y: 310, w: 24, h: 150 },
      { x: 760, y: 180, w: 24, h: 200 }
    ],
    zones: [
      { x: 20, y: 20, w: 300, h: 520, color: "#111720", label: "OUTER RING" },
      { x: 320, y: 20, w: 320, h: 520, color: "#0e131b", label: "VAULT CORE" },
      { x: 640, y: 20, w: 300, h: 520, color: "#111720", label: "THE VAULT" }
    ],
    guards: [
      {
        waypoints: [{ x: 250, y: 100 }, { x: 250, y: 460 }],
        speed: 130,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 3.2,
        observationTime: 0.65
      },
      {
        waypoints: [{ x: 400, y: 280 }, { x: 580, y: 280 }],
        speed: 135,
        initialAngle: 0,
        lookAngles: [0, Math.PI / 2, Math.PI, -Math.PI / 2],
        rotationSpeed: 3.4,
        observationTime: 0.6
      },
      {
        waypoints: [{ x: 520, y: 90 }],
        speed: 0,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 2.8,
        observationTime: 0.75
      },
      {
        waypoints: [{ x: 700, y: 120 }, { x: 700, y: 440 }],
        speed: 130,
        initialAngle: Math.PI / 2,
        lookAngles: [Math.PI / 2, 0, Math.PI],
        rotationSpeed: 3.2,
        observationTime: 0.65
      },
      {
        waypoints: [{ x: 820, y: 100 }],
        speed: 0,
        initialAngle: Math.PI,
        lookAngles: [Math.PI, Math.PI / 2, 0],
        rotationSpeed: 2.6,
        observationTime: 0.8
      }
    ],
    blockers: [
      { x: 380, y: 220, w: 60, h: 20, startX: 360, startY: 220, endX: 540, endY: 220, speed: 105 },
      { x: 540, y: 320, w: 60, h: 20, startX: 540, startY: 320, endX: 360, endY: 320, speed: 105 },
      { x: 760, y: 80, w: 24, h: 70, startX: 760, startY: 40, endX: 760, endY: 110, speed: 85 }
    ]
  }
};

function loadLevel(level) {
  const config = LEVEL_CONFIGS[level] || LEVEL_CONFIGS[2];
  walls = config.walls;
  zones = config.zones;
  exitZone = config.exitZone;
  playerStart = config.playerStart;
  blockers = (config.blockers || []).map((b) => ({
    ...b,
    dir: 1
  }));
  levelTimeRemaining = typeof config.timeLimit === "number" ? config.timeLimit : null;
  hadAlert = false;
  if (hudWarningLabel) {
    hudWarningLabel.classList.add("hidden");
  }
  updateTimerDisplay();
  updateScoreDisplay();
  guards = config.guards.map((template) => ({
    x: template.waypoints[0].x,
    y: template.waypoints[0].y,
    radius: 15,
    speed: template.speed,
    angle: template.initialAngle,
    targetAngle: template.initialAngle,
    rotationSpeed: template.rotationSpeed,
    observationTime: template.observationTime,
    lookAngles: template.lookAngles,
    lookIndex: 0,
    state: "observing",
    timer: template.observationTime * 0.5,
    visionRange: 210,
    visionSpread: Math.PI / 3,
    alertProgress: 0, // 0..1 detection meter
    waypoints: template.waypoints,
    targetIndex: template.waypoints.length > 1 ? 1 : 0
  }));
  resetPlayer();
}

// Player character
const player = {
  x: 100,
  y: 280,
  radius: 14,
  speed: 220,
  sneakSpeed: 120,
  sneaking: false,
  dangerLevel: 0,
  angle: 0
};

function resetPlayer() {
  player.x = playerStart.x;
  player.y = playerStart.y;
  player.angle = 0;
  player.sneaking = false;
  player.dangerLevel = 0;
}

loadLevel(currentLevel);

// Keyboard input state
const keys = {};
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  keys[key] = true;
  if (key === "r" && (gameState === "playing" || gameState === "paused")) {
    restartGame();
  } else if (key === "p" || key === "escape") {
    if (gameState === "playing") pauseGame();
    else if (gameState === "paused") resumeGame();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

// UI Elements
const mainMenu = document.getElementById("main-menu");
const instructionsModal = document.getElementById("instructions-modal");
const levelsModal = document.getElementById("levels-modal");
const detectedModal = document.getElementById("detected-modal");
const levelCompleteModal = document.getElementById("level-complete-modal");
const pauseModal = document.getElementById("pause-modal");
const gameHud = document.getElementById("game-hud");
const selectedLevelLabel = document.getElementById("selected-level-label");
const saveSummaryLabel = document.getElementById("save-summary");
const hudLevelLabel = document.getElementById("hud-level");
const hudObjectiveLabel = document.getElementById("hud-objective");
const hudScoreLabel = document.getElementById("hud-score");
const hudStatusLabel = document.getElementById("hud-status");
const hudTimerLabel = document.getElementById("hud-timer");
const hudWarningLabel = document.getElementById("hud-warning");
const detectedTitle = detectedModal.querySelector(".modal-title");
const detectedSubtitle = detectedModal.querySelector(".game-subtitle");
const detectedScoreLabel = document.getElementById("detected-score");

const btnStart = document.getElementById("btn-start");
const btnLevels = document.getElementById("btn-levels");
const btnInstructions = document.getElementById("btn-instructions");
const btnRestart = document.getElementById("btn-restart");
const btnCloseInstructions = document.getElementById("btn-close-instructions");
const btnCloseLevels = document.getElementById("btn-close-levels");
const btnHudPause = document.getElementById("btn-hud-pause");
const btnHudRestart = document.getElementById("btn-hud-restart");
const btnHudMenu = document.getElementById("btn-hud-menu");
const btnResume = document.getElementById("btn-resume");
const btnPauseRestart = document.getElementById("btn-pause-restart");
const btnPauseMenu = document.getElementById("btn-pause-menu");
const btnSoundToggle = document.getElementById("btn-sound-toggle");
const mobileControls = document.getElementById("mobile-controls");
const touchButtons = document.querySelectorAll(".touch-btn");
const btnDetectedRestart = document.getElementById("btn-detected-restart");
const btnDetectedMenu = document.getElementById("btn-detected-menu");
const btnNextLevel = document.getElementById("btn-next-level");
const btnCompleteRestart = document.getElementById("btn-complete-restart");
const btnCompleteMenu = document.getElementById("btn-complete-menu");
const levelOptionButtons = document.querySelectorAll(".level-option");

// Level layouts are loaded dynamically via loadLevel(currentLevel)

function startGame() {
  SoundManager.init();
  gameState = "playing";
  loadLevel(currentLevel);
  SoundManager.startMusic();
  mainMenu.classList.add("hidden");
  instructionsModal.classList.add("hidden");
  levelsModal.classList.add("hidden");
  detectedModal.classList.add("hidden");
  levelCompleteModal.classList.add("hidden");
  pauseModal.classList.add("hidden");
  gameHud.classList.remove("hidden");
  mobileControls.classList.remove("hidden");
  hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
  hudObjectiveLabel.textContent = LEVEL_OBJECTIVES[currentLevel];
}

function pauseGame() {
  if (gameState !== "playing") return;
  gameState = "paused";
  SoundManager.stopMusic();
  pauseModal.classList.remove("hidden");
}

function resumeGame() {
  if (gameState !== "paused") return;
  gameState = "playing";
  pauseModal.classList.add("hidden");
  SoundManager.startMusic();
}

function restartGame() {
  loadLevel(currentLevel);
  detectedModal.classList.add("hidden");
  levelCompleteModal.classList.add("hidden");
  pauseModal.classList.add("hidden");
  if (
    gameState === "playing" ||
    gameState === "detected" ||
    gameState === "complete" ||
    gameState === "paused"
  ) {
    gameState = "playing";
    SoundManager.startMusic();
    hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
    hudObjectiveLabel.textContent = LEVEL_OBJECTIVES[currentLevel];
  } else {
    startGame();
  }
}

function showMenu() {
  gameState = "menu";
  SoundManager.stopMusic();
  gameHud.classList.add("hidden");
  mobileControls.classList.add("hidden");
  hudWarningLabel.classList.add("hidden");
  instructionsModal.classList.add("hidden");
  levelsModal.classList.add("hidden");
  detectedModal.classList.add("hidden");
  levelCompleteModal.classList.add("hidden");
  pauseModal.classList.add("hidden");
  mainMenu.classList.remove("hidden");
}

function selectLevel(level) {
  currentLevel = Number(level);
  selectedLevelLabel.textContent = `Selected: ${LEVEL_NAMES[currentLevel]}`;
  hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
  hudObjectiveLabel.textContent = LEVEL_OBJECTIVES[currentLevel];

  levelOptionButtons.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.level) === currentLevel);
  });
}

// Button Event Listeners
btnStart.addEventListener("click", startGame);
btnRestart.addEventListener("click", restartGame);
btnHudPause.addEventListener("click", pauseGame);
btnHudRestart.addEventListener("click", restartGame);
btnHudMenu.addEventListener("click", showMenu);
btnResume.addEventListener("click", resumeGame);
btnPauseRestart.addEventListener("click", restartGame);
btnPauseMenu.addEventListener("click", showMenu);
btnSoundToggle.addEventListener("click", () => {
  SoundManager.init();
  SoundManager.toggle();
});

// Mobile touch controls
touchButtons.forEach((btn) => {
  const key = btn.dataset.key;
  const press = (e) => {
    e.preventDefault();
    SoundManager.init();
    keys[key] = true;
    btn.classList.add("pressed");
  };
  const release = (e) => {
    e.preventDefault();
    keys[key] = false;
    btn.classList.remove("pressed");
  };

  btn.addEventListener("touchstart", press, { passive: false });
  btn.addEventListener("touchend", release, { passive: false });
  btn.addEventListener("touchcancel", release, { passive: false });
  btn.addEventListener("mousedown", press);
  btn.addEventListener("mouseup", release);
  btn.addEventListener("mouseleave", release);
});
btnDetectedRestart.addEventListener("click", restartGame);
btnDetectedMenu.addEventListener("click", showMenu);
btnCompleteRestart.addEventListener("click", restartGame);
btnCompleteMenu.addEventListener("click", showMenu);
btnNextLevel.addEventListener("click", () => {
  const next = currentLevel < 5 ? currentLevel + 1 : 1;
  selectLevel(next);
  startGame();
});

btnInstructions.addEventListener("click", () => {
  mainMenu.classList.add("hidden");
  instructionsModal.classList.remove("hidden");
});

btnCloseInstructions.addEventListener("click", () => {
  instructionsModal.classList.add("hidden");
  mainMenu.classList.remove("hidden");
});

btnLevels.addEventListener("click", () => {
  mainMenu.classList.add("hidden");
  levelsModal.classList.remove("hidden");
});

btnCloseLevels.addEventListener("click", () => {
  levelsModal.classList.add("hidden");
  mainMenu.classList.remove("hidden");
});

levelOptionButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    selectLevel(btn.dataset.level);
    levelsModal.classList.add("hidden");
    mainMenu.classList.remove("hidden");
  });
});

function circleIntersectsRect(cx, cy, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

function collidesWithWalls(cx, cy, radius) {
  for (const wall of walls) {
    if (circleIntersectsRect(cx, cy, radius, wall)) {
      return true;
    }
  }
  for (const blocker of blockers) {
    if (circleIntersectsRect(cx, cy, radius, blocker)) {
      return true;
    }
  }
  return false;
}

function rotateToward(currentAngle, targetAngle, maxStep) {
  const diff = normalizeAngle(targetAngle - currentAngle);
  if (Math.abs(diff) <= maxStep) {
    return targetAngle;
  }
  return normalizeAngle(currentAngle + Math.sign(diff) * maxStep);
}

function updateGuards(dt) {
  for (const guard of guards) {
    if (guard.state === "observing") {
      guard.timer -= dt;
      if (guard.timer <= 0) {
        guard.lookIndex = (guard.lookIndex + 1) % guard.lookAngles.length;
        guard.targetAngle = guard.lookAngles[guard.lookIndex];
        guard.state = "rotating";
      }
      continue;
    }

    if (guard.state === "rotating") {
      guard.angle = rotateToward(guard.angle, guard.targetAngle, guard.rotationSpeed * dt);
      if (Math.abs(normalizeAngle(guard.targetAngle - guard.angle)) < 0.01) {
        guard.angle = guard.targetAngle;
        if (guard.lookIndex === 0) {
          guard.state = "patrol";
        } else {
          guard.timer = guard.observationTime;
          guard.state = "observing";
        }
      }
      continue;
    }

    // "patrol" state: move toward next waypoint and smoothly align facing direction
    const target = guard.waypoints[guard.targetIndex];
    const dx = target.x - guard.x;
    const dy = target.y - guard.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= guard.speed * dt) {
      guard.x = target.x;
      guard.y = target.y;
      guard.targetIndex = (guard.targetIndex + 1) % guard.waypoints.length;
      guard.lookIndex = 0;
      guard.targetAngle = guard.lookAngles[0];
      guard.timer = guard.observationTime;
      guard.state = "observing";
    } else if (dist > 0) {
      const moveAngle = Math.atan2(dy, dx);
      guard.angle = rotateToward(guard.angle, moveAngle, guard.rotationSpeed * 1.5 * dt);
      guard.x += (dx / dist) * guard.speed * dt;
      guard.y += (dy / dist) * guard.speed * dt;
    }
  }
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function hasLineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return true;

  const dirX = dx / dist;
  const dirY = dy / dist;

  for (const wall of walls) {
    const hitDist = rayRectIntersection(x1, y1, dirX, dirY, dist, wall);
    if (hitDist < dist - 1) {
      return false;
    }
  }
  for (const blocker of blockers) {
    const hitDist = rayRectIntersection(x1, y1, dirX, dirY, dist, blocker);
    if (hitDist < dist - 1) {
      return false;
    }
  }
  return true;
}

function isPlayerInVisionCone(guard) {
  const dx = player.x - guard.x;
  const dy = player.y - guard.y;
  const dist = Math.hypot(dx, dy);

  if (dist > guard.visionRange) {
    return false;
  }

  const angleToPlayer = Math.atan2(dy, dx);
  const angleDiff = Math.abs(normalizeAngle(angleToPlayer - guard.angle));

  if (angleDiff > guard.visionSpread / 2) {
    return false;
  }

  return hasLineOfSight(guard.x, guard.y, player.x, player.y);
}

function updateDangerFeedback() {
  let maxDanger = 0;

  for (const guard of guards) {
    const dx = player.x - guard.x;
    const dy = player.y - guard.y;
    const dist = Math.hypot(dx, dy);
    const warnDist = guard.visionRange + 65;

    if (dist <= warnDist) {
      const angleToPlayer = Math.atan2(dy, dx);
      const angleDiff = Math.abs(normalizeAngle(angleToPlayer - guard.angle));
      const warnSpread = guard.visionSpread / 2 + 0.35;

      if (angleDiff <= warnSpread && hasLineOfSight(guard.x, guard.y, player.x, player.y)) {
        const distFactor = 1 - Math.max(0, (dist - guard.visionRange) / 65);
        const angleFactor = 1 - Math.max(0, (angleDiff - guard.visionSpread / 2) / 0.35);
        maxDanger = Math.max(maxDanger, Math.min(1, distFactor * angleFactor));
      }
    }
  }

  player.dangerLevel = maxDanger;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateTimerDisplay() {
  if (levelTimeRemaining === null) {
    hudTimerLabel.classList.add("hidden");
    hudTimerLabel.classList.remove("warning", "danger");
    return;
  }

  hudTimerLabel.classList.remove("hidden", "warning", "danger");
  hudTimerLabel.textContent = `TIME: ${formatTime(levelTimeRemaining)}`;
  if (levelTimeRemaining <= 15) {
    hudTimerLabel.classList.add("danger");
  } else if (levelTimeRemaining <= 30) {
    hudTimerLabel.classList.add("warning");
  }
}

function calculateScore(completed) {
  const startDist = Math.hypot(exitZone.x - playerStart.x, exitZone.y - playerStart.y);
  const currentDist = Math.hypot(exitZone.x - player.x, exitZone.y - player.y);
  const progress = startDist > 0 ? Math.max(0, Math.min(1, 1 - currentDist / startDist)) : 0;
  const progressScore = Math.round(progress * 500);
  const timeBonus = levelTimeRemaining !== null ? Math.round(levelTimeRemaining * 5) : 0;
  const completionBonus = completed ? 500 : 0;
  const noAlertBonus = completed && !hadAlert ? 300 : 0;
  return progressScore + timeBonus + completionBonus + noAlertBonus;
}

function updateScoreDisplay() {
  const startDist = Math.hypot(exitZone.x - playerStart.x, exitZone.y - playerStart.y);
  const currentDist = Math.hypot(exitZone.x - player.x, exitZone.y - player.y);
  const progressPct =
    startDist > 0 ? Math.round(Math.max(0, Math.min(1, 1 - currentDist / startDist)) * 100) : 0;

  hudObjectiveLabel.textContent = `${LEVEL_OBJECTIVES[currentLevel]} (${progressPct}%)`;
  const currentScore = calculateScore(false);
  hudScoreLabel.textContent = `Score: ${currentScore} | Total: ${totalScore}`;
}

function updateStatusDisplay(anySpotting) {
  hudStatusLabel.classList.remove("clear", "stealth", "caution", "alert");
  if (anySpotting) {
    hudStatusLabel.textContent = "Status: ALERT";
    hudStatusLabel.classList.add("alert");
  } else if (player.dangerLevel > 0.15) {
    hudStatusLabel.textContent = "Status: CAUTION";
    hudStatusLabel.classList.add("caution");
  } else if (player.sneaking) {
    hudStatusLabel.textContent = "Status: STEALTH";
    hudStatusLabel.classList.add("stealth");
  } else {
    hudStatusLabel.textContent = "Status: CLEAR";
    hudStatusLabel.classList.add("clear");
  }
}

function triggerLoseState(title, message) {
  gameState = "detected";
  SoundManager.playFail();
  hudWarningLabel.classList.add("hidden");
  detectedTitle.textContent = title;
  detectedSubtitle.textContent = message;
  detectedScoreLabel.textContent = `Final Score: ${calculateScore(false)}`;
  detectedModal.classList.remove("hidden");
}

function checkDetection(dt) {
  let anySpotting = false;

  for (const guard of guards) {
    if (isPlayerInVisionCone(guard)) {
      if (guard.alertProgress === 0) {
        SoundManager.playAlert();
      }
      anySpotting = true;
      hadAlert = true;
      guard.alertProgress = Math.min(1, guard.alertProgress + dt / 0.65);
      if (guard.alertProgress >= 1) {
        hudWarningLabel.classList.add("hidden");
        triggerLoseState("DETECTED", "A guard spotted you in their vision cone.");
        return;
      }
    } else {
      guard.alertProgress = Math.max(0, guard.alertProgress - dt / 0.9);
    }
  }

  hudWarningLabel.classList.toggle("hidden", !anySpotting);
  updateStatusDisplay(anySpotting);
}

function movePlayerWithCollisions(dx, dy) {
  const maxStep = player.radius * 0.5;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  const stepX = dx / steps;
  const stepY = dy / steps;

  for (let i = 0; i < steps; i++) {
    // Resolve X axis
    const nextX = Math.max(
      WALL_THICKNESS + player.radius,
      Math.min(canvas.width - WALL_THICKNESS - player.radius, player.x + stepX)
    );
    if (!collidesWithWalls(nextX, player.y, player.radius)) {
      player.x = nextX;
    }

    // Resolve Y axis
    const nextY = Math.max(
      WALL_THICKNESS + player.radius,
      Math.min(canvas.height - WALL_THICKNESS - player.radius, player.y + stepY)
    );
    if (!collidesWithWalls(player.x, nextY, player.radius)) {
      player.y = nextY;
    }
  }
}

function updateBlockers(dt) {
  for (const b of blockers) {
    const targetX = b.dir === 1 ? b.endX : b.startX;
    const targetY = b.dir === 1 ? b.endY : b.startY;
    const dx = targetX - b.x;
    const dy = targetY - b.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= b.speed * dt) {
      b.x = targetX;
      b.y = targetY;
      b.dir *= -1;
    } else if (dist > 0) {
      const stepX = (dx / dist) * b.speed * dt;
      const stepY = (dy / dist) * b.speed * dt;
      b.x += stepX;
      b.y += stepY;

      // Push player out if a moving blocker sweeps into them
      if (circleIntersectsRect(player.x, player.y, player.radius, b)) {
        const nextX = Math.max(
          WALL_THICKNESS + player.radius,
          Math.min(canvas.width - WALL_THICKNESS - player.radius, player.x + stepX)
        );
        const nextY = Math.max(
          WALL_THICKNESS + player.radius,
          Math.min(canvas.height - WALL_THICKNESS - player.radius, player.y + stepY)
        );
        if (!collidesWithWalls(nextX, nextY, player.radius)) {
          player.x = nextX;
          player.y = nextY;
        }
      }
    }
  }
}

function update(dt) {
  if (gameState !== "playing") {
    return;
  }

  const safeDt = Math.min(dt, 0.05);

  if (levelTimeRemaining !== null) {
    levelTimeRemaining -= safeDt;
    updateTimerDisplay();
    if (levelTimeRemaining <= 0) {
      levelTimeRemaining = 0;
      triggerLoseState("TIME EXPIRED", "You ran out of time before reaching the exit.");
      return;
    }
  }

  updateBlockers(safeDt);
  updateGuards(safeDt);

  player.sneaking = Boolean(keys["shift"]);
  const activeSpeed = player.sneaking ? player.sneakSpeed : player.speed;

  let moveX = 0;
  let moveY = 0;

  if (keys["w"] || keys["arrowup"]) moveY -= 1;
  if (keys["s"] || keys["arrowdown"]) moveY += 1;
  if (keys["a"] || keys["arrowleft"]) moveX -= 1;
  if (keys["d"] || keys["arrowright"]) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    const length = Math.hypot(moveX, moveY);
    moveX /= length;
    moveY /= length;
    player.angle = Math.atan2(moveY, moveX);

    movePlayerWithCollisions(moveX * activeSpeed * safeDt, moveY * activeSpeed * safeDt);
    stepSoundTimer -= safeDt;
    if (stepSoundTimer <= 0) {
      SoundManager.playStep(player.sneaking);
      stepSoundTimer = player.sneaking ? 0.36 : 0.24;
    }
  }

  updateDangerFeedback();
  checkDetection(safeDt);
  updateScoreDisplay();

  if (
    gameState === "playing" &&
    circleIntersectsRect(player.x, player.y, player.radius, exitZone)
  ) {
    const levelScore = calculateScore(true);
    totalScore += levelScore;
    if (totalScore > saveData.highScore) {
      saveData.highScore = totalScore;
    }
    if (!saveData.completedLevels.includes(currentLevel)) {
      saveData.completedLevels.push(currentLevel);
    }
    if (!hadAlert) {
      unlockAchievement("shadow_walker");
    }
    if (currentLevel === 2 && levelTimeRemaining !== null && levelTimeRemaining >= 45) {
      unlockAchievement("perfect_escape");
    }
    if (
      (saveData.completedLevels.includes(1) && saveData.completedLevels.includes(2)) ||
      saveData.highScore >= 1500
    ) {
      unlockAchievement("master_of_stealth");
    }
    persistSaveData();
    updateScoreDisplay();
    SoundManager.playComplete();
    gameState = "complete";
    levelCompleteModal.classList.remove("hidden");
  }
}

function drawFloor() {
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const zone of zones) {
    ctx.fillStyle = zone.color;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    if (zone.label) {
      ctx.fillStyle = "rgba(139, 148, 158, 0.14)";
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(zone.label, zone.x + 14, zone.y + 12);
    }
  }

  // Subtle tactical grid
  ctx.strokeStyle = "rgba(48, 54, 61, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = TILE_SIZE; x < canvas.width; x += TILE_SIZE) {
    ctx.moveTo(x + 0.5, WALL_THICKNESS);
    ctx.lineTo(x + 0.5, canvas.height - WALL_THICKNESS);
  }
  for (let y = TILE_SIZE; y < canvas.height; y += TILE_SIZE) {
    ctx.moveTo(WALL_THICKNESS, y + 0.5);
    ctx.lineTo(canvas.width - WALL_THICKNESS, y + 0.5);
  }
  ctx.stroke();
}

function drawExitZone() {
  ctx.save();
  ctx.fillStyle = "rgba(34, 197, 94, 0.16)";
  ctx.fillRect(exitZone.x, exitZone.y, exitZone.w, exitZone.h);

  ctx.strokeStyle = "#4ade80";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(exitZone.x, exitZone.y, exitZone.w, exitZone.h);
  ctx.setLineDash([]);

  ctx.fillStyle = "#86efac";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", exitZone.x + exitZone.w / 2, exitZone.y + exitZone.h / 2);
  ctx.restore();
}

function drawBlockers() {
  for (const b of blockers) {
    ctx.save();
    // Subtle track line
    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(b.startX + b.w / 2, b.startY + b.h / 2);
    ctx.lineTo(b.endX + b.w / 2, b.endY + b.h / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Blocker body
    ctx.fillStyle = "#334155";
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
    ctx.restore();
  }
}

function drawWalls() {
  for (const wall of walls) {
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.strokeStyle = "#374151";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wall.x + 0.75, wall.y + 0.75, wall.w - 1.5, wall.h - 1.5);
  }
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);

  // Proximity warning ring when approaching a guard's vision cone
  if (player.dangerLevel > 0.05) {
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 9, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.25 + player.dangerLevel * 0.65})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Stealth mode indicator ring
  if (player.sneaking) {
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 5, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.rotate(player.angle);

  // Subtle stealth glow
  ctx.beginPath();
  ctx.arc(0, 0, player.radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = player.sneaking
    ? "rgba(56, 189, 248, 0.1)"
    : "rgba(56, 189, 248, 0.18)";
  ctx.fill();

  // Main body
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = player.sneaking ? "#0284c7" : "#38bdf8";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#e0f2fe";
  ctx.stroke();

  // Directional visor / facing indicator
  ctx.beginPath();
  ctx.moveTo(player.radius - 2, 0);
  ctx.lineTo(4, -5);
  ctx.lineTo(4, 5);
  ctx.closePath();
  ctx.fillStyle = "#0b0f14";
  ctx.fill();

  ctx.restore();
}

function rayRectIntersection(ox, oy, dx, dy, maxDist, rect) {
  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < rect.x || ox > rect.x + rect.w) return maxDist;
  } else {
    const invD = 1 / dx;
    let t1 = (rect.x - ox) * invD;
    let t2 = (rect.x + rect.w - ox) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < rect.y || oy > rect.y + rect.h) return maxDist;
  } else {
    const invD = 1 / dy;
    let t1 = (rect.y - oy) * invD;
    let t2 = (rect.y + rect.h - oy) * invD;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }

  return tMin >= 0 && tMin < maxDist ? tMin : maxDist;
}

function castVisionRay(ox, oy, angle, maxDist) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let closest = maxDist;

  for (const wall of walls) {
    const dist = rayRectIntersection(ox, oy, dx, dy, closest, wall);
    if (dist < closest) {
      closest = dist;
    }
  }
  for (const blocker of blockers) {
    const dist = rayRectIntersection(ox, oy, dx, dy, closest, blocker);
    if (dist < closest) {
      closest = dist;
    }
  }

  return {
    x: ox + dx * closest,
    y: oy + dy * closest
  };
}

function drawVisionCones() {
  const rayCount = 36;

  for (const guard of guards) {
    const startAngle = guard.angle - guard.visionSpread / 2;
    const endAngle = guard.angle + guard.visionSpread / 2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(guard.x, guard.y);

    for (let i = 0; i <= rayCount; i++) {
      const rayAngle = startAngle + (endAngle - startAngle) * (i / rayCount);
      const hit = castVisionRay(guard.x, guard.y, rayAngle, guard.visionRange);
      ctx.lineTo(hit.x, hit.y);
    }

    ctx.closePath();

    const gradient = ctx.createRadialGradient(
      guard.x,
      guard.y,
      10,
      guard.x,
      guard.y,
      guard.visionRange
    );
    gradient.addColorStop(0, "rgba(251, 191, 36, 0.38)");
    gradient.addColorStop(0.65, "rgba(239, 68, 68, 0.22)");
    gradient.addColorStop(1, "rgba(239, 68, 68, 0.04)");

    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawGuards() {
  for (const guard of guards) {
    ctx.save();
    ctx.translate(guard.x, guard.y);
    ctx.rotate(guard.angle);

    // Distinct crimson alert aura
    ctx.beginPath();
    ctx.arc(0, 0, guard.radius + 4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(239, 68, 68, 0.16)";
    ctx.fill();

    // Guard shoulders (rectangular tactical silhouette)
    ctx.fillStyle = "#991b1b";
    ctx.fillRect(-10, -guard.radius - 1, 14, guard.radius * 2 + 2);

    // Guard helmet / body
    ctx.beginPath();
    ctx.arc(0, 0, guard.radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#fecaca";
    ctx.stroke();

    // Facing visor
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(4, -5, 8, 10);

    ctx.restore();

    // Detection alert symbol (? -> !) above guard
    if (guard.alertProgress > 0.02) {
      ctx.save();
      const iconY = guard.y - guard.radius - 16;
      const isHigh = guard.alertProgress > 0.6;

      ctx.beginPath();
      ctx.arc(guard.x, iconY, 10, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(11, 15, 20, 0.85)";
      ctx.fill();

      // Progress arc
      ctx.beginPath();
      ctx.arc(
        guard.x,
        iconY,
        10,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * guard.alertProgress
      );
      ctx.strokeStyle = isHigh ? "#ef4444" : "#fbbf24";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = isHigh ? "#fca5a5" : "#fde047";
      ctx.font = "800 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isHigh ? "!" : "?", guard.x, iconY + 0.5);
      ctx.restore();
    }
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawFloor();
  drawExitZone();
  drawWalls();
  drawBlockers();
  if (gameState === "playing" || gameState === "detected" || gameState === "complete") {
    drawVisionCones();
    drawGuards();
    drawPlayer();
  }
}

function gameLoop(timestamp) {
  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame((timestamp) => {
  lastTime = timestamp;
  requestAnimationFrame(gameLoop);
});
