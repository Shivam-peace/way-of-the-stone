import { BLACK, WHITE, analyzeMove, createGame, getGroup, legalMoves, passTurn, playMove, resign, scorePosition, undoMove } from "./go-engine.js";
import { chooseCpuMove, getCpuProfile } from "./cpu-ai.js";
import { glossary, tutorialLessons } from "./tutorial.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const STORAGE_KEY = "way-of-the-stone:v1";
const GAME_SHARE_URL = "https://shivam-peace.github.io/way-of-the-stone/?share=2";
const REPOSITORY_URL = "https://github.com/Shivam-peace/way-of-the-stone";
const LETTERS = "ABCDEFGHJKLMNOPQRST";
const DEFAULT_SETTINGS = { size: 19, level: 5, playerColor: BLACK, sound: true, animation: true, coordinates: false, theme: "warm" };
const DEFAULT_PROGRESS = { wins: 0, losses: 0, draws: 0, rating: 1000, gamesPlayed: 0, games: [], achievements: [] };

let settings = { ...DEFAULT_SETTINGS };
let progress = { ...DEFAULT_PROGRESS };
let selectedMode = "cpu";
let game = null;
let gameMode = "cpu";
let playerColor = BLACK;
let cpuColor = WHITE;
let moveLog = [];
let selectedStone = null;
let cpuThinking = false;
let gameRecorded = false;
let turnToken = 0;
let lessonIndex = 0;
let toastTimeout = null;
let audioContext = null;
let currentScore = null;

const menuView = $("#menu-view");
const gameView = $("#game-view");
const tutorialView = $("#tutorial-view");
const manualDrawer = $("#manual-drawer");
const drawerBackdrop = $("#drawer-backdrop");
const boardElement = $("#go-board");

document.body.append(manualDrawer, drawerBackdrop);

function loadSavedData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    settings = { ...DEFAULT_SETTINGS, ...(saved.settings || {}) };
    progress = { ...DEFAULT_PROGRESS, ...(saved.progress || {}) };
    if (![9, 13, 19].includes(Number(settings.size))) settings.size = 19;
    if (!Number.isInteger(Number(settings.level)) || settings.level < 1 || settings.level > 20) settings.level = 5;
    if (![BLACK, WHITE].includes(Number(settings.playerColor))) settings.playerColor = BLACK;
    progress.achievements = Array.isArray(progress.achievements) ? progress.achievements : [];
    progress.games = Array.isArray(progress.games) ? progress.games.slice(0, 10) : [];
    progress.gamesPlayed = Number.isFinite(progress.gamesPlayed) ? progress.gamesPlayed : progress.games.length;
  } catch {
    settings = { ...DEFAULT_SETTINGS };
    progress = { ...DEFAULT_PROGRESS };
    $("#save-state").textContent = "Local storage unavailable";
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, progress }));
    $("#save-state").textContent = "Progress saved locally";
  } catch {
    $("#save-state").textContent = "Progress could not be saved";
    showToast("Browser storage is unavailable; this progress may not persist.");
  }
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("visible"), 2600);
}

async function copyGameLink() {
  const field = $("#share-link-value");
  try {
    await navigator.clipboard.writeText(GAME_SHARE_URL);
    showToast("Game link copied.");
  } catch {
    field.focus();
    field.select();
    showToast("Clipboard access is blocked. The link is selected so you can copy it.");
  }
}

async function shareGameLink() {
  if (!navigator.share) {
    await copyGameLink();
    return;
  }
  try {
    await navigator.share({
      title: "GO: The Way of the Stone",
      text: "Play GO: The Way of the Stone in your browser.",
      url: GAME_SHARE_URL,
    });
  } catch (error) {
    if (error?.name !== "AbortError") showToast("Sharing is unavailable here. Use Copy to share the link.");
  }
}

