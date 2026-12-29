const SPECIMEN_TYPES = [
  { name: "Fern", color: "#4cd17d", glow: "rgba(76, 209, 125, 0.45)" },
  { name: "Orchid", color: "#e86ed0", glow: "rgba(232, 110, 208, 0.45)" },
  { name: "Pollen", color: "#f5c542", glow: "rgba(245, 197, 66, 0.45)" },
  { name: "Dew", color: "#4dc3ff", glow: "rgba(77, 195, 255, 0.45)" }
];

const LOGICAL_WIDTH = 900;
const LOGICAL_HEIGHT = 620;
const MAX_DT = 0.05;

const MAX_LEVEL = 3;
const LEVEL_TARGETS = [5, 12, 20];

export class HerbariumGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.callbacks = callbacks;

    this.width = LOGICAL_WIDTH;
    this.height = LOGICAL_HEIGHT;
    this.scaleX = 1;
    this.scaleY = 1;
    this.dpr = 1;

    this.keys = new Set();
    this.state = "start"; // start | playing | paused | level-complete | game-won | game-over
    this.level = 1;

    this.player = {
      x: this.width / 2,
      y: this.height / 2,
      speed: 280,
      radius: 36,
      nodeRadius: 13,
      angle: 0,
      targetAngle: 0
    };

    this.specimens = [];
    this.particles = [];
    this.score = 0;
    this.combo = 1;
    this.lives = 3;
    this.spawnTimer = 0;
    this.spawnInterval = 1.45;
    this.lastTime = 0;
    this.rafId = null;

    this._onResize = () => this.resize();
    this._onVisibilityChange = () => {
      if (!document.hidden) {
        this.lastTime = performance.now();
      }
    };

    this.resize();
    this._bindEvents();
    this._loop = this._loop.bind(this);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._loop);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width || LOGICAL_WIDTH);
    const cssHeight = Math.max(1, rect.height || LOGICAL_HEIGHT);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const targetW = Math.round(cssWidth * this.dpr);
    const targetH = Math.round(cssHeight * this.dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.scaleX = this.canvas.width / this.width;
    this.scaleY = this.canvas.height / this.height;
    this.ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
  }

  _bindEvents() {
    window.addEventListener("resize", this._onResize);
    window.addEventListener("orientationchange", this._onResize);
    document.addEventListener("visibilitychange", this._onVisibilityChange);

    window.addEventListener("keydown", (e) => {
      const key = e.key.toLowerCase();

      // Strictly guard gameplay input by current state
      if (this.state === "playing") {
        this.keys.add(key);
        if (key === "q") {
          this.player.targetAngle -= Math.PI / 2;
        } else if (key === "e" || key === " ") {
          e.preventDefault();
          this.player.targetAngle += Math.PI / 2;
        } else if (key === "p" || key === "escape") {
          this.pause();
        }
      } else if (this.state === "paused") {
        if (key === "p" || key === "escape") {
          this.resume();
        }
      } else {
        // Prevent stray movement keys from carrying over into start / level-complete / game-won / game-over
        if (key === " ") {
          e.preventDefault();
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
  }

  _setState(nextState) {
    this.state = nextState;
    this.keys.clear();
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(nextState, {
        level: this.level,
        maxLevel: MAX_LEVEL,
        score: this.score,
        combo: this.combo,
        lives: this.lives
      });
    }
  }

  start() {
    this.level = 1;
    this.score = 0;
    this.combo = 1;
    this.lives = 3;
    this.specimens = [];
    this.particles = [];
    this.spawnTimer = 0.4;
    this.spawnInterval = 1.45;
    this.player.x = this.width / 2;
    this.player.y = this.height / 2;
    this.player.angle = 0;
    this.player.targetAngle = 0;
    this.lastTime = performance.now();
    this.resize();
    this._setState("playing");
    this.callbacks.onHudUpdate(this.score, this.combo, this.lives, this.level, MAX_LEVEL);
  }

  nextLevel() {
    if (this.state !== "level-complete") return;
    this.level += 1;
    this.specimens = [];
    this.particles = [];
    this.spawnTimer = 0.5;
    this.spawnInterval = Math.max(0.65, 1.45 - (this.level - 1) * 0.25);
    this.player.x = this.width / 2;
    this.player.y = this.height / 2;
    this.lastTime = performance.now();
    this._setState("playing");
    this.callbacks.onHudUpdate(this.score, this.combo, this.lives, this.level, MAX_LEVEL);
  }

  pause() {
    if (this.state !== "playing") return;
    this._setState("paused");
  }

  resume() {
    if (this.state !== "paused") return;
    this.lastTime = performance.now();
    this._setState("playing");
  }

  _spawnSpecimen() {
    const typeIndex = Math.floor(Math.random() * SPECIMEN_TYPES.length);
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;

    if (edge === 0) {
      x = Math.random() * this.width;
      y = -20;
    } else if (edge === 1) {
      x = this.width + 20;
      y = Math.random() * this.height;
    } else if (edge === 2) {
      x = Math.random() * this.width;
      y = this.height + 20;
    } else {
      x = -20;
      y = Math.random() * this.height;
    }

    const dx = this.player.x - x;
    const dy = this.player.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 75 + Math.min(120, this.score * 2.2);

    this.specimens.push({
      x,
      y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 11,
      typeIndex,
      pulse: Math.random() * Math.PI * 2
    });
  }

  _emitParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color
      });
    }
  }

  update(dt) {
    if (this.state === "start") {
      // Gentle idle rotation behind the start screen
      this.player.angle += dt * 0.35;
      return;
    }
    if (this.state !== "playing") return;

    // Movement
    let mx = 0;
    let my = 0;
    if (this.keys.has("w") || this.keys.has("arrowup")) my -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) my += 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) mx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) mx += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      this.player.x += (mx / len) * this.player.speed * dt;
      this.player.y += (my / len) * this.player.speed * dt;
    }

    const margin = this.player.radius + 18;
    this.player.x = Math.max(margin, Math.min(this.width - margin, this.player.x));
    this.player.y = Math.max(margin, Math.min(this.height - margin, this.player.y));

    // Smooth quadrupole rotation
    this.player.angle += (this.player.targetAngle - this.player.angle) * Math.min(1, dt * 14);

    // Spawn specimens
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this._spawnSpecimen();
      this.spawnInterval = Math.max(0.55, 1.45 - this.score * 0.015);
      this.spawnTimer = this.spawnInterval;
    }

    // Update specimens & check collisions with quadrupole nodes
    for (let i = this.specimens.length - 1; i >= 0; i--) {
      const s = this.specimens[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.pulse += dt * 4;

      let hit = false;
      for (let n = 0; n < 4; n++) {
        const nodeAngle = this.player.angle + (n * Math.PI) / 2;
        const nx = this.player.x + Math.cos(nodeAngle) * this.player.radius;
        const ny = this.player.y + Math.sin(nodeAngle) * this.player.radius;
        const dist = Math.hypot(s.x - nx, s.y - ny);

        if (dist <= this.player.nodeRadius + s.radius) {
          hit = true;
          if (n === s.typeIndex) {
            this.score += this.combo;
            this.combo = Math.min(8, this.combo + 1);
            this._emitParticles(nx, ny, SPECIMEN_TYPES[n].color, 14);
          } else {
            this.combo = 1;
            this.lives -= 1;
            this._emitParticles(nx, ny, "#ff5c5c", 16);
          }
          this.callbacks.onHudUpdate(this.score, this.combo, this.lives, this.level, MAX_LEVEL);
          this.specimens.splice(i, 1);

          if (this.lives <= 0) {
            this._setState("game-over");
            return;
          }

          const target = LEVEL_TARGETS[this.level - 1];
          if (this.score >= target) {
            if (this.level >= MAX_LEVEL) {
              this._setState("game-won");
            } else {
              this._setState("level-complete");
            }
            return;
          }
          break;
        }
      }

      if (!hit) {
        // Remove if far outside bounds
        if (
          s.x < -60 ||
          s.x > this.width + 60 ||
          s.y < -60 ||
          s.y > this.height + 60
        ) {
          this.specimens.splice(i, 1);
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  _drawBackground() {
    const ctx = this.ctx;
    ctx.fillStyle = "#0b1712";
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle botanical grid
    ctx.strokeStyle = "rgba(132, 204, 152, 0.06)";
    ctx.lineWidth = 1;
    const step = 45;
    for (let x = 0; x < this.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
      ctx.stroke();
    }
  }

  _drawQuadrupole() {
    const ctx = this.ctx;
    const { x, y, radius, nodeRadius, angle } = this.player;

    // Connecting ring
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(190, 235, 205, 0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Center core
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#d9f5e2";
    ctx.fill();

    // 4 colored nodes
    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2;
      const nx = x + Math.cos(a) * radius;
      const ny = y + Math.sin(a) * radius;
      const spec = SPECIMEN_TYPES[i];

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.strokeStyle = "rgba(217, 245, 226, 0.22)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.shadowColor = spec.glow;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(nx, ny, nodeRadius, 0, Math.PI * 2);
      ctx.fillStyle = spec.color;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(nx, ny, nodeRadius - 4, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  _drawSpecimens() {
    const ctx = this.ctx;
    for (const s of this.specimens) {
      const spec = SPECIMEN_TYPES[s.typeIndex];
      const r = s.radius + Math.sin(s.pulse) * 1.5;

      ctx.save();
      ctx.shadowColor = spec.glow;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = spec.color;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
  }

  _drawParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  draw() {
    this.ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this._drawBackground();
    this._drawSpecimens();
    this._drawQuadrupole();
    this._drawParticles();
  }

  _loop(timestamp) {
    const rawDt = (timestamp - this.lastTime) / 1000;
    const dt = Number.isFinite(rawDt) ? Math.min(MAX_DT, Math.max(0, rawDt)) : 0;
    this.lastTime = timestamp;

    this.update(dt);
    this.draw();

    this.rafId = requestAnimationFrame(this._loop);
  }
}
