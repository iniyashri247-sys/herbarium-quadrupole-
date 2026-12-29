import { HerbariumGame } from "./game.js";

const canvas = document.getElementById("game-canvas");
const hud = document.getElementById("hud");
const scoreEl = document.getElementById("score-value");
const comboEl = document.getElementById("combo-value");
const livesEl = document.getElementById("lives-value");

const startScreen = document.getElementById("start-screen");
const pauseScreen = document.getElementById("pause-screen");
const gameoverScreen = document.getElementById("gameover-screen");
const finalScoreEl = document.getElementById("final-score-value");

const startBtn = document.getElementById("start-btn");
const resumeBtn = document.getElementById("resume-btn");
const restartPauseBtn = document.getElementById("restart-pause-btn");
const restartBtn = document.getElementById("restart-btn");

const game = new HerbariumGame(canvas, {
  onHudUpdate(score, combo, lives) {
    scoreEl.textContent = String(score);
    comboEl.textContent = `x${combo}`;
    livesEl.textContent = "♥".repeat(Math.max(0, lives));
  },
  onPause() {
    pauseScreen.classList.remove("hidden");
  },
  onResume() {
    pauseScreen.classList.add("hidden");
  },
  onGameOver(finalScore) {
    finalScoreEl.textContent = String(finalScore);
    gameoverScreen.classList.remove("hidden");
  }
});

function startNewGame() {
  startScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  gameoverScreen.classList.add("hidden");
  hud.classList.remove("hidden");
  game.start();
}

startBtn.addEventListener("click", startNewGame);
restartBtn.addEventListener("click", startNewGame);
restartPauseBtn.addEventListener("click", startNewGame);
resumeBtn.addEventListener("click", () => game.resume());