function updateMenuProgress() {
  $("#player-rating").textContent = Math.round(progress.rating);
  $("#wins-count").textContent = progress.wins;
  $("#losses-count").textContent = progress.losses;
  $("#games-count").textContent = progress.gamesPlayed;
  $("#achievement-count").innerHTML = `${progress.achievements.length} <small>/ 5</small>`;
  const achievementNames = {
    first_game: "First game complete",
    first_win: "First victory",
    fifty_moves: "Fifty-move thinker",
    small_board: "Quick-board explorer",
    high_level_win: "Against the odds",
  };
  $("#achievement-label").textContent = progress.achievements.length
    ? achievementNames[progress.achievements.at(-1)] || "A new milestone"
    : "First stone awaits";
  const matchHistory = $("#match-history");
  matchHistory.replaceChildren();
  if (!progress.games.length) {
    const empty = document.createElement("span");
    empty.className = "history-empty";
    empty.textContent = "Your completed games will be remembered here.";
    matchHistory.append(empty);
  } else {
    for (const record of progress.games.slice(0, 3)) {
      const item = document.createElement("div");
      item.className = "match-item";
      const result = document.createElement("strong");
      result.className = `match-result ${record.outcome}`;
      result.textContent = record.outcome.toUpperCase();
      const details = document.createElement("span");
      details.textContent = `${record.mode === "cpu" ? `CPU · Level ${record.level}` : "Local friend"} · ${record.size}×${record.size} · ${record.moves} moves`;
      const score = document.createElement("b");
      score.textContent = `B ${formatScore(record.black)} : W ${formatScore(record.white)}`;
      item.append(result, details, score);
      matchHistory.append(item);
    }
  }
  const achievementList = $("#achievement-list");
  achievementList.replaceChildren();
  for (const [id, name] of Object.entries(achievementNames)) {
    const badge = document.createElement("span");
    badge.className = `achievement-badge${progress.achievements.includes(id) ? " earned" : ""}`;
    badge.textContent = `${progress.achievements.includes(id) ? "✦" : "○"} ${name}`;
    achievementList.append(badge);
  }
}

function applySettingsToUI() {
  $("#difficulty").value = settings.level;
  $("#level-value").textContent = `Level ${settings.level}`;
  $("#player-color").value = String(settings.playerColor);
  $("#sound-toggle").checked = settings.sound;
  $("#animation-toggle").checked = settings.animation;
  $("#coordinates-toggle").checked = settings.coordinates;
  $("#theme-select").value = settings.theme;
  $("#settings-board-size").value = String(settings.size);
  $$(".segmented-control button").forEach((button) => button.classList.toggle("active", Number(button.dataset.size) === Number(settings.size)));
  updateCpuDisclaimer();
  document.body.classList.toggle("show-coordinates", settings.coordinates);
  document.documentElement.dataset.theme = settings.theme;
}

function updateCpuDisclaimer() {
  const profile = getCpuProfile(settings.level);
  $("#cpu-disclaimer").textContent = profile.description;
  $("#level-value").textContent = `Level ${settings.level}`;
}

function setMode(mode) {
  selectedMode = mode;
  $$(".mode-card").forEach((card) => card.classList.toggle("selected", card.dataset.mode === mode));
  $("#cpu-options").hidden = mode !== "cpu";
  $("#friend-options").hidden = mode !== "friend";
  $("#start-game").hidden = mode === "learn";
  if (mode === "cpu") {
    $("#start-game").firstElementChild.textContent = "Begin your game";
  } else if (mode === "friend") {
    $("#start-game").firstElementChild.textContent = "Start local game";
  } else if (mode === "manual") {
    $("#start-game").hidden = false;
    $("#start-game").firstElementChild.textContent = "Open the field guide";
  }
}

function pointName(row, col) {
  return `${LETTERS[col]}${game.size - row}`;
}

function starPoints(size) {
  const axis = size === 9 ? [2, 4, 6] : size === 13 ? [3, 6, 9] : [3, 9, 15];
  return axis.flatMap((row) => axis.map((col) => [row, col]));
}

function svgBoardLayer(size) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.classList.add("board-lines");
  svg.setAttribute("viewBox", "0 0 1000 1000");
  svg.setAttribute("aria-hidden", "true");
  const interval = 900 / (size - 1);
  for (let index = 0; index < size; index += 1) {
    const position = 50 + index * interval;
    const vertical = document.createElementNS(svgNamespace, "line");
    vertical.setAttribute("x1", position);
    vertical.setAttribute("x2", position);
    vertical.setAttribute("y1", 50);
    vertical.setAttribute("y2", 950);
    svg.append(vertical);
    const horizontal = document.createElementNS(svgNamespace, "line");
    horizontal.setAttribute("x1", 50);
    horizontal.setAttribute("x2", 950);
    horizontal.setAttribute("y1", position);
    horizontal.setAttribute("y2", position);
    svg.append(horizontal);
  }
  for (const [row, col] of starPoints(size)) {
    const star = document.createElementNS(svgNamespace, "circle");
    star.setAttribute("cx", 50 + col * interval);
    star.setAttribute("cy", 50 + row * interval);
    star.setAttribute("r", size === 19 ? 8 : 10);
    svg.append(star);
  }
  return svg;
}

function renderCoordinates() {
  const top = $("#coordinate-top");
  const side = $("#coordinate-side");
  top.replaceChildren();
  side.replaceChildren();
  if (!game) return;
  top.style.gridTemplateColumns = `repeat(${game.size},1fr)`;
  for (let col = 0; col < game.size; col += 1) {
    const label = document.createElement("span");
    label.textContent = LETTERS[col];
    top.append(label);
  }
  for (let row = 0; row < game.size; row += 1) {
    const label = document.createElement("span");
    label.textContent = String(game.size - row);
    side.append(label);
  }
}

