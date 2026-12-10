// DemoLV1 — 4 Interactive Scenario Variants (v1, v2, v3, v4)
// v1: Find clothes inside glass cabinets (2 transparent cabinets, clear blocking items first)
// v2: One-way interactions (Sleeping mascot cat jumps away permanently + Window opens permanently)
// v3: Key & Safe (Find key in cabinet -> fly-up & fly-to-safe animation -> unlock)
// v4: Light/Dark State (Items hidden in darkness, turn on desk lamp to reveal & collect)
(function () {
  "use strict";

  const VARIANT_META = {
    1: {
      id: 1,
      short: "v1",
      label: "Glass Cabinet",
      title: "v1: Find Clothes in Glass Cabinets",
      hint: "Clear items in front of the cabinet, then tap to open it",
    },
    2: {
      id: 2,
      short: "v2",
      label: "Cat & Window",
      title: "v2: One-Way Interactions",
      hint: "Tap the sleeping cat to shoo it away & tap the window to open permanently",
    },
    3: {
      id: 3,
      short: "v3",
      label: "Key & Safe",
      title: "v3: Find Key to Unlock Safe",
      hint: "Open the left desk cabinet to find the golden key and unlock the safe",
    },
    4: {
      id: 4,
      short: "v4",
      label: "Light & Dark",
      title: "v4: Light / Dark State",
      hint: "Tap the desk lamp to turn on the light and reveal hidden items",
    },
  };

  const CUSTOM_ASSETS = [
    "art/demo_variants/cat_sleep.png",
    "art/demo_variants/cat_pounce.png",
    "art/demo_variants/golden_key.png",
    "art/demo_variants/desk_lamp.png",
  ];

  // Isometric furniture quads in study.png room coordinates (origin center, Y up)
  const RIGHT_CABINET_QUAD = [
    { x: 304, y: -152 },
    { x: 556, y: -296 },
    { x: 556, y: -545 },
    { x: 304, y: -400 },
  ];

  const LEFT_DESK_CABINET_QUAD = [
    { x: -380, y: -372 },
    { x: -226, y: -285 },
    { x: -226, y: -518 },
    { x: -380, y: -605 },
  ];

  const WINDOW_QUAD = [
    { x: 222, y: 392 },
    { x: 356, y: 468 },
    { x: 504, y: 240 },
    { x: 504, y: -26 },
    { x: 222, y: 136 },
  ];

  function clamp01(t) {
    return t < 0 ? 0 : t > 1 ? 1 : t;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function outCubic(t) {
    const u = 1 - clamp01(t);
    return 1 - u * u * u;
  }

  function outBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const u = clamp01(t) - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  function pointInPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y;
      const xj = pts[j].x, yj = pts[j].y;
      const inter = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
      if (inter) inside = !inside;
    }
    return inside;
  }

  function polyCenter(pts) {
    let sx = 0, sy = 0;
    for (let i = 0; i < pts.length; i++) {
      sx += pts[i].x;
      sy += pts[i].y;
    }
    return { x: sx / pts.length, y: sy / pts.length };
  }

  function roomPtToScreen(p, cx, cy, s) {
    return { x: cx + p.x * s, y: cy - p.y * s };
  }

  function traceQuad(ctx, pts, cx, cy, s) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const sp = roomPtToScreen(pts[i], cx, cy, s);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
  }

  function detectInitialVariant() {
    try {
      const params = new URLSearchParams(window.location.search || "");
      const vParam = params.get("v") || params.get("variant");
      if (vParam !== null) {
        const n = parseInt(vParam, 10);
        if (n === 0) return 0; // original mode
        if (n >= 1 && n <= 4) return n;
      }
      const h = (window.location.hash || "").toLowerCase();
      if (h === "#home" || h === "#orig" || h === "#v0") return 0;
      const hm = h.match(/v([1-4])/);
      if (hm) return parseInt(hm[1], 10);
      if (h.match(/lv([2-8])/)) return 0;
    } catch (_) {}
    // Default to v1 so GitHub Pages opens directly into DemoLV1 TestDemo with 4-variant switcher
    return 1;
  }

  class DemoVariantsController {
    constructor() {
      this.variant = detectInitialVariant();
      this.active = false;
      this.game = null;
      this.images = {};
      this.clock = 0;
      this.particles = [];
      this.floatBadges = [];
      this.barEl = null;
      this.bannerEl = null;

      // State per variant
      this.v1 = null;
      this.v2 = null;
      this.v3 = null;
      this.v4 = null;

      this._preloadCustomImages();
      this._injectStylesAndUI();
    }

    isEnabledForLevel(lv) {
      return this.variant >= 1 && this.variant <= 4 && lv === 1;
    }

    getVariant() {
      return this.variant;
    }

    getAssetPaths() {
      return CUSTOM_ASSETS.slice();
    }

    _preloadCustomImages() {
      for (let i = 0; i < CUSTOM_ASSETS.length; i++) {
        const src = CUSTOM_ASSETS[i];
        const im = new Image();
        im.onload = () => { this.images[src] = im; };
        im.src = src;
      }
    }

    _getImg(src) {
      if (this.images[src] && this.images[src].complete && this.images[src].naturalWidth > 0) {
        return this.images[src];
      }
      if (this.game && this.game.images && this.game.images[src]) {
        return this.game.images[src];
      }
      return null;
    }

    _injectStylesAndUI() {
      const mount = () => {
        if (document.getElementById("demo-variant-bar")) return;
        const shell = document.getElementById("game-shell") || document.body;

        const style = document.createElement("style");
        style.id = "demo-variant-styles";
        style.textContent = `
          #demo-variant-bar {
            position: absolute;
            left: 50%;
            bottom: 8px;
            transform: translateX(-50%);
            z-index: 95;
            display: none;
            align-items: center;
            gap: 4px;
            padding: 5px 6px;
            border-radius: 18px;
            background: rgba(255, 250, 242, 0.94);
            border: 2px solid #C89F7B;
            box-shadow: 0 5px 16px rgba(90, 56, 30, 0.22), inset 0 1px 0 #FFFFFF;
            max-width: calc(100% - 14px);
            font-family: "Baloo 2", "Nunito", system-ui, sans-serif;
            pointer-events: auto;
          }
          #demo-variant-bar.visible { display: flex; }
          .dv-btn {
            border: 1.5px solid #DEC1A5;
            background: #FFF6EA;
            color: #6E4730;
            border-radius: 12px;
            padding: 4px 7px;
            font-size: 11px;
            font-weight: 800;
            line-height: 1.15;
            cursor: pointer;
            white-space: nowrap;
            transition: transform 0.12s ease, background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
          }
          .dv-btn:active { transform: scale(0.94); }
          .dv-btn.active {
            background: linear-gradient(180deg, #FFAC6B 0%, #F0864B 100%);
            color: #FFFFFF;
            border-color: #C7612B;
            box-shadow: 0 2px 6px rgba(208, 102, 42, 0.32);
          }
          .dv-reset {
            border: 1.5px solid #D9C3AE;
            background: #F7ECE0;
            color: #7A5238;
            border-radius: 11px;
            width: 26px;
            height: 26px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 14px;
            font-weight: 900;
            cursor: pointer;
            flex-shrink: 0;
          }
          .dv-reset:active { transform: scale(0.9); }
          #demo-variant-banner {
            position: absolute;
            left: 50%;
            top: 212px;
            transform: translateX(-50%);
            z-index: 62;
            display: none;
            align-items: center;
            gap: 6px;
            padding: 4px 12px;
            border-radius: 999px;
            background: rgba(255, 250, 240, 0.92);
            border: 1.5px solid #D3A985;
            box-shadow: 0 3px 10px rgba(84, 52, 28, 0.16);
            color: #6B432B;
            font-family: "Baloo 2", "Nunito", system-ui, sans-serif;
            font-size: 11.5px;
            font-weight: 800;
            white-space: nowrap;
            max-width: calc(100% - 24px);
            overflow: hidden;
            text-overflow: ellipsis;
            pointer-events: none;
            transition: opacity 0.25s ease;
          }
          #demo-variant-banner.visible { display: flex; }
          #demo-variant-banner .dv-pill-tag {
            background: #F0864B;
            color: #fff;
            border-radius: 999px;
            padding: 1px 7px;
            font-size: 10.5px;
            font-weight: 900;
          }
        `;
        document.head.appendChild(style);

        const bar = document.createElement("div");
        bar.id = "demo-variant-bar";
        [1, 2, 3, 4].forEach((vid) => {
          const m = VARIANT_META[vid];
          const b = document.createElement("button");
          b.type = "button";
          b.className = "dv-btn";
          b.dataset.vid = String(vid);
          b.textContent = `${m.short} ${m.label}`;
          b.addEventListener("click", (e) => {
            e.stopPropagation();
            this.switchVariant(vid);
          });
          bar.appendChild(b);
        });

        const rst = document.createElement("button");
        rst.type = "button";
        rst.className = "dv-reset";
        rst.title = "Restart this version";
        rst.textContent = "↺";
        rst.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.game) this.game.startLevel(1, { resume: false });
        });
        bar.appendChild(rst);

        const banner = document.createElement("div");
        banner.id = "demo-variant-banner";
        banner.innerHTML = `<span class="dv-pill-tag">v1</span><span class="dv-pill-text"></span>`;

        shell.appendChild(bar);
        shell.appendChild(banner);
        this.barEl = bar;
        this.bannerEl = banner;
        this._syncBarUI();

        // In TestDemo variant mode, collapse the dev cheat panel by default so testers see the clean game
        if (this.variant >= 1) {
          const hideCheat = () => {
            const cp = document.getElementById("cheat-panel");
            const fab = document.getElementById("cheat-toggle-fab");
            if (cp) cp.classList.add("collapsed");
            if (fab) fab.style.display = "none";
          };
          hideCheat();
          setTimeout(hideCheat, 120);
          setTimeout(hideCheat, 600);
        }
      };

      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", mount);
      } else {
        mount();
      }
    }

    _syncBarUI() {
      if (!this.barEl) return;
      const show = this.variant >= 1 && this.variant <= 4;
      this.barEl.classList.toggle("visible", show);
      const btns = this.barEl.querySelectorAll(".dv-btn");
      btns.forEach((b) => {
        b.classList.toggle("active", parseInt(b.dataset.vid, 10) === this.variant);
      });
      if (this.bannerEl) {
        this.bannerEl.classList.toggle("visible", show && this.active);
        if (show) {
          const m = VARIANT_META[this.variant];
          const tag = this.bannerEl.querySelector(".dv-pill-tag");
          const txt = this.bannerEl.querySelector(".dv-pill-text");
          if (tag) tag.textContent = m.short.toUpperCase();
          if (txt) txt.textContent = m.hint;
        }
      }
    }

    switchVariant(vid) {
      if (vid < 1 || vid > 4) return;
      this.variant = vid;
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("v", String(vid));
        window.history.replaceState(null, "", url.toString());
      } catch (_) {}
      this._syncBarUI();
      if (this.game) {
        if (window.AudioSvc) AudioSvc.playSfx("ButtonClick", 0.65, 1.04);
        this.game.startLevel(1, { resume: false });
      }
    }

    // Return a modified deep clone of Level 1 data tailored to the active variant
    modifyLevelData(lv, rawData) {
      if (!this.isEnabledForLevel(lv) || !rawData) return rawData;
      const data = JSON.parse(JSON.stringify(rawData));
      const byId = {};
      (data.Items || []).forEach((it) => { byId[it.Id] = it; });

      if (this.variant === 1) {
        // Put Clothes (103) in the very first active basket so player immediately hunts clothes!
        data.Orders = [
          { Type: 103, Count: 4 },
          { Type: 100, Count: 5 },
          { Type: 104, Count: 6 },
          { Type: 102, Count: 6 },
          { Type: 101, Count: 5 },
        ];
        // Tuck folded clothes inside the 2 glass cabinets
        if (byId["103-n3"]) {
          byId["103-n3"].X = 422;
          byId["103-n3"].Y = -275;
          byId["103-n3"].ScaleX = -1.16;
          byId["103-n3"].ScaleY = 1.16;
        }
        if (byId["103-n4"]) {
          byId["103-n4"].X = 418;
          byId["103-n4"].Y = -412;
          byId["103-n4"].ScaleX = -1.08;
          byId["103-n4"].ScaleY = 1.08;
        }
        if (byId["103-n1"]) {
          byId["103-n1"].X = -302;
          byId["103-n1"].Y = -448;
          byId["103-n1"].ScaleX = -0.82;
          byId["103-n1"].ScaleY = 0.82;
        }
        // Place blocking clutter items right in front of the 2 glass cabinet doors
        if (byId["104-n6"]) {
          byId["104-n6"].X = 368;
          byId["104-n6"].Y = -428;
        }
        if (byId["101-n2"]) {
          byId["101-n2"].X = 434;
          byId["101-n2"].Y = -476;
        }
        if (byId["102-n3"]) {
          byId["102-n3"].X = -296;
          byId["102-n3"].Y = -550;
        }
      } else if (this.variant === 2) {
        // Ensure items under cat (102-n5, 104-n4) sit neatly under the sleeping cat on the rug
        if (byId["102-n5"]) { byId["102-n5"].X = -152; byId["102-n5"].Y = -628; }
        if (byId["104-n4"]) { byId["104-n4"].X = -114; byId["104-n4"].Y = -618; }
        // Window items sit cleanly on windowsill
        if (byId["104-n1"]) { byId["104-n1"].X = 248; byId["104-n1"].Y = 136; }
        if (byId["100-n3"]) { byId["100-n3"].X = 344; byId["100-n3"].Y = 76; }
      } else if (this.variant === 3) {
        data.Orders = [
          { Type: 103, Count: 4 },
          { Type: 100, Count: 5 },
          { Type: 104, Count: 6 },
          { Type: 102, Count: 6 },
          { Type: 101, Count: 5 },
        ];
        // Place 2 clothes items inside the locked right safe
        if (byId["103-n3"]) {
          byId["103-n3"].X = 420;
          byId["103-n3"].Y = -280;
          byId["103-n3"].ScaleX = -1.16;
          byId["103-n3"].ScaleY = 1.16;
        }
        if (byId["103-n4"]) {
          byId["103-n4"].X = 418;
          byId["103-n4"].Y = -412;
          byId["103-n4"].ScaleX = -1.08;
          byId["103-n4"].ScaleY = 1.08;
        }
      } else if (this.variant === 4) {
        data.Orders = [
          { Type: 103, Count: 4 },
          { Type: 100, Count: 5 },
          { Type: 104, Count: 6 },
          { Type: 102, Count: 6 },
          { Type: 101, Count: 5 },
        ];
      }

      return data;
    }

    init(game) {
      this.game = game;
      this.clock = 0;
      this.particles = [];
      this.floatBadges = [];
      this.v1 = null;
      this.v2 = null;
      this.v3 = null;
      this.v4 = null;

      this.active = this.isEnabledForLevel(game.currentLevel);
      this._syncBarUI();
      if (!this.active) return;

      if (this.variant === 1) {
        this.v1 = {
          cabinets: [
            {
              id: "right_glass",
              quad: RIGHT_CABINET_QUAD,
              hingeSide: "right",
              insideIds: new Set(["103-n3", "103-n4"]),
              blockerIds: ["104-n6", "101-n2"],
              open: false,
              openT: 0,
              shakeT: 0,
              label: "Right Glass Cabinet",
            },
            {
              id: "left_glass",
              quad: LEFT_DESK_CABINET_QUAD,
              hingeSide: "left",
              insideIds: new Set(["103-n1"]),
              blockerIds: ["102-n3"],
              open: false,
              openT: 0,
              shakeT: 0,
              label: "Desk Cabinet",
            },
          ],
        };
      } else if (this.variant === 2) {
        this.v2 = {
          cat: {
            state: "sleeping", // sleeping -> jumping -> gone
            rx: -136,
            ry: -620,
            startRx: -136,
            startRy: -620,
            jumpT: 0,
            hiddenIds: new Set(["102-n5", "104-n4"]),
            zzzTimer: 0,
          },
          win: {
            state: "closed", // closed -> opening -> open
            openT: 0,
            hiddenIds: new Set(["104-n1", "100-n3"]),
          },
        };
      } else if (this.variant === 3) {
        this.v3 = {
          drawer: {
            quad: LEFT_DESK_CABINET_QUAD,
            open: false,
            openT: 0,
          },
          key: {
            state: "in_drawer", // in_drawer -> pop -> fly -> unlock -> done
            t: 0,
            rx: -302,
            ry: -446,
            scale: 1,
            rotDeg: 0,
            alpha: 1,
          },
          safe: {
            quad: RIGHT_CABINET_QUAD,
            unlocked: false,
            openT: 0,
            shakeT: 0,
            padlockPopT: 0,
            insideIds: new Set(["103-n3", "103-n4"]),
          },
        };
      } else if (this.variant === 4) {
        this.v4 = {
          lightOn: false,
          lightBlend: 0,
          lampRx: 146,
          lampRy: -78,
          lampPulseT: 0,
          lampBounceT: 0,
          hiddenIds: new Set(["103-n1", "103-n2", "103-n3", "103-n4", "102-n5", "104-n4"]),
        };
      }
    }

    _isItemCollected(id) {
      if (!this.game || !this.game.roomItems) return true;
      for (let i = 0; i < this.game.roomItems.length; i++) {
        const it = this.game.roomItems[i];
        if (it && it.data.Id === id) return !!it.collected;
      }
      return true;
    }

    _getItemById(id) {
      if (!this.game || !this.game.roomItems) return null;
      for (let i = 0; i < this.game.roomItems.length; i++) {
        const it = this.game.roomItems[i];
        if (it && it.data.Id === id) return it;
      }
      return null;
    }

    _popRevealItems(idSet) {
      idSet.forEach((id) => {
        const it = this._getItemById(id);
        if (!it || it.collected) return;
        it.animScaleX = 0.2;
        it.animScaleY = 0.2;
        if (window.Tween) {
          Tween.killTarget(it.animToken);
          Tween.to({
            target: it.animToken,
            duration: 0.36,
            ease: Tween.Ease.OutBack,
            onUpdate: (v) => {
              it.animScaleX = lerp(0.2, 1, v);
              it.animScaleY = lerp(0.2, 1, v);
            },
            onComplete: () => {
              it.animScaleX = 1;
              it.animScaleY = 1;
            },
          });
        } else {
          it.animScaleX = 1;
          it.animScaleY = 1;
        }
        this._spawnSparkles(it.data.X, it.data.Y, 8, "#FFE27A");
      });
    }

    // Whether item is rendered behind a cabinet door layer
    isItemInsideContainer(item) {
      if (!this.active || !item) return false;
      const id = item.data.Id;
      if (this.variant === 1 && this.v1) {
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          if (this.v1.cabinets[i].insideIds.has(id)) return true;
        }
      }
      if (this.variant === 3 && this.v3) {
        if (this.v3.safe.insideIds.has(id)) return true;
      }
      return false;
    }

    // Visual alpha override for item (0 = completely hidden, <1 = visible through glass)
    getItemAlpha(item) {
      if (!this.active || !item) return 1;
      const id = item.data.Id;
      if (this.variant === 1 && this.v1) {
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          const cab = this.v1.cabinets[i];
          if (cab.insideIds.has(id)) {
            return cab.open ? 1 : 0.92; // Clearly visible behind translucent frosted glass
          }
        }
      } else if (this.variant === 2 && this.v2) {
        if (this.v2.cat.hiddenIds.has(id) && this.v2.cat.state === "sleeping") {
          return 0; // Fully tucked underneath the sleeping cat
        }
        if (this.v2.win.hiddenIds.has(id) && this.v2.win.state === "closed") {
          return 0; // Appears once window opens permanently
        }
      } else if (this.variant === 3 && this.v3) {
        if (this.v3.safe.insideIds.has(id) && !this.v3.safe.unlocked) {
          return 0; // Hidden inside locked safe
        }
      } else if (this.variant === 4 && this.v4) {
        if (this.v4.hiddenIds.has(id)) {
          return clamp01(this.v4.lightBlend);
        }
      }
      return 1;
    }

    // Block picking item if container/cat/window/safe/darkness prevents access
    isItemBlocked(item) {
      if (!this.active || !item) return false;
      const id = item.data.Id;
      if (this.variant === 1 && this.v1) {
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          const cab = this.v1.cabinets[i];
          if (cab.insideIds.has(id) && !cab.open) return true;
        }
      } else if (this.variant === 2 && this.v2) {
        if (this.v2.cat.hiddenIds.has(id) && this.v2.cat.state === "sleeping") return true;
        if (this.v2.win.hiddenIds.has(id) && this.v2.win.state === "closed") return true;
      } else if (this.variant === 3 && this.v3) {
        if (this.v3.safe.insideIds.has(id) && !this.v3.safe.unlocked) return true;
      } else if (this.variant === 4 && this.v4) {
        if (this.v4.hiddenIds.has(id) && !this.v4.lightOn) return true;
      }
      return false;
    }

    _cabinetHasFrontBlockers(cab) {
      for (let i = 0; i < cab.blockerIds.length; i++) {
        if (!this._isItemCollected(cab.blockerIds[i])) return true;
      }
      return false;
    }

    // Intercept room taps before/alongside regular item picking
    // Returns true if the variant consumed the tap
    handleRoomTap(game, rx, ry, sx, sy) {
      if (!this.active) return false;

      if (this.variant === 1 && this.v1) {
        // First: if player tapped directly on a blocking outside item, let normal item pickup handle it!
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          const cab = this.v1.cabinets[i];
          if (cab.open) continue;
          for (let b = 0; b < cab.blockerIds.length; b++) {
            const bit = this._getItemById(cab.blockerIds[b]);
            if (bit && !bit.collected && game._hitTestItem(bit, rx, ry, false)) {
              return false; // Let game.js collect the front blocker item!
            }
          }
          if (pointInPoly(rx, ry, cab.quad)) {
            if (this._cabinetHasFrontBlockers(cab)) {
              // Blocked by clutter in front -> cannot open!
              cab.shakeT = 0.42;
              if (window.AudioSvc) AudioSvc.playSfx("Deny", 0.75);
              if (window.VFX) VFX.playBlockedCross(sx, sy);
              if (window.UI) UI.showToast("Clear items in front of the cabinet first!");
              return true;
            }
            // Unblocked -> open glass cabinet!
            cab.open = true;
            if (window.AudioSvc) AudioSvc.playSfx("Collect", 0.72, 1.15);
            const c = polyCenter(cab.quad);
            this._spawnSparkles(c.x, c.y, 14, "#BCEEFF");
            this._spawnBadge(c.x, c.y + 60, "Cabinet opened!", "#4FA3D1");
            return true;
          }
        }
        return false;
      }

      if (this.variant === 2 && this.v2) {
        // 1. Sleeping cat tap -> jumps away permanently!
        const cat = this.v2.cat;
        if (cat.state === "sleeping") {
          const dx = rx - cat.rx;
          const dy = ry - cat.ry;
          if (Math.hypot(dx / 155, dy / 115) <= 1.0) {
            cat.state = "jumping";
            cat.jumpT = 0;
            if (window.AudioSvc) AudioSvc.playSfx("ItemComplete", 0.78, 1.24);
            this._spawnSparkles(cat.rx, cat.ry, 14, "#FFD285");
            this._spawnBadge(cat.rx, cat.ry + 90, "Meow! 🐾", "#E8844A");
            this._popRevealItems(cat.hiddenIds);
            return true;
          }
        }

        // 2. Closed window tap -> opens permanently and reveals windowsill items!
        const win = this.v2.win;
        if (win.state === "closed" && pointInPoly(rx, ry, WINDOW_QUAD)) {
          win.state = "opening";
          win.openT = 0;
          if (window.AudioSvc) AudioSvc.playSfx("Collect", 0.8, 1.18);
          this._spawnSparkles(355, 190, 18, "#FFF2A6");
          this._spawnBadge(355, 250, "Window opened!", "#5BA8D6");
          this._popRevealItems(win.hiddenIds);
          return true;
        }
        return false;
      }

      if (this.variant === 3 && this.v3) {
        const dr = this.v3.drawer;
        const key = this.v3.key;
        const safe = this.v3.safe;

        // 1. Tap golden key inside opened drawer -> start Discovery Pop + Fly + Unlock sequence!
        if (dr.open && key.state === "in_drawer") {
          if (Math.hypot(rx - key.rx, ry - key.ry) <= 95 || pointInPoly(rx, ry, dr.quad)) {
            key.state = "pop";
            key.t = 0;
            if (window.AudioSvc) AudioSvc.playSfx("ItemComplete", 0.85, 1.15);
            this._spawnSparkles(key.rx, key.ry, 16, "#FFE066");
            this._spawnBadge(key.rx + 20, key.ry + 95, "Key found!", "#D99526");
            return true;
          }
        }

        // 2. Tap closed left desk drawer -> open drawer to reveal golden key!
        if (!dr.open && pointInPoly(rx, ry, dr.quad)) {
          dr.open = true;
          if (window.AudioSvc) AudioSvc.playSfx("Collect", 0.72, 1.12);
          const c = polyCenter(dr.quad);
          this._spawnSparkles(c.x, c.y, 12, "#FFE38C");
          return true;
        }

        // 3. Tap locked right safe before unlocked -> rattle & hint
        if (!safe.unlocked && pointInPoly(rx, ry, safe.quad)) {
          safe.shakeT = 0.45;
          if (window.AudioSvc) AudioSvc.playSfx("Deny", 0.78);
          if (window.VFX) VFX.playBlockedCross(sx, sy);
          const c = polyCenter(safe.quad);
          this._spawnBadge(c.x, c.y + 85, "Key required!", "#E06D7A");
          if (window.UI) UI.showToast("Cabinet is locked! Find the key in the left desk cabinet");
          return true;
        }
        return false;
      }

      if (this.variant === 4 && this.v4) {
        const v4 = this.v4;
        // 1. Tap Desk Lamp -> toggle light state ON / OFF!
        if (Math.hypot((rx - v4.lampRx) / 88, (ry - v4.lampRy) / 115) <= 1.0) {
          v4.lightOn = !v4.lightOn;
          v4.lampBounceT = 0.34;
          if (window.AudioSvc) AudioSvc.playSfx("ButtonClick", 0.85, v4.lightOn ? 1.2 : 0.88);
          if (v4.lightOn) {
            this._spawnSparkles(v4.lampRx, v4.lampRy + 35, 18, "#FFE680");
            this._spawnBadge(v4.lampRx, v4.lampRy + 115, "Light on!", "#E5A124");
            v4.hiddenIds.forEach((id) => {
              const it = this._getItemById(id);
              if (it && !it.collected) {
                this._spawnSparkles(it.data.X, it.data.Y, 6, "#FFF0A8");
              }
            });
          } else {
            this._spawnBadge(v4.lampRx, v4.lampRy + 115, "Light off", "#6F7AA8");
          }
          return true;
        }

        // 2. If light is OFF and player taps where a dark-hidden item sits -> pulse lamp & toast
        if (!v4.lightOn) {
          for (const id of v4.hiddenIds) {
            const it = this._getItemById(id);
            if (it && !it.collected && game._hitTestItem(it, rx, ry, false)) {
              v4.lampPulseT = 0.9;
              if (window.AudioSvc) AudioSvc.playSfx("Deny", 0.65);
              if (window.UI) UI.showToast("Too dark to see! Tap the desk lamp to turn on the light");
              return true;
            }
          }
        }
        return false;
      }

      return false;
    }

    _spawnSparkles(rx, ry, count, color) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const spd = 70 + Math.random() * 140;
        this.particles.push({
          rx,
          ry,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd + 35,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          size: 8 + Math.random() * 10,
          color,
          kind: "star",
        });
      }
    }

    _spawnBadge(rx, ry, text, color) {
      this.floatBadges.push({
        rx,
        ry,
        text,
        color,
        life: 0,
        maxLife: 1.25,
      });
    }

    update(game, dt) {
      if (!this.active) return;
      this.clock += dt;

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.rx += p.vx * dt;
        p.ry += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }

      // Update floating badges
      for (let i = this.floatBadges.length - 1; i >= 0; i--) {
        const b = this.floatBadges[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          this.floatBadges.splice(i, 1);
        }
      }

      if (this.variant === 1 && this.v1) {
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          const cab = this.v1.cabinets[i];
          if (cab.open && cab.openT < 1) {
            cab.openT = Math.min(1, cab.openT + dt / 0.42);
          }
          if (cab.shakeT > 0) cab.shakeT = Math.max(0, cab.shakeT - dt);
        }
      } else if (this.variant === 2 && this.v2) {
        const cat = this.v2.cat;
        if (cat.state === "sleeping") {
          cat.zzzTimer += dt;
          if (cat.zzzTimer >= 1.05) {
            cat.zzzTimer = 0;
            this.particles.push({
              rx: cat.rx + 42,
              ry: cat.ry + 55,
              vx: 24 + Math.random() * 14,
              vy: 48 + Math.random() * 14,
              life: 0,
              maxLife: 1.35,
              size: 16,
              color: "#9A8CC4",
              kind: "zzz",
            });
          }
        } else if (cat.state === "jumping") {
          cat.jumpT += dt / 0.72;
          const u = clamp01(cat.jumpT);
          cat.rx = lerp(cat.startRx, 760, u);
          cat.ry = lerp(cat.startRy, -140, u) + 4 * 260 * u * (1 - u);
          if (Math.random() < 0.35) {
            this.particles.push({
              rx: cat.rx - 30,
              ry: cat.ry - 18,
              vx: -30,
              vy: -10,
              life: 0,
              maxLife: 0.4,
              size: 10,
              color: "#FFE5B8",
              kind: "star",
            });
          }
          if (cat.jumpT >= 1) {
            cat.state = "gone";
          }
        }

        const win = this.v2.win;
        if (win.state === "opening") {
          win.openT = Math.min(1, win.openT + dt / 0.48);
          if (win.openT >= 1) win.state = "open";
        }
      } else if (this.variant === 3 && this.v3) {
        const dr = this.v3.drawer;
        const key = this.v3.key;
        const safe = this.v3.safe;

        if (dr.open && dr.openT < 1) {
          dr.openT = Math.min(1, dr.openT + dt / 0.4);
        }
        if (safe.shakeT > 0) safe.shakeT = Math.max(0, safe.shakeT - dt);
        if (safe.unlocked && safe.openT < 1) {
          safe.openT = Math.min(1, safe.openT + dt / 0.45);
        }
        if (safe.padlockPopT > 0 && safe.padlockPopT < 1) {
          safe.padlockPopT = Math.min(1, safe.padlockPopT + dt / 0.55);
        }

        const lockPos = polyCenter(safe.quad);
        if (key.state === "pop") {
          key.t += dt / 0.55;
          const u = outBack(clamp01(key.t));
          key.rx = lerp(-302, -160, clamp01(key.t));
          key.ry = lerp(-446, -210, u);
          key.scale = lerp(1.0, 1.55, u);
          key.rotDeg = lerp(0, -18, clamp01(key.t));
          if (key.t >= 1) {
            key.state = "fly";
            key.t = 0;
          }
        } else if (key.state === "fly") {
          key.t += dt / 0.72;
          const u = clamp01(key.t);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          // Quadratic Bezier arc from (-160, -210) via (135, +95) to lockPos
          const p0x = -160, p0y = -210;
          const pcx = 135, pcy = 95;
          const p1x = lockPos.x, p1y = lockPos.y;
          const omt = 1 - e;
          key.rx = omt * omt * p0x + 2 * omt * e * pcx + e * e * p1x;
          key.ry = omt * omt * p0y + 2 * omt * e * pcy + e * e * p1y;
          key.scale = lerp(1.55, 1.12, e);
          key.rotDeg = lerp(-18, 22, e);
          if (Math.random() < 0.65) {
            this.particles.push({
              rx: key.rx,
              ry: key.ry,
              vx: (Math.random() - 0.5) * 45,
              vy: (Math.random() - 0.5) * 45,
              life: 0,
              maxLife: 0.42,
              size: 9 + Math.random() * 6,
              color: "#FFE26A",
              kind: "star",
            });
          }
          if (key.t >= 1) {
            key.state = "unlock";
            key.t = 0;
            if (window.AudioSvc) AudioSvc.playSfx("Collect", 0.85, 1.32);
          }
        } else if (key.state === "unlock") {
          key.t += dt / 0.42;
          const u = outCubic(clamp01(key.t));
          key.rx = lockPos.x;
          key.ry = lockPos.y;
          key.rotDeg = lerp(22, 118, u);
          key.scale = lerp(1.12, 0.85, u);
          key.alpha = 1 - clamp01((key.t - 0.55) / 0.45);
          if (key.t >= 1) {
            key.state = "done";
            safe.unlocked = true;
            safe.padlockPopT = 0.01;
            if (window.AudioSvc) AudioSvc.playSfx("ItemComplete", 0.9, 1.08);
            this._spawnSparkles(lockPos.x, lockPos.y, 22, "#FFE370");
            this._spawnBadge(lockPos.x, lockPos.y + 95, "Unlocked!", "#E29B26");
            this._popRevealItems(safe.insideIds);
          }
        }
      } else if (this.variant === 4 && this.v4) {
        const v4 = this.v4;
        const target = v4.lightOn ? 1 : 0;
        const speed = 1 / 0.38;
        if (v4.lightBlend < target) v4.lightBlend = Math.min(target, v4.lightBlend + dt * speed);
        else if (v4.lightBlend > target) v4.lightBlend = Math.max(target, v4.lightBlend - dt * speed);
        if (v4.lampPulseT > 0) v4.lampPulseT = Math.max(0, v4.lampPulseT - dt);
        if (v4.lampBounceT > 0) v4.lampBounceT = Math.max(0, v4.lampBounceT - dt);
      }
    }

    // Drawn AFTER room background, BEFORE inside-container items
    renderCabinetInteriors(game, ctx, cx, cy, s) {
      if (!this.active) return;

      if (this.variant === 1 && this.v1) {
        // Soft warm interior shadow lining inside the 2 glass cabinets so clothes pop cleanly
        this._drawCabinetBack(ctx, RIGHT_CABINET_QUAD, cx, cy, s, "rgba(195, 162, 134, 0.38)");
        this._drawCabinetBack(ctx, LEFT_DESK_CABINET_QUAD, cx, cy, s, "rgba(182, 146, 118, 0.52)");
      } else if (this.variant === 3 && this.v3) {
        this._drawCabinetBack(ctx, LEFT_DESK_CABINET_QUAD, cx, cy, s, "rgba(176, 140, 112, 0.62)");
        this._drawCabinetBack(ctx, RIGHT_CABINET_QUAD, cx, cy, s, "rgba(195, 162, 134, 0.45)");
      }
    }

    _drawCabinetBack(ctx, quad, cx, cy, s, fill) {
      ctx.save();
      traceQuad(ctx, quad, cx, cy, s);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "#8C6346";
      ctx.lineWidth = Math.max(1.5, 2.6 * s);
      ctx.stroke();
      ctx.restore();
    }

    // Drawn AFTER inside-container items, BEFORE outside/blocking items!
    renderCabinetDoors(game, ctx, cx, cy, s) {
      if (!this.active) return;

      if (this.variant === 1 && this.v1) {
        for (let i = 0; i < this.v1.cabinets.length; i++) {
          const cab = this.v1.cabinets[i];
          const blocked = this._cabinetHasFrontBlockers(cab);
          this._drawGlassDoor(ctx, cab, cx, cy, s, blocked);
        }
      } else if (this.variant === 3 && this.v3) {
        // Left desk cabinet door + golden key inside when opened
        const dr = this.v3.drawer;
        const key = this.v3.key;
        if (key.state === "in_drawer") {
          this._drawKeySprite(ctx, key.rx, key.ry + Math.sin(this.clock * 4.2) * 5, 116, 0, 1, 1, cx, cy, s, dr.open);
        }
        this._drawWoodCabinetDoor(ctx, dr.quad, dr.openT, "left", 0, cx, cy, s, "#F4E5D2", "#8C6346", !dr.open);

        // Right locked safe door
        const safe = this.v3.safe;
        this._drawSafeDoor(ctx, safe, cx, cy, s);
      }
    }

    _drawGlassDoor(ctx, cab, cx, cy, s, isBlocked) {
      const openEase = outCubic(cab.openT);
      if (openEase >= 0.99) return; // Fully slid/swung open

      const shakeOff = cab.shakeT > 0 ? Math.sin(cab.shakeT * 52) * 6 * (cab.shakeT / 0.42) : 0;
      const q = cab.quad;
      // Slide/swing door width shrinks cleanly toward hinge side
      const shrink = 1 - openEase * 0.88;
      let pts;
      if (cab.hingeSide === "right") {
        pts = [
          { x: lerp(q[1].x, q[0].x, shrink) + shakeOff, y: lerp(q[1].y, q[0].y, shrink) },
          { x: q[1].x + shakeOff, y: q[1].y },
          { x: q[2].x + shakeOff, y: q[2].y },
          { x: lerp(q[2].x, q[3].x, shrink) + shakeOff, y: lerp(q[2].y, q[3].y, shrink) },
        ];
      } else {
        pts = [
          { x: q[0].x + shakeOff, y: q[0].y },
          { x: lerp(q[0].x, q[1].x, shrink) + shakeOff, y: lerp(q[0].y, q[1].y, shrink) },
          { x: lerp(q[3].x, q[2].x, shrink) + shakeOff, y: lerp(q[3].y, q[2].y, shrink) },
          { x: q[3].x + shakeOff, y: q[3].y },
        ];
      }

      ctx.save();
      ctx.globalAlpha = 1 - openEase * 0.85;
      traceQuad(ctx, pts, cx, cy, s);
      // Translucent pastel frosted glass fill so clothes inside are clearly visible!
      const p0 = roomPtToScreen(pts[0], cx, cy, s);
      const p2 = roomPtToScreen(pts[2], cx, cy, s);
      const grad = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
      grad.addColorStop(0, "rgba(218, 244, 255, 0.50)");
      grad.addColorStop(0.5, "rgba(240, 251, 255, 0.32)");
      grad.addColorStop(1, "rgba(195, 232, 248, 0.46)");
      ctx.fillStyle = grad;
      ctx.fill();

      // Diagonal glass shine streaks clipped inside pane
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
      ctx.lineWidth = Math.max(4, 14 * s);
      ctx.beginPath();
      ctx.moveTo(p0.x - 10 * s, p0.y + 115 * s);
      ctx.lineTo(p0.x + 150 * s, p0.y - 35 * s);
      ctx.moveTo(p0.x + 35 * s, p0.y + 195 * s);
      ctx.lineTo(p0.x + 210 * s, p0.y + 20 * s);
      ctx.stroke();
      ctx.restore();

      // Cozy wooden pastel door frame matching Image 1 & study.png
      traceQuad(ctx, pts, cx, cy, s);
      ctx.strokeStyle = "#F5E7D7";
      ctx.lineWidth = Math.max(4, 11 * s);
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.strokeStyle = "#8A6146";
      ctx.lineWidth = Math.max(1.8, 3.2 * s);
      ctx.stroke();

      // Cute round handle knob
      const hx = cab.hingeSide === "right" ? lerp(pts[0].x, pts[1].x, 0.16) : lerp(pts[0].x, pts[1].x, 0.84);
      const hy = cab.hingeSide === "right" ? (pts[0].y + pts[3].y) * 0.5 : (pts[1].y + pts[2].y) * 0.5;
      const hs = roomPtToScreen({ x: hx, y: hy }, cx, cy, s);
      const hr = Math.max(4.5, 11 * s);

      // Pulse glow on handle once unblocked so player knows it can be opened!
      if (!isBlocked && !cab.open) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5.2);
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, hr * (1.55 + pulse * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 224, 116, ${(0.28 + pulse * 0.25).toFixed(3)})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(hs.x, hs.y, hr, 0, Math.PI * 2);
      ctx.fillStyle = isBlocked ? "#E6D5C3" : "#FFF6DC";
      ctx.fill();
      ctx.strokeStyle = "#8A6146";
      ctx.lineWidth = Math.max(1.5, 2.6 * s);
      ctx.stroke();

      ctx.restore();
    }

    _drawWoodCabinetDoor(ctx, quad, openT, hingeSide, shakeT, cx, cy, s, fillHex, strokeHex, showCue) {
      const openEase = outCubic(openT);
      if (openEase >= 0.99) return;
      const shakeOff = shakeT > 0 ? Math.sin(shakeT * 52) * 6 * (shakeT / 0.42) : 0;
      const shrink = 1 - openEase * 0.88;
      const pts = [
        { x: quad[0].x + shakeOff, y: quad[0].y },
        { x: lerp(quad[0].x, quad[1].x, shrink) + shakeOff, y: lerp(quad[0].y, quad[1].y, shrink) },
        { x: lerp(quad[3].x, quad[2].x, shrink) + shakeOff, y: lerp(quad[3].y, quad[2].y, shrink) },
        { x: quad[3].x + shakeOff, y: quad[3].y },
      ];
      ctx.save();
      ctx.globalAlpha = 1 - openEase * 0.85;
      traceQuad(ctx, pts, cx, cy, s);
      ctx.fillStyle = fillHex;
      ctx.fill();
      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = Math.max(2, 3.4 * s);
      ctx.lineJoin = "round";
      ctx.stroke();

      // Inner decorative bevel rectangle
      const c = polyCenter(pts);
      const inner = pts.map((p) => ({ x: lerp(p.x, c.x, 0.14), y: lerp(p.y, c.y, 0.14) }));
      traceQuad(ctx, inner, cx, cy, s);
      ctx.strokeStyle = "rgba(140, 99, 70, 0.35)";
      ctx.lineWidth = Math.max(1.2, 2 * s);
      ctx.stroke();

      // Handle knob with gentle cue glow
      const hx = lerp(pts[0].x, pts[1].x, 0.82);
      const hy = (pts[1].y + pts[2].y) * 0.5;
      const hs = roomPtToScreen({ x: hx, y: hy }, cx, cy, s);
      const hr = Math.max(4.5, 11 * s);
      if (showCue) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4.8);
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, hr * (1.6 + pulse * 0.65), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 222, 112, ${(0.3 + pulse * 0.28).toFixed(3)})`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(hs.x, hs.y, hr, 0, Math.PI * 2);
      ctx.fillStyle = "#FFF8EC";
      ctx.fill();
      ctx.strokeStyle = strokeHex;
      ctx.lineWidth = Math.max(1.5, 2.6 * s);
      ctx.stroke();
      ctx.restore();
    }

    _drawSafeDoor(ctx, safe, cx, cy, s) {
      const openEase = outCubic(safe.openT);
      if (openEase >= 0.99) return;
      const shakeOff = safe.shakeT > 0 ? Math.sin(safe.shakeT * 54) * 7 * (safe.shakeT / 0.45) : 0;
      const q = safe.quad;
      const shrink = 1 - openEase * 0.9;
      const pts = [
        { x: lerp(q[1].x, q[0].x, shrink) + shakeOff, y: lerp(q[1].y, q[0].y, shrink) },
        { x: q[1].x + shakeOff, y: q[1].y },
        { x: q[2].x + shakeOff, y: q[2].y },
        { x: lerp(q[2].x, q[3].x, shrink) + shakeOff, y: lerp(q[2].y, q[3].y, shrink) },
      ];

      ctx.save();
      ctx.globalAlpha = 1 - openEase * 0.9;
      traceQuad(ctx, pts, cx, cy, s);
      // Pastel pink-cream cozy safe door matching Image 1's pastel pink cabinet!
      const p0 = roomPtToScreen(pts[0], cx, cy, s);
      const p2 = roomPtToScreen(pts[2], cx, cy, s);
      const g = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
      g.addColorStop(0, "#FFD3DD");
      g.addColorStop(1, "#F5B4C4");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#8C5B66";
      ctx.lineWidth = Math.max(2.2, 4 * s);
      ctx.lineJoin = "round";
      ctx.stroke();

      // Inner trim panel
      const c = polyCenter(pts);
      const inner = pts.map((p) => ({ x: lerp(p.x, c.x, 0.14), y: lerp(p.y, c.y, 0.14) }));
      traceQuad(ctx, inner, cx, cy, s);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
      ctx.lineWidth = Math.max(1.5, 2.8 * s);
      ctx.stroke();

      // Cute golden padlock in the center while locked (or popping off)
      if (!safe.unlocked || safe.padlockPopT < 1) {
        const popU = safe.unlocked ? outCubic(safe.padlockPopT) : 0;
        const lc = roomPtToScreen({ x: c.x, y: c.y + popU * 60 }, cx, cy, s);
        ctx.save();
        ctx.translate(lc.x, lc.y);
        ctx.rotate(popU * 0.45);
        ctx.globalAlpha *= 1 - popU;

        const r = Math.max(12, 34 * s);
        // Padlock shackle
        ctx.beginPath();
        ctx.arc(0, -r * 0.55, r * 0.52, Math.PI, 0, false);
        ctx.strokeStyle = "#E8B75C";
        ctx.lineWidth = Math.max(3, 7 * s);
        ctx.stroke();
        ctx.strokeStyle = "#7D5132";
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.stroke();

        // Padlock body
        const bw = r * 1.45, bh = r * 1.25;
        ctx.beginPath();
        ctx.roundRect(-bw * 0.5, -bh * 0.35, bw, bh, Math.max(4, 10 * s));
        ctx.fillStyle = "#FFD978";
        ctx.fill();
        ctx.strokeStyle = "#7D5132";
        ctx.lineWidth = Math.max(1.8, 3.2 * s);
        ctx.stroke();

        // Keyhole
        ctx.fillStyle = "#7D5132";
        ctx.beginPath();
        ctx.arc(0, bh * 0.12, Math.max(2.5, 6 * s), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-3.5 * s, bh * 0.14);
        ctx.lineTo(3.5 * s, bh * 0.14);
        ctx.lineTo(5 * s, bh * 0.52);
        ctx.lineTo(-5 * s, bh * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    _drawKeySprite(ctx, rx, ry, roomSize, rotDeg, scaleMul, alpha, cx, cy, s, showGlow) {
      const im = this._getImg("art/demo_variants/golden_key.png");
      const sp = roomPtToScreen({ x: rx, y: ry }, cx, cy, s);
      const sz = roomSize * s * scaleMul;
      ctx.save();
      ctx.globalAlpha = clamp01(alpha);
      ctx.translate(sp.x, sp.y);

      if (showGlow) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
        const gr = sz * (0.68 + pulse * 0.16);
        const rad = ctx.createRadialGradient(0, 0, gr * 0.1, 0, 0, gr);
        rad.addColorStop(0, "rgba(255, 238, 140, 0.72)");
        rad.addColorStop(1, "rgba(255, 230, 110, 0)");
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(0, 0, gr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate((rotDeg * Math.PI) / 180);
      if (im) {
        const aspect = im.naturalWidth / Math.max(1, im.naturalHeight);
        const dw = aspect >= 1 ? sz : sz * aspect;
        const dh = aspect >= 1 ? sz / aspect : sz;
        ctx.drawImage(im, -dw * 0.5, -dh * 0.5, dw, dh);
      } else {
        ctx.fillStyle = "#FFD54F";
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Drawn OVER all items (sleeping/leaping cat, window shutters, flying key, darkness+lamp, particles)
    renderOverItems(game, ctx, cx, cy, s) {
      if (!this.active) return;

      if (this.variant === 2 && this.v2) {
        this._renderV2Window(ctx, cx, cy, s);
        this._renderV2Cat(ctx, cx, cy, s);
      } else if (this.variant === 3 && this.v3) {
        const key = this.v3.key;
        if (key.state === "pop" || key.state === "fly" || key.state === "unlock") {
          this._drawKeySprite(ctx, key.rx, key.ry, 128, key.rotDeg, key.scale, key.alpha, cx, cy, s, true);
        }
      } else if (this.variant === 4 && this.v4) {
        this._renderV4DarknessAndLamp(game, ctx, cx, cy, s);
      }

      this._renderParticlesAndBadges(ctx, cx, cy, s);
    }

    _renderV2Cat(ctx, cx, cy, s) {
      const cat = this.v2.cat;
      if (cat.state === "gone") return;
      const isJump = cat.state === "jumping";
      const src = isJump ? "art/demo_variants/cat_pounce.png" : "art/demo_variants/cat_sleep.png";
      const im = this._getImg(src);
      if (!im) return;

      const sp = roomPtToScreen({ x: cat.rx, y: cat.ry }, cx, cy, s);
      const baseW = (isJump ? 270 : 258) * s;
      const aspect = im.naturalHeight / Math.max(1, im.naturalWidth);
      const baseH = baseW * aspect;

      ctx.save();
      ctx.translate(sp.x, sp.y);
      if (!isJump) {
        // Gentle cozy breathing + subtle shadow on rug
        const breath = Math.sin(this.clock * 2.6);
        ctx.fillStyle = "rgba(112, 74, 42, 0.18)";
        ctx.beginPath();
        ctx.ellipse(0, baseH * 0.34, baseW * 0.44, baseH * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.scale(1 + breath * 0.022, 1 - breath * 0.03);
      } else {
        const u = clamp01(cat.jumpT);
        ctx.rotate((lerp(-18, 16, u) * Math.PI) / 180);
      }
      ctx.drawImage(im, -baseW * 0.5, -baseH * 0.5, baseW, baseH);
      ctx.restore();
    }

    _renderV2Window(ctx, cx, cy, s) {
      const win = this.v2.win;
      const openEase = outCubic(win.openT);

      // Sunbeam glow pouring in once opened!
      if (openEase > 0.05) {
        ctx.save();
        const pTop = roomPtToScreen({ x: 350, y: 310 }, cx, cy, s);
        const pBot = roomPtToScreen({ x: 140, y: -120 }, cx, cy, s);
        const grad = ctx.createLinearGradient(pTop.x, pTop.y, pBot.x, pBot.y);
        grad.addColorStop(0, `rgba(255, 244, 185, ${(0.34 * openEase).toFixed(3)})`);
        grad.addColorStop(1, "rgba(255, 244, 185, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(roomPtToScreen({ x: 240, y: 310 }, cx, cy, s).x, roomPtToScreen({ x: 240, y: 310 }, cx, cy, s).y);
        ctx.lineTo(roomPtToScreen({ x: 485, y: 170 }, cx, cy, s).x, roomPtToScreen({ x: 485, y: 170 }, cx, cy, s).y);
        ctx.lineTo(roomPtToScreen({ x: 240, y: -210 }, cx, cy, s).x, roomPtToScreen({ x: 240, y: -210 }, cx, cy, s).y);
        ctx.lineTo(roomPtToScreen({ x: -10, y: -70 }, cx, cy, s).x, roomPtToScreen({ x: -10, y: -70 }, cx, cy, s).y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (openEase >= 0.99) return;

      // Closed pastel blue-cream window shutters/curtain covering the arched window
      const shrink = 1 - openEase * 0.9;
      ctx.save();
      ctx.globalAlpha = 1 - openEase * 0.85;

      // Left shutter
      const leftPts = [
        { x: 226, y: 366 },
        { x: lerp(226, 362, shrink), y: lerp(366, 288, shrink) },
        { x: lerp(226, 362, shrink), y: lerp(136, 56, shrink) },
        { x: 226, y: 136 },
      ];
      // Right shutter
      const rightPts = [
        { x: lerp(498, 362, shrink), y: lerp(212, 288, shrink) },
        { x: 498, y: 212 },
        { x: 498, y: -20 },
        { x: lerp(498, 362, shrink), y: lerp(-20, 56, shrink) },
      ];

      [leftPts, rightPts].forEach((pts) => {
        traceQuad(ctx, pts, cx, cy, s);
        ctx.fillStyle = "#D4E8FA"; // Pastel sky-blue matching Image 1's curtains!
        ctx.fill();
        ctx.strokeStyle = "#7D6B7D";
        ctx.lineWidth = Math.max(2, 3.2 * s);
        ctx.lineJoin = "round";
        ctx.stroke();

        // Inner panel lines
        const c = polyCenter(pts);
        const inn = pts.map((p) => ({ x: lerp(p.x, c.x, 0.18), y: lerp(p.y, c.y, 0.18) }));
        traceQuad(ctx, inn, cx, cy, s);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = Math.max(1.2, 2.2 * s);
        ctx.stroke();
      });

      // Center latch with gentle inviting pulse
      if (win.state === "closed") {
        const lc = roomPtToScreen({ x: 362, y: 172 }, cx, cy, s);
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4.5);
        const r = Math.max(6, 13 * s);
        ctx.beginPath();
        ctx.arc(lc.x, lc.y, r * (1.7 + pulse * 0.6), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 232, 136, ${(0.32 + pulse * 0.28).toFixed(3)})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lc.x, lc.y, r, 0, Math.PI * 2);
        ctx.fillStyle = "#FFF5D6";
        ctx.fill();
        ctx.strokeStyle = "#8C6142";
        ctx.lineWidth = Math.max(1.5, 2.6 * s);
        ctx.stroke();
      }
      ctx.restore();
    }

    _renderV4DarknessAndLamp(game, ctx, cx, cy, s) {
      const v4 = this.v4;
      const darkAlpha = 0.74 * (1 - v4.lightBlend);
      const lampSp = roomPtToScreen({ x: v4.lampRx, y: v4.lampRy + 32 }, cx, cy, s);

      // Cozy deep twilight darkness overlay with soft radial cutout around lamp
      if (darkAlpha > 0.01) {
        ctx.save();
        const rad = ctx.createRadialGradient(
          lampSp.x,
          lampSp.y,
          18 * s,
          lampSp.x,
          lampSp.y,
          Math.max(game.viewW, game.viewH) * 0.95
        );
        rad.addColorStop(0, `rgba(26, 30, 62, ${(darkAlpha * 0.35).toFixed(3)})`);
        rad.addColorStop(0.22, `rgba(16, 20, 48, ${(darkAlpha * 0.92).toFixed(3)})`);
        rad.addColorStop(1, `rgba(10, 14, 38, ${darkAlpha.toFixed(3)})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, game.viewW, game.viewH);
        ctx.restore();
      }

      // Warm golden light bloom when lamp is ON
      if (v4.lightBlend > 0.02) {
        ctx.save();
        const glowR = 540 * s * (0.4 + 0.6 * v4.lightBlend);
        const rad = ctx.createRadialGradient(lampSp.x, lampSp.y, 12 * s, lampSp.x, lampSp.y, glowR);
        rad.addColorStop(0, `rgba(255, 240, 175, ${(0.44 * v4.lightBlend).toFixed(3)})`);
        rad.addColorStop(0.45, `rgba(255, 224, 140, ${(0.18 * v4.lightBlend).toFixed(3)})`);
        rad.addColorStop(1, "rgba(255, 215, 120, 0)");
        ctx.fillStyle = rad;
        ctx.beginPath();
        ctx.arc(lampSp.x, lampSp.y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw Desk Lamp sprite OVER darkness so player always spots it!
      const im = this._getImg("art/demo_variants/desk_lamp.png");
      const baseSp = roomPtToScreen({ x: v4.lampRx, y: v4.lampRy }, cx, cy, s);
      const lh = 190 * s;
      const lw = im ? lh * (im.naturalWidth / Math.max(1, im.naturalHeight)) : 120 * s;

      // Inviting pulsing ring around lamp while OFF
      if (!v4.lightOn) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * (v4.lampPulseT > 0 ? 11 : 4.2));
        const ringR = (58 + pulse * 18 + (v4.lampPulseT > 0 ? 16 : 0)) * s;
        ctx.save();
        ctx.beginPath();
        ctx.arc(baseSp.x, baseSp.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 226, 120, ${(0.45 + pulse * 0.45).toFixed(3)})`;
        ctx.lineWidth = Math.max(2, 4 * s);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(baseSp.x, baseSp.y);
      if (v4.lampBounceT > 0) {
        const u = 1 - v4.lampBounceT / 0.34;
        const b = Math.sin(u * Math.PI) * 0.14;
        ctx.scale(1 + b, 1 - b);
      }
      if (im) {
        ctx.drawImage(im, -lw * 0.5, -lh * 0.5, lw, lh);
      }
      ctx.restore();
    }

    _renderParticlesAndBadges(ctx, cx, cy, s) {
      // Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const u = clamp01(p.life / p.maxLife);
        const alpha = 1 - u;
        const sp = roomPtToScreen({ x: p.rx, y: p.ry }, cx, cy, s);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sp.x, sp.y);
        if (p.kind === "zzz") {
          ctx.font = `900 ${Math.round(p.size * s * (0.85 + u * 0.35))}px "Baloo 2", sans-serif`;
          ctx.fillStyle = p.color;
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = Math.max(2, 3 * s);
          ctx.strokeText("Z", 0, 0);
          ctx.fillText("Z", 0, 0);
        } else {
          const r = p.size * s * (1 - u * 0.45);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const rad = k % 2 === 0 ? r : r * 0.4;
            if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating cozy badges
      for (let i = 0; i < this.floatBadges.length; i++) {
        const b = this.floatBadges[i];
        const u = clamp01(b.life / b.maxLife);
        const alpha = u < 0.18 ? u / 0.18 : u > 0.72 ? (1 - u) / 0.28 : 1;
        const sp = roomPtToScreen({ x: b.rx, y: b.ry + u * 55 }, cx, cy, s);
        ctx.save();
        ctx.globalAlpha = clamp01(alpha);
        const fontSize = Math.max(12, Math.round(28 * s));
        ctx.font = `800 ${fontSize}px "Baloo 2", "Nunito", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(b.text).width;
        const pw = tw + 22, ph = fontSize + 12;
        ctx.fillStyle = "rgba(255, 250, 242, 0.95)";
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(sp.x - pw * 0.5, sp.y - ph * 0.5, pw, ph, ph * 0.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = b.color;
        ctx.fillText(b.text, sp.x, sp.y + 1);
        ctx.restore();
      }
    }
  }

  window.DemoVariants = new DemoVariantsController();
})();
