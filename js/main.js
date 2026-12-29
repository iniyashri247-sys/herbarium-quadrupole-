import { HerbariumGame } from "./game.js";

const canvas = document.getElementById("game-canvas");
const hud = document.getElementById("hud");
const levelEl = document.getElementById("level-value");
const objectiveEl = document.getElementById("objective-value");
const tideEl = document.getElementById("tide-value");
const stationsEl = document.getElementById("stations-value");

const hudSoundBtn = document.getElementById("hud-sound-btn");
const hudHelpBtn = document.getElementById("hud-help-btn");
const hudPauseBtn = document.getElementById("hud-pause-btn");
const hudRestartBtn = document.getElementById("hud-restart-btn");

const startScreen = document.getElementById("start-screen");
const tutorialScreen = document.getElementById("tutorial-screen");
const closeTutorialBtn = document.getElementById("close-tutorial-btn");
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
const retryLevelBtn = document.getElementById("retry-level-btn");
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
  tutorialScreen.classList.add("hidden");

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
  onHudUpdate(_score, _combo, _lives, level, maxLevel) {
    levelEl.textContent = `${level} / ${maxLevel}`;
    objectiveEl.textContent = "Ion → TARGET";
  },
  onStateChange(state, info) {
    showState(state, info);
  }
});

// Keep compact HUD tide & station alignment status live
setInterval(() => {
  if (game.state === "playing" || game.state === "paused") {
    const secs = Math.ceil(game.tideTimer);
    tideEl.textContent =
      game.tidePhase === "FLOOD" ? `FLOOD → ${secs}s` : `EBB ← ${secs}s`;
    stationsEl.textContent = game.stations
      .map((st) => `${st.id}:${st.active ? "ALN" : "BYP"}`)
      .join(" ");
  }
}, 200);

// Expose game instance for easy console testing of states
window.herbariumGame = game;

startBtn.addEventListener("click", () => game.start());
resumeBtn.addEventListener("click", () => game.resume());
restartPauseBtn.addEventListener("click", () => game.start());
nextLevelBtn.addEventListener("click", () => game.nextLevel());
playAgainWonBtn.addEventListener("click", () => game.start());
retryLevelBtn.addEventListener("click", () => game.retryLevel());
restartBtn.addEventListener("click", () => game.start());

hudPauseBtn.addEventListener("click", () => {
  if (game.state === "playing") game.pause();
  else if (game.state === "paused") game.resume();
});
hudRestartBtn.addEventListener("click", () => game.start());
hudSoundBtn.addEventListener("click", () => {
  const on = game.toggleSound();
  hudSoundBtn.textContent = on ? "SFX: ON" : "SFX: OFF";
});
hudHelpBtn.addEventListener("click", () => {
  if (game.state === "playing") game.pause();
  pauseScreen.classList.add("hidden");
  tutorialScreen.classList.remove("hidden");
});
closeTutorialBtn.addEventListener("click", () => {
  tutorialScreen.classList.add("hidden");
  game.resume();
});