function currentAssistActive() {
  return $("#assist-toggle").checked;
}

function renderBoard() {
  if (!game) return;
  boardElement.replaceChildren();
  boardElement.style.setProperty("--board-size", game.size);
  boardElement.classList.toggle("theme-night", settings.theme === "night");
  boardElement.classList.toggle("show-territory", game.status === "finished" || Boolean($("#territory-toggle")?.checked));
  boardElement.setAttribute("aria-label", `${game.size} by ${game.size} Go board`);
  boardElement.append(svgBoardLayer(game.size));
  const showLegal = currentAssistActive() && $("#legal-toggle").checked && !cpuThinking && game.status === "playing" && (gameMode !== "cpu" || game.turn === playerColor);
  const legal = showLegal ? new Set(legalMoves(game).map(([row, col]) => `${row},${col}`)) : new Set();
  const liberties = new Set();
  const danger = new Set();
  if (currentAssistActive()) {
    if (selectedStone) {
      const selectedGroup = getGroup(game.board, selectedStone[0], selectedStone[1]);
      for (const liberty of selectedGroup.liberties) liberties.add(liberty);
    }
    if ($("#liberty-toggle").checked) {
      for (let row = 0; row < game.size; row += 1) {
        for (let col = 0; col < game.size; col += 1) {
          if (!game.board[row][col]) continue;
          const group = getGroup(game.board, row, col);
          if (group.liberties.size <= 2) {
            for (const [stoneRow, stoneCol] of group.stones) danger.add(`${stoneRow},${stoneCol}`);
            if (group.liberties.size === 1) for (const liberty of group.liberties) liberties.add(liberty);
          }
        }
      }
    }
  }

  const fragment = document.createDocumentFragment();
  for (let row = 0; row < game.size; row += 1) {
    for (let col = 0; col < game.size; col += 1) {
      const color = game.board[row][col];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "go-point";
      button.dataset.row = String(row);
      button.dataset.col = String(col);
      button.dataset.coordinate = pointName(row, col);
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-label", `${pointName(row, col)}${color ? `, ${color === BLACK ? "black" : "white"} stone` : ", empty"}${legal.has(`${row},${col}`) ? ", legal move" : ""}`);
      button.title = settings.coordinates ? pointName(row, col) : "";
      button.disabled = game.status !== "playing" || cpuThinking || (gameMode === "cpu" && game.turn !== playerColor);
      if (currentScore?.territoryMap[row][col] === BLACK && !color) button.classList.add("territory-black");
      if (currentScore?.territoryMap[row][col] === WHITE && !color) button.classList.add("territory-white");
      if (game.lastMove?.type === "move" && game.lastMove.row === row && game.lastMove.col === col) button.classList.add("last-play");
      if (legal.has(`${row},${col}`)) button.classList.add("legal-hint");
      if (liberties.has(`${row},${col}`)) button.classList.add("liberty-hint");
      if (danger.has(`${row},${col}`)) button.classList.add("danger-group");
      if (color) {
        const stone = document.createElement("span");
        stone.className = `stone-piece ${color === BLACK ? "black-stone" : "white-stone"}`;
        if (!settings.animation) stone.style.animation = "none";
        button.append(stone);
      }
      fragment.append(button);
    }
  }
  boardElement.append(fragment);
  renderCoordinates();
}

function formatScore(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function renderScore() {
  currentScore = scorePosition(game);
  $("#black-score").textContent = formatScore(currentScore.black);
  $("#white-score").textContent = formatScore(currentScore.white);
  $("#score-label").textContent = `AREA  ·  B ${formatScore(currentScore.black)}  /  W ${formatScore(currentScore.white)}`;
  const total = Math.max(currentScore.black + currentScore.white, 1);
  $("#score-meter-black").style.width = `${(currentScore.black / total) * 100}%`;
  $("#score-meter-white").style.width = `${(currentScore.white / total) * 100}%`;
}

function renderMoveHistory() {
  const history = $("#move-history");
  history.replaceChildren();
  if (!moveLog.length) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "Your first stone starts the story.";
    history.append(empty);
  } else {
    moveLog.slice(-80).forEach((entry, index) => {
      const item = document.createElement("li");
      const number = document.createElement("span");
      number.className = "history-number";
      number.textContent = String(Math.max(1, moveLog.length - Math.min(moveLog.length, 80) + index + 1)).padStart(2, "0");
      const stone = document.createElement("i");
      stone.className = `history-stone ${entry.color === BLACK ? "history-black" : "history-white"}`;
      const text = document.createElement("span");
      text.textContent = entry.type === "pass" ? "Passed" : entry.type === "resign" ? "Resigned" : `${pointName(entry.row, entry.col)}${entry.captured ? ` · captured ${entry.captured}` : ""}`;
      item.append(number, stone, text);
      history.append(item);
    });
    history.scrollTop = history.scrollHeight;
  }
  $("#move-count").textContent = `${moveLog.length} ${moveLog.length === 1 ? "MOVE" : "MOVES"}`;
}

