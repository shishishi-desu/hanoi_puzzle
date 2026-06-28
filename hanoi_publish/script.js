const MAX_DISK_COUNT = 8;
const DRAG_THRESHOLD = 7;

const board = document.querySelector("#board");
const towers = Array.from(document.querySelectorAll(".tower"));
const diskCountSelect = document.querySelector("#disk-count");
const moveCountEl = document.querySelector("#move-count");
const minimumMovesEl = document.querySelector("#minimum-moves");
const timerEl = document.querySelector("#timer");
const messageEl = document.querySelector("#message");
const undoButton = document.querySelector("#undo-button");
const resetButton = document.querySelector("#reset-button");
const winModal = document.querySelector("#win-modal");
const winSummaryEl = document.querySelector("#win-summary");
const playAgainButton = document.querySelector("#play-again-button");
const confettiEl = document.querySelector("#confetti");

const diskPalette = [
  ["#ef6f6c", "#ff9c8f", "#bc383c"],
  ["#f2a65a", "#ffd07d", "#b56421"],
  ["#84a59d", "#b7d2c7", "#47766f"],
  ["#137a65", "#5bb49e", "#0d5e50"],
  ["#577590", "#88a9bf", "#2d4f63"],
  ["#b56576", "#df8fa2", "#7a3345"],
  ["#6d597a", "#a58db1", "#42324d"],
];

let diskCount = Number(diskCountSelect.value);
let state = [];
let selectedTower = null;
let moves = 0;
let history = [];
let startedAt = null;
let timerId = null;
let elapsedBeforeStart = 0;
let isComplete = false;
let interaction = null;
let suppressNextClick = false;

function setupGame() {
  stopTimer();
  diskCount = Number(diskCountSelect.value);
  state = [createInitialTower(diskCount), [], []];
  selectedTower = null;
  moves = 0;
  history = [];
  startedAt = null;
  elapsedBeforeStart = 0;
  isComplete = false;

  updateBoardMetrics();
  moveCountEl.textContent = String(moves);
  minimumMovesEl.textContent = String(2 ** diskCount - 1);
  timerEl.textContent = "00:00";
  undoButton.disabled = true;
  hideWinModal();
  setMessage("");
  cleanupInteraction();
  render();
}

function createInitialTower(count) {
  return Array.from({ length: count }, (_, index) => count - index);
}

function render() {
  towers.forEach((tower, towerIndex) => {
    tower.querySelectorAll(".disk").forEach((disk) => disk.remove());
    updateTowerState(tower, towerIndex);

    state[towerIndex].forEach((size, level) => {
      const disk = document.createElement("span");
      const palette = diskPalette[(size - 1) % diskPalette.length];

      disk.className = "disk";
      disk.dataset.size = String(size);
      disk.dataset.tower = String(towerIndex);
      disk.setAttribute("aria-hidden", "true");
      disk.style.setProperty("--level", String(level));
      disk.style.setProperty("--disk-width", `${calculateDiskWidth(size)}%`);
      disk.style.setProperty("--disk-color", palette[0]);
      disk.style.setProperty("--disk-light", palette[1]);
      disk.style.setProperty("--disk-dark", palette[2]);

      if (isTopDisk(towerIndex, size)) {
        disk.classList.add("top-disk");
      }

      if (selectedTower === towerIndex && isTopDisk(towerIndex, size)) {
        disk.classList.add("selected-disk");
      }

      tower.appendChild(disk);
    });
  });
}

function calculateDiskWidth(size) {
  if (diskCount === 1) return 52;
  const minWidth = window.innerWidth <= 520 ? 44 : 36;
  const maxWidth = window.innerWidth <= 520 ? 96 : 90;
  return minWidth + ((size - 1) / (diskCount - 1)) * (maxWidth - minWidth);
}

function calculateDiskHeight() {
  if (window.innerWidth <= 520) return 26;
  if (window.innerWidth <= 780) return 30;
  return 36;
}

