const SPECIMEN_TYPES = [
  { name: "Fern", color: "#4cd17d", glow: "rgba(76, 209, 125, 0.45)" },
  { name: "Orchid", color: "#e86ed0", glow: "rgba(232, 110, 208, 0.45)" },
  { name: "Pollen", color: "#f5c542", glow: "rgba(245, 197, 66, 0.45)" },
  { name: "Dew", color: "#4dc3ff", glow: "rgba(77, 195, 255, 0.45)" }
];

const LOGICAL_WIDTH = 900;
const LOGICAL_HEIGHT = 620;
const MAX_DT = 0.05;

const MAX_LEVEL = 5;
const LEVEL_TARGETS = [5, 12, 20, 30, 40];
const TIDE_DURATION = 16; // generous 16s per phase so beginners have plenty of time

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

    // Single drifting ion moving along the route: SOURCE -> Q1 -> Q2 -> Q3 -> TARGET
    this.ionRoute = [
      { x: 112, y: 310, label: "SOURCE" },
      { x: 245, y: 175, label: "Q1" },
      { x: 450, y: 305, label: "Q2" },
      { x: 645, y: 435, label: "Q3" },
      { x: 788, y: 310, label: "TARGET" }
    ];
    this.ionSource = this.ionRoute[0];
    this.ionEntrance = this.ionRoute[1];
    this.ion = {
      x: this.ionSource.x,
      y: this.ionSource.y,
      radius: 10,
      speed: 52, // slow, predictable px/sec
      segment: 0, // 0: SOURCE->Q1, 1: Q1->Q2, 2: Q2->Q3, 3: Q3->TARGET
      progress: 0,
      waitingAt: null,
      pulse: 0
    };

    // Simple quadrupole stations placed along the winding ion tube
    this.stations = [
      { id: "Q1", x: 245, y: 175, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
      { id: "Q2", x: 450, y: 305, radius: 24, active: false, pulse: 0, nextLabel: "Q3" },
      { id: "Q3", x: 645, y: 435, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
    ];
    this.selectedStationIndex = 0;
    this.feedbackText = "";
    this.feedbackTimer = 0;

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
          this.selectedStationIndex =
            (this.selectedStationIndex - 1 + this.stations.length) % this.stations.length;
        } else if (key === "e") {
          this.player.targetAngle += Math.PI / 2;
          this.selectedStationIndex =
            (this.selectedStationIndex + 1) % this.stations.length;
        } else if (key === "1" || key === "2" || key === "3" || key === "4") {
          const idx = Number(key) - 1;
          if (idx < this.stations.length) {
            this.selectedStationIndex = idx;
          }
        } else if (key === " ") {
          e.preventDefault();
          this.player.targetAngle += Math.PI / 2;
          this.activateStation(this.selectedStationIndex);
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

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.state !== "playing") return;
      const rect = this.canvas.getBoundingClientRect();
      const lx = ((e.clientX - rect.left) / rect.width) * this.width;
      const ly = ((e.clientY - rect.top) / rect.height) * this.height;

      for (let i = 0; i < this.stations.length; i++) {
        const st = this.stations[i];
        if (Math.hypot(lx - st.x, ly - st.y) <= st.radius + 14) {
          this.selectedStationIndex = i;
          this.activateStation(i);
          return;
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

  _showFeedback(text) {
    this.feedbackText = text;
    this.feedbackTimer = 1.6;
  }

  activateStation(index) {
    const st = this.stations[index];
    if (!st) return;
    st.active = !st.active;
    st.pulse = 1;
    this._emitParticles(st.x, st.y, st.active ? "#4cd17d" : "#f5c542", 10);
    this._showFeedback(
      st.active ? `${st.id} ALIGNED → ${st.nextLabel}` : `${st.id} set to BYPASS`
    );
  }

  _configureLevel(level) {
    if (level === 1) {
      // Gentle tutorial: short route, 2 stations, no moving spores, slow 30s tide
      this.tideDuration = 30;
      this.ionRoute = [
        { x: 112, y: 310, label: "SOURCE" },
        { x: 310, y: 310, label: "Q1" },
        { x: 560, y: 310, label: "Q2" },
        { x: 788, y: 310, label: "TARGET" }
      ];
      this.stations = [
        { id: "Q1", x: 310, y: 310, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
        { id: "Q2", x: 560, y: 310, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
      ];
      this.sporeEnabled = false;
    } else if (level === 2) {
      // Level 2: slightly longer winding route, 3 stations, 1 slow predictable spore, generous 22s tide
      this.tideDuration = 22;
      this.ionRoute = [
        { x: 112, y: 310, label: "SOURCE" },
        { x: 245, y: 195, label: "Q1" },
        { x: 450, y: 310, label: "Q2" },
        { x: 645, y: 415, label: "Q3" },
        { x: 788, y: 310, label: "TARGET" }
      ];
      this.stations = [
        { id: "Q1", x: 245, y: 195, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
        { id: "Q2", x: 450, y: 310, radius: 24, active: false, pulse: 0, nextLabel: "Q3" },
        { id: "Q3", x: 645, y: 415, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
      ];
      this.sporeEnabled = true;
      if (this.spore) {
        this.spore.vy = 32;
      }
    } else if (level === 3) {
      // Level 3: different winding route (low-high-low), 3 stations, 2 slow staggered spores, 16s tide
      this.tideDuration = TIDE_DURATION;
      this.ionRoute = [
        { x: 112, y: 310, label: "SOURCE" },
        { x: 245, y: 420, label: "Q1" },
        { x: 450, y: 200, label: "Q2" },
        { x: 645, y: 395, label: "Q3" },
        { x: 788, y: 310, label: "TARGET" }
      ];
      this.stations = [
        { id: "Q1", x: 245, y: 420, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
        { id: "Q2", x: 450, y: 200, radius: 24, active: false, pulse: 0, nextLabel: "Q3" },
        { id: "Q3", x: 645, y: 395, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
      ];
      this.sporeEnabled = true;
    } else if (level === 4) {
      // Level 4: longer 4-station route, modestly faster 12s tide, 2 slow spores
      this.tideDuration = 12;
      this.ionRoute = [
        { x: 112, y: 310, label: "SOURCE" },
        { x: 225, y: 190, label: "Q1" },
        { x: 370, y: 415, label: "Q2" },
        { x: 520, y: 190, label: "Q3" },
        { x: 660, y: 415, label: "Q4" },
        { x: 788, y: 310, label: "TARGET" }
      ];
      this.stations = [
        { id: "Q1", x: 225, y: 190, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
        { id: "Q2", x: 370, y: 415, radius: 24, active: false, pulse: 0, nextLabel: "Q3" },
        { id: "Q3", x: 520, y: 190, radius: 24, active: false, pulse: 0, nextLabel: "Q4" },
        { id: "Q4", x: 660, y: 415, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
      ];
      this.sporeEnabled = true;
    } else {
      // Level 5: friendly finale combining familiar route, 12s tide, and 2 slow staggered spores
      this.tideDuration = 12;
      this.ionRoute = [
        { x: 112, y: 310, label: "SOURCE" },
        { x: 225, y: 420, label: "Q1" },
        { x: 375, y: 195, label: "Q2" },
        { x: 525, y: 415, label: "Q3" },
        { x: 665, y: 200, label: "Q4" },
        { x: 788, y: 310, label: "TARGET" }
      ];
      this.stations = [
        { id: "Q1", x: 225, y: 420, radius: 24, active: false, pulse: 0, nextLabel: "Q2" },
        { id: "Q2", x: 375, y: 195, radius: 24, active: false, pulse: 0, nextLabel: "Q3" },
        { id: "Q3", x: 525, y: 415, radius: 24, active: false, pulse: 0, nextLabel: "Q4" },
        { id: "Q4", x: 665, y: 200, radius: 24, active: false, pulse: 0, nextLabel: "TARGET" }
      ];
      this.sporeEnabled = true;
    }
    this.ionSource = this.ionRoute[0];
    this.ionEntrance = this.ionRoute[1];
    this.tideTimer = this.tideDuration;

    // Configure per-level spore hazards (0 on L1, 1 on L2, 2 staggered on L3-L5)
    if (level === 2) {
      this.spores = [
        { x: 545, y: 260, minY: 225, maxY: 425, vy: 32, radius: 14, pulse: 0 }
      ];
    } else if (level === 3) {
      this.spores = [
        { x: 348, y: 245, minY: 225, maxY: 405, vy: 30, radius: 13, pulse: 0 },
        { x: 548, y: 385, minY: 215, maxY: 405, vy: -34, radius: 13, pulse: 1.5 }
      ];
    } else if (level === 4) {
      this.spores = [
        { x: 298, y: 255, minY: 220, maxY: 400, vy: 30, radius: 13, pulse: 0 },
        { x: 590, y: 365, minY: 220, maxY: 400, vy: -32, radius: 13, pulse: 1.8 }
      ];
    } else if (level === 5) {
      this.spores = [
        { x: 300, y: 360, minY: 220, maxY: 405, vy: -32, radius: 13, pulse: 0 },
        { x: 595, y: 255, minY: 220, maxY: 405, vy: 34, radius: 13, pulse: 1.4 }
      ];
    } else {
      this.spores = [];
    }
  }

  _resetIon() {
    this._configureLevel(this.level);
    this.ion.x = this.ionSource.x;
    this.ion.y = this.ionSource.y;
    this.ion.segment = 0;
    this.ion.progress = 0;
    this.ion.waitingAt = null;
    this.ion.pulse = 0;
    this.stations.forEach((st) => {
      st.active = false;
      st.pulse = 0;
    });
    this.selectedStationIndex = 0;
    this.feedbackText = "";
    this.feedbackTimer = 0;
    this.tidePhase = "FLOOD";
    this.tideTimer = this.tideDuration;

    // Small, visible spore-drift hazard crossing the route gently
    this.spore = {
      x: 545,
      y: 260,
      baseX: 545,
      minY: 225,
      maxY: 425,
      vy: 38, // slow vertical drift
      radius: 14,
      pulse: 0
    };
    this.sporePauseTimer = 0;
    this.sporeCooldown = 0;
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
    this._resetIon();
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
    this._resetIon();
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

    // Slow, clearly announced FLOOD / EBB tide countdown
    this.tideTimer -= dt;
    if (this.tideTimer <= 0) {
      this.tidePhase = this.tidePhase === "FLOOD" ? "EBB" : "FLOOD";
      this.tideTimer = this.tideDuration || TIDE_DURATION;
      this._showFeedback(
        this.tidePhase === "FLOOD"
          ? "TIDE SHIFT: FLOOD → (Align stations FORWARD)"
          : "TIDE SHIFT: EBB ← (Current reversed! Set stations to BYPASS)"
      );
    }

    // Move the single drifting ion along the current level route
    this.ion.pulse += dt * 4;
    if (this.feedbackTimer > 0) {
      this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
    }

    // Gentle Level 1 ordered tutorial hints
    if (this.level === 1 && this.feedbackTimer <= 0) {
      if (this.ion.segment === 0 && !this.stations[0].active) {
        this.feedbackText = "Step 1/3: Click Q1 or press Space to ALIGN Q1 → Q2.";
        this.feedbackTimer = 0.5;
      } else if (this.ion.segment === 1 && !this.stations[1].active) {
        this.feedbackText = "Step 2/3: Press 2 (or Click Q2) to ALIGN Q2 → TARGET.";
        this.feedbackTimer = 0.5;
      } else if (this.ion.segment === 2) {
        this.feedbackText = "Step 3/3: All aligned! Watch the ion reach TARGET.";
        this.feedbackTimer = 0.5;
      }
    }

    // Update spore-drift hazards (0 on L1, 1 on L2, 2 staggered on L3)
    if (this.sporeEnabled && this.spores && this.spores.length > 0) {
      for (const sp of this.spores) {
        sp.pulse += dt * 3.5;
        sp.y += sp.vy * dt;
        if (sp.y > sp.maxY) {
          sp.y = sp.maxY;
          sp.vy = -Math.abs(sp.vy);
        } else if (sp.y < sp.minY) {
          sp.y = sp.minY;
          sp.vy = Math.abs(sp.vy);
        }
      }

      if (this.sporeCooldown > 0) {
        this.sporeCooldown = Math.max(0, this.sporeCooldown - dt);
      }
      if (this.sporePauseTimer > 0) {
        this.sporePauseTimer = Math.max(0, this.sporePauseTimer - dt);
        return; // Briefly pause ion progress without punishing the player
      }

      // Friendly collision check with each spore-drift hazard
      if (this.sporeCooldown <= 0) {
        for (const sp of this.spores) {
          const sporeDist = Math.hypot(this.ion.x - sp.x, this.ion.y - sp.y);
          if (sporeDist <= this.ion.radius + sp.radius) {
            this.sporePauseTimer = 1.6;
            this.sporeCooldown = 3.2;
            this._emitParticles(this.ion.x, this.ion.y, "#e86ed0", 12);
            this.feedbackText = "Spore drift! Ion paused briefly — no life lost.";
            this.feedbackTimer = 2.0;
            return;
          }
        }
      }
    }

    const tideIsFlood = this.tidePhase === "FLOOD";
    const requiredActive = tideIsFlood; // FLOOD requires ALIGNED (true); EBB adapts to BYPASS (false)

    if (this.ion.segment < this.ionRoute.length - 1) {
      const from = this.ionRoute[this.ion.segment];
      const to = this.ionRoute[this.ion.segment + 1];
      const segDx = to.x - from.x;
      const segDy = to.y - from.y;
      const segDist = Math.hypot(segDx, segDy) || 1;

      // Forgiving check against upcoming station
      const stationIndex = this.ion.segment;
      const approachingStation =
        stationIndex < this.stations.length ? this.stations[stationIndex] : null;
      const distToTo = Math.hypot(to.x - this.ion.x, to.y - this.ion.y);
      const forgivingRadius = approachingStation
        ? approachingStation.radius + this.ion.radius + 18
        : 24;

      if (approachingStation && distToTo <= forgivingRadius) {
        if (approachingStation.active === requiredActive) {
          // Guided smoothly into the next tube segment
          this.ion.segment += 1;
          this.ion.progress = 0;
          this.ion.waitingAt = null;
          approachingStation.pulse = 1;
          this._emitParticles(approachingStation.x, approachingStation.y, "#4cd17d", 14);
          this._showFeedback(
            `Ion guided (${this.tidePhase}): ${approachingStation.id} → ${approachingStation.nextLabel}`
          );
        } else {
          // Pause the ion safely and explain clearly which station needs adjustment
          this.ion.waitingAt = approachingStation.id;
          const neededLabel = requiredActive
            ? `ALIGNED → ${approachingStation.nextLabel}`
            : "BYPASS";
          this.feedbackText = `${this.tidePhase} tide: pause at ${approachingStation.id} — set to ${neededLabel} (Click / Space)`;
          this.feedbackTimer = 1.0;
        }
      } else {
        this.ion.waitingAt = null;
        this.ion.progress = Math.min(1, this.ion.progress + (this.ion.speed * dt) / segDist);
        this.ion.x = from.x + segDx * this.ion.progress;
        this.ion.y = from.y + segDy * this.ion.progress;

        // Reached TARGET!
        if (this.ion.segment === this.ionRoute.length - 2 && this.ion.progress >= 1) {
          this.score += 5;
          this._emitParticles(to.x, to.y, "#4cd17d", 24);
          this.callbacks.onHudUpdate(this.score, this.combo, this.lives, this.level, MAX_LEVEL);
          if (this.level >= MAX_LEVEL) {
            this._setState("game-won");
          } else {
            this._setState("level-complete");
          }
          return;
        }
      }
    }

    // Decay station pulse animation
    for (const st of this.stations) {
      if (st.pulse > 0) {
        st.pulse = Math.max(0, st.pulse - dt * 2.5);
      }
    }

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
    const w = this.width;
    const h = this.height;

    // 1. Calm, high-contrast conservatory backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, "#102422");
    bgGrad.addColorStop(0.75, "#152f2a");
    bgGrad.addColorStop(1, "#0e1f1b");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Glass conservatory arches & mullions
    ctx.save();
    ctx.strokeStyle = "rgba(182, 224, 206, 0.16)";
    ctx.lineWidth = 2;

    // Vertical glass panes
    for (let x = 90; x < w; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x, h - 56);
      ctx.stroke();
    }

    // Horizontal transom bars
    for (const y of [130, 260, 390, 520]) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(w - 40, y);
      ctx.stroke();
    }

    // Outer glass conservatory frame with arched roof
    ctx.strokeStyle = "rgba(182, 224, 206, 0.42)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(36, h - 42);
    ctx.lineTo(36, 120);
    ctx.quadraticCurveTo(w / 2, -16, w - 36, 120);
    ctx.lineTo(w - 36, h - 42);
    ctx.closePath();
    ctx.stroke();

    // Subtle botanical planter ledge
    ctx.fillStyle = "rgba(11, 24, 20, 0.85)";
    ctx.fillRect(36, h - 42, w - 72, 28);
    ctx.restore();

    // 3. Winding Ion Tube path (Source -> Target)
    const tubePoints = [
      { x: 112, y: 310 },
      { x: 245, y: 175 },
      { x: 420, y: 175 },
      { x: 480, y: 435 },
      { x: 645, y: 435 },
      { x: 788, y: 310 }
    ];

    const traceTube = () => {
      ctx.beginPath();
      ctx.moveTo(tubePoints[0].x, tubePoints[0].y);
      ctx.bezierCurveTo(155, 210, 195, 175, tubePoints[1].x, tubePoints[1].y);
      ctx.lineTo(tubePoints[2].x, tubePoints[2].y);
      ctx.bezierCurveTo(500, 175, 405, 435, tubePoints[3].x, tubePoints[3].y);
      ctx.lineTo(tubePoints[4].x, tubePoints[4].y);
      ctx.bezierCurveTo(715, 435, 735, 310, tubePoints[5].x, tubePoints[5].y);
    };

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer glass wall of ion tube
    traceTube();
    ctx.strokeStyle = "rgba(196, 232, 224, 0.34)";
    ctx.lineWidth = 42;
    ctx.stroke();

    // Inner hollow channel
    traceTube();
    ctx.strokeStyle = "rgba(12, 30, 29, 0.9)";
    ctx.lineWidth = 30;
    ctx.stroke();

    // Calm glowing ion stream (dashed guide showing direction)
    traceTube();
    ctx.strokeStyle = "rgba(110, 231, 212, 0.55)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4. SOURCE emitter (left)
    ctx.save();
    ctx.fillStyle = "#18332f";
    ctx.strokeStyle = "#f5c542";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(112, 310, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f5c542";
    ctx.beginPath();
    ctx.arc(112, 310, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. TARGET receptor (right)
    ctx.save();
    ctx.fillStyle = "#18332f";
    ctx.strokeStyle = "#4cd17d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(788, 310, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(76, 209, 125, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(788, 310, 20, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#4cd17d";
    ctx.beginPath();
    ctx.arc(788, 310, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Simple, high-contrast labels
    ctx.save();
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";

    // Label helper
    const drawLabel = (text, x, y, color = "#e6f5ee") => {
      const metrics = ctx.measureText(text);
      const padX = 10;
      const boxW = metrics.width + padX * 2;
      const boxH = 24;
      ctx.fillStyle = "rgba(9, 21, 18, 0.85)";
      ctx.strokeStyle = "rgba(182, 224, 206, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x - boxW / 2, y - boxH / 2, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textBaseline = "middle";
      ctx.fillText(text, x, y);
    };

    drawLabel("SOURCE", 112, 362, "#f5c542");
    drawLabel("ION TUBE →", 332, 136, "#8ce8db");
    drawLabel("TARGET", 788, 362, "#4cd17d");
    drawLabel("BOTANICAL GLASS CONSERVATORY · G0617", w / 2, 54, "#cbe8dc");
    ctx.restore();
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

  _drawIon() {
    const ctx = this.ctx;
    const { x, y, radius, pulse } = this.ion;
    const haloR = radius + 6 + Math.sin(pulse) * 2;

    ctx.save();
    // Outer soft halo
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(110, 231, 212, 0.25)";
    ctx.fill();

    // Glowing ion core
    ctx.shadowColor = "rgba(110, 231, 212, 0.85)";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#6ee7d4";
    ctx.fill();

    // Bright center spark
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }

  _drawStations() {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < this.stations.length; i++) {
      const st = this.stations[i];
      const selected = i === this.selectedStationIndex;
      const needsAdjust = this.ion.waitingAt === st.id;

      // Selection or "needs adjustment" ring
      if (needsAdjust) {
        const pulse = 1 + Math.sin(this.ion.pulse * 1.5) * 0.12;
        ctx.beginPath();
        ctx.arc(st.x, st.y, (st.radius + 11) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = "#f5c542";
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (selected) {
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.radius + 8, 0, Math.PI * 2);
        ctx.strokeStyle = "#f5c542";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Quadrupole 4-lobe ring
      ctx.fillStyle = st.active ? "rgba(76, 209, 125, 0.28)" : "rgba(18, 42, 38, 0.9)";
      ctx.strokeStyle = st.active ? "#4cd17d" : "#8ce8db";
      ctx.lineWidth = 2.5 + st.pulse * 2;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 4 quadrupole poles
      for (let p = 0; p < 4; p++) {
        const a = (p * Math.PI) / 2 + Math.PI / 4;
        const px = st.x + Math.cos(a) * (st.radius - 2);
        const py = st.y + Math.sin(a) * (st.radius - 2);
        ctx.fillStyle = st.active ? "#4cd17d" : "#b8e6db";
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Station label inside
      ctx.fillStyle = st.active ? "#eafff1" : "#d8f3ec";
      ctx.fillText(st.id, st.x, st.y);

      // Clearly labeled alignment state (ALIGNED -> next vs BYPASS)
      const stateLabel = st.active ? `ALIGNED → ${st.nextLabel}` : "BYPASS";
      ctx.fillStyle = st.active ? "#4cd17d" : selected ? "#f5c542" : "#b8d6cc";
      ctx.fillText(stateLabel, st.x, st.y + st.radius + 18);

      // Highlight the route's upcoming next station clearly
      if (i === this.ion.segment) {
        ctx.fillStyle = "#8ce8db";
        ctx.fillText("▼ NEXT", st.x, st.y - st.radius - 12);
      }
    }

    // Brief visible feedback banner near top-center below title
    if (this.feedbackTimer > 0 && this.feedbackText) {
      const alpha = Math.min(1, this.feedbackTimer);
      ctx.globalAlpha = alpha;
      ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
      const tw = ctx.measureText(this.feedbackText).width + 24;
      ctx.fillStyle = "rgba(9, 24, 20, 0.9)";
      ctx.strokeStyle = "rgba(76, 209, 125, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(this.width / 2 - tw / 2, 76, tw, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eafff1";
      ctx.fillText(this.feedbackText, this.width / 2, 90);
      ctx.globalAlpha = 1;
    }

    // Short on-screen control hint along the bottom ledge
    ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#cde8dc";
    ctx.fillText(
      "Q/E or 1-3: Select Station  ·  Space / Click Station: Activate  ·  P: Pause",
      this.width / 2,
      this.height - 28
    );

    // Clear FLOOD / EBB tide phase & countdown badge
    const secs = Math.ceil(this.tideTimer);
    const isFlood = this.tidePhase === "FLOOD";
    const tideText = isFlood
      ? `TIDE: FLOOD →  ·  Reverses in ${secs}s  ·  Need: ALIGNED`
      : `TIDE: EBB ←  ·  Reverses in ${secs}s  ·  Need: BYPASS`;
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    const badgeW = ctx.measureText(tideText).width + 24;
    ctx.fillStyle = isFlood ? "rgba(18, 52, 46, 0.9)" : "rgba(54, 42, 18, 0.9)";
    ctx.strokeStyle = isFlood ? "#4cd17d" : "#f5c542";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(this.width / 2 - badgeW / 2, 110, badgeW, 24, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFlood ? "#b8f7cf" : "#ffe6a1";
    ctx.fillText(tideText, this.width / 2, 122);
    ctx.restore();
  }

  _drawSpore() {
    if (!this.sporeEnabled || !this.spores || this.spores.length === 0) return;
    const ctx = this.ctx;

    for (const sp of this.spores) {
      const { x, y, radius, pulse } = sp;
      const r = radius + Math.sin(pulse) * 2;

      ctx.save();
      // Soft outer drift cloud
      ctx.beginPath();
      ctx.arc(x, y, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232, 110, 208, 0.18)";
      ctx.fill();

      // Spore core
      ctx.fillStyle = "#c95db6";
      ctx.strokeStyle = "#f7c2ec";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle label
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffe3f9";
      ctx.fillText("SPORE", x, y + r + 13);
      ctx.restore();
    }
  }

  draw() {
    this.ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this._drawBackground();
    this._drawStations();
    this._drawSpore();
    this._drawIon();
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