function renderGame() {
  if (!game) return;
  renderScore();
  renderBoard();
  renderMoveHistory();
  const blackName = gameMode === "cpu" ? (playerColor === BLACK ? "You" : "CPU") : "Player 1";
  const whiteName = gameMode === "cpu" ? (playerColor === WHITE ? "You" : "CPU") : "Player 2";
  $("#black-player-name").textContent = blackName;
  $("#white-player-name").textContent = whiteName;
  $("#black-captures").textContent = game.captures[WHITE];
  $("#white-captures").textContent = game.captures[BLACK];
  $("#black-player-chip").classList.toggle("current", game.status === "playing" && game.turn === BLACK);
  $("#white-player-chip").classList.toggle("current", game.status === "playing" && game.turn === WHITE);
  $("#turn-dot").classList.toggle("white-turn", game.turn === WHITE);
  let turnText = `${game.turn === BLACK ? "Black" : "White"} to play`;
  if (game.status === "finished") turnText = "Game complete";
  else if (cpuThinking) turnText = "CPU is thinking…";
  $("#turn-label").textContent = turnText;
  $("#board-caption").textContent = game.status === "finished" ? "FINAL POSITION" : "THE BOARD";
  $("#undo-button").disabled = game.history.length === 0 || game.status !== "playing";
  $("#pass-button").disabled = game.status !== "playing" || cpuThinking || (gameMode === "cpu" && game.turn !== playerColor);
  $("#resign-button").disabled = game.status !== "playing" || cpuThinking || (gameMode === "cpu" && game.turn !== playerColor);
  $("#hint-button").disabled = game.status !== "playing" || cpuThinking || (gameMode === "cpu" && game.turn !== playerColor);
  $("#game-mode-label").textContent = gameMode === "cpu" ? "CPU MATCH" : "LOCAL FRIEND MATCH";
  $("#game-title-detail").textContent = `${game.size} × ${game.size}${gameMode === "cpu" ? ` · Level ${settings.level}` : " · Pass & play"}`;
  $("#cpu-note-text").textContent = gameMode === "cpu" ? getCpuProfile(settings.level).description : "Local pass-and-play · Black begins. Pass the device after each move.";
  $("#game-cpu-note").hidden = false;
  $("#assist-message").hidden = !$("#assist-message").textContent;
}