function updateBoardMetrics() {
  const diskHeight = calculateDiskHeight();
  const extraPegHeight = window.innerWidth <= 520 ? 46 : window.innerWidth <= 780 ? 54 : 62;
  const pegHeight = MAX_DISK_COUNT * diskHeight + extraPegHeight;

  document.documentElement.style.setProperty("--disk-count", String(diskCount));
  document.documentElement.style.setProperty("--max-disk-count", String(MAX_DISK_COUNT));
  document.documentElement.style.setProperty("--disk-height", `${diskHeight}px`);
  document.documentElement.style.setProperty("--peg-height", `${pegHeight}px`);
}

function isTopDisk(towerIndex, size) {
  return state[towerIndex][state[towerIndex].length - 1] === size;
}

function handleTowerClick(event) {
  if (suppressNextClick) {
    event.preventDefault();
    return;
  }

  handleTowerTap(Number(event.currentTarget.dataset.tower));
}

function handleTowerTap(towerIndex) {
  if (isComplete) return;

  if (selectedTower === null) {
    selectTower(towerIndex);
    return;
  }

  if (selectedTower === towerIndex) {
    clearSelection();
    return;
  }

  moveDisk(selectedTower, towerIndex);
}

function selectTower(towerIndex) {
  if (state[towerIndex].length === 0) {
    markInvalid(towerIndex);
    setMessage("");
    return;
  }

  selectedTower = towerIndex;
  setMessage(`${towerName(towerIndex)}の一番上の円盤を選択中です。`);
  render();
}

function clearSelection() {
  selectedTower = null;
  setMessage("");
  render();
}

function moveDisk(from, to) {
  if (!canMove(from, to)) {
    markInvalid(to);
    setMessage("");
    return;
  }

  startTimer();
  const disk = state[from].pop();
  state[to].push(disk);
  history.push({ from, to, disk });
  moves += 1;
  selectedTower = null;

  moveCountEl.textContent = String(moves);
  undoButton.disabled = history.length === 0;
  setMessage("");
  render();
  checkClear();
}

function canMove(from, to) {
  if (from === to || state[from].length === 0) return false;
  const movingDisk = state[from][state[from].length - 1];
  const targetDisk = state[to][state[to].length - 1];
  return targetDisk === undefined || movingDisk < targetDisk;
}

function undoMove() {
  if (history.length === 0 || isComplete) return;

  const lastMove = history.pop();
  const disk = state[lastMove.to].pop();
  state[lastMove.from].push(disk);
  moves = Math.max(0, moves - 1);
  selectedTower = null;

  moveCountEl.textContent = String(moves);
  undoButton.disabled = history.length === 0;
  setMessage("");
  render();
}

function checkClear() {
  const cleared = state[2].length === diskCount && state[0].length === 0 && state[1].length === 0;

  if (!cleared) return;

  isComplete = true;
  stopTimer();
  undoButton.disabled = true;
  setMessage("クリアしました。");
  launchConfetti();
  showWinModal();
}

function showWinModal() {
  const minimumMoves = 2 ** diskCount - 1;
  const moveText = moves === minimumMoves ? "最短手数です。" : `最短は${minimumMoves}手です。`;
  winSummaryEl.textContent = `${moves}手、${timerEl.textContent}でクリア。${moveText}`;
  winModal.classList.add("show");
  winModal.setAttribute("aria-hidden", "false");
  playAgainButton.focus();
}

function hideWinModal() {
  winModal.classList.remove("show");
  winModal.setAttribute("aria-hidden", "true");
}

function markInvalid(towerIndex) {
  const tower = towers[towerIndex];
  tower.classList.remove("invalid");
  void tower.offsetWidth;
  tower.classList.add("invalid");
}

