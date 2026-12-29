const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const TILE_SIZE = 40;
const WALL_THICKNESS = 20;

const LEVEL_NAMES = {
  1: "Level 1 — Entryway",
  2: "Level 2 — Security Wing",
  3: "Level 3 — The Vault"
};

let gameState = "menu"; // "menu" | "playing"
let currentLevel = 1;
let lastTime = 0;

// UI Elements
const mainMenu = document.getElementById("main-menu");
const instructionsModal = document.getElementById("instructions-modal");
const levelsModal = document.getElementById("levels-modal");
const gameHud = document.getElementById("game-hud");
const selectedLevelLabel = document.getElementById("selected-level-label");
const hudLevelLabel = document.getElementById("hud-level");

const btnStart = document.getElementById("btn-start");
const btnLevels = document.getElementById("btn-levels");
const btnInstructions = document.getElementById("btn-instructions");
const btnRestart = document.getElementById("btn-restart");
const btnCloseInstructions = document.getElementById("btn-close-instructions");
const btnCloseLevels = document.getElementById("btn-close-levels");
const btnHudRestart = document.getElementById("btn-hud-restart");
const btnHudMenu = document.getElementById("btn-hud-menu");
const levelOptionButtons = document.querySelectorAll(".level-option");

// Stealth-themed level layout: walls & pillars forming rooms and corridors
const walls = [
  // Outer perimeter
  { x: 0, y: 0, w: canvas.width, h: WALL_THICKNESS },
  { x: 0, y: canvas.height - WALL_THICKNESS, w: canvas.width, h: WALL_THICKNESS },
  { x: 0, y: 0, w: WALL_THICKNESS, h: canvas.height },
  { x: canvas.width - WALL_THICKNESS, y: 0, w: WALL_THICKNESS, h: canvas.height },

  // Left-side security room dividers (with corridor gaps)
  { x: 200, y: WALL_THICKNESS, w: 20, h: 160 },
  { x: 200, y: 260, w: 20, h: 160 },

  // Central corridor / cover blocks
  { x: 340, y: 120, w: 120, h: 24 },
  { x: 340, y: 416, w: 120, h: 24 },
  { x: 440, y: 220, w: 80, h: 120 },

  // Right-side vault & patrol corridors
  { x: 640, y: WALL_THICKNESS, w: 20, h: 140 },
  { x: 640, y: 240, w: 20, h: 140 },
  { x: 640, y: 440, w: 20, h: 100 },

  // Upper & lower right cover pillars
  { x: 760, y: 130, w: 80, h: 24 },
  { x: 760, y: 406, w: 80, h: 24 }
];

// Subtle floor zones to distinguish corridors and rooms
const zones = [
  { x: 20, y: 20, w: 180, h: 520, color: "#111720", label: "ENTRY" },
  { x: 220, y: 20, w: 420, h: 520, color: "#0e131b", label: "" },
  { x: 660, y: 20, w: 280, h: 520, color: "#111720", label: "VAULT" }
];

function startGame() {
  gameState = "playing";
  mainMenu.classList.add("hidden");
  instructionsModal.classList.add("hidden");
  levelsModal.classList.add("hidden");
  gameHud.classList.remove("hidden");
  hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
}

function restartGame() {
  // Reset level state (player/guards will be reset here in later phases)
  if (gameState === "playing") {
    hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
  } else {
    startGame();
  }
}

function showMenu() {
  gameState = "menu";
  gameHud.classList.add("hidden");
  instructionsModal.classList.add("hidden");
  levelsModal.classList.add("hidden");
  mainMenu.classList.remove("hidden");
}

function selectLevel(level) {
  currentLevel = Number(level);
  selectedLevelLabel.textContent = `Selected: ${LEVEL_NAMES[currentLevel]}`;
  hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];

  levelOptionButtons.forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.level) === currentLevel);
  });
}

// Button Event Listeners
btnStart.addEventListener("click", startGame);
btnRestart.addEventListener("click", restartGame);
btnHudRestart.addEventListener("click", restartGame);
btnHudMenu.addEventListener("click", showMenu);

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

function update(dt) {
  if (gameState !== "playing") {
    return;
  }
  void dt;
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

function drawWalls() {
  for (const wall of walls) {
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.strokeStyle = "#374151";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wall.x + 0.75, wall.y + 0.75, wall.w - 1.5, wall.h - 1.5);
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawFloor();
  drawWalls();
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