function soundStone() {
  if (!settings.sound) return;
  try {
    audioContext ||= new AudioContext();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(190, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(90, audioContext.currentTime + 0.075);
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.09);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch {
    showToast("Audio is not available in this browser.");
  }
}

function startGame(mode = selectedMode) {
  if (mode === "manual") {
    openManual();
    return;
  }
  if (mode === "learn") {
    openTutorial();
    return;
  }
  gameMode = mode;
  const size = mode === "friend" ? Number($("#friend-board-size").value) : Number(settings.size);
  playerColor = mode === "cpu" ? Number($("#player-color").value) : BLACK;
  cpuColor = playerColor === BLACK ? WHITE : BLACK;
  settings.playerColor = playerColor;
  settings.size = size;
  $("#settings-board-size").value = String(size);
  $$(".segmented-control button").forEach((button) => button.classList.toggle("active", Number(button.dataset.size) === size));
  game = createGame(size);
  moveLog = [];
  selectedStone = null;
  cpuThinking = false;
  gameRecorded = false;
  turnToken += 1;
  $("#assist-message").textContent = "";
  $("#assist-message").hidden = true;
  $("#assist-toggle").checked = true;
  $("#legal-toggle").checked = false;
  $("#liberty-toggle").checked = false;
  $("#game-cpu-note").hidden = mode !== "cpu";
  menuView.hidden = true;
  tutorialView.hidden = true;
  gameView.hidden = false;
  updateMenuProgress();
  persist();
  renderGame();
  closeManual();
  if (gameMode === "cpu" && game.turn === cpuColor) scheduleCpuTurn();
}

function addLog(entry) {
  moveLog.push(entry);
}

function explainCpuMove(result, row, col) {
  if (result.captured.length) return `CPU played ${pointName(row, col)} and captured ${result.captured.length} ${result.captured.length === 1 ? "stone" : "stones"}—the group had no liberties.`;
  const group = result.ownGroup;
  if (group.stones.length > 1) return `CPU played ${pointName(row, col)} to connect a group. Connected stones share liberties.`;
  if (group.liberties.size <= 2) return `CPU played ${pointName(row, col)} near a group with few liberties. Watch for atari.`;
  return `CPU played ${pointName(row, col)} to build influence. The move is from a limited local heuristic.`;
}

function scheduleCpuTurn() {
  if (!game || gameMode !== "cpu" || game.status !== "playing" || game.turn !== cpuColor || cpuThinking) return;
  cpuThinking = true;
  const token = ++turnToken;
  renderGame();
  setTimeout(() => {
    if (!game || token !== turnToken || game.status !== "playing" || game.turn !== cpuColor) return;
    const move = chooseCpuMove(game, settings.level, cpuColor);
    cpuThinking = false;
    if (!move) {
      const result = passTurn(game);
      if (result.legal) addLog({ type: "pass", color: cpuColor });
      renderGame();
      if (game.status === "finished") finishGame();
      return;
    }
    const before = analyzeMove(game, move[0], move[1], cpuColor);
    const result = playMove(game, move[0], move[1]);
    if (!result.legal) {
      renderGame();
      showToast("The CPU could not complete its move. Please try again.");
      return;
    }
    addLog({ type: "move", row: move[0], col: move[1], color: cpuColor, captured: result.captured.length });
    soundStone();
    renderGame();
    if (game.status === "finished") {
      finishGame();
      return;
    }
    if ($("#assist-toggle").checked) {
      $("#assist-message").textContent = explainCpuMove(before, move[0], move[1]);
      $("#assist-message").hidden = false;
    }
  }, 320);
}

function onBoardClick(event) {
  const point = event.target.closest(".go-point");
  if (!point || !game || game.status !== "playing" || cpuThinking) return;
  const row = Number(point.dataset.row);
  const col = Number(point.dataset.col);
  if (gameMode === "cpu" && game.turn !== playerColor) return;
  if (game.board[row][col]) {
    selectedStone = [row, col];
    const group = getGroup(game.board, row, col);
    if (currentAssistActive()) {
      $("#assist-message").textContent = `This ${group.color === BLACK ? "black" : "white"} group has ${group.liberties.size} ${group.liberties.size === 1 ? "liberty" : "liberties"}. ${group.liberties.size === 1 ? "It is in atari." : "Connected stones share these empty points."}`;
      $("#assist-message").hidden = false;
    }
    renderBoard();
    return;
  }
  selectedStone = null;
  const result = playMove(game, row, col);
  if (!result.legal) {
    showToast(result.reason);
    return;
  }
  addLog({ type: "move", row, col, color: result.color, captured: result.captured.length });
  soundStone();
  $("#assist-message").textContent = result.captured.length
    ? `Captured ${result.captured.length} ${result.captured.length === 1 ? "stone" : "stones"}: the group had no liberties.`
    : "";
  renderGame();
  if (game.status === "finished") finishGame();
  else if (gameMode === "cpu" && game.turn === cpuColor) scheduleCpuTurn();
}

function passCurrentTurn() {
  if (!game || game.status !== "playing" || cpuThinking) return;
  if (gameMode === "cpu" && game.turn !== playerColor) return;
  const color = game.turn;
  const result = passTurn(game);
  if (!result.legal) {
    showToast(result.reason);
    return;
  }
  addLog({ type: "pass", color });
  const passMessage = result.endedBy === "no-legal-moves"
    ? " Neither color has a legal move left."
    : result.ended
      ? " Both players passed; the game is over."
      : " One consecutive pass.";
  $("#assist-message").textContent = `${color === BLACK ? "Black" : "White"} passed.${passMessage}`;
  renderGame();
  if (result.ended) finishGame();
  else if (gameMode === "cpu" && game.turn === cpuColor) scheduleCpuTurn();
}

function undoTurn() {
  if (!game || game.status !== "playing" || !game.history.length) return;
  turnToken += 1;
  cpuThinking = false;
  const last = moveLog.at(-1);
  const previous = moveLog.at(-2);
  let count = 1;
  if (gameMode === "cpu" && last?.color === cpuColor && previous?.color === playerColor) count = 2;
  for (let index = 0; index < count && game.history.length; index += 1) {
    undoMove(game);
    moveLog.pop();
  }
  gameRecorded = false;
  selectedStone = null;
  $("#assist-message").textContent = "";
  if (gameMode === "cpu" && game.turn === cpuColor) {
    renderGame();
    scheduleCpuTurn();
  } else {
    renderGame();
  }
}

function recordGame(score, winner) {
  if (gameRecorded) return;
  gameRecorded = true;
  const outcome = winner == null ? 0.5 : gameMode === "cpu" ? (winner === playerColor ? 1 : 0) : (winner === BLACK ? 1 : 0);
  if (outcome === 1) progress.wins += 1;
  else if (outcome === 0) progress.losses += 1;
  else progress.draws += 1;
  progress.gamesPlayed += 1;
  if (gameMode === "cpu") {
    const opponentRating = 800 + settings.level * 65;
    const expected = 1 / (1 + 10 ** ((opponentRating - progress.rating) / 400));
    progress.rating += 24 * (outcome - expected);
  }
  const record = {
    date: new Date().toISOString(),
    mode: gameMode,
    size: game.size,
    level: gameMode === "cpu" ? settings.level : null,
    outcome: winner == null ? "draw" : outcome ? "win" : "loss",
    black: score.black,
    white: score.white,
    moves: moveLog.length,
  };
  progress.games.unshift(record);
  progress.games = progress.games.slice(0, 10);
  const earned = [];
  if (!progress.achievements.includes("first_game")) earned.push("first_game");
  if (outcome === 1 && !progress.achievements.includes("first_win")) earned.push("first_win");
  if (moveLog.length >= 50 && !progress.achievements.includes("fifty_moves")) earned.push("fifty_moves");
  if (game.size === 9 && !progress.achievements.includes("small_board")) earned.push("small_board");
  if (gameMode === "cpu" && settings.level >= 15 && outcome === 1 && !progress.achievements.includes("high_level_win")) earned.push("high_level_win");
  progress.achievements.push(...earned);
  persist();
  updateMenuProgress();
  if (earned.length) showToast("Achievement earned: " + earned.map((id) => ({
    first_game: "First game",
    first_win: "First victory",
    fifty_moves: "Fifty-move thinker",
    small_board: "Quick-board explorer",
    high_level_win: "Against the odds",
  }[id])).join(", "));
}

function finishGame() {
  if (!game || game.status !== "finished") return;
  const score = scorePosition(game);
  const winner = game.resignation ? game.winner : score.winner;
  game.winner = winner;
  recordGame(score, winner);
  $("#result-black").textContent = formatScore(score.black);
  $("#result-white").textContent = formatScore(score.white);
  if (game.resignation) {
    const winningName = gameMode === "cpu" ? (winner === playerColor ? "You win" : "CPU wins") : winner === BLACK ? "Player 1 wins" : "Player 2 wins";
    $("#result-kicker").textContent = "RESIGNATION";
    $("#result-title").textContent = winningName;
    $("#result-message").textContent = `${winner === BLACK ? "Black" : "White"} wins by resignation. Final area estimate shown below.`;
  } else if (game.endedBy === "no-legal-moves") {
    const winnerName = winner == null
      ? "A draw"
      : gameMode === "cpu"
        ? (winner === playerColor ? "You win" : "CPU wins")
        : winner === BLACK ? "Player 1 wins" : "Player 2 wins";
    $("#result-kicker").textContent = "NO LEGAL MOVES";
    $("#result-title").textContent = winnerName;
    $("#result-message").textContent = `Neither player has a legal move left. Final Chinese area score: Black ${formatScore(score.black)}, White ${formatScore(score.white)}.`;
  } else if (winner == null) {
    $("#result-kicker").textContent = "A RARE DRAW";
    $("#result-title").textContent = "The board is in balance.";
    $("#result-message").textContent = "Black and White finished on the same area score.";
  } else {
    const winnerName = gameMode === "cpu" ? (winner === playerColor ? "You win" : "CPU wins") : winner === BLACK ? "Player 1 wins" : "Player 2 wins";
    $("#result-kicker").textContent = "GAME COMPLETE";
    $("#result-title").textContent = winnerName;
    $("#result-message").textContent = `${winner === BLACK ? "Black" : "White"} wins by ${formatScore(score.margin)} points. Chinese area score includes stones, territory, and 7.5 komi for White.`;
  }
  if (!$("#result-dialog").open) $("#result-dialog").showModal();
}

function resignCurrentGame() {
  if (!game || game.status !== "playing" || cpuThinking) return;
  if (gameMode === "cpu" && game.turn !== playerColor) return;
  const color = game.turn;
  if (!resign(game)) return;
  addLog({ type: "resign", color });
  turnToken += 1;
  renderGame();
  finishGame();
}

function restartGame() {
  if (!game) return;
  if ($("#result-dialog").open) $("#result-dialog").close();
  startGame(gameMode);
}

function showHint() {
  if (!game || game.status !== "playing" || cpuThinking) return;
  const move = chooseCpuMove(game, Math.max(6, settings.level), game.turn);
  if (!move) {
    $("#assist-message").textContent = "No legal moves remain. Passing is a good choice.";
  } else {
    const result = analyzeMove(game, move[0], move[1], game.turn);
    const group = result.ownGroup;
    const reason = result.captured.length
      ? `captures ${result.captured.length} ${result.captured.length === 1 ? "stone" : "stones"}`
      : group.stones.length > 1
        ? "connects to a friendly group"
        : group.liberties.size >= 3
          ? "keeps a few liberties while building influence"
          : "is a tactical move; make sure the group has support";
    $("#assist-message").textContent = `Hint: consider ${pointName(move[0], move[1])} — it ${reason}. This is a heuristic suggestion, not a solved move.`;
    const point = boardElement.querySelector(`[data-row="${move[0]}"][data-col="${move[1]}"]`);
    point?.classList.add("liberty-hint");
  }
  $("#assist-message").hidden = false;
}

function openManual() {
  $("#glossary-list").replaceChildren();
  for (const [term, definition] of glossary) {
    const row = document.createElement("div");
    const termElement = document.createElement("dt");
    const definitionElement = document.createElement("dd");
    termElement.textContent = term;
    definitionElement.textContent = definition;
    row.append(termElement, definitionElement);
    $("#glossary-list").append(row);
  }
  manualDrawer.hidden = false;
  drawerBackdrop.hidden = false;
  $("#toggle-manual").setAttribute("aria-expanded", String(!gameView.hidden));
  $("#close-manual").focus();
}

function closeManual() {
  manualDrawer.hidden = true;
  drawerBackdrop.hidden = true;
  $("#toggle-manual").setAttribute("aria-expanded", "false");
}

function drawTutorial() {
  const lesson = tutorialLessons[lessonIndex];
  $("#lesson-count").textContent = `LESSON ${String(lessonIndex + 1).padStart(2, "0")} / ${String(tutorialLessons.length).padStart(2, "0")}`;
  $("#lesson-title").textContent = lesson.title;
  $("#lesson-text").textContent = lesson.text;
  $("#lesson-prompt").textContent = lesson.prompt;
  const diagram = $("#lesson-diagram");
  diagram.replaceChildren();
  const challengeMessage = $("#lesson-challenge");
  challengeMessage.hidden = !lesson.challenge;
  challengeMessage.textContent = lesson.challenge ? "Choose the empty point that removes White's last liberty." : "";
  diagram.classList.toggle("practice-diagram", Boolean(lesson.challenge));
  if (lesson.challenge) {
    const challenge = lesson.challenge;
    const practiceBoard = Array.from({ length: challenge.size }, () => Array(challenge.size).fill(0));
    for (const [row, col, color] of challenge.stones) practiceBoard[row][col] = color;
    let solved = false;
    const renderPracticeBoard = () => {
      diagram.replaceChildren();
      diagram.style.setProperty("--practice-size", challenge.size);
      for (let row = 0; row < challenge.size; row += 1) {
        for (let col = 0; col < challenge.size; col += 1) {
          const point = document.createElement("button");
          point.type = "button";
          point.className = "practice-point";
          point.dataset.row = String(row);
          point.dataset.col = String(col);
          point.setAttribute("aria-label", `${String.fromCharCode(65 + col)}${challenge.size - row}${practiceBoard[row][col] ? `, ${practiceBoard[row][col] === BLACK ? "black" : "white"} stone` : ", empty"}`);
          const color = practiceBoard[row][col];
          if (color) {
            const stone = document.createElement("span");
            stone.className = `stone-piece ${color === BLACK ? "black-stone" : "white-stone"}`;
            point.append(stone);
          }
          point.addEventListener("click", () => {
            if (solved || color) return;
            const [answerRow, answerCol] = challenge.answer;
            if (row !== answerRow || col !== answerCol) {
              challengeMessage.textContent = "Not quite. Follow White's neighboring empty points—only one liberty remains.";
              return;
            }
            solved = true;
            for (let boardRow = 0; boardRow < challenge.size; boardRow += 1) {
              for (let boardCol = 0; boardCol < challenge.size; boardCol += 1) {
                if (practiceBoard[boardRow][boardCol] === WHITE) practiceBoard[boardRow][boardCol] = 0;
              }
            }
            practiceBoard[row][col] = BLACK;
            challengeMessage.textContent = challenge.success;
            renderPracticeBoard();
          });
          diagram.append(point);
        }
      }
    };
    renderPracticeBoard();
  } else {
    diagram.style.removeProperty("--practice-size");
    lesson.diagram.forEach((line) => {
      const row = document.createElement("span");
      row.textContent = line;
      diagram.append(row);
    });
  }
  $("#lesson-dots").replaceChildren();
  tutorialLessons.forEach((item, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.classList.toggle("active", index === lessonIndex);
    dot.setAttribute("aria-label", `Go to lesson ${index + 1}: ${item.title}`);
    dot.addEventListener("click", () => {
      lessonIndex = index;
      drawTutorial();
    });
    $("#lesson-dots").append(dot);
  });
  const next = $("#next-lesson");
  next.innerHTML = lessonIndex === tutorialLessons.length - 1 ? "Start playing <span>→</span>" : "Next lesson <span>→</span>";
}

function openTutorial() {
  menuView.hidden = true;
  gameView.hidden = true;
  tutorialView.hidden = false;
  lessonIndex = 0;
  drawTutorial();
}

function returnToMenu() {
  turnToken += 1;
  cpuThinking = false;
  closeManual();
  if ($("#result-dialog").open) $("#result-dialog").close();
  gameView.hidden = true;
  tutorialView.hidden = true;
  menuView.hidden = false;
  setMode("cpu");
  updateMenuProgress();
}

function initEvents() {
  $$(".mode-card").forEach((card) => card.addEventListener("click", () => {
    setMode(card.dataset.mode);
    if (card.dataset.mode === "learn") openTutorial();
    if (card.dataset.mode === "manual") openManual();
  }));
  $$(".segmented-control button").forEach((button) => button.addEventListener("click", () => {
    settings.size = Number(button.dataset.size);
    $$(".segmented-control button").forEach((item) => item.classList.toggle("active", item === button));
    $("#settings-board-size").value = String(settings.size);
    persist();
  }));
  $("#difficulty").addEventListener("input", (event) => {
    settings.level = Number(event.target.value);
    updateCpuDisclaimer();
  });
  $("#difficulty").addEventListener("change", persist);
  $("#player-color").addEventListener("change", (event) => {
    settings.playerColor = Number(event.target.value);
    persist();
  });
  $("#start-game").addEventListener("click", () => startGame(selectedMode));
  $("#go-board").addEventListener("click", onBoardClick);
  $("#pass-button").addEventListener("click", passCurrentTurn);
  $("#undo-button").addEventListener("click", undoTurn);
  $("#hint-button").addEventListener("click", showHint);
  $("#resign-button").addEventListener("click", resignCurrentGame);
  $("#restart-button").addEventListener("click", restartGame);
  $("#back-to-menu").addEventListener("click", returnToMenu);
  $("#toggle-manual").addEventListener("click", () => manualDrawer.hidden ? openManual() : closeManual());
  $("#close-manual").addEventListener("click", closeManual);
  drawerBackdrop.addEventListener("click", closeManual);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeManual();
  });
  $("#assist-toggle").addEventListener("change", renderGame);
  $("#legal-toggle").addEventListener("change", renderBoard);
  $("#liberty-toggle").addEventListener("change", renderBoard);
  $("#open-settings").addEventListener("click", () => $("#settings-dialog").showModal());
  $("#open-share").addEventListener("click", () => $("#share-dialog").showModal());
  $("#close-share").addEventListener("click", () => $("#share-dialog").close());
  $("#copy-share-link").addEventListener("click", copyGameLink);
  $("#native-share").addEventListener("click", shareGameLink);
  $("#sound-toggle").addEventListener("change", (event) => {
    settings.sound = event.target.checked;
    persist();
  });
  $("#animation-toggle").addEventListener("change", (event) => {
    settings.animation = event.target.checked;
    persist();
    if (game) renderBoard();
  });
  $("#coordinates-toggle").addEventListener("change", (event) => {
    settings.coordinates = event.target.checked;
    document.body.classList.toggle("show-coordinates", settings.coordinates);
    persist();
    if (game) renderCoordinates();
  });
  $("#theme-select").addEventListener("change", (event) => {
    settings.theme = event.target.value;
    document.documentElement.dataset.theme = settings.theme;
    if (game) renderBoard();
    persist();
  });
  $("#settings-board-size").addEventListener("change", (event) => {
    settings.size = Number(event.target.value);
    $$(".segmented-control button").forEach((button) => button.classList.toggle("active", Number(button.dataset.size) === settings.size));
    $("#friend-board-size").value = String(settings.size);
    persist();
  });
  $("#tutorial-back").addEventListener("click", returnToMenu);
  $("#next-lesson").addEventListener("click", () => {
    if (lessonIndex < tutorialLessons.length - 1) {
      lessonIndex += 1;
      drawTutorial();
    } else {
      setMode("cpu");
      menuView.hidden = false;
      tutorialView.hidden = true;
      $("#player-color").value = "1";
      startGame("cpu");
    }
  });
  $("#home-link").addEventListener("click", (event) => {
    event.preventDefault();
    returnToMenu();
  });
  $("#play-again").addEventListener("click", restartGame);
  $("#result-menu").addEventListener("click", returnToMenu);
  $("#settings-dialog").addEventListener("click", (event) => {
    if (event.target === $("#settings-dialog")) $("#settings-dialog").close();
  });
  $("#share-dialog").addEventListener("click", (event) => {
    if (event.target === $("#share-dialog")) $("#share-dialog").close();
  });
  $("#result-dialog").addEventListener("click", (event) => {
    if (event.target === $("#result-dialog")) $("#result-dialog").close();
  });
}

function init() {
  loadSavedData();
  $("#share-link-value").value = GAME_SHARE_URL;
  $("#open-live-game").href = GAME_SHARE_URL;
  $("#share-repository").href = REPOSITORY_URL;
  applySettingsToUI();
  updateMenuProgress();
  $("#friend-board-size").value = String(settings.size);
  setMode("cpu");
  initEvents();
}

init();
