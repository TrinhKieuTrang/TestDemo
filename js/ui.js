// Hệ thống Giao diện 1:1 chuẩn Tiny Room (Home Scene 3 Tab, HUD Top/BasketTag/Tray/EgoBucket Trái,
// ProgressBadge chuẩn Ring+Clean, Boosters Mở/Khóa, Tutorial Spotlight/PinchBox & Toàn bộ Popup Ribbon Cong/Win 5 Pha)
(function () {
  "use strict";

  const AVATARS = ["pigeon", "robin", "astro", "cactus", "dino", "witch", "pirate", "bot"];

  const RIVAL_CLEANERS = [
    { name: "LunaTidy", av: "witch", score: 42 },
    { name: "CozyMomo", av: "robin", score: 36 },
    { name: "NeatPaws", av: "dino", score: 29 },
    { name: "SparkleJoy", av: "astro", score: 18 },
    { name: "SunnyBox", av: "cactus", score: 11 },
    { name: "CaptClean", av: "pirate", score: 6 },
    { name: "RoboSweep", av: "bot", score: 3 },
  ];

  const _basketStickerCache = new Map();
  const _basketStickerPending = new Map();

  function _edt1d(f, n, v, z, out) {
    let k = 0;
    v[0] = 0;
    z[0] = -1e18;
    z[1] = 1e18;
    for (let q = 1; q < n; q++) {
      let s;
      while (true) {
        const r = v[k];
        s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * (q - r));
        if (s <= z[k]) {
          k--;
        } else {
          break;
        }
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = 1e18;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const d = q - v[k];
      out[q] = d * d + f[v[k]];
    }
  }

  function _buildStickerCanvasFromImage(img) {
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) return null;

    // Normalize every icon into a shared cqw-based coordinate space so stroke thickness
    // is 100% uniform (~0.60cqw outer radius -> ~0.55cqw crisp visible white rim, matching demo)
    const PX_PER_CQW = 24;
    const INNER_MAX_W = 11.2 * PX_PER_CQW; // 268.8px
    const INNER_MAX_H = 8.5 * PX_PER_CQW;  // 204.0px
    const STROKE_R = 0.60 * PX_PER_CQW;    // 14.40px
    const PAD = Math.ceil(STROKE_R) + 3;   // 18px safe margin

    // Try exact pixel EDT path first (works on http:// and DemoLV1.html data URIs)
    try {
      const probe = document.createElement("canvas");
      probe.width = nw;
      probe.height = nh;
      const pctx = probe.getContext("2d", { willReadFrequently: true });
      pctx.drawImage(img, 0, 0);
      const pdata = pctx.getImageData(0, 0, nw, nh).data;

      let minX = nw, minY = nh, maxX = -1, maxY = -1;
      for (let y = 0; y < nh; y++) {
        let off = y * nw * 4 + 3;
        for (let x = 0; x < nw; x++, off += 4) {
          if (pdata[off] >= 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;

      const tw = maxX - minX + 1;
      const th = maxY - minY + 1;
      const scale = Math.min(INNER_MAX_W / tw, INNER_MAX_H / th);
      const drawW = Math.max(1, Math.round(tw * scale));
      const drawH = Math.max(1, Math.round(th * scale));
      const cw = drawW + PAD * 2;
      const ch = drawH + PAD * 2;

      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = cw;
      srcCanvas.height = ch;
      const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.drawImage(img, minX, minY, tw, th, PAD, PAD, drawW, drawH);

      const sdata = sctx.getImageData(0, 0, cw, ch).data;
      const INF = 1e9;
      const grid = new Float64Array(cw * ch);
      for (let i = 0; i < cw * ch; i++) {
        grid[i] = sdata[i * 4 + 3] >= 72 ? 0 : INF;
      }

      const maxDim = Math.max(cw, ch);
      const f = new Float64Array(maxDim);
      const out = new Float64Array(maxDim);
      const v = new Int32Array(maxDim);
      const z = new Float64Array(maxDim + 1);

      for (let x = 0; x < cw; x++) {
        for (let y = 0; y < ch; y++) f[y] = grid[y * cw + x];
        _edt1d(f, ch, v, z, out);
        for (let y = 0; y < ch; y++) grid[y * cw + x] = out[y];
      }
      for (let y = 0; y < ch; y++) {
        const rowOff = y * cw;
        for (let x = 0; x < cw; x++) f[x] = grid[rowOff + x];
        _edt1d(f, cw, v, z, out);
        for (let x = 0; x < cw; x++) grid[rowOff + x] = out[x];
      }

      const outCanvas = document.createElement("canvas");
      outCanvas.width = cw;
      outCanvas.height = ch;
      const octx = outCanvas.getContext("2d");
      const imgOut = octx.createImageData(cw, ch);
      const od = imgOut.data;
      const rOuter = STROKE_R + 0.65;
      const rOuterSq = rOuter * rOuter;

      for (let i = 0; i < cw * ch; i++) {
        const d2 = grid[i];
        if (d2 <= rOuterSq) {
          const dist = Math.sqrt(d2);
          const alpha = dist <= STROKE_R - 0.35 ? 255 : Math.max(0, Math.min(255, Math.round((rOuter - dist) * 255)));
          if (alpha > 0) {
            const p = i * 4;
            od[p] = 255;
            od[p + 1] = 255;
            od[p + 2] = 255;
            od[p + 3] = alpha;
          }
        }
      }
      octx.putImageData(imgOut, 0, 0);
      octx.drawImage(srcCanvas, 0, 0);
      return outCanvas;
    } catch (_securityErr) {
      // Taint-safe 360-deg circular stamp path for file:// (no getImageData / toDataURL needed!)
      const scale = Math.min(INNER_MAX_W / nw, INNER_MAX_H / nh);
      const drawW = Math.max(1, Math.round(nw * scale));
      const drawH = Math.max(1, Math.round(nh * scale));
      const cw = drawW + PAD * 2;
      const ch = drawH + PAD * 2;

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = cw;
      maskCanvas.height = ch;
      const mctx = maskCanvas.getContext("2d");
      mctx.imageSmoothingEnabled = true;
      mctx.imageSmoothingQuality = "high";

      // Stamp 2 concentric rings (36 outer + 18 mid) so the silhouette expands uniformly 360 deg
      const rings = [
        { r: STROKE_R * 0.52, steps: 18 },
        { r: STROKE_R, steps: 36 },
      ];
      for (let ri = 0; ri < rings.length; ri++) {
        const { r, steps } = rings[ri];
        for (let s = 0; s < steps; s++) {
          const ang = (s / steps) * Math.PI * 2;
          mctx.drawImage(
            img,
            PAD + Math.cos(ang) * r,
            PAD + Math.sin(ang) * r,
            drawW,
            drawH
          );
        }
      }
      // Solidify mask to opaque pure white (#ffffff)
      mctx.globalCompositeOperation = "source-in";
      mctx.fillStyle = "#ffffff";
      mctx.fillRect(0, 0, cw, ch);

      const outCanvas = document.createElement("canvas");
      outCanvas.width = cw;
      outCanvas.height = ch;
      const octx = outCanvas.getContext("2d");
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      // Draw white silhouette twice to harden semi-transparent AA fringe into crisp sticker rim
      octx.drawImage(maskCanvas, 0, 0);
      octx.drawImage(maskCanvas, 0, 0);
      octx.drawImage(img, PAD, PAD, drawW, drawH);
      return outCanvas;
    }
  }

  function _paintStickerOnTarget(targetCanvas, stickerCanvas, flipX) {
    if (!targetCanvas || !stickerCanvas) return;
    if (targetCanvas.width !== stickerCanvas.width || targetCanvas.height !== stickerCanvas.height) {
      targetCanvas.width = stickerCanvas.width;
      targetCanvas.height = stickerCanvas.height;
    }
    const ctx = targetCanvas.getContext("2d");
    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    if (flipX) {
      ctx.save();
      ctx.translate(targetCanvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(stickerCanvas, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(stickerCanvas, 0, 0);
    }
  }

  function _applyBasketSticker(canvasEl, pick, flipX = false) {
    if (!canvasEl || !pick) return;
    const stickerKey = flipX ? `${pick}|fx` : pick;
    if (canvasEl.dataset.stickerSrc === stickerKey) {
      canvasEl.style.display = "block";
      return;
    }
    canvasEl.dataset.stickerSrc = stickerKey;
    canvasEl.style.display = "block";

    const cached = _basketStickerCache.get(pick);
    if (cached) {
      _paintStickerOnTarget(canvasEl, cached, flipX);
      return;
    }

    let waiters = _basketStickerPending.get(pick);
    if (waiters) {
      waiters.push({ el: canvasEl, key: stickerKey, flipX });
      return;
    }
    waiters = [{ el: canvasEl, key: stickerKey, flipX }];
    _basketStickerPending.set(pick, waiters);

    const loader = new Image();
    loader.onload = () => {
      const stickerCanvas = _buildStickerCanvasFromImage(loader);
      _basketStickerPending.delete(pick);
      if (stickerCanvas) {
        _basketStickerCache.set(pick, stickerCanvas);
        for (let wi = 0; wi < waiters.length; wi++) {
          const w = waiters[wi];
          if (w && w.el && w.el.dataset.stickerSrc === w.key) {
            _paintStickerOnTarget(w.el, stickerCanvas, w.flipX);
          }
        }
      }
    };
    loader.onerror = () => {
      _basketStickerPending.delete(pick);
    };
    loader.src = pick;
  }

  class GameUI {
    constructor() {
      this.shell = null;
      this.baskets = [];
      this.slots = [];
      this.boosterBtns = {};
      this._toastTarget = {};
      this._tooltipTarget = {};
      this._egoTipTarget = {};
      this._pbTarget = {};
      this._tutFollowFn = null;
      this._spotlightTargetFn = null;
      this._spotlightRadius = 64;
      this._pinchTween = null;
      this._typeTimer = null;
      this._egoAutoHide = null;
      this._winSkipReady = false;
      this._winRevealFn = null;
      this._dlgAnimToken = {};
      this._previewTimerIds = [];
      this.activeHomeTab = "home";
    }

    init(callbacks) {
      this.cb = callbacks || {};
      this.shell = document.getElementById("game-shell");

      // Home Scene
      this.homeScreen = document.getElementById("home-screen");
      this.homeRoomPreview = document.getElementById("home-room-preview");
      this.homeAvatarBtn = document.getElementById("home-avatar-btn");
      this.homeAvatarImg = document.getElementById("home-avatar-img");
      this.homeLivesBtn = document.getElementById("home-lives-btn");
      this.homeLivesCount = document.getElementById("home-lives-count");
      this.homeLivesLabel = document.getElementById("home-lives-label");
      this.homeCoinsBtn = document.getElementById("home-coins-btn");
      this.homeCoinsLabel = document.getElementById("home-coins-label");
      this.homeSettingsBtn = document.getElementById("home-settings-btn");
      this.homeLevelPath = document.getElementById("home-level-path");
      this.homeDiffTag = document.getElementById("home-diff-tag");
      this.homePlayBtn = document.getElementById("home-play-btn");
      this.homePlayLabel = document.getElementById("home-play-label");
      this.lbList = document.getElementById("lb-list");

      // Gameplay HUD
      this.gameplayLayer = document.getElementById("gameplay-layer");
      this.hudTop = document.getElementById("hud-top");
      this.boosterBar = document.getElementById("booster-bar");
      this.vignette = document.getElementById("vignette-overlay");
      this.lvlText = document.querySelector("#level-badge span");
      this.timerPill = document.getElementById("timer-pill");
      this.timerText = document.getElementById("timer-text");
      this.hudCoinPill = document.getElementById("hud-coin-pill");
      this.hudCoinText = document.querySelector("#hud-coin-pill span");
      this.pauseBtn = document.getElementById("pause-btn");
      this.trayBar = document.getElementById("tray-bar");
      this.egoBucket = document.getElementById("ego-bucket");
      this.egoPeeks = this.egoBucket.querySelector(".ego-peeks");
      this.egoCount = this.egoBucket.querySelector(".ego-count");
      this.egoPopup = document.getElementById("ego-popup");
      this.egoTooltip = document.getElementById("ego-tooltip");
      this.toastEl = document.getElementById("hud-toast");
      this.tooltipEl = document.getElementById("category-tooltip");
      this.trayLabelEl = document.getElementById("tray-item-label");
      this.trayLabelArrow = this.trayLabelEl ? this.trayLabelEl.querySelector(".tray-label-arrow") : null;
      this.trayLabelText = this.trayLabelEl ? this.trayLabelEl.querySelector(".tray-label-text") : null;
      this._trayLabelTarget = {};
      this._trayLabelSlotIdx = -1;
      this.magicHandPill = document.getElementById("magic-hand-pill");
      this.magicHandPillText = this.magicHandPill.querySelector("span");

      // Progress Badge
      this.pbEl = document.getElementById("progress-badge");
      this.pbCanvas = document.getElementById("pb-canvas");
      this.pbPct = this.pbEl.querySelector(".pb-pct");
      this.pbCap = this.pbEl.querySelector(".pb-cap");

      // Tutorial
      this.tutLayer = document.getElementById("tutorial-layer");
      this.tutSpotlight = document.getElementById("tutorial-spotlight");
      this.pinchBox = document.getElementById("pinch-gesture-box");
      this.tutBubble = document.getElementById("tutorial-bubble");
      this.tapHand = document.getElementById("tut-tap-hand");
      this.pinchHandA = document.getElementById("tut-pinch-a");
      this.pinchHandB = document.getElementById("tut-pinch-b");

      // Dialogs & Overlays
      this.dlgBackdrop = document.getElementById("dialog-backdrop");
      this.dlgContent = document.getElementById("dialog-content-host");
      this.winOverlay = document.getElementById("win-overlay");
      this.winTopCoins = document.getElementById("win-top-coins");
      this.winTopCoinsVal = document.getElementById("win-top-coins-val");
      this.loadingCurtain = document.getElementById("loading-curtain");
      this.loadBarFill = document.getElementById("load-bar-fill");
      this.loadCaption = document.getElementById("load-caption");
      this._loadProgress = 0;
      this._loadShownAt = 0;

      this._buildBasketsDOM();
      this._buildTrayDOM();
      this._bindHomeEvents();
      this._bindTopAndBoosters();
      this._initNineSliceAssets();
      this._initNewUiNineSlice();

      window.addEventListener("pointerdown", (e) => {
        if (this.egoPopup.style.display === "flex") {
          if (!this.egoPopup.contains(e.target) && !this.egoBucket.contains(e.target)) {
            this.hideEgoPopup();
          }
        }
        if (this._winSkipReady && this._winRevealFn && this.winOverlay.classList.contains("visible")) {
          const fn = this._winRevealFn;
          this._winSkipReady = false;
          this._winRevealFn = null;
          fn();
        }
      });
    }

    shellRect() {
      return this.shell.getBoundingClientRect();
    }

    toLocalPos(el) {
      const sr = this.shellRect();
      const r = el.getBoundingClientRect();
      return {
        x: r.left - sr.left + r.width * 0.5,
        y: r.top - sr.top + r.height * 0.5,
        left: r.left - sr.left,
        right: r.right - sr.left,
        top: r.top - sr.top,
        bottom: r.bottom - sr.top,
        w: r.width,
        h: r.height,
      };
    }

    // ================= HOME SCENE (DISABLED — DIRECT GAMEPLAY FLOW) =================
    _bindHomeEvents() {
      if (!this.homeScreen) return;
      document.querySelectorAll("#home-nav-bar .nav-tab").forEach((btn) => {
        btn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          this.switchHomeTab(btn.getAttribute("data-nav"));
        });
      });

      if (this.homePlayBtn) {
        this.homePlayBtn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.8);
          if (this.cb.onHomePlayClick) this.cb.onHomePlayClick();
        });
      }

      if (this.homeAvatarBtn) {
        this.homeAvatarBtn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          if (this.cb.onHomeAvatarClick) this.cb.onHomeAvatarClick();
        });
      }

      if (this.homeLivesBtn) {
        this.homeLivesBtn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          if (this.cb.onHomeLivesClick) this.cb.onHomeLivesClick();
        });
      }

      if (this.homeCoinsBtn) {
        this.homeCoinsBtn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          this.switchHomeTab("shop");
        });
      }

      if (this.homeSettingsBtn) {
        this.homeSettingsBtn.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          if (this.cb.onHomeSettingsClick) this.cb.onHomeSettingsClick();
        });
      }

      const bundleBtn = document.getElementById("shop-buy-bundle");
      if (bundleBtn) {
        bundleBtn.addEventListener("click", () => {
          if (this.cb.onShopBundleClaim) this.cb.onShopBundleClaim(bundleBtn);
        });
      }

      document.querySelectorAll("[data-shop-coins]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const amt = parseInt(btn.getAttribute("data-shop-coins"), 10) || 200;
          if (this.cb.onShopCoinClaim) this.cb.onShopCoinClaim(amt, btn);
        });
      });
    }

    showHomeScreen(homeData) {
      if (!this.homeScreen) return;
      this.refreshHomeUI(homeData);
      this.homeScreen.classList.add("visible");
      this.switchHomeTab("home");
    }

    hideHomeScreen() {
      if (!this.homeScreen) return;
      this.homeScreen.classList.remove("visible");
    }

    isHomeVisible() {
      return !!(this.homeScreen && this.homeScreen.classList.contains("visible"));
    }

    switchHomeTab(tab) {
      this.activeHomeTab = tab;
      document.querySelectorAll("#home-nav-bar .nav-tab").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-nav") === tab);
      });
      document.getElementById("page-shop").classList.toggle("active", tab === "shop");
      document.getElementById("page-home").classList.toggle("active", tab === "home");
      document.getElementById("page-leaderboard").classList.toggle("active", tab === "leaderboard");
    }

    getHomeCoinTargetPos() {
      const ic = this.homeCoinsBtn.querySelector("img");
      return ic ? this.toLocalPos(ic) : { x: 260, y: 34 };
    }

    punchHomeCoins() {
      Tween.punch(
        this.homeCoinsBtn,
        0.22,
        (w) => {
          this.homeCoinsBtn.style.transform = `scale(${1 + w * 0.14})`;
        },
        () => {
          this.homeCoinsBtn.style.transform = "";
        }
      );
    }

    refreshHomeUI(d) {
      if (!d) return;
      const curMeta = d.getLevelMeta(d.currentLevel);
      const diff = curMeta ? curMeta.difficulty : 0;
      this.setDifficultyTheme(diff);

      if (curMeta && curMeta.bg) {
        this.homeRoomPreview.style.backgroundImage = `url('art/backgrounds/${curMeta.bg}.png')`;
      }

      this.homeAvatarImg.src = `art/avatars/${d.avatar || "pigeon"}.png`;
      this.homeCoinsLabel.textContent = String(d.coins);
      this.homeLivesCount.textContent = String(d.lives);
      this.homeLivesLabel.textContent = d.lives >= d.maxLives ? "Full" : (d.lifeTimerStr || "Full");

      if (diff === 1) {
        this.homeDiffTag.textContent = "Hard Level";
        this.homeDiffTag.style.backgroundImage = "url('art/home/tag_hard.png')";
        this.homeDiffTag.classList.add("visible");
      } else if (diff === 2) {
        this.homeDiffTag.textContent = "Super Hard";
        this.homeDiffTag.style.backgroundImage = "url('art/home/tag_superhard.png')";
        this.homeDiffTag.classList.add("visible");
      } else {
        this.homeDiffTag.classList.remove("visible");
      }
      this.homePlayLabel.textContent = `Level ${d.currentLevel}`;

      this.homeLevelPath.innerHTML = "";
      for (let offset = 3; offset >= 0; offset--) {
        const lvNum = d.currentLevel + offset;
        const meta = d.getLevelMeta(lvNum);
        const stepDiff = meta ? meta.difficulty : 0;
        const isCurrent = offset === 0;
        const stepSprite = isCurrent
          ? stepDiff === 2
            ? "art/home/step_gold_red.png"
            : stepDiff === 1
            ? "art/home/step_gold_purple.png"
            : "art/home/step_gold_blue.png"
          : stepDiff === 2
          ? "art/home/step_red.png"
          : stepDiff === 1
          ? "art/home/step_purple.png"
          : "art/home/step_blue.png";

        const node = document.createElement("div");
        node.className = `lvl-step-node ${isCurrent ? "current" : ""}`;
        node.innerHTML = `
          ${isCurrent ? `<img class="step-glow" src="art/home/step_glow.png" alt="" draggable="false" />` : ""}
          <img class="step-bg" src="${stepSprite}" alt="" draggable="false" />
          <span class="step-num tr-text">${lvNum}</span>
        `;
        node.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.75);
          if (isCurrent) {
            if (this.cb.onHomePlayClick) this.cb.onHomePlayClick();
          } else if (this.cb.onHomeStepClick) {
            this.cb.onHomeStepClick(lvNum);
          }
        });
        this.homeLevelPath.appendChild(node);
      }

      const entries = RIVAL_CLEANERS.map((r) => ({ ...r, me: false }));
      entries.push({
        name: d.playerName || "You",
        av: d.avatar || "pigeon",
        score: Math.max(1, d.levelsCleared || d.currentLevel - 1),
        me: true,
      });
      entries.sort((a, b) => b.score - a.score);

      this.lbList.innerHTML = entries
        .map((ent, idx) => {
          const rank = idx + 1;
          let badgeStyle = "";
          if (rank === 1) badgeStyle = "background-image:url('art/home/badge_gold.png')";
          else if (rank === 2) badgeStyle = "background-image:url('art/home/badge_silver.png')";
          else if (rank === 3) badgeStyle = "background-image:url('art/home/badge_bronze.png')";
          return `
            <div class="lb-row ${ent.me ? "me" : ""}">
              <div class="lb-rank tr-text" style="${badgeStyle}">${rank}</div>
              <img class="lb-av" src="art/avatars/${ent.av}.png" alt="" />
              <div class="lb-name">${ent.name}</div>
              <div class="lb-score tr-text">Lv.${ent.score}</div>
            </div>
          `;
        })
        .join("");
    }

    // ================= GAMEPLAY DOM BUILDERS =================
    _buildBasketsDOM() {
      const row = document.getElementById("baskets-row");
      row.innerHTML = "";
      this.baskets = [];
      for (let i = 0; i < 3; i++) {
        const slot = document.createElement("div");
        slot.className = "basket-slot";
        // 1:1 Demo Art centers: wider boxes overhanging tray bar cleanly
        const leftPcts = [22.5, 50.0, 77.5];
        slot.style.left = `${leftPcts[i]}%`;
        slot.innerHTML = `
          <div class="basket-root">
            <img class="basket-box-img" src="art/new_ui/box_open.png" alt="" draggable="false" />
            <img class="basket-lid-img" src="art/new_ui/box_lid.png" alt="" draggable="false" />
            <div class="basket-info">
              <div class="basket-name tr-text"></div>
              <canvas class="basket-preview-img" aria-hidden="true"></canvas>
              <div class="basket-count tr-text">0/0</div>
            </div>
            <div class="basket-seal">
              <img class="seal-bg" src="art/new_ui/box_check.png" alt="" draggable="false" />
              <img class="seal-check" src="art/new_ui/box_check.png" alt="" draggable="false" />
            </div>
          </div>
          <div class="basket-locked">
            <img class="lock-box-img" src="art/new_ui/box_open.png" alt="" draggable="false" />
            <img class="lock-box-padlock" src="art/new_ui/lock.png" alt="" draggable="false" />
            <div class="basket-unlock-pill tr-text">
              <span class="unlock-price">100</span>
              <img src="art/new_ui/coin_paw.png" alt="" draggable="false" />
            </div>
          </div>
        `;
        const idx = i;
        slot.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.baskets[idx].isLocked) {
            if (this.cb.onBasketUnlockClick) this.cb.onBasketUnlockClick(idx);
          } else {
            if (this.cb.onBasketBodyClick) this.cb.onBasketBodyClick(idx);
          }
        });
        row.appendChild(slot);
        this.baskets.push({
          slot,
          root: slot.querySelector(".basket-root"),
          boxImg: slot.querySelector(".basket-box-img"),
          lidImg: slot.querySelector(".basket-lid-img"),
          info: slot.querySelector(".basket-info"),
          nameEl: slot.querySelector(".basket-name"),
          previewImg: slot.querySelector(".basket-preview-img"),
          countEl: slot.querySelector(".basket-count"),
          seal: slot.querySelector(".basket-seal"),
          lockedWrap: slot.querySelector(".basket-locked"),
          unlockPriceEl: slot.querySelector(".unlock-price"),
          isLocked: false,
          animToken: {},
          shiftToken: {},
          shiftOffsetPx: 0,
          currentLeftPct: null,
        });
      }
    }

    _buildTrayDOM() {
      this.trayBar.innerHTML = "";
      this.slots = [];
      for (let i = 0; i < 7; i++) {
        const s = document.createElement("div");
        s.className = "tray-slot";
        s.innerHTML = `
          <img class="tray-slot-item" alt="" draggable="false" />
          <div class="tray-slot-lock">
            <img class="lock-padlock-ic" src="art/new_ui/lock.png?v=2" alt="" draggable="false" />
            <img class="lock-coin-ic" src="art/ui/coin_icon.png" alt="" draggable="false" />
            <span class="slot-cost tr-text">80</span>
          </div>
        `;
        const idx = i;
        s.addEventListener("click", (e) => {
          if (s.classList.contains("locked")) return;
          e.stopPropagation();
          if (this.cb.onTraySlotClick) this.cb.onTraySlotClick(idx);
        });
        s.querySelector(".tray-slot-lock").addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.cb.onTrayUnlockClick) this.cb.onTrayUnlockClick(idx);
        });
        this.trayBar.appendChild(s);
        this.slots.push({
          el: s,
          itemImg: s.querySelector(".tray-slot-item"),
          lockEl: s.querySelector(".tray-slot-lock"),
          costSpan: s.querySelector(".slot-cost"),
          animToken: {},
        });
      }
    }

    _bindTopAndBoosters() {
      this.settingsDropdown = document.getElementById("settings-dropdown");
      this._sdMusicBtn = document.getElementById("sd-music");
      this._sdSoundBtn = document.getElementById("sd-sound");
      this._sdVibrateBtn = document.getElementById("sd-vibrate");

      const syncSettingsDropdown = () => {
        if (!window.AudioSvc) return;
        if (this._sdMusicBtn) this._sdMusicBtn.classList.toggle("off", !AudioSvc.musicEnabled);
        if (this._sdSoundBtn) this._sdSoundBtn.classList.toggle("off", !AudioSvc.sfxEnabled);
        if (this._sdVibrateBtn) this._sdVibrateBtn.classList.toggle("off", !AudioSvc.vibrationEnabled);
      };
      this.syncSettingsDropdown = syncSettingsDropdown;
      syncSettingsDropdown();

      this.closeSettingsDropdown = () => {
        if (this.settingsDropdown) {
          this.settingsDropdown.classList.remove("open");
          this.settingsDropdown.setAttribute("aria-hidden", "true");
        }
        if (this.pauseBtn) this.pauseBtn.classList.remove("open");
      };

      this.pauseBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        AudioSvc.playSfx("ButtonClick", 0.7);
        if (this.settingsDropdown) {
          const opening = !this.settingsDropdown.classList.contains("open");
          syncSettingsDropdown();
          this.settingsDropdown.classList.toggle("open", opening);
          this.settingsDropdown.setAttribute("aria-hidden", opening ? "false" : "true");
          this.pauseBtn.classList.toggle("open", opening);
        } else if (this.cb.onPauseClick) {
          this.cb.onPauseClick();
        }
      });

      document.addEventListener("pointerdown", (e) => {
        if (!this.settingsDropdown || !this.settingsDropdown.classList.contains("open")) return;
        if (this.settingsDropdown.contains(e.target) || this.pauseBtn.contains(e.target)) return;
        this.closeSettingsDropdown();
      });

      if (this._sdMusicBtn) {
        this._sdMusicBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          AudioSvc.setMusicEnabled(!AudioSvc.musicEnabled);
          AudioSvc.playSfx("UiToggle", 0.65);
          syncSettingsDropdown();
        });
      }
      if (this._sdSoundBtn) {
        this._sdSoundBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          AudioSvc.setSfxEnabled(!AudioSvc.sfxEnabled);
          AudioSvc.playSfx("UiToggle", 0.65);
          syncSettingsDropdown();
        });
      }
      if (this._sdVibrateBtn) {
        this._sdVibrateBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          AudioSvc.setVibrationEnabled(!AudioSvc.vibrationEnabled);
          if (AudioSvc.vibrationEnabled) AudioSvc.vibrate(18);
          AudioSvc.playSfx("UiToggle", 0.65);
          syncSettingsDropdown();
        });
      }

      this.egoBucket.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this.cb.onEgoBucketClick) this.cb.onEgoBucketClick();
      });

      ["magnifier", "wand", "hand"].forEach((t) => {
        const el = document.getElementById(`booster-${t}`);
        if (!el) return;
        this.boosterBtns[t] = {
          el,
          countEl: el.querySelector(".booster-badge-count"),
          addEl: el.querySelector(".booster-badge-add"),
          freeEl: el.querySelector(".booster-badge-free"),
          lockLvlEl: el.querySelector(".lock-lvl"),
          discImg: el.querySelector(".b-disc"),
          ringImg: el.querySelector(".b-ring"),
          token: {},
        };
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.cb.onBoosterClick) this.cb.onBoosterClick(t);
        });
      });
    }

    showLoading(caption, progress = 100) {
      const wasHidden = this.loadingCurtain.classList.contains("hidden");
      this.loadingCurtain.classList.remove("hidden");
      if (caption) this.loadCaption.textContent = caption;
      const clamped = Math.max(4, Math.min(100, progress));
      const next = wasHidden ? clamped : Math.max(this._loadProgress || 0, clamped);
      this._loadProgress = next;
      this.loadBarFill.style.width = `calc(${next}% - 6px)`;
    }

    hideLoading() {
      this.loadingCurtain.classList.add("hidden");
      this._loadProgress = 0;
    }

    waitFrames(count = 2) {
      return new Promise((resolve) => {
        let n = Math.max(1, count);
        const step = () => {
          if (--n <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }

    async enterLoading(caption = "Loading...", startProgress = 18) {
      if (!this.loadingCurtain) return;
      const isHidden = this.loadingCurtain.classList.contains("hidden");
      if (caption) this.loadCaption.textContent = caption;
      if (isHidden) {
        // Reset thanh tiến độ về startProgress tức thì (không tụt ngược từ 100%) trước khi fade-in
        const p = Math.max(4, Math.min(100, startProgress));
        this._loadProgress = p;
        this.loadBarFill.style.transition = "none";
        this.loadBarFill.style.width = `calc(${p}% - 6px)`;
        void this.loadBarFill.offsetWidth;
        this.loadBarFill.style.transition = "";

        this.loadingCurtain.classList.remove("hidden");
        // Đợi fade-in 160ms che kín hoàn toàn màn Win/Lose phía sau trước khi dọn phòng
        await new Promise((r) => setTimeout(r, 170));
        this._loadShownAt = performance.now();
      } else {
        this.showLoading(caption, startProgress);
      }
    }

    async exitLoading(minHoldMs = 130) {
      if (!this.loadingCurtain) return;
      this.showLoading(null, 100);
      if (minHoldMs > 0) {
        const elapsed = performance.now() - (this._loadShownAt || 0);
        const wait = Math.max(0, minHoldMs - elapsed);
        if (wait > 0) {
          await new Promise((r) => setTimeout(r, wait));
        }
      }
      // Chờ 2 nhịp rAF để canvas phòng mới và HUD paint xong hoàn toàn trước khi mở rèm
      await this.waitFrames(2);
      this.loadingCurtain.classList.add("hidden");
      this._loadProgress = 0;
    }

    closeWinOverlay() {
      if (this._winRouletteRaf) { cancelAnimationFrame(this._winRouletteRaf); this._winRouletteRaf = null; }
      this._stopWinTruckAnim();
      if (VFX.stopWinConfetti) VFX.stopWinConfetti();
      if (VFX.stopDialogAmbient) VFX.stopDialogAmbient();
      if (this.winOverlay) this.winOverlay.classList.remove("visible");
      const btn = document.getElementById("win-continue-btn");
      if (btn) btn.dataset.busy = "0";
      this._winSkipReady = false;
      this._winRevealFn = null;
    }

    _stopWinTruckAnim() {
      if (this._winTruckRaf) {
        cancelAnimationFrame(this._winTruckRaf);
        this._winTruckRaf = null;
      }
      if (this._winTruckState && this._winTruckState.engineAudio) {
        this._winTruckState.engineAudio.stop(0.1);
      }
      this._winTruckState = null;
      const canvas = document.getElementById("win-truck-smoke-canvas");
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      const mover = document.getElementById("win-truck-mover");
      const body = document.getElementById("win-truck-body");
      const shadow = document.getElementById("win-truck-shadow");
      if (mover) mover.style.transform = "";
      if (body) body.style.transform = "";
      if (shadow) {
        shadow.style.transform = "";
        shadow.style.opacity = "";
      }
    }

    _startWinTruckAnim() {
      this._stopWinTruckAnim();
      const wrap = document.getElementById("win-truck-wrap");
      const canvas = document.getElementById("win-truck-smoke-canvas");
      const mover = document.getElementById("win-truck-mover");
      const body = document.getElementById("win-truck-body");
      const shadow = document.getElementById("win-truck-shadow");
      if (!wrap || !mover || !body) return;

      const shellRect = this.shell ? this.shell.getBoundingClientRect() : null;
      const wrapRect = wrap.getBoundingClientRect();
      const shellW = (shellRect && shellRect.width > 40) ? shellRect.width : 420;
      const wrapW = (wrapRect && wrapRect.width > 40) ? wrapRect.width : shellW * 0.738;
      const wrapH = (wrapRect && wrapRect.height > 40) ? wrapRect.height : wrapW * (492 / 740);

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const canvasCssW = wrapW * 1.90;
      const canvasCssH = wrapH * 1.70;
      const originX = wrapW * 0.45;
      const originY = wrapH * 0.35;
      let ctx = null;
      if (canvas) {
        canvas.width = Math.max(1, Math.round(canvasCssW * dpr));
        canvas.height = Math.max(1, Math.round(canvasCssH * dpr));
        ctx = canvas.getContext("2d");
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const startX = -(shellW * 0.96);
      const endX = shellW * 1.12;
      const engineAudio = (window.AudioSvc && AudioSvc.startLoopSfx)
        ? AudioSvc.startLoopSfx("TruckEngineLoop", { volume: 0.30, rate: 1.24, fadeIn: 0.12 })
        : null;

      const state = {
        mode: "enter",
        t: 0,
        idleT: 0,
        x: startX,
        smokeAccum: 0,
        exitBurstDone: false,
        exitDoneFired: false,
        exitAudioFaded: false,
        onExitDone: null,
        engineAudio,
        puffs: [],
      };
      this._winTruckState = state;

      const spawnPuff = (truckX, scaleBoost = 1, isHeavy = false) => {
        if (!ctx) return;
        const baseR = wrapW * (isHeavy ? (0.046 + Math.random() * 0.022) : (0.028 + Math.random() * 0.014)) * scaleBoost;
        const lobeCount = isHeavy ? 5 : 4;
        const lobes = [];
        for (let i = 0; i < lobeCount; i++) {
          const ang = (i / lobeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
          const dist = baseR * (0.28 + Math.random() * 0.30);
          lobes.push({
            dx: Math.cos(ang) * dist,
            dy: Math.sin(ang) * dist * 0.82,
            r: baseR * (0.62 + Math.random() * 0.36),
          });
        }
        // Thêm 1 múi lõi giữa cho đám mây đầy đặn
        lobes.push({ dx: 0, dy: -baseR * 0.06, r: baseR * 0.92 });

        state.puffs.push({
          x: originX + truckX + wrapW * (0.004 - Math.random() * 0.014),
          y: originY + wrapH * (0.772 + (Math.random() - 0.5) * 0.024),
          vx: -wrapW * (isHeavy ? (0.30 + Math.random() * 0.28) : (0.11 + Math.random() * 0.12)),
          vy: -wrapH * (isHeavy ? (0.12 + Math.random() * 0.16) : (0.14 + Math.random() * 0.12)),
          age: 0,
          life: isHeavy ? (0.72 + Math.random() * 0.34) : (0.82 + Math.random() * 0.32),
          s0: isHeavy ? (0.42 + Math.random() * 0.16) : (0.36 + Math.random() * 0.14),
          s1: isHeavy ? (1.65 + Math.random() * 0.55) : (1.28 + Math.random() * 0.36),
          rot: (Math.random() - 0.5) * 0.8,
          vrot: (Math.random() - 0.5) * 0.95,
          maxAlpha: isHeavy ? 0.72 : 0.54,
          lobes,
        });
      };

      const drawPuffs = () => {
        if (!ctx) return;
        ctx.clearRect(0, 0, canvasCssW, canvasCssH);
        for (let i = 0; i < state.puffs.length; i++) {
          const p = state.puffs[i];
          const u = p.age / p.life;
          const sc = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - u, 2.2));
          const fadeIn = Math.min(1, u / 0.14);
          const fadeOut = Math.pow(Math.max(0, 1 - Math.max(0, (u - 0.14) / 0.86)), 1.55);
          const alpha = fadeIn * fadeOut * p.maxAlpha;
          if (alpha <= 0.008) continue;

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(sc, sc);

          // Lớp bóng đáy ấm rất mềm tạo chiều sâu đám mây
          for (let j = 0; j < p.lobes.length; j++) {
            const lb = p.lobes[j];
            const sy = lb.dy + lb.r * 0.18;
            const sg = ctx.createRadialGradient(lb.dx, sy, lb.r * 0.08, lb.dx, sy, lb.r * 1.05);
            sg.addColorStop(0, `rgba(182, 148, 114, ${(alpha * 0.30).toFixed(3)})`);
            sg.addColorStop(0.65, `rgba(182, 148, 114, ${(alpha * 0.10).toFixed(3)})`);
            sg.addColorStop(1, "rgba(182, 148, 114, 0)");
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(lb.dx, sy, lb.r * 1.05, 0, Math.PI * 2);
            ctx.fill();
          }

          // Thân mây trắng kem mềm bồng bềnh (không viền cứng)
          for (let j = 0; j < p.lobes.length; j++) {
            const lb = p.lobes[j];
            const g = ctx.createRadialGradient(
              lb.dx - lb.r * 0.14,
              lb.dy - lb.r * 0.18,
              lb.r * 0.08,
              lb.dx,
              lb.dy,
              lb.r
            );
            g.addColorStop(0, `rgba(255, 253, 246, ${(alpha * 0.96).toFixed(3)})`);
            g.addColorStop(0.52, `rgba(249, 238, 218, ${(alpha * 0.68).toFixed(3)})`);
            g.addColorStop(0.82, `rgba(236, 218, 190, ${(alpha * 0.22).toFixed(3)})`);
            g.addColorStop(1, "rgba(232, 212, 184, 0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(lb.dx, lb.dy, lb.r, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
        }
      };

      // Đặt vị trí ban đầu ngoài mép trái ngay lập tức để tránh nháy ở giữa 1 frame
      mover.style.transform = `translate3d(${startX.toFixed(1)}px, 0, 0)`;

      let lastTs = performance.now();
      const step = (now) => {
        if (this._winTruckState !== state || !this.winOverlay || !this.winOverlay.classList.contains("visible")) {
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        let x = state.x;
        let y = 0;
        let pitch = 0;
        let skewX = 0;
        let sx = 1;
        let sy = 1;

        if (state.mode === "enter") {
          state.t += dt;
          const moveDur = 0.80;
          const settleDur = 0.24;
          const totalDur = moveDur + settleDur;
          const overshoot = wrapW * 0.026;

          if (state.t <= moveDur) {
            const p = state.t / moveDur;
            const ease = 1 - Math.pow(1 - p, 3);
            x = startX + (overshoot - startX) * ease;
            const speedNorm = Math.pow(1 - p, 1.55);

            // Giảm tua máy dần khi xe phanh chậm lại vào giữa
            if (state.engineAudio) {
              state.engineAudio.setRate(0.86 + speedNorm * 0.38, 0.08);
              state.engineAudio.setVolume(0.13 + speedNorm * 0.17, 0.08);
            }

            // Rung mặt đường theo bánh xe lăn + ngóc mũi nhẹ khi đang chạy nhanh
            const wheelWave = Math.sin(state.t * 28);
            y = -Math.abs(wheelWave) * (wrapH * 0.022) * speedNorm;
            pitch = -1.7 * speedNorm + wheelWave * 0.85 * speedNorm;
            skewX = -1.8 * speedNorm;

            // Bắt đầu chúi mũi phanh nhẹ ở 35% cuối chặng vào
            if (p > 0.62) {
              const bp = (p - 0.62) / 0.38;
              const dip = Math.sin(bp * Math.PI * 0.5);
              pitch += 3.6 * dip;
              y += wrapH * 0.014 * dip;
              sx = 1 + 0.024 * dip;
              sy = 1 - 0.024 * dip;
            }

            state.smokeAccum += dt;
            const interval = 0.044 + (1 - speedNorm) * 0.055;
            while (state.smokeAccum >= interval) {
              state.smokeAccum -= interval;
              spawnPuff(x, 0.85 + speedNorm * 0.32, true);
            }
          } else if (state.t <= totalDur) {
            // Đàn hồi phanh dừng ở giữa (suspension settle)
            const sp = (state.t - moveDur) / settleDur;
            x = overshoot * Math.pow(1 - sp, 2);
            const damp = Math.exp(-sp * 3.8) * Math.cos(sp * Math.PI * 1.45);
            pitch = 3.2 * damp;
            y = wrapH * 0.012 * damp;
            sx = 1 + 0.02 * damp;
            sy = 1 - 0.02 * damp;
            if (state.engineAudio) {
              state.engineAudio.setRate(0.85, 0.12);
              state.engineAudio.setVolume(0.12, 0.12);
            }
          } else {
            x = 0;
            state.mode = "idle";
            state.idleT = 0;
            state.smokeAccum = 0.22;
          }
        } else if (state.mode === "idle") {
          state.idleT += dt;
          x = 0;
          // Nổ máy tại chỗ: rung nhẹ tần số động cơ + nhịp thở dịu
          const eng = Math.sin(state.idleT * 28);
          const breath = Math.sin(state.idleT * 3.0);
          y = eng * (wrapH * 0.0042) + breath * (wrapH * 0.0085);
          pitch = Math.sin(state.idleT * 14) * 0.32 + Math.cos(state.idleT * 3.0) * 0.28;
          sx = 1 - eng * 0.003;
          sy = 1 + eng * 0.005;

          state.smokeAccum += dt;
          if (state.smokeAccum >= 0.48) {
            state.smokeAccum = 0;
            spawnPuff(x, 0.86, false);
          }
        } else if (state.mode === "exit") {
          state.t += dt;
          const revDur = 0.17;
          const driveDur = 0.65;
          const backX = -wrapW * 0.044;

          if (!state.exitBurstDone) {
            state.exitBurstDone = true;
            if (window.AudioSvc) {
              AudioSvc.playSfx("TruckRev", 0.56, 1.04);
            }
            if (state.engineAudio) {
              state.engineAudio.setRate(1.52, 0.22);
              state.engineAudio.setVolume(0.36, 0.08);
            }
            for (let i = 0; i < 5; i++) {
              spawnPuff(state.x - i * wrapW * 0.010, 0.92 + Math.random() * 0.30, true);
            }
          }

          if (state.t <= revDur) {
            // Pha rồ ga chuẩn bị (lùi nhẹ, ngóc mũi, nén giảm xóc)
            const rp = state.t / revDur;
            const ease = 1 - Math.pow(1 - rp, 2);
            x = state.exitStartX + (backX - state.exitStartX) * ease;
            pitch = -4.4 * ease;
            y = wrapH * 0.016 * ease + Math.sin(state.t * 48) * (wrapH * 0.006);
            sx = 1 + 0.045 * ease;
            sy = 1 - 0.045 * ease;

            state.smokeAccum += dt;
            while (state.smokeAccum >= 0.040) {
              state.smokeAccum -= 0.040;
              spawnPuff(x, 1.05, true);
            }
          } else {
            // Pha tăng tốc vọt sang phải thoát khỏi khung hình
            const dp = Math.min(1, (state.t - revDur) / driveDur);
            const ease = 0.32 * dp * dp + 0.68 * dp * dp * dp;
            x = backX + (endX - backX) * ease;
            const speedNorm = Math.min(1, dp * 1.35);

            if (dp > 0.55 && !state.exitAudioFaded && state.engineAudio) {
              state.exitAudioFaded = true;
              state.engineAudio.stop(0.34);
              state.engineAudio = null;
            }

            const wheelWave = Math.sin(state.t * 36);
            y = -Math.abs(wheelWave) * (wrapH * 0.024) * speedNorm;
            pitch = -3.6 * (1 - dp * 0.45) + wheelWave * 0.9 * speedNorm;
            skewX = -3.4 * speedNorm;
            sx = 1 + 0.03 * speedNorm;
            sy = 1 - 0.02 * speedNorm;

            if (dp < 0.86) {
              state.smokeAccum += dt;
              while (state.smokeAccum >= 0.036) {
                state.smokeAccum -= 0.036;
                spawnPuff(x, 1.0 + speedNorm * 0.25, true);
              }
            }

            if (dp >= 1 && !state.exitDoneFired) {
              state.exitDoneFired = true;
              const cb = state.onExitDone;
              state.onExitDone = null;
              if (cb) cb();
            }
          }
        }

        state.x = x;
        mover.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
        body.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) rotate(${pitch.toFixed(2)}deg) skewX(${skewX.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

        if (shadow) {
          const lift = Math.max(0, -y / Math.max(1, wrapH));
          const shScaleX = Math.max(0.88, 1 - lift * 1.15);
          const shOpacity = Math.max(0.65, 1 - lift * 1.4);
          shadow.style.transform = `translateX(-50%) scaleX(${shScaleX.toFixed(3)})`;
          shadow.style.opacity = shOpacity.toFixed(3);
        }

        // Cập nhật vị trí các đám mây khói và vẽ lên Canvas 2D
        for (let i = state.puffs.length - 1; i >= 0; i--) {
          const p = state.puffs[i];
          p.age += dt;
          if (p.age >= p.life) {
            state.puffs.splice(i, 1);
            continue;
          }
          p.vx *= Math.pow(0.22, dt);
          p.vy -= wrapH * 0.07 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
        }
        drawPuffs();

        this._winTruckRaf = requestAnimationFrame(step);
      };

      this._winTruckRaf = requestAnimationFrame(step);
    }

    _driveWinTruckOut(onDone) {
      const state = this._winTruckState;
      if (!state) {
        if (onDone) onDone();
        return;
      }
      if (state.mode === "exit") {
        if (state.exitDoneFired) {
          if (onDone) onDone();
        } else {
          state.onExitDone = onDone;
        }
        return;
      }
      state.mode = "exit";
      state.t = 0;
      state.smokeAccum = 0;
      state.exitStartX = state.x;
      state.exitBurstDone = false;
      state.exitDoneFired = false;
      state.exitAudioFaded = false;
      state.onExitDone = onDone;
    }

    setDifficultyTheme(diff) {
      const theme = diff === 2 ? "superhard" : diff === 1 ? "hard" : "normal";
      this.shell.setAttribute("data-theme", theme);
    }

    setLevelNumber(lv) {
      this.shell.setAttribute("data-lv", String(lv));
      this.lvlText.textContent = `Level ${lv}`;
    }

    setCoins(coins, visibleOnHud = true) {
      const fmt = coins >= 10000 ? `${(coins / 1000).toFixed(2).replace(/\.00$/, "")}k` : String(coins);
      this.hudCoinText.textContent = fmt;
      this.hudCoinPill.classList.add("visible");
      if (this.homeCoinsLabel) this.homeCoinsLabel.textContent = fmt;
      const dlgCoin = this.dlgBackdrop.querySelector(".coins-pill-btn .cp-val");
      if (dlgCoin) dlgCoin.textContent = fmt;
      if (this.winTopCoinsVal) this.winTopCoinsVal.textContent = fmt;
    }

    setTimer(active, seconds = 0) {
      this.timerPill.classList.toggle("visible", !!active);
      if (!active) return;
      const s = Math.max(0, Math.ceil(seconds));
      const mm = String(Math.floor(s / 60)).padStart(2, "0");
      const ss = String(s % 60).padStart(2, "0");
      this.timerText.textContent = `${mm}:${ss}`;
      this.timerPill.classList.toggle("warn", s > 0 && s <= 20);
    }

    setVignette(warn) {
      this.vignette.classList.toggle("active", !!warn);
    }

    resetHudPositions() {
      this.hudTop.style.transition = "none";
      this.boosterBar.style.transition = "none";
      this.hudTop.style.transform = "";
      this.boosterBar.style.transform = "";
      void this.hudTop.offsetWidth;
      this.hudTop.style.transition = "";
      this.boosterBar.style.transition = "";
      this.setTrayEgoShifted(false);
      this.hideEgoBucketInstant();
      this.hideEgoPopup(true);
      this.hideEgoTooltip();
      this.setMagicHandArmedUI(false);
      this.pbEl.style.transform = "translateX(135%)";
    }

    exitHudForRoomClear() {
      this.hudTop.style.transform = "translateY(-125%)";
      this.boosterBar.style.transform = "translateY(155%)";
    }

    // ================= BASKETS =================
    updateBaskets(baskets, unlockCost, queueRemaining, getCatName) {
      let anyActive = false;
      for (let i = 0; i < baskets.length; i++) {
        if (baskets[i].hasOrder || baskets[i].completing) anyActive = true;
      }

      const visibleIndices = [];
      const wasVisible = [];
      for (let i = 0; i < this.baskets.length && i < baskets.length; i++) {
        const ab = baskets[i];
        const bv = this.baskets[i];
        wasVisible[i] = bv.slot.style.display !== "none" && bv.currentLeftPct !== null;
        let vis = false;
        if (!anyActive && queueRemaining === 0) vis = false;
        else if (ab.unlocked) vis = ab.hasOrder || ab.completing;
        else vis = queueRemaining > 0;

        if (!vis) {
          Tween.killTarget(bv.shiftToken);
          bv.shiftOffsetPx = 0;
          bv.currentLeftPct = null;
          bv.slot.style.transform = "translateX(-50%)";
          bv.slot.style.willChange = "";
          bv.slot.style.display = "none";
          continue;
        }
        bv.slot.style.display = "block";
        visibleIndices.push(i);

        if (!ab.unlocked) {
          bv.isLocked = true;
          bv.root.style.display = "none";
          bv.lockedWrap.style.display = "flex";
          if (bv.unlockPriceEl) bv.unlockPriceEl.textContent = String(unlockCost);
        } else {
          bv.isLocked = false;
          bv.lockedWrap.style.display = "none";
          bv.root.style.display = "block";
          if (!ab.completing) {
            bv.lidImg.style.display = "none";
            bv.seal.style.transform = "translate(-50%, -50%) scale(0)";
            bv.info.style.display = "block";
            bv.nameEl.style.display = "-webkit-box";
            bv.nameEl.textContent = getCatName(ab.categoryType);
            bv.nameEl.style.removeProperty("font-size");
            if (bv.nameEl.clientWidth > 0 && bv.nameEl.scrollWidth > bv.nameEl.clientWidth) {
              const curPx = parseFloat(getComputedStyle(bv.nameEl).fontSize) || 14;
              const fitPx = Math.max(9, Math.floor((curPx * (bv.nameEl.clientWidth / bv.nameEl.scrollWidth)) * 10) / 10);
              bv.nameEl.style.setProperty("font-size", `${fitPx}px`, "important");
            }
            bv.countEl.textContent = `${ab.collectedCount}/${ab.targetCount}`;
            if (bv.previewImg) {
              const g = window.Game;
              let pick = null;
              if (g && g.customLevelMode && g.customCategoryIcons && g.customCategoryIcons[ab.categoryType]) {
                pick = g.customCategoryIcons[ab.categoryType];
              }
              if (!pick) {
                const mf = (window.TIDY_ART && window.TIDY_ART.manifest) || {};
                const pref = `art/items/${ab.categoryType}-`;
                const lv = Number(this.shell.getAttribute("data-lv") || 1);
                if (lv === 1 && !(g && g.customLevelMode)) {
                  const lv1Map = {
                    100: "art/items/100-n2.png",
                    101: "art/items/101-n3.png",
                    102: "art/items/102-n6.png",
                    103: "art/items/103-n3.png",
                    104: "art/items/104-n2.png",
                  };
                  pick = lv1Map[ab.categoryType] || null;
                }
                if (!pick) {
                  const keys = Object.keys(mf);
                  for (let ki = 0; ki < keys.length; ki++) {
                    if (keys[ki].startsWith(pref)) {
                      pick = keys[ki];
                      break;
                    }
                  }
                }
              }
              const flipOrderIcon = Number(this.shell.getAttribute("data-lv") || 1) === 1 && !(g && g.customLevelMode);
              if (pick) {
                _applyBasketSticker(bv.previewImg, pick, flipOrderIcon);
              } else {
                bv.previewImg.dataset.stickerSrc = "";
                bv.previewImg.style.display = "none";
              }
            }
          }
        }
      }

      const n = visibleIndices.length;
      const spacingPct = this.shell.classList.contains("new-ui-theme") ? 27.5 : 32.2;
      const rowW = (this.basketsRow && this.basketsRow.clientWidth) || this.shellRect().width || 394;
      for (let k = 0; k < n; k++) {
        const idx = visibleIndices[k];
        const bv = this.baskets[idx];
        const leftPct = 50 + (k - (n - 1) * 0.5) * spacingPct;
        const prevLeft = bv.currentLeftPct;

        if (wasVisible[idx] && prevLeft !== null && Math.abs(prevLeft - leftPct) > 0.05) {
          const deltaPx = ((prevLeft - leftPct) / 100) * rowW;
          const startOffset = (bv.shiftOffsetPx || 0) + deltaPx;
          bv.slot.style.left = `${leftPct}%`;
          bv.currentLeftPct = leftPct;
          Tween.killTarget(bv.shiftToken);
          bv.shiftOffsetPx = startOffset;
          bv.slot.style.willChange = "transform";
          bv.slot.style.transform = `translate3d(calc(-50% + ${startOffset.toFixed(2)}px), 0, 0)`;
          Tween.to({
            target: bv.shiftToken,
            duration: 0.34,
            ease: Tween.Ease.OutCubic,
            onUpdate: (v) => {
              const cur = startOffset * (1 - v);
              bv.shiftOffsetPx = cur;
              bv.slot.style.transform = `translate3d(calc(-50% + ${cur.toFixed(2)}px), 0, 0)`;
            },
            onComplete: () => {
              bv.shiftOffsetPx = 0;
              bv.slot.style.transform = "translateX(-50%)";
              bv.slot.style.willChange = "";
            },
          });
        } else if (prevLeft === null || Math.abs(prevLeft - leftPct) > 0.05) {
          Tween.killTarget(bv.shiftToken);
          bv.shiftOffsetPx = 0;
          bv.currentLeftPct = leftPct;
          bv.slot.style.left = `${leftPct}%`;
          bv.slot.style.transform = "translateX(-50%)";
          bv.slot.style.willChange = "";
        }
      }
      if (this.shell.classList.contains("new-ui-theme")) {
        for (let k = 0; k < n; k++) {
          const bv = this.baskets[visibleIndices[k]];
          const txt = bv.countEl.textContent;
          if (!wasVisible[visibleIndices[k]] || bv._lastNineSliceCount !== txt) {
            bv._lastNineSliceCount = txt;
            this._applyNineSlice(bv.countEl, "new_ui_order_count");
          }
        }
      }
    }

    setBasketCount(idx, got, total) {
      const bv = this.baskets[idx];
      if (!bv) return;
      bv.countEl.textContent = `${got}/${total}`;
      if (this.shell && this.shell.classList.contains("new-ui-theme")) {
        this._applyNineSlice(bv.countEl, "new_ui_order_count");
      }
    }

    getBasketMouthPos(idx) {
      const bv = this.baskets[idx];
      if (!bv) return { x: 180, y: 110 };
      const r = this.toLocalPos(bv.slot);
      // In new-ui-theme (art/new_ui/box_open.png 256x200), the front inner lip of the open mouth sits at y=25/200 (0.125)
      const mouthRatio = this.shell && this.shell.classList.contains("new-ui-theme") ? 0.125 : 0.24;
      return { x: r.x, y: r.top + r.h * mouthRatio };
    }

    getBasketCenterPos(idx) {
      const bv = this.baskets[idx];
      if (!bv) return { x: 180, y: 120 };
      return this.toLocalPos(bv.slot);
    }

    playBasketLand(idx) {
      const bv = this.baskets[idx];
      if (!bv) return;
      Tween.killTarget(bv.animToken);
      Tween.punch(
        bv.animToken,
        0.26,
        (w) => {
          bv.root.style.transform = `scale(${1 + w * 0.075}, ${1 - w * 0.075})`;
          bv.countEl.style.transform = `scale(${1 + Math.abs(w) * 0.16})`;
        },
        () => {
          bv.root.style.transform = "scale(1)";
          bv.countEl.style.transform = "scale(1)";
        }
      );
    }

    playBasketNewOrder(idx) {
      const bv = this.baskets[idx];
      if (!bv) return;
      Tween.killTarget(bv.animToken);
      bv.root.style.transform = "scale(0)";
      Tween.to({
        target: bv.animToken,
        duration: 0.28,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          bv.root.style.transform = `scale(${Math.max(0, v)})`;
        },
        onComplete: () => {
          bv.root.style.transform = "scale(1)";
        },
      });
    }

    playBasketComplete(idx, onDone) {
      const bv = this.baskets[idx];
      if (!bv) {
        if (onDone) onDone();
        return;
      }
      Tween.killTarget(bv.animToken);
      bv.lidImg.style.display = "block";
      bv.lidImg.style.transform = "translate(-50%, -30px)";
      bv.seal.style.transform = "translate(-50%, -50%) scale(0)";

      const seq = Tween.sequence(bv.animToken);
      seq.append({
        duration: 0.12,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v) => {
          bv.lidImg.style.transform = `translate(-50%, ${Tween.lerp(-28, 0, v)}px)`;
        },
      });
      seq.appendCallback(() => {
        bv.info.style.display = "none";
        if (window.AudioSvc) AudioSvc.playSfx("BasketLidShut", 0.78, 1.0);
      });
      seq.append({
        duration: 0.06,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v) => {
          bv.root.style.transform = `scale(${Tween.lerp(1, 1.07, v)}, ${Tween.lerp(1, 0.91, v)})`;
        },
      });
      seq.append({
        duration: 0.14,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          bv.root.style.transform = `scale(${Tween.lerp(1.07, 1, v)}, ${Tween.lerp(0.91, 1, v)})`;
        },
      });
      seq.appendCallback(() => {
        const c = this.getBasketCenterPos(idx);
        VFX.playBasketCompleteVfx(c.x, c.y);
      });
      seq.append({
        duration: 0.18,
        ease: Tween.Ease.OutBack,
        onUpdate: (v, raw) => {
          const sc = Tween.lerp(1.65, 1.0, v);
          const rot = Tween.lerp(12, 0, raw);
          bv.seal.style.transform = `translate(-50%, -50%) scale(${sc}) rotate(${rot}deg)`;
        },
      });
      seq.appendInterval(0.32);
      seq.append({
        duration: 0.22,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          bv.root.style.transform = `scale(${Math.max(0, 1 - v)})`;
        },
      });
      seq.onComplete(() => {
        bv.seal.style.transform = "translate(-50%, -50%) scale(0)";
        bv.lidImg.style.display = "none";
        bv.lidImg.style.transform = "translate(-50%, 0px)";
        bv.root.style.transform = "scale(1)";
        if (onDone) onDone();
      });
    }

    // ================= TRAY & EGO BUCKET =================
    getTraySlotPos(idx) {
      const sv = this.slots[idx];
      if (!sv) return { x: 180, y: 185 };
      return this.toLocalPos(sv.el);
    }

    updateTray(trayEntries, unlockedCount, unlockCost = 80) {
      const warnLast = unlockedCount - trayEntries.length === 1;
      for (let i = 0; i < this.slots.length; i++) {
        const sv = this.slots[i];
        const locked = i >= unlockedCount;
        sv.el.classList.toggle("locked", locked);
        sv.lockEl.style.display = locked ? "flex" : "none";
        if (sv.costSpan) sv.costSpan.textContent = String(unlockCost);
        sv.el.classList.toggle("warn", !locked && warnLast && i === unlockedCount - 1);

        if (!locked && i < trayEntries.length && !trayEntries[i].inFlight) {
          const ent = trayEntries[i];
          const fx = ent.mirrorX ? -1 : 1;
          const fy = ent.mirrorY ? -1 : 1;
          sv.itemImg.src = ent.imgSrc;
          sv.itemImg.dataset.fx = String(fx);
          sv.itemImg.dataset.fy = String(fy);
          sv.itemImg.style.display = "block";
          sv.itemImg.style.transform = `scale(${fx}, ${fy})`;
        } else {
          sv.itemImg.style.display = "none";
        }
      }
    }

    playTraySlotLand(idx) {
      const sv = this.slots[idx];
      if (!sv) return;
      const fx = Number(sv.itemImg.dataset.fx) || 1;
      const fy = Number(sv.itemImg.dataset.fy) || 1;
      Tween.killTarget(sv.animToken);
      Tween.punch(
        sv.animToken,
        0.22,
        (w) => {
          const s = 1 + w * 0.22;
          sv.itemImg.style.transform = `scale(${fx * s}, ${fy * s})`;
        },
        () => {
          sv.itemImg.style.transform = `scale(${fx}, ${fy})`;
        }
      );
    }

    playTraySmoothShift(fromIdx, count) {
      for (let i = fromIdx; i < count && i + 1 < this.slots.length; i++) {
        const cur = this.slots[i];
        const next = this.slots[i + 1];
        const dx = next.el.offsetLeft - cur.el.offsetLeft;
        const fx = Number(cur.itemImg.dataset.fx) || 1;
        const fy = Number(cur.itemImg.dataset.fy) || 1;
        Tween.killTarget(cur.animToken);
        Tween.to({
          target: cur.animToken,
          duration: 0.20,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            const x = Tween.lerp(dx, 0, v);
            cur.itemImg.style.transform = `translateX(${x}px) scale(${fx}, ${fy})`;
          },
          onComplete: () => {
            cur.itemImg.style.transform = `scale(${fx}, ${fy})`;
          },
        });
      }
    }

    setTrayEgoShifted(shifted) {
      this.trayBar.classList.toggle("ego-shifted", !!shifted);
    }

    getEgoMouthPos() {
      const r = this.toLocalPos(this.egoBucket);
      return { x: r.x, y: r.top + r.h * 0.22 };
    }

    playTraySlotUnlock(idx) {
      const sv = this.slots[idx];
      if (!sv) return;
      Tween.killTarget(sv.animToken);
      sv.el.style.transform = "scale(0)";
      Tween.to({
        target: sv.animToken,
        duration: 0.28,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          sv.el.style.transform = `scale(${Math.max(0, v)})`;
        },
        onComplete: () => {
          sv.el.style.transform = "";
        },
      });
    }

    showEgoBucket(items, animatePop = false, tooltipText = null) {
      const wasHidden = this.egoBucket.style.display !== "block";
      this.egoBucket.style.display = "block";
      this.refreshEgoBucket(items);
      if (animatePop && wasHidden) {
        Tween.killTarget(this.egoBucket);
        this.egoBucket.style.transform = "translateY(-50%) scale(0)";
        Tween.to({
          target: this.egoBucket,
          duration: 0.34,
          delay: 0.06,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => {
            this.egoBucket.style.transform = `translateY(-50%) scale(${Math.max(0, v)})`;
          },
          onComplete: () => {
            this.egoBucket.style.transform = "translateY(-50%) scale(1)";
            if (tooltipText) this.showEgoTooltip(tooltipText);
          },
        });
      }
    }

    showEgoTooltip(text) {
      Tween.killTarget(this._egoTipTarget);
      this.egoTooltip.textContent = text;
      this._applyNineSlice(this.egoTooltip, "text_bubble", { maxScale: 0.20 });
      const seq = Tween.sequence(this._egoTipTarget);
      seq.append({
        duration: 0.22,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.egoTooltip.style.transform = `scale(${Math.max(0, v)})`;
        },
      });
      seq.appendInterval(2.6);
      seq.append({
        duration: 0.18,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.egoTooltip.style.transform = `scale(${Math.max(0, 1 - v)})`;
        },
      });
    }

    hideEgoTooltip() {
      Tween.killTarget(this._egoTipTarget);
      this.egoTooltip.style.transform = "scale(0)";
    }

    _populateBucketPeeks(peeksContainer, countEl, items) {
      countEl.textContent = String(items.length);
      peeksContainer.innerHTML = "";
      const positions = [
        { left: "50%", top: "8%", rot: 0, z: 3 },
        { left: "26%", top: "13%", rot: -10, z: 2 },
        { left: "74%", top: "13%", rot: 10, z: 1 },
      ];
      for (let i = 0; i < Math.min(3, items.length); i++) {
        const it = items[items.length - 1 - i];
        const im = document.createElement("img");
        im.className = "ego-peek-icon";
        im.src = it.imgSrc;
        im.style.left = positions[i].left;
        im.style.top = positions[i].top;
        im.style.zIndex = String(positions[i].z);
        im.style.transform = `translateX(-50%) rotate(${positions[i].rot}deg) scale(${it.mirrorX ? -1 : 1}, ${it.mirrorY ? -1 : 1})`;
        peeksContainer.appendChild(im);
      }
    }

    refreshEgoBucket(items) {
      this._populateBucketPeeks(this.egoPeeks, this.egoCount, items);
      if (this.egoPopup.style.display === "grid") {
        if (!items || items.length === 0) {
          this.hideEgoPopup();
        } else {
          this._renderEgoPopupItems(items);
          this._applyNineSlice(this.egoPopup, "ego_popup");
        }
      }
    }

    playEgoLand() {
      Tween.killTarget(this.egoBucket);
      Tween.punch(
        this.egoBucket,
        0.22,
        (w) => {
          this.egoBucket.style.transform = `translateY(-50%) scale(${1 + w * 0.13}, ${1 - w * 0.13})`;
          this.egoCount.style.transform = `translate(-50%, -50%) scale(${1 + Math.abs(w) * 0.26})`;
        },
        () => {
          this.egoBucket.style.transform = "translateY(-50%) scale(1)";
          this.egoCount.style.transform = "translate(-50%, -50%) scale(1)";
        }
      );
    }

    hideEgoBucketAnimated() {
      if (this.egoBucket.style.display !== "block") return;
      Tween.killTarget(this.egoBucket);
      Tween.to({
        target: this.egoBucket,
        duration: 0.20,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.egoBucket.style.transform = `translateY(-50%) scale(${Math.max(0, 1 - v)})`;
        },
        onComplete: () => {
          this.egoBucket.style.display = "none";
          this.egoBucket.style.transform = "translateY(-50%) scale(1)";
        },
      });
    }

    hideEgoBucketInstant() {
      Tween.killTarget(this.egoBucket);
      this.egoBucket.style.display = "none";
      this.egoBucket.style.transform = "translateY(-50%) scale(1)";
    }

    toggleEgoPopup(items) {
      this.hideEgoTooltip();
      if (this.egoPopup.style.display === "grid" && !this._egoPopupClosing) {
        this.hideEgoPopup();
        return;
      }
      if (!items || items.length === 0) return;
      this._egoPopupClosing = false;
      Tween.killTarget(this.egoPopup);
      this._renderEgoPopupItems(items);
      this.egoPopup.style.display = "grid";
      this._applyNineSlice(this.egoPopup, "ego_popup");
      this.egoPopup.style.transform = "scale(0)";
      Tween.to({
        target: this.egoPopup,
        duration: 0.22,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.egoPopup.style.transform = `scale(${Math.max(0, v)})`;
        },
        onComplete: () => {
          this.egoPopup.style.transform = "scale(1)";
        },
      });
      clearTimeout(this._egoAutoHide);
      this._egoAutoHide = setTimeout(() => this.hideEgoPopup(), 5000);
    }

    _renderEgoPopupItems(items) {
      this.egoPopup.innerHTML = "";
      const maxPerRow = 7;
      const maxSlots = 14;
      const shown = Math.min(items.length, maxSlots);
      const cols = Math.max(1, Math.min(shown, maxPerRow));
      this.egoPopup.style.setProperty("--ego-cols", String(cols));
      for (let i = 0; i < shown; i++) {
        const cell = document.createElement("div");
        cell.className = "ego-popup-cell";
        if (items.length > maxSlots && i === shown - 1) {
          cell.innerHTML = `<span class="tr-text" style="font-size:13px">+${items.length - (shown - 1)}</span>`;
        } else {
          cell.innerHTML = `<img src="${items[i].imgSrc}" style="transform:scale(${items[i].mirrorX ? -1 : 1}, ${items[i].mirrorY ? -1 : 1})" alt="" />`;
        }
        this.egoPopup.appendChild(cell);
      }
    }

    hideEgoPopup(instant = false) {
      clearTimeout(this._egoAutoHide);
      if (this.egoPopup.style.display !== "grid") return;
      Tween.killTarget(this.egoPopup);
      if (instant) {
        this._egoPopupClosing = false;
        this.egoPopup.style.display = "none";
        this.egoPopup.style.transform = "scale(1)";
        return;
      }
      this._egoPopupClosing = true;
      Tween.to({
        target: this.egoPopup,
        duration: 0.14,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.egoPopup.style.transform = `scale(${Math.max(0, 1 - v)})`;
        },
        onComplete: () => {
          this._egoPopupClosing = false;
          this.egoPopup.style.display = "none";
          this.egoPopup.style.transform = "scale(1)";
        },
      });
    }

    // ================= PROGRESS BADGE =================
    playProgressMilestone(fromProg, toProg, caption = "Clean") {
      Tween.killTarget(this._pbTarget);
      this.pbCap.textContent = caption;
      this._drawProgressRing(fromProg);

      const seq = Tween.sequence(this._pbTarget);
      seq.append({
        duration: 0.40,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.pbEl.style.transform = `translateX(${Tween.lerp(135, 0, v)}%)`;
        },
      });
      seq.append({
        duration: 0.52,
        ease: Tween.Ease.OutQuad,
        onUpdate: (v) => {
          this._drawProgressRing(Tween.lerp(fromProg, toProg, v));
        },
      });
      seq.appendCallback(() => {
        this._drawProgressRing(toProg);
        const r = this.toLocalPos(this.pbCanvas);
        VFX.playEnterStars(r.x, r.y, 4, 0.80, false);
      });
      seq.append({
        duration: 0.28,
        ease: Tween.Ease.Linear,
        onUpdate: (_, u) => {
          const p = 1 + Math.sin(u * Math.PI * 3) * (1 - u) * 0.24;
          this.pbPct.style.transform = `scale(${p})`;
        },
        onComplete: () => {
          this.pbPct.style.transform = "scale(1)";
        },
      });
      seq.appendInterval(1.0);
      seq.append({
        duration: 0.30,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.pbEl.style.transform = `translateX(${Tween.lerp(0, 135, v)}%)`;
        },
      });
    }

    _drawProgressRing(prog) {
      const p = Math.max(0, Math.min(1, prog));
      this.pbPct.textContent = `${Math.round(p * 100)}%`;
      const c = this.pbCanvas;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = 56 * dpr;
      c.height = 56 * dpr;
      const ctx = c.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, 56, 56);

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(28, 28, 26.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#111b58";
      ctx.beginPath();
      ctx.arc(28, 28, 24.2, 0, Math.PI * 2);
      ctx.fill();

      if (p > 0.01) {
        const startA = -Math.PI * 0.5;
        const endA = startA + Math.max(0.34, p * Math.PI * 2);
        const grad = ctx.createLinearGradient(0, 4, 0, 52);
        grad.addColorStop(0, "#7DFF6B");
        grad.addColorStop(1, "#1ED660");
        ctx.strokeStyle = grad;
        ctx.lineCap = "round";
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(28, 28, 20.5, startA, endA);
        ctx.stroke();
      }

      ctx.fillStyle = "#192b7c";
      ctx.beginPath();
      ctx.arc(28, 28, 17, 0, Math.PI * 2);
      ctx.fill();
    }

    // ================= BOOSTERS =================
    refreshBoosters(states, animateEntrance = false) {
      const unlockedKeys = ["magnifier", "hand", "wand"].filter((k) => states[k] && states[k].unlocked);
      const isNewUi = this.shell.classList.contains("new-ui-theme");
      this.boosterBar.style.justifyContent = "center";
      if (isNewUi) {
        this.boosterBar.style.display = unlockedKeys.length > 0 ? "" : "none";
      }

      let idx = 0;
      ["magnifier", "hand", "wand"].forEach((key) => {
        const b = this.boosterBtns[key];
        const st = states[key];
        if (!b || !st) return;

        b.el.classList.toggle("unlocked", !!st.unlocked);
        if (!st.unlocked) return;

        b.el.classList.toggle("armed", !!st.armed);
        if (b.discImg) b.discImg.src = st.armed ? "art/boosters/booster_disc_armed.png" : "art/boosters/booster_disc.png";
        if (b.ringImg) b.ringImg.src = "art/boosters/booster_ring.png";

        if (isNewUi) {
          b.freeEl.style.display = "none";
          const dispCount = st.free ? Math.max(1, st.count) : st.count;
          b.countEl.style.display = dispCount > 0 ? "flex" : "none";
          b.countEl.textContent = String(dispCount);
          b.addEl.style.display = dispCount <= 0 ? "block" : "none";
        } else if (st.free) {
          b.freeEl.style.display = "flex";
          b.countEl.style.display = "none";
          b.addEl.style.display = "none";
        } else {
          b.freeEl.style.display = "none";
          b.countEl.style.display = st.count > 0 ? "flex" : "none";
          b.countEl.textContent = String(st.count);
          b.addEl.style.display = st.count <= 0 ? "block" : "none";
        }

        if (animateEntrance) {
          Tween.killTarget(b.token);
          b.el.style.transform = "translateY(110px)";
          const dly = 0.05 + idx * 0.08;
          Tween.to({
            target: b.token,
            delay: dly,
            duration: 0.45,
            ease: Tween.Ease.OutBack,
            onUpdate: (v) => {
              b.el.style.transform = `translateY(${Tween.lerp(110, 0, v)}px)`;
            },
            onComplete: () => {
              b.el.style.transform = "";
            },
          });
        }
        idx++;
      });
    }

    punchBooster(key) {
      const b = this.boosterBtns[key];
      if (!b) return;
      Tween.killTarget(b.token);
      Tween.punch(
        b.token,
        0.24,
        (w) => {
          b.el.style.transform = `scale(${1 + w * 0.16})`;
        },
        () => {
          b.el.style.transform = "";
        }
      );
    }

    getBoosterPos(key) {
      const b = this.boosterBtns[key];
      if (!b) return { x: 80, y: 720 };
      return this.toLocalPos(b.el);
    }

    setMagicHandArmedUI(armed, text = "You can pick any object, even a covered one!") {
      if (this.magicHandPillText) this.magicHandPillText.textContent = text;
      if (!this.shell.classList.contains("new-ui-theme")) {
        this._applyNineSlice(this.magicHandPill, "magic_hand_pill");
      } else {
        this.magicHandPill.style.backgroundImage = "";
      }
      Tween.killTarget(this.magicHandPill);
      if (armed) {
        Tween.to({
          target: this.magicHandPill,
          duration: 0.24,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => {
            this.magicHandPill.style.transform = `translateX(-50%) scale(${Math.max(0, v)})`;
          },
        });
      } else {
        this.magicHandPill.style.transform = "translateX(-50%) scale(0)";
      }
    }

    showToast(msg, opts = {}) {
      Tween.killTarget(this._toastTarget);
      const variant = (opts && opts.variant) || "covered";
      this.toastEl.classList.remove("toast-one-slot", "toast-covered", "toast-not-enough");
      this.toastEl.style.removeProperty("background-image");
      if (variant === "one_slot_left") {
        this.toastEl.classList.add("toast-one-slot");
        this.toastEl.innerHTML = "";
        const ic = document.createElement("img");
        ic.className = "toast-caution-ic";
        ic.src = "art/dialogs/caution_icon.png";
        ic.alt = "";
        ic.draggable = false;
        const sp = document.createElement("span");
        sp.textContent = msg;
        this.toastEl.appendChild(ic);
        this.toastEl.appendChild(sp);
        if (!(this.shell && this.shell.classList.contains("new-ui-theme"))) {
          this._applyNineSlice(this.toastEl, "level_tag_gold", { maxScale: 0.42 });
        }
      } else if (variant === "not_enough") {
        this.toastEl.classList.add("toast-not-enough");
        this.toastEl.innerHTML = "";
        const ic = document.createElement("img");
        ic.className = "toast-caution-ic";
        ic.src = "art/dialogs/caution_icon.png";
        ic.alt = "";
        ic.draggable = false;
        const sp = document.createElement("span");
        sp.textContent = msg;
        this.toastEl.appendChild(ic);
        this.toastEl.appendChild(sp);
      } else {
        this.toastEl.classList.add("toast-covered");
        this.toastEl.innerHTML = "";
        const ic = document.createElement("img");
        ic.className = "toast-cross-ic";
        ic.src = "art/vfx/cross_red.png";
        ic.alt = "";
        ic.draggable = false;
        const sp = document.createElement("span");
        sp.textContent = msg;
        this.toastEl.appendChild(ic);
        this.toastEl.appendChild(sp);
      }
      const seq = Tween.sequence(this._toastTarget);
      seq.append({
        duration: 0.22,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.toastEl.style.transform = `translateX(-50%) scale(${Math.max(0, v)})`;
        },
      });
      seq.appendInterval(1.25);
      seq.append({
        duration: 0.18,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.toastEl.style.transform = `translateX(-50%) scale(${Math.max(0, 1 - v)})`;
        },
      });
    }

    showCategoryTooltip(text, x, y) {
      // Category label is already printed directly on the box rim in new-ui-theme; no tooltip needed on tap
      if (this.shell && this.shell.classList.contains("new-ui-theme")) return;
      Tween.killTarget(this._tooltipTarget);
      this.tooltipEl.textContent = text;
      this._applyNineSlice(this.tooltipEl, "text_bubble", { maxScale: 0.19 });
      const sr = this.shellRect();
      const clampedX = Math.min(sr.width - 74, Math.max(74, x));
      this.tooltipEl.style.left = `${clampedX}px`;
      this.tooltipEl.style.top = `${y + 42}px`;

      const seq = Tween.sequence(this._tooltipTarget);
      seq.append({
        duration: 0.20,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.tooltipEl.style.transform = `translateX(-50%) scale(${Math.max(0, v)})`;
        },
      });
      seq.appendInterval(1.5);
      seq.append({
        duration: 0.16,
        ease: Tween.Ease.InBack,
        onUpdate: (v) => {
          this.tooltipEl.style.transform = `translateX(-50%) scale(${Math.max(0, 1 - v)})`;
        },
      });
    }

    showTrayLabel(slotIdx, text, holdSec = 2.6) {
      if (!this.trayLabelEl || !this.trayLabelText || !text) return;
      const sv = this.slots[slotIdx];
      if (!sv) return;

      Tween.killTarget(this._trayLabelTarget);
      this._trayLabelSlotIdx = slotIdx;
      this.trayLabelText.textContent = text;
      this.trayLabelEl.style.visibility = "visible";
      this.trayLabelEl.style.opacity = "0";
      this.trayLabelEl.style.transform = "translate3d(0, 0, 0) scale(1)";

      const sr = this.shellRect();
      const slotPos = this.toLocalPos(sv.el);
      const barPos = this.toLocalPos(this.trayBar);
      const labelW = this.trayLabelEl.offsetWidth || 92;
      const margin = 10;
      const desiredLeft = slotPos.x - labelW * 0.5;
      const clampedLeft = Math.max(margin, Math.min(sr.width - labelW - margin, desiredLeft));
      const topY = (barPos.top + barPos.h) + 5;

      this.trayLabelEl.style.left = `${clampedLeft.toFixed(1)}px`;
      this.trayLabelEl.style.top = `${topY.toFixed(1)}px`;

      if (this.trayLabelArrow) {
        const arrowX = Math.max(14, Math.min(labelW - 14, slotPos.x - clampedLeft));
        this.trayLabelArrow.style.left = `${arrowX.toFixed(1)}px`;
        this.trayLabelEl.style.transformOrigin = `${arrowX.toFixed(1)}px 0px`;
      }

      const seq = Tween.sequence(this._trayLabelTarget);
      seq.append({
        duration: 0.18,
        ease: Tween.Ease.OutBack,
        onUpdate: (v, raw) => {
          const sc = Tween.lerp(0.82, 1.0, v);
          const dy = Tween.lerp(-4, 0, Math.min(1, raw));
          this.trayLabelEl.style.opacity = String(Math.min(1, raw * 1.6));
          this.trayLabelEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
        },
      });
      seq.appendInterval(holdSec);
      seq.append({
        duration: 0.22,
        ease: Tween.Ease.InQuad,
        onUpdate: (v) => {
          const sc = Tween.lerp(1.0, 0.92, v);
          const dy = Tween.lerp(0, -4, v);
          this.trayLabelEl.style.opacity = String(Math.max(0, 1 - v));
          this.trayLabelEl.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
        },
        onComplete: () => {
          this.trayLabelEl.style.visibility = "hidden";
          this.trayLabelEl.style.opacity = "0";
          this._trayLabelSlotIdx = -1;
        },
      });
    }

    hideTrayLabel(immediate = false) {
      if (!this.trayLabelEl) return;
      Tween.killTarget(this._trayLabelTarget);
      this._trayLabelSlotIdx = -1;
      if (immediate || this.trayLabelEl.style.visibility === "hidden") {
        this.trayLabelEl.style.visibility = "hidden";
        this.trayLabelEl.style.opacity = "0";
        return;
      }
      Tween.to({
        target: this._trayLabelTarget,
        duration: 0.14,
        ease: Tween.Ease.InQuad,
        onUpdate: (v) => {
          this.trayLabelEl.style.opacity = String(Math.max(0, 1 - v));
        },
        onComplete: () => {
          this.trayLabelEl.style.visibility = "hidden";
          this.trayLabelEl.style.opacity = "0";
        },
      });
    }

    // ================= TUTORIALS (1:1 LevelTutorialView.cs & TutorialHand.cs) =================
    _startTapHandAnim() {
      this._clearTapHandAnim();
      this._handToken = {};
      this._handOffsetX = 22;
      this._handOffsetY = 22;
      this._handScale = 1;
      this.tapHand.classList.remove("tapping");
      this.tapHand.style.opacity = "0";

      const runLoop = () => {
        if (this.tapHand.style.display === "none") return;
        this._handOffsetX = 22;
        this._handOffsetY = 22;
        this._handScale = 1;
        this.tapHand.style.opacity = "0";
        this.updateTutorialFollow();

        const seq = Tween.sequence(this._handToken);
        // 1. Fade in at (+22, +22) (0.20s OutQuad)
        seq.append({
          duration: 0.20,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => { this.tapHand.style.opacity = String(v); },
        });
        // 2. Glide smoothly to target (0.42s OutQuad)
        seq.append({
          duration: 0.42,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            this._handOffsetX = Tween.lerp(22, 0, v);
            this._handOffsetY = Tween.lerp(22, 0, v);
            this.updateTutorialFollow();
          },
        });
        // 3. Press scale 0.88 (0.12s InQuad)
        seq.append({
          duration: 0.12,
          ease: Tween.Ease.InQuad,
          onUpdate: (v) => {
            this._handScale = Tween.lerp(1.0, 0.88, v);
            this.updateTutorialFollow();
          },
        });
        // 4. Release scale 1.00 (0.14s OutBack)
        seq.append({
          duration: 0.14,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => {
            this._handScale = Tween.lerp(0.88, 1.0, v);
            this.updateTutorialFollow();
          },
        });
        // 5. Hold 0.45s -> Fade out 0.18s -> Pause 0.12s -> Repeat
        seq.appendInterval(0.45);
        seq.append({
          duration: 0.18,
          ease: Tween.Ease.InQuad,
          onUpdate: (v) => { this.tapHand.style.opacity = String(1 - v); },
        });
        seq.appendInterval(0.12);
        seq.appendCallback(runLoop);
      };
      runLoop();
    }

    _clearTapHandAnim() {
      if (this._handToken) {
        Tween.killTarget(this._handToken);
        this._handToken = null;
      }
      this._handOffsetX = 0;
      this._handOffsetY = 0;
      this._handScale = 1;
    }

    _popTutorialBubble() {
      if (!this._bubbleToken) this._bubbleToken = {};
      Tween.killTarget(this._bubbleToken);
      this.tutBubble.style.transform = "translateX(-50%) scale(0.84)";
      Tween.to({
        target: this._bubbleToken,
        duration: 0.24,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.tutBubble.style.transform = `translateX(-50%) scale(${Tween.lerp(0.84, 1.0, v)})`;
        },
        onComplete: () => {
          this.tutBubble.style.transform = "translateX(-50%) scale(1)";
        },
      });
    }

    showTapTutorial(text, getTargetPosFn, typewriter = true, withSpotlight = false, spotRadius = 56) {
      this._clearPinchAnim();
      this.tutLayer.style.display = "block";
      this.pinchBox.style.display = "none";
      this._tutFollowFn = getTargetPosFn;
      this._spotlightTargetFn = withSpotlight ? getTargetPosFn : null;
      this._spotlightRadius = spotRadius;
      this.tutSpotlight.style.display = withSpotlight ? "block" : "none";
      if (withSpotlight && this.hudTop) {
        this.hudTop.style.transition = "";
        this.hudTop.style.transform = "";
        if (this.boosterBar) {
          this.boosterBar.style.transition = "";
          this.boosterBar.style.transform = "";
        }
      }
      if (this.shell) this.shell.classList.toggle("tut-spotlight-active", !!withSpotlight);
      if (this.baskets && this.baskets[0] && this.baskets[0].slot) {
        this.baskets[0].slot.classList.toggle("tut-basket-focus", !!withSpotlight);
      }

      if (text) {
        this._lastBubbleAnchor = null;
        this.tutBubble.style.display = "flex";
        this._playTypewriter(text, typewriter);
        this._positionBubbleForTarget(getTargetPosFn);
        this._popTutorialBubble();
      } else {
        this._lastBubbleAnchor = null;
        this.tutBubble.style.display = "none";
      }

      this.tapHand.style.display = "block";
      this._startTapHandAnim();
      this.updateTutorialFollow();
    }

    retargetTapTutorial(getTargetPosFn, keepSpotlight = false) {
      this._tutFollowFn = getTargetPosFn;
      this._spotlightTargetFn = keepSpotlight ? getTargetPosFn : null;
      this.tutSpotlight.style.display = keepSpotlight ? "block" : "none";
      if (this.shell) this.shell.classList.toggle("tut-spotlight-active", !!keepSpotlight);
      if (this.baskets && this.baskets[0] && this.baskets[0].slot) {
        this.baskets[0].slot.classList.toggle("tut-basket-focus", !!keepSpotlight);
      }
      if (this.tutBubble.style.display !== "none") {
        this._lastBubbleAnchor = null;
        this._positionBubbleForTarget(getTargetPosFn);
      }
      this._startTapHandAnim();
      this.updateTutorialFollow();
    }

    hideTutorialBubble() {
      clearInterval(this._typeTimer);
      this.tutBubble.style.display = "none";
      this._spotlightTargetFn = null;
      this.tutSpotlight.style.display = "none";
      if (this.shell) this.shell.classList.remove("tut-spotlight-active");
      if (this.baskets && this.baskets[0] && this.baskets[0].slot) {
        this.baskets[0].slot.classList.remove("tut-basket-focus");
      }
    }

    showIdleHand(getTargetPosFn) {
      this._clearPinchAnim();
      this.tutLayer.style.display = "block";
      this.tutSpotlight.style.display = "none";
      if (this.shell) this.shell.classList.remove("tut-spotlight-active");
      this.pinchBox.style.display = "none";
      this.tutBubble.style.display = "none";
      this._tutFollowFn = getTargetPosFn;
      this._spotlightTargetFn = null;
      this.tapHand.style.display = "block";
      this._startTapHandAnim();
      this.updateTutorialFollow();
    }

    showPinchTutorial(text) {
      this._clearPinchAnim();
      this._clearTapHandAnim();
      this._tutFollowFn = null;
      this._spotlightTargetFn = null;
      this.tutLayer.style.display = "block";
      this.tutSpotlight.style.display = "none";
      this.tapHand.style.display = "none";

      this.pinchBox.style.display = "block";
      this.pinchHandA.style.display = "block";
      this.pinchHandB.style.display = "block";

      // 1:1 LevelScenePrefab.prefab: TextBubble cleanly below tray bar (no overlap)
      const srPinch = this.shellRect();
      const bandPinch = this._getTutorialSafeBand(srPinch);
      this.tutBubble.style.display = "flex";
      this.tutBubble.style.top = `${Math.round(bandPinch.safeTop)}px`;
      this.tutBubble.style.bottom = "auto";
      this._popTutorialBubble();
      this._playTypewriter(text || "Pinch with two fingers\nto zoom in!", true);

      // 1:1 TutorialHand.PlayPinchDrag: 2 white hands facing each other (180deg & 0deg),
      // fade in -> press (0.88) -> spread diagonally outward -> release (1.0) -> fade out -> repeat
      this._pinchToken = {};
      const state = { dist: 14, sc: 1.0, op: 0 };
      const applyHands = () => {
        const d = state.dist * 0.7071;
        // Box is 240x240 (center 120,120); each hand is 60x80
        this.pinchHandA.style.opacity = String(state.op);
        this.pinchHandA.style.left = `${120 - d - 45}px`;
        this.pinchHandA.style.top = `${120 - d - 72}px`;
        this.pinchHandA.style.transform = `rotate(180deg) scale(${state.sc.toFixed(3)})`;

        this.pinchHandB.style.opacity = String(state.op);
        this.pinchHandB.style.left = `${120 + d - 15}px`;
        this.pinchHandB.style.top = `${120 + d - 8}px`;
        this.pinchHandB.style.transform = `rotate(0deg) scale(${state.sc.toFixed(3)})`;
      };

      const runPinchCycle = () => {
        if (this.pinchBox.style.display === "none") return;
        state.dist = 14;
        state.sc = 1.0;
        state.op = 0;
        applyHands();

        const seq = Tween.sequence(this._pinchToken);
        seq.append({
          duration: 0.20,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => { state.op = v; applyHands(); },
        });
        seq.append({
          duration: 0.14,
          ease: Tween.Ease.InQuad,
          onUpdate: (v) => { state.sc = Tween.lerp(1.0, 0.88, v); applyHands(); },
        });
        seq.append({
          duration: 0.58,
          ease: Tween.Ease.InOutSine,
          onUpdate: (v) => { state.dist = Tween.lerp(14, 68, v); applyHands(); },
        });
        seq.append({
          duration: 0.14,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => { state.sc = Tween.lerp(0.88, 1.0, v); applyHands(); },
        });
        seq.append({
          duration: 0.22,
          ease: Tween.Ease.InQuad,
          onUpdate: (v) => { state.op = 1 - v; applyHands(); },
        });
        seq.appendInterval(0.18);
        seq.appendCallback(runPinchCycle);
      };
      runPinchCycle();
    }

    hideTutorial() {
      clearInterval(this._typeTimer);
      if (this._bubbleToken) Tween.killTarget(this._bubbleToken);
      this._clearPinchAnim();
      this._clearTapHandAnim();
      this._tutFollowFn = null;
      this._spotlightTargetFn = null;
      this._lastBubbleAnchor = null;
      this.tutLayer.style.display = "none";
      this.tutSpotlight.style.display = "none";
      if (this.shell) this.shell.classList.remove("tut-spotlight-active");
      this.pinchBox.style.display = "none";
      this.tutBubble.style.display = "none";
      this.tapHand.style.display = "none";
      if (this.baskets && this.baskets[0] && this.baskets[0].slot) {
        this.baskets[0].slot.classList.remove("tut-basket-focus");
      }
    }

    _clearPinchAnim() {
      if (this._pinchToken) {
        Tween.killTarget(this._pinchToken);
        this._pinchToken = null;
      }
      if (this._pinchTween) {
        this._pinchTween.kill();
        this._pinchTween = null;
      }
    }

    _getTutorialSafeBand(sr) {
      let safeTop = 252;
      if (this.hudTop) {
        const hr = this.hudTop.getBoundingClientRect();
        if (hr.height > 0) {
          const visibleBottom = hr.bottom - sr.top;
          const hudHeight = Math.max(visibleBottom > 120 ? visibleBottom : 0, hr.height);
          safeTop = Math.max(236, hudHeight + 14);
        }
      }
      let safeBottom = sr.height - 20;
      if (this.boosterBar) {
        const st = window.getComputedStyle(this.boosterBar);
        if (st.display !== "none" && st.visibility !== "hidden" && parseFloat(st.opacity) > 0.05) {
          const br = this.boosterBar.getBoundingClientRect();
          if (br.height > 0 && br.top < sr.bottom) {
            safeBottom = Math.min(safeBottom, br.top - sr.top - 14);
          }
        }
      }
      return { safeTop, safeBottom };
    }

    _positionBubbleForTarget(posFn) {
      if (!posFn || this.tutBubble.style.display === "none") return;
      const p = posFn();
      const sr = this.shellRect();
      if (!p || !sr.height) return;

      const { safeTop, safeBottom } = this._getTutorialSafeBand(sr);
      const bw = this.tutBubble.offsetWidth || 308;
      const bh = this.tutBubble.offsetHeight || 110;
      const bLeft = (sr.width - bw) * 0.5;
      const bRight = bLeft + bw;

      // Combine target item bounds (or fallback radius) with full tap-hand bounds (incl. glide offset)
      const isBottomTarget = p.y > sr.height * 0.78;
      const itemLeft = p.left !== undefined ? p.left : p.x - 44;
      const itemRight = p.right !== undefined ? p.right : p.x + 44;
      const itemTop = p.top !== undefined ? p.top : p.y - 44;
      const itemBottom = p.bottom !== undefined ? p.bottom : p.y + 44;

      const handLeft = p.x - (isBottomTarget ? 10 : 12);
      const handTop = p.y + (isBottomTarget ? 4 : -6);
      const handRight = handLeft + 60 + 22;
      const handBottom = handTop + 80 + 22;

      const margin = 16;
      const avoid = {
        left: Math.min(itemLeft, handLeft) - margin,
        right: Math.max(itemRight, handRight) + margin,
        top: Math.min(itemTop, handTop) - margin,
        bottom: Math.max(itemBottom, handBottom) + margin,
      };

      const minY = safeTop;
      const maxY = Math.max(minY, safeBottom - bh);
      const topSlotY = minY;
      const botSlotY = Math.max(minY, Math.min(maxY, sr.height - 86 - bh));

      const overlapArea = (y) => {
        const ox = Math.max(0, Math.min(bRight, avoid.right) - Math.max(bLeft, avoid.left));
        const oy = Math.max(0, Math.min(y + bh, avoid.bottom) - Math.max(y, avoid.top));
        return ox * oy;
      };

      const topOv = overlapArea(topSlotY);
      const botOv = overlapArea(botSlotY);
      const avoidMidY = (avoid.top + avoid.bottom) * 0.5;
      const bandMidY = (minY + safeBottom) * 0.5;

      let chosenY;
      // 1:1 Demo/image (2).png: prefer top slot right below 7-slot tray whenever it doesn't overlap target
      if (this.shell.classList.contains("new-ui-theme") && topOv === 0) {
        chosenY = topSlotY;
      } else if (topOv === 0 && botOv === 0) {
        chosenY = avoidMidY < bandMidY ? botSlotY : topSlotY;
      } else if (topOv === 0) {
        chosenY = topSlotY;
      } else if (botOv === 0) {
        chosenY = botSlotY;
      } else {
        const candidates = [
          topSlotY,
          botSlotY,
          maxY,
          Math.max(minY, Math.min(maxY, avoid.top - bh - 8)),
          Math.max(minY, Math.min(maxY, avoid.bottom + 8)),
        ];
        chosenY = candidates[0];
        let bestOv = overlapArea(chosenY);
        for (let i = 1; i < candidates.length; i++) {
          const c = candidates[i];
          const ov = overlapArea(c);
          if (ov < bestOv) {
            bestOv = ov;
            chosenY = c;
          }
        }
      }

      this.tutBubble.style.top = `${Math.round(chosenY)}px`;
      this.tutBubble.style.bottom = "auto";
      this._lastBubbleAnchor = { x: p.x, y: p.y, w: sr.width, h: sr.height };
    }

    _playTypewriter(text, animate) {
      clearInterval(this._typeTimer);
      if (this.tutBubble.style.display !== "none" && !this.shell.classList.contains("new-ui-theme")) {
        this._applyNineSlice(this.tutBubble, "text_bubble", { maxScale: 0.25 });
      }
      if (!animate) {
        this.tutBubble.textContent = text;
        return;
      }
      this.tutBubble.textContent = "";
      let idx = 0;
      this._typeTimer = setInterval(() => {
        idx += 2;
        this.tutBubble.textContent = text.slice(0, idx);
        if (idx >= text.length) clearInterval(this._typeTimer);
      }, 20);
    }

    updateTutorialFollow() {
      if (this._tutFollowFn && this.tapHand.style.display !== "none") {
        const p = this._tutFollowFn();
        if (p) {
          const ox = this._handOffsetX || 0;
          const oy = this._handOffsetY || 0;
          const sc = this._handScale || 1;
          const sr = this.shellRect();
          if (this.shell.classList.contains("new-ui-theme")) {
            // Keep default hand orientation everywhere; only rotate -90deg when clipped at bottom edge
            const hw = this.tapHand.offsetWidth || sr.width * 0.125;
            const hh = this.tapHand.offsetHeight || sr.width * 0.126;
            const nearBottom = p.y + hh * 0.95 > sr.height - 12;
            const rotDeg = nearBottom ? -90 : 0;
            this.tapHand.style.left = `${p.x - hw * 0.144 + ox}px`;
            this.tapHand.style.top = `${p.y - hh * 0.04 + oy}px`;
            this.tapHand.style.transform = `rotate(${rotDeg}deg) scale(${sc.toFixed(3)})`;
          } else if (p.y > sr.height * 0.78) {
            this.tapHand.style.left = `${p.x - 10 + ox}px`;
            this.tapHand.style.top = `${p.y + 4 + oy}px`;
            this.tapHand.style.transform = `scale(${sc.toFixed(3)})`;
          } else {
            this.tapHand.style.left = `${p.x - 12 + ox}px`;
            this.tapHand.style.top = `${p.y - 6 + oy}px`;
            this.tapHand.style.transform = `scale(${sc.toFixed(3)})`;
          }
          if (this.tutBubble.style.display !== "none") {
            const a = this._lastBubbleAnchor;
            if (!a || Math.abs(p.x - a.x) > 2 || Math.abs(p.y - a.y) > 2 || Math.abs(sr.width - a.w) > 2 || Math.abs(sr.height - a.h) > 2) {
              this._positionBubbleForTarget(this._tutFollowFn);
            }
          }
        }
      }

      if (this._spotlightTargetFn && this.tutSpotlight.style.display !== "none") {
        const sp = this._spotlightTargetFn();
        const sr = this.shellRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.max(320, sr.width);
        const h = Math.max(480, sr.height);
        if (this.tutSpotlight.width !== Math.round(w * dpr) || this.tutSpotlight.height !== Math.round(h * dpr)) {
          this.tutSpotlight.width = Math.round(w * dpr);
          this.tutSpotlight.height = Math.round(h * dpr);
        }
        const ctx = this.tutSpotlight.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        if (this.shell.classList.contains("new-ui-theme")) {
          // 1:1 Demo/image (2).png: Full-screen uniform dark scrim; Basket 0 sits cleanly ABOVE #tutorial-spotlight via CSS z-index (zero cutout seam or dim film on text/badge)
          ctx.fillStyle = "rgba(12, 8, 4, 0.50)";
          ctx.fillRect(0, 0, w, h);

          // Draw target item crisp & bright with sharp golden silhouette outline on top of the dim scrim
          if (sp && sp.item && sp.item.img && sp.item.img.complete && !sp.item.collected && sp.drawW > 0 && sp.drawH > 0) {
            const pulse = 1 + 0.028 * Math.sin(performance.now() * 0.006);
            const dw = sp.drawW * pulse;
            const dh = sp.drawH * pulse;

            // Build solid #FFE44D silhouette of item on reusable offscreen canvas for crisp contour stroke
            const ow = Math.max(8, Math.ceil(dw * dpr));
            const oh = Math.max(8, Math.ceil(dh * dpr));
            if (!this._tutOutlineCvs) this._tutOutlineCvs = document.createElement("canvas");
            const oc = this._tutOutlineCvs;
            if (oc.width !== ow || oc.height !== oh) {
              oc.width = ow;
              oc.height = oh;
            }
            const octx = oc.getContext("2d");
            octx.clearRect(0, 0, ow, oh);
            octx.globalCompositeOperation = "source-over";
            octx.drawImage(sp.item.img, 0, 0, ow, oh);
            octx.globalCompositeOperation = "source-in";
            octx.fillStyle = "#FFE44D";
            octx.fillRect(0, 0, ow, oh);

            ctx.save();
            ctx.translate(sp.x, sp.y);
            if (sp.angleRad) ctx.rotate(sp.angleRad);
            if (sp.mirrorX || sp.mirrorY) {
              ctx.scale(sp.mirrorX ? -1 : 1, sp.mirrorY ? -1 : 1);
            }
            ctx.shadowColor = "rgba(255, 228, 77, 0.85)";
            ctx.shadowBlur = 7;
            const outlineR = 3.0;
            for (let k = 0; k < 12; k++) {
              const ang = (k / 12) * Math.PI * 2;
              ctx.drawImage(oc, -dw * 0.5 + Math.cos(ang) * outlineR, -dh * 0.5 + Math.sin(ang) * outlineR, dw, dh);
            }
            ctx.shadowBlur = 0;
            ctx.drawImage(sp.item.img, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          } else if (sp) {
            ctx.globalCompositeOperation = "destination-out";
            const r = this._spotlightRadius || 54;
            const g = ctx.createRadialGradient(sp.x, sp.y, r * 0.65, sp.x, sp.y, r * 1.25);
            g.addColorStop(0, "rgba(0,0,0,1)");
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, r * 1.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = "source-over";
          }
        } else {
          const dimTop = sp && sp.y > h * 0.78 ? 0 : 212;
          ctx.fillStyle = "rgba(8, 12, 38, 0.54)";
          ctx.fillRect(0, dimTop, w, h - dimTop);

          if (sp) {
            ctx.globalCompositeOperation = "destination-out";
            const r = this._spotlightRadius || 54;
            const g = ctx.createRadialGradient(sp.x, sp.y, r * 0.65, sp.x, sp.y, r * 1.25);
            g.addColorStop(0, "rgba(0,0,0,1)");
            g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, r * 1.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = "source-over";
          }
        }
      }
    }

    // ================= ZERO-SEAM 9-SLICE CANVAS BAKER (Chromium-safe, 1:1 Aspect Corners) =================
    _initNineSliceAssets() {
      this._nineSliceSpecs = {
        text_bubble: { src: "art/tutorial/text_bubble.png", L: 158, R: 158, T: 112, B: 112, maxScale: 0.22 },
        level_tag_gold: { src: "art/ui/level_tag_gold.png", L: 50, R: 50, T: 40, B: 40, maxScale: 0.42 },
        ego_popup: { src: "art/ui/ego_popup_bg.png", L: 44, R: 44, T: 34, B: 38, maxScale: 0.52 },
        magic_hand_pill: { src: "art/boosters/magic_hand_pill_bg.png", L: 50, R: 50, T: 30, B: 34, maxScale: 0.56 },
        popup_inner: { src: "art/dialogs/popup_inner_bg.png", L: 126, R: 126, T: 104, B: 104, maxScale: 0.33 },
        popup_bg: { src: "art/dialogs/popup_bg.png", L: 0, R: 0, T: 240, B: 210, maxScale: 0.40 },
        popup_bg_purple: { src: "art/dialogs/popup_bg_purple.png", L: 0, R: 0, T: 240, B: 210, maxScale: 0.40 },
        new_ui_level_bg: { src: "art/new_ui/level_bg.png", L: 22, R: 22, T: 21, B: 21, scaleByHeight: true },
        new_ui_coin_bar: { src: "art/new_ui/coin_bar_bg.png", L: 27, R: 27, T: 27, B: 27, scaleByHeight: true },
        new_ui_order_count: { src: "art/new_ui/order_count_bg.png", L: 21, R: 21, T: 22, B: 22, scaleByHeight: true },
      };
      this._nineSliceImgs = {};
      this._nineSliceCache = new Map();
      const inlineMap = (window.TIDY_ART && window.TIDY_ART.nineSliceData) || {};
      const preferInline =
        window.location.protocol === "file:" || /[?&]filemode=1\b/.test(window.location.search || "");
      for (const [k, sp] of Object.entries(this._nineSliceSpecs)) {
        const im = new Image();
        im.src = preferInline && inlineMap[sp.src] ? inlineMap[sp.src] : sp.src;
        this._nineSliceImgs[k] = im;
      }
    }

    _initNewUiNineSlice() {
      const targets = [];
      const lvlBadge = document.getElementById("level-badge");
      const winCoinBar = document.getElementById("win-coin-bar");
      if (this.hudCoinPill) targets.push([this.hudCoinPill, "new_ui_coin_bar"]);
      if (lvlBadge) targets.push([lvlBadge, "new_ui_level_bg"]);
      if (winCoinBar) targets.push([winCoinBar, "new_ui_coin_bar"]);
      if (Array.isArray(this.baskets)) {
        for (const bv of this.baskets) {
          if (bv && bv.countEl) targets.push([bv.countEl, "new_ui_order_count"]);
        }
      }
      this._newUiSliceTargets = targets;
      const refreshAll = () => {
        if (!this.shell || !this.shell.classList.contains("new-ui-theme")) return;
        for (const [el, key] of this._newUiSliceTargets) {
          if (el.offsetWidth >= 8 && el.offsetHeight >= 8) {
            this._applyNineSlice(el, key);
          }
        }
      };
      this._refreshNewUiNineSlice = refreshAll;
      if (typeof ResizeObserver !== "undefined") {
        const keyMap = new WeakMap();
        for (const [el, key] of targets) keyMap.set(el, key);
        const ro = new ResizeObserver((entries) => {
          if (!this.shell || !this.shell.classList.contains("new-ui-theme")) return;
          for (const entry of entries) {
            const key = keyMap.get(entry.target);
            if (key && entry.target.offsetWidth >= 8 && entry.target.offsetHeight >= 8) {
              this._applyNineSlice(entry.target, key);
            }
          }
        });
        for (const [el] of targets) ro.observe(el);
        this._newUiSliceRO = ro;
      } else {
        window.addEventListener("resize", refreshAll);
      }
      requestAnimationFrame(refreshAll);
    }

    _applyNineSlice(el, specKey, opts = {}) {
      if (!el || !this._nineSliceSpecs || !this._nineSliceSpecs[specKey]) return;
      const spec = this._nineSliceSpecs[specKey];
      const img = this._nineSliceImgs[specKey];
      const run = () => {
        if (!el.isConnected || !img.complete || !img.naturalWidth) return;
        const topOffset = opts.topOffset || 0;
        const w = Math.round(el.offsetWidth);
        const h = Math.round(el.offsetHeight - topOffset);
        if (w < 8 || h < 8) return;
        const maxScale = opts.maxScale || spec.maxScale || 1;
        const cacheKey = `${specKey}|${w}|${h}|${maxScale}`;
        let url = this._nineSliceCache.get(cacheKey);
        if (!url) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const cw = Math.round(w * dpr);
          const ch = Math.round(h * dpr);
          const cv = document.createElement("canvas");
          cv.width = cw;
          cv.height = ch;
          const ctx = cv.getContext("2d");
          const sw = img.naturalWidth;
          const sh = img.naturalHeight;

          if (spec.L === 0 && spec.R === 0) {
            // Vertical 3-slice (preserves full top arch & bottom rounded corners of dialog cards)
            const k = Math.min(cw / sw, ch / (spec.T + spec.B + 2));
            const dT = Math.min(Math.floor(ch * 0.48), Math.round(spec.T * k));
            const dB = Math.min(Math.floor(ch * 0.48), Math.round(spec.B * k));
            const dM = Math.max(0, ch - dT - dB);
            const sM = Math.max(2, sh - spec.T - spec.B);
            ctx.drawImage(img, 0, 0, sw, spec.T, 0, 0, cw, dT);
            if (dM > 0) ctx.drawImage(img, 0, spec.T + 0.5, sw, sM - 1, 0, dT, cw, dM);
            ctx.drawImage(img, 0, sh - spec.B, sw, spec.B, 0, ch - dB, cw, dB);
          } else {
            // Full 9-slice with uniform 1:1 corner scale and zero-seam integer destinations
            const fitX = cw / (spec.L + spec.R + 2);
            const fitY = ch / (spec.T + spec.B + 2);
            const k = spec.scaleByHeight
              ? Math.min(ch / sh, fitX, fitY)
              : Math.min(maxScale * dpr, fitX, fitY);
            const dL = Math.max(1, Math.min(Math.floor(cw * 0.48), Math.round(spec.L * k)));
            const dR = Math.max(1, Math.min(Math.floor(cw * 0.48), Math.round(spec.R * k)));
            const dT = Math.max(1, Math.min(Math.floor(ch * 0.48), Math.round(spec.T * k)));
            const dB = Math.max(1, Math.min(Math.floor(ch * 0.48), Math.round(spec.B * k)));
            const dMW = Math.max(0, cw - dL - dR);
            const dMH = Math.max(0, ch - dT - dB);
            const sMW = Math.max(2, sw - spec.L - spec.R);
            const sMH = Math.max(2, sh - spec.T - spec.B);
            const sx1 = spec.L, sx2 = sw - spec.R;
            const sy1 = spec.T, sy2 = sh - spec.B;
            const dx2 = cw - dR, dy2 = ch - dB;

            // 4 corners (exact 1:1 aspect)
            ctx.drawImage(img, 0, 0, sx1, sy1, 0, 0, dL, dT);
            ctx.drawImage(img, sx2, 0, spec.R, sy1, dx2, 0, dR, dT);
            ctx.drawImage(img, 0, sy2, sx1, spec.B, 0, dy2, dL, dB);
            ctx.drawImage(img, sx2, sy2, spec.R, spec.B, dx2, dy2, dR, dB);
            // 4 edges (0.5px inward source crop prevents alpha fringe/seams)
            if (dMW > 0) {
              ctx.drawImage(img, sx1 + 0.5, 0, sMW - 1, sy1, dL, 0, dMW, dT);
              ctx.drawImage(img, sx1 + 0.5, sy2, sMW - 1, spec.B, dL, dy2, dMW, dB);
            }
            if (dMH > 0) {
              ctx.drawImage(img, 0, sy1 + 0.5, sx1, sMH - 1, 0, dT, dL, dMH);
              ctx.drawImage(img, sx2, sy1 + 0.5, spec.R, sMH - 1, dx2, dT, dR, dMH);
            }
            // Center fill
            if (dMW > 0 && dMH > 0) {
              ctx.drawImage(img, sx1 + 0.5, sy1 + 0.5, sMW - 1, sMH - 1, dL, dT, dMW, dMH);
            }
          }
          try {
            url = cv.toDataURL("image/png");
          } catch (_) {
            const inlineMap = (window.TIDY_ART && window.TIDY_ART.nineSliceData) || {};
            url = inlineMap[spec.src] || spec.src;
          }
          if (this._nineSliceCache.size > 60) this._nineSliceCache.clear();
          this._nineSliceCache.set(cacheKey, url);
        }
        el.style.setProperty("background-image", `url("${url}")`, "important");
      };
      if (img.complete && img.naturalWidth) run();
      else img.addEventListener("load", run, { once: true });
    }

    // ================= 1:1 CURVED ARC & 4-LAYER EXTRUDED TEXT RENDERER (TextMeshProOnAnArc.cs) =================
    renderArcCanvas(canvas, text, preset = "ribbon") {
      if (!canvas) return;
      const drawNow = () => {
        const dpr = Math.min(2.5, window.devicePixelRatio || 2);
        let cw = 320, ch = 88, fontSize = 37, curveAngleDeg = 17, radiusPx = 295;
        let layers = [];

        if (preset === "ribbon") {
          cw = 320;
          ch = 88;
          fontSize = text.length > 13 ? 32 : 37;
          curveAngleDeg = 17;
          radiusPx = 295;
          layers = [
            { dy: 4.0, fill: "#133680", stroke: "#0b2873", lw: 9.5 },
            { dy: 1.8, fill: "#0b2873", stroke: "#0b2873", lw: 9.5 },
            { dy: 0.0, fill: "#ffffff", stroke: "#0b2873", lw: 8.5 },
          ];
        } else if (preset === "failBlue") {
          cw = 420;
          ch = 132;
          fontSize = text.length > 13 ? 50 : 56;
          curveAngleDeg = 50.2;
          radiusPx = 285;
          layers = [
            { dy: 9.0, fill: "#0f2b65", stroke: "#091c47", lw: 13.5 },
            { dy: 5.8, fill: "#223595", stroke: "#103cab", lw: 13.0 },
            { dy: 2.6, fill: "#3254d1", stroke: "#103cab", lw: 12.0 },
            { dy: 0.0, fill: "#ffffff", stroke: "#1644b8", lw: 10.5 },
          ];
        } else if (preset === "winGold") {
          cw = 390;
          ch = 124;
          fontSize = text.length > 12 ? 42 : 54;
          curveAngleDeg = 68;
          radiusPx = 270;
          layers = [
            { dy: 8.0, fill: "#7A3C2F", stroke: "#5B2922", lw: 12.0 },
            { dy: 5.0, fill: "#C86B43", stroke: "#8F422D", lw: 11.4 },
            { dy: 2.2, fill: "#F5A65B", stroke: "#C26134", lw: 10.4 },
            { dy: 0.0, fill: "#FFFDF6", stroke: "#DC7A3D", lw: 9.0 },
          ];
        } else if (preset === "badgeGold") {
          cw = 92;
          ch = 64;
          fontSize = 36;
          curveAngleDeg = 0;
          radiusPx = 9999;
          layers = [
            { dy: 5.5, fill: "#aa4507", stroke: "#7a2c02", lw: 9.5 },
            { dy: 3.6, fill: "#fa8711", stroke: "#b84c04", lw: 9.0 },
            { dy: 1.8, fill: "#feb811", stroke: "#d96806", lw: 8.5 },
            { dy: 0.0, fill: "#ffffff", stroke: "#e07408", lw: 7.5 },
          ];
        }

        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);

        ctx.font = `normal ${fontSize}px 'TidyBango', 'TidyBaloo', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;

        const chars = Array.from(text);
        const widths = chars.map((c) => ctx.measureText(c).width);
        const tracking = fontSize * 0.02;
        const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * tracking;

        if (curveAngleDeg <= 0.5) {
          const cy = ch * 0.46;
          for (const ly of layers) {
            ctx.strokeStyle = ly.stroke;
            ctx.lineWidth = ly.lw;
            ctx.strokeText(text, cw * 0.5, cy + ly.dy);
            ctx.fillStyle = ly.fill;
            ctx.fillText(text, cw * 0.5, cy + ly.dy);
          }
          return;
        }

        const totalArcRad = Math.min((curveAngleDeg * Math.PI) / 180, totalW / Math.max(120, radiusPx * 0.72));
        const arcRadius = totalArcRad > 0.01 ? Math.max(radiusPx, totalW / totalArcRad) : radiusPx;
        const baseCy = preset === "ribbon" ? ch * 0.43 : ch * 0.48;

        for (const ly of layers) {
          let cursor = -totalW * 0.5;
          for (let i = 0; i < chars.length; i++) {
            const w = widths[i];
            const centerOffset = cursor + w * 0.5;
            const theta = centerOffset / arcRadius;
            const x = cw * 0.5 + Math.sin(theta) * arcRadius;
            const y = baseCy + (1 - Math.cos(theta)) * arcRadius + ly.dy;

            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(theta);
            ctx.strokeStyle = ly.stroke;
            ctx.lineWidth = ly.lw;
            ctx.strokeText(chars[i], 0, 0);
            ctx.fillStyle = ly.fill;
            ctx.fillText(chars[i], 0, 0);
            ctx.restore();

            cursor += w + tracking;
          }
        }
      };

      drawNow();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(drawNow);
      }
    }

    _cleanupDialogLoops() {
      this._stopLoseAnim();
      Tween.killTarget(this._dlgAnimToken);
      this._previewTimerIds.forEach((id) => clearTimeout(id));
      this._previewTimerIds.length = 0;
      if (this._peekUpHandler) {
        window.removeEventListener("pointerup", this._peekUpHandler);
        window.removeEventListener("pointercancel", this._peekUpHandler);
        this._peekUpHandler = null;
      }
      if (VFX.stopDialogAmbient) VFX.stopDialogAmbient();
    }

    _coinsPillHTML(coins, isFailPos = false) {
      if (coins === null || coins === undefined) return "";
      const isNewUi = !!(this.shell && this.shell.classList.contains("new-ui-theme"));
      const coinSrc = isNewUi ? "art/new_ui/coin_paw.png" : "art/ui/coin_icon.png";
      return `
        <div class="coins-pill-btn ${isFailPos ? "fail-pos" : ""} peek-hideable">
          <div class="cp-coin-wrap">
            <img class="cp-coin" src="${coinSrc}" alt="" draggable="false" />
            ${isNewUi ? "" : `<img class="cp-plus" src="art/ui/coin_plus_badge.png" alt="" draggable="false" />`}
          </div>
          <span class="cp-val tr-text-navy">${coins}</span>
        </div>
      `;
    }

    _renderRibbonArc(ribbonEl) {
      if (!ribbonEl) return;
      if (this.shell && this.shell.classList.contains("new-ui-theme")) return;
      const title = (ribbonEl.textContent || "").trim();
      if (!title) return;
      ribbonEl.textContent = "";
      const cvs = document.createElement("canvas");
      ribbonEl.appendChild(cvs);
      this.renderArcCanvas(cvs, title, "ribbon");
    }

    _openModal(html, coins, showPeek = false) {
      this._cleanupDialogLoops();
      if (coins !== null && coins !== undefined) {
        this.setCoins(coins, false);
      }
      this.dlgBackdrop.classList.remove("peeking");
      this.dlgContent.innerHTML = `
        ${this._coinsPillHTML(coins, false)}
        ${html}
        ${showPeek ? `<button class="fail-peek-label tr-text" id="peek-room-btn">Hold to see the room</button>` : ""}
      `;
      this.dlgBackdrop.classList.add("visible");

      const isNewUi = !!(this.shell && this.shell.classList.contains("new-ui-theme"));
      if (isNewUi) {
        this.dlgContent.querySelectorAll("img.btn-coin-ic, .btn-sub-cost img").forEach((im) => {
          im.src = "art/new_ui/coin_paw.png";
        });
      }

      const rib = this.dlgContent.querySelector(".dialog-ribbon");
      if (rib) this._renderRibbonArc(rib);

      const card = this.dlgContent.querySelector(".dialog-card");
      if (card) {
        if (!isNewUi) {
          const theme = this.shell ? this.shell.dataset.theme : "normal";
          const cardKey = (theme === "hard" || theme === "superhard") ? "popup_bg_purple" : "popup_bg";
          this._applyNineSlice(card, cardKey, { topOffset: 28 });
          card.querySelectorAll(".dialog-inner-box").forEach((box) => {
            this._applyNineSlice(box, "popup_inner");
          });
        }
        const seq = Tween.sequence(this._dlgAnimToken);
        seq.append({
          duration: 0.09,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => { card.style.transform = `scale(${Tween.lerp(0.92, 1.02, v)})`; },
        });
        seq.append({
          duration: 0.07,
          ease: Tween.Ease.InOutQuad,
          onUpdate: (v) => { card.style.transform = `scale(${Tween.lerp(1.02, 0.99, v)})`; },
        });
        seq.append({
          duration: 0.08,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => { card.style.transform = `scale(${Tween.lerp(0.99, 1.0, v)})`; },
        });
      }

      if (showPeek) {
        const peekBtn = document.getElementById("peek-room-btn");
        if (peekBtn) {
          const down = () => this.dlgBackdrop.classList.add("peeking");
          const up = () => this.dlgBackdrop.classList.remove("peeking");
          this._peekUpHandler = up;
          peekBtn.addEventListener("pointerdown", down);
          window.addEventListener("pointerup", up);
          window.addEventListener("pointercancel", up);
          peekBtn.addEventListener("pointerleave", up);
        }
      }
    }

    closeModal() {
      this._cleanupDialogLoops();
      this.hudCoinPill.classList.remove("visible");
      this.dlgBackdrop.classList.remove("visible", "peeking");
      this.dlgContent.innerHTML = "";
    }

    openPauseDialog(state, onContinue, onRestartConfirm) {
      this._openModal(
        `
        <div class="dialog-card dialog-card--short">
          <div class="dialog-ribbon">Paused</div>
          <button class="dialog-close-btn" data-act="resume"></button>
          <div class="dialog-inner-box">
            <div class="pause-toggles-row">
              <button class="toggle-circle-btn ${state.music ? "" : "off"}" data-tog="music" title="Music">
                <img class="tc-ic" src="art/dialogs/icon_music.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.sfx ? "" : "off"}" data-tog="sfx" title="Sound">
                <img class="tc-ic" src="art/dialogs/icon_sound.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.vib ? "" : "off"}" data-tog="vib" title="Vibration">
                <img class="tc-ic" src="art/dialogs/icon_vibration.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.hints ? "" : "off"}" data-tog="hints" title="Hints">
                <img class="tc-ic" src="art/dialogs/icon_hints.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
            </div>
          </div>
          <div class="dlg-btn-row">
            <button class="dlg-btn dlg-btn-green tr-text-green" data-act="continue">Continue</button>
            <button class="dlg-btn dlg-btn-red tr-text-red" data-act="restart">Restart</button>
          </div>
        </div>
        `,
        null,
        false
      );

      this.dlgContent.querySelectorAll("[data-tog]").forEach((btn) => {
        btn.addEventListener("click", () => {
          AudioSvc.playSfx("UiToggle", 0.70);
          const k = btn.getAttribute("data-tog");
          const next = btn.classList.contains("off");
          btn.classList.toggle("off", !next);
          if (state.onToggle) state.onToggle(k, next);
        });
      });

      const handleResume = () => {
        AudioSvc.playSfx("UiClose", 0.70);
        this.closeModal();
        if (onContinue) onContinue();
      };
      this.dlgContent.querySelector("[data-act='resume']").addEventListener("click", handleResume);
      this.dlgContent.querySelector("[data-act='continue']").addEventListener("click", handleResume);

      this.dlgContent.querySelector("[data-act='restart']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.7);
        this.openLifeWarningDialog("Restart", "Restart", () => {
          if (onRestartConfirm) onRestartConfirm();
        }, () => {
          this.openPauseDialog(state, onContinue, onRestartConfirm);
        });
      });
    }

    openLifeWarningDialog(title, actionLabel, onConfirm, onCancel) {
      this._openModal(
        `
        <div class="dialog-card dialog-card--med">
          <div class="dialog-ribbon">${title}</div>
          <button class="dialog-close-btn" data-act="cancel"></button>
          <div class="dialog-inner-box">
            <img class="dialog-sun" src="art/vfx/japanese_sun.png" alt="" />
            <div class="lose-heart-showcase" style="height:112px">
              <div class="lose-red-glow" style="width:140px;height:140px"></div>
              <img class="lose-heart-img" style="width:84px;height:84px" src="art/dialogs/heart.png" alt="" />
            </div>
          </div>
          <div class="dialog-desc">You will lose a life!</div>
          <div class="dlg-btn-row">
            <button class="dlg-btn dlg-btn-green tr-text-green" data-act="cancel">Stay</button>
            <button class="dlg-btn dlg-btn-red tr-text-red" data-act="confirm">${actionLabel}</button>
          </div>
        </div>
        `,
        null,
        false
      );
      this.dlgContent.querySelectorAll("[data-act='cancel']").forEach((b) =>
        b.addEventListener("click", () => {
          AudioSvc.playSfx("UiClose", 0.70);
          if (onCancel) onCancel();
        })
      );
      this.dlgContent.querySelector("[data-act='confirm']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.75);
        this.closeModal();
        if (onConfirm) onConfirm();
      });
    }

    // ================= 1:1 EXTRA BASKET & EXTRA SLOT DIALOGS (REF 3 & REF 4 + TrayStretchEffect.cs) =================
    openUnlockDialog(isBasket, cost, coins, onBuyCoins, _onWatchAd, onCancel) {
      const isNewUi = !!(this.shell && this.shell.classList.contains("new-ui-theme"));
      const title = isBasket ? "Extra Basket" : "Extra Slot";
      const desc = isBasket
        ? "Unlock a basket to fill<br/>more orders!"
        : "Unlock a tray slot to<br/>hold more items!";
      const basketIc = isNewUi ? "art/new_ui/box_open.png" : "art/dialogs/basket_icon.png";
      const showcaseHtml = isBasket
        ? `
          <div class="dialog-feature-wrap">
            <img class="dialog-feature-icon" src="${basketIc}" alt="" />
            <canvas class="dialog-badge-canvas basket-pos" id="unlock-plus-badge"></canvas>
          </div>
        `
        : `
          <div class="slot-stretch-stage">
            <div class="mini-tray-pill" id="stretch-tray-pill">
              <canvas class="mini-tray-canvas" id="stretch-tray-canvas"></canvas>
              <div class="mini-tray-slots-layer">
                <div class="mini-slot-cell" id="stretch-slot-0"></div>
                <div class="mini-slot-cell" id="stretch-slot-1" style="transform:scale(0);width:0;margin-left:-6px"></div>
              </div>
              <img class="slot-fx-burst" id="stretch-burst" src="art/vfx/burst_particle.png" alt="" />
              <canvas class="mini-tray-badge" id="unlock-plus-badge"></canvas>
            </div>
          </div>
        `;

      const coinIc = isNewUi ? "art/new_ui/coin_paw.png" : "art/ui/coin_icon.png";
      this._openModal(
        `
        <div class="dialog-card dialog-card--unlock${isBasket ? "" : " dialog-card--extra-slot"}">
          <div class="dialog-ribbon">${title}</div>
          <button class="dialog-close-btn" data-act="close"></button>
          <div class="dialog-inner-box">
            <img class="dialog-sun" src="art/vfx/japanese_sun.png" alt="" />
            ${showcaseHtml}
          </div>
          <div class="dialog-desc">${desc}</div>
          <button class="dlg-btn dlg-btn-play tr-text-green" data-act="buy">
            <span>Buy</span>
            <img class="btn-coin-ic" src="${coinIc}" alt="" />
            <span>${cost}</span>
          </button>
        </div>
        `,
        coins,
        false
      );

      const badgeCv = document.getElementById("unlock-plus-badge");
      if (badgeCv) this.renderArcCanvas(badgeCv, "+1", "badgeGold");

      if (!isBasket) {
        this._startSlotStretchLoop();
      }

      this.dlgContent.querySelector("[data-act='close']").addEventListener("click", () => {
        AudioSvc.playSfx("UiClose", 0.70);
        this.closeModal();
        if (onCancel) onCancel();
      });
      this.dlgContent.querySelector("[data-act='buy']").addEventListener("click", () => {
        if (onBuyCoins) onBuyCoins();
      });
    }

    _drawTrayPillCanvas(cv, wCss, hCss) {
      if (!cv || wCss <= 0 || hCss <= 0) return;
      if (this.shell && this.shell.classList.contains("new-ui-theme")) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pw = Math.max(40, Math.round(wCss * dpr));
        const ph = Math.round(hCss * dpr);
        if (cv.width !== pw || cv.height !== ph) {
          cv.width = pw;
          cv.height = ph;
        }
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, pw, ph);
        const strokeW = Math.max(3, Math.round(ph * 0.038));
        const r = Math.min(ph * 0.24, pw * 0.22);
        const drawRR = (x, y, w, h, rad) => {
          ctx.beginPath();
          ctx.moveTo(x + rad, y);
          ctx.arcTo(x + w, y, x + w, y + h, rad);
          ctx.arcTo(x + w, y + h, x, y + h, rad);
          ctx.arcTo(x, y + h, x, y, rad);
          ctx.arcTo(x, y, x + w, y, rad);
          ctx.closePath();
        };
        // Outer dark-caramel border (#bb833e) matching tray_bar_bg.png
        drawRR(0, 0, pw, ph, r);
        ctx.fillStyle = "#bb833e";
        ctx.fill();
        // Inner warm-wood fill (#e1ab67)
        drawRR(strokeW, strokeW, pw - strokeW * 2, ph - strokeW * 2, Math.max(4, r - strokeW));
        ctx.fillStyle = "#e1ab67";
        ctx.fill();
        return;
      }
      if (!this._trayPillImgs) {
        const l = new Image();
        const r = new Image();
        l.src = "art/dialogs/mini_tray_left.png";
        r.src = "art/dialogs/mini_tray_right.png";
        this._trayPillImgs = { l, r };
      }
      const { l: leftImg, r: rightImg } = this._trayPillImgs;
      const render = () => {
        if (!cv.isConnected || !leftImg.complete || !rightImg.complete || !leftImg.naturalWidth) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pw = Math.max(40, Math.round(wCss * dpr));
        const ph = Math.round(hCss * dpr);
        if (cv.width !== pw || cv.height !== ph) {
          cv.width = pw;
          cv.height = ph;
        }
        const ctx = cv.getContext("2d");
        ctx.clearRect(0, 0, pw, ph);
        const sw = leftImg.naturalWidth;
        const sh = leftImg.naturalHeight;
        // Preserve exact 1:1 aspect ratio for left/right rounded endcaps (FillBarBase border=96/216)
        const srcCap = Math.min(Math.round(sw * 0.45), Math.round(sh * 0.46));
        const dstCap = Math.min(Math.floor(pw * 0.46), Math.round((srcCap / sh) * ph));
        const midDst = Math.max(0, pw - dstCap * 2);
        ctx.drawImage(leftImg, 0, 0, srcCap, sh, 0, 0, dstCap, ph);
        if (midDst > 0) {
          const midSrcW = Math.max(4, sw - srcCap - 4);
          ctx.drawImage(leftImg, srcCap, 0, midSrcW, sh, dstCap, 0, midDst, ph);
        }
        ctx.drawImage(rightImg, sw - srcCap, 0, srcCap, sh, pw - dstCap, 0, dstCap, ph);
      };
      if (leftImg.complete && rightImg.complete && leftImg.naturalWidth) {
        render();
      } else {
        leftImg.addEventListener("load", render, { once: true });
        rightImg.addEventListener("load", render, { once: true });
      }
    }

    _startSlotStretchLoop() {
      const pill = document.getElementById("stretch-tray-pill");
      const cv = document.getElementById("stretch-tray-canvas");
      const newSlot = document.getElementById("stretch-slot-1");
      const badge = document.getElementById("unlock-plus-badge");
      const burst = document.getElementById("stretch-burst");
      if (!pill || !newSlot || !badge) return;

      const isNewUi = !!(this.shell && this.shell.classList.contains("new-ui-theme"));
      const sw = (this.shell && this.shell.clientWidth) || 400;
      const slot0 = document.getElementById("stretch-slot-0");
      const compactW = isNewUi ? Math.round(sw * 0.194) : 104;
      const expandedW = isNewUi ? Math.round(sw * 0.340) : 158;
      const pillH = isNewUi ? Math.round(sw * 0.176) : 84;
      const slotSize = isNewUi ? Math.round(sw * 0.142) : 50;
      const slotGap = isNewUi ? Math.round(sw * 0.011) : 6;
      if (isNewUi) {
        pill.style.height = `${pillH}px`;
        const layer = pill.querySelector(".mini-tray-slots-layer");
        if (layer) layer.style.gap = `${slotGap}px`;
        if (slot0) {
          slot0.style.width = `${slotSize}px`;
          slot0.style.height = `${slotSize}px`;
        }
        newSlot.style.height = `${slotSize}px`;
      }

      const setPillWidth = (wCss) => {
        pill.style.width = `${wCss}px`;
        this._drawTrayPillCanvas(cv, wCss, pillH);
      };

      const runCycle = () => {
        if (!pill.isConnected) return;
        setPillWidth(expandedW);
        newSlot.style.width = `${slotSize}px`;
        newSlot.style.marginLeft = "0px";
        newSlot.style.transform = "scale(1)";
        badge.style.transform = "scale(1)";
        if (burst) {
          burst.style.opacity = "0";
          burst.style.transform = "scale(0)";
        }

        const seq = Tween.sequence(this._dlgAnimToken);
        seq.appendInterval(1.15);
        seq.insert(1.15, {
          duration: 0.22,
          ease: Tween.Ease.InBack,
          onUpdate: (v) => {
            const c = Math.min(1, Math.max(0, v));
            const u = 1 - v;
            newSlot.style.transform = `scale(${Math.max(0, Math.min(1.06, u))})`;
            newSlot.style.width = `${Tween.lerp(slotSize, 0, c)}px`;
            newSlot.style.marginLeft = `${Tween.lerp(0, -slotGap, c)}px`;
          },
        });
        seq.insert(1.18, {
          duration: 0.24,
          ease: Tween.Ease.InOutQuad,
          onUpdate: (v) => {
            setPillWidth(Tween.lerp(expandedW, compactW, v));
          },
        });
        seq.insert(1.62, {
          duration: 0.32,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => {
            setPillWidth(Tween.lerp(compactW, expandedW, v));
            newSlot.style.width = `${Tween.lerp(0, slotSize, Math.min(1, Math.max(0, v)))}px`;
            newSlot.style.marginLeft = `${Tween.lerp(-slotGap, 0, Math.min(1, Math.max(0, v)))}px`;
          },
        });
        seq.insert(1.68, {
          duration: 0.32,
          ease: Tween.Ease.OutBack,
          onUpdate: (v) => {
            newSlot.style.transform = `scale(${Math.max(0, v)})`;
          },
        });
        seq.insertCallback(1.70, () => {
          if (!newSlot.isConnected || isNewUi) return;
          const pos = this.toLocalPos(newSlot);
          if (VFX.playSlotStretchVfx) VFX.playSlotStretchVfx(pos.x, pos.y);
        });
        seq.insert(1.72, {
          duration: 0.32,
          ease: Tween.Ease.Linear,
          onUpdate: (_, u) => {
            const p = 1 + Math.sin(u * Math.PI * 3) * (1 - u) * 0.24;
            badge.style.transform = `scale(${p})`;
          },
          onComplete: () => {
            badge.style.transform = "scale(1)";
          },
        });
        if (burst) {
          seq.insert(1.70, {
            duration: 0.30,
            ease: Tween.Ease.OutQuad,
            onUpdate: (v, raw) => {
              burst.style.right = "16px";
              burst.style.transform = `scale(${Tween.lerp(0.3, 1.35, v)}) rotate(${raw * 45}deg)`;
              burst.style.opacity = String(raw < 0.3 ? raw / 0.3 : 1 - (raw - 0.3) / 0.7);
            },
          });
        }
        seq.appendInterval(0.25);
        seq.onComplete(() => {
          if (pill.isConnected) runCycle();
        });
      };

      runCycle();
    }

    openBoosterBuyDialog(title, desc, iconSrc, price, amount, coins, onBuyCoins, _onWatchAd, onCancel) {
      this._openModal(
        `
        <div class="dialog-card">
          <div class="dialog-ribbon">${title}</div>
          <button class="dialog-close-btn" data-act="close"></button>
          <div class="dialog-inner-box">
            <img class="dialog-sun" src="art/vfx/japanese_sun.png" alt="" />
            <div class="dialog-feature-wrap">
              <img class="dialog-feature-icon" src="${iconSrc}" alt="" />
              <canvas class="dialog-badge-canvas booster-pos" id="booster-amt-badge"></canvas>
            </div>
          </div>
          <div class="dialog-desc">${desc}</div>
          <button class="dlg-btn dlg-btn-play tr-text-green" data-act="buy">
            <span>Buy</span>
            <img class="btn-coin-ic" src="art/ui/coin_icon.png" alt="" />
            <span>${price}</span>
          </button>
        </div>
        `,
        coins,
        false
      );

      const amtCv = document.getElementById("booster-amt-badge");
      if (amtCv) this.renderArcCanvas(amtCv, `x${amount}`, "badgeGold");

      this.dlgContent.querySelector("[data-act='close']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.7);
        this.closeModal();
        if (onCancel) onCancel();
      });
      this.dlgContent.querySelector("[data-act='buy']").addEventListener("click", () => {
        if (onBuyCoins) onBuyCoins();
      });
    }

    // ================= 1:1 FULL-SCREEN "Tray is full!" REVIVE & WARNING SLIDE (REF 5) =================
    openFailDialog(levelNum, isTimeOut, reviveCost, coins, trayEntries, unlockedSlots, addSec, onReviveCoins, _onReviveAd, onGiveUpRetry) {
      this._cleanupDialogLoops();
      this.setCoins(coins, false);
      this.dlgBackdrop.classList.remove("peeking");

      const clearCount = 3;
      const openSlots = Math.max(5, Math.min(7, unlockedSlots || 5));
      const title = isTimeOut ? "Time's Up" : "Tray is full!";
      const egoDesc = isTimeOut ? `+${addSec}s to keep playing` : `Clear ${clearCount} slots`;

      let stage1Html = "";
      if (!isTimeOut) {
        let slotsHtml = "";
        for (let i = 0; i < openSlots; i++) {
          slotsHtml += `<div class="fail-preview-slot"><img alt="" draggable="false" style="display:none" /></div>`;
        }
        stage1Html = `
          <div class="fail-preview-tray" id="fail-prev-tray">
            <canvas class="fail-preview-tray-bg" id="fail-prev-tray-cv"></canvas>
            ${slotsHtml}
          </div>
          <div class="fail-ego-showcase" id="fail-ego-showcase">
            <div class="fail-ego-glow"></div>
            <img class="fail-green-arrow" src="art/dialogs/arrow_green.png" alt="" draggable="false" />
            <div class="fail-ego-bucket-box" id="fail-prev-bucket">
              <img class="ego-back" src="art/ui/ego_bucket.png" alt="" draggable="false" />
              <div class="ego-peeks" id="fail-prev-peeks"></div>
              <img class="ego-front" src="art/ui/ego_bucket_front.png" alt="" draggable="false" />
              <span class="ego-count tr-text" id="fail-prev-count">0</span>
            </div>
          </div>
        `;
      } else {
        stage1Html = `
          <div class="fail-ego-showcase" id="fail-ego-showcase" style="height:175px;margin-top:34px">
            <div class="fail-ego-glow"></div>
            <img class="dialog-feature-icon" style="width:112px;height:112px;z-index:3" src="art/dialogs/clock_blue.png" alt="" />
          </div>
        `;
      }

      this.dlgContent.innerHTML = `
        <div class="fullscreen-dlg" id="fail-full-root">
          ${this._coinsPillHTML(coins, true)}
          <button class="fail-close-plain peek-hideable" data-act="close" aria-label="Close"></button>
          <canvas class="fail-header-canvas peek-hideable" id="fail-header-cv"></canvas>

          <div class="fail-stage-viewport peek-hideable" id="fail-stage-vp">
            <div class="fail-page" id="fail-page-ego">
              ${stage1Html}
            </div>
            <div class="fail-page" id="fail-page-warn" style="transform:translateX(120%);display:none">
              <div class="tr-text" style="font-size:22px;margin-top:36px;margin-bottom:8px">You will lose:</div>
              <div class="lose-heart-showcase" style="height:145px">
                <div class="lose-red-glow"></div>
                <img class="lose-heart-img" src="art/dialogs/heart.png" alt="" />
              </div>
            </div>
          </div>

          <div class="fail-clear-label tr-text peek-hideable" id="fail-clear-lbl">${egoDesc}</div>

          <div class="fail-playon-wrap peek-hideable">
            <button class="dlg-btn dlg-btn-play-wide tr-text-green" data-act="revive">
              <span>Play On</span>
              <img class="btn-coin-ic" src="art/ui/coin_icon.png" alt="" />
              <span>${reviveCost}</span>
            </button>
          </div>

          <button class="fail-peek-label tr-text" id="fail-peek-btn">Hold to see the room</button>
        </div>
      `;
      this.dlgBackdrop.classList.add("visible");

      const hdrCv = document.getElementById("fail-header-cv");
      this.renderArcCanvas(hdrCv, title, "failBlue");

      const showcaseEl = document.getElementById("fail-ego-showcase");
      if (showcaseEl && VFX.startDialogAmbient) {
        const scPos = this.toLocalPos(showcaseEl);
        VFX.startDialogAmbient(scPos.x, scPos.y, 82, "#FFE37A");
      }

      if (!isTimeOut) {
        const failTrayEl = document.getElementById("fail-prev-tray");
        const failTrayCv = document.getElementById("fail-prev-tray-cv");
        const stageVp = document.getElementById("fail-stage-vp");
        if (failTrayEl && failTrayCv) {
          const vpW = stageVp && stageVp.clientWidth > 0 ? stageVp.clientWidth : 340;
          const maxTrayW = Math.max(216, Math.min(340, vpW - 8));
          const gap = 4;
          const padX = 16;
          const slotSz = Math.max(26, Math.min(40, Math.floor((maxTrayW - padX * 2 - (openSlots - 1) * gap) / openSlots)));
          const padTop = Math.round(slotSz * 0.24);
          const padBot = Math.round(slotSz * 0.42);
          const trayW = openSlots * slotSz + (openSlots - 1) * gap + padX * 2;
          const trayH = slotSz + padTop + padBot;
          failTrayEl.style.width = `${trayW}px`;
          failTrayEl.style.height = `${trayH}px`;
          failTrayEl.style.padding = `${padTop}px ${padX}px ${padBot}px`;
          failTrayEl.querySelectorAll(".fail-preview-slot").forEach((el) => {
            el.style.width = `${slotSz}px`;
            el.style.height = `${slotSz}px`;
          });
          this._drawTrayPillCanvas(failTrayCv, trayW, trayH);
        }
        this._startTrayFullPreviewLoop(trayEntries || [], clearCount, openSlots);
      }

      const peekBtn = document.getElementById("fail-peek-btn");
      const peekDown = (e) => {
        e.preventDefault();
        this.dlgBackdrop.classList.add("peeking");
      };
      const peekUp = () => {
        this.dlgBackdrop.classList.remove("peeking");
      };
      this._peekUpHandler = peekUp;
      peekBtn.addEventListener("pointerdown", peekDown);
      window.addEventListener("pointerup", peekUp);
      window.addEventListener("pointercancel", peekUp);
      peekBtn.addEventListener("pointerleave", peekUp);

      let onWarningStage = false;
      const egoPage = document.getElementById("fail-page-ego");
      const warnPage = document.getElementById("fail-page-warn");
      const clearLbl = document.getElementById("fail-clear-lbl");

      this.dlgContent.querySelector("[data-act='close']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.7);
        if (!onWarningStage) {
          onWarningStage = true;
          this._previewTimerIds.forEach((id) => clearTimeout(id));
          this._previewTimerIds.length = 0;
          warnPage.style.display = "flex";
          clearLbl.textContent = "Are you sure?";
          if (showcaseEl && VFX.startDialogAmbient) {
            const scPos = this.toLocalPos(showcaseEl);
            VFX.startDialogAmbient(scPos.x, scPos.y, 76, "#FF7A7A");
          }
          Tween.to({
            target: this._dlgAnimToken,
            duration: 0.26,
            ease: Tween.Ease.OutCubic,
            onUpdate: (v) => {
              egoPage.style.transform = `translateX(${Tween.lerp(0, -118, v)}%)`;
              warnPage.style.transform = `translateX(${Tween.lerp(118, 0, v)}%)`;
            },
            onComplete: () => {
              egoPage.style.display = "none";
            },
          });
        } else {
          this.openLoseDialog(levelNum, onGiveUpRetry);
        }
      });

      this.dlgContent.querySelector("[data-act='revive']").addEventListener("click", () => {
        if (onReviveCoins) onReviveCoins();
      });
    }

    _startTrayFullPreviewLoop(trayEntries, clearCount, openSlots = 5) {
      const vp = document.getElementById("fail-stage-vp");
      const trayEl = document.getElementById("fail-prev-tray");
      const bucketEl = document.getElementById("fail-prev-bucket");
      const peeksEl = document.getElementById("fail-prev-peeks");
      const countEl = document.getElementById("fail-prev-count");
      if (!vp || !trayEl || !bucketEl) return;

      const slotImgs = Array.from(trayEl.querySelectorAll(".fail-preview-slot img"));
      const maxSlots = slotImgs.length || openSlots;
      const sourceItems = trayEntries.slice(0, maxSlots);
      const shown = sourceItems.length;
      const toHop = Math.min(clearCount || 3, shown);

      const runCycle = () => {
        if (!trayEl.isConnected || trayEl.offsetParent === null) return;
        vp.querySelectorAll(".fail-hop-flyer").forEach((f) => f.remove());
        peeksEl.innerHTML = "";
        countEl.textContent = "0";
        bucketEl.style.transform = "scale(1)";

        for (let i = 0; i < slotImgs.length; i++) {
          const im = slotImgs[i];
          if (i < shown) {
            const flip = sourceItems[i].mirrorX ? -1 : 1;
            im.src = sourceItems[i].imgSrc;
            im.style.display = "block";
            im.style.transform = "scale(0, 0)";
            Tween.to({
              target: this._dlgAnimToken,
              delay: i * 0.045,
              duration: 0.20,
              ease: Tween.Ease.OutBack,
              onUpdate: (v) => {
                const sc = Math.max(0, v);
                im.style.transform = `scale(${flip * sc}, ${sc})`;
              },
            });
          } else {
            im.style.display = "none";
          }
        }

        const landed = [];
        const popWaitMs = Math.round((shown * 0.045 + 0.52) * 1000);
        const hopTimer = setTimeout(() => {
          if (!trayEl.isConnected || trayEl.offsetParent === null) return;
          const vpRect = this.toLocalPos(vp);
          const bRect = this.toLocalPos(bucketEl);
          const p2x = bRect.x - vpRect.left;
          const p2y = bRect.top - vpRect.top + bRect.h * 0.18;

          for (let h = 0; h < toHop; h++) {
            const slotIdx = shown - 1 - h;
            const slotIm = slotImgs[slotIdx];
            const vi = sourceItems[slotIdx];
            if (!slotIm || !vi) continue;

            const sRect = this.toLocalPos(slotIm.parentElement);
            const p0x = sRect.x - vpRect.left;
            const p0y = sRect.y - vpRect.top;
            const midX = (p0x + p2x) * 0.5;
            const midY = Math.min(p0y, p2y) - 38;
            const flip = vi.mirrorX ? -1 : 1;

            Tween.to({
              target: this._dlgAnimToken,
              delay: h * 0.095,
              duration: 0.36,
              ease: Tween.Ease.InOutQuad,
              onStart: () => {
                if (!vp.isConnected) return;
                slotIm.style.display = "none";
                const flyer = document.createElement("img");
                flyer.className = "fail-hop-flyer";
                flyer.src = vi.imgSrc;
                flyer.dataset.hopId = String(h);
                vp.appendChild(flyer);
              },
              onUpdate: (t) => {
                const flyer = vp.querySelector(`.fail-hop-flyer[data-hop-id="${h}"]`);
                if (!flyer) return;
                const u = 1 - t;
                const x = u * u * p0x + 2 * u * t * midX + t * t * p2x;
                const y = u * u * p0y + 2 * u * t * midY + t * t * p2y;
                const sc = Tween.lerp(1.0, 0.58, t);
                flyer.style.left = `${x - 19}px`;
                flyer.style.top = `${y - 19}px`;
                flyer.style.transform = `scale(${flip * sc}, ${sc}) rotate(${t * 24}deg)`;
              },
              onComplete: () => {
                const flyer = vp.querySelector(`.fail-hop-flyer[data-hop-id="${h}"]`);
                if (flyer) flyer.remove();
                if (!bucketEl.isConnected) return;
                landed.push(vi);
                this._populateBucketPeeks(peeksEl, countEl, landed);
                Tween.punch(
                  this._dlgAnimToken,
                  0.20,
                  (w) => {
                    bucketEl.style.transform = `scale(${1 + w * 0.13}, ${1 - w * 0.13})`;
                  },
                  () => {
                    bucketEl.style.transform = "scale(1)";
                  }
                );
              },
            });
          }

          const loopAgain = setTimeout(() => {
            if (trayEl.isConnected && trayEl.offsetParent !== null) runCycle();
          }, Math.round((toHop * 0.095 + 0.36 + 1.1) * 1000));
          this._previewTimerIds.push(loopAgain);
        }, popWaitMs);
        this._previewTimerIds.push(hopTimer);
      };

      runCycle();
    }

    _stopLoseAnim() {
      if (this._loseAnimRaf) {
        cancelAnimationFrame(this._loseAnimRaf);
        this._loseAnimRaf = 0;
      }
      if (this._loseAnimState) {
        this._loseAnimState.stopped = true;
        this._loseAnimState = null;
      }
    }

    _startLoseAnim(stageEl, catImg, shadowEl, canvas) {
      this._stopLoseAnim();
      if (!catImg || !canvas) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const state = {
        stopped: false,
        startMs: performance.now(),
        lastMs: performance.now(),
        whooshFired: false,
        impactFired: false,
        meowFired: false,
        puffs: [],
        streaks: [],
        specks: [],
        tears: [],
        nextTearAt: 1.15,
        tearSide: 0,
      };
      this._loseAnimState = state;

      // Immediately hide cat at drop start height so frame 0 never flashes in place
      catImg.style.opacity = "0";
      catImg.style.transform = "translateY(-64%) scale(0.90, 1.14) rotate(-2deg)";
      if (shadowEl) {
        shadowEl.style.opacity = "0";
        shadowEl.style.transform = "translateX(-50%) scale(0.35, 0.85)";
      }

      const spawnImpactBurst = (cw, ch) => {
        // Cat pile sits inside canvas at x: [0.216..0.784], y: [0.282..0.795]
        // Ground contact line under paws/clothes is at y ≈ 0.772
        const groundY = ch * 0.772;
        const centerX = cw * 0.50;

        // 1) Two crisp cartoon ground-burst dust streaks shooting left & right
        for (const dir of [-1, 1]) {
          state.streaks.push({
            x: centerX + dir * cw * 0.16,
            y: groundY + ch * 0.004,
            dir,
            vx: dir * cw * 0.62,
            len0: cw * 0.06,
            lenMax: cw * 0.17,
            thick: ch * 0.026,
            age: 0,
            life: 0.26,
          });
        }

        // 2) 16 cel-shaded cartoon dust clouds billowing cleanly out to left & right sides
        const makeCloud = (x, y, vx, vy, rMax, life, delay, alpha) => {
          const nLobes = 4;
          const lobes = [];
          for (let k = 0; k < nLobes; k++) {
            const ang = (k / nLobes) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            lobes.push({
              ox: Math.cos(ang) * (0.34 + Math.random() * 0.14),
              oy: Math.sin(ang) * (0.24 + Math.random() * 0.12),
              r: 0.56 + Math.random() * 0.22,
            });
          }
          state.puffs.push({
            x,
            y,
            vx,
            vy,
            rMax,
            age: -delay,
            life,
            alpha,
            rot: (Math.random() - 0.5) * 0.8,
            vrot: (vx >= 0 ? 1 : -1) * (0.9 + Math.random() * 1.1),
            lobes,
          });
        };

        // Main left & right hero clouds (bursting outward from paws/pile edges, never covering cat face)
        for (const dir of [-1, 1]) {
          // Big outer billowing puff
          makeCloud(
            centerX + dir * cw * 0.24,
            groundY - ch * 0.010,
            dir * cw * (0.34 + Math.random() * 0.08),
            -ch * (0.06 + Math.random() * 0.04),
            cw * (0.056 + Math.random() * 0.012),
            0.78 + Math.random() * 0.16,
            0,
            0.94
          );
          // Secondary mid-outer puff curling upward
          makeCloud(
            centerX + dir * cw * 0.20,
            groundY - ch * 0.026,
            dir * cw * (0.24 + Math.random() * 0.08),
            -ch * (0.11 + Math.random() * 0.05),
            cw * (0.044 + Math.random() * 0.010),
            0.72 + Math.random() * 0.18,
            0.03,
            0.88
          );
          // Trailing low ground puff
          makeCloud(
            centerX + dir * cw * 0.15,
            groundY + ch * 0.008,
            dir * cw * (0.17 + Math.random() * 0.06),
            -ch * (0.025 + Math.random() * 0.03),
            cw * (0.036 + Math.random() * 0.008),
            0.64 + Math.random() * 0.16,
            0.05,
            0.84
          );
          // Smaller wispy satellite puffs
          for (let j = 0; j < 3; j++) {
            makeCloud(
              centerX + dir * cw * (0.18 + j * 0.045),
              groundY + (Math.random() - 0.5) * ch * 0.028,
              dir * cw * (0.20 + Math.random() * 0.24),
              -ch * (0.04 + Math.random() * 0.10),
              cw * (0.022 + Math.random() * 0.012),
              0.52 + Math.random() * 0.24,
              0.02 + j * 0.025,
              0.78
            );
          }
        }
        // 2 small low bottom puffs right along the front floor edge (stays below cat chin)
        for (const dx of [-0.07, 0.08]) {
          makeCloud(
            centerX + cw * dx,
            groundY + ch * 0.016,
            cw * dx * 1.4,
            -ch * 0.022,
            cw * 0.028,
            0.56,
            0.02,
            0.80
          );
        }

        // 3) 14 crisp round dust specks arcing higher & wider around the clouds
        const speckColors = ["#fffaf0", "#f7ebd6", "#efe0c4"];
        for (let i = 0; i < 14; i++) {
          const dir = i % 2 === 0 ? -1 : 1;
          const speed = cw * (0.28 + Math.random() * 0.34);
          const elev = 0.35 + Math.random() * 0.72;
          state.specks.push({
            x: centerX + dir * cw * (0.22 + Math.random() * 0.14),
            y: groundY - ch * (0.02 + Math.random() * 0.05),
            vx: dir * Math.cos(elev) * speed,
            vy: -Math.sin(elev) * speed * 0.85,
            r: cw * (0.005 + Math.random() * 0.005),
            age: 0,
            life: 0.48 + Math.random() * 0.30,
            color: speckColors[i % speckColors.length],
          });
        }
      };

      const drawCartoonPuff = (p, curR, alpha) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        // Pass 1: Subtle warm brown cartoon outline behind all lobes
        ctx.fillStyle = "rgba(116, 78, 48, 0.36)";
        const strokePad = Math.max(1.4, curR * 0.11);
        ctx.beginPath();
        ctx.arc(0, 0, curR * 0.66 + strokePad, 0, Math.PI * 2);
        for (let k = 0; k < p.lobes.length; k++) {
          const lb = p.lobes[k];
          ctx.moveTo(lb.ox * curR + curR * lb.r + strokePad, lb.oy * curR);
          ctx.arc(lb.ox * curR, lb.oy * curR, curR * lb.r + strokePad, 0, Math.PI * 2);
        }
        ctx.fill();

        // Pass 2: Warm cream-beige base body (gives soft bottom shading)
        ctx.fillStyle = "#e7d5b8";
        ctx.beginPath();
        ctx.arc(0, 0, curR * 0.66, 0, Math.PI * 2);
        for (let k = 0; k < p.lobes.length; k++) {
          const lb = p.lobes[k];
          ctx.moveTo(lb.ox * curR + curR * lb.r, lb.oy * curR);
          ctx.arc(lb.ox * curR, lb.oy * curR, curR * lb.r, 0, Math.PI * 2);
        }
        ctx.fill();

        // Pass 3: Bright warm-white cel highlight shifted slightly upward
        ctx.fillStyle = "#fffaf0";
        const hiShift = -curR * 0.13;
        ctx.beginPath();
        ctx.arc(0, hiShift, curR * 0.56, 0, Math.PI * 2);
        for (let k = 0; k < p.lobes.length; k++) {
          const lb = p.lobes[k];
          const hr = curR * lb.r * 0.84;
          ctx.moveTo(lb.ox * curR + hr, lb.oy * curR + hiShift);
          ctx.arc(lb.ox * curR, lb.oy * curR + hiShift, hr, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.restore();
      };

      const drawStar = (x, y, outerR, innerR, rot, alpha) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = "#ffe57a";
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, outerR * 0.24);
        ctx.strokeStyle = "#7a4419";
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.restore();
      };

      const step = (now) => {
        if (state.stopped || !document.body.contains(canvas)) {
          this._stopLoseAnim();
          return;
        }
        const t = (now - state.startMs) / 1000;
        const dt = Math.min(0.05, Math.max(0.001, (now - state.lastMs) / 1000));
        state.lastMs = now;

        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(2, Math.round(rect.width * dpr));
        const targetH = Math.max(2, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const cw = canvas.width;
        const ch = canvas.height;
        ctx.clearRect(0, 0, cw, ch);

        const dropDelay = 0.08;
        const dropDur = 0.28;
        const impactT = dropDelay + dropDur; // 0.36s exact touchdown
        let tyPct = 0;
        let sx = 1;
        let sy = 1;
        let rotDeg = 0;
        let opacity = 1;
        let shScale = 1;
        let shAlpha = 0.85;

        if (t < dropDelay) {
          opacity = 0;
          tyPct = -64;
          sx = 0.90;
          sy = 1.14;
          rotDeg = -2.0;
          shScale = 0.35;
          shAlpha = 0;
        } else if (t < impactT) {
          if (!state.whooshFired) {
            state.whooshFired = true;
            if (AudioSvc.playLoseDropSfx) AudioSvc.playLoseDropSfx("fall");
          }
          // Phase 1: Crisp gravity drop from top straight to ground contact
          const u = (t - dropDelay) / dropDur;
          const g = u * u;
          opacity = Math.min(1, u * 5.0);
          tyPct = -64 * (1 - g);
          sx = 0.90 + 0.06 * g;
          sy = 1.14 - 0.08 * g;
          rotDeg = -2.0 * (1 - g);
          shScale = 0.35 + 0.63 * g;
          shAlpha = 0.08 + 0.72 * g;
        } else {
          if (!state.impactFired) {
            state.impactFired = true;
            spawnImpactBurst(cw, ch);
            if (AudioSvc.playLoseDropSfx) AudioSvc.playLoseDropSfx("impact");
          }

          const pt = t - impactT;
          if (!state.meowFired && pt >= 0.22) {
            state.meowFired = true;
            if (AudioSvc.playLoseDropSfx) AudioSvc.playLoseDropSfx("meow");
          }
          if (pt < 0.48) {
            // Phase 2: Squash & damped elastic bounce
            const damp = Math.exp(-pt * 7.2);
            const wave = Math.cos(pt * 21.5);
            sx = 1 + 0.24 * damp * wave;
            sy = 1 - 0.25 * damp * wave;
            tyPct = 2.6 * damp * Math.max(0, wave);
            rotDeg = 1.8 * damp * Math.sin(pt * 18);
            shScale = 1 + 0.22 * damp * wave;
            shAlpha = 0.88;
          } else {
            // Phase 3: Exhausted breathing + occasional helpless shiver
            const it = pt - 0.48;
            const breath = Math.sin(it * 2.55);
            const shiverCycle = it % 3.6;
            const shiver = shiverCycle > 1.8 && shiverCycle < 2.22
              ? Math.sin((shiverCycle - 1.8) * 58) * Math.sin(((shiverCycle - 1.8) / 0.42) * Math.PI) * 1.4
              : 0;
            sx = 1 + 0.018 * breath;
            sy = 1 - 0.022 * breath;
            tyPct = 0.5 * breath;
            rotDeg = shiver;
            shScale = 1 + 0.018 * breath;
            shAlpha = 0.84;
          }

          // Micro screen shake on impact
          if (stageEl) {
            if (pt < 0.24) {
              const sDamp = (1 - pt / 0.24);
              const shX = Math.sin(pt * 72) * 3.0 * sDamp;
              const shY = Math.cos(pt * 86) * 2.6 * sDamp;
              stageEl.style.transform = `translate(${shX.toFixed(2)}px, ${shY.toFixed(2)}px)`;
            } else if (stageEl.style.transform) {
              stageEl.style.transform = "";
            }
          }
        }

        catImg.style.opacity = String(opacity);
        catImg.style.transform = `translateY(${tyPct.toFixed(2)}%) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotate(${rotDeg.toFixed(2)}deg)`;
        if (shadowEl) {
          shadowEl.style.opacity = shAlpha.toFixed(3);
          shadowEl.style.transform = `translateX(-50%) scale(${shScale.toFixed(3)}, ${(0.88 + 0.12 * shScale).toFixed(3)})`;
        }

        // 1) Crisp cartoon ground-burst dust streaks shooting outward
        for (let i = state.streaks.length - 1; i >= 0; i--) {
          const s = state.streaks[i];
          s.age += dt;
          if (s.age >= s.life) {
            state.streaks.splice(i, 1);
            continue;
          }
          const u = s.age / s.life;
          s.vx *= Math.pow(0.08, dt);
          s.x += s.vx * dt;
          const len = s.len0 + (s.lenMax - s.len0) * (1 - Math.pow(1 - u, 2.5));
          const th = s.thick * (1 - 0.65 * u);
          const a = (1 - u) * 0.86;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(s.x, s.y);
          ctx.scale(s.dir, 1);
          ctx.fillStyle = "#fff8ea";
          ctx.beginPath();
          ctx.moveTo(len * 0.5, 0);
          ctx.quadraticCurveTo(0, -th * 0.9, -len * 0.5, -th * 0.2);
          ctx.quadraticCurveTo(0, th * 0.5, len * 0.5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 2) Cel-shaded cartoon dust clouds
        for (let i = state.puffs.length - 1; i >= 0; i--) {
          const p = state.puffs[i];
          p.age += dt;
          if (p.age < 0) continue;
          if (p.age >= p.life) {
            state.puffs.splice(i, 1);
            continue;
          }
          const u = p.age / p.life;
          p.vx *= Math.pow(0.06, dt);
          p.vy = p.vy * Math.pow(0.20, dt) - ch * 0.025 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt * (1 - u * 0.6);
          // Pop open fast (0..0.16), stay puffy, then shrink gently as it fades
          const popScale = u < 0.16
            ? 0.25 + 0.75 * (1 - Math.pow(1 - u / 0.16, 2.8))
            : 1.0 - 0.28 * Math.pow((u - 0.16) / 0.84, 1.4);
          const alpha = p.alpha * (u < 0.10 ? u / 0.10 : Math.pow(1 - (u - 0.10) / 0.90, 1.35));
          drawCartoonPuff(p, p.rMax * popScale, Math.max(0, alpha));
        }

        // 3) Crisp round dust specks arcing outward (soft warm dots, no harsh outline on clouds)
        for (let i = state.specks.length - 1; i >= 0; i--) {
          const m = state.specks[i];
          m.age += dt;
          if (m.age >= m.life) {
            state.specks.splice(i, 1);
            continue;
          }
          const u = m.age / m.life;
          m.vx *= Math.pow(0.18, dt);
          m.vy += ch * 0.42 * dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          const a = (1 - u) * 0.88;
          const r = m.r * (1 - 0.45 * u);
          ctx.save();
          ctx.globalAlpha = Math.max(0, a);
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, Math.max(0.8, r), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Dizzy orbiting stars above cat's head (after impact)
        if (t > impactT + 0.12) {
          const starFade = Math.min(1, (t - impactT - 0.12) / 0.35);
          // Cat head sits around x: 35% of canvas (left side of pile), y: 50% of canvas
          const orbitCx = cw * 0.365;
          const orbitCy = ch * 0.505;
          const rx = cw * 0.082;
          const ry = ch * 0.020;
          const baseAng = (t - impactT) * 2.35;
          for (let i = 0; i < 3; i++) {
            const a = baseAng + (i * Math.PI * 2) / 3;
            const depth = 0.78 + 0.22 * Math.sin(a);
            const sxPos = orbitCx + Math.cos(a) * rx;
            const syPos = orbitCy + Math.sin(a) * ry + Math.cos(a) * ry * 0.28;
            const sr = cw * 0.0175 * depth;
            drawStar(sxPos, syPos, sr, sr * 0.48, a * 0.9, starFade * (0.68 + 0.32 * depth));
          }

          // Periodic rolling tear drops from cat's eyes
          if (t >= state.nextTearAt) {
            const side = state.tearSide % 2;
            state.tearSide++;
            state.nextTearAt = t + 1.05 + Math.random() * 0.65;
            state.tears.push({
              x: cw * (side === 0 ? 0.328 : 0.408),
              y: ch * 0.625,
              vx: cw * (side === 0 ? -0.018 : 0.018),
              vy: ch * 0.012,
              age: 0,
              life: 0.95,
              r: cw * 0.0095,
            });
          }
          for (let i = state.tears.length - 1; i >= 0; i--) {
            const tr = state.tears[i];
            tr.age += dt;
            if (tr.age >= tr.life) {
              state.tears.splice(i, 1);
              continue;
            }
            const u = tr.age / tr.life;
            tr.vy += ch * 0.11 * dt;
            tr.x += tr.vx * dt;
            tr.y += tr.vy * dt;
            const a = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
            ctx.save();
            ctx.globalAlpha = Math.max(0, a) * 0.9;
            ctx.translate(tr.x, tr.y);
            ctx.fillStyle = "#b8eeff";
            ctx.strokeStyle = "#4b95b8";
            ctx.lineWidth = Math.max(1, tr.r * 0.28);
            ctx.beginPath();
            ctx.moveTo(0, -tr.r * 1.45);
            ctx.bezierCurveTo(tr.r * 1.1, -tr.r * 0.2, tr.r * 1.05, tr.r * 1.1, 0, tr.r * 1.1);
            ctx.bezierCurveTo(-tr.r * 1.05, tr.r * 1.1, -tr.r * 1.1, -tr.r * 0.2, 0, -tr.r * 1.45);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }

        this._loseAnimRaf = requestAnimationFrame(step);
      };

      this._loseAnimRaf = requestAnimationFrame(step);
    }

    // ================= NEW COZY LEVEL FAILED SCREEN (1:1 Demo/image (4).png) =================
    openLoseDialog(levelNum, onRetry) {
      this._cleanupDialogLoops();
      AudioSvc.playSfx("LevelLose", 1.0);
      this.dlgBackdrop.classList.remove("peeking");

      this.dlgContent.innerHTML = `
        <div class="lose-new-stage" id="lose-new-stage">
          <img class="lose-title-img" src="art/new_ui/lose_title.png?v=2" alt="LEVEL FAILED" draggable="false" />
          <div class="lose-cat-wrap">
            <div class="lose-cat-shadow" id="lose-cat-shadow"></div>
            <img class="lose-cat-img" id="lose-cat-img" src="art/new_ui/lose_cat_clothes.png" alt="" draggable="false" />
            <canvas class="lose-vfx-canvas" id="lose-vfx-canvas"></canvas>
          </div>
          <div class="lose-subtitle tr-text">You lost a life</div>
          <button class="lose-retry-btn" data-act="retry" type="button">
            <img src="art/new_ui/btn_green.png?v=2" alt="" draggable="false" />
            <span class="tr-text">Try Again</span>
          </button>
        </div>
      `;
      this.dlgBackdrop.classList.add("visible");

      this._startLoseAnim(
        document.getElementById("lose-new-stage"),
        document.getElementById("lose-cat-img"),
        document.getElementById("lose-cat-shadow"),
        document.getElementById("lose-vfx-canvas")
      );

      let retryBusy = false;
      this.dlgContent.querySelectorAll("[data-act='retry']").forEach((b) => {
        b.addEventListener("click", () => {
          if (retryBusy) return;
          retryBusy = true;
          AudioSvc.playSfx("ButtonClick", 0.75);
          this._stopLoseAnim();
          if (onRetry) {
            onRetry();
          } else {
            this.closeModal();
          }
        });
      });
    }

    openMoreLivesDialog(lives, maxLives, refillCost, coins, onRefillCoins, onWatchAd) {
      const isFull = lives >= maxLives;
      this._openModal(
        `
        <div class="dialog-card">
          <div class="dialog-ribbon tr-text">More Lives</div>
          <button class="dialog-close-btn" data-act="close"></button>
          <div class="dialog-inner-box">
            <img class="dialog-sun" src="art/vfx/japanese_sun.png" alt="" />
            <div class="lose-heart-wrap">
              <img src="art/ui/home_heart.png" alt="" />
              <span class="tr-text" style="right:50%;transform:translate(50%,-50%)">${lives}</span>
            </div>
            <div class="dialog-inner-caption">${isFull ? "Your lives are full!" : `${lives}/${maxLives} Lives`}</div>
          </div>
          <div class="dialog-desc">${isFull ? "Ready to tidy more rooms!" : "Refill your lives to keep playing!"}</div>
          ${
            isFull
              ? `<button class="dlg-btn dlg-btn-green tr-text" data-act="close">Awesome</button>`
              : `
            <div class="dlg-btn-row">
              <button class="dlg-btn dlg-btn-green tr-text" data-act="refill">
                <span>Refill</span>
                <span class="btn-sub-cost"><span>${refillCost}</span><img src="art/ui/gameplay_coin_icon.png" alt="" /></span>
              </button>
              <button class="dlg-btn dlg-btn-blue btn-inline tr-text" data-act="ad">
                <img src="art/ui/watch_ad_icon.png" alt="" />
                <span>+1 Life</span>
              </button>
            </div>
          `
          }
        </div>
        `,
        coins,
        false
      );
      this.dlgContent.querySelectorAll("[data-act='close']").forEach((b) =>
        b.addEventListener("click", () => {
          AudioSvc.playSfx("ButtonClick", 0.7);
          this.closeModal();
        })
      );
      const refBtn = this.dlgContent.querySelector("[data-act='refill']");
      if (refBtn) refBtn.addEventListener("click", () => onRefillCoins && onRefillCoins());
      const adBtn = this.dlgContent.querySelector("[data-act='ad']");
      if (adBtn) adBtn.addEventListener("click", () => onWatchAd && onWatchAd());
    }

    openEditProfileDialog(currentName, currentAvatar, onSave) {
      let pickedAv = currentAvatar || "pigeon";
      this._openModal(
        `
        <div class="dialog-card">
          <div class="dialog-ribbon tr-text">Profile</div>
          <button class="dialog-close-btn" data-act="close"></button>
          <input id="prof-name-in" class="profile-name-input" maxlength="16" value="${(currentName || "Player").replace(/"/g, "")}" />
          <div class="dialog-inner-box">
            <div class="avatar-grid">
              ${AVATARS.map(
                (av) => `
                <button class="avatar-pick-btn ${av === pickedAv ? "selected" : ""}" data-av="${av}">
                  <img src="art/avatars/${av}.png" alt="" />
                </button>`
              ).join("")}
            </div>
          </div>
          <button class="dlg-btn dlg-btn-play tr-text" data-act="save">Save</button>
        </div>
        `,
        null,
        false
      );
      this.dlgContent.querySelectorAll("[data-av]").forEach((btn) => {
        btn.addEventListener("click", () => {
          AudioSvc.playSfx("UiToggle", 0.68);
          pickedAv = btn.getAttribute("data-av");
          this.dlgContent.querySelectorAll("[data-av]").forEach((b) => b.classList.toggle("selected", b === btn));
        });
      });
      this.dlgContent.querySelector("[data-act='close']").addEventListener("click", () => {
        AudioSvc.playSfx("UiClose", 0.70);
        this.closeModal();
      });
      this.dlgContent.querySelector("[data-act='save']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.8);
        const nm = (document.getElementById("prof-name-in").value || "").trim() || "Player";
        this.closeModal();
        if (onSave) onSave(nm, pickedAv);
      });
    }

    openHomeSettingsDialog(state, onEditProfile) {
      this._openModal(
        `
        <div class="dialog-card dialog-card--short">
          <div class="dialog-ribbon tr-text">Settings</div>
          <button class="dialog-close-btn" data-act="close"></button>
          <div class="dialog-inner-box">
            <div class="pause-toggles-row">
              <button class="toggle-circle-btn ${state.music ? "" : "off"}" data-tog="music" title="Music">
                <img class="tc-ic" src="art/dialogs/icon_music.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.sfx ? "" : "off"}" data-tog="sfx" title="Sound">
                <img class="tc-ic" src="art/dialogs/icon_sound.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.vib ? "" : "off"}" data-tog="vib" title="Vibration">
                <img class="tc-ic" src="art/dialogs/icon_vibration.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
              <button class="toggle-circle-btn ${state.hints ? "" : "off"}" data-tog="hints" title="Hints">
                <img class="tc-ic" src="art/dialogs/icon_hints.png" alt="" />
                <img class="tc-off" src="art/dialogs/red_line.png" alt="" />
              </button>
            </div>
          </div>
          <div class="dlg-btn-row">
            <button class="dlg-btn dlg-btn-blue tr-text" data-act="profile">Profile</button>
            <button class="dlg-btn dlg-btn-green tr-text" data-act="close">OK</button>
          </div>
        </div>
        `,
        null,
        false
      );
      this.dlgContent.querySelectorAll("[data-tog]").forEach((btn) => {
        btn.addEventListener("click", () => {
          AudioSvc.playSfx("UiToggle", 0.70);
          const k = btn.getAttribute("data-tog");
          const next = btn.classList.contains("off");
          btn.classList.toggle("off", !next);
          if (state.onToggle) state.onToggle(k, next);
        });
      });
      this.dlgContent.querySelectorAll("[data-act='close']").forEach((b) =>
        b.addEventListener("click", () => {
          AudioSvc.playSfx("UiClose", 0.70);
          this.closeModal();
        })
      );
      this.dlgContent.querySelector("[data-act='profile']").addEventListener("click", () => {
        AudioSvc.playSfx("ButtonClick", 0.7);
        this.closeModal();
        if (onEditProfile) onEditProfile();
      });
    }

    // ================= NEW COZY WIN SCREEN (1:1 Demo/image (3).png) =================
    openWinDialog(rewardCoins, difficulty, multiplier, currentCoins = 0, onClaimContinue = null, onClaimAd = null) {
      this._cleanupDialogLoops();
      this.winOverlay.classList.add("visible");
      this._startWinTruckAnim();
      AudioSvc.stopMusic();
      AudioSvc.playSfx("LevelEndRewardsScreenMain", 0.78);
      if (VFX.startWinConfetti) VFX.startWinConfetti();

      const coinAmtEl = document.getElementById("win-coin-amount");
      const winCoinBarEl = document.getElementById("win-coin-bar");
      const winTopCoinIconEl = document.getElementById("win-top-coin-icon");
      const winTopCoinValEl = document.getElementById("win-top-coin-val");
      const skillBoxEl = document.getElementById("win-skill-box");
      const skillLabelEl = document.getElementById("win-skill-label");
      const skillFillEl = document.getElementById("win-skill-fill");
      const skillTextEl = document.getElementById("win-skill-text");
      const skillIconEl = document.getElementById("win-skill-icon");
      const skillBurstEl = document.getElementById("win-skill-burst");
      const ptrEl = document.getElementById("win-roulette-ptr");
      const continueBtn = document.getElementById("win-continue-btn");
      const adBtn = document.getElementById("win-ad-btn");
      const adAmtEl = document.getElementById("win-ad-amount");

      const startCoins = Math.max(0, Number(currentCoins) || 0);
      if (winTopCoinValEl) winTopCoinValEl.textContent = String(startCoins);
      if (winCoinBarEl) {
        winCoinBarEl.classList.remove("bump");
        if (this.shell && this.shell.classList.contains("new-ui-theme")) {
          this._applyNineSlice(winCoinBarEl, "new_ui_coin_bar");
        }
      }

      const baseReward = Math.max(10, Number(rewardCoins) || 30);
      if (coinAmtEl) coinAmtEl.textContent = `+${baseReward}`;

      // Skill unlock progression sequentially at Level 2 -> 3 -> 4 with smooth fill + burst + icon transition
      const SKILLS = [
        { unlockLv: 2, name: "Magnifier", icon: "art/new_ui/booster_magnifier.png" },
        { unlockLv: 3, name: "Magic Hand", icon: "art/new_ui/booster_hand.png" },
        { unlockLv: 4, name: "Magic Wand", icon: "art/new_ui/booster_wand.png" },
      ];
      if (!this._winSkillToken) this._winSkillToken = {};
      Tween.killTarget(this._winSkillToken);

      const lv = Math.max(1, Number(this.shell.getAttribute("data-lv") || 1));
      const skillIdx = lv - 1; // Lv1 -> unlock skill 0 (Lv2), Lv2 -> skill 1 (Lv3), Lv3 -> skill 2 (Lv4)
      if (skillBoxEl) {
        if (skillIdx >= 0 && skillIdx < SKILLS.length) {
          const curSkill = SKILLS[skillIdx];
          const nextSkill = SKILLS[skillIdx + 1] || null;
          skillBoxEl.classList.remove("hidden");
          if (skillLabelEl) skillLabelEl.textContent = "New Skill";
          if (skillFillEl) skillFillEl.style.width = "0%";
          if (skillTextEl) skillTextEl.textContent = "0%";
          if (skillIconEl) {
            skillIconEl.classList.remove("pop-unlock", "swap-out", "swap-in");
            skillIconEl.src = curSkill.icon;
          }
          if (skillBurstEl) skillBurstEl.classList.remove("active");

          const sSeq = Tween.sequence(this._winSkillToken);
          sSeq.appendInterval(0.26);
          sSeq.append({
            duration: 0.92,
            ease: Tween.Ease.OutCubic,
            onUpdate: (v) => {
              const pct = Math.min(100, Math.round(v * 100));
              if (skillFillEl) skillFillEl.style.width = `${(v * 100).toFixed(1)}%`;
              if (skillTextEl) skillTextEl.textContent = `${pct}%`;
            },
            onComplete: () => {
              if (skillFillEl) skillFillEl.style.width = "100%";
              if (skillTextEl) skillTextEl.textContent = "100% — Unlocked!";
              if (skillBurstEl) {
                skillBurstEl.classList.remove("active");
                void skillBurstEl.offsetWidth;
                skillBurstEl.classList.add("active");
              }
              if (skillIconEl) {
                skillIconEl.classList.remove("pop-unlock");
                void skillIconEl.offsetWidth;
                skillIconEl.classList.add("pop-unlock");
              }
              if (window.AudioSvc) AudioSvc.playSfx("RewardClaim", 0.55, 1.18);
              if (window.VFX && skillIconEl) {
                const pos = this.toLocalPos(skillIconEl);
                VFX.playEnterStars(pos.x, pos.y, 7, 0.95, true);
              }
            },
          });

          if (nextSkill) {
            sSeq.appendInterval(0.95);
            sSeq.appendCallback(() => {
              if (!this.winOverlay.classList.contains("visible")) return;
              if (skillIconEl) {
                skillIconEl.classList.remove("pop-unlock", "swap-in");
                skillIconEl.classList.add("swap-out");
              }
            });
            sSeq.appendInterval(0.22);
            sSeq.appendCallback(() => {
              if (!this.winOverlay.classList.contains("visible")) return;
              if (skillIconEl) {
                skillIconEl.src = nextSkill.icon;
                skillIconEl.classList.remove("swap-out");
                void skillIconEl.offsetWidth;
                skillIconEl.classList.add("swap-in");
              }
              if (skillFillEl) {
                skillFillEl.style.transition = "width 0.35s ease";
                skillFillEl.style.width = "0%";
                setTimeout(() => {
                  if (skillFillEl) skillFillEl.style.transition = "";
                }, 380);
              }
              if (skillTextEl) skillTextEl.textContent = `Next: Level ${nextSkill.unlockLv}`;
            });
          }
        } else {
          skillBoxEl.classList.add("hidden");
        }
      }

      const zones = [2, 3, 5, 3, 2];
      let curMult = 5;
      let rouletteAlive = true;
      let rouletteT = 0;
      let lastTs = performance.now();

      const stepRoulette = (now) => {
        if (!rouletteAlive || !this.winOverlay.classList.contains("visible")) return;
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;
        rouletteT += dt * 2.15;
        const u = 0.5 + 0.42 * Math.sin(rouletteT);
        const zoneIdx = Math.max(0, Math.min(4, Math.floor(u * 5)));
        curMult = zones[zoneIdx];
        if (ptrEl) ptrEl.style.left = `${(u * 100).toFixed(1)}%`;
        if (adAmtEl) adAmtEl.textContent = String(baseReward * curMult);
        this._winRouletteRaf = requestAnimationFrame(stepRoulette);
      };
      if (this._winRouletteRaf) cancelAnimationFrame(this._winRouletteRaf);
      this._winRouletteRaf = requestAnimationFrame(stepRoulette);

      let claimed = false;
      const finishClaim = (totalCoins, isAd) => {
        if (claimed) return;
        claimed = true;
        rouletteAlive = false;
        if (this._winRouletteRaf) cancelAnimationFrame(this._winRouletteRaf);
        AudioSvc.playSfx("ButtonClick", 0.8);
        AudioSvc.playSfx("RewardClaim", 0.85);

        const proceedNext = () => {
          if (isAd && onClaimAd) {
            onClaimAd(totalCoins, curMult);
          } else if (onClaimContinue) {
            onClaimContinue(totalCoins);
          } else {
            this.closeWinOverlay();
          }
        };

        let coinsDone = false;
        let truckDone = false;
        let proceeded = false;
        const tryProceed = () => {
          if (proceeded || !coinsDone || !truckDone) return;
          proceeded = true;
          proceedNext();
        };

        this._driveWinTruckOut(() => {
          truckDone = true;
          tryProceed();
        });

        const srcEl = isAd ? adBtn : continueBtn;
        const dstEl = winTopCoinIconEl || winCoinBarEl;
        if (window.VFX && VFX.playCoinCollect && srcEl && dstEl) {
          const sp = this.toLocalPos(srcEl);
          const tp = this.toLocalPos(dstEl);
          const endCoins = startCoins + totalCoins;
          const coinCount = isAd ? 14 : 9;
          let bumpTimer = null;
          VFX.playCoinCollect(
            sp.x,
            sp.y,
            tp.x,
            tp.y,
            coinCount,
            (arrived, total) => {
              const cur = Math.round(Tween.lerp(startCoins, endCoins, arrived / total));
              if (winTopCoinValEl) winTopCoinValEl.textContent = String(cur);
              if (winCoinBarEl) {
                winCoinBarEl.classList.add("bump");
                clearTimeout(bumpTimer);
                bumpTimer = setTimeout(() => winCoinBarEl.classList.remove("bump"), 110);
              }
            },
            () => {
              if (winTopCoinValEl) winTopCoinValEl.textContent = String(endCoins);
              Tween.delayedCall(0.18, () => {
                coinsDone = true;
                tryProceed();
              });
            }
          );
        } else {
          if (winTopCoinValEl) winTopCoinValEl.textContent = String(startCoins + totalCoins);
          Tween.delayedCall(0.18, () => {
            coinsDone = true;
            tryProceed();
          });
        }
      };

      if (continueBtn) continueBtn.onclick = () => finishClaim(baseReward, false);
      if (adBtn) adBtn.onclick = () => finishClaim(baseReward * curMult, true);
    }
  }

  window.UI = new GameUI();
})();