function updateTowerState(tower, towerIndex) {
  const hasDisk = state[towerIndex].length > 0;
  const topDisk = hasDisk ? state[towerIndex][state[towerIndex].length - 1] : null;
  const hasSelectedSource = selectedTower !== null && selectedTower !== towerIndex;
  const isLegalTarget = hasSelectedSource && canMove(selectedTower, towerIndex);

  tower.classList.toggle("has-disk", hasDisk);
  tower.classList.toggle("empty", !hasDisk);
  tower.classList.toggle("selected", selectedTower === towerIndex);
  tower.classList.toggle("legal-target", isLegalTarget);
  tower.classList.toggle("blocked-target", hasSelectedSource && !isLegalTarget);
  tower.setAttribute("aria-pressed", selectedTower === towerIndex ? "true" : "false");
  tower.setAttribute("aria-label", createTowerLabel(towerIndex, topDisk));
}

function updateAllTowerStates() {
  towers.forEach(updateTowerState);
}

function createTowerLabel(towerIndex, topDisk) {
  const position = towerName(towerIndex);
  if (topDisk === null) return `${position}の棒。空です。`;
  return `${position}の棒。一番上はサイズ${topDisk}の円盤です。`;
}

function setMessage(text) {
  if (!messageEl) return;
  messageEl.textContent = text;
}

function towerName(index) {
  return ["左", "中央", "右"][index];
}

function handleTowerPointerDown(event) {
  if (isComplete || (event.pointerType === "mouse" && event.button !== 0)) return;

  const tower = event.currentTarget;
  const towerIndex = Number(tower.dataset.tower);
  const hasDisk = state[towerIndex].length > 0;

  event.preventDefault();
  tower.setPointerCapture?.(event.pointerId);
  cleanupInteraction();

  interaction = {
    pointerId: event.pointerId,
    pressTower: towerIndex,
    from: hasDisk ? towerIndex : null,
    startX: event.clientX,
    startY: event.clientY,
    sourceDisk: null,
    ghost: null,
    dropTower: null,
    capturedTower: tower,
    dragging: false,
  };

  if (!hasDisk) return;

  selectedTower = towerIndex;
  updateAllTowerStates();
  interaction.sourceDisk = getTopDiskElement(towerIndex);
  interaction.sourceDisk?.classList.add("selected-disk");
}

function handlePointerMove(event) {
  if (!interaction || interaction.pointerId !== event.pointerId || interaction.from === null) return;

  const distance = Math.hypot(event.clientX - interaction.startX, event.clientY - interaction.startY);

  event.preventDefault();

  if (!interaction.dragging && distance >= DRAG_THRESHOLD) {
    beginDrag(event);
  }

  if (!interaction.dragging) return;

  moveGhost(event.clientX, event.clientY);
  updateDropHover(getTowerIndexAtPoint(event.clientX, event.clientY));
}

function handlePointerUp(event) {
  if (!interaction || interaction.pointerId !== event.pointerId) return;

  event.preventDefault();
  suppressPointerClick();

  const wasDragging = interaction.dragging;
  const targetTower = wasDragging ? getTowerIndexAtPoint(event.clientX, event.clientY) : interaction.pressTower;
  const fromTower = interaction.from;

  cleanupInteraction();

  if (!wasDragging) {
    handleTowerTap(targetTower);
    return;
  }

  if (targetTower !== null && targetTower !== fromTower && canMove(fromTower, targetTower)) {
    moveDisk(fromTower, targetTower);
    return;
  }

  if (targetTower !== null && targetTower !== fromTower) {
    markInvalid(targetTower);
  }

  clearSelection();
}

function handlePointerCancel(event) {
  if (!interaction || interaction.pointerId !== event.pointerId) return;
  suppressPointerClick();
  cleanupInteraction();
  clearSelection();
}

