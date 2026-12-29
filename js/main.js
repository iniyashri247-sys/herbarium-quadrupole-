import { HerbariumGame } from "./game.js";

const canvas = document.getElementById("game-canvas");
const hud = document.getElementById("hud");
const levelEl = document.getElementById("level-value");
const scoreEl = document.getElementById("score-value");
const comboEl = document.getElementById("combo-value");
const livesEl = document.getElementById("lives-value");

const startScreen = document.getElementById("start-screen");
const pauseScreen = document.getElementById("pause-screen");
const levelCompleteScreen = document.getElementById("level-complete-screen");
const levelCompleteTitle = document.getElementById("level-complete-title");
const gameWonScreen = document.getElementById("game-won-screen");
const wonScoreEl = document.getElementById("won-score-value");
const gameoverScreen = document.getElementById("gameover-screen");
const finalScoreEl = document.getElementById("final-score-value");

const startBtn = document.getElementById("start-btn");
const resumeBtn = document.getElementById("resume-btn");
const restartPauseBtn = document.getElementById("restart-pause-btn");
const nextLevelBtn = document.getElementById("next-level-btn");
const playAgainWonBtn = document.getElementById("play-again-won-btn");
const restartBtn = document.getElementById("restart-btn");

const overlays = {
  start: startScreen,
  paused: pauseScreen,
  "level-complete": levelCompleteScreen,
  "game-won": gameWonScreen,
  "game-over": gameoverScreen
};

function showState(state, info) {
  Object.values(overlays).forEach((el) => el.classList.add("hidden"));

  if (state === "start") {
    hud.classList.add("hidden");
    startScreen.classList.remove("hidden");
    return;
  }

  hud.classList.remove("hidden");

  if (state === "paused") {
    pauseScreen.classList.remove("hidden");
  } else if (state === "level-complete") {
    levelCompleteTitle.textContent = `Sector ${info.level} Cataloged`;
    levelCompleteScreen.classList.remove("hidden");
  } else if (state === "game-won") {
    wonScoreEl.textContent = String(info.score);
    gameWonScreen.classList.remove("hidden");
  } else if (state === "game-over") {
    finalScoreEl.textContent = String(info.score);
    gameoverScreen.classList.remove("hidden");
  }
}

const game = new HerbariumGame(canvas, {
  onHudUpdate(score, combo, lives, level, maxLevel) {
    levelEl.textContent = `${level} / ${maxLevel}`;
    scoreEl.textContent = String(score);
    comboEl.textContent = `x${combo}`;
    livesEl.textContent = "♥".repeat(Math.max(0, lives));
  },
  onStateChange(state, info) {
    showState(state, info);
  }
});

// Expose game instance for easy console testing of states
window.herbariumGame = game;

startBtn.addEventListener("click", () => game.start());
resumeBtn.addEventListener("click", () => game.resume());
restartPauseBtn.addEventListener("click", () => game.start());
nextLevelBtn.addEventListener("click", () => game.nextLevel());
playAgainWonBtn.addEventListener("click", () => game.start());
restartBtn.addEventListener("click", () => game.start());
