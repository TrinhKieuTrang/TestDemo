// Smooth Continuous-Spline Cat Ending Director & Cozy Pastel VFX for Level 1 - Level 5
// Zero alpha-ghosting, C1-continuous rebound splines, velocity-driven spring squash/shear, and pre-tinted warm pastel VFX.
(function () {
  "use strict";

  const BASE_CAT_ASSETS = [
    "art/story/cat_crouch.png",
    "art/story/cat_pounce.png",
    "art/story/cat_fall.png",
    "art/story/cat_play.png",
    "art/story/cat_sit.png",
    "art/story/cat_sit_blink.png",
  ];

  const ASSET_PATHS_BY_LEVEL = {
    1: [...BASE_CAT_ASSETS, "art/story/yarn_ball.png"],
    2: [...BASE_CAT_ASSETS, "art/story/cat_sleep.png"],
    3: [...BASE_CAT_ASSETS],
    4: [...BASE_CAT_ASSETS],
    5: [...BASE_CAT_ASSETS],
  };

  // Exact pixel-calibrated facing, ground-paw pivot, visual torso centroid, and volume-matched height multiplier
  // so head & torso mass remain 1:1 consistent across all 4 poses (zero shrink/balloon pop or teleport!).
  // Note: cat_sit & cat_sleep both have head on LEFT (-1) in source PNG; cat_pounce & cat_play face RIGHT (+1).
  const POSE_META = {
    crouch: { nativeDir: 1,  pivotX: 0.53, offsetY: 0.00, heightMul: 0.84, cx: 0.53, cy: 0.55 },
    pounce: { nativeDir: 1,  pivotX: 0.52, offsetY: 0.03, heightMul: 0.94, cx: 0.56, cy: 0.51 },
    fall:   { nativeDir: 1,  pivotX: 0.56, offsetY: 0.02, heightMul: 1.06, cx: 0.51, cy: 0.55 },
    play:   { nativeDir: 1,  pivotX: 0.48, offsetY: 0.00, heightMul: 0.90, cx: 0.49, cy: 0.51 },
    sit:    { nativeDir: -1, pivotX: 0.43, offsetY: 0.00, heightMul: 1.00, cx: 0.43, cy: 0.55 },
    sleep:  { nativeDir: -1, pivotX: 0.49, offsetY: 0.00, heightMul: 0.69, cx: 0.49, cy: 0.54 },
  };

  const PASTEL_PALETTE = [
    "#FFE074", // butter gold
    "#FFA3B8", // sakura pink
    "#FFC285", // warm peach
    "#FFF5D6", // vanilla cream
    "#A6EED0", // soft mint
  ];

  // Soft sunlit window beams calibrated 1:1 to actual window panes in each room background
  const SUNBEAM_CFG = {
    1: {
      originRx: 350, originRy: 210,
      rgb: "255, 238, 178",
      alpha: 0.24,
      rays: [
        { tx: 48, ty: -32, w0: 110, w1: 245 },
        { tx: -188, ty: -134, w0: 130, w1: 300 },
      ],
      moteColor: "#FFE48A",
      auraRgb: "255, 224, 132",
    },
    2: {
      originRx: -270, originRy: 360,
      rgb: "255, 214, 178",
      alpha: 0.25,
      rays: [
        { tx: 125, ty: -72, w0: 130, w1: 290 },
        { tx: 280, ty: 95, w0: 115, w1: 255 },
      ],
      moteColor: "#FFD2AC",
      auraRgb: "255, 206, 162",
    },
    3: {
      originRx: -330, originRy: 315,
      rgb: "255, 242, 184",
      alpha: 0.25,
      rays: [
        { tx: -85, ty: -140, w0: 120, w1: 265 },
        { tx: 252, ty: 82, w0: 140, w1: 310 },
      ],
      moteColor: "#FFE88E",
      auraRgb: "255, 226, 138",
    },
    4: {
      originRx: -255, originRy: 260,
      rgb: "255, 245, 198",
      alpha: 0.22,
      rays: [
        { tx: -35, ty: -315, w0: 110, w1: 255 },
        { tx: 265, ty: 160, w0: 125, w1: 290 },
      ],
      moteColor: "#FFEC99",
      auraRgb: "255, 230, 145",
    },
    5: {
      originRx: -300, originRy: 390,
      rgb: "255, 244, 194",
      alpha: 0.24,
      rays: [
        { tx: -120, ty: -400, w0: 120, w1: 275 },
        { tx: 45, ty: -305, w0: 135, w1: 305 },
      ],
      moteColor: "#FFE794",
      auraRgb: "255, 228, 142",
    },
  };

  function clamp01(t) {
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function outCubic(t) {
    const x = 1 - clamp01(t);
    return 1 - x * x * x;
  }

  function inOutSine(t) {
    return -0.5 * (Math.cos(Math.PI * clamp01(t)) - 1);
  }

  function outBack(t, s) {
    const k = s !== undefined ? s : 1.65;
    const u = clamp01(t) - 1;
    return u * u * ((k + 1) * u + k) + 1;
  }

  // C1-continuous Cubic Hermite interpolation: exact position (p0->p1) AND exact velocity (v0->v1 in units/sec)
  function hermite(p0, v0, p1, v1, dur, u) {
    const t = clamp01(u);
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * p0 + h10 * (v0 * dur) + h01 * p1 + h11 * (v1 * dur);
  }

  function smoothstep(t) {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
  }

  // True ballistic jump kinematics: constant horizontal velocity (zero mid-air braking!) + pure gravity parabola + smooth tangent pitch
  function evalJumpArc(x0, y0, x1, y1, arcH, lookDir, u) {
    const t = clamp01(u);
    const rx = lerp(x0, x1, t);
    const ry = lerp(y0, y1, t);
    const jumpY = 4 * arcH * t * (1 - t);
    // Smooth tangent pitch: nose up on launch (-11 deg facing right), level at apex, nose down on descent (+9 deg facing right)
    const targetRotDeg = lookDir * lerp(-11.0, 9.0, smoothstep(t));
    // Natural Disney arc stretch: stretches softly on launch & descent, relaxes slightly at floaty apex, 0 at ground contact
    const airStretch = Math.sin(t * Math.PI) * (0.042 + 0.020 * Math.cos(t * Math.PI * 2));
    return { rx, ry, jumpY, targetRotDeg, airStretch };
  }

  // Smooth C1 landing-slide envelope: ramps in softly over the first 22% so shear/tilt never hard-steps on touchdown
  function softSlideEnv(u) {
    const t = clamp01(u);
    const rampIn = t < 0.22 ? Math.sin((t / 0.22) * Math.PI * 0.5) : 1;
    return rampIn * (1 - t);
  }

  // Volume-conserving plush sit-hop curve: keeps full 3D roundness (scaleX >= 0.86, ZERO 2D card-flip!)
  // while rearing up slightly and tilting naturally into the front-facing sit pose
  function evalSitHop(u, hopH, leanDir) {
    const t = clamp01(u);
    const s = Math.sin(t * Math.PI);
    const wave = Math.sin(t * Math.PI * 2);
    const dir = leanDir || 1;
    return {
      jumpY: 4 * hopH * t * (1 - t),
      turnWidthMul: 1 - 0.085 * s * s,
      airStretch: 0.095 * s,
      targetRotDeg: -dir * 7.5 * wave,
      targetShearX: -dir * 0.052 * wave,
    };
  }

  class CatEndingsDirector {
    constructor() {
      this.active = false;
      this.levelNum = 0;
      this._game = null;
      this._onComplete = null;
      this._clock = 0;
      this._updatedThisFrame = false;
      this._lastRafMs = 0;

      this._blinkTimer = 0;
      this._nextBlink = 1.6;

      this._events = [];
      this._tintCache = new Map();

      this.cat = this._defaultCat();
      this.yarn = null;
      this.wisp = null;
      this.gleam = null;
      this.deskPads = [];
      this.dreamOrbs = [];
      this.fxList = [];    // crisp pastel sparkles, ripples, petal dots, cozy emotes
      this.motes = [];
      this.auraSparkles = [];
      this.shimmerWave = null;
      this.haloAlpha = 0;
      this.sunAlpha = 0;
    }

    _defaultCat() {
      return {
        visible: false,
        rx: 0,
        ry: 0,
        jumpY: 0,
        roomH: 196,
        pose: "pounce",
        lookDir: 1,
        // Soft foot-locked pose crossfade (eliminates harsh 1-frame sprite pop & centroid jump!)
        prevPose: null,
        prevLookDir: 1,
        poseBlend: 1,
        poseBlendDur: 0.11,
        // Seamless morph deform offsets (gentle volume bridge during pose transitions)
        morphScaleX: 0,
        morphScaleY: 0,
        morphOffsetX: 0,
        morphOffsetY: 0,
        // 3D cosine-squared horizontal turn multiplier (1 -> 0.16 -> 1) during mid-hop direction turns
        turnWidthMul: 1,
        // Analytic anticipation/knead squash (separate from physics springDisp so they NEVER fight!)
        crouchSquash: 0,
        // Velocity-driven damped spring (NEVER overwrite directly!)
        springDisp: 0,
        springVel: 0,
        airStretch: 0,
        // Smoothed pitch & foot-planted shear lean
        rotDeg: 0,
        targetRotDeg: 0,
        shearX: 0,
        targetShearX: 0,
        alpha: 1,
        popScale: 1,
        blinking: false,
        trail: [],
        trailEmit: false,
      };
    }

    hasEnding(levelNum) {
      return Boolean(ASSET_PATHS_BY_LEVEL[levelNum]);
    }

    getAssetPaths(levelNum) {
      return ASSET_PATHS_BY_LEVEL[levelNum] || [];
    }

    reset() {
      this.active = false;
      this.levelNum = 0;
      this._game = null;
      this._onComplete = null;
      this._clock = 0;
      this._updatedThisFrame = false;
      this._lastRafMs = 0;
      this._blinkTimer = 0;
      this._nextBlink = 1.6;
      this._events = [];
      this.cat = this._defaultCat();
      this.yarn = null;
      this.wisp = null;
      this.gleam = null;
      this.deskPads = [];
      this.dreamOrbs = [];
      this.fxList = [];
      this.motes = [];
      this.auraSparkles = [];
      this.shimmerWave = null;
      this.haloAlpha = 0;
      this.sunAlpha = 0;
    }

    _img(game, path) {
      return game && game.images ? game.images[path] : null;
    }

    // Offscreen pre-tinted VFX sprite cache so Unity white masks render in warm cozy pastels instead of chalk white
    _getTintedSprite(game, path, colorHex) {
      const key = path + "|" + colorHex;
      if (this._tintCache.has(key)) return this._tintCache.get(key);
      const im = this._img(game, path);
      if (!im || !im.naturalWidth) return null;
      const sz = 96;
      const cv = document.createElement("canvas");
      cv.width = sz;
      cv.height = sz;
      const c2 = cv.getContext("2d");
      c2.clearRect(0, 0, sz, sz);
      c2.globalCompositeOperation = "source-over";
      c2.drawImage(im, 0, 0, sz, sz);
      c2.globalCompositeOperation = "source-in";
      c2.fillStyle = colorHex;
      c2.fillRect(0, 0, sz, sz);
      this._tintCache.set(key, cv);
      return cv;
    }

    _getPoseDims(game, pose, roomH) {
      const im = this._resolvePoseImage(game, pose, false);
      const meta = POSE_META[pose] || POSE_META.sit;
      const ar = im && im.naturalWidth ? im.naturalWidth / Math.max(1, im.naturalHeight) : 1;
      const h = roomH * meta.heightMul;
      const w = h * ar;
      return { w, h, meta };
    }

    // Crisp foot-locked pose change: zero double-image ghosting on active hops, ultra-brief 45ms silk blend only on gentle settles
    _setPoseSeamless(game, nextPose, nextLookDir, blendDur) {
      const c = this.cat;
      const dir = typeof nextLookDir === "number" ? nextLookDir : c.lookDir;
      if (c.pose === nextPose && c.lookDir === dir) return;

      const dur = typeof blendDur === "number" ? blendDur : 0;
      if (dur > 0.005) {
        c.prevPose = c.pose;
        c.prevLookDir = c.lookDir;
        c.poseBlend = 0;
        c.poseBlendDur = dur;
      } else {
        c.prevPose = null;
        c.poseBlend = 1;
        c.poseBlendDur = 0;
      }

      c.morphScaleX = 0;
      c.morphScaleY = 0;
      c.morphOffsetX = 0;
      c.morphOffsetY = 0;
      c.pose = nextPose;
      c.lookDir = dir;
    }

    // Physical velocity impulse into the damped harmonic oscillator (0-frame size jump!)
    _kickSpring(velImpulse) {
      this.cat.springVel += velImpulse;
    }

    _at(sec, fn) {
      this._events.push({ t: sec, fired: false, fn });
    }

    // =========================================================================
    // COZY PASTEL ROOM-SPACE VFX SPAWNERS
    // =========================================================================
    _spawnLandingRipple(rx, ry, maxRadius, colorHex) {
      this.fxList.push({
        kind: "ripple",
        rx,
        ry,
        r0: 14,
        r1: maxRadius || 76,
        color: colorHex || "#FFE078",
        age: 0,
        life: 0.46,
        delay: 0,
      });
    }

    _spawnSparkleCluster(rx, ry, count, opts) {
      const o = opts || {};
      const colors = o.colors || PASTEL_PALETTE;
      const baseSpd = o.speed !== undefined ? o.speed : 112;
      const spread = o.spread !== undefined ? o.spread : 20;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.42;
        const spd = baseSpd * (0.62 + Math.random() * 0.58);
        this.fxList.push({
          kind: i % 3 === 2 ? "petal_dot" : "sparkle4",
          rx: rx + Math.cos(ang) * (spread * 0.35),
          ry: ry + Math.sin(ang) * (spread * 0.25),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.78 + (o.upBias !== undefined ? o.upBias : 38),
          gravity: o.gravity !== undefined ? o.gravity : -135,
          drag: 2.6,
          size: (o.size || 26) * (0.78 + Math.random() * 0.44),
          color: colors[i % colors.length],
          rot: (Math.random() - 0.5) * 0.45,
          vrot: (Math.random() - 0.5) * 1.8,
          age: 0,
          life: (o.life || 0.64) * (0.85 + Math.random() * 0.3),
          delay: o.stagger ? i * o.stagger : 0,
        });
      }
    }

    _spawnCozyEmote(rx, ry, emoteKind, delay) {
      this.fxList.push({
        kind: "emote",
        emoteKind: emoteKind || "heart", // "heart" | "note" | "twinkle"
        rx,
        ry,
        baseRx: rx,
        baseRy: ry,
        riseRoom: 64,
        swayRoom: 11,
        phase: Math.random() * Math.PI * 2,
        size: emoteKind === "heart" ? 48 : 44,
        age: 0,
        life: 1.25,
        delay: delay || 0,
      });
    }

    _emitSoftDust(game, rx, ry, spanPx) {
      if (window.VFX && game && VFX.playItemLandDust) {
        const p = game.roomToScreen(rx, ry + 6);
        VFX.playItemLandDust(p.x, p.y, spanPx || 36);
      }
    }

    _initRoomSplendor(levelNum) {
      this.sunAlpha = 0;
      this.haloAlpha = 0;
      this.shimmerWave = { rx: 0, ry: -90, r: 24, maxR: 840, alpha: 0.38, age: 0, life: 0.92 };

      this.motes = [];
      for (let i = 0; i < 18; i++) {
        this.motes.push({
          rx: -300 + Math.random() * 600,
          ry: -450 + Math.random() * 840,
          vy: 12 + Math.random() * 16,
          swayAmp: 10 + Math.random() * 15,
          swaySpd: 1.2 + Math.random() * 1.3,
          phase: Math.random() * Math.PI * 2,
          size: 4.5 + Math.random() * 6.5,
          alpha: 0.28 + Math.random() * 0.38,
        });
      }

      // Lush outer-crown 4-point sparkles framed symmetrically around the settled cat (100% clear of cat's face!)
      this.auraSparkles = [
        { ox: -108, oy: 0.30, size: 38, phase: 0.0, color: "#FFE066" },
        { ox:  110, oy: 0.34, size: 34, phase: 1.3, color: "#FF94AE" },
        { ox:  -96, oy: 0.84, size: 32, phase: 2.6, color: "#FFF6D6" },
        { ox:  102, oy: 0.88, size: 40, phase: 3.9, color: "#FFD166" },
        { ox:    0, oy: 1.18, size: 30, phase: 5.1, color: "#FFAE88" },
      ];
      this._fairyEmitTimer = 0;

      if (window.AudioSvc) {
        AudioSvc.playSfx("LevelEndRewardsScreenShimmer", 0.50);
      }

      const roomSpots = {
        1: [[60, -108, 0.06], [-85, -192, 0.14], [-205, -262, 0.22], [405, -205, 0.30], [-160, 60, 0.38]],
        2: [[95, -88, 0.06], [125, -72, 0.14], [320, 140, 0.22], [-105, -425, 0.30], [-205, 180, 0.38]],
        3: [[-85, -140, 0.06], [140, 125, 0.14], [252, 82, 0.22], [350, 185, 0.30], [-335, -355, 0.38]],
        4: [[-275, -545, 0.06], [-35, -315, 0.14], [65, -45, 0.22], [265, 160, 0.30], [365, 425, 0.38]],
        5: [[-155, -420, 0.06], [25, -315, 0.14], [148, -240, 0.22], [-220, 180, 0.30], [230, 150, 0.38]],
      };
      const spots = roomSpots[levelNum] || roomSpots[1];
      for (let i = 0; i < spots.length; i++) {
        const [rx, ry, delay] = spots[i];
        this.fxList.push({
          kind: "sparkle4",
          rx,
          ry,
          vx: 0,
          vy: 14,
          gravity: 0,
          drag: 0,
          size: 28 + (i % 2) * 7,
          color: PASTEL_PALETTE[i % PASTEL_PALETTE.length],
          rot: 0,
          vrot: 0.6,
          age: 0,
          life: 0.82,
          delay,
          stationaryPulse: true,
        });
      }
    }

    _finishWithRoomClear(game, onComplete) {
      if (window.AudioSvc) {
        AudioSvc.playSfx("LevelWin", 0.78);
        AudioSvc.vibrate(32);
      }
      const label = game && game.t ? game.t("ROOM_CLEAR", "ALL CLEAR") : "ALL CLEAR";
      if (window.VFX && VFX.playRoomClear) {
        VFX.playRoomClear(label, () => {
          this.reset();
          if (typeof onComplete === "function") onComplete();
        });
      } else {
        this.reset();
        if (typeof onComplete === "function") onComplete();
      }
    }

    playEnding(game, levelNum, onComplete) {
      this.reset();
      if (!this.hasEnding(levelNum)) {
        if (typeof onComplete === "function") onComplete();
        return;
      }

      this.active = true;
      this.levelNum = levelNum;
      this._game = game;
      this._onComplete = onComplete;
      this._clock = 0;
      this._lastRafMs = performance.now();

      this._initRoomSplendor(levelNum);

      if (levelNum === 1) this._setupLv1(game, onComplete);
      else if (levelNum === 2) this._setupLv2(game, onComplete);
      else if (levelNum === 3) this._setupLv3(game, onComplete);
      else if (levelNum === 4) this._setupLv4(game, onComplete);
      else if (levelNum === 5) this._setupLv5(game, onComplete);

      this._evalLevel(0);
    }

    // =========================================================================
    // LEVEL 1: STUDY — Realistic yarn roll-off, 2-bound desk chase & exact paw-contact swat
    // =========================================================================
    _setupLv1(game, onComplete) {
      const c = this.cat;
      c.visible = true;
      c.rx = 315;
      c.ry = 76;
      c.roomH = 192;
      c.pose = "crouch";
      c.lookDir = -1;
      c.alpha = 1;

      this.yarn = {
        visible: true,
        rx: 265,
        ry: 104,
        roomSize: 64,
        jumpY: 0,
        rotDeg: 0,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
      };

      // Yarn nudges off windowsill (right) & drops onto desk centerline (left)
      this._at(0.10, () => {
        if (window.AudioSvc) AudioSvc.playSfx("StoryDropSoft", 0.36, 1.20);
      });
      this._at(0.20, () => {
        this._setPoseSeamless(game, "pounce", -1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.44, 0.98);
      });
      // Yarn lands cleanly on right desk center & bounces into a slowing roll along the mirrored desk axis
      this._at(0.44, () => {
        this._emitSoftDust(game, 60, -28, 26);
        this._spawnLandingRipple(60, -28, 48, "#FFE082");
        if (window.AudioSvc) AudioSvc.playSfx("StoryDropSoft", 0.44, 1.12);
      });
      // Hop 1 touch onto right desk center right behind the rolling yarn (plush 0.16s rebound!)
      this._at(0.58, () => {
        this._setPoseSeamless(game, "crouch", -1, 0);
        this._kickSpring(1.80);
        this._emitSoftDust(game, 48, -32, 32);
        this._spawnLandingRipple(48, -32, 62, "#FFE074");
      });
      this._at(0.74, () => {
        this._setPoseSeamless(game, "pounce", -1, 0);
        this._kickSpring(-1.20);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.44, 1.03);
      });
      // Hop 2 touch centered on desk beside settled yarn -> cushioned crouch absorb, then exact-contact play swat!
      this._at(1.10, () => {
        this._setPoseSeamless(game, "crouch", -1, 0);
        this._kickSpring(1.70);
        this._emitSoftDust(game, -42, -70, 34);
        this._spawnLandingRipple(-46, -72, 66, "#FFE074");
        this._spawnSparkleCluster(-50, -52, 5, { speed: 84, size: 22, life: 0.50 });
      });
      this._at(1.26, () => {
        this._setPoseSeamless(game, "play", -1, 0.045);
      });
      // Exact paw-to-yarn contact at (-182, -102)!
      this._at(1.40, () => {
        this._kickSpring(1.10);
        if (window.AudioSvc) AudioSvc.playSfx("CatSwat", 0.68, 1.05);
        this._spawnLandingRipple(-182, -102, 72, "#FFC285");
        this._spawnSparkleCluster(-182, -72, 8, {
          speed: 118,
          size: 26,
          life: 0.60,
          colors: ["#FFE074", "#FFA3B8", "#FFC285", "#FFF5D6"],
        });
        this._spawnCozyEmote(-88, -78 + c.roomH + 12, "note", 0);
      });
      // Hop 3 launch -> cushioned crouch -> proud sit facing the resting yarn
      this._at(1.68, () => {
        this._setPoseSeamless(game, "pounce", -1, 0);
        this._kickSpring(-1.15);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.42, 1.07);
      });
      this._at(2.04, () => {
        this._setPoseSeamless(game, "crouch", -1, 0);
        this._kickSpring(1.65);
        this._emitSoftDust(game, -172, -124, 34);
        this._spawnLandingRipple(-180, -128, 76, "#FFE074");
      });
      this._at(2.22, () => {
        this._setPoseSeamless(game, "sit", -1, 0.075);
        this._kickSpring(1.10);
        if (window.AudioSvc) AudioSvc.playSfx("CatMeow", 0.56, 1.00);
        this._spawnSparkleCluster(-188, -70, 7, { speed: 95, size: 25, life: 0.68, upBias: 45 });
        this._spawnCozyEmote(-174, -134 + c.roomH + 18, "heart", 0.06);
      });
      this._at(2.78, () => {
        this._spawnCozyEmote(-218, -134 + c.roomH + 14, "twinkle", 0);
      });
      this._at(3.50, () => {
        this._finishWithRoomClear(game, onComplete);
      });
    }

    _evalLv1(t) {
      const c = this.cat;
      const y = this.yarn;

      // --- Yarn physically-grounded kinematics (right windowsill roll-off -> desk centerline bounce-roll -> wait for paw -> swat roll left) ---
      if (y) {
        y.scaleX = 1;
        y.scaleY = 1;
        if (t < 0.10) {
          const u = t / 0.10;
          const e = u * u;
          y.rx = lerp(265, 235, e);
          y.ry = lerp(104, 90, e);
          y.jumpY = 0;
          y.rotDeg = -e * 55;
        } else if (t < 0.44) {
          const u = (t - 0.10) / 0.34;
          y.rx = lerp(235, 60, u);
          y.ry = lerp(90, -28, u * u);
          y.jumpY = 4 * 26 * u * (1 - u);
          y.rotDeg = -(55 + u * 165);
          if (u > 0.88) {
            const sq = ((u - 0.88) / 0.12) * 0.07;
            y.scaleX = 1 + sq;
            y.scaleY = 1 - sq;
          }
        } else if (t < 1.12) {
          const u = (t - 0.44) / 0.68;
          const e = outCubic(u);
          y.rx = lerp(60, -182, e);
          y.ry = lerp(-28, -102, e);
          y.rotDeg = -(220 + e * 550);
          y.jumpY = Math.abs(Math.sin(u * Math.PI * 2.0)) * 18 * Math.pow(1 - u, 1.7);
          const sq = Math.sin(u * Math.PI * 4.0) * Math.pow(1 - u, 2.0) * 0.06;
          y.scaleX = 1 + sq;
          y.scaleY = 1 - sq;
        } else if (t < 1.40) {
          const u = (t - 1.12) / 0.28;
          const settle = Math.sin(u * Math.PI) * (1 - u) * 3;
          y.rx = -182;
          y.ry = -102;
          y.jumpY = 0;
          y.rotDeg = -(770 + settle);
        } else if (t < 2.16) {
          const u = (t - 1.40) / 0.76;
          const e = outCubic(u);
          y.rx = lerp(-182, -298, e);
          y.ry = lerp(-102, -176, e);
          y.rotDeg = -(770 + e * 385);
          y.jumpY = Math.sin(u * Math.PI) * 20 * Math.pow(1 - u, 0.8);
          const sq = Math.sin(u * Math.PI * 2.6) * Math.pow(1 - u, 1.5) * 0.11;
          y.scaleX = 1 + sq;
          y.scaleY = 1 - sq;
        } else {
          const u = clamp01((t - 2.16) / 0.24);
          const settle = Math.sin(u * Math.PI * 2) * (1 - u) * 5;
          y.rx = -298;
          y.ry = -176;
          y.jumpY = 0;
          y.rotDeg = -(1155 + settle);
        }
      }

      // --- Cat pure ballistic arcs + exact C1 ground rebounds ---
      c.trailEmit = false;
      c.airStretch = 0;
      c.crouchSquash = 0;
      c.targetRotDeg = 0;
      c.targetShearX = 0;

      if (t < 0.20) {
        // Anticipation crouch perched cleanly on the right windowsill (315, 76)
        const u = t / 0.20;
        const coil = Math.sin(u * Math.PI);
        c.rx = 315 + coil * 2.5;
        c.ry = 76;
        c.jumpY = 0;
        c.targetShearX = 0.055 * coil;
        c.crouchSquash = 0.09 * coil;
      } else if (t < 0.58) {
        // Bound 1: pure ballistic arc (315, 76) -> (48, -32) — solid pounce, zero mid-air pop!
        const dur = 0.38;
        const u = (t - 0.20) / dur;
        const j = evalJumpArc(315, 76, 48, -32, 108, -1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 0.74) {
        // Plush C1 rebound glide along desk axis (48, -32) -> (18, -46) matching Bound 2 launch speed (-172, -69)
        const dur = 0.16;
        const u = (t - 0.58) / dur;
        c.rx = hermite(48, -320, 18, -172, dur, u);
        c.ry = hermite(-32, -140, -46, -69, dur, u);
        c.jumpY = 0;
        c.crouchSquash = 0.075 * Math.sin(u * Math.PI);
        c.targetShearX = -0.055 * Math.sin(u * Math.PI);
      } else if (t < 1.10) {
        // Bound 2: pure ballistic arc (18, -46) -> (-44, -71)
        const dur = 0.36;
        const u = (t - 0.74) / dur;
        const j = evalJumpArc(18, -46, -44, -71, 84, -1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.26) {
        // Cushioned C1 landing slide into exact swat stance (-44, -71) -> (-58, -78)
        const dur = 0.16;
        const u = (t - 1.10) / dur;
        c.rx = hermite(-44, -172, -58, 0, dur, u);
        c.ry = hermite(-71, -69, -78, 0, dur, u);
        c.jumpY = 0;
        c.targetShearX = -0.048 * softSlideEnv(u);
      } else if (t < 1.68) {
        // Playful forward-leaning paw-swat along desk axis: peaks smoothly at t=1.40
        const u = (t - 1.26) / 0.42;
        const reach = u < 0.333 ? inOutSine(u / 0.333) : 1 - inOutSine((u - 0.333) / 0.667);
        c.rx = -58 - reach * 14;
        c.ry = -78 - reach * 8;
        c.jumpY = reach * 2;
        c.targetRotDeg = -reach * 8.5;
        c.targetShearX = -reach * 0.06;
        c.crouchSquash = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) * 0.07 : 0;
      } else if (t < 2.04) {
        // Hop 3: pure ballistic arc (-58, -78) -> (-174, -125)
        const dur = 0.36;
        const u = (t - 1.68) / dur;
        const j = evalJumpArc(-58, -78, -174, -125, 72, -1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 2.22) {
        // Cushioned C1 settle slide along desk centerline (-174, -125) -> (-188, -134) with gentle rear-up into sit
        const dur = 0.18;
        const u = (t - 2.04) / dur;
        c.rx = hermite(-174, -220, -188, 0, dur, u);
        c.ry = hermite(-125, -95, -134, 0, dur, u);
        const hopU = u > 0.45 ? (u - 0.45) / 0.55 : 0;
        c.jumpY = hopU > 0 ? 4 * 10 * hopU * (1 - hopU) : 0;
        c.airStretch = hopU > 0 ? Math.sin(hopU * Math.PI) * 0.065 : 0;
        c.targetShearX = -0.045 * softSlideEnv(u);
        c.targetRotDeg = hopU > 0 ? Math.sin(hopU * Math.PI) * 4.5 : 0;
      } else {
        c.rx = -188;
        c.ry = -134;
        c.jumpY = 0;
      }

      this.haloAlpha = t < 2.14 ? 0 : outCubic((t - 2.14) / 0.55);
    }

    // =========================================================================
    // LEVEL 2: BEDROOM — Sunset leap onto plush blanket, cozy kneading & curl-up nap
    // =========================================================================
    _setupLv2(game, onComplete) {
      const c = this.cat;
      c.visible = true;
      c.rx = -82;
      c.ry = -432;
      c.roomH = 204;
      c.pose = "crouch";
      c.lookDir = 1;
      c.alpha = 0;

      this._at(0.30, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.35);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.50, 1.02);
      });
      this._at(0.90, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.80);
        this._emitSoftDust(game, 95, -88, 42);
        this._spawnLandingRipple(100, -86, 86, "#FFD2AC");
        this._spawnSparkleCluster(105, -62, 7, {
          speed: 95,
          size: 24,
          life: 0.62,
          colors: ["#FFD2AC", "#FFE074", "#FFA3B8", "#FFF5D6"],
        });
        if (window.AudioSvc) AudioSvc.playSfx("StoryDropSoft", 0.45, 1.12);
      });
      // Cozy melt into sleep(+1) right at the center of the green blanket facing pillow!
      this._at(1.72, () => {
        this._setPoseSeamless(game, "sleep", 1, 0.06);
        this._kickSpring(1.10);
        if (window.AudioSvc) AudioSvc.playSfx("CatPurr", 0.72, 1.0);
        this._spawnLandingRipple(125, -72, 80, "#FFC285");
        this._spawnSparkleCluster(128, -28, 8, {
          speed: 82,
          size: 24,
          life: 0.78,
          upBias: 44,
          colors: ["#FFD2AC", "#FFA3B8", "#FFF5D6", "#FFE074"],
        });
        this._spawnCozyEmote(115, 62, "heart", 0.04);
      });

      for (let k = 0; k < 5; k++) {
        this._at(1.84 + k * 0.28, () => {
          this.dreamOrbs.push({
            rx: 170 + (k % 2) * 14,
            ry: -2,
            age: 0,
            life: 1.68,
            size: 18 + (k % 3) * 7,
            phase: k * 1.4,
            tint: k % 2 === 0 ? "#FFD8B8" : "#FFB8CB",
          });
        });
      }

      this._at(2.64, () => {
        this._spawnCozyEmote(155, 58, "twinkle", 0);
      });
      this._at(3.48, () => {
        this._finishWithRoomClear(game, onComplete);
      });
    }

    _evalLv2(t) {
      const c = this.cat;
      c.alpha = clamp01(t / 0.18);
      c.popScale = t < 0.20 ? outBack(t / 0.20, 1.25) : 1;
      c.trailEmit = false;
      c.airStretch = 0;
      c.crouchSquash = 0;
      c.targetRotDeg = 0;
      c.targetShearX = 0;

      if (t < 0.30) {
        // Anticipation crouch centered inside round cream rug (-82, -432)
        const u = t / 0.30;
        const coil = Math.sin(u * Math.PI);
        c.rx = -82 - coil * 2.5;
        c.ry = -432 - coil * 2.5;
        c.jumpY = 0;
        c.crouchSquash = 0.09 * coil;
        c.targetShearX = -0.055 * coil;
      } else if (t < 0.90) {
        // Pure ballistic sunset arc onto plush green blanket center (95, -88) — solid pounce, zero mid-air pop!
        const dur = 0.60;
        const u = (t - 0.30) / dur;
        const j = evalJumpArc(-82, -432, 95, -88, 178, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.12) {
        // Plush mattress sink & cushion (95, -88) -> (116, -76)
        const dur = 0.22;
        const u = (t - 0.90) / dur;
        c.rx = hermite(95, 190, 116, 0, dur, u);
        c.ry = hermite(-88, 130, -76, 0, dur, u);
        c.jumpY = 0;
        c.targetShearX = 0.05 * softSlideEnv(u);
      } else if (t < 1.74) {
        // Cozy rhythmic blanket kneading -> smooth melt into sleep at blanket center (125, -72)
        const u = (t - 1.12) / 0.62;
        const env = Math.sin(u * Math.PI);
        const wave = Math.sin(u * Math.PI * 3) * env;
        const melt = inOutSine(u);
        c.rx = lerp(116, 125, melt) + Math.sin(u * Math.PI) * 4;
        c.ry = lerp(-76, -72, melt) - Math.sin(u * Math.PI * 2) * 2.5 * env;
        c.jumpY = 0;
        c.targetRotDeg = wave * 2.5;
        c.targetShearX = wave * 0.048;
        c.crouchSquash = Math.abs(wave) * 0.032 + Math.sin(u * Math.PI) * 0.055;
      } else {
        c.rx = 125;
        c.ry = -72;
        c.jumpY = 0;
      }

      this.haloAlpha = t < 1.72 ? 0 : outCubic((t - 1.72) / 0.55);
    }

    // =========================================================================
    // LEVEL 3: LIVING ROOM — Sun-Wisp chase & 3D mid-hop turn onto yellow sofa
    // =========================================================================
    _setupLv3(game, onComplete) {
      const c = this.cat;
      c.visible = true;
      c.rx = -335;
      c.ry = -355;
      c.roomH = 192;
      c.pose = "crouch";
      c.lookDir = 1;
      c.alpha = 0;

      this.wisp = {
        visible: true,
        rx: -310,
        ry: 245,
        alpha: 0,
        scale: 1,
        trail: [],
      };

      this._at(0.18, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.44, 0.99);
      });
      this._at(0.62, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.70);
        this._emitSoftDust(game, -84, -156, 36);
        this._spawnLandingRipple(-78, -152, 66, "#FFE074");
      });
      this._at(0.76, () => {
        this._setPoseSeamless(game, "play", 1, 0.045);
      });
      // Playful upward swat at Sun-Wisp on coffee table center
      this._at(0.84, () => {
        if (window.AudioSvc) AudioSvc.playSfx("CatSwat", 0.64, 1.10);
        this._spawnSparkleCluster(-68, -72, 7, {
          speed: 112,
          size: 24,
          life: 0.56,
          colors: ["#FFE074", "#FFC285", "#FFF5D6"],
        });
      });
      // Anticipation crouch on coffee table before sofa leap
      this._at(1.06, () => {
        this._setPoseSeamless(game, "crouch", 1, 0.04);
      });
      // Sofa big leap launch -> cushioned sofa crouch (solid pounce throughout flight!)
      this._at(1.22, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.52, 1.05);
      });
      // Middle yellow sofa seat cushion touch -> immediate cushioned crouch before plush turn-hop
      this._at(1.78, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.80);
        this._emitSoftDust(game, 266, 132, 40);
        this._spawnLandingRipple(274, 128, 78, "#FFE074");
      });
      // Apex of plush volume-conserving sit-hop on sofa: silky blend into front-facing sit (zero 2D card-flip!)
      this._at(2.08, () => {
        this._setPoseSeamless(game, "sit", -1, 0.072);
      });
      this._at(2.24, () => {
        this._kickSpring(1.45);
        if (window.AudioSvc) AudioSvc.playSfx("CatMeow", 0.56, 1.02);
        this._spawnCozyEmote(254, 126 + c.roomH + 16, "heart", 0.02);
      });
      // Wisp blossoms into a clean outer star halo around the cat
      this._at(2.38, () => {
        if (this.wisp) this.wisp.visible = false;
        if (window.AudioSvc) AudioSvc.playSfx("BoosterWandHit", 0.50, 1.16);
        const warmColors = ["#FFE066", "#FF94AE", "#FFF6D6", "#FFC278"];
        for (let i = 0; i < 8; i++) {
          const ang = -0.15 * Math.PI + (Math.PI * 1.3 * i) / 7;
          const rx0 = 278 + Math.cos(ang) * 96;
          const ry0 = 204 + Math.sin(ang) * 76;
          this.fxList.push({
            kind: "sparkle4",
            rx: rx0,
            ry: ry0,
            vx: Math.cos(ang) * 78,
            vy: Math.sin(ang) * 68 + 26,
            gravity: -65,
            drag: 2.4,
            size: 32 + (i % 2) * 8,
            color: warmColors[i % warmColors.length],
            rot: 0,
            vrot: (i % 2 === 0 ? 1 : -1) * 1.4,
            age: 0,
            life: 0.85,
            delay: i * 0.02,
          });
        }
        this._spawnCozyEmote(322, 126 + c.roomH + 22, "twinkle", 0.04);
      });
      this._at(3.52, () => {
        this._finishWithRoomClear(game, onComplete);
      });
    }

    _evalLv3(t) {
      const c = this.cat;
      const w = this.wisp;
      c.alpha = clamp01((t - 0.04) / 0.14);
      c.trailEmit = false;
      c.airStretch = 0;
      c.crouchSquash = 0;
      c.targetRotDeg = 0;
      c.targetShearX = 0;
      c.turnWidthMul = 1;

      // --- Sun-Wisp trajectory ---
      if (w && w.visible) {
        if (t < 0.72) {
          const u = t / 0.72;
          const e = outCubic(u);
          w.alpha = clamp01(u * 3);
          w.rx = lerp(-310, -68, e);
          w.ry = lerp(245, -84, e) + Math.sin(u * Math.PI * 2.2) * 26;
        } else if (t < 0.84) {
          w.alpha = 1;
          w.rx = -68;
          w.ry = -84 + Math.sin((t - 0.72) * 22) * 4;
        } else if (t < 1.62) {
          const u = inOutSine((t - 0.84) / 0.78);
          const raw = (t - 0.84) / 0.78;
          w.rx = lerp(-68, 278, u);
          w.ry = lerp(-84, 248, u) + Math.sin(raw * Math.PI) * 82;
        } else if (t < 2.38) {
          const u = (t - 1.62) / 0.76;
          const ang = u * Math.PI * 2;
          w.rx = 278 + Math.cos(ang) * 68 * (1 - u * 0.25);
          w.ry = 248 + Math.sin(ang) * 24 + u * 22;
          w.scale = 1 + Math.sin(u * Math.PI) * 0.22;
        }
      }

      // --- Cat pure ballistic trajectory (rug -> coffee table center -> middle yellow sofa seat cushion) ---
      if (t < 0.18) {
        const u = t / 0.18;
        const coil = Math.sin(u * Math.PI);
        c.rx = -335;
        c.ry = -355;
        c.jumpY = 0;
        c.crouchSquash = 0.085 * coil;
        c.targetShearX = -0.05 * coil;
      } else if (t < 0.62) {
        const dur = 0.44;
        const u = (t - 0.18) / dur;
        const j = evalJumpArc(-335, -355, -86, -158, 128, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 0.76) {
        // C1-matched arrival slide onto coffee table center (-86, -158) -> (-78, -152)
        const dur = 0.14;
        const u = (t - 0.62) / dur;
        c.rx = hermite(-86, 140, -78, 0, dur, u);
        c.ry = hermite(-158, 100, -152, 0, dur, u);
        c.jumpY = 0;
        c.targetShearX = 0.05 * softSlideEnv(u);
      } else if (t < 1.06) {
        // Upward playful swat hop on coffee table
        const u = (t - 0.76) / 0.30;
        const sHop = Math.sin(u * Math.PI);
        c.rx = -78 + sHop * 7;
        c.ry = -152;
        c.jumpY = 4 * 34 * u * (1 - u);
        c.targetRotDeg = -sHop * 7.5;
        c.targetShearX = sHop * 0.06;
      } else if (t < 1.22) {
        // Continuous anticipation crouch right out of swat landing -> sofa leap!
        const u = (t - 1.06) / 0.16;
        const coil = Math.sin(u * Math.PI);
        c.rx = -78 - coil * 2.5;
        c.ry = -152;
        c.jumpY = 0;
        c.crouchSquash = 0.09 * coil;
        c.targetShearX = -0.055 * coil;
      } else if (t < 1.78) {
        // Sweeping pure ballistic leap onto middle yellow sofa seat cushion (264, 132)
        const dur = 0.56;
        const u = (t - 1.22) / dur;
        const j = evalJumpArc(-78, -152, 264, 132, 164, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.94) {
        // Cushion settle deep on middle sofa seat cushion (264, 132) -> (278, 126)
        const dur = 0.16;
        const u = (t - 1.78) / dur;
        c.rx = hermite(264, 180, 278, 0, dur, u);
        c.ry = hermite(132, 40, 126, 0, dur, u);
        c.jumpY = 0;
        c.targetShearX = 0.048 * softSlideEnv(u);
      } else if (t < 2.24) {
        // Plush volume-conserving sit-hop on middle sofa seat cushion (full roundness, zero 2D card-flip!)
        const u = (t - 1.94) / 0.30;
        const sh = evalSitHop(u, 28, 1);
        c.rx = 278;
        c.ry = 126;
        c.jumpY = sh.jumpY;
        c.airStretch = sh.airStretch;
        c.turnWidthMul = sh.turnWidthMul;
        c.targetRotDeg = sh.targetRotDeg;
        c.targetShearX = sh.targetShearX;
      } else {
        c.rx = 278;
        c.ry = 126;
        c.jumpY = 0;
      }

      this.haloAlpha = t < 2.14 ? 0 : outCubic((t - 2.14) / 0.55);
    }

    // =========================================================================
    // LEVEL 4: CLASSROOM — Zero-stop C1 musical parkour across 3 desks -> Teacher's Desk
    // =========================================================================
    _setupLv4(game, onComplete) {
      const c = this.cat;
      c.visible = true;
      c.rx = -275;
      c.ry = -545;
      c.roomH = 190;
      c.pose = "crouch";
      c.lookDir = 1;
      c.alpha = 0;

      const desks = [
        { rx: -275, ry: -545, color: "#FFE074" },
        { rx: -22,  ry: -314, color: "#FFC285" },
        { rx: 70,   ry: -74,  color: "#FFA3B8" },
        { rx: 278,  ry: 150,  color: "#A6EED0" },
      ];
      this.deskPads = desks.map((d, idx) => ({
        rx: d.rx,
        ry: d.ry,
        color: d.color,
        alpha: idx === 0 ? 0.75 : 0,
        pulse: idx === 0 ? 0.6 : 0,
        lit: idx === 0,
      }));

      const triggerPad = (idx, pitch) => {
        const pad = this.deskPads[idx];
        if (pad) {
          pad.lit = true;
          pad.alpha = 1;
          pad.pulse = 1;
          this._spawnLandingRipple(pad.rx, pad.ry, 74, pad.color);
          this._spawnSparkleCluster(pad.rx, pad.ry + 24, 5, {
            speed: 88,
            size: 21,
            life: 0.48,
            colors: [pad.color, "#FFF5D6", "#FFE074"],
          });
        }
        if (window.AudioSvc) AudioSvc.playSfx("ComboPraise", 0.48, pitch);
      };

      this._at(0.18, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.46, 1.04);
      });
      // Desk 2 plush rebound (0.16s, solid crouch -> pounce!)
      this._at(0.56, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.80);
        this._emitSoftDust(game, -26, -318, 34);
        triggerPad(1, 1.08);
      });
      this._at(0.72, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.44, 1.02);
      });
      // Desk 3 plush rebound (0.16s!)
      this._at(1.10, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.80);
        this._emitSoftDust(game, 68, -76, 34);
        triggerPad(2, 1.20);
      });
      this._at(1.26, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.30);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.46, 1.07);
      });
      // Teacher's desk arrival -> immediate cushioned crouch pose
      this._at(1.74, () => {
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._kickSpring(1.75);
        this._emitSoftDust(game, 270, 152, 42);
        triggerPad(3, 1.34);
      });
      // Apex of plush sit-hop on Teacher's Desk: silky blend into front-facing sit (zero 2D card-flip!)
      this._at(2.04, () => {
        this._setPoseSeamless(game, "sit", -1, 0.072);
      });
      this._at(2.20, () => {
        this._kickSpring(1.48);
        if (window.AudioSvc) {
          AudioSvc.playSfx("BoosterWandHit", 0.52, 1.08);
          AudioSvc.playSfx("CatMeow", 0.56, 1.02);
        }

        // Crisp pastel rainbow star garland strictly inside the dark-green chalkboard!
        const arcCenters = [
          [215, 455, "#FFE066"],
          [285, 455, "#FF94AE"],
          [365, 425, "#FFF6D6"],
          [445, 380, "#A6EED0"],
          [515, 325, "#FFC278"],
        ];
        arcCenters.forEach(([bx, by, col], i) => {
          this.fxList.push({
            kind: "sparkle4",
            rx: bx,
            ry: by,
            vx: 0,
            vy: 6,
            gravity: 0,
            drag: 0,
            size: 46,
            color: col,
            rot: 0,
            vrot: 0.7,
            age: 0,
            life: 1.35,
            delay: i * 0.06,
            stationaryPulse: true,
          });
          this._spawnSparkleCluster(bx, by, 3, {
            speed: 58,
            size: 22,
            life: 0.72,
            stagger: 0.02,
            upBias: 14,
            colors: [col, "#FFF6D6"],
          });
        });

        this._spawnCozyEmote(244, 150 + c.roomH + 16, "note", 0.02);
      });
      this._at(2.82, () => {
        this._spawnCozyEmote(292, 150 + c.roomH + 18, "heart", 0);
      });
      this._at(3.58, () => {
        this._finishWithRoomClear(game, onComplete);
      });
    }

    _evalLv4(t) {
      const c = this.cat;
      c.alpha = clamp01(t / 0.12);
      c.trailEmit = false;
      c.airStretch = 0;
      c.crouchSquash = 0;
      c.targetRotDeg = 0;
      c.targetShearX = 0;
      c.turnWidthMul = 1;

      if (t < 0.18) {
        const u = t / 0.18;
        const coil = Math.sin(u * Math.PI);
        c.rx = -275;
        c.ry = -545;
        c.jumpY = 0;
        c.crouchSquash = 0.085 * coil;
        c.targetShearX = -0.05 * coil;
      } else if (t < 0.56) {
        // Bound 1: pure ballistic arc Desk 1 (-275, -545) -> Desk 2 center (-26, -318)
        const dur = 0.38;
        const u = (t - 0.18) / dur;
        const j = evalJumpArc(-275, -545, -26, -318, 120, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 0.72) {
        // Desk 2 C1 compression glide (-26, -318) -> (-12, -302) — plush 0.16s rebound!
        const dur = 0.16;
        const u = (t - 0.56) / dur;
        c.rx = hermite(-26, 200, -12, 210, dur, u);
        c.ry = hermite(-318, 200, -302, 280, dur, u);
        c.jumpY = 0;
        c.crouchSquash = 0.08 * Math.sin(u * Math.PI);
        c.targetShearX = 0.055 * Math.sin(u * Math.PI);
      } else if (t < 1.10) {
        // Bound 2: pure ballistic arc Desk 2 (-12, -302) -> Desk 3 center (68, -78)
        const dur = 0.38;
        const u = (t - 0.72) / dur;
        const j = evalJumpArc(-12, -302, 68, -78, 118, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.26) {
        // Desk 3 C1 compression glide (68, -78) -> (80, -54) — plush 0.16s rebound!
        const dur = 0.16;
        const u = (t - 1.10) / dur;
        c.rx = hermite(68, 210, 80, 320, dur, u);
        c.ry = hermite(-78, 280, -54, 340, dur, u);
        c.jumpY = 0;
        c.crouchSquash = 0.08 * Math.sin(u * Math.PI);
        c.targetShearX = 0.055 * Math.sin(u * Math.PI);
      } else if (t < 1.74) {
        // Bound 3: sweeping pure ballistic vault onto Teacher's Desk center (268, 152)
        const dur = 0.48;
        const u = (t - 1.26) / dur;
        const j = evalJumpArc(80, -54, 268, 152, 156, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.90) {
        // C1-matched cushion slide onto exact center of Teacher's Desk (268, 152) -> (278, 150)
        const dur = 0.16;
        const u = (t - 1.74) / dur;
        c.rx = hermite(268, 130, 278, 0, dur, u);
        c.ry = hermite(152, 50, 150, 0, dur, u);
        c.jumpY = 0;
        c.targetShearX = 0.048 * softSlideEnv(u);
      } else if (t < 2.20) {
        // Joyful plush sit-hop on Teacher's Desk (full roundness, zero 2D card-flip!)
        const u = (t - 1.90) / 0.30;
        const sh = evalSitHop(u, 30, 1);
        c.rx = 278;
        c.ry = 150;
        c.jumpY = sh.jumpY;
        c.airStretch = sh.airStretch;
        c.turnWidthMul = sh.turnWidthMul;
        c.targetRotDeg = sh.targetRotDeg;
        c.targetShearX = sh.targetShearX;
      } else {
        c.rx = 278;
        c.ry = 150;
        c.jumpY = 0;
      }

      this.haloAlpha = t < 2.10 ? 0 : outCubic((t - 2.10) / 0.55);
    }

    // =========================================================================
    // LEVEL 5: KITCHEN — Seamless C1 leap-into-ice-glide along cream marble island
    // =========================================================================
    _setupLv5(game, onComplete) {
      const c = this.cat;
      c.visible = true;
      c.rx = -375;
      c.ry = -455;
      c.roomH = 192;
      c.pose = "crouch";
      c.lookDir = 1;
      c.alpha = 0;

      this.gleam = { progress: 0, alpha: 0 };

      this._at(0.18, () => {
        this._setPoseSeamless(game, "pounce", 1, 0);
        this._kickSpring(-1.25);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.44, 1.00);
      });
      // Seamless touchdown on lower-left tabletop -> immediate 4-paw crouch ice-glide along table's true center axis!
      this._at(0.60, () => {
        this._kickSpring(1.70);
        this._setPoseSeamless(game, "crouch", 1, 0);
        this._emitSoftDust(game, -115, -395, 34);
        this._spawnLandingRipple(-115, -395, 66, "#A6EED0");
        if (window.AudioSvc) AudioSvc.playSfx("CatSlide", 0.54, 1.00);
      });
      // Sparkle trail bursts along the long tabletop slide
      for (let k = 0; k < 5; k++) {
        this._at(0.68 + k * 0.12, () => {
          this._spawnSparkleCluster(this.cat.rx - 22, this.cat.ry - 6, 2, {
            speed: 62,
            size: 19,
            life: 0.44,
            upBias: 24,
            colors: ["#FFE074", "#A6EED0", "#FFF5D6"],
          });
        });
      }
      // Smooth brake into playful volume-conserving sit-hop back to exact table center (18, -338)
      this._at(1.36, () => {
        this._setPoseSeamless(game, "play", 1, 0.045);
        this._kickSpring(-1.05);
        this._emitSoftDust(game, 122, -278, 32);
        if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.42, 1.06);
      });
      this._at(1.54, () => {
        this._setPoseSeamless(game, "sit", -1, 0.078);
      });
      this._at(1.74, () => {
        this._kickSpring(1.55);
        if (window.AudioSvc) {
          AudioSvc.playSfx("CatMeow", 0.56, 1.0);
          AudioSvc.playSfx("ProgressMilestone", 0.48, 1.12);
        }
        this._spawnLandingRipple(18, -338, 78, "#FFE074");
        this._spawnSparkleCluster(18, -264, 9, {
          speed: 118,
          size: 25,
          life: 0.72,
          upBias: 38,
          colors: PASTEL_PALETTE,
        });
        this._spawnCozyEmote(-2, -338 + c.roomH + 16, "heart", 0.02);
      });
      this._at(2.64, () => {
        this._spawnCozyEmote(48, -338 + c.roomH + 14, "note", 0);
      });
      this._at(3.52, () => {
        this._finishWithRoomClear(game, onComplete);
      });
    }

    _evalLv5(t) {
      const c = this.cat;
      c.alpha = clamp01(t / 0.12);
      c.trailEmit = false;
      c.airStretch = 0;
      c.crouchSquash = 0;
      c.targetRotDeg = 0;
      c.targetShearX = 0;
      c.turnWidthMul = 1;

      if (this.gleam) {
        if (t < 0.86) {
          const u = t / 0.86;
          this.gleam.progress = inOutSine(u);
          this.gleam.alpha = Math.sin(u * Math.PI) * 0.72;
        } else {
          this.gleam.alpha = 0;
        }
      }

      if (t < 0.18) {
        const u = t / 0.18;
        const coil = Math.sin(u * Math.PI);
        c.rx = -375;
        c.ry = -455;
        c.jumpY = 0;
        c.crouchSquash = 0.085 * coil;
        c.targetShearX = -0.045 * coil;
      } else if (t < 0.60) {
        // Pure ballistic leap from floor (-375, -455) -> table lower-left (-115, -395) — solid pounce!
        const dur = 0.42;
        const u = (t - 0.18) / dur;
        const j = evalJumpArc(-375, -455, -115, -395, 128, 1, u);
        c.rx = j.rx;
        c.ry = j.ry;
        c.jumpY = j.jumpY;
        c.airStretch = j.airStretch;
        c.targetRotDeg = j.targetRotDeg;
        c.trailEmit = true;
      } else if (t < 1.36) {
        // C1-matched ice-smooth 4-paw crouch glide strictly along kitchen table true centerline (-115, -395) -> (122, -278)
        const dur = 0.76;
        const u = (t - 0.60) / dur;
        const slideEnv = softSlideEnv(u);
        c.rx = hermite(-115, 520, 122, 0, dur, u);
        c.ry = hermite(-395, 220, -278, 0, dur, u);
        c.jumpY = 0;
        c.targetRotDeg = -3.8 * slideEnv;
        c.targetShearX = -0.058 * slideEnv;
        c.trailEmit = u < 0.86;
      } else if (t < 1.74) {
        // Celebratory plush sit-hop (122, -278) -> exact table center (18, -338) (full roundness, zero 2D card-flip!)
        const dur = 0.38;
        const u = (t - 1.36) / dur;
        const e = inOutSine(u);
        const sh = evalSitHop(u, 46, 1);
        c.rx = lerp(122, 18, e);
        c.ry = lerp(-278, -338, e);
        c.jumpY = sh.jumpY;
        c.airStretch = sh.airStretch;
        c.turnWidthMul = sh.turnWidthMul;
        c.targetRotDeg = sh.targetRotDeg;
        c.targetShearX = sh.targetShearX;
      } else {
        c.rx = 18;
        c.ry = -338;
        c.jumpY = 0;
      }

      this.haloAlpha = t < 1.68 ? 0 : outCubic((t - 1.68) / 0.55);
    }

    _evalLevel(t) {
      if (this.levelNum === 1) this._evalLv1(t);
      else if (this.levelNum === 2) this._evalLv2(t);
      else if (this.levelNum === 3) this._evalLv3(t);
      else if (this.levelNum === 4) this._evalLv4(t);
      else if (this.levelNum === 5) this._evalLv5(t);
    }

    // =========================================================================
    // UNIFIED FRAME UPDATE (CALLED FROM GAME MAIN LOOP WITH EXACT dt)
    // =========================================================================
    update(game, dt) {
      if (!this.active) return;
      this._updatedThisFrame = true;
      const stepDt = Math.min(0.05, Math.max(0.0005, dt || 0.016));
      this._stepAll(game || this._game, stepDt);
    }

    _stepAll(game, dt) {
      this._clock += dt;
      const t = this._clock;

      // 1. Sunbeam fade-in
      this.sunAlpha = outCubic(t / 0.62);

      // 2. Fire scheduled one-shot SFX & VFX events in deterministic order
      for (let i = 0; i < this._events.length; i++) {
        const ev = this._events[i];
        if (!ev.fired && t >= ev.t) {
          ev.fired = true;
          ev.fn();
          if (!this.active) return;
        }
      }

      // 3. Evaluate continuous level spline kinematics
      this._evalLevel(t);

      const c = this.cat;

      // 4. Advance soft pose crossfade & decay morph scale smoothly
      if (c.poseBlend < 1) {
        c.poseBlend = Math.min(1, c.poseBlend + dt / Math.max(0.03, c.poseBlendDur || 0.11));
        if (c.poseBlend >= 1) {
          c.prevPose = null;
        }
      }
      const morphDecay = Math.exp(-14 * dt);
      c.morphScaleX *= morphDecay;
      c.morphScaleY *= morphDecay;
      c.morphOffsetX = 0;
      c.morphOffsetY = 0;
      if (Math.abs(c.morphScaleX) < 0.0008) c.morphScaleX = 0;
      if (Math.abs(c.morphScaleY) < 0.0008) c.morphScaleY = 0;

      // 5. Velocity-driven damped harmonic oscillator (stiffness=145, damping=19.5 -> plush marshmallow cushion, zero double-bounce jitter)
      const springAcc = -145 * c.springDisp - 19.5 * c.springVel;
      c.springVel += springAcc * dt;
      c.springDisp += c.springVel * dt;
      c.springDisp = Math.max(-0.14, Math.min(0.16, c.springDisp));
      if (Math.abs(c.springDisp) < 0.0004 && Math.abs(c.springVel) < 0.002) {
        c.springDisp = 0;
        c.springVel = 0;
      }

      // 6. Responsive body pitch & foot-anchored shear lean (fast enough to track ballistic arc with zero phase lag!)
      const rotRate = 1 - Math.exp(-24 * dt);
      const shearRate = 1 - Math.exp(-18 * dt);
      c.rotDeg += (c.targetRotDeg - c.rotDeg) * rotRate;
      c.shearX += (c.targetShearX - c.shearX) * shearRate;

      // 7. Tapered silk ribbon trail points
      if (c.visible && (c.trailEmit || c.jumpY > 8)) {
        const liftH = c.roomH * (POSE_META[c.pose] ? POSE_META[c.pose].heightMul : 0.9) * 0.36;
        c.trail.push({ rx: c.rx, ry: c.ry + c.jumpY + liftH, age: 0 });
        if (c.trail.length > 15) c.trail.shift();
      }
      for (let i = c.trail.length - 1; i >= 0; i--) {
        c.trail[i].age += dt;
        if (c.trail[i].age > 0.22) c.trail.splice(i, 1);
      }

      // 8. Natural cat blinking while sitting
      if (c.visible && c.pose === "sit") {
        this._blinkTimer += dt;
        if (!c.blinking && this._blinkTimer >= this._nextBlink) {
          c.blinking = true;
          this._blinkTimer = 0;
        } else if (c.blinking && this._blinkTimer >= 0.13) {
          c.blinking = false;
          this._blinkTimer = 0;
          this._nextBlink = 1.45 + Math.random() * 1.25;
        }
      } else {
        c.blinking = false;
      }

      // 9. Shimmer wave
      if (this.shimmerWave) {
        const sw = this.shimmerWave;
        sw.age += dt;
        if (sw.age >= sw.life) {
          this.shimmerWave = null;
        } else {
          const u = sw.age / sw.life;
          sw.r = lerp(24, sw.maxR, outCubic(u));
          sw.alpha = (1 - u) * 0.34;
        }
      }

      // 10. Floating sunbeam motes
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        m.ry += m.vy * dt;
        if (m.ry > 520) m.ry = -520;
      }

      // 11. Lv3 Sun-Wisp silk ribbon
      if (this.wisp && this.wisp.visible) {
        this.wisp.trail.push({ rx: this.wisp.rx, ry: this.wisp.ry, age: 0 });
        if (this.wisp.trail.length > 16) this.wisp.trail.shift();
        for (let i = this.wisp.trail.length - 1; i >= 0; i--) {
          this.wisp.trail[i].age += dt;
          if (this.wisp.trail[i].age > 0.24) this.wisp.trail.splice(i, 1);
        }
      }

      // 12. Lv4 soft desk pad glow decay
      for (let i = 0; i < this.deskPads.length; i++) {
        const p = this.deskPads[i];
        if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 2.4);
        if (p.lit && p.alpha > 0.22) p.alpha = Math.max(0.22, p.alpha - dt * 0.5);
      }

      // 13. Lv2 translucent dream bubbles
      for (let i = this.dreamOrbs.length - 1; i >= 0; i--) {
        const o = this.dreamOrbs[i];
        o.age += dt;
        if (o.age >= o.life) this.dreamOrbs.splice(i, 1);
      }

      // 14. Gentle rising fairy sparkles from the cat's sunlit cushion ring while settled
      if (this.haloAlpha > 0.25 && c.visible) {
        this._fairyEmitTimer = (this._fairyEmitTimer || 0) + dt;
        if (this._fairyEmitTimer >= 0.16) {
          this._fairyEmitTimer = 0;
          const side = Math.random() < 0.5 ? -1 : 1;
          const ringRx = c.rx + side * (68 + Math.random() * 44);
          const ringRy = c.ry + 8 + Math.random() * 32;
          const warmCols = ["#FFE066", "#FF94AE", "#FFF6D6", "#FFC878"];
          this.fxList.push({
            kind: Math.random() < 0.68 ? "sparkle4" : "petal_dot",
            rx: ringRx,
            ry: ringRy,
            vx: side * (8 + Math.random() * 14),
            vy: 56 + Math.random() * 34,
            gravity: 0,
            drag: 0.4,
            size: 24 + Math.random() * 10,
            color: warmCols[Math.floor(Math.random() * warmCols.length)],
            rot: (Math.random() - 0.5) * 0.4,
            vrot: side * 1.1,
            age: 0,
            life: 0.88,
            delay: 0,
          });
        }
      }

      // 15. Cozy pastel VFX particles & emotes
      for (let i = this.fxList.length - 1; i >= 0; i--) {
        const p = this.fxList[i];
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          this.fxList.splice(i, 1);
          continue;
        }
        if (p.kind === "sparkle4" || p.kind === "petal_dot") {
          p.vy += (p.gravity || 0) * dt;
          if (p.drag > 0) {
            const d = Math.max(0, 1 - p.drag * dt);
            p.vx *= d;
            p.vy *= d;
          }
          p.rx += p.vx * dt;
          p.ry += p.vy * dt;
          p.rot += (p.vrot || 0) * dt;
        }
      }
    }

    // =========================================================================
    // CANVAS RENDER PIPELINE
    // =========================================================================
    renderRoomActors(game, ctx, cx, cy, s) {
      if (!this.active) return;
      if (!this._updatedThisFrame) {
        const now = performance.now();
        const fallbackDt = this._lastRafMs ? Math.min(0.05, Math.max(0.001, (now - this._lastRafMs) / 1000)) : 0.016;
        this._lastRafMs = now;
        this._stepAll(game, fallbackDt);
      }
      this._updatedThisFrame = false;
      this._lastRafMs = performance.now();

      // 1. Soft feathered window sunbeams + clean shimmer + isometric surface ripples
      this._drawRoomSplendorBack(game, ctx, cx, cy, s);

      // 2 & 3. Isometric depth-sort Yarn Ball vs Cat (smaller ry = closer to camera = drawn in front)
      const hasYarn = Boolean(this.yarn && this.yarn.visible);
      const hasCat = Boolean(this.cat.visible && this.cat.alpha > 0.01);
      const yarnInFront = hasYarn && (!hasCat || this.yarn.ry <= this.cat.ry);

      if (hasYarn && !yarnInFront) {
        this._drawYarnBall(game, ctx, cx, cy, s);
      }

      if (hasCat) {
        this._drawTaperedRibbon(ctx, this.cat.trail, cx, cy, s, 18, "rgba(255, 234, 168, 0.30)", "rgba(255, 250, 232, 0.36)");
        if (this.haloAlpha > 0.01) {
          this._drawCatGroundAura(ctx, cx, cy, s);
        }
        this._drawCat(game, ctx, cx, cy, s);
        if (this.haloAlpha > 0.01) {
          this._drawCatOuterSparkles(ctx, cx, cy, s);
        }
      }

      if (hasYarn && yarnInFront) {
        this._drawYarnBall(game, ctx, cx, cy, s);
      }

      // 4. Foreground cozy sparkles, Sun-Wisp, Dream Bubbles & hand-crafted emotes
      this._drawRoomSplendorFront(game, ctx, cx, cy, s);
    }

    // Single-polygon tapered silk ribbon (zero overlapping circular stroke blobs!)
    _drawTaperedRibbon(ctx, pts, cx, cy, s, maxWidthRoom, outerColor, coreColor) {
      if (!pts || pts.length < 3) return;
      const n = pts.length;
      const sx = new Array(n);
      const sy = new Array(n);
      const hw = new Array(n);

      for (let i = 0; i < n; i++) {
        sx[i] = cx + pts[i].rx * s;
        sy[i] = cy - pts[i].ry * s;
        const frac = i / (n - 1);
        const fade = Math.max(0, 1 - pts[i].age / 0.24);
        hw[i] = maxWidthRoom * 0.5 * s * Math.sin(frac * Math.PI * 0.85) * frac * fade;
      }

      const drawStrip = (widthMul, fillStyle) => {
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const i0 = Math.max(0, i - 1);
          const i1 = Math.min(n - 1, i + 1);
          const dx = sx[i1] - sx[i0];
          const dy = sy[i1] - sy[i0];
          const len = Math.max(0.001, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const w = hw[i] * widthMul;
          if (i === 0) ctx.moveTo(sx[i] + nx * w, sy[i] + ny * w);
          else ctx.lineTo(sx[i] + nx * w, sy[i] + ny * w);
        }
        for (let i = n - 1; i >= 0; i--) {
          const i0 = Math.max(0, i - 1);
          const i1 = Math.min(n - 1, i + 1);
          const dx = sx[i1] - sx[i0];
          const dy = sy[i1] - sy[i0];
          const len = Math.max(0.001, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const w = hw[i] * widthMul;
          ctx.lineTo(sx[i] - nx * w, sy[i] - ny * w);
        }
        ctx.closePath();
        ctx.fill();
      };

      ctx.save();
      ctx.globalAlpha = this.cat.alpha;
      drawStrip(1.0, outerColor);
      if (coreColor) drawStrip(0.45, coreColor);
      ctx.restore();
    }

    // Crisp hand-crafted curved 4-point pastel sparkle (outer-stroke BEFORE fill -> 100% vibrant interior!)
    _drawSparkle4Shape(ctx, x, y, radius, rotRad, fillHex, alpha) {
      if (radius <= 0.8 || alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.translate(x, y);
      ctx.rotate(rotRad);

      // Soft warm ambient halo behind sparkle
      const haloR = radius * 1.45;
      const g = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, haloR);
      g.addColorStop(0, "rgba(255, 246, 205, 0.55)");
      g.addColorStop(1, "rgba(255, 224, 150, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Concave 4-point diamond star
      const rOut = radius;
      const rMid = radius * 0.27;
      ctx.beginPath();
      ctx.moveTo(0, -rOut);
      ctx.quadraticCurveTo(rMid, -rMid, rOut, 0);
      ctx.quadraticCurveTo(rMid, rMid, 0, rOut);
      ctx.quadraticCurveTo(-rMid, rMid, -rOut, 0);
      ctx.quadraticCurveTo(-rMid, -rMid, 0, -rOut);
      ctx.closePath();

      ctx.strokeStyle = "rgba(108, 60, 28, 0.58)";
      ctx.lineWidth = Math.max(1.6, radius * 0.22);
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.fillStyle = fillHex;
      ctx.fill();

      // Tiny warm cream center highlight
      ctx.fillStyle = "#FFFDF6";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.1, radius * 0.22), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Hand-painted Cozy Tidy Emote (outer #643920 stroke BEFORE pastel fill so interior stays bright & juicy!)
    _drawCozyEmoteShape(ctx, x, y, sz, kind, alpha, tiltRad) {
      if (sz <= 2 || alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.translate(x, y);
      ctx.rotate(tiltRad || 0);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      if (kind === "heart") {
        const r = sz * 0.48;
        const glow = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.45);
        glow.addColorStop(0, "rgba(255, 196, 212, 0.48)");
        glow.addColorStop(1, "rgba(255, 196, 212, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -r * 0.05, r * 1.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, r * 0.78);
        ctx.bezierCurveTo(-r * 1.24, r * 0.08, -r * 1.10, -r * 0.92, -r * 0.48, -r * 0.92);
        ctx.bezierCurveTo(-r * 0.14, -r * 0.92, 0, -r * 0.60, 0, -r * 0.44);
        ctx.bezierCurveTo(0, -r * 0.60, r * 0.14, -r * 0.92, r * 0.48, -r * 0.92);
        ctx.bezierCurveTo(r * 1.10, -r * 0.92, r * 1.24, r * 0.08, 0, r * 0.78);
        ctx.closePath();

        ctx.strokeStyle = "#643920";
        ctx.lineWidth = Math.max(2.6, sz * 0.15);
        ctx.stroke();

        ctx.fillStyle = "#FF7E9B";
        ctx.fill();

        // Cute cream-pink cheek shine
        ctx.fillStyle = "#FFE4EC";
        ctx.beginPath();
        ctx.ellipse(-r * 0.40, -r * 0.40, r * 0.24, r * 0.14, -0.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === "note") {
        const u = sz * 0.46;
        // Outer brown silhouette stroke first, then golden-butter fill
        ctx.strokeStyle = "#643920";
        ctx.lineWidth = Math.max(3.2, sz * 0.16);
        ctx.beginPath();
        ctx.moveTo(-u * 0.32, u * 0.40);
        ctx.lineTo(-u * 0.22, -u * 0.68);
        ctx.lineTo(u * 0.56, -u * 0.84);
        ctx.lineTo(u * 0.46, u * 0.24);
        ctx.stroke();

        ctx.strokeStyle = "#FFD564";
        ctx.lineWidth = Math.max(1.6, sz * 0.075);
        ctx.stroke();

        const heads = [[-u * 0.48, u * 0.44], [u * 0.30, u * 0.28]];
        for (let i = 0; i < heads.length; i++) {
          ctx.beginPath();
          ctx.ellipse(heads[i][0], heads[i][1], u * 0.35, u * 0.26, -0.32, 0, Math.PI * 2);
          ctx.strokeStyle = "#643920";
          ctx.lineWidth = Math.max(2.6, sz * 0.15);
          ctx.stroke();
          ctx.fillStyle = "#FFD564";
          ctx.fill();
        }
      } else {
        // Paired twin pastel sparkles
        this._drawSparkle4Shape(ctx, -sz * 0.16, sz * 0.06, sz * 0.46, 0, "#FFE066", 1);
        this._drawSparkle4Shape(ctx, sz * 0.34, -sz * 0.28, sz * 0.30, 0.2, "#FF94AE", 1);
      }

      ctx.restore();
    }

    _drawRoomSplendorBack(game, ctx, cx, cy, s) {
      const cfg = SUNBEAM_CFG[this.levelNum];
      if (cfg && this.sunAlpha > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const sway = Math.sin(this._clock * 1.4) * 14;
        const ox = cx + cfg.originRx * s;
        const oy = cy - cfg.originRy * s;

        for (let i = 0; i < cfg.rays.length; i++) {
          const r = cfg.rays[i];
          const tx = cx + (r.tx + sway * (i === 0 ? 1 : -0.65)) * s;
          const ty = cy - r.ty * s;
          const dx = tx - ox;
          const dy = ty - oy;
          const len = Math.max(1, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const hw1 = r.w1 * 0.5 * s;

          // Soft radial-like longitudinal fade so rays blend naturally into room lighting
          const grad = ctx.createLinearGradient(ox, oy, tx, ty);
          const a0 = (cfg.alpha * this.sunAlpha * (0.88 + 0.12 * Math.sin(this._clock * 2.0 + i))).toFixed(3);
          grad.addColorStop(0, `rgba(${cfg.rgb}, ${a0})`);
          grad.addColorStop(0.65, `rgba(${cfg.rgb}, ${( Number(a0) * 0.42 ).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${cfg.rgb}, 0)`);

          // Draw 2 nested soft cones to feather lateral edges smoothly (no hard trapezoid border!)
          for (let pass = 0; pass < 2; pass++) {
            const lat = pass === 0 ? 1.0 : 0.58;
            const hw0 = r.w0 * 0.5 * s * lat;
            const hwEnd = hw1 * lat;
            ctx.globalAlpha = pass === 0 ? 0.55 : 0.65;
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(ox + nx * hw0, oy + ny * hw0);
            ctx.lineTo(ox - nx * hw0, oy - ny * hw0);
            ctx.lineTo(tx - nx * hwEnd, ty - ny * hwEnd);
            ctx.lineTo(tx + nx * hwEnd, ty + ny * hwEnd);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Soft two-layer bokeh dust motes
        for (let i = 0; i < this.motes.length; i++) {
          const m = this.motes[i];
          const mx = cx + (m.rx + Math.sin(this._clock * m.swaySpd + m.phase) * m.swayAmp) * s;
          const my = cy - m.ry * s;
          const mr = m.size * s;
          const ma = this.sunAlpha * m.alpha * (0.65 + 0.35 * Math.sin(this._clock * 2.8 + m.phase));
          ctx.globalAlpha = ma * 0.45;
          ctx.fillStyle = cfg.moteColor;
          ctx.beginPath();
          ctx.arc(mx, my, mr * 1.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = ma;
          ctx.fillStyle = "#FFFBE8";
          ctx.beginPath();
          ctx.arc(mx, my, mr * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Clean-room expanding warm ring
      if (this.shimmerWave) {
        const sw = this.shimmerWave;
        const sx = cx + sw.rx * s;
        const sy = cy - sw.ry * s;
        const sr = Math.max(8, sw.r * s);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = sw.alpha;
        const g = ctx.createRadialGradient(sx, sy, sr * 0.74, sx, sy, sr);
        g.addColorStop(0, "rgba(255, 240, 180, 0)");
        g.addColorStop(0.85, "rgba(255, 234, 152, 0.52)");
        g.addColorStop(1, "rgba(255, 248, 210, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Lv4: Soft isometric musical glow pads (smooth radial cushions instead of harsh wireframe ellipses)
      if (this.deskPads.length > 0) {
        ctx.save();
        for (let i = 0; i < this.deskPads.length; i++) {
          const p = this.deskPads[i];
          if (p.alpha <= 0.02) continue;
          const px = cx + p.rx * s;
          const py = cy - p.ry * s;
          const rx0 = (56 + p.pulse * 24) * s;
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(1, 0.42);
          const g = ctx.createRadialGradient(0, 0, rx0 * 0.1, 0, 0, rx0);
          g.addColorStop(0, "rgba(255, 250, 224, 0.65)");
          g.addColorStop(0.65, "rgba(255, 224, 130, 0.35)");
          g.addColorStop(1, "rgba(255, 224, 130, 0)");
          ctx.globalAlpha = p.alpha * 0.72;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, rx0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // Surface landing ripples (isometric elliptical rings that fade out cleanly)
      for (let i = 0; i < this.fxList.length; i++) {
        const p = this.fxList[i];
        if (p.kind !== "ripple" || p.delay > 0) continue;
        const u = p.age / p.life;
        const r = lerp(p.r0, p.r1, outCubic(u)) * s;
        const al = (1 - u) * 0.58;
        if (al <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = al;
        ctx.translate(cx + p.rx * s, cy - p.ry * s);
        ctx.scale(1, 0.40);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, (1 - u * 0.6) * 4.2 * s);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Lv5: Feathered elliptical shimmer sweep along the kitchen table's true long axis
      if (this.gleam && this.gleam.alpha > 0.01) {
        const u = this.gleam.progress;
        const gx = cx + lerp(-210, 210, u) * s;
        const gy = cy - lerp(-455, -205, u) * s;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = this.gleam.alpha * 0.52;
        ctx.translate(gx, gy);
        ctx.rotate(-0.52);
        ctx.scale(0.42, 1.0);
        const r = 98 * s;
        const g = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        g.addColorStop(0, "rgba(255, 253, 232, 0.92)");
        g.addColorStop(0.55, "rgba(255, 244, 196, 0.42)");
        g.addColorStop(1, "rgba(255, 244, 196, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Warm isometric sunlight cushion + delicate golden beaded halo ring UNDER the cat's paws
    _drawCatGroundAura(ctx, cx, cy, s) {
      const c = this.cat;
      const cfg = SUNBEAM_CFG[this.levelNum] || SUNBEAM_CFG[1];
      const footX = cx + c.rx * s;
      const footY = cy - c.ry * s;
      const pulse = 0.96 + 0.04 * Math.sin(this._clock * 2.8);
      const rx = c.roomH * (c.pose === "sleep" ? 0.72 : 0.62) * s * pulse;

      ctx.save();
      ctx.translate(footX, footY - 2 * s);
      ctx.scale(1, 0.38);

      // Soft warm radial sunlight pool
      ctx.globalAlpha = this.haloAlpha * 0.44 * c.alpha;
      const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
      g.addColorStop(0, "rgba(255, 250, 224, 0.92)");
      g.addColorStop(0.55, `rgba(${cfg.auraRgb}, 0.48)`);
      g.addColorStop(1, `rgba(${cfg.auraRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();

      // Delicate warm cream-gold isometric halo ring + 6 orbiting light pearls
      const ringR = rx * 0.78;
      ctx.globalAlpha = this.haloAlpha * 0.52 * c.alpha;
      ctx.strokeStyle = "#FFF5CC";
      ctx.lineWidth = Math.max(1.5, 2.8 * s);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#FFFDF0";
      for (let i = 0; i < 6; i++) {
        const ang = this._clock * 0.85 + (i * Math.PI) / 3;
        const bx = Math.cos(ang) * ringR;
        const by = Math.sin(ang) * ringR;
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(2, 4.2 * s), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // Gentle breathing 4-point sparkles framed around the cat's outer silhouette (strictly outside face area!)
    _drawCatOuterSparkles(ctx, cx, cy, s) {
      const c = this.cat;
      const hMul = (POSE_META[c.pose] || POSE_META.sit).heightMul;
      const effH = c.roomH * hMul;
      for (let i = 0; i < this.auraSparkles.length; i++) {
        const sp = this.auraSparkles[i];
        const wave = 0.5 + 0.5 * Math.sin(this._clock * 3.4 + sp.phase);
        const sc = 0.55 + 0.45 * wave;
        const driftY = Math.sin(this._clock * 2.1 + sp.phase) * 8;
        const sx = cx + (c.rx + sp.ox) * s;
        const sy = cy - (c.ry + c.jumpY + effH * sp.oy + driftY) * s;
        const r = sp.size * 0.5 * sc * this.haloAlpha * s;
        const al = this.haloAlpha * (0.45 + 0.50 * wave) * c.alpha;
        this._drawSparkle4Shape(ctx, sx, sy, r, Math.sin(this._clock * 1.5 + i) * 0.18, sp.color, al);
      }
    }

    _drawFloorShadow(ctx, x, y, rx, ry, alpha) {
      if (alpha <= 0.005 || rx <= 1 || ry <= 1) return;
      ctx.save();
      ctx.fillStyle = `rgba(96, 50, 24, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawYarnBall(game, ctx, cx, cy, s) {
      const y = this.yarn;
      const im = this._img(game, "art/story/yarn_ball.png");
      if (!im || !im.naturalWidth) return;

      const sx = cx + y.rx * s;
      const sy = cy - y.ry * s;
      const sz = y.roomSize * s;
      const jumpRatio = Math.max(0.45, 1 - y.jumpY / 140);
      this._drawFloorShadow(ctx, sx, sy - 2 * s, sz * 0.44 * jumpRatio, sz * 0.16 * jumpRatio, 0.22 * y.alpha * jumpRatio);

      ctx.save();
      ctx.globalAlpha = y.alpha;
      ctx.translate(sx, sy - sz * 0.46 - y.jumpY * s);
      ctx.rotate((y.rotDeg * Math.PI) / 180);
      ctx.scale(y.scaleX, y.scaleY);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }

    _resolvePoseImage(game, pose, blinking) {
      let path = "art/story/cat_sit.png";
      if (pose === "crouch") path = "art/story/cat_crouch.png";
      else if (pose === "pounce") path = "art/story/cat_pounce.png";
      else if (pose === "fall") path = "art/story/cat_fall.png";
      else if (pose === "play") path = "art/story/cat_play.png";
      else if (pose === "sleep") path = "art/story/cat_sleep.png";
      else path = blinking ? "art/story/cat_sit_blink.png" : "art/story/cat_sit.png";
      return this._img(game, path) || this._img(game, "art/story/cat_sit.png");
    }

    _drawCat(game, ctx, cx, cy, s) {
      const c = this.cat;
      const im = this._resolvePoseImage(game, c.pose, c.blinking);
      if (!im || !im.naturalWidth) return;

      const meta = POSE_META[c.pose] || POSE_META.sit;
      const footX = cx + c.rx * s;
      const footY = cy - c.ry * s;
      const jumpPx = c.jumpY * s;

      // Ground contact shadow scaled to actual volume-matched body width
      const jumpRatio = Math.max(0.36, 1 - c.jumpY / 195);
      const baseShadowW = c.roomH * (c.pose === "sleep" ? 0.48 : 0.41) * s * jumpRatio;
      const baseShadowH = baseShadowW * 0.32;
      this._drawFloorShadow(ctx, footX, footY - 2 * s, baseShadowW, baseShadowH, 0.23 * c.alpha * jumpRatio);

      // Cozy micro-life idle breathing & gentle head-tilt sway when settled (smoothly faded in by haloAlpha)
      let breathX = 1;
      let breathY = 1;
      let idleShear = 0;
      if (c.pose === "sit" && c.jumpY < 1 && this.haloAlpha > 0.02) {
        const b = Math.sin(this._clock * 2.8) * this.haloAlpha;
        breathX = 1 - b * 0.014;
        breathY = 1 + b * 0.020;
        idleShear = Math.sin(this._clock * 1.75) * 0.028 * this.haloAlpha;
      } else if (c.pose === "sleep") {
        const sleepEnv = clamp01(c.poseBlend);
        const b = Math.sin(this._clock * 2.0) * sleepEnv;
        breathX = 1 + b * 0.022;
        breathY = 1 - b * 0.018;
      }

      // Combine analytic anticipation squash + physics spring + mid-air stretch + gentle morph + C1 3D turn tuck
      const totalSquash = c.crouchSquash + c.springDisp;
      const sq = totalSquash - c.airStretch * 0.55;
      const st = -totalSquash * 0.84 + c.airStretch;
      const scaleX = Math.max(0.14, (1 + sq + c.morphScaleX) * breathX * c.turnWidthMul * c.popScale);
      const scaleY = Math.max(0.62, (1 + st + c.morphScaleY) * breathY * c.popScale);
      const totalShear = c.shearX + idleShear;
      const baseAlpha = clamp01(c.alpha);

      const drawPoseLayer = (poseName, dirVal, layerAlpha, blinking) => {
        if (layerAlpha <= 0.01) return;
        const pim = this._resolvePoseImage(game, poseName, blinking);
        if (!pim || !pim.naturalWidth) return;
        const pmeta = POSE_META[poseName] || POSE_META.sit;
        const pdh = c.roomH * pmeta.heightMul * s;
        const pdw = pdh * (pim.naturalWidth / Math.max(1, pim.naturalHeight));
        const pflip = dirVal * pmeta.nativeDir >= 0 ? 1 : -1;
        const pAnchorX = (0.5 - pmeta.pivotX) * pdw;
        const pOffsetY = (pmeta.offsetY || 0) * pdh;

        // Blend rotation pivot smoothly from planted paws (ground) to center of mass (mid-air) for weightless arcs!
        const airPivotY = -pdh * 0.45 * clamp01(c.jumpY / 26);

        ctx.save();
        ctx.globalAlpha = baseAlpha * layerAlpha;
        ctx.translate(footX, footY - jumpPx);
        if (Math.abs(totalShear) > 0.001) {
          ctx.transform(1, 0, -totalShear, 1, 0, 0);
        }
        if (Math.abs(c.rotDeg) > 0.02) {
          ctx.translate(0, airPivotY);
          ctx.rotate((c.rotDeg * Math.PI) / 180);
          ctx.translate(0, -airPivotY);
        }
        ctx.scale(pflip * scaleX, scaleY);
        ctx.drawImage(pim, -pdw * 0.5 + pAnchorX, -pdh + pOffsetY, pdw, pdh);
        ctx.restore();
      };

      // Foot-grounded soft crossfade: blends outgoing & incoming poses smoothly so sprite swaps feel fluid
      if (c.prevPose && c.poseBlend < 1) {
        const blendT = smoothstep(c.poseBlend);
        // Slightly boosted dual-curve (sum > 1 at midpoint) prevents mid-transition transparency dip!
        const prevA = Math.pow(1 - blendT, 0.78);
        const curA = Math.pow(blendT, 0.78);
        drawPoseLayer(c.prevPose, c.prevLookDir, prevA, false);
        drawPoseLayer(c.pose, c.lookDir, curA, c.blinking);
      } else {
        drawPoseLayer(c.pose, c.lookDir, 1, c.blinking);
      }
    }

    _drawRoomSplendorFront(game, ctx, cx, cy, s) {
      // 1. Lv3 Dancing Sun-Wisp (warm golden honey jewel + tapered silk ribbon, zero white blobs!)
      if (this.wisp && this.wisp.visible && this.wisp.alpha > 0.01) {
        const w = this.wisp;
        this._drawTaperedRibbon(ctx, w.trail, cx, cy, s, 16, "rgba(255, 214, 102, 0.48)", "rgba(255, 250, 224, 0.72)");

        const wx = cx + w.rx * s;
        const wy = cy - w.ry * s;
        const pulse = (0.92 + 0.12 * Math.sin(this._clock * 9.5)) * w.scale;
        const r = 22 * pulse * s;

        ctx.save();
        ctx.globalAlpha = w.alpha;
        const g = ctx.createRadialGradient(wx, wy, r * 0.1, wx, wy, r * 1.9);
        g.addColorStop(0, "rgba(255, 248, 212, 0.92)");
        g.addColorStop(0.45, "rgba(255, 216, 102, 0.55)");
        g.addColorStop(1, "rgba(255, 196, 82, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        this._drawSparkle4Shape(ctx, wx, wy, r * 0.95, this._clock * 2.4, "#FFE074", w.alpha);
      }

      // 2. Lv2 Translucent Peach-Gold Dream Bubbles (glassy warm bubble + tiny inner star)
      if (this.dreamOrbs.length > 0) {
        for (let i = 0; i < this.dreamOrbs.length; i++) {
          const o = this.dreamOrbs[i];
          const u = o.age / o.life;
          const al = (u < 0.20 ? u / 0.20 : u > 0.74 ? (1 - u) / 0.26 : 1) * 0.78;
          if (al <= 0.01) continue;
          const ox = cx + (o.rx + Math.sin(u * Math.PI * 2 + o.phase) * 20 + u * 24) * s;
          const oy = cy - (o.ry + u * 145) * s;
          const r = o.size * (0.65 + u * 0.45) * 0.5 * s;

          ctx.save();
          ctx.globalAlpha = al;
          const g = ctx.createRadialGradient(ox - r * 0.28, oy - r * 0.28, r * 0.1, ox, oy, r);
          g.addColorStop(0, "rgba(255, 253, 245, 0.75)");
          g.addColorStop(0.65, o.tint === "#FFB8CB" ? "rgba(255, 184, 203, 0.34)" : "rgba(255, 216, 172, 0.36)");
          g.addColorStop(1, "rgba(255, 198, 165, 0.62)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(255, 248, 232, 0.78)";
          ctx.lineWidth = Math.max(1, r * 0.12);
          ctx.stroke();

          // Tiny specular droplet on bubble rim
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.ellipse(ox - r * 0.36, oy - r * 0.36, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          this._drawSparkle4Shape(ctx, ox + r * 0.12, oy + r * 0.08, r * 0.36, u * 1.6, "#FFE074", al * 0.85);
        }
      }

      // 3. Cozy 4-point sparkles, pastel petal dots & hand-painted Tidy emotes
      for (let i = 0; i < this.fxList.length; i++) {
        const p = this.fxList[i];
        if (p.delay > 0 || p.kind === "ripple") continue;
        const u = p.age / p.life;
        const px = cx + p.rx * s;
        const py = cy - p.ry * s;

        if (p.kind === "sparkle4") {
          let sc, al;
          if (p.stationaryPulse) {
            sc = u < 0.28 ? outBack(u / 0.28, 1.55) : Math.max(0, 1 - (u - 0.28) / 0.72 * 0.55);
            al = u < 0.18 ? u / 0.18 : u > 0.68 ? (1 - u) / 0.32 : 1;
          } else {
            sc = u < 0.22 ? outBack(u / 0.22, 1.45) : Math.max(0, 1 - (u - 0.22) / 0.78);
            al = u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.15) / 0.85);
          }
          const r = p.size * 0.5 * sc * s;
          // Subtle pre-tinted soft star glow from built-in texture + crisp vector 4-point core
          const tinted = this._getTintedSprite(game, "art/vfx/star_twinkle.png", p.color);
          if (tinted && r > 2) {
            ctx.save();
            ctx.globalAlpha = clamp01(al * 0.42);
            ctx.drawImage(tinted, px - r * 1.6, py - r * 1.6, r * 3.2, r * 3.2);
            ctx.restore();
          }
          this._drawSparkle4Shape(ctx, px, py, r, p.rot, p.color, al);
        } else if (p.kind === "petal_dot") {
          const al = u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.15) / 0.85);
          const r = Math.max(1.2, p.size * 0.24 * (1 - u * 0.55) * s);
          ctx.save();
          ctx.globalAlpha = clamp01(al * 0.9);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(138, 82, 38, 0.32)";
          ctx.lineWidth = Math.max(0.8, 1.2 * s);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === "emote") {
          let sc = 1;
          let al = 1;
          if (u < 0.24) sc = outBack(u / 0.24, 1.75);
          else if (u > 0.74) {
            const k = (u - 0.74) / 0.26;
            sc = 1 - k * 0.22;
            al = 1 - k;
          }
          const ex = cx + (p.baseRx + Math.sin(p.age * 5.4 + p.phase) * p.swayRoom) * s;
          const ey = cy - (p.baseRy + outCubic(u) * p.riseRoom) * s;
          const tilt = Math.sin(p.age * 4.8 + p.phase) * 0.11;
          this._drawCozyEmoteShape(ctx, ex, ey, p.size * sc * s, p.emoteKind, al, tilt);
        }
      }
    }
  }

  window.CatEndings = new CatEndingsDirector();
})();
