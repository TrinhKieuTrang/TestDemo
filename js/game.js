// Core Gameplay 1:1 chuẩn Tiny Room / Tidy Room:
// Home Scene <-> Level 1-8, RoomView Pan/Zoom, Đa giác che khuất 20x20, SmartTouch,
// Giỏ [Mở/Khóa chuẩn Lv1 vs Lv2+], Khay 6+1, EgoBucket Trái + Revive +60s,
// 3 Boosters (Magnifier Lv.3, Magic Wand Lv.5, Magic Hand Lv.7), Tutorials Spotlight/Pinch & Luồng Thắng -> Bay Xu 3D về Home
(function () {
  "use strict";

  const DESIGN_HEIGHT = 1560;
  const MAX_ZOOM = 2.2;
  const COVER_GRID = 20;
  const COVER_THRESHOLD = 0.045;
  const PROGRESS_MILESTONES = [0.25, 0.50, 0.75, 1.00];

  // Tuned from LevelFeedbackTuning (relaxed for more frequent web feedback)
  const FEEDBACK_IDLE_DELAY_SEC = 4.0;
  const FEEDBACK_COOLDOWN_SEC = 8.0;
  const FEEDBACK_STREAK_STEP = 4;
  const ONFIRE_CHAIN_WINDOW_SEC = 1.2;
  const ONFIRE_CHAIN_LENGTH = 3;

  const PRAISE_KEYS = [
    ["LEVEL_FEEDBACK_WORD_WOW", "Wow!"],
    ["LEVEL_FEEDBACK_WORD_GREAT", "Great!"],
    ["LEVEL_FEEDBACK_WORD_NEAT", "Neat!"],
    ["LEVEL_FEEDBACK_WORD_AMAZING", "Amazing!"],
    ["LEVEL_FEEDBACK_WORD_COOL", "Cool!"],
    ["LEVEL_FEEDBACK_WORD_CLEAN", "Clean!"],
  ];

  const ONFIRE_KEYS = [
    ["LEVEL_FEEDBACK_ON_FIRE", "On Fire!"],
    ["LEVEL_FEEDBACK_BURNING", "Burning!"],
    ["LEVEL_FEEDBACK_BLAZING", "Blazing!"],
  ];

  const RAINBOW_COLORS = ["#FF5470", "#FFB830", "#56F068", "#38C8FF", "#C86BFF"];

  const BALANCE = {
    isLevelTimerActive: false,
    initialCoins: 1000,
    maxLives: 5,
    lifeRegenSec: 1800,
    refillLivesCost: 200,
    initialMagnifier: 3,
    initialMagicWand: 3,
    initialMagicHand: 3,
    magnifierUnlockLevel: 2,
    magicHandUnlockLevel: 3,
    magicWandUnlockLevel: 4,
    magnifierBuyCost: 450,
    magicWandBuyCost: 900,
    magicHandBuyCost: 1200,
    boosterBuyAmount: 3,
    maxBaskets: 3,
    initialUnlockedTraySlots: 5,
    maxTraySlots: 7,
    winCoinReward: 30,
    hardMultiplier: 3,
    superHardMultiplier: 5,
    egoPrices: [900, 1900, 2900],
    egoSlotCount: 3,
    timeEgoDuration: 30,
    unlockBasketCost: 100,
    unlockTraySlotCost: 80,
    maxDemoLevel: 5,
  };

  function computePolyBounds(poly) {
    if (!poly || poly.length < 3) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const x = poly[i][0], y = poly[i][1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  function pointInBounds(x, y, b) {
    return x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.minY + b.h;
  }

  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function distToSegmentSq(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const wx = px - ax, wy = py - ay;
    const lenSq = vx * vx + vy * vy;
    let t = lenSq > 1e-6 ? (wx * vx + wy * vy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const dx = px - (ax + t * vx);
    const dy = py - (ay + t * vy);
    return dx * dx + dy * dy;
  }

  function distanceToPolygon(x, y, poly) {
    if (pointInPolygon(x, y, poly)) return 0;
    let minSq = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const dSq = distToSegmentSq(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  }

  const storeGet = (k) => (window.TidyStorage ? window.TidyStorage.get(k) : null);
  const storeSet = (k, v) => { if (window.TidyStorage) window.TidyStorage.set(k, v); };
  const storeRemove = (k) => { if (window.TidyStorage) window.TidyStorage.remove(k); };
  const LEVEL_PROGRESS_KEY = "TR_WEB_LEVEL_PROGRESS";

  class TidyRoomGame {
    constructor() {
      this.loc = window.TIDY_LOC || {};
      this.levels = window.TIDY_LEVELS || {};
      this.shapesRaw = window.TIDY_SHAPES || {};
      this.artCfg = window.TIDY_ART || { manifest: {} };
      this.shapes = {};
      this.images = {};

      this.coins = parseInt(storeGet("TR_WEB_COINS") || BALANCE.initialCoins, 10);
      this.savedLevel = parseInt(storeGet("TR_WEB_LEVEL") || "1", 10);
      this.levelsCleared = parseInt(storeGet("TR_WEB_CLEARED") || "0", 10);
      this.lives = parseInt(storeGet("TR_WEB_LIVES") || BALANCE.maxLives, 10);
      this.nextLifeTs = parseInt(storeGet("TR_WEB_LIFE_TS") || "0", 10);
      this.playerName = storeGet("TR_WEB_NAME") || "You";
      this.avatar = storeGet("TR_WEB_AVATAR") || "pigeon";
      this.magnifierCount = parseInt(storeGet("TR_WEB_MAG") || BALANCE.initialMagnifier, 10);
      this.magicWandCount = parseInt(storeGet("TR_WEB_WAND") || BALANCE.initialMagicWand, 10);
      this.magicHandCount = parseInt(storeGet("TR_WEB_HAND") || BALANCE.initialMagicHand, 10);
      this.hintsEnabled = storeGet("TR_WEB_HINTS") !== "0";
      this.egoTooltipSeen = storeGet("TR_WEB_EGO_TIP") === "1";

      this.currentLevel = Math.min(BALANCE.maxDemoLevel, Math.max(1, this.savedLevel));
      this._levelLoadSeq = 0;
      this.levelData = null;
      this.roomBgImg = null;
      this.roomWidthPx = 1220;
      this.roomHeightPx = DESIGN_HEIGHT;
      this.viewW = 394;
      this.viewH = 854;
      this.dpr = 1;
      this.baseScale = 1;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;

      this.roomItems = [];
      this.baskets = [];
      this.orderQueue = [];
      this.tray = [];
      this.egoItems = [];
      this._pendingEgoItems = [];
      this._lastProgressSaveSec = 0;
      this.unlockedTraySlots = BALANCE.initialUnlockedTraySlots;
      this.totalItems = 1;
      this.collectedItems = 0;
      this.completedBaskets = 0;
      this.egoUseCount = 0;
      this.praiseIdx = 0;
      this.onFireIdx = 0;
      this.comboStreak = 0;
      this.lastBasketPickSec = -10;
      this.onFireChain = 0;
      this.onFireLastTapSec = -10;
      this.onFireLastWord = -1;
      this._fbIdleSec = 0;
      this._fbHasTapped = false;
      this._fbAfterTrayShrink = false;
      this._fbNextAllowedSec = 0;
      this._fbLastPick = -1;
      this._fbMatchStreak = 0;
      this._fbHintCountAtLastTap = 0;
      this._idleHintShownCount = 0;
      this._trayWasInDanger = false;
      this.nextMilestoneIdx = 0;
      this.lastMilestoneVal = 0;

      this.isPlaying = false;
      this.isPaused = false;
      this.levelEnded = false;
      this.modalOpen = false;
      this.hasTimer = false;
      this.timerStarted = false;
      this.remainingTime = 0;

      this.tapTutActive = false;
      this.tapTutAliveAtStart = 0;
      this.tapTutTarget = null;
      this.pinchTutActive = false;
      this.activeBoosterTut = null;
      this.magicHandArmed = false;
      this.magicHandTargets = new Set();
      this.magicHandDimAlpha = 0;
      this._magicHandDimToken = {};
      this._magicHandPickingItem = null;
      this.idleHintTimer = 0;
      this.idleHintItem = null;
      this.pullingQueueBusy = false;
      this.activeFlights = 0;

      this._fxCanvas = document.createElement("canvas");
      this._fxCtx = this._fxCanvas.getContext("2d");
      this._tourToken = {};
      this._clockSec = 0;
      this._lifeUiTick = 0;

      // Custom PSD Level Tester state (zero impact on standard levels)
      this.customLevelMode = false;
      this.customLevelData = null;
      this.customCategoryNames = {};
      this.customCategoryIcons = {};
      this.customConfig = {
        initialUnlockedBaskets: 3,
        initialUnlockedTraySlots: BALANCE.initialUnlockedTraySlots,
        enableTimer: false,
        coverThreshold: COVER_THRESHOLD,
      };
      this.debugOverlay = {
        showHitbox: false,
        showBlocked: false,
        showZOrder: false,
        highlightItemId: null,
      };
    }

    t(key, fallback) {
      return (this.loc && this.loc[key]) || fallback || key;
    }

    getCategoryName(catId) {
      if (this.customLevelMode && this.customCategoryNames && this.customCategoryNames[catId]) {
        return this.customCategoryNames[catId];
      }
      return this.t(`ROOM_ITEM_${catId}`, `Item ${catId}`);
    }

    resolveLevelData(levelNum) {
      if (this.customLevelMode && this.customLevelData) {
        return this.customLevelData;
      }
      const idx = ((Math.max(1, levelNum) - 1) % BALANCE.maxDemoLevel) + 1;
      return this.levels[idx] || this.levels[1];
    }

    saveState() {
      storeSet("TR_WEB_COINS", String(this.coins));
      storeSet("TR_WEB_LEVEL", String(this.savedLevel));
      storeSet("TR_WEB_CLEARED", String(this.levelsCleared));
      storeSet("TR_WEB_LIVES", String(this.lives));
      storeSet("TR_WEB_LIFE_TS", String(this.nextLifeTs));
      storeSet("TR_WEB_NAME", this.playerName);
      storeSet("TR_WEB_AVATAR", this.avatar);
      storeSet("TR_WEB_MAG", String(this.magnifierCount));
      storeSet("TR_WEB_WAND", String(this.magicWandCount));
      storeSet("TR_WEB_HAND", String(this.magicHandCount));
      storeSet("TR_WEB_HINTS", this.hintsEnabled ? "1" : "0");
    }

    _clearLevelProgress() {
      storeRemove(LEVEL_PROGRESS_KEY);
    }

    _readLevelProgress() {
      const raw = storeGet(LEVEL_PROGRESS_KEY);
      if (!raw) return null;
      try {
        const snap = JSON.parse(raw);
        if (!snap || snap.v !== 1 || typeof snap.level !== "number") return null;
        return snap;
      } catch (_) {
        return null;
      }
    }

    _saveLevelProgress() {
      if (this.customLevelMode) return;
      if (!this.levelData || this.levelEnded || !this.roomItems || this.roomItems.length === 0) return;

      const simQueue = this.orderQueue.map((o) => ({ Type: o.Type, Count: o.Count }));
      let simCompletedBaskets = this.completedBaskets;

      const simBaskets = this.baskets.map((ab) => {
        if (!ab.unlocked) {
          return { unlocked: false, hasOrder: false, categoryType: 0, targetCount: 0, collectedCount: 0 };
        }
        if (!ab.hasOrder) {
          return { unlocked: true, hasOrder: false, categoryType: 0, targetCount: 0, collectedCount: 0 };
        }
        const settledCount = (ab.collectedCount || 0) + (ab.pendingCount || 0);
        if (ab.completing || (ab.targetCount > 0 && settledCount >= ab.targetCount)) {
          if (!ab.completing) simCompletedBaskets++;
          if (simQueue.length > 0) {
            const nextOrd = simQueue.shift();
            return {
              unlocked: true,
              hasOrder: true,
              categoryType: nextOrd.Type,
              targetCount: nextOrd.Count,
              collectedCount: 0,
            };
          }
          return { unlocked: true, hasOrder: false, categoryType: 0, targetCount: 0, collectedCount: 0 };
        }
        return {
          unlocked: true,
          hasOrder: true,
          categoryType: ab.categoryType,
          targetCount: ab.targetCount,
          collectedCount: settledCount,
        };
      });

      const collectedOrders = [];
      for (let i = 0; i < this.roomItems.length; i++) {
        if (this.roomItems[i] && this.roomItems[i].collected) {
          collectedOrders.push(this.roomItems[i].sortOrder);
        }
      }

      const mapStoredEntry = (ent) => ({
        categoryType: ent.categoryType,
        imgSrc: ent.imgSrc,
        mirrorX: !!ent.mirrorX,
        mirrorY: !!ent.mirrorY,
      });

      const traySnap = this.tray.filter((ent) => ent && !ent.reserved).map(mapStoredEntry);
      const egoSnap = this.egoItems
        .filter((ent) => ent && !ent.reserved)
        .concat(this._pendingEgoItems || [])
        .map(mapStoredEntry);

      const snapshot = {
        v: 1,
        level: this.currentLevel,
        totalItems: this.roomItems.length,
        collectedOrders,
        collectedItems: collectedOrders.length,
        completedBaskets: simCompletedBaskets,
        unlockedTraySlots: this.unlockedTraySlots,
        egoUseCount: this.egoUseCount,
        hasTimer: !!this.hasTimer,
        timerStarted: !!this.timerStarted,
        remainingTime: this.hasTimer ? Math.max(0, Math.round(this.remainingTime * 10) / 10) : 0,
        nextMilestoneIdx: this.nextMilestoneIdx,
        lastMilestoneVal: this.lastMilestoneVal,
        baskets: simBaskets,
        orderQueue: simQueue,
        tray: traySnap,
        egoItems: egoSnap,
        savedAt: Date.now(),
      };

      try {
        storeSet(LEVEL_PROGRESS_KEY, JSON.stringify(snapshot));
        this._lastProgressSaveSec = this._clockSec;
      } catch (_) {}
    }

    _tickLivesRegen() {
      if (this.lives >= BALANCE.maxLives) {
        this.lives = BALANCE.maxLives;
        this.nextLifeTs = 0;
        return "Full";
      }
      const now = Date.now();
      if (!this.nextLifeTs || this.nextLifeTs < now) {
        if (this.nextLifeTs > 0) {
          const elapsed = Math.floor((now - this.nextLifeTs) / (BALANCE.lifeRegenSec * 1000)) + 1;
          this.lives = Math.min(BALANCE.maxLives, this.lives + elapsed);
        }
        this.nextLifeTs = this.lives >= BALANCE.maxLives ? 0 : now + BALANCE.lifeRegenSec * 1000;
        this.saveState();
      }
      if (this.lives >= BALANCE.maxLives) return "Full";
      const remSec = Math.max(1, Math.ceil((this.nextLifeTs - now) / 1000));
      const mm = String(Math.floor(remSec / 60)).padStart(2, "0");
      const ss = String(remSec % 60).padStart(2, "0");
      return `${mm}:${ss}`;
    }

    _consumeOneLife() {
      if (this.lives > 0) {
        if (this.lives === BALANCE.maxLives) {
          this.nextLifeTs = Date.now() + BALANCE.lifeRegenSec * 1000;
        }
        this.lives = Math.max(0, this.lives - 1);
        this.saveState();
      }
    }

    _buildHomeData() {
      const lifeTimerStr = this._tickLivesRegen();
      return {
        currentLevel: this.savedLevel,
        maxLevel: BALANCE.maxDemoLevel,
        getLevelMeta: (lv) => {
          const d = this.resolveLevelData(lv);
          return {
            title: d ? d.Title : "Room",
            bg: d ? d.Background : "study",
            difficulty: d ? d.Difficulty || 0 : 0,
          };
        },
        coins: this.coins,
        lives: this.lives,
        maxLives: BALANCE.maxLives,
        lifeTimerStr,
        avatar: this.avatar,
        playerName: this.playerName,
        levelsCleared: this.levelsCleared,
      };
    }

    async boot() {
      this._prepareShapes();
      AudioSvc.init(this.artCfg);

      this.roomCanvas = document.getElementById("room-canvas");
      this.roomCtx = this.roomCanvas.getContext("2d");

      UI.init({
        onPauseClick: () => this.openPause(),
        onBasketUnlockClick: (idx) => this.openBasketUnlock(idx),
        onBasketBodyClick: (idx) => this.onBasketTapped(idx),
        onTrayUnlockClick: (idx) => this.openTrayUnlock(idx),
        onTraySlotClick: (idx) => this.onTraySlotTapped(idx),
        onEgoBucketClick: () => this.onEgoBucketClicked(),
        onBoosterClick: (key) => this.onBoosterClicked(key),
      });

      this._resizeAll();
      window.addEventListener("resize", () => this._resizeAll());
      window.addEventListener("hashchange", () => this._applyUrlHash());
      window.addEventListener("pagehide", () => this._saveLevelProgress());
      window.addEventListener("beforeunload", () => this._saveLevelProgress());
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") this._saveLevelProgress();
      });
      this._bindRoomPointerAndGestures();

      UI.showLoading("Loading...", 18);
      await this._preloadCoreSprites();
      VFX.init(
        document.getElementById("vfx-canvas"),
        document.getElementById("dialog-vfx-canvas"),
        this.images
      );

      this._startMainLoop();
      try {
        await this._applyInitialRoute();
      } catch (err) {
        console.error("[TidyRoom] Initial route error:", err);
        UI.hideLoading();
      }
    }

    async _applyInitialRoute() {
      if (window.TIDY_PSD_TESTER_MODE) {
        UI.hideLoading();
        if (typeof window.onTidyPsdTesterReady === "function") {
          window.onTidyPsdTesterReady(this);
        }
        return;
      }
      if (window.DemoVariants && window.DemoVariants.getVariant() >= 1) {
        this._clearLevelProgress();
        await this.startLevel(1, { resume: false });
        return;
      }
      const h = (window.location.hash || "").toLowerCase();
      const lvMatch = h.match(/lv(\d+)/);
      if (lvMatch) {
        const lv = Math.max(1, parseInt(lvMatch[1], 10));
        await this.startLevel(lv, { resume: false });
        return;
      }
      const snap = this._readLevelProgress();
      if (snap && snap.level >= 1) {
        await this.startLevel(snap.level, { resume: true });
        return;
      }
      await this.startLevel(Math.max(1, this.savedLevel || 1), { resume: false });
    }

    async _applyUrlHash() {
      const h = (window.location.hash || "").toLowerCase();
      const lvMatch = h.match(/lv(\d+)/);
      if (lvMatch) {
        await this.startLevel(Math.max(1, parseInt(lvMatch[1], 10)), { resume: false });
      }
    }

    async enterHome(pendingCoinFlight = null) {
      this.isPlaying = false;
      this.isPaused = false;
      this.modalOpen = false;
      Tween.killTarget(this._tourToken);
      VFX.clearAll();
      UI.closeModal();
      UI.hideTutorial();

      const nextData = this.resolveLevelData(this.savedLevel);
      if (nextData) {
        await this._loadImage(`art/backgrounds/${nextData.Background}.png`);
      }

      const hd = this._buildHomeData();
      if (pendingCoinFlight) {
        hd.coins = pendingCoinFlight.prevCoins;
      }
      UI.showHomeScreen(hd);
      UI.hideLoading();
      AudioSvc.playLevelMusic();

      if (pendingCoinFlight && pendingCoinFlight.reward > 0) {
        const sr = UI.shellRect();
        const sx = pendingCoinFlight.startPos ? pendingCoinFlight.startPos.x : sr.width * 0.5;
        const sy = pendingCoinFlight.startPos ? pendingCoinFlight.startPos.y : sr.height * 0.52;
        const target = UI.getHomeCoinTargetPos();
        const totalReward = pendingCoinFlight.reward;
        const basePrev = pendingCoinFlight.prevCoins;
        VFX.playCoinCollect(
          sx,
          sy,
          target.x,
          target.y,
          8,
          (arrived, total) => {
            const cur = Math.round(Tween.lerp(basePrev, basePrev + totalReward, arrived / total));
            UI.setCoins(cur, false);
            UI.punchHomeCoins();
          },
          () => {
            UI.setCoins(this.coins, false);
          }
        );
      }
    }

    _onHomePlayPressed() {
      this._tickLivesRegen();
      if (this.lives <= 0) {
        this._openMoreLives();
        return;
      }
      const snap = this._readLevelProgress();
      const canResume = !!(snap && snap.level === this.savedLevel);
      this.startLevel(this.savedLevel, { resume: canResume });
    }

    _openEditProfile() {
      UI.openEditProfileDialog(this.playerName, this.avatar, (nm, av) => {
        this.playerName = nm;
        this.avatar = av;
        this.saveState();
        UI.refreshHomeUI(this._buildHomeData());
      });
    }

    _openMoreLives() {
      this._tickLivesRegen();
      UI.openMoreLivesDialog(
        this.lives,
        BALANCE.maxLives,
        BALANCE.refillLivesCost,
        this.coins,
        () => {
          if (this.coins < BALANCE.refillLivesCost) {
            AudioSvc.playSfx("Deny", 0.8);
            UI.switchHomeTab("shop");
            UI.closeModal();
            return;
          }
          this.coins -= BALANCE.refillLivesCost;
          this.lives = BALANCE.maxLives;
          this.nextLifeTs = 0;
          this.saveState();
          AudioSvc.playSfx("RewardClaim", 0.85);
          UI.closeModal();
          UI.refreshHomeUI(this._buildHomeData());
        },
        () => {
          this.lives = Math.min(BALANCE.maxLives, this.lives + 1);
          if (this.lives >= BALANCE.maxLives) this.nextLifeTs = 0;
          this.saveState();
          AudioSvc.playSfx("RewardClaim", 0.85);
          UI.closeModal();
          UI.refreshHomeUI(this._buildHomeData());
        }
      );
    }

    _openHomeSettings() {
      UI.openHomeSettingsDialog(
        {
          music: AudioSvc.musicEnabled,
          sfx: AudioSvc.sfxEnabled,
          vib: AudioSvc.vibrationEnabled,
          hints: this.hintsEnabled,
          onToggle: (k, val) => this._applySettingToggle(k, val),
        },
        () => this._openEditProfile()
      );
    }

    _applySettingToggle(k, val) {
      if (k === "music") AudioSvc.setMusicEnabled(val);
      else if (k === "sfx") AudioSvc.setSfxEnabled(val);
      else if (k === "vib") AudioSvc.setVibrationEnabled(val);
      else if (k === "hints") {
        this.hintsEnabled = !!val;
        this.saveState();
      }
    }

    _claimShopBundle(btnEl) {
      const start = UI.toLocalPos(btnEl);
      const target = UI.getHomeCoinTargetPos();
      const prev = this.coins;
      this.coins += 500;
      this.magnifierCount += 1;
      this.magicWandCount += 1;
      this.magicHandCount += 1;
      this.saveState();
      AudioSvc.playSfx("RewardClaim", 0.85);
      VFX.playCoinCollect(start.x, start.y, target.x, target.y, 8, (a, n) => {
        UI.setCoins(Math.round(Tween.lerp(prev, this.coins, a / n)), false);
        UI.punchHomeCoins();
      });
    }

    _claimShopCoins(amt, btnEl) {
      const start = UI.toLocalPos(btnEl);
      const target = UI.getHomeCoinTargetPos();
      const prev = this.coins;
      this.coins += amt;
      this.saveState();
      AudioSvc.playSfx("RewardClaim", 0.85);
      VFX.playCoinCollect(start.x, start.y, target.x, target.y, 7, (a, n) => {
        UI.setCoins(Math.round(Tween.lerp(prev, this.coins, a / n)), false);
        UI.punchHomeCoins();
      });
    }

    _prepareShapes() {
      Object.keys(this.shapesRaw).forEach((id) => {
        const raw = this.shapesRaw[id];
        const imgPoly = raw.Img && raw.Img.length >= 3 ? raw.Img : null;
        const touchPoly = raw.Touch && raw.Touch.length >= 3 ? raw.Touch : null;
        const hitPoly = touchPoly || imgPoly;
        this.shapes[id] = {
          img: imgPoly,
          touch: touchPoly,
          hit: hitPoly,
          imgBounds: computePolyBounds(imgPoly),
          hitBounds: computePolyBounds(hitPoly),
        };
      });
    }

    _loadImage(src, retries = 3) {
      const cached = this.images[src];
      if (cached && cached.complete && cached.naturalWidth > 0) {
        return Promise.resolve(cached);
      }
      return new Promise((resolve) => {
        let attempt = 0;
        const tryLoad = () => {
          const im = new Image();
          im.onload = () => {
            if (im.naturalWidth > 0) {
              this.images[src] = im;
              resolve(im);
            } else if (attempt < retries) {
              attempt++;
              setTimeout(tryLoad, 120 * attempt);
            } else {
              resolve(null);
            }
          };
          im.onerror = () => {
            if (attempt < retries) {
              attempt++;
              setTimeout(tryLoad, 140 * attempt);
            } else {
              resolve(null);
            }
          };
          im.src = attempt === 0 ? src : `${src}${src.includes("?") ? "&" : "?"}retry=${attempt}`;
        };
        tryLoad();
      });
    }

    async _loadImagePool(paths, concurrency = 8, onProgress = null) {
      let nextIdx = 0;
      let done = 0;
      const total = Math.max(1, paths.length);
      const workerCount = Math.min(concurrency, paths.length);
      const workers = [];
      for (let w = 0; w < workerCount; w++) {
        workers.push(
          (async () => {
            while (nextIdx < paths.length) {
              const p = paths[nextIdx++];
              await this._loadImage(p, 3);
              done++;
              if (onProgress) onProgress(done, total);
            }
          })()
        );
      }
      await Promise.all(workers);
    }

    async _preloadCoreSprites() {
      const manifestKeys = Object.keys(this.artCfg.manifest || {});
      const corePaths = manifestKeys.filter(
        (p) => !p.startsWith("art/items/") && !p.startsWith("art/backgrounds/") && !p.startsWith("art/story/")
      );
      await this._loadImagePool(corePaths, 8, (done, total) => {
        if (done % 14 === 0 || done === total) {
          UI.showLoading("Loading...", Math.round(18 + (done / total) * 52));
        }
      });
    }

    async _preloadLevelSprites(levelData, silent = false) {
      const bgPath = `art/backgrounds/${levelData.Background}.png`;
      // Load background first with extra retries so room BG never drops under heavy parallel load
      await this._loadImage(bgPath, 4);

      const paths = [];
      const seen = new Set([bgPath]);
      (levelData.Items || []).forEach((it) => {
        const p = `art/items/${it.Id}.png`;
        if (!seen.has(p)) {
          seen.add(p);
          paths.push(p);
        }
      });
      if (levelData.LevelNumber === 1 && window.Lv1Story && Array.isArray(window.Lv1Story.ASSET_PATHS)) {
        window.Lv1Story.ASSET_PATHS.forEach((p) => {
          if (!seen.has(p)) {
            seen.add(p);
            paths.push(p);
          }
        });
      }
      if (window.CatEndings && window.CatEndings.hasEnding(levelData.LevelNumber)) {
        window.CatEndings.getAssetPaths(levelData.LevelNumber).forEach((p) => {
          if (!seen.has(p)) {
            seen.add(p);
            paths.push(p);
          }
        });
      }
      await this._loadImagePool(paths, 8, (done, total) => {
        if (!silent && (done % 10 === 0 || done === total)) {
          UI.showLoading("Loading...", Math.round(40 + (done / total) * 52));
        }
      });
    }

    _resizeAll() {
      const r = UI.shellRect();
      this.viewW = Math.max(320, r.width || 394);
      this.viewH = Math.max(480, r.height || 854);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      if (this.roomCanvas) {
        this.roomCanvas.width = Math.round(this.viewW * this.dpr);
        this.roomCanvas.height = Math.round(this.viewH * this.dpr);
      }
      this.baseScale = this.viewH / Math.max(100, this.roomHeightPx || DESIGN_HEIGHT);
      this._clampPan();
      VFX.resize();
      UI.updateTutorialFollow();
    }

    roomToScreen(rx, ry) {
      const s = this.baseScale * this.zoom;
      return {
        x: this.viewW * 0.5 + this.panX + rx * s,
        y: this.viewH * 0.5 + this.panY - ry * s,
      };
    }

    getItemScreenBounds(item) {
      const sp = this.roomToScreen(item.data.X, item.data.Y);
      const s = this.baseScale * this.zoom;
      const rw = Math.abs((item.roomBaseW || 64) * (item.scaleX || 1));
      const rh = Math.abs((item.roomBaseH || 64) * (item.scaleY || 1));
      const cosA = Math.abs(item.cosA ?? 1);
      const sinA = Math.abs(item.sinA ?? 0);
      const halfW = Math.max(24, (rw * cosA + rh * sinA) * 0.5 * s);
      const halfH = Math.max(24, (rw * sinA + rh * cosA) * 0.5 * s);
      return {
        x: sp.x,
        y: sp.y,
        left: sp.x - halfW,
        right: sp.x + halfW,
        top: sp.y - halfH,
        bottom: sp.y + halfH,
        item,
        drawW: Math.abs((item.roomBaseW || 64) * (item.scaleX || 1)) * s,
        drawH: Math.abs((item.roomBaseH || 64) * (item.scaleY || 1)) * s,
        mirrorX: (item.scaleX || 1) < 0,
        mirrorY: (item.scaleY || 1) < 0,
        angleRad: -((item.data.Angle || 0) * Math.PI) / 180,
      };
    }

    screenToRoom(sx, sy) {
      const s = this.baseScale * this.zoom;
      return {
        x: (sx - this.viewW * 0.5 - this.panX) / s,
        y: -(sy - this.viewH * 0.5 - this.panY) / s,
      };
    }

    _clampPan() {
      const s = this.baseScale * this.zoom;
      const w = this.roomWidthPx * s;
      const h = this.roomHeightPx * s;
      const maxX = Math.max(0, (w - this.viewW) * 0.5);
      const maxY = Math.max(0, (h - this.viewH) * 0.5);
      this.panX = Math.max(-maxX, Math.min(maxX, this.panX));
      this.panY = Math.max(-maxY, Math.min(maxY, this.panY));
    }

    zoomAround(newZoom, pivotScreenX, pivotScreenY) {
      Tween.killTarget(this._tourToken);
      const clamped = Math.max(1.0, Math.min(MAX_ZOOM, newZoom));
      if (Math.abs(clamped - this.zoom) < 0.0005) return;
      const ratio = clamped / this.zoom;
      const dx = pivotScreenX - this.viewW * 0.5;
      const dy = pivotScreenY - this.viewH * 0.5;
      this.panX = dx + (this.panX - dx) * ratio;
      this.panY = dy + (this.panY - dy) * ratio;
      this.zoom = clamped;
      this._clampPan();
      UI.updateTutorialFollow();
    }

    focusOnRoomPoint(rx, ry, targetZoom = 1.48) {
      Tween.killTarget(this._tourToken);
      const z = Math.max(1.0, Math.min(MAX_ZOOM, targetZoom));
      const s = this.baseScale * z;
      let targetPanX = -rx * s;
      let targetPanY = ry * s;
      const maxX = Math.max(0, (this.roomWidthPx * s - this.viewW) * 0.5);
      const maxY = Math.max(0, (this.roomHeightPx * s - this.viewH) * 0.5);
      targetPanX = Math.max(-maxX, Math.min(maxX, targetPanX));
      targetPanY = Math.max(-maxY, Math.min(maxY, targetPanY));

      const z0 = this.zoom, px0 = this.panX, py0 = this.panY;
      Tween.to({
        target: this._tourToken,
        duration: 0.36,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v) => {
          this.zoom = Tween.lerp(z0, z, v);
          this.panX = Tween.lerp(px0, targetPanX, v);
          this.panY = Tween.lerp(py0, targetPanY, v);
          this._clampPan();
        },
      });
    }

    playRoomTour() {
      Tween.killTarget(this._tourToken);
      const maxX = Math.max(0, (this.roomWidthPx * this.baseScale - this.viewW) * 0.5);
      if (maxX < 12) return;
      this.panX = -maxX * 0.6;
      const seq = Tween.sequence(this._tourToken);
      seq.append({
        duration: 0.88,
        ease: Tween.Ease.InOutSine,
        onUpdate: (v) => {
          this.panX = Tween.lerp(-maxX * 0.6, maxX * 0.6, v);
        },
      });
      seq.append({
        duration: 0.68,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v) => {
          this.panX = Tween.lerp(maxX * 0.6, 0, v);
        },
      });
    }

    async startLevel(levelNum, opts = {}) {
      const lv = ((Math.max(1, levelNum) - 1) % BALANCE.maxDemoLevel) + 1;
      const shouldResume = !!(opts && opts.resume);
      if (!shouldResume) this._clearLevelProgress();
      const mySeq = ++this._levelLoadSeq;
      let data = this.resolveLevelData(lv);
      if (!data) return;
      if (window.DemoVariants && window.DemoVariants.isEnabledForLevel(lv)) {
        data = window.DemoVariants.modifyLevelData(lv, data);
      }

      const wasHidden = UI.loadingCurtain && UI.loadingCurtain.classList.contains("hidden");
      if (wasHidden) {
        // Khóa tương tác và đợi màn loading có sẵn fade-in che kín Win/Lose/Home trước khi đổi phòng
        this.isPlaying = false;
        this.isPaused = true;
        await UI.enterLoading("Loading...", 18);
        if (mySeq !== this._levelLoadSeq) return;
      }

      this.currentLevel = lv;
      this.levelData = data;

      Tween.killTarget(this._tourToken);
      VFX.clearAll();
      if (UI.closeWinOverlay) UI.closeWinOverlay();
      UI.closeModal();
      UI.hideTutorial();
      UI.hideHomeScreen();
      UI.resetHudPositions();
      UI.showLoading("Loading...", 40);

      await this._preloadLevelSprites(data, false);
      if (mySeq !== this._levelLoadSeq) return;

      const bgPath = `art/backgrounds/${data.Background}.png`;
      this.roomBgImg = this.images[bgPath] || null;
      if (!this.roomBgImg) {
        this._loadImage(bgPath, 4).then((im) => {
          if (im && mySeq === this._levelLoadSeq) {
            this.roomBgImg = im;
          }
        });
      }
      const bgManifest = (this.artCfg.manifest || {})[bgPath];
      const refW = bgManifest ? bgManifest.w : this.roomBgImg ? this.roomBgImg.naturalWidth : 1220;
      const refH = bgManifest ? bgManifest.h : this.roomBgImg ? this.roomBgImg.naturalHeight : DESIGN_HEIGHT;
      this.roomWidthPx = data.PlayAreaWidth > 10 ? data.PlayAreaWidth : refW;
      this.roomHeightPx = refH || DESIGN_HEIGHT;
      this.baseScale = this.viewH / Math.max(100, this.roomHeightPx);
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this._clampPan();

      this.roomItems = [];
      const itemsList = data.Items || [];
      for (let i = 0; i < itemsList.length; i++) {
        const d = itemsList[i];
        const imgPath = `art/items/${d.Id}.png`;
        const im = this.images[imgPath];
        if (!im) continue;
        this.roomItems.push(this._createRoomItem(d, im, imgPath, i + 1));
      }

      this.totalItems = Math.max(1, this.roomItems.length);
      this.collectedItems = 0;
      this.completedBaskets = 0;
      this.egoUseCount = 0;
      this.egoItems = [];
      this._pendingEgoItems = [];
      this.tray = [];
      UI.hideTrayLabel(true);
      this.unlockedTraySlots = this.customLevelMode
        ? Math.max(1, Math.min(BALANCE.maxTraySlots, Number(this.customConfig.initialUnlockedTraySlots) || BALANCE.initialUnlockedTraySlots))
        : BALANCE.initialUnlockedTraySlots;

      this.nextMilestoneIdx = 0;
      this.lastMilestoneVal = 0;
      this.comboStreak = 0;
      this.lastBasketPickSec = -10;
      this.onFireChain = 0;
      this.onFireLastTapSec = -10;
      this.onFireLastWord = -1;
      this._fbIdleSec = 0;
      this._fbHasTapped = false;
      this._fbAfterTrayShrink = false;
      this._fbNextAllowedSec = 0;
      this._fbLastPick = -1;
      this._fbMatchStreak = 0;
      this._fbHintCountAtLastTap = 0;
      this._idleHintShownCount = 0;
      this._trayWasInDanger = false;

      const snap = !this.customLevelMode && shouldResume ? this._readLevelProgress() : null;
      const validSnap =
        snap &&
        snap.level === lv &&
        snap.totalItems === this.roomItems.length &&
        Array.isArray(snap.baskets) &&
        Array.isArray(snap.orderQueue);

      let hasResumedWork = false;
      if (validSnap) {
        const collectedSet = new Set(Array.isArray(snap.collectedOrders) ? snap.collectedOrders : []);
        for (let i = 0; i < this.roomItems.length; i++) {
          const it = this.roomItems[i];
          if (it && collectedSet.has(it.sortOrder)) {
            it.collected = true;
            this.collectedItems++;
          }
        }
        this.completedBaskets = Math.max(0, Number(snap.completedBaskets) || 0);
        this.egoUseCount = Math.max(0, Number(snap.egoUseCount) || 0);
        this.unlockedTraySlots = Math.max(
          BALANCE.initialUnlockedTraySlots,
          Math.min(BALANCE.maxTraySlots, Number(snap.unlockedTraySlots) || BALANCE.initialUnlockedTraySlots)
        );
        this.nextMilestoneIdx = Math.max(0, Number(snap.nextMilestoneIdx) || 0);
        this.lastMilestoneVal = Math.max(0, Number(snap.lastMilestoneVal) || 0);

        this.orderQueue = snap.orderQueue.map((o) => ({ Type: o.Type, Count: o.Count }));
        this.baskets = [];
        for (let i = 0; i < BALANCE.maxBaskets; i++) {
          const sb = snap.baskets[i];
          if (sb) {
            this.baskets.push({
              unlocked: !!sb.unlocked,
              hasOrder: !!sb.hasOrder,
              categoryType: Number(sb.categoryType) || 0,
              targetCount: Number(sb.targetCount) || 0,
              collectedCount: Math.max(0, Number(sb.collectedCount) || 0),
              pendingCount: 0,
              completing: false,
            });
          } else {
            this.baskets.push({
              unlocked: i < 2,
              hasOrder: false,
              categoryType: 0,
              targetCount: 0,
              collectedCount: 0,
              pendingCount: 0,
              completing: false,
            });
          }
        }

        const hydrateEntry = (raw, withInFlight) => {
          if (!raw || !raw.imgSrc) return null;
          const im = this.images[raw.imgSrc];
          if (!im) return null;
          const entry = {
            categoryType: Number(raw.categoryType) || 0,
            img: im,
            imgSrc: raw.imgSrc,
            mirrorX: !!raw.mirrorX,
            mirrorY: !!raw.mirrorY,
            reserved: false,
          };
          if (withInFlight) entry.inFlight = false;
          return entry;
        };

        if (Array.isArray(snap.tray)) {
          for (let i = 0; i < snap.tray.length && this.tray.length < this.unlockedTraySlots; i++) {
            const e = hydrateEntry(snap.tray[i], true);
            if (e) this.tray.push(e);
          }
        }
        if (Array.isArray(snap.egoItems)) {
          for (let i = 0; i < snap.egoItems.length; i++) {
            const e = hydrateEntry(snap.egoItems[i], false);
            if (e) this.egoItems.push(e);
          }
        }

        hasResumedWork =
          this.collectedItems > 0 ||
          this.completedBaskets > 0 ||
          this.tray.length > 0 ||
          this.egoItems.length > 0;
      } else {
        // 1:1 Demo/image.png: all 3 cardboard order boxes open from Level 1
        this.orderQueue = (data.Orders || []).map((o) => ({ Type: o.Type, Count: o.Count }));
        const unlockedBasketsCount = this.customLevelMode
          ? Math.max(1, Math.min(BALANCE.maxBaskets, Number(this.customConfig.initialUnlockedBaskets) || 3))
          : 3;
        this.baskets = [];
        for (let i = 0; i < BALANCE.maxBaskets; i++) {
          const unlocked = i < unlockedBasketsCount;
          const ab = {
            unlocked,
            hasOrder: false,
            categoryType: 0,
            targetCount: 0,
            collectedCount: 0,
            pendingCount: 0,
            completing: false,
          };
          this.baskets.push(ab);
          if (ab.unlocked) this._assignNextOrder(i, false);
        }
      }

      UI.setDifficultyTheme(data.Difficulty || 0);
      UI.setLevelNumber(this.customLevelMode ? (data.LevelLabel || "PSD") : lv);
      UI.setCoins(this.coins, false);
      UI.setVignette(false);

      const timerActive = this.customLevelMode
        ? !!this.customConfig.enableTimer && (data.TimeLimit || 0) > 0
        : !!BALANCE.isLevelTimerActive && (data.TimeLimit || 0) > 0;
      this.hasTimer = timerActive;
      this.timerStarted = false;
      this.remainingTime = this.hasTimer
        ? (this.customLevelMode ? Math.max(10, data.TimeLimit || 90) : Math.max(120, data.TimeLimit || 300))
        : 0;
      if (validSnap && this.hasTimer && typeof snap.remainingTime === "number" && snap.remainingTime > 0) {
        this.remainingTime = Math.max(1, snap.remainingTime);
        this.timerStarted = !!snap.timerStarted;
      }
      UI.setTimer(this.hasTimer, this.remainingTime);

      this._refreshBasketsUI();
      if (this.egoItems.length > 0) {
        UI.setTrayEgoShifted(true);
        UI.showEgoBucket(this.egoItems, false, null);
      } else {
        UI.hideEgoPopup();
        UI.setTrayEgoShifted(false);
      }
      this._refreshTrayUI();
      this._grantUnlockedBoosters(lv);
      this._refreshBoostersUI(lv >= 2);

      this.magicHandArmed = false;
      this.magicHandTargets.clear();
      this.tapTutActive = false;
      this.pinchTutActive = false;
      this.activeBoosterTut = null;
      this.idleHintTimer = 0;
      this.idleHintItem = null;
      this.pullingQueueBusy = false;
      this.activeFlights = 0;
      this.isPaused = false;
      this.levelEnded = false;
      this.modalOpen = false;
      this.isPlaying = true;

      if (window.Lv1Story) window.Lv1Story.reset();
      if (window.CatEndings) window.CatEndings.reset();
      if (window.DemoVariants) window.DemoVariants.init(this);

      this._saveLevelProgress();
      AudioSvc.playLevelMusic();

      const finishReveal = async () => {
        await UI.exitLoading(wasHidden ? 130 : 40);
        if (hasResumedWork) {
          if (this._canPullAnyFromEgoOrTray()) this._pullFromEgoAndTray();
          else this._checkEnd();
        }
      };

      if (this.customLevelMode) {
        await finishReveal();
      } else if (hasResumedWork) {
        await finishReveal();
      } else if (lv === 1 && window.DemoVariants && window.DemoVariants.active) {
        await finishReveal();
      } else if (lv === 1 && window.Lv1Story) {
        window.Lv1Story.setupOpening(this);
        await finishReveal();
      } else if (lv === 1) {
        await finishReveal();
        Tween.delayedCall(0.45, () => {
          if (this.isPlaying && !this.levelEnded && this.currentLevel === 1) {
            this._startLevel1TapTutorial();
          }
        });
      } else if (lv === 2) {
        await finishReveal();
        Tween.delayedCall(0.45, () => {
          if (this.isPlaying && !this.levelEnded && this.currentLevel === 2) {
            this.pinchTutActive = true;
            UI.showPinchTutorial("Pinch with two fingers\nto zoom in!");
          }
        });
      } else {
        await finishReveal();
        Tween.delayedCall(0.32, () => {
          if (!this.isPlaying || this.levelEnded) return;
          this.playRoomTour();
          Tween.delayedCall(1.60, () => {
            if (this.isPlaying && !this.levelEnded) {
              this._tryStartBoosterUnlockTutorial();
            }
          });
        });
      }
    }

    _createRoomItem(data, img, imgSrc, sortOrder) {
      const dash = data.Id.indexOf("-");
      const cat = parseInt(dash > 0 ? data.Id.slice(0, dash) : data.Id, 10) || 0;
      const sx = Math.abs(data.ScaleX) < 0.01 ? 1 : data.ScaleX;
      const sy = Math.abs(data.ScaleY) < 0.01 ? 1 : data.ScaleY;
      const rad = (data.Angle * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);

      const mf = (this.artCfg.manifest || {})[imgSrc];
      const origW = mf ? mf.w : img.naturalWidth;
      const origH = mf ? mf.h : img.naturalHeight;
      const roomBaseW = origW * 0.5;
      const roomBaseH = origH * 0.5;

      const shape = this.shapes[data.Id] || null;
      const item = {
        data,
        id: data.Id,
        img,
        imgSrc,
        categoryType: cat,
        sortOrder,
        collected: false,
        scaleX: sx,
        scaleY: sy,
        angleDeg: data.Angle || 0,
        cosA,
        sinA,
        roomBaseW,
        roomBaseH,
        shape,
        coverPts: null,
        animScaleX: 1,
        animScaleY: 1,
        animAngleOffset: 0,
        redFlash: 0,
        tutorialGlow: false,
        magnifierMarked: false,
        animToken: {},
      };
      item.coverPts = this._buildCoverSamplePoints(item);
      return item;
    }

    _roomToItemLocal(item, rx, ry) {
      const dx = rx - item.data.X;
      const dy = ry - item.data.Y;
      const ux = dx * item.cosA + dy * item.sinA;
      const uy = -dx * item.sinA + dy * item.cosA;
      return { x: ux / item.scaleX, y: uy / item.scaleY };
    }

    _itemLocalToRoom(item, lx, ly) {
      const sx = lx * item.scaleX;
      const sy = ly * item.scaleY;
      return {
        x: item.data.X + sx * item.cosA - sy * item.sinA,
        y: item.data.Y + sx * item.sinA + sy * item.cosA,
      };
    }

    _hitTestItem(item, rx, ry, useImgOnly = false) {
      if (item.collected) return false;
      const lp = this._roomToItemLocal(item, rx, ry);
      if (item.shape) {
        const poly = useImgOnly ? item.shape.img : item.shape.hit;
        const b = useImgOnly ? item.shape.imgBounds : item.shape.hitBounds;
        if (poly && b) {
          if (!pointInBounds(lp.x, lp.y, b)) return false;
          return pointInPolygon(lp.x, lp.y, poly);
        }
      }
      const hw = item.roomBaseW * 0.5;
      const hh = item.roomBaseH * 0.5;
      return Math.abs(lp.x) <= hw && Math.abs(lp.y) <= hh;
    }

    _distanceToItem(item, rx, ry) {
      if (item.collected) return Infinity;
      const lp = this._roomToItemLocal(item, rx, ry);
      const avgS = (Math.abs(item.scaleX) + Math.abs(item.scaleY)) * 0.5;
      if (item.shape && item.shape.hit) {
        return distanceToPolygon(lp.x, lp.y, item.shape.hit) * avgS;
      }
      const dx = Math.max(0, Math.abs(lp.x) - item.roomBaseW * 0.5);
      const dy = Math.max(0, Math.abs(lp.y) - item.roomBaseH * 0.5);
      return Math.hypot(dx, dy) * avgS;
    }

    _buildCoverSamplePoints(item) {
      const pts = [];
      const poly = item.shape && item.shape.img ? item.shape.img : null;
      const b = item.shape && item.shape.imgBounds ? item.shape.imgBounds : null;
      const minX = b ? b.minX : -item.roomBaseW * 0.42;
      const maxX = b ? b.maxX : item.roomBaseW * 0.42;
      const minY = b ? b.minY : -item.roomBaseH * 0.42;
      const maxY = b ? b.maxY : item.roomBaseH * 0.42;

      for (let gy = 0; gy < COVER_GRID; gy++) {
        const ly = minY + ((gy + 0.5) / COVER_GRID) * (maxY - minY);
        for (let gx = 0; gx < COVER_GRID; gx++) {
          const lx = minX + ((gx + 0.5) / COVER_GRID) * (maxX - minX);
          if (!poly || pointInPolygon(lx, ly, poly)) {
            pts.push(this._itemLocalToRoom(item, lx, ly));
          }
        }
      }
      if (pts.length === 0) pts.push({ x: item.data.X, y: item.data.Y });
      return pts;
    }

    isItemCovered(item) {
      if (!item || item.collected) return false;
      if (window.DemoVariants && window.DemoVariants.isItemBlocked(item)) return true;
      const pts = item.coverPts;
      let covered = 0;
      for (let p = 0; p < pts.length; p++) {
        const px = pts[p].x, py = pts[p].y;
        for (let j = item.sortOrder; j < this.roomItems.length; j++) {
          const upper = this.roomItems[j];
          if (upper && !upper.collected && this._hitTestItem(upper, px, py, true)) {
            covered++;
            break;
          }
        }
      }
      const threshold =
        this.customLevelMode && typeof this.customConfig.coverThreshold === "number"
          ? this.customConfig.coverThreshold
          : COVER_THRESHOLD;
      return covered / pts.length >= threshold;
    }

    _playCannotMoveShake(item) {
      Tween.killTarget(item.animToken);
      item.redFlash = 0.55;
      const seq = Tween.sequence(item.animToken);
      seq.insert(0, {
        duration: 0.06,
        ease: Tween.Ease.OutQuad,
        onUpdate: (v) => {
          item.animScaleX = Tween.lerp(1, 1.07, v);
          item.animScaleY = Tween.lerp(1, 0.93, v);
        },
      });
      seq.insert(0.06, {
        duration: 0.14,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          item.animScaleX = Tween.lerp(1.07, 1, v);
          item.animScaleY = Tween.lerp(0.93, 1, v);
        },
      });
      seq.insert(0.03, {
        duration: 0.06,
        onUpdate: (v) => { item.animAngleOffset = Tween.lerp(0, 12, v); },
      });
      seq.insert(0.09, {
        duration: 0.07,
        onUpdate: (v) => { item.animAngleOffset = Tween.lerp(12, -9, v); },
      });
      seq.insert(0.16, {
        duration: 0.07,
        onUpdate: (v) => { item.animAngleOffset = Tween.lerp(-9, 5, v); },
      });
      seq.insert(0.23, {
        duration: 0.07,
        onUpdate: (v) => { item.animAngleOffset = Tween.lerp(5, 0, v); },
      });
      seq.insert(0, {
        duration: 0.30,
        onUpdate: (v) => { item.redFlash = 0.55 * (1 - v); },
      });
      seq.onComplete(() => {
        item.animScaleX = 1;
        item.animScaleY = 1;
        item.animAngleOffset = 0;
        item.redFlash = 0;
      });
    }

    _punchItem(item) {
      Tween.killTarget(item.animToken);
      Tween.punch(
        item.animToken,
        0.28,
        (w) => {
          item.animScaleX = 1 + w * 0.16;
          item.animScaleY = 1 + w * 0.16;
        },
        () => {
          item.animScaleX = 1;
          item.animScaleY = 1;
        }
      );
    }

    _bindRoomPointerAndGestures() {
      const c = this.roomCanvas;
      const pointers = new Map();
      let dragging = false;
      let dragMoved = false;
      let downX = 0, downY = 0;
      let lastX = 0, lastY = 0;
      let lastPinchDist = 0;

      const localXY = (e) => {
        const r = UI.shellRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };

      c.addEventListener("wheel", (e) => {
        e.preventDefault();
        if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen || this.tapTutActive) return;
        if (window.Lv1Story && window.Lv1Story.isOpeningActive()) return;
        this._resetIdleHint();
        const p = localXY(e);
        const delta = -Math.sign(e.deltaY) * 0.18;
        this.zoomAround(this.zoom + delta, p.x, p.y);
        if (this.zoom >= 1.15) this._dismissPinchTutorial();
      }, { passive: false });

      c.addEventListener("pointerdown", (e) => {
        if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen) return;
        const p = localXY(e);
        try { c.setPointerCapture(e.pointerId); } catch (_) {}
        pointers.set(e.pointerId, p);
        this._resetIdleHint();

        if (pointers.size === 1) {
          dragging = true;
          dragMoved = false;
          downX = lastX = p.x;
          downY = lastY = p.y;
        } else if (pointers.size === 2) {
          dragging = false;
          const pts = Array.from(pointers.values());
          lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      });

      c.addEventListener("pointermove", (e) => {
        if (!pointers.has(e.pointerId)) return;
        const p = localXY(e);
        pointers.set(e.pointerId, p);

        const allowGestures = !this.tapTutActive && !(window.Lv1Story && window.Lv1Story.isOpeningActive());
        if (pointers.size === 2 && allowGestures) {
          const pts = Array.from(pointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (lastPinchDist > 5) {
            const delta = (dist - lastPinchDist) / 210;
            const cx = (pts[0].x + pts[1].x) * 0.5;
            const cy = (pts[0].y + pts[1].y) * 0.5;
            this.zoomAround(this.zoom + delta, cx, cy);
            if (this.zoom >= 1.15) this._dismissPinchTutorial();
          }
          lastPinchDist = dist;
          dragMoved = true;
          return;
        }

        if (dragging && pointers.size === 1 && allowGestures) {
          const dx = p.x - lastX;
          const dy = p.y - lastY;
          if (Math.hypot(p.x - downX, p.y - downY) > 9) {
            dragMoved = true;
            Tween.killTarget(this._tourToken);
          }
          if (dragMoved) {
            this.panX += dx;
            this.panY += dy;
            this._clampPan();
            UI.updateTutorialFollow();
          }
          lastX = p.x;
          lastY = p.y;
        }
      });

      const endPtr = (e) => {
        if (!pointers.has(e.pointerId)) return;
        const p = localXY(e);
        pointers.delete(e.pointerId);
        if (pointers.size === 0) {
          if (dragging && !dragMoved) {
            this._handleRoomTap(p.x, p.y);
          }
          dragging = false;
        }
      };
      c.addEventListener("pointerup", endPtr);
      c.addEventListener("pointercancel", endPtr);
    }

    _handleRoomTap(sx, sy) {
      if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen) return;
      if (window.Lv1Story && window.Lv1Story.isOpeningActive()) {
        window.Lv1Story.handleRoomTap(this, sx, sy);
        return;
      }
      if (sy < 208 && !this.tapTutActive) return;

      VFX.playTouch(sx, sy);
      if (this.activeBoosterTut && !(this.activeBoosterTut === "hand" && this.magicHandArmed)) return;

      const rp = this.screenToRoom(sx, sy);

      if (this.magicHandArmed) {
        const hit = this._findMagicHandHit(rp.x, rp.y);
        if (!hit) {
          // 1:1 TidyRoomGameManager.cs: empty tap cancels Magic Hand without spending a charge!
          this._disarmMagicHand();
          if (this.activeBoosterTut === "hand") {
            UI.showTapTutorial(
              this.t("MAGIC_HAND_TUTORIAL", "Pick any item you want!"),
              () => UI.getBoosterPos("hand"),
              false,
              false,
              46
            );
          }
          AudioSvc.playSfx("ButtonClick", 0.55);
          return;
        }
        this._executeMagicHandPick(hit);
        return;
      }

      if (window.DemoVariants && window.DemoVariants.handleRoomTap(this, rp.x, rp.y, sx, sy)) {
        return;
      }

      const cand = this._resolveRoomTapCandidate(rp.x, rp.y);
      if (!cand) {
        AudioSvc.playSfx("TapMiss", 0.45);
        return;
      }

      if (this.tapTutActive && this.baskets[0] && this.baskets[0].hasOrder) {
        if (cand.categoryType !== this.baskets[0].categoryType) return;
      }

      if (this.isItemCovered(cand)) {
        AudioSvc.playSfx("Deny", 0.78);
        AudioSvc.vibrate(20);
        this._playCannotMoveShake(cand);
        const sp = this.roomToScreen(cand.data.X, cand.data.Y);
        VFX.playBlockedCross(sp.x, sp.y);
        UI.showToast(this.t("ROOM_TOAST_COVERED", "Something is on top of it"));
        return;
      }

      this._collectRoomItem(cand);
    }

    _resolveRoomTapCandidate(rx, ry) {
      let topDirect = null;
      for (let i = this.roomItems.length - 1; i >= 0; i--) {
        const it = this.roomItems[i];
        if (!it || it.collected) continue;
        if (window.DemoVariants && window.DemoVariants.isItemBlocked(it)) continue;
        if (this._hitTestItem(it, rx, ry, false)) {
          topDirect = it;
          break;
        }
      }
      if (topDirect && !this.isItemCovered(topDirect)) return topDirect;

      // 1:1 CollectManager.FindSmartTouchItem: Smart Touch chỉ bắt item thuộc giỏ Order (wanted)
      // và không bị đè, tuyệt đối không tự bẻ sang item rác đẩy lên khay Tray.
      const smartRadius = 30 / Math.max(1, this.zoom);
      let bestWanted = null, dWanted = smartRadius;
      for (let i = this.roomItems.length - 1; i >= 0; i--) {
        const it = this.roomItems[i];
        if (!it || it.collected || this.isItemCovered(it)) continue;
        if (this._findMatchingBasketIndex(it.categoryType) < 0) continue;
        const d = this._distanceToItem(it, rx, ry);
        if (d <= smartRadius && d < dWanted) {
          dWanted = d;
          bestWanted = it;
        }
      }
      return bestWanted || topDirect;
    }

    _findMatchingBasketIndex(catType) {
      for (let i = 0; i < this.baskets.length; i++) {
        const ab = this.baskets[i];
        if (
          ab.unlocked &&
          ab.hasOrder &&
          !ab.completing &&
          ab.categoryType === catType &&
          ab.collectedCount + ab.pendingCount < ab.targetCount
        ) {
          return i;
        }
      }
      return -1;
    }

    _getItemFlightOpts(item, selectPop = true) {
      const s = this.baseScale * this.zoom;
      const dw = (item.roomBaseW || 60) * s * Math.abs((item.scaleX || 1) * (item.animScaleX || 1));
      const dh = (item.roomBaseH || 60) * s * Math.abs((item.scaleY || 1) * (item.animScaleY || 1));
      return {
        startSize: Math.max(18, Math.max(dw, dh)),
        startRot: -(((item.angleDeg || 0) + (item.animAngleOffset || 0)) * Math.PI) / 180,
        selectPop,
      };
    }

    _getItemCheckmarkScreenPos(item) {
      const rc = this._getItemRoomCenter(item);
      const sp = this.roomToScreen(rc.x, rc.y);
      const w = this.viewW || 390;
      const h = this.viewH || 844;
      return {
        x: Math.max(28, Math.min(w - 28, sp.x)),
        y: Math.max(72, Math.min(h - 96, sp.y)),
      };
    }

    _collectRoomItem(item) {
      if (!item || item.collected || this.levelEnded) return;
      this.timerStarted = true;

      const startScreen = this.roomToScreen(item.data.X, item.data.Y);
      const checkPos = this._getItemCheckmarkScreenPos(item);
      const flightOpts = this._getItemFlightOpts(item, true);
      const mirrorX = item.scaleX < 0;
      const mirrorY = item.scaleY < 0;
      const wasAided = !!item.magnifierMarked;
      const basketIdx = this._findMatchingBasketIndex(item.categoryType);

      if (basketIdx >= 0) {
        item.collected = true;
        item.tutorialGlow = false;
        item.magnifierMarked = false;
        this.collectedItems++;
        this._checkProgressMilestone();
        this._refreshLevel1TapTutorial();
        this._dismissPinchTutorial();

        VFX.playPickCheckmark(checkPos.x, checkPos.y);

        if (this._clockSec - this.lastBasketPickSec <= 3.6) {
          this.comboStreak++;
        } else {
          this.comboStreak = 1;
        }
        this.lastBasketPickSec = this._clockSec;
        const comboPitch = Math.min(1.32, 1.0 + (this.comboStreak - 1) * 0.045);
        this._onFeedbackItemPicked(checkPos.x, checkPos.y - 26, true, wasAided);
        AudioSvc.vibrate(12);

        const ab = this.baskets[basketIdx];
        ab.pendingCount++;
        this.activeFlights++;
        this._saveLevelProgress();
        const mouth = UI.getBasketMouthPos(basketIdx);

        AudioSvc.playSfx("ItemTapBasket", 0.82, comboPitch);
        VFX.playBasketFlight(
          item.img,
          startScreen.x,
          startScreen.y,
          mouth.x,
          mouth.y,
          mirrorX,
          () => {
            this.activeFlights = Math.max(0, this.activeFlights - 1);
            this._onItemArrivedBasket(basketIdx, comboPitch);
          },
          mirrorY,
          () => UI.getBasketMouthPos(basketIdx),
          flightOpts
        );
        return;
      }

      if (this.tray.length >= this.unlockedTraySlots) {
        if (!this._isSettled()) {
          AudioSvc.playSfx("Deny", 0.72);
          this._playCannotMoveShake(item);
          return;
        }
        AudioSvc.playSfx("Deny", 0.8);
        this.triggerFail(false);
        return;
      }

      item.collected = true;
      item.tutorialGlow = false;
      item.magnifierMarked = false;
      this.collectedItems++;
      this._checkProgressMilestone();
      this._refreshLevel1TapTutorial();
      this._dismissPinchTutorial();
      this.comboStreak = 0;
      this._onFeedbackItemPicked(checkPos.x, checkPos.y - 26, false, wasAided);

      const entry = {
        categoryType: item.categoryType,
        img: item.img,
        imgSrc: item.imgSrc,
        mirrorX,
        mirrorY,
        inFlight: true,
        reserved: false,
      };
      this.tray.push(entry);
      const slotIdx = this.tray.length - 1;
      const slotPos = UI.getTraySlotPos(slotIdx);

      this.activeFlights++;
      this._saveLevelProgress();
      const trayPitch = 0.95 + Math.min(slotIdx, 6) * 0.032;
      AudioSvc.playSfx("ItemTapTray", 0.70, trayPitch);
      AudioSvc.vibrate(10);
      VFX.playTrayFlight(item.img, startScreen.x, startScreen.y, slotPos.x, slotPos.y, mirrorX, () => {
        entry.inFlight = false;
        this.activeFlights = Math.max(0, this.activeFlights - 1);
        AudioSvc.playSfx("ItemLandTray", 0.56, trayPitch * 0.97);
        this._refreshTrayUI();
        const liveIdx = this.tray.indexOf(entry);
        if (liveIdx >= 0) {
          UI.playTraySlotLand(liveIdx);
          UI.showTrayLabel(liveIdx, this.getCategoryName(entry.categoryType));
        }
        const free = this.unlockedTraySlots - this.tray.length;
        if (free === 1 && !this._canPullAnyFromEgoOrTray()) {
          AudioSvc.playSfx("TrayDanger", 0.72);
          AudioSvc.vibrate(18);
          UI.showToast(this.t("ROOM_TOAST_ONE_SLOT_LEFT", "One Slot Left!"), { variant: "one_slot_left" });
        }
        this._checkEnd();
      }, mirrorY, () => {
        const liveIdx = this.tray.indexOf(entry);
        return UI.getTraySlotPos(liveIdx >= 0 ? liveIdx : slotIdx);
      }, flightOpts);
    }

    _onItemArrivedBasket(basketIdx, comboPitch = 1.0) {
      const ab = this.baskets[basketIdx];
      if (!ab) return;
      ab.pendingCount = Math.max(0, ab.pendingCount - 1);
      ab.collectedCount++;

      AudioSvc.playSfx("ItemLandBasket", 0.85, comboPitch);
      UI.setBasketCount(basketIdx, ab.collectedCount, ab.targetCount);
      UI.playBasketLand(basketIdx);

      if (ab.collectedCount >= ab.targetCount && !ab.completing) {
        ab.completing = true;
        this.completedBaskets++;
        this._refreshLevel1TapTutorial();

        AudioSvc.playSfx("BasketComplete", 0.9);
        AudioSvc.vibrate(22);

        UI.playBasketComplete(basketIdx, () => {
          ab.completing = false;
          ab.hasOrder = false;
          if (this._assignNextOrder(basketIdx, true)) {
            this._refreshBasketsUI();
            this._saveLevelProgress();
            this._pullFromEgoAndTray();
          } else {
            this._refreshBasketsUI();
            this._saveLevelProgress();
            this._checkEnd();
          }
        });
      } else {
        this._saveLevelProgress();
        this._checkEnd();
      }
    }

    _assignNextOrder(basketIdx, animate) {
      if (this.orderQueue.length === 0) return false;
      const ord = this.orderQueue.shift();
      const ab = this.baskets[basketIdx];
      ab.hasOrder = true;
      ab.categoryType = ord.Type;
      ab.targetCount = ord.Count;
      ab.collectedCount = 0;
      ab.pendingCount = 0;
      ab.completing = false;

      if (animate) {
        AudioSvc.playSfx("BasketAppear", 0.72);
        this._refreshBasketsUI();
        UI.playBasketNewOrder(basketIdx);
      }
      return true;
    }

    _pullFromEgoAndTray() {
      if (this.pullingQueueBusy) {
        this._pullPendingRecheck = true;
        return;
      }
      this.pullingQueueBusy = true;
      this._pullPendingRecheck = false;

      const step = () => {
        if (this.levelEnded) {
          this.pullingQueueBusy = false;
          this._pullPendingRecheck = false;
          return;
        }
        for (let e = 0; e < this.egoItems.length; e++) {
          const egoIt = this.egoItems[e];
          if (egoIt.reserved) continue;
          const bIdx = this._findMatchingBasketIndex(egoIt.categoryType);
          if (bIdx < 0) continue;

          egoIt.reserved = true;
          this.baskets[bIdx].pendingCount++;
          this.activeFlights++;
          const startPos = UI.getEgoMouthPos();
          const mouthPos = UI.getBasketMouthPos(bIdx);
          this.egoItems.splice(e, 1);
          this._refreshEgoUI();
          this._saveLevelProgress();

          AudioSvc.playSfx("TrayPullToBasket", 0.74, 1.06);
          VFX.playBasketFlight(egoIt.img, startPos.x, startPos.y, mouthPos.x, mouthPos.y, egoIt.mirrorX, () => {
            this.activeFlights = Math.max(0, this.activeFlights - 1);
            this._onItemArrivedBasket(bIdx, 1.10);
          }, egoIt.mirrorY, () => UI.getBasketMouthPos(bIdx), { startSize: VFX.w * 0.085, selectPop: false });
          Tween.delayedCall(0.09, step);
          return;
        }

        for (let t = 0; t < this.tray.length; t++) {
          const ent = this.tray[t];
          if (ent.reserved || ent.inFlight) continue;
          const bIdx = this._findMatchingBasketIndex(ent.categoryType);
          if (bIdx < 0) continue;

          ent.reserved = true;
          this.baskets[bIdx].pendingCount++;
          this.activeFlights++;
          const startPos = UI.getTraySlotPos(t);
          const mouthPos = UI.getBasketMouthPos(bIdx);

          this.tray.splice(t, 1);
          if (this._trayWasInDanger && this.tray.length < this.unlockedTraySlots - 1) {
            this._trayWasInDanger = false;
            this._fbAfterTrayShrink = true;
          }
          UI.hideTrayLabel();
          this._refreshTrayUI();
          this._saveLevelProgress();
          UI.playTraySmoothShift(t, this.tray.length);

          AudioSvc.playSfx("TrayPullToBasket", 0.74, 1.02);
          VFX.playBasketFlight(ent.img, startPos.x, startPos.y, mouthPos.x, mouthPos.y, ent.mirrorX, () => {
            this.activeFlights = Math.max(0, this.activeFlights - 1);
            this._onItemArrivedBasket(bIdx, 1.08);
          }, ent.mirrorY, () => UI.getBasketMouthPos(bIdx), { startSize: VFX.w * 0.078, selectPop: false });
          Tween.delayedCall(0.09, step);
          return;
        }

        if (this._pullPendingRecheck) {
          this._pullPendingRecheck = false;
          Tween.delayedCall(0.05, step);
          return;
        }
        this.pullingQueueBusy = false;
        this._checkEnd();
      };

      Tween.delayedCall(0.10, step);
    }

    _refreshBasketsUI() {
      UI.updateBaskets(this.baskets, BALANCE.unlockBasketCost, this.orderQueue.length, (id) =>
        this.getCategoryName(id)
      );
    }

    _refreshTrayUI() {
      if (this.tray.length >= this.unlockedTraySlots - 1) {
        this._trayWasInDanger = true;
      }
      UI.updateTray(this.tray, this.unlockedTraySlots, BALANCE.unlockTraySlotCost);
      this._updateVignette();
    }

    _refreshEgoUI() {
      if (this.egoItems.length > 0) {
        UI.showEgoBucket(this.egoItems, false);
      } else {
        UI.hideEgoPopup();
        UI.hideEgoBucketAnimated();
        UI.setTrayEgoShifted(false);
      }
    }

    _canPullAnyFromEgoOrTray() {
      for (let e = 0; e < this.egoItems.length; e++) {
        const it = this.egoItems[e];
        if (!it.reserved && this._findMatchingBasketIndex(it.categoryType) >= 0) return true;
      }
      for (let t = 0; t < this.tray.length; t++) {
        const it = this.tray[t];
        if (!it.reserved && !it.inFlight && this._findMatchingBasketIndex(it.categoryType) >= 0) return true;
      }
      return false;
    }

    _isSettled() {
      if (this.activeFlights > 0 || this.pullingQueueBusy) return false;
      for (let i = 0; i < this.baskets.length; i++) {
        const ab = this.baskets[i];
        if (ab.completing || ab.pendingCount > 0) return false;
      }
      if (this._canPullAnyFromEgoOrTray()) return false;
      return true;
    }

    _isAllDone() {
      if (this.orderQueue.length > 0) return false;
      for (let i = 0; i < this.baskets.length; i++) {
        if (this.baskets[i].hasOrder || this.baskets[i].completing || this.baskets[i].pendingCount > 0) {
          return false;
        }
      }
      return true;
    }

    _checkEnd() {
      if (this.levelEnded || this.modalOpen || !this.isPlaying) return;
      if (this._canPullAnyFromEgoOrTray()) {
        this._pullFromEgoAndTray();
        return;
      }
      if (!this._isSettled()) return;
      if (this._isAllDone()) {
        this._triggerWin();
        return;
      }
      if (this.tray.length >= this.unlockedTraySlots) {
        this.triggerFail(false);
      }
    }

    _updateVignette() {
      const trayDanger = this.unlockedTraySlots - this.tray.length === 1;
      const timeDanger = this.hasTimer && this.remainingTime > 0 && this.remainingTime <= 15;
      UI.setVignette(trayDanger || timeDanger);
    }

    // 1:1 LevelFeedbackManager::OnItemPicked -> OnFireFeedback -> ItemFeedback (libil2cpp.so)
    _onFeedbackItemPicked(x, y, isMatch, isAided) {
      const isHintClear = !this.idleHintItem && this._idleHintShownCount === this._fbHintCountAtLastTap;
      this._fbHintCountAtLastTap = this._idleHintShownCount;
      const takenByOnFire = this._checkOnFireFeedback(x, y, isMatch);
      this._checkItemFeedback(x, y, isMatch, isHintClear, isAided, takenByOnFire);
    }

    // OnFireFeedback::OnItemPicked: 3 rapid matching picks within ONFIRE_CHAIN_WINDOW_SEC
    _checkOnFireFeedback(x, y, isMatch) {
      if (!isMatch) {
        this.onFireChain = 0;
        return false;
      }
      const now = this._clockSec;
      if (this.onFireChain >= 1 && now - this.onFireLastTapSec <= ONFIRE_CHAIN_WINDOW_SEC) {
        this.onFireChain++;
        this.onFireLastTapSec = now;
        if (this.onFireChain % ONFIRE_CHAIN_LENGTH !== 0) return false;
        const n = ONFIRE_KEYS.length;
        let idx = Math.floor(Math.random() * (this.onFireLastWord >= 0 ? n - 1 : n));
        if (this.onFireLastWord >= 0 && idx >= this.onFireLastWord) idx++;
        this.onFireLastWord = idx;
        const pair = ONFIRE_KEYS[idx];
        VFX.playOnFireBanner(this.t(pair[0], pair[1]), x, y);
        AudioSvc.playSfx(
          "OnFire",
          0.88,
          Math.min(1.28, 1.02 + Math.floor(this.onFireChain / ONFIRE_CHAIN_LENGTH) * 0.05)
        );
        return true;
      }
      this.onFireChain = 1;
      this.onFireLastTapSec = now;
      return false;
    }

    // ItemFeedback::OnItemPicked: triggers on match after >=FEEDBACK_IDLE_DELAY_SEC idle, tray shrink, or every FEEDBACK_STREAK_STEP matches
    // Shared non-repeating pool: 6 praise words + thumbs_up + clapping_hands
    _checkItemFeedback(x, y, isMatch, isHintClear, isAided, isTakenByOnFire) {
      const isAfterIdle = this._fbHasTapped && this._fbIdleSec >= FEEDBACK_IDLE_DELAY_SEC;
      const wasAfterTrayShrink = this._fbAfterTrayShrink;
      this._fbAfterTrayShrink = false;
      this._fbHasTapped = true;
      this._fbIdleSec = 0;

      if (!isMatch) {
        this._fbMatchStreak = 0;
        return false;
      }
      this._fbMatchStreak++;
      if (isTakenByOnFire) return false;

      const isStreakTrigger = this._fbMatchStreak % FEEDBACK_STREAK_STEP === 0;
      const shouldShow =
        wasAfterTrayShrink ||
        (isAfterIdle && isHintClear && !isAided) ||
        (isStreakTrigger && !isAided);
      if (!shouldShow) return false;

      const now = this._clockSec;
      if (now < this._fbNextAllowedSec) return false;
      this._fbNextAllowedSec = now + FEEDBACK_COOLDOWN_SEC;

      const poolSize = PRAISE_KEYS.length + 2;
      let pick = Math.floor(Math.random() * (this._fbLastPick >= 0 ? poolSize - 1 : poolSize));
      if (this._fbLastPick >= 0 && pick >= this._fbLastPick) pick++;
      this._fbLastPick = pick;

      if (pick < PRAISE_KEYS.length) {
        const pair = PRAISE_KEYS[pick];
        VFX.playPraiseWord(this.t(pair[0], pair[1]), x, y, pick);
      } else if (pick === PRAISE_KEYS.length) {
        VFX.playEmojiFeedback(false, x, y);
      } else {
        VFX.playEmojiFeedback(true, x, y);
      }
      AudioSvc.playSfx("ComboPraise", 0.78, 1.04);
      return true;
    }

    _checkProgressMilestone() {
      if (this.nextMilestoneIdx >= PROGRESS_MILESTONES.length) return;
      const prog = this.collectedItems / Math.max(1, this.totalItems);
      let reached = -1;
      while (
        this.nextMilestoneIdx < PROGRESS_MILESTONES.length &&
        prog >= PROGRESS_MILESTONES[this.nextMilestoneIdx] - 0.0001
      ) {
        reached = this.nextMilestoneIdx;
        this.nextMilestoneIdx++;
      }
      if (reached >= 0) {
        const target = PROGRESS_MILESTONES[reached];
        AudioSvc.playSfx("ProgressMilestone", 0.68, 0.96 + reached * 0.06);
        UI.playProgressMilestone(
          this.lastMilestoneVal,
          target,
          this.t("LEVEL_FEEDBACK_BADGE_CAPTION", "Clean")
        );
        this.lastMilestoneVal = target;
      }
    }

    _isItemOnScreen(item) {
      const sp = this.roomToScreen(item.data.X, item.data.Y);
      return (
        sp.x >= this.viewW * 0.08 &&
        sp.x <= this.viewW * 0.92 &&
        sp.y >= Math.max(216, this.viewH * 0.26) &&
        sp.y <= this.viewH * 0.84
      );
    }

    _pickTutorialTarget(catType) {
      let bestScreen = null, bestFallback = null;
      let dScreen = Infinity, dFallback = Infinity;
      for (let i = 0; i < this.roomItems.length; i++) {
        const it = this.roomItems[i];
        if (!it || it.collected || it.categoryType !== catType || this.isItemCovered(it)) continue;
        const sp = this.roomToScreen(it.data.X, it.data.Y);
        const dist = Math.hypot(sp.x - this.viewW * 0.5, sp.y - this.viewH * 0.54);
        if (this._isItemOnScreen(it)) {
          if (dist < dScreen) { dScreen = dist; bestScreen = it; }
        } else if (dist < dFallback) {
          dFallback = dist; bestFallback = it;
        }
      }
      return bestScreen || bestFallback;
    }

    _clearAllTutorialGlows() {
      for (let i = 0; i < this.roomItems.length; i++) {
        if (this.roomItems[i]) this.roomItems[i].tutorialGlow = false;
      }
    }

    _startLevel1TapTutorial() {
      if (!this.baskets[0] || !this.baskets[0].hasOrder) return;
      const cat = this.baskets[0].categoryType;
      const target = this._pickTutorialTarget(cat);
      if (!target) return;
      this._clearAllTutorialGlows();
      this.idleHintItem = null;
      this.idleHintTimer = 0;
      this.tapTutActive = true;
      this.tapTutTarget = target;
      this.tapTutAliveAtStart = this.roomItems.filter((i) => !i.collected && i.categoryType === cat).length;
      target.tutorialGlow = true;
      UI.showTapTutorial(
        "Tap the highlighted item\nto fill the order!",
        () => this.getItemScreenBounds(target),
        false,
        true,
        58
      );
    }

    _refreshLevel1TapTutorial() {
      if (!this.tapTutActive) return;
      this._clearAllTutorialGlows();
      if (!this.baskets[0] || !this.baskets[0].hasOrder || this.completedBaskets > 0) {
        this.tapTutActive = false;
        this.tapTutTarget = null;
        UI.hideTutorial();
        return;
      }
      const cat = this.baskets[0].categoryType;
      const aliveNow = this.roomItems.filter((i) => !i.collected && i.categoryType === cat).length;
      const pickedSoFar = this.tapTutAliveAtStart - aliveNow;
      if (pickedSoFar >= 3) {
        UI.hideTutorialBubble();
      }
      const next = this._pickTutorialTarget(cat);
      this.tapTutTarget = next;
      if (!next) {
        this.tapTutActive = false;
        UI.hideTutorial();
        return;
      }
      next.tutorialGlow = true;
      UI.retargetTapTutorial(() => this.getItemScreenBounds(next), false);
    }

    _dismissPinchTutorial() {
      if (!this.pinchTutActive) return;
      this.pinchTutActive = false;
      UI.hideTutorial();
    }

    _grantUnlockedBoosters(lv) {
      let changed = false;
      if (lv >= BALANCE.magnifierUnlockLevel && storeGet("TR_WEB_GRANT_MAG") !== "1") {
        this.magnifierCount = Math.max(this.magnifierCount, BALANCE.initialMagnifier);
        storeSet("TR_WEB_GRANT_MAG", "1");
        changed = true;
      }
      if (lv >= BALANCE.magicHandUnlockLevel && storeGet("TR_WEB_GRANT_HAND") !== "1") {
        this.magicHandCount = Math.max(this.magicHandCount, BALANCE.initialMagicHand);
        storeSet("TR_WEB_GRANT_HAND", "1");
        changed = true;
      }
      if (lv >= BALANCE.magicWandUnlockLevel && storeGet("TR_WEB_GRANT_WAND") !== "1") {
        this.magicWandCount = Math.max(this.magicWandCount, BALANCE.initialMagicWand);
        storeSet("TR_WEB_GRANT_WAND", "1");
        changed = true;
      }
      if (changed) this.saveState();
    }

    _hasFreeBoosterTut(key) {
      return false;
    }

    _consumeFreeBoosterTut(key) {
      if (this.activeBoosterTut === key) {
        this.activeBoosterTut = null;
        UI.hideTutorial();
      }
    }

    _tryStartBoosterUnlockTutorial() {
      // Booster tutorial disabled: each unlocked booster starts with 3 charges directly (no free tutorial turn)
    }

    _resetIdleHint() {
      this.idleHintTimer = 0;
      if (this.idleHintItem) {
        this.idleHintItem.tutorialGlow = false;
        this.idleHintItem = null;
        if (!this.tapTutActive) this._clearAllTutorialGlows();
        if (!this.tapTutActive && !this.pinchTutActive && !this.activeBoosterTut) {
          UI.hideTutorial();
        }
      }
    }

    _tickIdleHint(dt) {
      const anyOverlay =
        this.tapTutActive ||
        this.pinchTutActive ||
        this.activeBoosterTut ||
        this.magicHandArmed ||
        this.modalOpen ||
        this.isPaused ||
        this.levelEnded;
      if (anyOverlay || !this.hintsEnabled) {
        this.idleHintTimer = 0;
        return;
      }
      if (this.idleHintItem) {
        if (this.idleHintItem.collected || this._findMatchingBasketIndex(this.idleHintItem.categoryType) < 0) {
          this._resetIdleHint();
        }
        return;
      }
      this.idleHintTimer += dt;
      if (this.idleHintTimer < 5.5) return;
      this.idleHintTimer = 0;
      const cand = this._findUncoveredWantedItem(false);
      if (cand && this._isItemOnScreen(cand)) {
        this._clearAllTutorialGlows();
        this.idleHintItem = cand;
        this._idleHintShownCount++;
        cand.tutorialGlow = true;
        UI.showIdleHand(() => this.roomToScreen(cand.data.X, cand.data.Y));
      }
    }

    _getBoosterUnlockLevel(key) {
      if (key === "magnifier") return BALANCE.magnifierUnlockLevel;
      if (key === "wand") return BALANCE.magicWandUnlockLevel;
      return BALANCE.magicHandUnlockLevel;
    }

    _refreshBoostersUI(animateEntrance = false) {
      const magLv = this._getBoosterUnlockLevel("magnifier");
      const wandLv = this._getBoosterUnlockLevel("wand");
      const handLv = this._getBoosterUnlockLevel("hand");
      UI.refreshBoosters(
        {
          magnifier: {
            unlocked: this.currentLevel >= magLv,
            unlockLv: magLv,
            free: this._hasFreeBoosterTut("magnifier"),
            count: this.magnifierCount,
            armed: false,
          },
          wand: {
            unlocked: this.currentLevel >= wandLv,
            unlockLv: wandLv,
            free: this._hasFreeBoosterTut("wand"),
            count: this.magicWandCount,
            armed: false,
          },
          hand: {
            unlocked: this.currentLevel >= handLv,
            unlockLv: handLv,
            free: this._hasFreeBoosterTut("hand"),
            count: this.magicHandCount,
            armed: this.magicHandArmed,
          },
        },
        animateEntrance
      );
    }

    _getItemRoomCenter(item) {
      if (!item) return { x: 0, y: 0 };
      const b = item.shape && item.shape.imgBounds ? item.shape.imgBounds : null;
      if (b) {
        return this._itemLocalToRoom(item, (b.minX + b.maxX) * 0.5, (b.minY + b.maxY) * 0.5);
      }
      return { x: item.data.X, y: item.data.Y };
    }

    _getItemScreenTarget(item) {
      const rc = this._getItemRoomCenter(item);
      const sp = this.roomToScreen(rc.x, rc.y);
      const s = this.baseScale * this.zoom;
      const b = item.shape && item.shape.imgBounds ? item.shape.imgBounds : null;
      const halfW = (b ? b.w * 0.5 : item.roomBaseW * 0.5) * Math.abs(item.scaleX) * s;
      const halfH = (b ? b.h * 0.5 : item.roomBaseH * 0.5) * Math.abs(item.scaleY) * s;
      return { x: sp.x, y: sp.y, r: Math.max(halfW, halfH), rx: rc.x, ry: rc.y };
    }

    _findUncoveredWantedItem(skipMarked = true) {
      let fallbackCovered = null;
      for (let i = this.roomItems.length - 1; i >= 0; i--) {
        const it = this.roomItems[i];
        if (!it || it.collected || it._wandTargeted) continue;
        if (skipMarked && (it.magnifierMarked || it._magnifierPending)) continue;
        if (this._findMatchingBasketIndex(it.categoryType) < 0) continue;
        if (!this.isItemCovered(it)) return it;
        if (!fallbackCovered) fallbackCovered = it;
      }
      return fallbackCovered;
    }

    onBoosterClicked(key) {
      if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen || this.tapTutActive) return;
      if (this.activeBoosterTut && this.activeBoosterTut !== key) return;

      const unlockLv = this._getBoosterUnlockLevel(key);
      if (this.currentLevel < unlockLv) {
        AudioSvc.playSfx("Deny", 0.72);
        UI.punchBooster(key);
        UI.showToast(`Reach Level ${unlockLv} to unlock!`);
        return;
      }

      this._resetIdleHint();
      this._dismissPinchTutorial();
      AudioSvc.playSfx("ButtonClick", 0.75);
      UI.punchBooster(key);

      if (key === "hand" && this.magicHandArmed) {
        this._disarmMagicHand();
        return;
      }
      if (this.magicHandArmed) this._disarmMagicHand();

      const isFree = this._hasFreeBoosterTut(key);
      const count = key === "magnifier" ? this.magnifierCount : key === "wand" ? this.magicWandCount : this.magicHandCount;
      if (!isFree && count <= 0) {
        this._openBoosterBuy(key);
        return;
      }

      if (key === "magnifier") this._useMagnifier(isFree);
      else if (key === "wand") this._useMagicWand(isFree);
      else if (key === "hand") this._armMagicHand(isFree);
    }

    _useMagnifier(isFree) {
      const target = this._findUncoveredWantedItem(true);
      if (!target) {
        const alreadyMarked = this._findUncoveredWantedItem(false);
        AudioSvc.playSfx("Deny", 0.72);
        UI.showToast(
          alreadyMarked
            ? "Needed item is already highlighted!"
            : "No matching basket order right now!"
        );
        return;
      }
      if (isFree) this._consumeFreeBoosterTut("magnifier");
      else {
        this.magnifierCount = Math.max(0, this.magnifierCount - 1);
        this.saveState();
      }
      this._refreshBoostersUI(false);

      target._magnifierPending = true;
      AudioSvc.playSfx("MagnifierStart", 0.80);
      const rc = this._getItemRoomCenter(target);
      this.focusOnRoomPoint(rc.x, rc.y, Math.max(this.zoom, 1.48));
      const fromPos = UI.getBoosterPos("magnifier");

      VFX.playMagnifierTrail(
        fromPos.x,
        fromPos.y,
        () => this._getItemScreenTarget(target),
        () => {
          target._magnifierPending = false;
          if (!target.collected) {
            target.magnifierMarked = true;
            this._punchItem(target);
            AudioSvc.playSfx("MagnifierReveal", 0.84);
          }
        }
      );
    }

    _useMagicWand(isFree) {
      const target = this._findUncoveredWantedItem(true) || this._findUncoveredWantedItem(false);
      if (!target) {
        AudioSvc.playSfx("Deny", 0.72);
        UI.showToast("No matching basket order right now!");
        return;
      }
      const bIdx = this._findMatchingBasketIndex(target.categoryType);
      if (bIdx < 0) return;

      if (isFree) this._consumeFreeBoosterTut("wand");
      else {
        this.magicWandCount = Math.max(0, this.magicWandCount - 1);
        this.saveState();
      }
      this._refreshBoostersUI(false);

      target._wandTargeted = true;
      AudioSvc.playSfx("BoosterWandStart", 0.85);
      const rc = this._getItemRoomCenter(target);
      if (!this._isItemOnScreen(target)) {
        this.focusOnRoomPoint(rc.x, rc.y, Math.max(this.zoom, 1.32));
      }

      this.activeFlights++;
      const fromPos = UI.getBoosterPos("wand");
      AudioSvc.playSfx("BoosterWandSwoosh", 0.82);
      VFX.playMagicWandStar(
        fromPos.x,
        fromPos.y,
        () => this._getItemScreenTarget(target),
        () => {
          target._wandTargeted = false;
          if (target.collected || this.levelEnded) {
            this.activeFlights = Math.max(0, this.activeFlights - 1);
            this._checkEnd();
            return;
          }
          AudioSvc.playSfx("BoosterWandHit", 0.9);
          // 1:1 BoosterEffectsView.PlayPickedPopThenInvoke: 1.0 -> 1.15 (0.10s OutQuad) -> 1.04 (0.06s InOutQuad)
          const popSeq = Tween.sequence(target.animToken);
          popSeq.append({
            duration: 0.10,
            ease: Tween.Ease.OutQuad,
            onUpdate: (v) => {
              const s = Tween.lerp(1.0, 1.15, v);
              target.animScaleX = s;
              target.animScaleY = s;
            },
          });
          popSeq.append({
            duration: 0.06,
            ease: Tween.Ease.InOutQuad,
            onUpdate: (v) => {
              const s = Tween.lerp(1.15, 1.04, v);
              target.animScaleX = s;
              target.animScaleY = s;
            },
          });
          popSeq.onComplete(() => {
            target.animScaleX = 1;
            target.animScaleY = 1;
            this.activeFlights = Math.max(0, this.activeFlights - 1);
            this._forceCollectIntoBasketOrTray(target);
          });
        }
      );
    }

    _armMagicHand(isFree) {
      const canPutInTray = this.tray.length < this.unlockedTraySlots;
      this.magicHandTargets.clear();
      for (let i = 0; i < this.roomItems.length; i++) {
        const it = this.roomItems[i];
        if (!it || it.collected) continue;
        if (canPutInTray || this._findMatchingBasketIndex(it.categoryType) >= 0) {
          this.magicHandTargets.add(it);
        }
      }
      if (this.magicHandTargets.size === 0) {
        AudioSvc.playSfx("Deny", 0.72);
        UI.showToast("No valid item to pick right now!");
        return;
      }
      this.magicHandArmed = true;
      this._armedHandIsFree = !!isFree;
      Tween.killTarget(this._magicHandDimToken);
      const fromA = this.magicHandDimAlpha;
      Tween.to({
        target: this._magicHandDimToken,
        duration: 0.20,
        ease: Tween.Ease.OutQuad,
        onUpdate: (v) => { this.magicHandDimAlpha = Tween.lerp(fromA, 0.42, v); },
      });
      if (this.activeBoosterTut === "hand") {
        UI.hideTutorial();
      }
      this._refreshBoostersUI(false);
      UI.setMagicHandArmedUI(
        true,
        this.t("MAGIC_HAND_TARGET_DESCRIPTION", "You can pick any object, even a covered one!")
      );
      AudioSvc.playSfx("MagicHandArm", 0.76);
    }

    _disarmMagicHand() {
      this.magicHandArmed = false;
      this.magicHandTargets.clear();
      Tween.killTarget(this._magicHandDimToken);
      const fromA = this.magicHandDimAlpha;
      if (fromA > 0.005) {
        Tween.to({
          target: this._magicHandDimToken,
          duration: 0.16,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => { this.magicHandDimAlpha = Tween.lerp(fromA, 0, v); },
        });
      } else {
        this.magicHandDimAlpha = 0;
      }
      UI.setMagicHandArmedUI(false);
      this._refreshBoostersUI(false);
    }

    _executeMagicHandPick(item) {
      if (!item || item.collected || this._magicHandPickingItem === item) return;
      const wasFree = !!this._armedHandIsFree;
      this._disarmMagicHand();
      if (wasFree) this._consumeFreeBoosterTut("hand");
      else {
        this.magicHandCount = Math.max(0, this.magicHandCount - 1);
        this.saveState();
      }
      this._refreshBoostersUI(false);
      AudioSvc.playSfx("MagicHandPick", 0.86);

      // 1:1 original BoosterEffectsView: rainbow ring + 1 clean pop ONLY on the picked item before flying
      this._magicHandPickingItem = item;
      item.magicHandRainbow = true;
      this.activeFlights++;
      const seq = Tween.sequence(item.animToken);
      seq.append({
        duration: 0.11,
        ease: Tween.Ease.OutQuad,
        onUpdate: (v) => {
          const s = Tween.lerp(1.0, 1.16, v);
          item.animScaleX = s;
          item.animScaleY = s;
        },
      });
      seq.append({
        duration: 0.11,
        ease: Tween.Ease.InOutQuad,
        onUpdate: (v) => {
          const s = Tween.lerp(1.16, 1.0, v);
          item.animScaleX = s;
          item.animScaleY = s;
        },
      });
      seq.onComplete(() => {
        item.animScaleX = 1;
        item.animScaleY = 1;
        item.magicHandRainbow = false;
        if (this._magicHandPickingItem === item) this._magicHandPickingItem = null;
        this.activeFlights = Math.max(0, this.activeFlights - 1);
        this._forceCollectIntoBasketOrTray(item);
      });
    }

    _forceCollectIntoBasketOrTray(item) {
      if (!item || item.collected || this.levelEnded) return;
      this.timerStarted = true;
      const startScreen = this.roomToScreen(item.data.X, item.data.Y);
      const checkPos = this._getItemCheckmarkScreenPos(item);
      const flightOpts = this._getItemFlightOpts(item, true);
      const mirrorX = item.scaleX < 0;
      const mirrorY = item.scaleY < 0;
      const bIdx = this._findMatchingBasketIndex(item.categoryType);

      if (bIdx >= 0) {
        item.collected = true;
        item.tutorialGlow = false;
        item.magnifierMarked = false;
        this.collectedItems++;
        this._checkProgressMilestone();
        VFX.playPickCheckmark(checkPos.x, checkPos.y);

        const ab = this.baskets[bIdx];
        ab.pendingCount++;
        this.activeFlights++;
        this._saveLevelProgress();
        const mouth = UI.getBasketMouthPos(bIdx);
        VFX.playBasketFlight(item.img, startScreen.x, startScreen.y, mouth.x, mouth.y, mirrorX, () => {
          this.activeFlights = Math.max(0, this.activeFlights - 1);
          this._onItemArrivedBasket(bIdx, 1.08);
        }, mirrorY, () => UI.getBasketMouthPos(bIdx), flightOpts);
        return;
      }

      if (this.tray.length < this.unlockedTraySlots) {
        item.collected = true;
        item.tutorialGlow = false;
        item.magnifierMarked = false;
        this.collectedItems++;
        this._checkProgressMilestone();
        const entry = {
          categoryType: item.categoryType,
          img: item.img,
          imgSrc: item.imgSrc,
          mirrorX,
          mirrorY,
          inFlight: true,
          reserved: false,
        };
        this.tray.push(entry);
        const slotIdx = this.tray.length - 1;
        const slotPos = UI.getTraySlotPos(slotIdx);
        this.activeFlights++;
        this._saveLevelProgress();
        const trayPitch = 0.95 + Math.min(slotIdx, 6) * 0.032;
        VFX.playTrayFlight(item.img, startScreen.x, startScreen.y, slotPos.x, slotPos.y, mirrorX, () => {
          entry.inFlight = false;
          this.activeFlights = Math.max(0, this.activeFlights - 1);
          AudioSvc.playSfx("ItemLandTray", 0.56, trayPitch * 0.97);
          this._refreshTrayUI();
          const liveIdx = this.tray.indexOf(entry);
          if (liveIdx >= 0) {
            UI.playTraySlotLand(liveIdx);
            UI.showTrayLabel(liveIdx, this.getCategoryName(entry.categoryType));
          }
          const free = this.unlockedTraySlots - this.tray.length;
          if (free === 1 && !this._canPullAnyFromEgoOrTray()) {
            AudioSvc.vibrate(18);
            UI.showToast(this.t("ROOM_TOAST_ONE_SLOT_LEFT", "One Slot Left!"), { variant: "one_slot_left" });
          }
          this._checkEnd();
        }, mirrorY, () => {
          const liveIdx = this.tray.indexOf(entry);
          return UI.getTraySlotPos(liveIdx >= 0 ? liveIdx : slotIdx);
        }, flightOpts);
      }
    }

    _findMagicHandHit(rx, ry) {
      for (let i = this.roomItems.length - 1; i >= 0; i--) {
        const it = this.roomItems[i];
        if (!it || it.collected || this._findMatchingBasketIndex(it.categoryType) < 0) continue;
        if (this._hitTestItem(it, rx, ry, false)) return it;
      }
      if (this.tray.length < this.unlockedTraySlots) {
        for (let i = this.roomItems.length - 1; i >= 0; i--) {
          const it = this.roomItems[i];
          if (!it || it.collected) continue;
          if (this._hitTestItem(it, rx, ry, false)) return it;
        }
      }
      return null;
    }

    onBasketTapped(idx) {
      if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen || this.tapTutActive) return;
      const ab = this.baskets[idx];
      if (!ab || !ab.unlocked || !ab.hasOrder) return;
      AudioSvc.playSfx("BasketTap", 0.68);
      const pos = UI.getBasketCenterPos(idx);
      UI.showCategoryTooltip(this.getCategoryName(ab.categoryType), pos.x, pos.y);
    }

    onTraySlotTapped(idx) {
      if (!this.isPlaying || this.isPaused || this.levelEnded || this.modalOpen || this.tapTutActive) return;
      const ent = this.tray[idx];
      if (!ent || ent.inFlight || ent.reserved) return;
      AudioSvc.playSfx("BasketTap", 0.56, 1.06);
      UI.playTraySlotLand(idx);
      UI.showTrayLabel(idx, this.getCategoryName(ent.categoryType));
    }

    onEgoBucketClicked() {
      if (!this.isPlaying || this.isPaused || this.levelEnded || this.egoItems.length === 0) return;
      AudioSvc.playSfx("UiOpen", 0.68);
      UI.toggleEgoPopup(this.egoItems);
    }

    openBasketUnlock(idx) {
      if (this.modalOpen || this.tapTutActive || !this.baskets[idx] || this.baskets[idx].unlocked) return;
      this._resetIdleHint();
      this.isPaused = true;
      this.modalOpen = true;
      AudioSvc.playSfx("UiOpen", 0.70);

      const finishUnlock = () => {
        UI.closeModal();
        this.isPaused = false;
        this.modalOpen = false;
        this.baskets[idx].unlocked = true;
        AudioSvc.playSfx("SlotUnlock", 0.86);
        if (this._assignNextOrder(idx, true)) {
          this._refreshBasketsUI();
          this._saveLevelProgress();
          this._pullFromEgoAndTray();
        } else {
          this._refreshBasketsUI();
          this._saveLevelProgress();
        }
      };

      UI.openUnlockDialog(
        true,
        BALANCE.unlockBasketCost,
        this.coins,
        () => {
          if (this.coins < BALANCE.unlockBasketCost) {
            AudioSvc.playSfx("Deny", 0.8);
            UI.showToast("Not enough coins!", { variant: "not_enough" });
            return;
          }
          this.coins -= BALANCE.unlockBasketCost;
          this.saveState();
          UI.setCoins(this.coins, false);
          finishUnlock();
        },
        () => {
          finishUnlock();
        },
        () => {
          this.isPaused = false;
          this.modalOpen = false;
        }
      );
    }

    openTrayUnlock(idx) {
      if (this.modalOpen || this.tapTutActive || idx < this.unlockedTraySlots || this.unlockedTraySlots >= BALANCE.maxTraySlots)
        return;
      this._resetIdleHint();
      this.isPaused = true;
      this.modalOpen = true;

      AudioSvc.playSfx("UiOpen", 0.70);

      const finishSlotUnlock = () => {
        const unlockedIdx = this.unlockedTraySlots;
        this.unlockedTraySlots++;
        UI.closeModal();
        this.isPaused = false;
        this.modalOpen = false;
        AudioSvc.playSfx("SlotUnlock", 0.86);
        this._refreshTrayUI();
        this._saveLevelProgress();
        if (UI.playTraySlotUnlock) UI.playTraySlotUnlock(unlockedIdx);
      };

      UI.openUnlockDialog(
        false,
        BALANCE.unlockTraySlotCost,
        this.coins,
        () => {
          if (this.coins < BALANCE.unlockTraySlotCost) {
            AudioSvc.playSfx("Deny", 0.8);
            UI.showToast("Not enough coins!", { variant: "not_enough" });
            return;
          }
          this.coins -= BALANCE.unlockTraySlotCost;
          this.saveState();
          UI.setCoins(this.coins, false);
          finishSlotUnlock();
        },
        () => {
          finishSlotUnlock();
        },
        () => {
          this.isPaused = false;
          this.modalOpen = false;
        }
      );
    }

    _openBoosterBuy(key) {
      if (this.modalOpen) return;
      this.isPaused = true;
      this.modalOpen = true;
      AudioSvc.playSfx("UiOpen", 0.70);
      const meta = {
        magnifier: [
          this.t("MAGNIFIER_HEADER", "Magnifier"),
          this.t("MAGNIFIER_BUY_DESCRIPTION", "Find an item you need!"),
          "art/boosters/magnifier_icon_big.png",
          BALANCE.magnifierBuyCost,
        ],
        wand: [
          this.t("MAGIC_WAND_HEADER", "Magic Wand"),
          this.t("MAGIC_WAND_BUY_DESCRIPTION", "Send an item you need to its basket!"),
          "art/boosters/magic_wand_icon_big.png",
          BALANCE.magicWandBuyCost,
        ],
        hand: [
          this.t("MAGIC_HAND_HEADER", "Magic Hand"),
          this.t("MAGIC_HAND_BUY_DESCRIPTION", "Pick any item, even a covered one!"),
          "art/boosters/magic_hand_icon_big.png",
          BALANCE.magicHandBuyCost,
        ],
      }[key];

      UI.openBoosterBuyDialog(
        meta[0],
        meta[1],
        meta[2],
        meta[3],
        BALANCE.boosterBuyAmount,
        this.coins,
        () => {
          if (this.coins < meta[3]) {
            AudioSvc.playSfx("Deny", 0.8);
            UI.showToast("Not enough coins!", { variant: "not_enough" });
            return;
          }
          this.coins -= meta[3];
          if (key === "magnifier") this.magnifierCount += BALANCE.boosterBuyAmount;
          else if (key === "wand") this.magicWandCount += BALANCE.boosterBuyAmount;
          else if (key === "hand") this.magicHandCount += BALANCE.boosterBuyAmount;
          this.saveState();
          AudioSvc.playSfx("RewardClaim", 0.85);
          UI.closeModal();
          this.isPaused = false;
          this.modalOpen = false;
          this._refreshBoostersUI(false);
        },
        () => {
          if (key === "magnifier") this.magnifierCount += 1;
          else if (key === "wand") this.magicWandCount += 1;
          else if (key === "hand") this.magicHandCount += 1;
          this.saveState();
          AudioSvc.playSfx("RewardClaim", 0.85);
          UI.closeModal();
          this.isPaused = false;
          this.modalOpen = false;
          this._refreshBoostersUI(false);
        },
        () => {
          this.isPaused = false;
          this.modalOpen = false;
        }
      );
    }

    openPause() {
      if (!this.isPlaying || this.levelEnded || this.modalOpen) return;
      this.isPaused = true;
      this.modalOpen = true;
      AudioSvc.playSfx("UiOpen", 0.70);

      UI.openPauseDialog(
        {
          music: AudioSvc.musicEnabled,
          sfx: AudioSvc.sfxEnabled,
          vib: AudioSvc.vibrationEnabled,
          hints: this.hintsEnabled,
          onToggle: (k, val) => this._applySettingToggle(k, val),
        },
        () => {
          this.isPaused = false;
          this.modalOpen = false;
        },
        () => {
          this._consumeOneLife();
          if (this.lives <= 0) {
            this.lives = BALANCE.maxLives;
            this.saveState();
          }
          this.isPaused = false;
          this.modalOpen = false;
          this.startLevel(this.currentLevel);
        }
      );
    }

    _triggerWin() {
      if (this.levelEnded) return;
      this.levelEnded = true;
      this.isPaused = true;
      this._clearLevelProgress();
      UI.hideTutorial();
      UI.setVignette(false);
      UI.exitHudForRoomClear();

      const z0 = this.zoom, px0 = this.panX, py0 = this.panY;
      Tween.to({
        target: this._tourToken,
        duration: 0.45,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v) => {
          this.zoom = Tween.lerp(z0, 1.0, v);
          this.panX = Tween.lerp(px0, 0, v);
          this.panY = Tween.lerp(py0, 0, v);
        },
      });

      const openWinRewards = () => {
        const diff = (this.levelData && this.levelData.Difficulty) || 0;
        const mult = diff === 2 ? BALANCE.superHardMultiplier : diff === 1 ? BALANCE.hardMultiplier : 1;
        const reward = BALANCE.winCoinReward * mult;
        const prevCoins = this.coins;
        const nextLv = this.customLevelMode
          ? this.currentLevel
          : this.currentLevel >= BALANCE.maxDemoLevel
          ? 1
          : this.currentLevel + 1;

        if (!this.customLevelMode) {
          this.coins += reward;
          this.levelsCleared = Math.max(this.levelsCleared, this.currentLevel);
          this.savedLevel = Math.min(BALANCE.maxDemoLevel, Math.max(this.savedLevel, nextLv));
          this.saveState();
        }

        UI.openWinDialog(
          reward,
          diff,
          mult,
          prevCoins,
          () => {
            this.startLevel(nextLv);
          },
          (adTotalCoins) => {
            if (!this.customLevelMode) {
              const extra = Math.max(0, adTotalCoins - reward);
              if (extra > 0) {
                this.coins += extra;
                this.saveState();
                UI.setCoins(this.coins, true);
              }
            }
            this.startLevel(nextLv);
          }
        );
      };

      if (!this.customLevelMode && this.currentLevel === 1 && window.Lv1Story) {
        window.Lv1Story.playEnding(this, openWinRewards);
        return;
      }
      if (!this.customLevelMode && window.CatEndings && window.CatEndings.hasEnding(this.currentLevel)) {
        window.CatEndings.playEnding(this, this.currentLevel, openWinRewards);
        return;
      }

      AudioSvc.playSfx("LevelWin", 0.9);
      AudioSvc.vibrate(35);
      VFX.playRoomClear(this.t("ROOM_CLEAR", "ALL CLEAR"), openWinRewards);
    }

    triggerFail(isTimeOut) {
      if (this.levelEnded || this.modalOpen) return;
      this.isPaused = true;
      this.modalOpen = true;
      AudioSvc.playSfx("LevelFail", 0.85);
      AudioSvc.vibrate(35);

      const costIdx = Math.min(this.egoUseCount, BALANCE.egoPrices.length - 1);
      const reviveCost = BALANCE.egoPrices[costIdx];

      const executeRevive = (payCoins) => {
        if (payCoins) {
          if (this.coins < reviveCost) {
            AudioSvc.playSfx("Deny", 0.8);
            UI.showToast("Not enough coins!", { variant: "not_enough" });
            return;
          }
          this.coins -= reviveCost;
        }
        this.egoUseCount++;
        this.saveState();
        UI.setCoins(this.coins, false);

        UI.closeModal();
        this.isPaused = false;
        this.modalOpen = false;
        AudioSvc.playSfx("RewardClaim", 0.85);

        if (this.hasTimer) {
          this.remainingTime += BALANCE.timeEgoDuration;
          UI.setTimer(true, this.remainingTime);
        }

        if (!isTimeOut && this.tray.length > 0) {
          const moveCount = Math.min(BALANCE.egoSlotCount, this.tray.length);
          const startIdx = this.tray.length - moveCount;
          const startPositions = [];
          for (let k = startIdx; k < this.tray.length; k++) {
            startPositions.push(UI.getTraySlotPos(k));
          }
          const moved = this.tray.splice(startIdx, moveCount);
          this._pendingEgoItems = this._pendingEgoItems.concat(moved);
          this._saveLevelProgress();

          UI.setTrayEgoShifted(true);
          const tipText = !this.egoTooltipSeen
            ? this.t("EGO_BUCKET_TOOLTIP", "Extra items are here now! Tap it to see the items")
            : null;
          this.egoTooltipSeen = true;
          storeSet("TR_WEB_EGO_TIP", "1");

          UI.showEgoBucket(this.egoItems, true, tipText);
          this._refreshTrayUI();

          Tween.delayedCall(0.14, () => {
            const egoMouth = UI.getEgoMouthPos();
            moved.forEach((ent, i) => {
              const sp = startPositions[i] || startPositions[0];
              this.activeFlights++;
              VFX.playTrayToEgoFlight(
                ent.img,
                sp.x,
                sp.y,
                egoMouth.x,
                egoMouth.y,
                ent.mirrorX,
                i * 0.06,
                () => {
                  this.activeFlights = Math.max(0, this.activeFlights - 1);
                  const pIdx = this._pendingEgoItems.indexOf(ent);
                  if (pIdx >= 0) this._pendingEgoItems.splice(pIdx, 1);
                  this.egoItems.push({
                    categoryType: ent.categoryType,
                    img: ent.img,
                    imgSrc: ent.imgSrc,
                    mirrorX: ent.mirrorX,
                    mirrorY: !!ent.mirrorY,
                    reserved: false,
                  });
                  UI.refreshEgoBucket(this.egoItems);
                  UI.playEgoLand();
                  this._saveLevelProgress();
                  if (i === moved.length - 1) {
                    this._pullFromEgoAndTray();
                  }
                }
              );
            });
          });
        } else {
          this._saveLevelProgress();
          this._updateVignette();
          this._checkEnd();
        }
      };

      UI.openFailDialog(
        this.currentLevel,
        isTimeOut,
        reviveCost,
        this.coins,
        this.tray,
        this.unlockedTraySlots,
        BALANCE.timeEgoDuration,
        () => executeRevive(true),
        () => executeRevive(false),
        () => {
          this._consumeOneLife();
          if (this.lives <= 0) {
            this.lives = BALANCE.maxLives;
            this.saveState();
          }
          this.isPaused = false;
          this.modalOpen = false;
          this.startLevel(this.currentLevel);
        }
      );
    }

    _startMainLoop() {
      let lastTs = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;
        this._clockSec += dt;

        Tween.update(dt);
        if (window.Lv1Story) window.Lv1Story.update(this, dt);
        if (window.CatEndings) window.CatEndings.update(this, dt);
        if (window.DemoVariants) window.DemoVariants.update(this, dt);

        if (
          this.isPlaying &&
          !this.isPaused &&
          !this.levelEnded &&
          !this.modalOpen &&
          !(window.Lv1Story && window.Lv1Story.isOpeningActive())
        ) {
          if (this.hasTimer && this.timerStarted && this.remainingTime > 0) {
            const prevCeil = Math.ceil(this.remainingTime);
            this.remainingTime = Math.max(0, this.remainingTime - dt);
            const nextCeil = Math.ceil(this.remainingTime);
            if (nextCeil !== prevCeil && nextCeil >= 1 && nextCeil <= 10) {
              AudioSvc.playSfx("TimerTick", 0.62, nextCeil <= 3 ? 1.12 : 1.0);
            }
            UI.setTimer(true, this.remainingTime);
            this._updateVignette();
            if (this._clockSec - this._lastProgressSaveSec >= 3.0) {
              this._saveLevelProgress();
            }
            if (this.remainingTime <= 0) {
              this.triggerFail(true);
            }
          }
          if (!this.tapTutActive && !this.pinchTutActive && !this.activeBoosterTut) {
            this._fbIdleSec += dt;
          }
          this._tickIdleHint(dt);
          UI.updateTutorialFollow();
        } else if (window.Lv1Story && window.Lv1Story.isOpeningActive()) {
          UI.updateTutorialFollow();
        }

        this._renderRoom();
        VFX.updateAndRender(dt);

        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    _renderRoom() {
      const ctx = this.roomCtx;
      if (!ctx) return;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const diff = (this.levelData && this.levelData.Difficulty) || 0;
      ctx.fillStyle = diff === 2 ? "#4c0308" : diff === 1 ? "#220147" : "#170b63";
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      const s = this.baseScale * this.zoom;
      const cx = this.viewW * 0.5 + this.panX;
      const cy = this.viewH * 0.5 + this.panY;

      if (this.roomBgImg) {
        const mf = (this.artCfg.manifest || {})[`art/backgrounds/${this.levelData.Background}.png`];
        const bw = (mf ? mf.w : this.roomBgImg.naturalWidth) * s;
        const bh = (mf ? mf.h : this.roomBgImg.naturalHeight) * s;
        ctx.drawImage(this.roomBgImg, cx - bw * 0.5, cy - bh * 0.5, bw, bh);
      }

      // 1:1 original BoosterEffectsView: black dim sprite OVER room background, UNDER every item while Magic Hand is armed
      if (this.magicHandDimAlpha > 0.005) {
        ctx.fillStyle = `rgba(0, 0, 0, ${this.magicHandDimAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }

      const pulse = 0.5 + 0.5 * Math.sin(this._clockSec * 6.2);
      const tBase = this._clockSec * 1.6;

      const drawOneItem = (it) => {
        if (!it || it.collected || !it.img || it.storyHidden) return;
        const dvAlpha = window.DemoVariants ? window.DemoVariants.getItemAlpha(it) : 1;
        if (dvAlpha <= 0.01) return;

        const dropOffY = it.storyOffsetY || 0;
        const ix = cx + it.data.X * s;
        const iy = cy - (it.data.Y + dropOffY) * s;
        const dw = it.roomBaseW * s;
        const dh = it.roomBaseH * s;

        if (dropOffY > 1 && it.storyShadowAlpha > 0.01) {
          const groundY = cy - it.data.Y * s + dh * Math.abs(it.scaleY) * 0.28;
          const sr = Math.max(8, dw * Math.abs(it.scaleX) * 0.36);
          ctx.save();
          ctx.fillStyle = `rgba(96, 48, 18, ${it.storyShadowAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(ix, groundY, sr, sr * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const boundR = Math.hypot(dw * Math.abs(it.scaleX), dh * Math.abs(it.scaleY)) * 0.65;
        if (ix + boundR < -24 || ix - boundR > this.viewW + 24 || iy + boundR < -24 || iy - boundR > this.viewH + 24) {
          return;
        }

        ctx.save();
        if (dvAlpha < 0.995) ctx.globalAlpha = dvAlpha;
        ctx.translate(ix, iy);
        const totalDeg = -(it.angleDeg + it.animAngleOffset);
        if (totalDeg !== 0) ctx.rotate((totalDeg * Math.PI) / 180);
        ctx.scale(it.scaleX * it.animScaleX, it.scaleY * it.animScaleY);

        let outlineColor = null;
        if (it.magicHandRainbow) {
          const hue = Math.round((tBase % 1) * 360);
          outlineColor = `hsl(${hue}, 92%, 60%)`;
        } else if (it.magnifierMarked) outlineColor = "#4DFF68";
        else if (it.tutorialGlow) outlineColor = "#FFFF73";

        if (outlineColor || it.redFlash > 0.02) {
          this._drawItemWithOutline(ctx, it.img, dw, dh, outlineColor, pulse, it.redFlash);
        } else {
          ctx.drawImage(it.img, -dw * 0.5, -dh * 0.5, dw, dh);
        }

        ctx.restore();
      };

      if (window.DemoVariants && window.DemoVariants.active) {
        window.DemoVariants.renderCabinetInteriors(this, ctx, cx, cy, s);
        for (let i = 0; i < this.roomItems.length; i++) {
          const it = this.roomItems[i];
          if (it && it !== this._magicHandPickingItem && window.DemoVariants.isItemInsideContainer(it)) {
            drawOneItem(it);
          }
        }
        window.DemoVariants.renderCabinetDoors(this, ctx, cx, cy, s);
        for (let i = 0; i < this.roomItems.length; i++) {
          const it = this.roomItems[i];
          if (it && it !== this._magicHandPickingItem && !window.DemoVariants.isItemInsideContainer(it)) {
            drawOneItem(it);
          }
        }
      } else {
        for (let i = 0; i < this.roomItems.length; i++) {
          const it = this.roomItems[i];
          if (it !== this._magicHandPickingItem) drawOneItem(it);
        }
      }
      if (this._magicHandPickingItem) {
        drawOneItem(this._magicHandPickingItem);
      }
      if (window.DemoVariants && window.DemoVariants.active) {
        window.DemoVariants.renderOverItems(this, ctx, cx, cy, s);
      }
      if (window.Lv1Story) {
        window.Lv1Story.renderRoomActors(this, ctx, cx, cy, s);
      }
      if (window.CatEndings) {
        window.CatEndings.renderRoomActors(this, ctx, cx, cy, s);
      }
      if (
        this.debugOverlay &&
        (this.debugOverlay.showHitbox ||
          this.debugOverlay.showBlocked ||
          this.debugOverlay.showZOrder ||
          this.debugOverlay.highlightItemId)
      ) {
        this._renderDebugOverlay(ctx, cx, cy, s);
      }
    }

    async loadCustomLevel(payload) {
      if (!payload || !payload.levelData) {
        throw new Error("Thiếu dữ liệu levelData để nạp custom PSD level.");
      }
      this.customLevelMode = true;
      this.customLevelData = payload.levelData;
      this.customCategoryNames = payload.categoryNames || {};
      this.customCategoryIcons = payload.categoryIcons || {};
      if (payload.config) {
        this.customConfig = Object.assign({}, this.customConfig, payload.config);
      }

      if (payload.manifest) {
        if (!this.artCfg.manifest) this.artCfg.manifest = {};
        Object.assign(this.artCfg.manifest, payload.manifest);
      }
      if (payload.images) {
        Object.keys(payload.images).forEach((k) => {
          this.images[k] = payload.images[k];
        });
      }
      if (payload.shapes) {
        Object.assign(this.shapesRaw, payload.shapes);
        this._prepareShapes();
      }

      // Grant boosters in custom test mode so GD can test booster feel immediately
      this.magnifierCount = Math.max(3, this.magnifierCount);
      this.magicWandCount = Math.max(3, this.magicWandCount);
      this.magicHandCount = Math.max(3, this.magicHandCount);

      await this.startLevel(1, { resume: false });
      return this.getDifficultyReport();
    }

    getDifficultyReport() {
      const items = (this.roomItems || []).filter((it) => it && !it.collected);
      const total = items.length;
      if (total === 0) {
        return {
          total: 0,
          freeCount: 0,
          blockedCount: 0,
          blockedRatio: 0,
          maxDepth: 0,
          overlapPairs: 0,
          blockedDetails: [],
          byOrder: [],
          grade: "Trống",
        };
      }

      const threshold =
        this.customLevelMode && typeof this.customConfig.coverThreshold === "number"
          ? this.customConfig.coverThreshold
          : COVER_THRESHOLD;

      const blockersByIdx = new Map();
      let overlapPairs = 0;
      const blockedDetails = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const pts = it.coverPts || [];
        let coveredPts = 0;
        const blockers = new Set();
        for (let p = 0; p < pts.length; p++) {
          const px = pts[p].x;
          const py = pts[p].y;
          let hitAny = false;
          for (let j = i + 1; j < items.length; j++) {
            const up = items[j];
            if (this._hitTestItem(up, px, py, true)) {
              blockers.add(up);
              hitAny = true;
            }
          }
          if (hitAny) coveredPts++;
        }
        const ratio = pts.length > 0 ? coveredPts / pts.length : 0;
        const blocked = ratio >= threshold;
        const blockerList = Array.from(blockers);
        if (blocked) {
          blockersByIdx.set(it.id, blockerList.map((b) => b.id));
          overlapPairs += blockerList.length;
          blockedDetails.push({
            id: it.id,
            name: it.data.LayerName || it.id,
            categoryType: it.categoryType,
            zOrder: it.sortOrder,
            coverPct: Math.round(ratio * 100),
            blockedBy: blockerList.map((b) => ({
              id: b.id,
              name: b.data.LayerName || b.id,
              categoryType: b.categoryType,
              zOrder: b.sortOrder,
            })),
          });
        } else {
          blockersByIdx.set(it.id, []);
        }
      }

      // Compute max blocking chain depth via DFS + memoization
      const depthMemo = new Map();
      const getDepth = (id, stack) => {
        if (depthMemo.has(id)) return depthMemo.get(id);
        if (stack.has(id)) return 0;
        stack.add(id);
        const parents = blockersByIdx.get(id) || [];
        let best = 0;
        for (let i = 0; i < parents.length; i++) {
          best = Math.max(best, 1 + getDepth(parents[i], stack));
        }
        stack.delete(id);
        depthMemo.set(id, best);
        return best;
      };
      let maxDepth = 0;
      items.forEach((it) => {
        maxDepth = Math.max(maxDepth, getDepth(it.id, new Set()));
      });

      const blockedIds = new Set(blockedDetails.map((d) => d.id));
      const blockedCount = blockedDetails.length;
      const freeCount = total - blockedCount;
      const blockedRatio = blockedCount / total;

      // Per-order breakdown
      const orders = (this.levelData && this.levelData.Orders) || [];
      const byOrder = orders.map((ord, idx) => {
        const catItems = items.filter((it) => it.categoryType === ord.Type);
        const catBlocked = catItems.filter((it) => blockedIds.has(it.id)).length;
        const catFree = catItems.length - catBlocked;
        return {
          orderIndex: idx + 1,
          type: ord.Type,
          name: this.getCategoryName(ord.Type),
          count: ord.Count,
          remaining: catItems.length,
          free: catFree,
          blocked: catBlocked,
        };
      });

      let grade = "Dễ";
      if (blockedRatio >= 0.62 || maxDepth >= 4) grade = "Rất Khó";
      else if (blockedRatio >= 0.42 || maxDepth >= 3) grade = "Khó";
      else if (blockedRatio >= 0.22 || maxDepth >= 2) grade = "Vừa";

      return {
        total,
        freeCount,
        blockedCount,
        blockedRatio,
        maxDepth,
        overlapPairs,
        blockedDetails,
        byOrder,
        grade,
      };
    }

    _renderDebugOverlay(ctx, cx, cy, s) {
      const ov = this.debugOverlay;
      const items = this.roomItems || [];
      ctx.save();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it || it.collected) continue;
        const isHl = ov.highlightItemId && ov.highlightItemId === it.id;
        const blocked = (ov.showBlocked || isHl) ? this.isItemCovered(it) : false;

        // Draw polygon hitbox
        if (ov.showHitbox || ov.showBlocked || isHl) {
          const poly = it.shape && it.shape.img;
          ctx.beginPath();
          if (poly && poly.length >= 3) {
            for (let p = 0; p < poly.length; p++) {
              const rp = this._itemLocalToRoom(it, poly[p][0], poly[p][1]);
              const sx = cx + rp.x * s;
              const sy = cy - rp.y * s;
              if (p === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
          } else {
            const ix = cx + it.data.X * s;
            const iy = cy - it.data.Y * s;
            const hw = it.roomBaseW * Math.abs(it.scaleX) * s * 0.5;
            const hh = it.roomBaseH * Math.abs(it.scaleY) * s * 0.5;
            ctx.rect(ix - hw, iy - hh, hw * 2, hh * 2);
          }

          if (isHl) {
            ctx.fillStyle = "rgba(255, 215, 0, 0.32)";
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "#FFD700";
            ctx.stroke();
          } else if (ov.showBlocked) {
            ctx.fillStyle = blocked ? "rgba(255, 59, 48, 0.24)" : "rgba(52, 199, 89, 0.16)";
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = blocked ? "#FF3B30" : "#34C759";
            ctx.stroke();
          } else if (ov.showHitbox) {
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = "rgba(56, 200, 255, 0.85)";
            ctx.stroke();
          }
        }

        // Draw Z-order / status badge at item center
        if (ov.showZOrder || isHl) {
          const ix = cx + it.data.X * s;
          const iy = cy - it.data.Y * s;
          const label = `Z${it.sortOrder}`;
          ctx.font = "700 10px system-ui, sans-serif";
          const tw = ctx.measureText(label).width;
          const bw = tw + 8;
          const bh = 15;
          ctx.fillStyle = isHl ? "#FFD700" : blocked ? "rgba(220, 38, 38, 0.9)" : "rgba(15, 23, 42, 0.82)";
          ctx.fillRect(ix - bw * 0.5, iy - bh * 0.5, bw, bh);
          ctx.fillStyle = isHl ? "#111827" : "#FFFFFF";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, ix, iy + 0.5);
        }
      }
      ctx.restore();
    }

    _drawItemWithOutline(ctx, img, dw, dh, outlineColor, pulse, redFlash) {
      const pad = 10;
      const cw = Math.max(4, Math.ceil(dw + pad * 2));
      const ch = Math.max(4, Math.ceil(dh + pad * 2));
      if (this._fxCanvas.width < cw || this._fxCanvas.height < ch) {
        this._fxCanvas.width = Math.max(cw, this._fxCanvas.width);
        this._fxCanvas.height = Math.max(ch, this._fxCanvas.height);
      }
      const fc = this._fxCtx;

      if (outlineColor) {
        fc.clearRect(0, 0, cw, ch);
        fc.globalCompositeOperation = "source-over";
        fc.drawImage(img, pad, pad, dw, dh);
        fc.globalCompositeOperation = "source-in";
        fc.fillStyle = outlineColor;
        fc.fillRect(0, 0, cw, ch);

        const thick = 2.6 + pulse * 1.4;
        ctx.save();
        ctx.globalAlpha = 0.82 + pulse * 0.18;
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          ctx.drawImage(
            this._fxCanvas,
            0, 0, cw, ch,
            -dw * 0.5 - pad + Math.cos(ang) * thick,
            -dh * 0.5 - pad + Math.sin(ang) * thick,
            cw, ch
          );
        }
        ctx.restore();
      }

      ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);

      if (redFlash > 0.02) {
        fc.clearRect(0, 0, cw, ch);
        fc.globalCompositeOperation = "source-over";
        fc.drawImage(img, pad, pad, dw, dh);
        fc.globalCompositeOperation = "source-in";
        fc.fillStyle = "#FF2A2A";
        fc.fillRect(0, 0, cw, ch);
        ctx.save();
        ctx.globalAlpha = Math.min(0.65, redFlash);
        ctx.drawImage(this._fxCanvas, 0, 0, cw, ch, -dw * 0.5 - pad, -dh * 0.5 - pad, cw, ch);
        ctx.restore();
      }
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.Game = new TidyRoomGame();
    window.Game.boot();
  });
})();
