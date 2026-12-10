// Level 1 Dedicated Opening & Ending Story Sequence
// Opening: Empty Study Room + Maya Idle/Cue -> Tap Maya -> 26 Items Rain & Bounce + Dust -> 3-Line Cozy Dialog -> Seamless Gameplay
// Ending: Final Basket Complete -> Clean Empty Room -> Playful Kitten & Yarn Ball Choreography -> ALL CLEAR -> Win Screen
(function () {
  "use strict";

  const ASSET_PATHS = [
    "art/story/maya_idle.png",
    "art/story/maya_idle_blink.png",
    "art/story/maya_surprised.png",
    "art/story/maya_plead.png",
    "art/story/maya_plead_blink.png",
    "art/story/cat_crouch.png",
    "art/story/cat_pounce.png",
    "art/story/cat_fall.png",
    "art/story/cat_play.png",
    "art/story/cat_sit.png",
    "art/story/cat_sit_blink.png",
    "art/story/yarn_ball.png",
  ];

  const DIALOG_LINES = [
    {
      speaker: "Maya",
      pose: "surprised",
      emote: "!",
      emoteColor: "#FF8A65",
      text: "Oh no! My naughty little cats turned the whole study upside down again!",
    },
    {
      speaker: "Maya",
      pose: "idle",
      emote: "🐾",
      emoteColor: "#E59866",
      text: "Snacks, books, clothes... they knocked everything off the shelves while chasing each other!",
    },
    {
      speaker: "Maya",
      pose: "plead",
      emote: "♥",
      emoteColor: "#FF7892",
      text: "Could you help me pack everything back into the boxes, please?",
    },
  ];

  class Level1StoryDirector {
    constructor() {
      this.ASSET_PATHS = ASSET_PATHS;
      this.phase = "inactive";
      this._token = {};
      this._itemTokens = [];
      this._clock = 0;
      this._lastDropSfxAt = -1;
      this._game = null;

      this.maya = {
        visible: false,
        rx: -250,
        ry: -650,
        roomH: 685,
        jumpY: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        alpha: 1,
        pose: "idle",
        blinking: false,
        nextBlinkAt: 2.1,
        blinkEndAt: 0,
        shockTimer: 0,
        cuePunch: 0,
      };

      this.cat = {
        visible: false,
        rx: -388,
        ry: -156,
        roomH: 236,
        jumpY: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        flipX: false,
        alpha: 1,
        pose: "pounce",
        blinking: false,
        blinkWindows: [],
      };

      this.yarn = {
        visible: false,
        rx: -396,
        ry: -152,
        roomSize: 88,
        jumpY: 0,
        rotDeg: 0,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
      };

      this.dlg = {
        bound: false,
        stageEl: null,
        wrapEl: null,
        skipBtn: null,
        portraitCanvas: null,
        portraitCtx: null,
        speakerEl: null,
        textEl: null,
        dotsEl: null,
        nextCueEl: null,
        lineIdx: 0,
        fullText: "",
        charCount: 0,
        typing: false,
        typeAccum: 0,
        lastTickChar: 0,
        pose: "surprised",
        popScale: 1,
        blinking: false,
        nextBlinkAt: 2.4,
        blinkEndAt: 0,
        closing: false,
      };
    }

    _ensureDOM() {
      if (this.dlg.bound) return;
      this.dlg.stageEl = document.getElementById("lv1-dialog-stage");
      if (!this.dlg.stageEl) return;
      this.dlg.bubble1El = document.getElementById("yuna-bubble-1");
      this.dlg.bubble2El = document.getElementById("yuna-bubble-2");
      this.dlg.tapHintEl = document.getElementById("lv1-dlg-tap-hint");
      this.dlg.wrapEl = this.dlg.stageEl.querySelector(".lv1-yuna-stack") || this.dlg.stageEl.querySelector(".lv1-dlg-wrap");
      this.dlg.skipBtn = document.getElementById("lv1-dlg-skip");
      this.dlg.portraitCanvas = document.getElementById("lv1-portrait-canvas");
      this.dlg.portraitCtx = this.dlg.portraitCanvas ? this.dlg.portraitCanvas.getContext("2d") : null;
      this.dlg.speakerEl = document.getElementById("lv1-dlg-speaker");
      this.dlg.textEl = document.getElementById("lv1-dlg-text");
      this.dlg.dotsEl = document.getElementById("lv1-dlg-dots");
      this.dlg.nextCueEl = document.getElementById("lv1-dlg-next-cue");
      this.dlg.bound = true;

      this.dlg.stageEl.addEventListener("pointerdown", (e) => {
        if (this.phase !== "opening_dialog" || this.dlg.closing) return;
        if (this.dlg.skipBtn && (e.target === this.dlg.skipBtn || this.dlg.skipBtn.contains(e.target))) {
          return;
        }
        e.stopPropagation();
        const r = window.UI ? UI.shellRect() : { left: 0, top: 0 };
        if (window.VFX) VFX.playTouch(e.clientX - r.left, e.clientY - r.top);
        this._onDialogTap();
      });

      if (this.dlg.skipBtn) {
        this.dlg.skipBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (!this.isOpeningActive()) return;
          if (window.AudioSvc) AudioSvc.playSfx("UiClose", 0.72, 1.05);
          this.skipOpening();
        });
      }

      window.addEventListener("keydown", (e) => {
        if (this.phase !== "opening_dialog" || this.dlg.closing) return;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          this._onDialogTap();
        }
      });
    }

    isOpeningActive() {
      return (
        this.phase === "opening_wait_tap" ||
        this.phase === "opening_drop" ||
        this.phase === "opening_dialog"
      );
    }

    isEndingActive() {
      return this.phase === "ending_cat" || this.phase === "ending_clear";
    }

    reset() {
      this._ensureDOM();
      Tween.killTarget(this._token);
      for (let i = 0; i < this._itemTokens.length; i++) {
        Tween.killTarget(this._itemTokens[i]);
      }
      this._itemTokens.length = 0;
      this.phase = "inactive";
      this.maya.visible = false;
      this.cat.visible = false;
      this.yarn.visible = false;
      this.dlg.typing = false;
      this.dlg.closing = false;

      if (this.dlg.stageEl) {
        this.dlg.stageEl.classList.remove("visible");
        this.dlg.stageEl.style.opacity = "0";
        this.dlg.stageEl.setAttribute("aria-hidden", "true");
      }
      if (this.dlg.bubble1El) {
        this.dlg.bubble1El.style.transition = "none";
        this.dlg.bubble1El.classList.remove("shown");
        void this.dlg.bubble1El.offsetWidth;
        this.dlg.bubble1El.style.transition = "";
      }
      if (this.dlg.bubble2El) {
        this.dlg.bubble2El.style.transition = "none";
        this.dlg.bubble2El.classList.remove("shown");
        void this.dlg.bubble2El.offsetWidth;
        this.dlg.bubble2El.style.transition = "";
      }
      if (this._game && this._game.roomItems) {
        for (let i = 0; i < this._game.roomItems.length; i++) {
          const it = this._game.roomItems[i];
          if (!it) continue;
          it.storyHidden = false;
          it.storyOffsetY = 0;
          it.storyShadowAlpha = 0;
          it.animScaleX = 1;
          it.animScaleY = 1;
          it.animAngleOffset = 0;
        }
      }
    }

    // ================= LEVEL 1 OPENING =================
    setupOpening(game) {
      this._ensureDOM();
      this.reset();
      this._game = game;
      this._clock = 0;
      this._lastDropSfxAt = -1;

      // Hide HUD cleanly during Opening Yuna Chat (1:1 Demo/image (1).png)
      if (window.UI && UI.hudTop) {
        UI.hudTop.style.transition = "none";
        UI.boosterBar.style.transition = "none";
        UI.hudTop.style.transform = "translateY(-130%)";
        UI.boosterBar.style.transform = "translateY(155%)";
        void UI.hudTop.offsetWidth;
      }

      const isNewUi = !!(document.getElementById("game-shell")?.classList.contains("new-ui-theme"));
      if (isNewUi && this.dlg.bubble1El && this.dlg.bubble2El) {
        // Hide all 26 items first, rain them down with bounce/dust/SFX, then open Yuna 2-bubble dialog
        for (let i = 0; i < game.roomItems.length; i++) {
          const it = game.roomItems[i];
          it.storyHidden = true;
          it.storyOffsetY = 0;
          it.storyShadowAlpha = 0;
          it.animScaleX = 1;
          it.animScaleY = 1;
          it.animAngleOffset = 0;
        }
        this.maya.visible = false;
        this.phase = "opening_drop";
        Tween.delayedCall(0.14, () => {
          if (this.phase !== "opening_drop") return;
          this._rainItemsThenOpenDialog(game);
        });
        return;
      }

      this.phase = "opening_wait_tap";

      // Legacy fallback: Hide all 26 messy items until player taps Maya
      for (let i = 0; i < game.roomItems.length; i++) {
        const it = game.roomItems[i];
        it.storyHidden = true;
        it.storyOffsetY = 0;
        it.storyShadowAlpha = 0;
        it.animScaleX = 1;
        it.animScaleY = 1;
        it.animAngleOffset = 0;
      }

      // Place Maya on the open braided rug / wooden floor to the right of the chair (matched to chair/desk scale)
      const m = this.maya;
      m.visible = true;
      m.rx = 250;
      m.ry = -650;
      m.roomH = 685;
      m.jumpY = 0;
      m.scaleX = 0.86;
      m.scaleY = 0.86;
      m.rotDeg = 0;
      m.alpha = 0;
      m.pose = "idle";
      m.blinking = false;
      m.nextBlinkAt = 1.6;
      m.blinkEndAt = 0;
      m.shockTimer = 0;
      m.cuePunch = 0;

      Tween.to({
        target: this._token,
        duration: 0.38,
        ease: Tween.Ease.OutBack,
        onUpdate: (v, raw) => {
          m.alpha = Math.min(1, raw * 2.2);
          m.scaleX = Tween.lerp(0.86, 1.0, v);
          m.scaleY = Tween.lerp(0.86, 1.0, v);
        },
        onComplete: () => {
          m.alpha = 1;
          m.scaleX = 1;
          m.scaleY = 1;
        },
      });

      // Gentle tap hand cue after a short beat so player immediately knows to tap Maya
      const seq = Tween.sequence(this._token);
      seq.appendInterval(0.82);
      seq.appendCallback(() => {
        if (this.phase !== "opening_wait_tap" || !window.UI) return;
        UI.showIdleHand(() => {
          if (this.phase !== "opening_wait_tap") return { x: -200, y: -200 };
          return game.roomToScreen(this.maya.rx + 18, this.maya.ry + this.maya.roomH * 0.44);
        });
      });
    }

    handleRoomTap(game, sx, sy) {
      if (!this.isOpeningActive()) return false;
      if (this.phase !== "opening_wait_tap") return true;

      const rp = game.screenToRoom(sx, sy);
      const m = this.maya;
      const halfW = 200;
      const hitMaya =
        Math.abs(rp.x - m.rx) <= halfW &&
        rp.y >= m.ry - 65 &&
        rp.y <= m.ry + m.roomH + 95;

      if (!hitMaya) {
        if (window.VFX) VFX.playTouch(sx, sy);
        if (window.AudioSvc) AudioSvc.playSfx("TapMiss", 0.50, 1.08);
        m.cuePunch = 1.0;
        return true;
      }

      this._triggerItemDropAndReaction(game, sx, sy);
      return true;
    }

    _triggerItemDropAndReaction(game, sx, sy) {
      this.phase = "opening_drop";
      Tween.killTarget(this._token);
      if (window.UI) UI.hideTutorial();

      if (window.VFX) {
        VFX.playTouch(sx, sy);
        VFX.playEnterStars(sx, sy - 18, 6, 0.88, false);
        const headScreen = game.roomToScreen(this.maya.rx, this.maya.ry + this.maya.roomH + 34);
        VFX.playCuteEmote(headScreen.x, headScreen.y, "!", "#FF8661", "#68351C");
      }
      if (window.AudioSvc) {
        AudioSvc.playSfx("ButtonClick", 0.85, 1.08);
        AudioSvc.playSfx("BoosterWandSwoosh", 0.52, 1.12);
        AudioSvc.vibrate(18);
      }

      // 1. Maya surprised reaction, then fade out cleanly as items start raining down (never hit by falling items)
      const m = this.maya;
      m.pose = "surprised";
      m.blinking = false;
      m.shockTimer = 0.42;

      const mSeq = Tween.sequence(this._token);
      mSeq.append({
        duration: 0.11,
        ease: Tween.Ease.OutQuad,
        onUpdate: (v) => {
          m.jumpY = Tween.lerp(0, 38, v);
          m.scaleX = Tween.lerp(1.0, 0.91, v);
          m.scaleY = Tween.lerp(1.0, 1.11, v);
        },
      });
      mSeq.append({
        duration: 0.11,
        ease: Tween.Ease.InQuad,
        onUpdate: (v) => {
          m.jumpY = Tween.lerp(38, 0, v);
          m.scaleX = Tween.lerp(0.91, 1.06, v);
          m.scaleY = Tween.lerp(1.11, 0.95, v);
        },
      });
      // Smoothly fade Maya out right as the first items begin dropping from above
      mSeq.insert(0.14, {
        duration: 0.34,
        ease: Tween.Ease.InOutQuad,
        onUpdate: (v) => {
          m.alpha = 1 - v;
          m.scaleX = Tween.lerp(1.0, 0.92, v);
          m.scaleY = Tween.lerp(1.0, 0.92, v);
        },
        onComplete: () => {
          m.alpha = 0;
          m.visible = false;
          m.shockTimer = 0;
        },
      });

      // 2. Rain down all 26 Level 1 items in bottom-to-top stacking order
      const items = game.roomItems.slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      const count = items.length;
      let maxFinishSec = 1.35;

      for (let i = 0; i < count; i++) {
        const it = items[i];
        const tok = {};
        this._itemTokens.push(tok);

        const delay = 0.16 + i * 0.032 + (i % 3) * 0.008;
        const fallDur = 0.39 + (i % 4) * 0.025;
        const startDropY = 1140 + (i % 5) * 120;
        const airTilt = (i % 2 === 0 ? 1 : -1) * (7 + (i % 5) * 2.4);
        const bounceH = 22 + (i % 3) * 7;
        const finishAt = delay + fallDur + 0.30;
        if (finishAt > maxFinishSec) maxFinishSec = finishAt;

        const iseq = Tween.sequence(tok);
        iseq.appendInterval(delay);
        iseq.append({
          duration: fallDur,
          ease: Tween.Ease.InQuad,
          onStart: () => {
            it.storyHidden = false;
            it.storyOffsetY = startDropY;
            it.storyShadowAlpha = 0.04;
            it.animAngleOffset = airTilt;
            it.animScaleX = 0.96;
            it.animScaleY = 1.04;
          },
          onUpdate: (v, raw) => {
            it.storyOffsetY = Tween.lerp(startDropY, 0, v);
            it.storyShadowAlpha = Tween.lerp(0.04, 0.26, raw);
            it.animAngleOffset = Tween.lerp(airTilt, 0, raw);
          },
          onComplete: () => {
            it.storyOffsetY = 0;
            it.storyShadowAlpha = 0;
            it.animAngleOffset = 0;

            // Dust puff + throttled cascade SFX
            if (window.VFX) {
              const baseOffsetRoom = it.roomBaseH * Math.abs(it.scaleY) * 0.32;
              const sp = game.roomToScreen(it.data.X, it.data.Y - baseOffsetRoom);
              const spanPx = it.roomBaseW * Math.abs(it.scaleX) * game.baseScale * 0.85;
              VFX.playItemLandDust(sp.x, sp.y, spanPx);
            }
            if (window.AudioSvc && this._clock - this._lastDropSfxAt >= 0.072) {
              this._lastDropSfxAt = this._clock;
              const sfxPool = ["StoryDropBook", "StoryDropSoft", "StoryDropCup"];
              const pitch = 0.88 + (i % 6) * 0.055;
              AudioSvc.playSfx(sfxPool[i % sfxPool.length], 0.48, pitch);
            }
          },
        });
        // Impact squash
        iseq.append({
          duration: 0.065,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            it.animScaleX = Tween.lerp(1.0, 1.16, v);
            it.animScaleY = Tween.lerp(1.0, 0.84, v);
          },
        });
        // Rebound hop
        iseq.append({
          duration: 0.135,
          ease: Tween.Ease.Linear,
          onUpdate: (_, raw) => {
            it.storyOffsetY = Math.sin(raw * Math.PI) * bounceH;
            it.animScaleX = Tween.lerp(1.16, 0.95, raw);
            it.animScaleY = Tween.lerp(0.84, 1.06, raw);
          },
        });
        // Settle cleanly to exact 1:1 gameplay transform
        iseq.append({
          duration: 0.10,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            it.storyOffsetY = 0;
            it.animScaleX = Tween.lerp(0.95, 1.0, v);
            it.animScaleY = Tween.lerp(1.06, 1.0, v);
          },
          onComplete: () => {
            it.storyOffsetY = 0;
            it.storyShadowAlpha = 0;
            it.animScaleX = 1;
            it.animScaleY = 1;
            it.animAngleOffset = 0;
          },
        });
      }

      // 3. Open Dialog Stage right after all 26 items finish settling (Maya already faded out before items landed)
      const dlgStartSec = maxFinishSec + 0.08;
      const hSeq = Tween.sequence(this._token);
      hSeq.appendInterval(dlgStartSec);
      hSeq.appendCallback(() => {
        m.alpha = 0;
        m.visible = false;
        this._openDialog(game);
      });
    }

    _rainItemsThenOpenDialog(game) {
      this.phase = "opening_drop";
      Tween.killTarget(this._token);
      for (let i = 0; i < this._itemTokens.length; i++) {
        Tween.killTarget(this._itemTokens[i]);
      }
      this._itemTokens.length = 0;

      if (window.AudioSvc) {
        AudioSvc.playSfx("BoosterWandSwoosh", 0.48, 1.08);
      }

      const items = game.roomItems.slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      const count = items.length;
      let maxFinishSec = 1.25;

      for (let i = 0; i < count; i++) {
        const it = items[i];
        const tok = {};
        this._itemTokens.push(tok);

        const delay = 0.06 + i * 0.032 + (i % 3) * 0.008;
        const fallDur = 0.38 + (i % 4) * 0.024;
        const startDropY = 1140 + (i % 5) * 120;
        const airTilt = (i % 2 === 0 ? 1 : -1) * (7 + (i % 5) * 2.4);
        const bounceH = 22 + (i % 3) * 7;
        const finishAt = delay + fallDur + 0.30;
        if (finishAt > maxFinishSec) maxFinishSec = finishAt;

        const iseq = Tween.sequence(tok);
        iseq.appendInterval(delay);
        iseq.append({
          duration: fallDur,
          ease: Tween.Ease.InQuad,
          onStart: () => {
            it.storyHidden = false;
            it.storyOffsetY = startDropY;
            it.storyShadowAlpha = 0.04;
            it.animAngleOffset = airTilt;
            it.animScaleX = 0.96;
            it.animScaleY = 1.04;
          },
          onUpdate: (v, raw) => {
            it.storyOffsetY = Tween.lerp(startDropY, 0, v);
            it.storyShadowAlpha = Tween.lerp(0.04, 0.26, raw);
            it.animAngleOffset = Tween.lerp(airTilt, 0, raw);
          },
          onComplete: () => {
            it.storyOffsetY = 0;
            it.storyShadowAlpha = 0;
            it.animAngleOffset = 0;
            if (window.VFX) {
              const baseOffsetRoom = it.roomBaseH * Math.abs(it.scaleY) * 0.32;
              const sp = game.roomToScreen(it.data.X, it.data.Y - baseOffsetRoom);
              const spanPx = it.roomBaseW * Math.abs(it.scaleX) * game.baseScale * 0.85;
              VFX.playItemLandDust(sp.x, sp.y, spanPx);
            }
            if (window.AudioSvc && this._clock - this._lastDropSfxAt >= 0.072) {
              this._lastDropSfxAt = this._clock;
              const sfxPool = ["StoryDropBook", "StoryDropSoft", "StoryDropCup"];
              const pitch = 0.88 + (i % 6) * 0.055;
              AudioSvc.playSfx(sfxPool[i % sfxPool.length], 0.48, pitch);
            }
          },
        });
        iseq.append({
          duration: 0.065,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            it.animScaleX = Tween.lerp(1.0, 1.16, v);
            it.animScaleY = Tween.lerp(1.0, 0.84, v);
          },
        });
        iseq.append({
          duration: 0.135,
          ease: Tween.Ease.Linear,
          onUpdate: (_, raw) => {
            it.storyOffsetY = Math.sin(raw * Math.PI) * bounceH;
            it.animScaleX = Tween.lerp(1.16, 0.95, raw);
            it.animScaleY = Tween.lerp(0.84, 1.06, raw);
          },
        });
        iseq.append({
          duration: 0.10,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            it.storyOffsetY = 0;
            it.animScaleX = Tween.lerp(0.95, 1.0, v);
            it.animScaleY = Tween.lerp(1.06, 1.0, v);
          },
          onComplete: () => {
            it.storyOffsetY = 0;
            it.storyShadowAlpha = 0;
            it.animScaleX = 1;
            it.animScaleY = 1;
            it.animAngleOffset = 0;
          },
        });
      }

      const hSeq = Tween.sequence(this._token);
      hSeq.appendInterval(maxFinishSec + 0.12);
      hSeq.appendCallback(() => {
        if (this.phase !== "opening_drop") return;
        this._openDialog(game);
      });
    }

    _openDialog(game) {
      this._ensureDOM();
      if (!this.dlg.stageEl) {
        this._finishOpeningToGameplay(game);
        return;
      }

      // Guarantee every item is settled 100% cleanly at gameplay coordinates
      for (let i = 0; i < game.roomItems.length; i++) {
        const it = game.roomItems[i];
        it.storyHidden = false;
        it.storyOffsetY = 0;
        it.storyShadowAlpha = 0;
        it.animScaleX = 1;
        it.animScaleY = 1;
        it.animAngleOffset = 0;
      }

      this.phase = "opening_dialog";
      this.dlg.closing = false;
      this.dlg.typing = false;
      this.dlg.lineIdx = 0;

      // New Cozy Yuna 2-bubble stacked chat overlay (1:1 Demo/image (1).png)
      if (this.dlg.bubble1El && this.dlg.bubble2El) {
        Tween.killTarget(this._token);
        // Reset both bubbles immediately WITHOUT transition before showing stage (prevents bubble 2 flash -> fade out -> fade in)
        this.dlg.bubble1El.style.transition = "none";
        this.dlg.bubble2El.style.transition = "none";
        this.dlg.bubble1El.classList.remove("shown");
        this.dlg.bubble2El.classList.remove("shown");
        void this.dlg.bubble1El.offsetWidth;
        this.dlg.bubble1El.style.transition = "";
        this.dlg.bubble2El.style.transition = "";

        this.dlg.bubbleStep = 0;
        this.dlg.lastStepTime = performance.now();
        if (this.dlg.tapHintEl) this.dlg.tapHintEl.textContent = "Tap to continue";

        this.dlg.stageEl.classList.add("visible");
        this.dlg.stageEl.setAttribute("aria-hidden", "false");
        this.dlg.stageEl.style.opacity = "1";

        const chatSeq = Tween.sequence(this._token);
        chatSeq.appendInterval(0.18);
        chatSeq.appendCallback(() => {
          if (this.phase !== "opening_dialog") return;
          this.dlg.bubble1El.classList.add("shown");
          this.dlg.bubbleStep = 1;
          this.dlg.lastStepTime = performance.now();
          if (window.AudioSvc) AudioSvc.playSfx("ChatBubble", 0.65, 1.0);
        });
        // Comfortable reading pause before bubble 2 auto-appears; tapping advances immediately
        chatSeq.appendInterval(2.5);
        chatSeq.appendCallback(() => {
          if (this.phase !== "opening_dialog" || this.dlg.bubbleStep >= 2) return;
          this.dlg.bubble2El.classList.add("shown");
          this.dlg.bubbleStep = 2;
          this.dlg.lastStepTime = performance.now();
          if (this.dlg.tapHintEl) this.dlg.tapHintEl.textContent = "Tap to start!";
          if (window.AudioSvc) AudioSvc.playSfx("ChatBubble", 0.65, 1.08);
        });
        return;
      }
      this.dlg.stageEl.classList.add("visible");
      this.dlg.stageEl.setAttribute("aria-hidden", "false");
      this.dlg.stageEl.style.opacity = "1";
      if (this.dlg.wrapEl) {
        this.dlg.wrapEl.style.transform = "translateY(38px) scale(0.94)";
      }

      // Build step dots
      if (this.dlg.dotsEl) {
        this.dlg.dotsEl.innerHTML = DIALOG_LINES.map(
          (_, idx) => `<span class="lv1-dlg-dot${idx === 0 ? " active" : ""}"></span>`
        ).join("");
      }

      Tween.to({
        target: this._token,
        duration: 0.30,
        ease: Tween.Ease.OutBack,
        onUpdate: (v, raw) => {
          if (this.dlg.stageEl) this.dlg.stageEl.style.opacity = String(Math.min(1, raw * 2.2));
          if (this.dlg.wrapEl) {
            const ty = Tween.lerp(38, 0, v);
            const sc = Tween.lerp(0.94, 1.0, v);
            this.dlg.wrapEl.style.transform = `translateY(${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`;
          }
        },
        onComplete: () => {
          if (this.dlg.stageEl) this.dlg.stageEl.style.opacity = "1";
          if (this.dlg.wrapEl) this.dlg.wrapEl.style.transform = "translateY(0) scale(1)";
        },
      });

      this._showDialogLine(0);
    }

    _showDialogLine(idx) {
      const line = DIALOG_LINES[idx];
      if (!line) {
        this._finishOpeningToGameplay(this._game);
        return;
      }
      this.dlg.lineIdx = idx;
      this.dlg.fullText = line.text;
      this.dlg.charCount = 0;
      this.dlg.typeAccum = 0;
      this.dlg.lastTickChar = 0;
      this.dlg.typing = true;
      this.dlg.pose = line.pose;
      this.dlg.blinking = false;
      this.dlg.nextBlinkAt = this._clock + 1.8;

      if (this.dlg.speakerEl) this.dlg.speakerEl.textContent = line.speaker;
      if (this.dlg.textEl) this.dlg.textEl.textContent = "";
      if (this.dlg.nextCueEl) {
        this.dlg.nextCueEl.classList.remove("ready");
        this.dlg.nextCueEl.textContent = idx === DIALOG_LINES.length - 1 ? "Let's tidy! ▸" : "Tap ▼";
      }
      if (this.dlg.dotsEl) {
        const dots = this.dlg.dotsEl.querySelectorAll(".lv1-dlg-dot");
        dots.forEach((d, k) => d.classList.toggle("active", k === idx));
      }

      // Cheerful portrait bounce + floating emote on each new line
      this.dlg.popScale = 0.90;
      Tween.to({
        target: this._token,
        duration: 0.24,
        ease: Tween.Ease.OutBack,
        onUpdate: (v) => {
          this.dlg.popScale = Tween.lerp(0.90, 1.0, v);
        },
        onComplete: () => {
          this.dlg.popScale = 1.0;
        },
      });

      if (window.AudioSvc) AudioSvc.playSfx("UiOpen", 0.46, 1.04 + idx * 0.05);
      if (window.VFX && this.dlg.portraitCanvas && window.UI) {
        const pPos = UI.toLocalPos(this.dlg.portraitCanvas);
        VFX.playCuteEmote(pPos.x + 28, pPos.y - 44, line.emote, line.emoteColor, "#6A381F");
      }
    }

    _onDialogTap() {
      if (this.dlg.bubble1El && this.dlg.bubble2El) {
        const now = performance.now();
        // Small 220ms guard prevents accidental double-tap skipping a bubble before player sees it
        if (this.dlg.lastStepTime && now - this.dlg.lastStepTime < 220) return;

        if (!this.dlg.bubble1El.classList.contains("shown")) {
          Tween.killTarget(this._token);
          this.dlg.bubble1El.classList.add("shown");
          this.dlg.bubbleStep = 1;
          this.dlg.lastStepTime = now;
          if (window.AudioSvc) AudioSvc.playSfx("ChatBubble", 0.65, 1.0);
          return;
        }
        if (!this.dlg.bubble2El.classList.contains("shown")) {
          Tween.killTarget(this._token);
          this.dlg.bubble2El.classList.add("shown");
          this.dlg.bubbleStep = 2;
          this.dlg.lastStepTime = now;
          if (this.dlg.tapHintEl) this.dlg.tapHintEl.textContent = "Tap to start!";
          if (window.AudioSvc) AudioSvc.playSfx("ChatBubble", 0.65, 1.08);
          return;
        }
        if (window.AudioSvc) {
          AudioSvc.playSfx("ButtonClick", 0.80, 1.06);
          AudioSvc.playSfx("BasketAppear", 0.60, 1.04);
        }
        this._finishOpeningToGameplay(this._game);
        return;
      }

      if (this.dlg.typing) {
        this.dlg.typing = false;
        this.dlg.charCount = this.dlg.fullText.length;
        if (this.dlg.textEl) this.dlg.textEl.textContent = this.dlg.fullText;
        if (this.dlg.nextCueEl) this.dlg.nextCueEl.classList.add("ready");
        if (window.AudioSvc) AudioSvc.playSfx("ButtonClick", 0.45, 1.16);
        return;
      }

      if (this.dlg.lineIdx + 1 < DIALOG_LINES.length) {
        if (window.AudioSvc) AudioSvc.playSfx("ButtonClick", 0.68, 1.06);
        this._showDialogLine(this.dlg.lineIdx + 1);
      } else {
        if (window.AudioSvc) {
          AudioSvc.playSfx("ButtonClick", 0.80, 1.12);
          AudioSvc.playSfx("BasketAppear", 0.55, 1.08);
        }
        this._finishOpeningToGameplay(this._game);
      }
    }

    skipOpening() {
      if (!this._game) return;
      const game = this._game;
      Tween.killTarget(this._token);
      for (let i = 0; i < this._itemTokens.length; i++) {
        Tween.killTarget(this._itemTokens[i]);
      }
      this._itemTokens.length = 0;
      if (window.UI) UI.hideTutorial();

      for (let i = 0; i < game.roomItems.length; i++) {
        const it = game.roomItems[i];
        it.storyHidden = false;
        it.storyOffsetY = 0;
        it.storyShadowAlpha = 0;
        it.animScaleX = 1;
        it.animScaleY = 1;
        it.animAngleOffset = 0;
      }
      this.maya.visible = false;
      this._finishOpeningToGameplay(game);
    }

    _finishOpeningToGameplay(game) {
      if (!game || this.dlg.closing) return;
      this.dlg.closing = true;
      this.dlg.typing = false;
      Tween.killTarget(this._token);

      const finalize = () => {
        if (this.dlg.stageEl) {
          this.dlg.stageEl.classList.remove("visible");
          this.dlg.stageEl.style.opacity = "0";
          this.dlg.stageEl.setAttribute("aria-hidden", "true");
        }
        this.dlg.closing = false;
        this.phase = "inactive";

        // Slide HUD Top smoothly down into place without resetting room items or camera!
        if (window.UI && UI.hudTop) {
          UI.hudTop.style.transition = "transform 0.38s cubic-bezier(0.22, 1.22, 0.36, 1)";
          UI.boosterBar.style.transition = "transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)";
          UI.hudTop.style.transform = "translateY(0)";
          UI.boosterBar.style.transform = "translateY(0)";
          Tween.delayedCall(0.40, () => {
            if (!window.UI || !UI.hudTop) return;
            if (UI.hudTop.style.transform === "translateY(0)" || UI.hudTop.style.transform === "translateY(0px)") {
              UI.hudTop.style.transition = "";
              UI.hudTop.style.transform = "";
            }
            if (UI.boosterBar && (UI.boosterBar.style.transform === "translateY(0)" || UI.boosterBar.style.transform === "translateY(0px)")) {
              UI.boosterBar.style.transition = "";
              UI.boosterBar.style.transform = "";
            }
          });
        }

        game._resetIdleHint();
        Tween.delayedCall(0.42, () => {
          if (game.isPlaying && !game.levelEnded && game.currentLevel === 1) {
            game._startLevel1TapTutorial();
          }
        });
      };

      if (this.dlg.stageEl && this.dlg.stageEl.classList.contains("visible")) {
        Tween.to({
          target: this._token,
          duration: 0.24,
          ease: Tween.Ease.InQuad,
          onUpdate: (v) => {
            this.dlg.stageEl.style.opacity = String(1 - v);
            if (this.dlg.wrapEl) {
              this.dlg.wrapEl.style.transform = `translateY(${(v * 28).toFixed(1)}px) scale(${(1 - v * 0.05).toFixed(3)})`;
            }
          },
          onComplete: finalize,
        });
      } else {
        finalize();
      }
    }

    // ================= LEVEL 1 ENDING (PLAYFUL CAT IN CLEAN ROOM) =================
    playEnding(game, onReadyForWinDialog) {
      if (window.CatEndings && window.CatEndings.hasEnding(1)) {
        this.reset();
        window.CatEndings.playEnding(game, 1, onReadyForWinDialog);
        return;
      }
      this._ensureDOM();
      this.reset();
      this._game = game;
      this.phase = "ending_cat";
      this._clock = 0;

      const cat = this.cat;
      cat.visible = true;
      cat.rx = 388;
      cat.ry = -156;
      cat.roomH = 236;
      cat.jumpY = 0;
      cat.scaleX = 1;
      cat.scaleY = 1;
      cat.rotDeg = 0;
      cat.flipX = true;
      cat.alpha = 1;
      cat.pose = "pounce";
      cat.blinking = false;
      cat.blinkWindows = [
        [3.15, 3.32],
        [3.82, 3.98],
        [4.75, 4.92],
      ];

      const yarn = this.yarn;
      yarn.visible = true;
      yarn.rx = 396;
      yarn.ry = -152;
      yarn.roomSize = 88;
      yarn.jumpY = 0;
      yarn.rotDeg = 0;
      yarn.scaleX = 1;
      yarn.scaleY = 1;
      yarn.alpha = 1;

      const seq = Tween.sequence(this._token);

      // Soft sparkle chime as the clean room opens up
      seq.insertCallback(0.20, () => {
        if (window.AudioSvc) AudioSvc.playSfx("CoinAppear", 0.50, 1.15);
      });

      // Yarn ball hops off the sunny window sill (right) onto the wooden desk (0.22s -> 0.56s), then rolls along desk center left (0.56s -> 1.38s)
      seq.insert(0.22, {
        duration: 0.34,
        ease: Tween.Ease.Linear,
        onUpdate: (_, raw) => {
          yarn.rx = Tween.lerp(396, 105, raw);
          yarn.ry = Tween.lerp(-152, -66, raw);
          yarn.rotDeg = -raw * 210;
          yarn.jumpY = 4 * 66 * raw * (1 - raw);
        },
        onComplete: () => {
          yarn.jumpY = 0;
        },
      });
      seq.insert(0.56, {
        duration: 0.82,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v, raw) => {
          yarn.rx = Tween.lerp(105, -182, v);
          yarn.ry = Tween.lerp(-66, -195, v);
          yarn.rotDeg = -(210 + v * 360);
          const decay = Math.max(0, 1 - raw * 0.88);
          yarn.jumpY = Math.abs(Math.sin(raw * Math.PI * 2.5)) * 42 * decay;
        },
        onComplete: () => {
          yarn.jumpY = 0;
        },
      });

      // Helper to append a gravity-true parabolic hop with planted grounded paws (zero foot sliding!)
      const addHop = (atSec, x0, y0, x1, y1, hopHeight, airDur, landDur) => {
        seq.insert(atSec, {
          duration: airDur,
          ease: Tween.Ease.Linear,
          onStart: () => {
            cat.pose = "pounce";
            cat.rx = x0;
            cat.ry = y0;
            if (window.AudioSvc) AudioSvc.playSfx("CatHop", 0.42, 1.02);
          },
          onUpdate: (_, u) => {
            cat.rx = Tween.lerp(x0, x1, u);
            cat.ry = Tween.lerp(y0, y1, u);
            cat.jumpY = 4 * hopHeight * u * (1 - u);
            cat.rotDeg = Tween.lerp(-12, 9, u);
            cat.scaleX = Tween.lerp(0.95, 1.03, Math.sin(u * Math.PI));
            cat.scaleY = Tween.lerp(1.06, 0.97, Math.sin(u * Math.PI));
          },
          onComplete: () => {
            cat.rx = x1;
            cat.ry = y1;
            cat.jumpY = 0;
            cat.rotDeg = 0;
            cat.pose = "play";
            if (window.VFX) {
              const p = game.roomToScreen(x1, y1 + 12);
              VFX.playItemLandDust(p.x, p.y, 36);
            }
          },
        });
        seq.insert(atSec + airDur, {
          duration: landDur,
          ease: Tween.Ease.OutQuad,
          onUpdate: (v) => {
            // Feet stay 100% planted at (x1, y1) during cushion squash & push-off!
            const sq = Math.sin(v * Math.PI);
            cat.scaleX = 1 + sq * 0.13;
            cat.scaleY = 1 - sq * 0.12;
          },
          onComplete: () => {
            cat.scaleX = 1;
            cat.scaleY = 1;
          },
        });
      };

      // 3 graceful kitten hops: sunny window sill (right) -> upper-right desk -> desk center chasing the yarn ball (0.42s -> 1.54s)
      addHop(0.42, 388, -156, 68, -74, 84, 0.28, 0.10);
      addHop(0.80, 68, -74, -32, -114, 62, 0.26, 0.10);
      addHop(1.16, -32, -114, -110, -156, 58, 0.26, 0.12);

      // Playful crouch wiggle & paw-bat on the yarn ball right on the clean wooden desktop (1.54s -> 1.96s)
      seq.insert(1.54, {
        duration: 0.42,
        ease: Tween.Ease.InOutSine,
        onStart: () => {
          cat.pose = "play";
        },
        onUpdate: (_, raw) => {
          const wig = Math.sin(raw * Math.PI * 3);
          cat.scaleX = 1 + wig * 0.08;
          cat.scaleY = 1 - wig * 0.07;
          cat.rotDeg = -wig * 3.8;
        },
        onComplete: () => {
          cat.scaleX = 1;
          cat.scaleY = 1;
          cat.rotDeg = 0;
        },
      });

      // Yarn ball gets batted playfully down-left along the isometric desk surface at 1.74s!
      seq.insertCallback(1.74, () => {
        if (window.AudioSvc) AudioSvc.playSfx("CatSwat", 0.58, 1.00);
        if (window.VFX) {
          const yp = game.roomToScreen(yarn.rx, yarn.ry + 34);
          VFX.playEnterStars(yp.x, yp.y, 4, 0.68, false);
          const cp = game.roomToScreen(cat.rx - 12, cat.ry + cat.roomH + 16);
          VFX.playCuteEmote(cp.x, cp.y, "♪", "#FFB74D", "#6A381F");
        }
      });
      seq.insert(1.74, {
        duration: 0.78,
        ease: Tween.Ease.OutCubic,
        onUpdate: (v, raw) => {
          yarn.rx = Tween.lerp(-182, -258, v);
          yarn.ry = Tween.lerp(-195, -238, v);
          yarn.rotDeg = -(570 + v * 260);
          yarn.jumpY = Math.sin(raw * Math.PI) * 26 * (1 - raw * 0.5);
        },
        onComplete: () => {
          yarn.jumpY = 0;
        },
      });

      // Joyful celebration pounce & playful second wiggle on the desk before sitting (1.98s -> 2.76s)
      addHop(1.98, -110, -156, -150, -178, 70, 0.30, 0.12);
      seq.insert(2.40, {
        duration: 0.32,
        ease: Tween.Ease.InOutSine,
        onUpdate: (_, raw) => {
          const w = Math.sin(raw * Math.PI * 2);
          cat.scaleX = 1 + w * 0.06;
          cat.scaleY = 1 - w * 0.05;
          cat.rotDeg = -w * 3.0;
        },
        onComplete: () => {
          cat.scaleX = 1;
          cat.scaleY = 1;
          cat.rotDeg = 0;
        },
      });

      // Settle into charming innocent sit right in the center of the clean wooden desktop (2.74s -> 4.38s)
      seq.insertCallback(2.74, () => {
        cat.pose = "sit";
        cat.flipX = false;
        cat.rx = -142;
        cat.ry = -174;
        if (window.AudioSvc) AudioSvc.playSfx("CatMeow", 0.56, 1.0);
        if (window.VFX) {
          const cp = game.roomToScreen(cat.rx, cat.ry + cat.roomH + 22);
          VFX.playCuteEmote(cp.x + 14, cp.y, "♥", "#FF7892", "#6A381F");
          VFX.playEnterStars(cp.x - 12, cp.y + 18, 5, 0.74, false);
        }
        Tween.punch(this._token, 0.28, (w) => {
          cat.scaleX = 1 + w * 0.11;
          cat.scaleY = 1 - w * 0.10;
        }, () => {
          cat.scaleX = 1;
          cat.scaleY = 1;
        });
      });

      seq.insertCallback(3.60, () => {
        if (window.VFX) {
          const cp = game.roomToScreen(cat.rx - 18, cat.ry + cat.roomH + 14);
          VFX.playCuteEmote(cp.x, cp.y, "✦", "#FFE066", "#6A381F");
        }
      });

      // At 4.38s, trigger ALL CLEAR over the clean room while kitten stays sitting happily, then hand off to Win screen
      seq.insertCallback(4.38, () => {
        this.phase = "ending_clear";
        if (window.AudioSvc) {
          AudioSvc.playSfx("LevelWin", 0.9);
          AudioSvc.vibrate(35);
        }
        if (window.VFX) {
          VFX.playRoomClear(game.t("ROOM_CLEAR", "ALL CLEAR"), () => {
            this.reset();
            if (onReadyForWinDialog) onReadyForWinDialog();
          });
        } else {
          this.reset();
          if (onReadyForWinDialog) onReadyForWinDialog();
        }
      });
    }

    // ================= FRAME UPDATE & CANVAS RENDERING =================
    update(game, dt) {
      if (this.phase === "inactive") return;
      this._clock += dt;

      // Room Maya idle blink & cue decay
      if (this.maya.visible) {
        if (this.maya.shockTimer > 0) this.maya.shockTimer = Math.max(0, this.maya.shockTimer - dt);
        if (this.maya.cuePunch > 0) this.maya.cuePunch = Math.max(0, this.maya.cuePunch - dt * 3.2);
        if (this.maya.pose === "idle") {
          if (!this.maya.blinking && this._clock >= this.maya.nextBlinkAt) {
            this.maya.blinking = true;
            this.maya.blinkEndAt = this._clock + 0.13;
          } else if (this.maya.blinking && this._clock >= this.maya.blinkEndAt) {
            this.maya.blinking = false;
            this.maya.nextBlinkAt = this._clock + 2.6 + Math.random() * 1.4;
          }
        } else {
          this.maya.blinking = false;
        }
      }

      // Dialog typewriter + animated portrait canvas
      if (this.phase === "opening_dialog") {
        if (this.dlg.typing) {
          this.dlg.typeAccum += dt * 28;
          const nextCount = Math.min(this.dlg.fullText.length, Math.floor(this.dlg.typeAccum));
          if (nextCount !== this.dlg.charCount) {
            this.dlg.charCount = nextCount;
            if (this.dlg.textEl) {
              this.dlg.textEl.textContent = this.dlg.fullText.slice(0, this.dlg.charCount);
            }
            if (this.dlg.charCount - this.dlg.lastTickChar >= 4) {
              this.dlg.lastTickChar = this.dlg.charCount;
              if (window.AudioSvc) {
                AudioSvc.playSfx("DialogTick", 0.24, 0.97 + (this.dlg.charCount % 3) * 0.03);
              }
            }
          }
          if (this.dlg.charCount >= this.dlg.fullText.length) {
            this.dlg.typing = false;
            if (this.dlg.nextCueEl) this.dlg.nextCueEl.classList.add("ready");
          }
        }

        if (!this.dlg.blinking && this._clock >= this.dlg.nextBlinkAt) {
          this.dlg.blinking = true;
          this.dlg.blinkEndAt = this._clock + 0.13;
        } else if (this.dlg.blinking && this._clock >= this.dlg.blinkEndAt) {
          this.dlg.blinking = false;
          this.dlg.nextBlinkAt = this._clock + 2.5 + Math.random() * 1.3;
        }

        this._renderDialogPortrait(game);
      }

      // Ending kitten scheduled blinks
      if (this.cat.visible && this.cat.pose === "sit") {
        let inBlink = false;
        for (let i = 0; i < this.cat.blinkWindows.length; i++) {
          const w = this.cat.blinkWindows[i];
          if (this._clock >= w[0] && this._clock <= w[1]) {
            inBlink = true;
            break;
          }
        }
        this.cat.blinking = inBlink;
      } else {
        this.cat.blinking = false;
      }
    }

    _img(game, path) {
      return (game && game.images && game.images[path]) || null;
    }

    _renderDialogPortrait(game) {
      const cv = this.dlg.portraitCanvas;
      const ctx = this.dlg.portraitCtx;
      if (!cv || !ctx) return;

      const cw = cv.width;
      const ch = cv.height;
      ctx.clearRect(0, 0, cw, ch);

      let spritePath = "art/story/maya_idle.png";
      let isFullBody = true;
      if (this.dlg.pose === "surprised") {
        spritePath = "art/story/maya_surprised.png";
        isFullBody = true;
      } else if (this.dlg.pose === "plead") {
        spritePath = this.dlg.blinking
          ? "art/story/maya_plead_blink.png"
          : "art/story/maya_plead.png";
        isFullBody = false;
      } else {
        spritePath = this.dlg.blinking
          ? "art/story/maya_idle_blink.png"
          : "art/story/maya_idle.png";
        isFullBody = true;
      }

      const im = this._img(game, spritePath) || this._img(game, "art/story/maya_idle.png");
      if (!im || !im.naturalWidth) return;

      const breath = Math.sin(this._clock * 2.8);
      const talkBob = this.dlg.typing ? Math.abs(Math.sin(this._clock * 18)) * 4.5 : 0;
      const scX = this.dlg.popScale * (1 - breath * 0.010);
      const scY = this.dlg.popScale * (1 + breath * 0.015);
      const swayRad = (Math.sin(this._clock * 1.5) * 1.1 * Math.PI) / 180;

      ctx.save();
      ctx.translate(cw * 0.48, ch * 0.98 - talkBob);
      ctx.rotate(swayRad);
      ctx.scale(scX, scY);

      if (isFullBody) {
        // Crop upper 45.5% of full-body Maya so her head & shoulders match waist-up portrait scale 1:1
        const srcH = Math.round(im.naturalHeight * 0.455);
        const srcW = im.naturalWidth;
        const dstH = ch * 0.92;
        const dstW = dstH * (srcW / Math.max(1, srcH));
        ctx.drawImage(im, 0, 0, srcW, srcH, -dstW * 0.5, -dstH, dstW, dstH);
      } else {
        const srcW = im.naturalWidth;
        const srcH = im.naturalHeight;
        const dstH = ch * 0.92;
        const dstW = dstH * (srcW / Math.max(1, srcH));
        ctx.drawImage(im, 0, 0, srcW, srcH, -dstW * 0.5, -dstH, dstW, dstH);
      }
      ctx.restore();
    }

    renderRoomActors(game, ctx, cx, cy, s) {
      if (this.phase === "inactive") return;

      // 1. Opening Maya in empty/messy room
      if (this.maya.visible && this.maya.alpha > 0.01) {
        this._drawRoomMaya(game, ctx, cx, cy, s);
      }

      // 2. Ending Yarn Ball & Playful Kitten in clean room
      if (this.yarn.visible || this.cat.visible) {
        // Draw in depth order (higher ry is further back in room)
        const yarnBehind = this.yarn.ry >= this.cat.ry;
        if (yarnBehind) {
          if (this.yarn.visible) this._drawYarnBall(game, ctx, cx, cy, s);
          if (this.cat.visible) this._drawRoomCat(game, ctx, cx, cy, s);
        } else {
          if (this.cat.visible) this._drawRoomCat(game, ctx, cx, cy, s);
          if (this.yarn.visible) this._drawYarnBall(game, ctx, cx, cy, s);
        }
      }
    }

    _drawFloorShadow(ctx, x, y, radiusX, radiusY, alpha) {
      if (alpha <= 0.005 || radiusX <= 1) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, Math.max(0.2, radiusY / radiusX));
      const g = ctx.createRadialGradient(0, 0, radiusX * 0.1, 0, 0, radiusX);
      g.addColorStop(0, `rgba(92, 44, 16, ${alpha.toFixed(3)})`);
      g.addColorStop(0.65, `rgba(108, 54, 22, ${(alpha * 0.55).toFixed(3)})`);
      g.addColorStop(1, "rgba(108, 54, 22, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, radiusX, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawRoomMaya(game, ctx, cx, cy, s) {
      const m = this.maya;
      const spritePath =
        m.pose === "surprised"
          ? "art/story/maya_surprised.png"
          : m.blinking
          ? "art/story/maya_idle_blink.png"
          : "art/story/maya_idle.png";
      const im = this._img(game, spritePath) || this._img(game, "art/story/maya_idle.png");
      if (!im || !im.naturalWidth) return;

      const footX = cx + m.rx * s;
      const footY = cy - m.ry * s;
      const dh = m.roomH * s;
      const dw = dh * (im.naturalWidth / Math.max(1, im.naturalHeight));

      // Interactive floor ripple rings while waiting for player tap (sized cleanly to the rug under Maya's shoes)
      if (this.phase === "opening_wait_tap") {
        for (let r = 0; r < 2; r++) {
          const u = (this._clock * 0.68 + r * 0.5) % 1;
          const rx = dw * (0.28 + u * 0.30) * (1 + m.cuePunch * 0.16);
          const ry = rx * 0.34;
          const a = (1 - u) * 0.52 * m.alpha;
          ctx.save();
          ctx.strokeStyle = `rgba(255, 245, 200, ${a.toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(footX, footY - 4 * s, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Soft contact shadow on wooden floor (shrinks slightly when jumping)
      const jumpRatio = Math.max(0.55, 1 - m.jumpY / 180);
      this._drawFloorShadow(ctx, footX, footY - 3 * s, dw * 0.42 * jumpRatio, dw * 0.14 * jumpRatio, 0.24 * m.alpha * jumpRatio);

      // Idle breathing + gentle sway anchored strictly at feet
      const breath = m.pose === "idle" ? Math.sin(this._clock * 2.5) : Math.sin(this._clock * 5.0) * 0.4;
      const swayDeg = m.pose === "idle" ? Math.sin(this._clock * 1.25) * 0.85 : 0;
      const totalScaleX = m.scaleX * (1 - breath * 0.009);
      const totalScaleY = m.scaleY * (1 + breath * 0.016);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, m.alpha));
      ctx.translate(footX, footY - m.jumpY * s);
      ctx.rotate(((m.rotDeg + swayDeg) * Math.PI) / 180);
      ctx.scale(totalScaleX, totalScaleY);

      // Subtle warm cream interactive rim highlight while waiting for tap
      if (this.phase === "opening_wait_tap") {
        const glowPulse = 0.5 + 0.5 * Math.sin(this._clock * 4.5);
        ctx.shadowColor = `rgba(255, 242, 186, ${(0.38 + glowPulse * 0.32).toFixed(2)})`;
        ctx.shadowBlur = 10 + glowPulse * 6;
      }

      ctx.drawImage(im, -dw * 0.5, -dh, dw, dh);
      ctx.restore();

      // Cute floating speech/exclamation cue bubble above Maya's head while waiting for tap
      if (this.phase === "opening_wait_tap" && m.alpha > 0.25) {
        const bob = Math.sin(this._clock * 3.8) * 4.5;
        const punchSc = 1 + Math.sin(m.cuePunch * Math.PI) * 0.22;
        const bx = footX + dw * 0.22;
        const by = footY - dh - 22 + bob;

        ctx.save();
        ctx.globalAlpha = m.alpha;
        ctx.translate(bx, by);
        ctx.scale(punchSc, punchSc);

        const bw = 54;
        const bh = 34;
        const br = 14;
        ctx.fillStyle = "#FFFAF0";
        ctx.strokeStyle = "#8C5D3C";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, br);
        ctx.fill();
        ctx.stroke();

        // Small speech tail
        ctx.fillStyle = "#FFFAF0";
        ctx.beginPath();
        ctx.moveTo(-10, bh * 0.5 - 1.5);
        ctx.lineTo(-16, bh * 0.5 + 8);
        ctx.lineTo(-2, bh * 0.5 - 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#8C5D3C";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-10, bh * 0.5 - 1);
        ctx.lineTo(-16, bh * 0.5 + 8);
        ctx.lineTo(-2, bh * 0.5 - 1);
        ctx.stroke();

        // Cozy dots + exclamation inside bubble
        ctx.font = "900 16px 'BangoPro', 'Nunito', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#D4725C";
        ctx.fillText("💬 !", 0, 1);
        ctx.restore();
      }

      // Comic surprise radial lines right after Maya is tapped
      if (m.shockTimer > 0.01) {
        const u = Math.min(1, m.shockTimer / 0.85);
        const headY = footY - m.jumpY * s - dh * 0.86;
        ctx.save();
        ctx.globalAlpha = u * m.alpha;
        ctx.strokeStyle = "#FFAE52";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        const angles = [-2.5, -2.0, -1.1, -0.6];
        for (let i = 0; i < angles.length; i++) {
          const a = angles[i];
          const r0 = dw * 0.36;
          const r1 = r0 + 11 + (1 - u) * 5;
          ctx.beginPath();
          ctx.moveTo(footX + Math.cos(a) * r0, headY + Math.sin(a) * r0);
          ctx.lineTo(footX + Math.cos(a) * r1, headY + Math.sin(a) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }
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

    _drawRoomCat(game, ctx, cx, cy, s) {
      const c = this.cat;
      let path = "art/story/cat_sit.png";
      if (c.pose === "pounce") path = "art/story/cat_pounce.png";
      else if (c.pose === "play") path = "art/story/cat_play.png";
      else path = c.blinking ? "art/story/cat_sit_blink.png" : "art/story/cat_sit.png";

      const im = this._img(game, path) || this._img(game, "art/story/cat_sit.png");
      if (!im || !im.naturalWidth) return;

      const footX = cx + c.rx * s;
      const footY = cy - c.ry * s;
      const dh = c.roomH * s;
      const dw = dh * (im.naturalWidth / Math.max(1, im.naturalHeight));

      const jumpRatio = Math.max(0.45, 1 - c.jumpY / 150);
      this._drawFloorShadow(ctx, footX, footY - 2 * s, dw * 0.44 * jumpRatio, dw * 0.15 * jumpRatio, 0.23 * c.alpha * jumpRatio);

      let breathX = 1;
      let breathY = 1;
      let idleSwayDeg = 0;
      if (c.pose === "sit") {
        const b = Math.sin(this._clock * 3.4);
        breathX = 1 - b * 0.015;
        breathY = 1 + b * 0.022;
        idleSwayDeg = Math.sin(this._clock * 2.1) * 2.8;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha));
      ctx.translate(footX, footY - c.jumpY * s);
      ctx.rotate(((c.rotDeg + idleSwayDeg) * Math.PI) / 180);
      ctx.scale((c.flipX ? -1 : 1) * c.scaleX * breathX, c.scaleY * breathY);
      ctx.drawImage(im, -dw * 0.5, -dh, dw, dh);
      ctx.restore();
    }
  }

  window.Lv1Story = new Level1StoryDirector();
})();
