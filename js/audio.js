// Studio Web Audio API Engine for Tidy Room (48kHz Polyphonic Mixer + Brickwall Anti-Clipping Limiter)
// Supports both HTTP/HTTPS direct file loading and 1-click file:// base64 AudioBuffer decoding with zero crackling.
(function () {
  "use strict";

  // 1:1 mapping to original Tiny Room studio AudioClip assets (+ cat/truck cutscene foley)
  const SFX_ALIASES = {
    // Core tidying gameplay (exact match to Unity AudioAssets.asset)
    ItemTapBasket: "ShooterClickSFX",
    ItemLandBasket: "PixelHitSFX",
    ItemTapTray: "ShooterClickSFX",
    ItemLandTray: "PixelHitSFX",
    TrayPullToBasket: "ObstacleCapeRemoveSFX",
    TrayPullBasket: "ObstacleCapeRemoveSFX",
    BasketComplete: "RewardClaimSFX",
    BasketAppear: "ObstacleLayeredCarpetAppear1SFX",
    BasketLidShut: "ObstacleShrinkSFX",
    BasketLeave: "ObstacleShrinkSFX",
    BasketTap: "ButtonClickSFX",
    TapMiss: "ShooterMisclickSFX",
    Deny: "ShooterMisclickSFX",
    TrayDanger: "ShooterMisclickSFX",
    TimerTick: "ButtonClickSFX",

    // Combos & milestones (studio clips)
    ComboPraise: "CoinAppearSFX",
    OnFire: "BoosterWandHitSFX",
    ProgressMilestone: "CoinHitSFX",

    // Three boosters (original studio wand / shimmer clips)
    MagnifierStart: "BoosterWandStartSFX",
    MagnifierReveal: "LevelEndRewardsScreenShimmerSFX",
    BoosterWandStart: "BoosterWandStartSFX",
    BoosterWandSwoosh: "BoosterWandSwooshSFX",
    BoosterWandHit: "BoosterWandHitSFX",
    MagicHandArm: "BoosterWandStartSFX",
    MagicHandPick: "BoosterWandHitSFX",

    // Tactile UI & economy
    ButtonClick: "ButtonClickSFX",
    UiOpen: "ObstacleCapeRemoveSFX",
    UiClose: "ObstacleShrinkSFX",
    UiToggle: "ShooterClickSFX",
    ChatBubble: "PixelHitSFX",
    SlotUnlock: "ObstacleKeyUnlockSFX",
    RewardClaim: "RewardClaimSFX",
    CoinAppear: "CoinAppearSFX",
    CoinHit: "CoinHitSFX",

    // Win / Fail / Lose stingers (original studio masters)
    LevelWin: "LevelWinSFX",
    LevelFail: "LevelFailSFX",
    LevelLose: "LevelLoseSFX",
    LevelEndRewardsScreenMain: "LevelEndRewardsScreenMainSFX",
    LevelEndRewardsScreenShimmer: "LevelEndRewardsScreenShimmerSFX",
    TruckEngineLoop: "TruckEngineLoopSFX",
    TruckRev: "TruckRevSFX",

    // Story & Cat Endings foley
    DialogTick: "PixelHitSFX",
    StoryDropBook: "ObstacleLayeredCarpetAppear1SFX",
    StoryDropSoft: "ObstacleCapeRemoveSFX",
    StoryDropCup: "PixelHitSFX",
    CatMeow: "CatMeowSFX",
    CatPurr: "CatPurrSFX",
    CatHop: "CatHopSFX",
    CatSwat: "CatSwatSFX",
    CatSlide: "CatSlideSFX",

    // Direct studio clip names
    PixelHitSFX: "PixelHitSFX",
    ShooterClickSFX: "ShooterClickSFX",
    ShooterMisclickSFX: "ShooterMisclickSFX",
    ObstacleShrinkSFX: "ObstacleShrinkSFX",
    ObstacleKeyUnlockSFX: "ObstacleKeyUnlockSFX",
    ObstacleCapeRemoveSFX: "ObstacleCapeRemoveSFX",
    ObstacleLayeredCarpetAppear1SFX: "ObstacleLayeredCarpetAppear1SFX",
  };

  // Per-cue minimum retrigger interval (ms) to prevent sub-frame phase combing / harshness
  const MIN_GAP_MS = {
    PixelHitSFX: 45,
    ShooterClickSFX: 45,
    ShooterMisclickSFX: 80,
    CoinAppearSFX: 25,
    CoinHitSFX: 25,
    ButtonClickSFX: 45,
    LevelWinSFX: 800,
    LevelLoseSFX: 500,
    LevelFailSFX: 500,
    LevelEndRewardsScreenMainSFX: 500,
  };

  // Stingers that gently duck background music so melody & fanfare never clash
  const DUCK_CUES = {
    LevelWinSFX: [0.22, 2.5],
    LevelLoseSFX: [0.20, 2.5],
    LevelFailSFX: [0.20, 2.0],
    LevelEndRewardsScreenMainSFX: [0.25, 2.2],
    BoosterWandHitSFX: [0.55, 1.0],
    RewardClaimSFX: [0.58, 1.0],
    ObstacleKeyUnlockSFX: [0.62, 0.8],
  };

  const storeGet = (k) => (window.TidyStorage ? window.TidyStorage.get(k) : null);
  const storeSet = (k, v) => {
    if (window.TidyStorage) window.TidyStorage.set(k, v);
  };

  function b64ToArrayBuffer(b64) {
    if (!b64) return new ArrayBuffer(0);
    const commaIdx = b64.indexOf(",");
    const pure = commaIdx >= 0 ? b64.slice(commaIdx + 1) : b64;
    const bin = window.atob(pure);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  class AudioService {
    constructor() {
      this.musicEnabled = storeGet("TR_MUSIC") !== "0";
      this.sfxEnabled = storeGet("TR_SFX") !== "0";
      this.vibrationEnabled = storeGet("TR_VIB") !== "0";

      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.sfxGain = null;
      this.musicGain = null;

      this.buffers = {};       // key -> AudioBuffer
      this._loadingKeys = {};  // key -> Promise<AudioBuffer|null>
      this.sfxSources = {};    // key -> url string
      this._lastPlayMs = {};   // key -> performance.now()
      this._activeCount = {};  // key -> number of live voices

      // Gapless WebAudio BGM state + HTMLAudio fallback for file:// streaming
      this.musicUrl = "";
      this.musicBuffer = null;
      this.musicNode = null;
      this.musicHtml = null;
      this.baseMusicVol = 0.38;
      this._duckRevertTimer = null;

      this.unlocked = false;
      this._wantMusic = false;
      this._isFileProto = typeof location !== "undefined" && location.protocol === "file:";
    }

    _ensureContext() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        // Use "playback" latencyHint on desktop/Windows to prevent tiny-buffer xrun crackling during 60fps Canvas rendering
        this.ctx = new AC({ latencyHint: "playback" });
      } catch (_) {
        try {
          this.ctx = new AC();
        } catch (__) {
          return null;
        }
      }

      // Smooth transparent soft-knee limiter (avoids harsh fast-attack harmonic distortion while preventing >0dBFS clipping)
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -4.0;
      comp.knee.value = 12.0;
      comp.ratio.value = 5.0;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      const master = this.ctx.createGain();
      master.gain.value = 0.85;

      const sfxBus = this.ctx.createGain();
      sfxBus.gain.value = this.sfxEnabled ? 1.0 : 0.0;

      const bgmBus = this.ctx.createGain();
      bgmBus.gain.value = this.musicEnabled ? this.baseMusicVol : 0.0;

      sfxBus.connect(comp);
      bgmBus.connect(comp);
      comp.connect(master);
      master.connect(this.ctx.destination);

      this.compressor = comp;
      this.masterGain = master;
      this.sfxGain = sfxBus;
      this.musicGain = bgmBus;
      return this.ctx;
    }

    init(artCfg) {
      this.cfg = artCfg || window.TIDY_ART || {};
      const bust = (u) => (!u || this._isFileProto ? u : u + (u.indexOf("?") >= 0 ? "&" : "?") + "v=9");
      this.musicUrl = bust(this.cfg.music || "");
      const sfxMap = this.cfg.sfx || {};

      Object.keys(sfxMap).forEach((key) => {
        this.sfxSources[key] = bust(sfxMap[key]);
      });

      this._ensureContext();
      this._preloadAllSfx();
      this._prepareMusic();

      const unlock = () => {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        if (!this.unlocked) {
          this.unlocked = true;
        }
        if (this._wantMusic && this.musicEnabled) {
          this._startMusicPlayback();
        }
      };

      const evts = ["pointerdown", "pointerup", "touchstart", "click", "keydown"];
      for (let i = 0; i < evts.length; i++) {
        window.addEventListener(evts[i], unlock, { passive: true });
      }
    }

    _decodeBuffer(arrayBuf) {
      if (!this.ctx || !arrayBuf) return Promise.resolve(null);
      return new Promise((resolve) => {
        try {
          const p = this.ctx.decodeAudioData(
            arrayBuf,
            (decoded) => resolve(decoded),
            () => resolve(null)
          );
          if (p && typeof p.catch === "function") p.catch(() => resolve(null));
        } catch (_) {
          resolve(null);
        }
      });
    }

    _loadSingleSfx(key) {
      if (this.buffers[key]) return Promise.resolve(this.buffers[key]);
      if (this._loadingKeys[key]) return this._loadingKeys[key];

      const canonical = SFX_ALIASES[key] || key;
      if (canonical !== key && this.buffers[canonical]) {
        this.buffers[key] = this.buffers[canonical];
        return Promise.resolve(this.buffers[key]);
      }

      const b64Map = window.TIDY_AUDIO_B64 || window.AUDIO_DATA || {};
      const srcUrl = this.sfxSources[key] || this.sfxSources[canonical];

      const finish = (buf) => {
        if (buf) {
          this.buffers[key] = buf;
          if (canonical) this.buffers[canonical] = buf;
        }
        return buf;
      };

      // On file:// use embedded base64 directly (avoids CORS error); on http(s) fetch art/audio/sfx/*.ogg first with base64 fallback
      if (this._isFileProto && (b64Map[key] || b64Map[canonical])) {
        const raw = b64ToArrayBuffer(b64Map[key] || b64Map[canonical]);
        this._loadingKeys[key] = this._decodeBuffer(raw).then(finish);
        return this._loadingKeys[key];
      }

      if (srcUrl && !this._isFileProto) {
        this._loadingKeys[key] = fetch(srcUrl)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((ab) => this._decodeBuffer(ab))
          .catch(() => {
            const b64 = b64Map[key] || b64Map[canonical];
            return b64 ? this._decodeBuffer(b64ToArrayBuffer(b64)) : null;
          })
          .then(finish);
        return this._loadingKeys[key];
      }

      const b64 = b64Map[key] || b64Map[canonical];
      if (b64) {
        this._loadingKeys[key] = this._decodeBuffer(b64ToArrayBuffer(b64)).then(finish);
        return this._loadingKeys[key];
      }
      return Promise.resolve(null);
    }

    _preloadAllSfx() {
      const keys = Object.keys(this.sfxSources);
      for (let i = 0; i < keys.length; i++) {
        this._loadSingleSfx(keys[i]);
      }
      const b64Keys = Object.keys(window.TIDY_AUDIO_B64 || window.AUDIO_DATA || {});
      for (let i = 0; i < b64Keys.length; i++) {
        if (!this.buffers[b64Keys[i]] && !this._loadingKeys[b64Keys[i]]) {
          this._loadSingleSfx(b64Keys[i]);
        }
      }
    }

    _prepareMusic() {
      if (!this.musicUrl) return;
      if (!this._isFileProto && this.ctx) {
        fetch(this.musicUrl)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
          .then((ab) => this._decodeBuffer(ab))
          .then((buf) => {
            if (!buf) return;
            this.musicBuffer = buf;
            if (this._wantMusic && this.musicEnabled) {
              this._startMusicPlayback();
            }
          })
          .catch(() => {
            this._ensureHtmlMusic();
          });
      } else {
        this._ensureHtmlMusic();
      }
    }

    _ensureHtmlMusic() {
      if (this.musicHtml || !this.musicUrl) return;
      const a = new Audio(this.musicUrl);
      a.loop = true;
      a.preload = "auto";
      a.volume = this.musicEnabled ? this.baseMusicVol : 0;
      this.musicHtml = a;
    }

    resolveSfxKey(name) {
      if (!name) return null;
      if (SFX_ALIASES[name]) return SFX_ALIASES[name];
      if (this.buffers[name] || this.sfxSources[name]) return name;
      const withSuffix = name.endsWith("SFX") ? name : name + "SFX";
      if (this.buffers[withSuffix] || this.sfxSources[withSuffix]) return withSuffix;
      const lower = name.toLowerCase();
      const keys = Object.keys(this.sfxSources);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase().includes(lower)) return keys[i];
      }
      return null;
    }

    playSfx(name, volume = 0.8, pitch = 1.0) {
      if (!this.sfxEnabled) return;
      const key = this.resolveSfxKey(name);
      if (!key) return;

      const ctx = this._ensureContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const nowMs = performance.now();
      const minGap = MIN_GAP_MS[key] !== undefined ? MIN_GAP_MS[key] : 16;
      if (this._lastPlayMs[key] && nowMs - this._lastPlayMs[key] < minGap) {
        return;
      }
      this._lastPlayMs[key] = nowMs;

      const triggerBuffer = (buf) => {
        if (!buf || !this.sfxEnabled) return;
        const active = this._activeCount[key] || 0;
        if (active >= 6) return; // Cap runaway stacking on a single SFX

        // Gentle polyphonic cascade scaling (1 / sqrt(n)) keeps 10x coin bursts lush & unclipped
        const polyScale = active >= 2 ? 1.0 / Math.sqrt(active * 0.85) : 1.0;
        const gainVal = Math.max(0, Math.min(1.0, volume * polyScale));
        const rate = Math.max(0.5, Math.min(2.0, pitch || 1.0));

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;

        const g = ctx.createGain();
        const now = ctx.currentTime;
        // 3ms anti-click micro ramp prevents digital step pop when voices overlap
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(Math.max(0.0001, gainVal), now + 0.003);

        src.connect(g);
        g.connect(this.sfxGain);

        this._activeCount[key] = active + 1;
        src.onended = () => {
          this._activeCount[key] = Math.max(0, (this._activeCount[key] || 1) - 1);
          try {
            src.disconnect();
            g.disconnect();
          } catch (_) {}
        };

        try {
          src.start(0);
        } catch (_) {
          this._activeCount[key] = Math.max(0, (this._activeCount[key] || 1) - 1);
        }

        if (DUCK_CUES[key]) {
          this._duckMusic(DUCK_CUES[key][0], DUCK_CUES[key][1]);
        }
      };

      const readyBuf = this.buffers[key];
      if (readyBuf) {
        triggerBuffer(readyBuf);
      } else {
        this._loadSingleSfx(key).then(triggerBuffer);
      }
    }

    // Clean, warm studio foley for the Lose screen clothes-pile drop (zero harshness, zero clipping)
    playLoseDropSfx(phase = "impact") {
      if (!this.sfxEnabled) return;
      const ctx = this._ensureContext();
      if (!ctx || !this.sfxGain) return;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});

      const now = ctx.currentTime + 0.005;

      if (phase === "fall") {
        // Gentle downward air/cloth whoosh (240ms, soft lowpass sweep 850Hz -> 240Hz)
        const dur = 0.24;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        let lpState = 0;
        for (let i = 0; i < len; i++) {
          const u = i / len;
          const env = Math.sin(u * Math.PI);
          lpState = lpState * 0.86 + (Math.random() * 2 - 1) * 0.14;
          ch[i] = lpState * env;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = "bandpass";
        filt.Q.setValueAtTime(1.1, now);
        filt.frequency.setValueAtTime(820, now);
        filt.frequency.exponentialRampToValueAtTime(240, now + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(filt);
        filt.connect(g);
        g.connect(this.sfxGain);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); g.disconnect(); } catch (_) {}
        };
        src.start(now);
        return;
      }

      if (phase === "impact") {
        // 1) Warm damped low thud (145Hz -> 48Hz) — soft floor weight without any click or mud
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.13);

        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(0.32, now + 0.008);
        og.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

        osc.connect(og);
        og.connect(this.sfxGain);
        osc.onended = () => {
          try { osc.disconnect(); og.disconnect(); } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + 0.19);

        // 2) Soft cloth puff layer (150ms low-mid filtered cushion)
        const dur = 0.15;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        let lpState = 0;
        for (let i = 0; i < len; i++) {
          const u = i / len;
          const env = Math.pow(1 - u, 2.2) * Math.min(1, u * 18);
          lpState = lpState * 0.80 + (Math.random() * 2 - 1) * 0.20;
          ch[i] = lpState * env;
        }
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = buf;

        const nf = ctx.createBiquadFilter();
        nf.type = "lowpass";
        nf.frequency.setValueAtTime(620, now);
        nf.frequency.exponentialRampToValueAtTime(220, now + dur);

        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.34, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        nSrc.connect(nf);
        nf.connect(ng);
        ng.connect(this.sfxGain);
        nSrc.onended = () => {
          try { nSrc.disconnect(); nf.disconnect(); ng.disconnect(); } catch (_) {}
        };
        nSrc.start(now);
        return;
      }

      if (phase === "meow") {
        // Gentle, warm sad cat meow with smooth fade-in/out & gentle lowpass (removes tail click)
        const playBuf = (buf) => {
          if (!buf || !this.sfxEnabled || !this.ctx || !this.sfxGain) return;
          const t0 = this.ctx.currentTime + 0.005;
          const rate = 0.94;
          const playDur = buf.duration / rate;

          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = rate;

          const lp = this.ctx.createBiquadFilter();
          lp.type = "lowpass";
          lp.frequency.setValueAtTime(2600, t0);
          lp.Q.setValueAtTime(0.5, t0);

          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.26, t0 + 0.04);
          g.gain.setValueAtTime(0.26, Math.max(t0 + 0.05, t0 + playDur - 0.14));
          g.gain.linearRampToValueAtTime(0.0001, t0 + playDur);

          src.connect(lp);
          lp.connect(g);
          g.connect(this.sfxGain);
          src.onended = () => {
            try { src.disconnect(); lp.disconnect(); g.disconnect(); } catch (_) {}
          };
          src.start(t0);
        };
        const ready = this.buffers["CatMeowSFX"];
        if (ready) playBuf(ready);
        else this._loadSingleSfx("CatMeowSFX").then(playBuf);
      }
    }

    _duckMusic(factor, durationSec) {
      if (!this.musicEnabled || !this._wantMusic) return;
      const targetVol = this.baseMusicVol * factor;
      if (this.ctx && this.musicGain) {
        const t = this.ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(t);
        this.musicGain.gain.setTargetAtTime(targetVol, t, 0.04);
      }
      if (this.musicHtml) {
        this.musicHtml.volume = targetVol;
      }
      if (this._duckRevertTimer) clearTimeout(this._duckRevertTimer);
      this._duckRevertTimer = setTimeout(() => {
        if (!this.musicEnabled || !this._wantMusic) return;
        if (this.ctx && this.musicGain) {
          const t = this.ctx.currentTime;
          this.musicGain.gain.cancelScheduledValues(t);
          this.musicGain.gain.setTargetAtTime(this.baseMusicVol, t, 0.22);
        }
        if (this.musicHtml) {
          this.musicHtml.volume = this.baseMusicVol;
        }
      }, Math.round(durationSec * 1000));
    }

    _startMusicPlayback() {
      if (!this._wantMusic || !this.musicEnabled) return;
      const ctx = this._ensureContext();

      // Prefer sample-accurate gapless WebAudio buffer loop when available
      if (ctx && this.musicBuffer) {
        if (this.musicHtml && !this.musicHtml.paused) {
          this.musicHtml.pause();
        }
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
          if (ctx.state === "suspended") return;
        }
        if (this.musicNode) return; // Already playing seamlessly!

        const node = ctx.createBufferSource();
        node.buffer = this.musicBuffer;
        node.loop = true;
        node.connect(this.musicGain);

        const t = ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(t);
        this.musicGain.gain.setValueAtTime(0.0001, t);
        this.musicGain.gain.linearRampToValueAtTime(this.baseMusicVol, t + 0.45);

        node.onended = () => {
          if (this.musicNode === node) this.musicNode = null;
        };
        try {
          node.start(0);
          this.musicNode = node;
        } catch (_) {}
        return;
      }

      // Fallback for file:// or while BGM buffer is still downloading
      this._ensureHtmlMusic();
      if (this.musicHtml && this.musicHtml.paused) {
        this.musicHtml.volume = this.baseMusicVol;
        this.musicHtml.play().catch(() => {});
      }
    }

    playLevelMusic() {
      this._wantMusic = true;
      if (!this.musicEnabled) {
        this._pauseMusicInternal();
        return;
      }
      this._startMusicPlayback();
    }

    _pauseMusicInternal() {
      if (this.musicNode) {
        const node = this.musicNode;
        this.musicNode = null;
        try {
          if (this.ctx && this.musicGain) {
            const t = this.ctx.currentTime;
            this.musicGain.gain.cancelScheduledValues(t);
            this.musicGain.gain.setTargetAtTime(0.0001, t, 0.06);
            setTimeout(() => {
              try {
                node.stop();
                node.disconnect();
              } catch (_) {}
            }, 180);
          } else {
            node.stop();
            node.disconnect();
          }
        } catch (_) {}
      }
      if (this.musicHtml && !this.musicHtml.paused) {
        this.musicHtml.pause();
      }
    }

    startLoopSfx(name, opts = {}) {
      if (!this.sfxEnabled) return null;
      const key = SFX_ALIASES[name] || name;
      const ctx = this._ensureContext();
      if (!ctx || !this.sfxGain) return null;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const initVol = Math.max(0.0001, Number(opts.volume != null ? opts.volume : 0.3));
      const initRate = Math.max(0.4, Math.min(2.4, Number(opts.rate != null ? opts.rate : 1.0)));
      const fadeIn = Math.max(0.01, Number(opts.fadeIn != null ? opts.fadeIn : 0.1));

      let src = null;
      let gainNode = null;
      let stopped = false;
      let desiredVol = initVol;
      let desiredRate = initRate;

      const startWithBuffer = (buf) => {
        if (stopped || !buf || !this.ctx || !this.sfxGain) return;
        try {
          src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.playbackRate.value = desiredRate;

          gainNode = this.ctx.createGain();
          const now = this.ctx.currentTime;
          gainNode.gain.setValueAtTime(0.0001, now);
          gainNode.gain.linearRampToValueAtTime(desiredVol, now + fadeIn);

          src.connect(gainNode);
          gainNode.connect(this.sfxGain);
          src.start(0);
        } catch (_) {
          src = null;
          gainNode = null;
        }
      };

      const existing = this.buffers[key];
      if (existing) {
        startWithBuffer(existing);
      } else {
        this._loadSingleSfx(key).then((buf) => {
          if (buf && !stopped) startWithBuffer(buf);
        });
      }

      return {
        setVolume: (v, timeConst = 0.08) => {
          desiredVol = Math.max(0.0001, Number(v) || 0.0001);
          if (gainNode && this.ctx && !stopped) {
            const now = this.ctx.currentTime;
            gainNode.gain.setTargetAtTime(desiredVol, now, Math.max(0.01, timeConst));
          }
        },
        setRate: (r, timeConst = 0.1) => {
          desiredRate = Math.max(0.4, Math.min(2.4, Number(r) || 1.0));
          if (src && this.ctx && !stopped) {
            const now = this.ctx.currentTime;
            src.playbackRate.setTargetAtTime(desiredRate, now, Math.max(0.01, timeConst));
          }
        },
        stop: (fadeOut = 0.14) => {
          if (stopped) return;
          stopped = true;
          const s = src;
          const g = gainNode;
          src = null;
          gainNode = null;
          if (!s) return;
          try {
            if (g && this.ctx && fadeOut > 0.005) {
              const now = this.ctx.currentTime;
              g.gain.cancelScheduledValues(now);
              g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
              g.gain.exponentialRampToValueAtTime(0.0001, now + fadeOut);
              setTimeout(() => {
                try {
                  s.stop();
                  s.disconnect();
                  g.disconnect();
                } catch (_) {}
              }, Math.round((fadeOut + 0.05) * 1000));
            } else {
              s.stop();
              s.disconnect();
              if (g) g.disconnect();
            }
          } catch (_) {}
        },
      };
    }

    stopMusic() {
      this._wantMusic = false;
      this._pauseMusicInternal();
    }

    setMusicEnabled(on) {
      this.musicEnabled = !!on;
      storeSet("TR_MUSIC", this.musicEnabled ? "1" : "0");
      if (this.musicEnabled && this._wantMusic) {
        this._startMusicPlayback();
      } else {
        this._pauseMusicInternal();
      }
    }

    setSfxEnabled(on) {
      this.sfxEnabled = !!on;
      storeSet("TR_SFX", this.sfxEnabled ? "1" : "0");
      if (this.ctx && this.sfxGain) {
        this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 1.0 : 0.0, this.ctx.currentTime);
      }
    }

    setVibrationEnabled(on) {
      this.vibrationEnabled = !!on;
      storeSet("TR_VIB", this.vibrationEnabled ? "1" : "0");
    }

    vibrate(ms = 18) {
      if (this.vibrationEnabled && navigator.vibrate) {
        try {
          navigator.vibrate(ms);
        } catch (_) {}
      }
    }
  }

  window.AudioSvc = new AudioService();
})();
