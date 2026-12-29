const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let lastTime = 0;

function update(dt) {
  // Game state updates will go here
  void dt;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Background
  ctx.fillStyle = "#161b22";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Title / initial placeholder
  ctx.fillStyle = "#e6edf3";
  ctx.font = "600 28px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Vision Cones", canvas.width / 2, canvas.height / 2 - 16);

  ctx.fillStyle = "#8b949e";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Phase 1: Project Setup Ready", canvas.width / 2, canvas.height / 2 + 18);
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
