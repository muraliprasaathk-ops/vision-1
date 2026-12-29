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

// Player character
const PLAYER_START = { x: 100, y: 280 };
const player = {
  x: PLAYER_START.x,
  y: PLAYER_START.y,
  radius: 14,
  speed: 220,
  angle: 0
};

// Keyboard input state
const keys = {};
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  keys[key] = true;
  if (key === "r" && gameState === "playing") {
    restartGame();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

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

function resetPlayer() {
  player.x = PLAYER_START.x;
  player.y = PLAYER_START.y;
  player.angle = 0;
}

function startGame() {
  gameState = "playing";
  resetPlayer();
  mainMenu.classList.add("hidden");
  instructionsModal.classList.add("hidden");
  levelsModal.classList.add("hidden");
  gameHud.classList.remove("hidden");
  hudLevelLabel.textContent = LEVEL_NAMES[currentLevel];
}

function restartGame() {
  resetPlayer();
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
  return false;
}

function update(dt) {
  if (gameState !== "playing") {
    return;
  }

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

    const stepX = moveX * player.speed * dt;
    const stepY = moveY * player.speed * dt;

    // Resolve X axis
    const nextX = Math.max(
      player.radius,
      Math.min(canvas.width - player.radius, player.x + stepX)
    );
    if (!collidesWithWalls(nextX, player.y, player.radius)) {
      player.x = nextX;
    }

    // Resolve Y axis
    const nextY = Math.max(
      player.radius,
      Math.min(canvas.height - player.radius, player.y + stepY)
    );
    if (!collidesWithWalls(player.x, nextY, player.radius)) {
      player.y = nextY;
    }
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
  ctx.rotate(player.angle);

  // Subtle stealth glow
  ctx.beginPath();
  ctx.arc(0, 0, player.radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
  ctx.fill();

  // Main body
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#38bdf8";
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

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawFloor();
  drawWalls();
  if (gameState === "playing") {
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