function beginDrag(event) {
  const sourceDisk = getTopDiskElement(interaction.from);
  if (!sourceDisk) return;

  const rect = sourceDisk.getBoundingClientRect();
  const ghost = sourceDisk.cloneNode(true);

  interaction.dragging = true;
  interaction.sourceDisk = sourceDisk;
  interaction.ghost = ghost;

  sourceDisk.classList.add("drag-origin");
  ghost.classList.add("drag-ghost");
  ghost.style.setProperty("--ghost-width", `${rect.width}px`);
  ghost.style.setProperty("--ghost-height", `${rect.height}px`);
  document.body.appendChild(ghost);
  document.body.classList.add("dragging-disk");
  board.classList.add("is-dragging");
  moveGhost(event.clientX, event.clientY);
  updateDropHover(getTowerIndexAtPoint(event.clientX, event.clientY));
}

function moveGhost(x, y) {
  if (!interaction?.ghost) return;
  interaction.ghost.style.left = `${x}px`;
  interaction.ghost.style.top = `${y}px`;
}

function updateDropHover(towerIndex) {
  interaction.dropTower = towerIndex;

  towers.forEach((tower, index) => {
    const isHoveredTarget = index === towerIndex && index !== interaction.from;
    tower.classList.toggle("drop-hover", isHoveredTarget);
  });
}

function cleanupInteraction() {
  if (!interaction) return;

  interaction.sourceDisk?.classList.remove("drag-origin");
  interaction.ghost?.remove();
  interaction.capturedTower?.releasePointerCapture?.(interaction.pointerId);
  towers.forEach((tower) => tower.classList.remove("drop-hover"));
  document.body.classList.remove("dragging-disk");
  board.classList.remove("is-dragging");
  interaction = null;
}

function suppressPointerClick() {
  suppressNextClick = true;
  window.setTimeout(() => {
    suppressNextClick = false;
  }, 120);
}

function getTopDiskElement(towerIndex) {
  return towers[towerIndex].querySelector(".disk.top-disk");
}

function getTowerIndexAtPoint(x, y) {
  const element = document.elementFromPoint(x, y);
  const tower = element?.closest?.(".tower");
  return tower ? Number(tower.dataset.tower) : null;
}

function launchConfetti() {
  const colors = ["#137a65", "#d99a2b", "#ef6f6c", "#577590", "#f2a65a"];
  confettiEl.textContent = "";

  for (let index = 0; index < 42; index += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.setProperty("--x", `${5 + Math.random() * 90}%`);
    piece.style.setProperty("--delay", `${Math.random() * 180}ms`);
    piece.style.setProperty("--spin", `${180 + Math.random() * 540}deg`);
    piece.style.setProperty("--color", colors[index % colors.length]);
    confettiEl.appendChild(piece);
  }

  window.setTimeout(() => {
    confettiEl.textContent = "";
  }, 1500);
}

function startTimer() {
  if (timerId !== null) return;

  startedAt = Date.now() - elapsedBeforeStart;
  timerId = window.setInterval(updateTimer, 250);
  updateTimer();
}

function stopTimer() {
  if (timerId === null) return;

  elapsedBeforeStart = Date.now() - startedAt;
  window.clearInterval(timerId);
  timerId = null;
}

function updateTimer() {
  const elapsed = Date.now() - startedAt;
  const totalSeconds = Math.floor(elapsed / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  timerEl.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function handleKeyboard(event) {
  if (event.key !== "Escape") return;
  cleanupInteraction();
  clearSelection();
  hideWinModal();
}

towers.forEach((tower) => {
  tower.addEventListener("click", handleTowerClick);
  tower.addEventListener("pointerdown", handleTowerPointerDown);
});

board.addEventListener("pointermove", handlePointerMove);
board.addEventListener("pointerup", handlePointerUp);
board.addEventListener("pointercancel", handlePointerCancel);
window.addEventListener("pointerup", handlePointerUp);
window.addEventListener("pointercancel", handlePointerCancel);

diskCountSelect.addEventListener("change", setupGame);
resetButton.addEventListener("click", setupGame);
undoButton.addEventListener("click", undoMove);
playAgainButton.addEventListener("click", setupGame);
window.addEventListener("keydown", handleKeyboard);
window.addEventListener("resize", () => {
  updateBoardMetrics();
  render();
});

setupGame();
