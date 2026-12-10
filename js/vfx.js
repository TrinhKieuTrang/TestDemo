// Hệ thống VFX 1:1 chuẩn Tiny Room (libil2cpp + Prefab + Video gGb-4gTF7-I):
// TouchEffect, PickCheckmark, BlockedCross, Ribbon+Star ItemFlyTrail, ItemFlyShadow,
// BasketComplete (0 đen nền), Praise/Emoji/OnFire, Magnifier/MagicWand FX, RoomClear (arch chuẩn), Confetti & Coin 3D Spin
(function () {
  "use strict";

  const CONFETTI_COLORS = [
    "#FF9EB5", "#FFE082", "#9BE5C8", "#9DD8FF", "#CBB6FF", "#FFB79A", "#FFF4C2"
  ];

  const DREAMORY_PASTELS = [
    "#FF9EB5", "#FFE082", "#9BE5C8", "#CBB6FF", "#9DD8FF", "#FFB79A", "#FFF8DC"
  ];
  const DREAMORY_STROKE_WARM = "#8F656C";
  const DREAMORY_SHADOW_SOFT = "#6E4E5E";

  // Bảng màu Cozy Cat Paw đồng bộ với art/new_ui (carton mật ong, đệm chân mèo hồng đào, kem bơ, viền nâu cacao ấm)
  const PAW_PALETTE = [
    { top: "#FFB5C8", bot: "#FF7D9E", stroke: "#864632" }, // Hồng đệm mèo
    { top: "#FFE89E", bot: "#FFC15E", stroke: "#8A4D22" }, // Vàng mật ong
    { top: "#FFD0B0", bot: "#FF9B71", stroke: "#8A482A" }, // Đào carton ấm
    { top: "#B6F0D8", bot: "#6DD4AD", stroke: "#3B7A63" }, // Bạc hà dịu
  ];
  const PAW_CREAM_HALO = "#FFFDF6";
  const PAW_STROKE_WARM = "#7E4526";

  class VFXEngine {
    constructor() {
      this.canvas = null;
      this.ctx = null;
      this.dlgCanvas = null;
      this.dlgCtx = null;
      this.w = 430;
      this.h = 840;
      this.dpr = 1;
      this.images = {};

      this.particles = [];
      this.dlgParticles = [];
      this.flyers = [];
      this.banners = [];
      this.ribbons = [];
      this.confettiActive = false;
      this.confettiTimer = 0;
      this.dlgAmbient = null;
      this.roomClearState = null;
      this._tintCanvas = document.createElement("canvas");
      this._tintCtx = this._tintCanvas.getContext("2d");
    }

    init(canvas, dlgCanvas, imageMap) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.dlgCanvas = dlgCanvas;
      this.dlgCtx = dlgCanvas.getContext("2d");
      this.images = imageMap || {};
      this.resize();
      // Bắt chạm toàn màn hình để effect chạm luôn hiện ở layer trên cùng (cả trên HUD/popup)
      if (!this._touchBound) {
        this._touchBound = true;
        document.addEventListener(
          "pointerdown",
          (e) => {
            if (e.button && e.button !== 0) return;
            if (e.target && e.target.closest && e.target.closest("#cheat-panel, .cheat-panel")) return;
            const host = this.dlgCanvas || this.canvas;
            if (!host) return;
            const r = host.getBoundingClientRect();
            const lx = e.clientX - r.left;
            const ly = e.clientY - r.top;
            if (lx >= 0 && ly >= 0 && lx <= r.width && ly <= r.height) {
              this.playTouch(lx, ly);
            }
          },
          { capture: true, passive: true }
        );
      }
    }

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.w = Math.max(320, rect.width || 394);
      this.h = Math.max(480, rect.height || 854);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      for (const c of [this.canvas, this.dlgCanvas]) {
        if (!c) continue;
        c.width = Math.round(this.w * this.dpr);
        c.height = Math.round(this.h * this.dpr);
      }
    }

    clearAll() {
      this.particles.length = 0;
      this.dlgParticles.length = 0;
      this.flyers.length = 0;
      this.banners.length = 0;
      this.ribbons.length = 0;
      this.confettiActive = false;
      this.roomClearState = null;
    }

    img(path) {
      return this.images[path] || null;
    }

    // 1 Unity UI world unit (UICamera orthographicSize = 5.0 -> H_world = 10.0)
    u() {
      return this.h / 10.0;
    }

    // Draw upward-arched 3D Bango text (1:1 s_0257.jpg ALL CLEAR, s_1086.jpg PERFECT! & Dialog Ribbons!)
    drawArchedText(ctx, text, cx, cy, fontSize, scale = 1, alpha = 1, archHeight = 13) {
      if (!text || alpha <= 0.01 || scale <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.font = `${fontSize}px 'Poetsen One', 'Baloo2', 'Nunito', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;

      const chars = text.split("");
      const widths = chars.map((c) => ctx.measureText(c).width * 0.98);
      const totalW = widths.reduce((a, b) => a + b, 0);
      let cursorX = -totalW * 0.5;

      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const cw = widths[i];
        const lx = cursorX + cw * 0.5;
        const norm = totalW > 1 ? lx / (totalW * 0.5) : 0;
        const arcY = (norm * norm - 0.35) * archHeight;
        const rot = norm * 0.11;

        ctx.save();
        ctx.translate(lx, arcY);
        ctx.rotate(rot);

        ctx.strokeStyle = "#6E3E4B";
        ctx.lineWidth = Math.max(5.5, fontSize * 0.21);
        ctx.strokeText(ch, 0, Math.max(2.2, fontSize * 0.08));

        ctx.strokeStyle = "#C97184";
        ctx.lineWidth = Math.max(4.6, fontSize * 0.17);
        ctx.strokeText(ch, 0, 0);

        const g = ctx.createLinearGradient(0, -fontSize * 0.52, 0, fontSize * 0.52);
        g.addColorStop(0, "#FFFFFF");
        g.addColorStop(0.58, "#FFF8EE");
        g.addColorStop(1, "#FFE4C8");
        ctx.fillStyle = g;
        ctx.fillText(ch, 0, 0);
        ctx.restore();

        cursorX += cw;
      }
      ctx.restore();
    }

    playTouch(x, y) {
      const now = performance.now();
      if (this._lastTouchMs && now - this._lastTouchMs < 65 && Math.hypot(x - this._lastTouchX, y - this._lastTouchY) < 18) {
        return;
      }
      this._lastTouchMs = now;
      this._lastTouchX = x;
      this._lastTouchY = y;

      // Luôn vẽ lên layer trên cùng (dialog-vfx-canvas, z-index: 200)
      const list = this.dlgCtx ? this.dlgParticles : this.particles;
      const u = this.u();
      const baseAngle = Math.random() * Math.PI * 2;

      // 1. Vòng tròn liền nét mảnh, sáng trong & gọn gàng (thoáng tâm, không che đồ vật)
      list.push({
        kind: "cat_touch_ripple",
        x,
        y,
        age: 0,
        life: 0.28,
        r0: u * 0.055,
        r1: u * 0.28,
        lineW0: 1.8,
        alpha0: 0.74,
      });

      // 2. 6 dấu chân mèo bé xinh màu pastel macaron trong trẻo (rõ 4 ngón, không nặng nét)
      const pastelPawPals = [
        { top: "#FFE5F1", bot: "#FFA8CE", stroke: "#FFF9FC", glow: "rgba(255, 188, 224, 0.85)" }, // Hồng phấn
        { top: "#FFF9CE", bot: "#FFE07D", stroke: "#FFFDF2", glow: "rgba(255, 238, 155, 0.88)" }, // Vàng bơ
        { top: "#DAFFF2", bot: "#8EEDD0", stroke: "#F5FFFB", glow: "rgba(165, 250, 225, 0.84)" }, // Bạc hà sữa
        { top: "#DEF3FF", bot: "#96D6FF", stroke: "#F5FBFF", glow: "rgba(175, 228, 255, 0.85)" }, // Baby blue
        { top: "#F2E4FF", bot: "#CCA4FF", stroke: "#FBF7FF", glow: "rgba(218, 185, 255, 0.85)" }, // Tím lilac
        { top: "#FFE8D6", bot: "#FFB994", stroke: "#FFF9F5", glow: "rgba(255, 208, 178, 0.85)" }, // Đào sữa
      ];
      const palOffset = Math.floor(Math.random() * pastelPawPals.length);

      // 3 dấu chân mèo pastel chính bé gọn (r0 ~ 0.064-0.074u)
      for (let i = 0; i < 3; i++) {
        const a = baseAngle + (i / 3) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const pal = pastelPawPals[(palOffset + i * 2) % pastelPawPals.length];
        list.push({
          kind: "cat_touch_paw_sparkle",
          x,
          y,
          angle: a,
          dist0: u * 0.08,
          dist1: u * (0.25 + Math.random() * 0.06),
          r0: u * (0.064 + Math.random() * 0.010),
          rot0: a + Math.PI * 0.5 + (Math.random() - 0.5) * 0.3,
          vrot: (i % 2 === 0 ? 1 : -1) * (0.75 + Math.random() * 0.5),
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          glowColor: pal.glow,
          twinklePhase: Math.random() * Math.PI * 2,
          delay: i * 0.012,
          age: 0,
          life: 0.34 + Math.random() * 0.04,
          alpha0: 0.96,
        });
      }

      // 3 dấu chân mèo pastel tí hon xen kẽ (r0 ~ 0.048-0.056u)
      for (let i = 0; i < 3; i++) {
        const a = baseAngle + ((i + 0.5) / 3) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const pal = pastelPawPals[(palOffset + i * 2 + 1) % pastelPawPals.length];
        list.push({
          kind: "cat_touch_paw_sparkle",
          x,
          y,
          angle: a,
          dist0: u * 0.11,
          dist1: u * (0.30 + Math.random() * 0.06),
          r0: u * (0.048 + Math.random() * 0.008),
          rot0: a + Math.PI * 0.5 + (Math.random() - 0.5) * 0.4,
          vrot: (i % 2 === 0 ? -1 : 1) * (0.95 + Math.random() * 0.5),
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          glowColor: pal.glow,
          twinklePhase: Math.random() * Math.PI * 2,
          delay: 0.02 + i * 0.015,
          age: 0,
          life: 0.30 + Math.random() * 0.04,
          alpha0: 0.90,
        });
      }

      // 3. 5 tia sao kim tuyến siêu mảnh rực sáng xen kẽ giúp hiệu ứng thật lung linh lấp lánh
      const glintColors = ["#FFFFFF", "#FFF7C2", "#FFE2F2", "#E2F7FF", "#FFFFFF"];
      for (let i = 0; i < 5; i++) {
        const a = baseAngle + ((i + 0.3) / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        list.push({
          kind: "cat_touch_sparkle",
          x,
          y,
          angle: a,
          dist0: u * 0.07,
          dist1: u * (0.26 + Math.random() * 0.10),
          r0: u * (0.032 + Math.random() * 0.016),
          rot0: Math.random() * Math.PI * 0.5,
          vrot: (i % 2 === 0 ? 1 : -1) * (1.5 + Math.random() * 0.8),
          color: glintColors[i % glintColors.length],
          glowColor: "rgba(255, 245, 195, 0.82)",
          twinklePhase: Math.random() * Math.PI * 2,
          delay: 0.01 + i * 0.014,
          age: 0,
          life: 0.28 + Math.random() * 0.06,
          alpha0: 0.98,
        });
      }
    }

    playPickCheckmark(x, y) {
      const u = this.u();
      // Vòng cung nét đứt vàng mật ong mở rộng thoáng quanh item
      this.particles.push({
        kind: "paw_dashed_ring",
        x,
        y,
        age: 0,
        life: 0.36,
        r0: u * 0.10,
        r1: u * 0.46,
        segs: 6,
        segSpan: Math.PI * 0.18,
        rot0: Math.random() * Math.PI,
        vrot: 1.25,
        lineW0: 3.2,
        color: "#FFD86E",
        haloColor: PAW_CREAM_HALO,
        alpha0: 0.92,
      });

      // Dấu chân mèo đóng dấu nảy đàn hồi (bàn chân mèo lông kem viền nâu #5E2E0E + đệm hồng đào, nổi bật chuẩn art lv1)
      const tilt = (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.10);
      this.particles.push({
        kind: "paw_stamp",
        x,
        y,
        baseY: y,
        risePx: u * 0.18,
        rot0: tilt * 1.4,
        rot1: -tilt * 0.35,
        r0: u * 0.165,
        topColor: "#FF9EB8",
        botColor: "#FF789B",
        strokeColor: "#5E2E0E",
        age: 0,
        life: 0.44,
      });

      // 3 dấu chân mèo tí hon bung hình vòm lên trên
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI * 0.5 + (i - 1) * 0.78 + (Math.random() - 0.5) * 0.22;
        const spd = u * (0.62 + Math.random() * 0.26);
        const pal = PAW_PALETTE[(i + 1) % PAW_PALETTE.length];
        this.particles.push({
          kind: "paw_print",
          x: x + Math.cos(a) * u * 0.10,
          y: y + Math.sin(a) * u * 0.10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.12,
          drag: 3.8,
          gravity: u * 0.22,
          rot: a + Math.PI * 0.5,
          vrot: (i - 1) * 0.9,
          r0: u * (0.068 + (i === 1 ? 0.016 : 0)),
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          halo: true,
          delay: 0.02 + i * 0.018,
          age: 0,
          life: 0.44 + Math.random() * 0.06,
        });
      }

      // 5 giọt sáng mật ong & kem bắn tỏa xung quanh
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5 + (Math.random() - 0.5) * 0.24;
        const spd = u * (0.76 + Math.random() * 0.30);
        this.particles.push({
          kind: "paw_spark_drop",
          x: x + Math.cos(a) * u * 0.08,
          y: y + Math.sin(a) * u * 0.08,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.06,
          drag: 4.4,
          gravity: u * 0.10,
          len0: u * (0.12 + Math.random() * 0.03),
          thick0: u * 0.036,
          color: i % 2 === 0 ? "#FFE27A" : "#FFF8DC",
          strokeColor: PAW_STROKE_WARM,
          delay: i * 0.012,
          age: 0,
          life: 0.34 + Math.random() * 0.06,
        });
      }
    }

    // Hiệu ứng miệng/nắp hộp order bắn phụt khi item chui lọt vào hộp (Theme Chân Mèo)
    playBasketMouthBurst(x, y, scale = 1.0) {
      const u = this.u();
      // 1. Lóe sáng vòm mật ong từ khe miệng hộp
      this.particles.push({
        kind: "paw_mouth_glow",
        x,
        y: y - u * 0.02 * scale,
        rx0: u * 0.18 * scale,
        rx1: u * 0.56 * scale,
        ry0: u * 0.08 * scale,
        ry1: u * 0.28 * scale,
        alpha0: 0.85,
        age: 0,
        life: 0.34,
      });

      // 2. Hai vòng sóng elip bung lên từ miệng hộp
      for (let k = 0; k < 2; k++) {
        this.particles.push({
          kind: "paw_mouth_ripple",
          x,
          y: y - u * 0.01 * scale,
          vy: -u * (0.28 + k * 0.16) * scale,
          rx0: u * (0.16 + k * 0.04) * scale,
          rx1: u * (0.48 + k * 0.14) * scale,
          ry0: u * 0.06 * scale,
          ry1: u * (0.15 + k * 0.04) * scale,
          lineW0: (3.0 - k * 0.6) * scale,
          color: k === 0 ? "#FFE082" : "#FFA9C0",
          haloColor: PAW_CREAM_HALO,
          alpha0: 0.90 - k * 0.16,
          delay: k * 0.045,
          age: 0,
          life: 0.34 + k * 0.04,
        });
      }

      // 3. Đài phun 4 dấu chân mèo bắn quạt hướng lên từ miệng hộp
      const pawAngles = [-Math.PI * 0.78, -Math.PI * 0.58, -Math.PI * 0.42, -Math.PI * 0.22];
      for (let i = 0; i < pawAngles.length; i++) {
        const a = pawAngles[i] + (Math.random() - 0.5) * 0.12;
        const spd = u * (0.98 + (i === 1 || i === 2 ? 0.30 : 0.08) + Math.random() * 0.18) * scale;
        const pal = PAW_PALETTE[i % PAW_PALETTE.length];
        this.particles.push({
          kind: "paw_print",
          x: x + Math.cos(a) * u * 0.08 * scale,
          y: y - u * 0.02 * scale,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          drag: 2.8,
          gravity: u * 1.15 * scale,
          rot: a + Math.PI * 0.5,
          vrot: (i < 2 ? -1 : 1) * (1.2 + Math.random() * 0.8),
          r0: u * (0.086 + (i === 1 || i === 2 ? 0.018 : 0)) * scale,
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          halo: true,
          delay: i * 0.015,
          age: 0,
          life: 0.54 + Math.random() * 0.08,
        });
      }

      // 4. 6 tia sáng thuôn bắn vọt lên hình quạt
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI * 0.86 + (i / 5) * Math.PI * 0.72 + (Math.random() - 0.5) * 0.10;
        const spd = u * (1.15 + Math.random() * 0.40) * scale;
        this.particles.push({
          kind: "paw_spark_drop",
          x: x + Math.cos(a) * u * 0.06 * scale,
          y: y - u * 0.02 * scale,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          drag: 3.6,
          gravity: u * 0.48 * scale,
          len0: u * (0.14 + Math.random() * 0.04) * scale,
          thick0: u * 0.038 * scale,
          color: i % 2 === 0 ? "#FFE27A" : "#FFB0C6",
          strokeColor: PAW_STROKE_WARM,
          delay: i * 0.01,
          age: 0,
          life: 0.36 + Math.random() * 0.06,
        });
      }

      // 5. 4 cụm mây bông kem phả ra 2 bên mép hộp
      for (let i = 0; i < 4; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const tier = Math.floor(i / 2);
        this.particles.push({
          kind: "paw_cloud",
          x: x + side * u * (0.16 + tier * 0.07) * scale,
          y: y + u * 0.01 * scale,
          vx: side * u * (0.48 + tier * 0.24 + Math.random() * 0.12) * scale,
          vy: -u * (0.20 + tier * 0.14 + Math.random() * 0.08) * scale,
          drag: 4.2,
          r0: u * (0.068 - tier * 0.012) * scale,
          r1: u * (0.125 - tier * 0.018) * scale,
          fillColor: tier === 0 ? "#FFF9EC" : "#FFEED2",
          strokeColor: PAW_STROKE_WARM,
          alpha0: 0.90,
          delay: tier * 0.025,
          age: 0,
          life: 0.40 + Math.random() * 0.06,
        });
      }
    }

    playBlockedCross(x, y) {
      const u = this.u();
      this.particles.push({
        kind: "cross_red",
        x,
        y,
        age: 0,
        life: 0.52,
        size: Math.round(u * 0.30),
      });
    }

    playEnterStars(x, y, count = 4, scale = 1.0, onDialogLayer = false) {
      const list = onDialogLayer ? this.dlgParticles : this.particles;
      const u = this.u();
      list.push({
        kind: "dream_ring",
        x,
        y,
        age: 0,
        life: 0.28,
        r0: u * 0.08 * scale,
        r1: u * 0.36 * scale,
        lineW0: 2.2,
        strokeColor: "#FFE082",
        fillColor: "rgba(255, 248, 224, 0.24)",
        alpha0: 0.80,
      });
      const n = Math.max(4, count);
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI * 0.5 + ((i + 0.5) / n - 0.5) * Math.PI * 1.45 + (Math.random() - 0.5) * 0.25;
        const spd = u * (0.55 + Math.random() * 0.45) * scale;
        list.push({
          kind: "dream_sparkle",
          x: x + Math.cos(ang) * u * 0.06 * scale,
          y: y + Math.sin(ang) * u * 0.04 * scale,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.08 * scale,
          drag: 3.6,
          gravity: u * 0.18 * scale,
          rot: (Math.random() - 0.5) * 0.5,
          vrot: (Math.random() - 0.5) * 2.4,
          size0: u * (0.12 + Math.random() * 0.06) * scale,
          color: DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: i * 0.018,
          age: 0,
          life: 0.40 + Math.random() * 0.12,
        });
      }
      for (let i = 0; i < 3; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = u * (0.32 + Math.random() * 0.34) * scale;
        list.push({
          kind: "dream_pearl",
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.10 * scale,
          drag: 4.0,
          gravity: u * 0.10,
          r0: u * (0.036 + Math.random() * 0.018) * scale,
          color: i % 2 === 0 ? "#FFF8DC" : "#FFB5C8",
          strokeColor: DREAMORY_STROKE_WARM,
          delay: 0.02,
          age: 0,
          life: 0.34 + Math.random() * 0.10,
        });
      }
    }

    playItemLandDust(x, y, spanPx = 44) {
      const u = this.u();
      const halfSpan = Math.max(14, Math.min(72, spanPx * 0.46));
      const count = 6;
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const frac = 0.25 + Math.floor(i / 2) * 0.34 + Math.random() * 0.18;
        this.particles.push({
          kind: "dust_puff",
          x: x + side * halfSpan * frac * 0.45,
          y: y + (Math.random() - 0.5) * 4,
          vx: side * (18 + frac * 44 + Math.random() * 14),
          vy: -(8 + Math.random() * 18),
          r0: u * (0.055 + Math.random() * 0.025),
          r1: u * (0.145 + Math.random() * 0.045),
          alpha0: 0.54 + Math.random() * 0.12,
          warm: i % 3 === 0,
          delay: (i % 3) * 0.012,
          age: 0,
          life: 0.34 + Math.random() * 0.12,
        });
      }
      const moteColors = ["#FFF6CC", "#FFE1A8"];
      for (let m = 0; m < 2; m++) {
        const side = m === 0 ? -1 : 1;
        this.particles.push({
          kind: "dot",
          x: x + side * halfSpan * 0.35,
          y: y - 2,
          vx: side * (16 + Math.random() * 20),
          vy: -(24 + Math.random() * 22),
          gravity: u * 0.72,
          size0: u * 0.036,
          color: moteColors[m % 2],
          delay: 0.01,
          age: 0,
          life: 0.36,
        });
      }
    }

    playCuteEmote(x, y, symbol = "♥", fillColor = "#FF7E95", strokeColor = "#6A381F") {
      const u = this.u();
      this.particles.push({
        kind: "cute_emote",
        symbol,
        fillColor,
        strokeColor,
        x,
        y,
        baseX: x,
        baseY: y,
        risePx: u * 0.36,
        swayPx: u * 0.07,
        phase: Math.random() * Math.PI * 2,
        fontSize: Math.round(u * 0.25),
        delay: 0,
        age: 0,
        life: 0.92,
      });
    }

    playBasketCompleteVfx(x, y) {
      const u = this.u();
      // Hào quang mật ong ấm bung quanh nắp hộp khi đóng sập
      this.particles.push({
        kind: "dream_bloom",
        x,
        y,
        r0: u * 0.20,
        r1: u * 0.94,
        innerColor: "rgba(255, 249, 224, 0.92)",
        midColor: "rgba(255, 214, 152, 0.48)",
        alpha0: 0.66,
        age: 0,
        life: 0.46,
      });
      // Hai vòng cung nét đứt đồng tâm xoay ngược chiều
      this.particles.push({
        kind: "paw_dashed_ring",
        x,
        y,
        age: 0,
        life: 0.48,
        r0: u * 0.18,
        r1: u * 0.98,
        segs: 8,
        segSpan: Math.PI * 0.14,
        rot0: 0.2,
        vrot: 1.1,
        lineW0: 3.6,
        color: "#FF9EB5",
        haloColor: PAW_CREAM_HALO,
        alpha0: 0.92,
      });
      this.particles.push({
        kind: "paw_dashed_ring",
        x,
        y,
        delay: 0.05,
        age: 0,
        life: 0.44,
        r0: u * 0.14,
        r1: u * 0.76,
        segs: 6,
        segSpan: Math.PI * 0.18,
        rot0: 0.6,
        vrot: -1.3,
        lineW0: 2.8,
        color: "#FFE082",
        haloColor: PAW_CREAM_HALO,
        alpha0: 0.86,
      });

      // 8 dấu chân mèo pastel bung tỏa 360° cực đẹp từ nắp hộp
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI * 0.5 + (Math.random() - 0.5) * 0.20;
        const spd = u * (1.20 + Math.random() * 0.55);
        const pal = PAW_PALETTE[i % PAW_PALETTE.length];
        this.particles.push({
          kind: "paw_print",
          x: x + Math.cos(a) * u * 0.12,
          y: y + Math.sin(a) * u * 0.10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.28,
          drag: 2.9,
          gravity: u * 0.68,
          rot: a + Math.PI * 0.5,
          vrot: (i % 2 === 0 ? 1 : -1) * (1.4 + Math.random() * 1.0),
          r0: u * (0.095 + (i % 3) * 0.015),
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          halo: true,
          delay: (i % 3) * 0.018,
          age: 0,
          life: 0.66 + Math.random() * 0.16,
        });
      }

      // 8 tia sáng thuôn bắn tỏa rực rỡ
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.18;
        const spd = u * (1.35 + Math.random() * 0.50);
        this.particles.push({
          kind: "paw_spark_drop",
          x: x + Math.cos(a) * u * 0.10,
          y: y + Math.sin(a) * u * 0.10,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.18,
          drag: 3.8,
          gravity: u * 0.24,
          len0: u * (0.16 + Math.random() * 0.04),
          thick0: u * 0.042,
          color: i % 2 === 0 ? "#FFE27A" : "#FFB0C6",
          strokeColor: PAW_STROKE_WARM,
          delay: i * 0.012,
          age: 0,
          life: 0.44 + Math.random() * 0.10,
        });
      }

      // 4 cụm mây giấy kem phả quanh nắp hộp
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
        this.particles.push({
          kind: "paw_cloud",
          x: x + Math.cos(a) * u * 0.18,
          y: y + Math.sin(a) * u * 0.12,
          vx: Math.cos(a) * u * 0.62,
          vy: Math.sin(a) * u * 0.42 - u * 0.12,
          drag: 3.8,
          r0: u * 0.075,
          r1: u * 0.145,
          fillColor: i % 2 === 0 ? "#FFF9EC" : "#FFEED2",
          strokeColor: PAW_STROKE_WARM,
          alpha0: 0.88,
          delay: 0.02,
          age: 0,
          life: 0.46,
        });
      }

      // 6 sao lấp lánh đọng lại nhẹ quanh nắp hộp
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.35 + (Math.random() - 0.5) * 0.3;
        const dist = u * (0.44 + (i % 2) * 0.22);
        this.particles.push({
          kind: "dream_sparkle",
          x: x + Math.cos(a) * dist,
          y: y + Math.sin(a) * dist * 0.82,
          vx: Math.cos(a) * u * 0.28,
          vy: Math.sin(a) * u * 0.22 - u * 0.12,
          drag: 3.8,
          gravity: u * 0.06,
          rot: (Math.random() - 0.5) * 0.4,
          vrot: (Math.random() - 0.5) * 1.8,
          size0: u * (0.16 + (i % 3) * 0.04),
          color: i % 2 === 0 ? "#FFF8DC" : "#FFE082",
          strokeColor: PAW_STROKE_WARM,
          delay: 0.04 + i * 0.028,
          age: 0,
          life: 0.48 + Math.random() * 0.14,
        });
      }
    }

    playBurst(x, y, scale = 1.0, onDialogLayer = false) {
      const list = onDialogLayer ? this.dlgParticles : this.particles;
      const u = this.u();
      list.push({
        kind: "dream_ring",
        x,
        y,
        age: 0,
        life: 0.36,
        r0: u * 0.12 * scale,
        r1: u * 0.64 * scale,
        lineW0: 2.4,
        strokeColor: "#FFE082",
        fillColor: "rgba(255, 248, 224, 0.22)",
        alpha0: 0.80,
      });
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = u * (0.78 + Math.random() * 0.72) * scale;
        list.push({
          kind: "dream_sparkle",
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.10 * scale,
          drag: 3.4,
          gravity: u * 0.20 * scale,
          rot: (Math.random() - 0.5) * 0.5,
          vrot: (Math.random() - 0.5) * 2.4,
          size0: u * (0.14 + Math.random() * 0.06) * scale,
          color: DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: i * 0.014,
          age: 0,
          life: 0.44 + Math.random() * 0.14,
        });
      }
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = u * (0.55 + Math.random() * 0.70) * scale;
        list.push({
          kind: "dream_pearl",
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.08 * scale,
          drag: 3.8,
          gravity: u * 0.16 * scale,
          r0: u * (0.036 + Math.random() * 0.022) * scale,
          color: DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: 0,
          age: 0,
          life: 0.42 + Math.random() * 0.16,
        });
      }
    }

    playBasketFlight(itemImg, startX, startY, mouthX, mouthY, mirrorX, onArrive, mirrorY = false, getTargetPos = null, opts = null) {
      const w = this.w;
      const defaultBase = w * 0.135;
      const startSize = opts && opts.startSize > 0 ? opts.startSize : defaultBase;
      const startRot = opts && typeof opts.startRot === "number" ? opts.startRot : 0;
      const selectPop = opts && opts.selectPop !== undefined ? !!opts.selectPop : false;
      const mouthSize = w * 0.098;
      const initDx = mouthX - startX;
      const initDy = mouthY - startY;
      const initDist = Math.hypot(initDx, initDy);
      const flyDur = Math.min(0.54, Math.max(0.40, 0.38 + (initDist / this.h) * 0.24));
      const sideDir = Math.abs(initDx) > 12 ? -Math.sign(initDx) : startX >= w * 0.5 ? -1 : 1;
      const leanRad = (-sideDir * 6.5 * Math.PI) / 180;

      const flyer = {
        img: itemImg,
        mirrorX: !!mirrorX,
        mirrorY: !!mirrorY,
        x: startX,
        y: startY,
        sx: 1,
        sy: 1,
        size: startSize,
        rot: startRot,
        shadowT: 0,
        showShadow: true,
        emitTrail: false,
        trailPts: [],
        lastTrailX: startX,
        lastTrailY: startY,
        clipBottomY: null,
        done: false,
      };
      this.flyers.push(flyer);

      let curMouthX = mouthX;
      let curMouthY = mouthY;
      const liftY = selectPop ? startY - 5 : startY;
      const peakScale = selectPop ? 1.15 : 1.08;

      const seq = Tween.sequence(flyer);
      if (selectPop) {
        // Tactile select beat: starts at exact room size & rotation, swells gently + subtle wiggle before lifting off
        const selectDur = 0.14;
        const wiggleAmp = (5.5 * Math.PI) / 180;
        seq.append({
          duration: selectDur,
          ease: Tween.Ease.OutBack,
          onUpdate: (v, raw) => {
            const sc = Tween.lerp(1.0, peakScale, v);
            flyer.sx = sc;
            flyer.sy = sc;
            flyer.y = Tween.lerp(startY, liftY, Math.min(1, raw * 1.25));
            const damp = 1 - raw;
            flyer.rot = startRot + Math.sin(raw * Math.PI * 3.0) * wiggleAmp * damp;
            flyer.shadowT = raw * 0.18;
          },
        });
      }

      seq.append({
        duration: flyDur,
        ease: Tween.Ease.Linear,
        onStart: () => {
          flyer.emitTrail = true;
          flyer.lastTrailX = startX;
          flyer.lastTrailY = liftY;
          this._emitLiftOffPuff(startX, liftY, 0.72);
        },
        onUpdate: (uRaw) => {
          if (getTargetPos) {
            const live = getTargetPos();
            if (live && isFinite(live.x) && isFinite(live.y)) {
              curMouthX = live.x;
              curMouthY = live.y;
            }
          }

          const dx = curMouthX - startX;
          const dy = curMouthY - liftY;
          const dist = Math.hypot(dx, dy);
          const insideY = curMouthY + mouthSize * 0.56;
          const sideBow = Math.min(w * 0.088, Math.max(w * 0.032, dist * 0.09)) * sideDir;
          const maxHeadroom = Math.max(this.h * 0.055, curMouthY - 14);
          const topClearance = Math.min(maxHeadroom, Math.max(this.h * 0.068, dist * 0.165));

          const p0x = startX;
          const p0y = liftY;
          const p1x = startX + dx * 0.34 + sideBow;
          const p1y = Math.min(liftY, curMouthY) - topClearance * 1.18;
          const p2x = curMouthX;
          const p2y = curMouthY - topClearance * 1.38;
          const p3x = curMouthX;
          const p3y = insideY;

          // Light, floaty speed curve: gentle airy lift -> effortless glide over apex -> soft drop into mouth
          const smooth = uRaw * uRaw * (3 - 2 * uRaw);
          const t = Math.min(1, Math.max(0, 0.20 * uRaw + 0.80 * smooth));
          const omt = 1 - t;
          const omt2 = omt * omt;
          const t2 = t * t;

          flyer.x = omt2 * omt * p0x + 3 * omt2 * t * p1x + 3 * omt * t2 * p2x + t2 * t * p3x;
          flyer.y = omt2 * omt * p0y + 3 * omt2 * t * p1y + 3 * omt * t2 * p2y + t2 * t * p3y;

          // Once past apex (vy > 0), clip cleanly at the live front lip of the box
          const vy = 3 * omt2 * (p1y - p0y) + 6 * omt * t * (p2y - p1y) + 3 * t2 * (p3y - p2y);
          if (vy > 0 && t > 0.44) {
            flyer.clipBottomY = curMouthY;
          } else {
            flyer.clipBottomY = null;
          }

          // Smoothly unwind initial room rotation into gentle flight tilt, then level out before entering mouth
          const baseRot = Tween.lerp(startRot, 0, Math.min(1, uRaw * 2.2));
          const tiltEnv = Math.sin(Math.min(1, t / 0.84) * Math.PI);
          flyer.rot = baseRot + (t < 0.84 ? tiltEnv * leanRad : 0);

          // Gradual, continuous shrink from exact selected size down to mouthSize (no sudden pop/shrink)
          const sizeEase = 0.5 - 0.5 * Math.cos(uRaw * Math.PI);
          flyer.size = Tween.lerp(startSize, mouthSize, sizeEase);

          const scaleEase = uRaw * uRaw * (3 - 2 * uRaw);
          const baseScaleMult = Tween.lerp(peakScale, 1.0, scaleEase);
          if (uRaw < 0.74) {
            flyer.sx = baseScaleMult;
            flyer.sy = baseScaleMult;
          } else {
            const d = (uRaw - 0.74) / 0.26;
            flyer.sx = Tween.lerp(baseScaleMult, 0.88, d);
            flyer.sy = Tween.lerp(baseScaleMult, 1.04, d);
          }

          if (t > 0.70) {
            flyer.showShadow = false;
            flyer.emitTrail = false;
          } else {
            flyer.shadowT = 0.18 + (t / 0.70) * 0.82;
            flyer.trailPts.push({ x: flyer.x, y: flyer.y, age: 0 });
            this._emitTrailAlong(flyer);
          }
        },
      });
      seq.onComplete(() => {
        flyer.done = true;
        if (getTargetPos) {
          const live = getTargetPos();
          if (live && isFinite(live.x) && isFinite(live.y)) {
            curMouthX = live.x;
            curMouthY = live.y;
          }
        }
        this.playBasketMouthBurst(curMouthX, curMouthY, 1.0);
        if (onArrive) onArrive();
      });
    }

    playTrayFlight(itemImg, startX, startY, endX, endY, mirrorX, onArrive, mirrorY = false, getTargetPos = null, opts = null) {
      const w = this.w;
      const defaultBase = w * 0.132;
      const startSize = opts && opts.startSize > 0 ? opts.startSize : defaultBase;
      const startRot = opts && typeof opts.startRot === "number" ? opts.startRot : 0;
      const selectPop = opts && opts.selectPop !== undefined ? !!opts.selectPop : false;
      const initDx = endX - startX;
      const initDy = endY - startY;
      const initDist = Math.hypot(initDx, initDy);
      const travelDur = Math.min(0.46, Math.max(0.34, 0.32 + (initDist / this.h) * 0.22));
      const sideDir = Math.abs(initDx) > 12 ? -Math.sign(initDx) : startX >= w * 0.5 ? -1 : 1;
      const leanRad = (-sideDir * 6 * Math.PI) / 180;

      const endSize = w * 0.074;
      const flyer = {
        img: itemImg,
        mirrorX: !!mirrorX,
        mirrorY: !!mirrorY,
        x: startX,
        y: startY,
        sx: 1,
        sy: 1,
        size: startSize,
        rot: startRot,
        shadowT: 0,
        showShadow: true,
        emitTrail: false,
        trailPts: [],
        lastTrailX: startX,
        lastTrailY: startY,
        clipBottomY: null,
        done: false,
      };
      this.flyers.push(flyer);

      let curEndX = endX;
      let curEndY = endY;
      const liftY = selectPop ? startY - 3 : startY;
      const peakScale = selectPop ? 1.11 : 1.05;

      const seq = Tween.sequence(flyer);
      if (selectPop) {
        seq.append({
          duration: 0.09,
          ease: Tween.Ease.OutBack,
          onUpdate: (v, raw) => {
            const sc = Tween.lerp(1.0, peakScale, v);
            flyer.sx = sc;
            flyer.sy = sc;
            flyer.y = Tween.lerp(startY, liftY, Math.min(1, raw * 1.2));
            flyer.rot = startRot + Math.sin(raw * Math.PI * 2.0) * ((3.2 * Math.PI) / 180) * (1 - raw);
          },
        });
      }

      seq.append({
        duration: travelDur,
        ease: Tween.Ease.Linear,
        onStart: () => {
          flyer.emitTrail = true;
          flyer.lastTrailX = startX;
          flyer.lastTrailY = liftY;
          this._emitLiftOffPuff(startX, liftY, 0.65);
        },
        onUpdate: (uRaw) => {
          if (getTargetPos) {
            const live = getTargetPos();
            if (live && isFinite(live.x) && isFinite(live.y)) {
              curEndX = live.x;
              curEndY = live.y;
            }
          }

          const dx = curEndX - startX;
          const dy = curEndY - liftY;
          const dist = Math.hypot(dx, dy);
          const sideBow = Math.min(w * 0.075, Math.max(w * 0.025, dist * 0.075)) * sideDir;
          const overLift = Math.min(this.h * 0.075, Math.max(this.h * 0.038, dist * 0.10));

          const p0x = startX;
          const p0y = liftY;
          const p1x = startX + dx * 0.36 + sideBow;
          const p1y = Math.min(liftY, curEndY) - overLift * 0.85;
          const p2x = curEndX;
          const p2y = curEndY - overLift * 1.15;
          const p3x = curEndX;
          const p3y = curEndY;

          // Smooth airy curve: lifts cleanly, arcs just above the slot, then settles softly into center
          const smooth = uRaw * uRaw * (3 - 2 * uRaw);
          const t = Math.min(1, Math.max(0, 0.18 * uRaw + 0.82 * smooth));
          const omt = 1 - t;
          const omt2 = omt * omt;
          const t2 = t * t;

          flyer.x = omt2 * omt * p0x + 3 * omt2 * t * p1x + 3 * omt * t2 * p2x + t2 * t * p3x;
          flyer.y = omt2 * omt * p0y + 3 * omt2 * t * p1y + 3 * omt * t2 * p2y + t2 * t * p3y;

          const baseRot = Tween.lerp(startRot, 0, Math.min(1, uRaw * 2.0));
          flyer.rot = baseRot + Math.sin(t * Math.PI) * leanRad;

          const sizeEase = 0.5 - 0.5 * Math.cos(uRaw * Math.PI);
          flyer.size = Tween.lerp(startSize, endSize, sizeEase);
          const sc = Tween.lerp(peakScale, 1.0, smooth);
          flyer.sx = sc;
          flyer.sy = sc;

          flyer.shadowT = t;
          if (t < 0.84) {
            flyer.trailPts.push({ x: flyer.x, y: flyer.y, age: 0 });
            this._emitTrailAlong(flyer);
          } else {
            flyer.emitTrail = false;
          }
        },
      });
      seq.onComplete(() => {
        flyer.done = true;
        if (getTargetPos) {
          const live = getTargetPos();
          if (live && isFinite(live.x) && isFinite(live.y)) {
            curEndX = live.x;
            curEndY = live.y;
          }
        }
        this.playEnterStars(curEndX, curEndY, 4, 0.72, false);
        if (onArrive) onArrive();
      });
    }

    playTrayToEgoFlight(itemImg, startX, startY, endX, endY, mirrorX, delay, onArrive) {
      const baseSize = this.w * 0.076;
      const flyer = {
        img: itemImg,
        mirrorX: !!mirrorX,
        x: startX,
        y: startY,
        sx: 1,
        sy: 1,
        size: baseSize,
        rot: 0,
        shadowT: 0,
        showShadow: false,
        emitTrail: false,
        trailPts: [],
        clipBottomY: null,
        hidden: delay > 0,
        done: false,
      };
      this.flyers.push(flyer);
      const midX = (startX + endX) * 0.5;
      const midY = Math.min(startY, endY) - this.h * 0.056;

      const seq = Tween.sequence(flyer);
      if (delay > 0) seq.appendInterval(delay);
      seq.append({
        duration: 0.34,
        ease: Tween.Ease.InOutQuad,
        onStart: () => {
          flyer.hidden = false;
        },
        onUpdate: (t) => {
          const u = 1 - t;
          flyer.x = u * u * startX + 2 * u * t * midX + t * t * endX;
          flyer.y = u * u * startY + 2 * u * t * midY + t * t * endY;
          flyer.rot = (-t * 28 * Math.PI) / 180;
          const sc = Tween.lerp(1, 0.62, t);
          flyer.sx = sc;
          flyer.sy = sc;
          flyer.trailPts.push({ x: flyer.x, y: flyer.y, age: 0 });
        },
      });
      seq.onComplete(() => {
        flyer.done = true;
        this.playEnterStars(endX, endY, 4, 0.65, false);
        if (onArrive) onArrive();
      });
    }

    _emitLiftOffPuff(x, y, scale = 1.0) {
      const u = this.u();
      // Cụm mây bông kem nhỏ phả ra hai bên khi nhấc item
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random() * 0.6;
        const spd = u * (0.30 + Math.random() * 0.20) * scale;
        this.particles.push({
          kind: "paw_cloud",
          x: x + Math.cos(a) * u * 0.06,
          y: y + Math.sin(a) * u * 0.04,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - u * 0.04 * scale,
          drag: 4.5,
          r0: u * (0.052 + Math.random() * 0.016) * scale,
          r1: u * (0.095 + Math.random() * 0.022) * scale,
          fillColor: i % 2 === 0 ? "#FFF9EC" : "#FFEED2",
          strokeColor: PAW_STROKE_WARM,
          alpha0: 0.86,
          age: 0,
          life: 0.30 + Math.random() * 0.06,
        });
      }
    }

    _emitTrailAlong(flyer) {
      if (!flyer.emitTrail) return;
      const dx = flyer.x - flyer.lastTrailX;
      const dy = flyer.y - flyer.lastTrailY;
      const d = Math.hypot(dx, dy);
      const step = Math.max(19, this.w * 0.045);
      if (d < step) return;
      const u = this.u();
      const moveAngle = Math.atan2(dy, dx);
      const nx = -Math.sin(moveAngle);
      const ny = Math.cos(moveAngle);
      const count = Math.min(3, Math.floor(d / step));
      for (let i = 1; i <= count; i++) {
        const f = i / count;
        flyer._pawSide = -(flyer._pawSide || -1);
        flyer._pawIdx = (flyer._pawIdx || 0) + 1;
        const sideOff = flyer._pawSide * Math.max(5, this.w * 0.014);
        const px = flyer.lastTrailX + dx * f + nx * sideOff;
        const py = flyer.lastTrailY + dy * f + ny * sideOff;
        const pal = PAW_PALETTE[flyer._pawIdx % 3];
        // Bước chân mèo in dọc đường bay, xoay đúng hướng bay, so le trái-phải
        this.particles.push({
          kind: "paw_step",
          x: px,
          y: py,
          rot: moveAngle + Math.PI * 0.5 + flyer._pawSide * 0.14,
          r0: u * (0.064 + (flyer._pawIdx % 2) * 0.010),
          topColor: pal.top,
          botColor: pal.bot,
          strokeColor: pal.stroke,
          age: 0,
          life: 0.42,
        });
        // Thêm 1 hạt sáng nhỏ li ti bên cạnh bước chân cho lung linh
        if (flyer._pawIdx % 2 === 0) {
          this.particles.push({
            kind: "dream_sparkle",
            x: px - nx * sideOff * 1.4 + (Math.random() - 0.5) * 5,
            y: py - ny * sideOff * 1.4 + (Math.random() - 0.5) * 5,
            vx: (Math.random() - 0.5) * 14,
            vy: 6 + Math.random() * 10,
            drag: 3.8,
            gravity: 8,
            rot: (Math.random() - 0.5) * 0.6,
            vrot: (Math.random() - 0.5) * 2.4,
            size0: u * (0.068 + Math.random() * 0.028),
            color: "#FFF6CF",
            strokeColor: PAW_STROKE_WARM,
            age: 0,
            life: 0.30 + Math.random() * 0.08,
          });
        }
      }
      flyer.lastTrailX = flyer.x;
      flyer.lastTrailY = flyer.y;
    }

    playPraiseWord(text, x, y, colorSeed = 0) {
      const cx = Math.min(this.w * 0.78, Math.max(this.w * 0.22, x));
      const cy = Math.min(this.h * 0.76, Math.max(this.h * 0.26, y));
      const u = this.u();
      const accents = ["#F49AB2", "#F5C469", "#74CFAF", "#B9A0EE"];
      const idx = Math.abs(colorSeed) % accents.length;
      const accent = accents[idx];

      // Quầng sáng kem-pastel rất dịu phía sau chữ
      this.particles.push({
        kind: "dream_bloom",
        x: cx,
        y: cy,
        r0: u * 0.14,
        r1: u * 0.72,
        innerColor: "rgba(255, 250, 234, 0.68)",
        midColor: "rgba(255, 218, 226, 0.24)",
        alpha0: 0.62,
        age: 0,
        life: 0.44,
      });

      // 6 cánh hoa/trái tim nhỏ xinh bay khẽ 2 bên chữ
      const shapes = ["heart", "pill", "diamond"];
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1;
        const k = i % 3;
        const spread = -0.55 + (k / 2) * 1.10 + (Math.random() - 0.5) * 0.14;
        const ang = side < 0 ? Math.PI - spread : spread;
        const spd = u * (0.62 + Math.random() * 0.34);
        this.particles.push({
          kind: "dream_petal",
          shape: shapes[k],
          x: cx + side * u * (0.24 + Math.random() * 0.10),
          y: cy + (Math.random() - 0.5) * u * 0.10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.18,
          gravity: u * 0.36,
          drag: 3.1,
          swayAmp: u * 0.05,
          swaySpd: 4.2 + Math.random() * 1.6,
          phase: Math.random() * 6.28,
          size0: u * (0.068 + Math.random() * 0.026),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3.6,
          color: k === 0 ? accent : DREAMORY_PASTELS[(i + idx) % DREAMORY_PASTELS.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: k * 0.018,
          age: 0,
          life: 0.54 + Math.random() * 0.16,
        });
      }

      // 4 sao 4 cánh nhỏ lấp lánh nhẹ quanh chữ
      const starOffsets = [[-0.50, -0.20], [0.50, -0.18], [-0.42, 0.20], [0.44, 0.18]];
      for (let i = 0; i < starOffsets.length; i++) {
        const [ox, oy] = starOffsets[i];
        this.particles.push({
          kind: "dream_sparkle",
          x: cx + ox * u + (Math.random() - 0.5) * u * 0.06,
          y: cy + oy * u + (Math.random() - 0.5) * u * 0.04,
          vx: ox * u * 0.18,
          vy: oy * u * 0.14 - u * 0.10,
          drag: 3.2,
          size0: u * (0.095 + (i % 2) * 0.032),
          rot: (Math.random() - 0.5) * 0.3,
          vrot: (Math.random() - 0.5) * 1.2,
          color: i % 2 === 0 ? "#FFF8DC" : accent,
          strokeColor: DREAMORY_STROKE_WARM,
          delay: 0.02 + i * 0.028,
          age: 0,
          life: 0.46 + Math.random() * 0.14,
        });
      }

      // 4 hạt ngọc nhỏ nổi nhẹ
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + 0.4;
        const spd = u * (0.40 + Math.random() * 0.28);
        this.particles.push({
          kind: "dream_pearl",
          x: cx + Math.cos(ang) * u * 0.18,
          y: cy + Math.sin(ang) * u * 0.10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.16,
          drag: 3.2,
          gravity: -u * 0.06,
          r0: u * (0.024 + Math.random() * 0.014),
          color: i % 2 === 0 ? "#FFF8DC" : accent,
          strokeColor: DREAMORY_STROKE_WARM,
          delay: 0.02 + Math.random() * 0.05,
          age: 0,
          life: 0.48 + Math.random() * 0.14,
        });
      }

      const tiltDir = colorSeed % 2 === 0 ? -1 : 1;
      this.banners.push({
        kind: "praise",
        text,
        colorSeed: idx,
        x: cx,
        y: cy,
        startY: cy,
        tiltRad: (tiltDir * 3.2 * Math.PI) / 180,
        age: 0,
        life: 0.94,
      });
    }

    playEmojiFeedback(isClap, x, y) {
      const cx = Math.min(this.w * 0.80, Math.max(this.w * 0.20, x));
      const cy = Math.min(this.h * 0.76, Math.max(this.h * 0.26, y));
      const u = this.u();
      const accent = isClap ? "#F6A6BC" : "#F5D06B";

      // Quầng sáng kem dịu phía sau huy hiệu mini
      this.particles.push({
        kind: "dream_bloom",
        x: cx,
        y: cy,
        r0: u * 0.12,
        r1: u * 0.66,
        innerColor: "rgba(255, 250, 234, 0.72)",
        midColor: isClap ? "rgba(255, 198, 214, 0.26)" : "rgba(255, 228, 152, 0.26)",
        alpha0: 0.64,
        age: 0,
        life: 0.44,
      });

      // 5 cánh hoa & trái tim nhỏ bung quanh huy hiệu
      for (let i = 0; i < 5; i++) {
        const ang = (Math.PI * 2 * i) / 5 + (Math.random() - 0.5) * 0.24;
        const spd = u * (0.62 + Math.random() * 0.30);
        this.particles.push({
          kind: "dream_petal",
          shape: i % 2 === 0 ? "heart" : "pill",
          x: cx + Math.cos(ang) * u * 0.14,
          y: cy + Math.sin(ang) * u * 0.14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.16,
          gravity: u * 0.36,
          drag: 3.1,
          swayAmp: u * 0.05,
          swaySpd: 4.2,
          phase: Math.random() * 6.28,
          size0: u * (0.068 + Math.random() * 0.024),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3.6,
          color: i % 2 === 0 ? accent : DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: (i % 3) * 0.015,
          age: 0,
          life: 0.52 + Math.random() * 0.16,
        });
      }

      // 4 sao 4 cánh nhỏ lấp lánh quanh viền huy hiệu
      for (let i = 0; i < 4; i++) {
        const ang = (Math.PI * 2 * i) / 4 + 0.42;
        const dist = u * (0.30 + (i % 2) * 0.10);
        this.particles.push({
          kind: "dream_sparkle",
          x: cx + Math.cos(ang) * dist,
          y: cy + Math.sin(ang) * dist,
          vx: Math.cos(ang) * u * 0.16,
          vy: Math.sin(ang) * u * 0.14 - u * 0.10,
          drag: 3.1,
          size0: u * (0.095 + (i % 2) * 0.032),
          rot: 0,
          vrot: (Math.random() - 0.5) * 1.2,
          color: i % 2 === 0 ? "#FFF8DC" : accent,
          strokeColor: DREAMORY_STROKE_WARM,
          delay: 0.02 + i * 0.028,
          age: 0,
          life: 0.46 + Math.random() * 0.14,
        });
      }

      this.banners.push({
        kind: "emoji",
        isClap: !!isClap,
        x: cx,
        y: cy,
        startY: cy,
        age: 0,
        life: 0.92,
      });
    }

    playOnFireBanner(text, x, y) {
      const cx = Math.min(this.w * 0.75, Math.max(this.w * 0.25, x));
      const cy = Math.min(this.h * 0.74, Math.max(this.h * 0.28, y));
      const u = this.u();

      // Dreamory Cozy Fever dịu nhẹ: quầng mật ong-đào mềm, không dùng tia nhọn gắt
      this.particles.push({
        kind: "dream_bloom",
        x: cx,
        y: cy,
        r0: u * 0.18,
        r1: u * 0.96,
        innerColor: "rgba(255, 250, 226, 0.78)",
        midColor: "rgba(255, 202, 168, 0.30)",
        alpha0: 0.72,
        age: 0,
        life: 0.58,
      });

      // 8 hạt ấm (sao 4 cánh nhỏ + hạt ngọc) bay ngược lên nhẹ nhàng
      const warmCols = ["#FFF4B8", "#FFD87A", "#FFB298", "#FFA6BC"];
      for (let i = 0; i < 8; i++) {
        const isStar = i % 2 === 0;
        const px = cx + (Math.random() - 0.5) * u * 1.25;
        const py = cy + (Math.random() - 0.5) * u * 0.26;
        const col = warmCols[i % warmCols.length];
        if (isStar) {
          this.particles.push({
            kind: "dream_sparkle",
            x: px,
            y: py,
            vx: (Math.random() - 0.5) * u * 0.28,
            vy: -u * (0.34 + Math.random() * 0.36),
            drag: 2.5,
            size0: u * (0.105 + Math.random() * 0.045),
            rot: (Math.random() - 0.5) * 0.35,
            vrot: (Math.random() - 0.5) * 1.4,
            color: col,
            strokeColor: DREAMORY_STROKE_WARM,
            delay: Math.random() * 0.16,
            age: 0,
            life: 0.54 + Math.random() * 0.18,
          });
        } else {
          this.particles.push({
            kind: "dream_pearl",
            x: px,
            y: py,
            vx: (Math.random() - 0.5) * u * 0.30,
            vy: -u * (0.38 + Math.random() * 0.38),
            drag: 2.4,
            gravity: -u * 0.06,
            r0: u * (0.026 + Math.random() * 0.016),
            color: col,
            strokeColor: DREAMORY_STROKE_WARM,
            delay: Math.random() * 0.16,
            age: 0,
            life: 0.54 + Math.random() * 0.18,
          });
        }
      }

      // 6 cánh hoa & trái tim nhỏ bung khẽ 2 bên chữ
      const shapes = ["heart", "pill", "diamond"];
      for (let i = 0; i < 6; i++) {
        const side = i < 3 ? -1 : 1;
        const k = i % 3;
        const spread = -0.58 + (k / 2) * 1.16 + (Math.random() - 0.5) * 0.14;
        const ang = side < 0 ? Math.PI - spread : spread;
        const spd = u * (0.72 + Math.random() * 0.36);
        this.particles.push({
          kind: "dream_petal",
          shape: shapes[k],
          x: cx + side * u * 0.28,
          y: cy + (Math.random() - 0.5) * u * 0.12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.20,
          gravity: u * 0.38,
          drag: 2.9,
          swayAmp: u * 0.06,
          swaySpd: 4.4,
          phase: Math.random() * 6.28,
          size0: u * (0.075 + Math.random() * 0.028),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 3.8,
          color: warmCols[i % warmCols.length],
          strokeColor: DREAMORY_STROKE_WARM,
          delay: k * 0.018,
          age: 0,
          life: 0.60 + Math.random() * 0.18,
        });
      }

      this.banners.push({
        kind: "onfire",
        text,
        x: cx,
        y: cy,
        startY: cy,
        age: 0,
        life: 1.12,
      });
    }

    playMagnifierTrail(fromX, fromY, targetOrX, toYOrOnArrive, maybeOnArrive) {
      const isObj = targetOrX && typeof targetOrX === "object";
      const getTarget = typeof targetOrX === "function"
        ? targetOrX
        : isObj
          ? () => targetOrX
          : () => ({ x: targetOrX, y: toYOrOnArrive, r: 0 });
      const onArrive = (typeof targetOrX === "function" || isObj) ? toYOrOnArrive : maybeOnArrive;

      const init = getTarget();
      const entryAngle = fromX < init.x ? Math.PI : 0;
      const spinDir = fromX < init.x ? 1 : -1;
      const sideSign = fromX < init.x ? -1 : 1;

      const getRadii = (cur) => ({
        r0: cur.r ? Math.max(this.w * 0.044, Math.min(this.w * 0.105, cur.r * 1.15)) : this.w * 0.088,
        r1: cur.r ? Math.max(this.w * 0.026, Math.min(this.w * 0.065, cur.r * 0.68)) : this.w * 0.052,
      });

      const trail = {
        points: [],
        headX: fromX,
        headY: fromY,
        headScale: 0.88,
        headRot: 0,
        headKind: "magnifier_star",
        color: "#62D6AE",
        shadowColor: "rgba(56, 136, 110, 0.28)",
        coreColor: "#F8FFFB",
        glowColor: "rgba(104, 224, 184, 0.45)",
        starColor: "#7CE6C2",
        starStroke: "#49947B",
        headSp: "art/boosters/magnifier_glint.png",
        width: this.w * 0.022,
        maxAge: 0.34,
        alpha: 1,
        done: false,
      };
      this.ribbons.push(trail);
      const uUnit = this.u();

      const spawnMintDust = (px, py) => {
        if (Math.random() < 0.48) {
          const pick = Math.random();
          if (pick < 0.55) {
            this.particles.push({
              kind: "dream_sparkle",
              x: px + (Math.random() - 0.5) * 8,
              y: py + (Math.random() - 0.5) * 8,
              vx: (Math.random() - 0.5) * 20,
              vy: 5 + Math.random() * 14,
              drag: 2.8,
              size0: uUnit * (0.072 + Math.random() * 0.036),
              rot: (Math.random() - 0.5) * 0.4,
              vrot: (Math.random() - 0.5) * 1.8,
              color: Math.random() < 0.65 ? "#8AEBD0" : "#FFE494",
              strokeColor: "#4E947D",
              age: 0,
              life: 0.36 + Math.random() * 0.14,
            });
          } else {
            this.particles.push({
              kind: "dream_pearl",
              x: px + (Math.random() - 0.5) * 8,
              y: py + (Math.random() - 0.5) * 8,
              vx: (Math.random() - 0.5) * 18,
              vy: 6 + Math.random() * 12,
              drag: 2.8,
              r0: uUnit * (0.020 + Math.random() * 0.012),
              color: Math.random() < 0.55 ? "#FFF8DC" : "#8AEBD0",
              strokeColor: "#4E947D",
              age: 0,
              life: 0.34 + Math.random() * 0.12,
            });
          }
        }
      };

      const seq = Tween.sequence(trail);
      seq.append({
        duration: 0.32,
        ease: Tween.Ease.InOutSine,
        onUpdate: (t) => {
          const cur = getTarget();
          const { r0 } = getRadii(cur);
          const orbitEntryX = cur.x + Math.cos(entryAngle) * r0;
          const orbitEntryY = cur.y + Math.sin(entryAngle) * r0;
          const midX = (fromX + orbitEntryX) * 0.5 + sideSign * this.w * 0.08;
          const midY = Math.min(fromY, orbitEntryY) - this.h * 0.09;
          const u = 1 - t;
          trail.headX = u * u * fromX + 2 * u * t * midX + t * t * orbitEntryX;
          trail.headY = u * u * fromY + 2 * u * t * midY + t * t * orbitEntryY;
          trail.headRot += 0.11;
          trail.points.push({ x: trail.headX, y: trail.headY, age: 0 });
          spawnMintDust(trail.headX, trail.headY);
        },
      });
      seq.append({
        duration: 0.28,
        ease: Tween.Ease.OutSine,
        onUpdate: (t) => {
          const cur = getTarget();
          const { r0, r1 } = getRadii(cur);
          const ang = entryAngle + spinDir * t * Math.PI * 2;
          const rad = Tween.lerp(r0, r1, t);
          trail.headX = cur.x + Math.cos(ang) * rad;
          trail.headY = cur.y + Math.sin(ang) * rad;
          trail.headScale = Tween.lerp(0.88, 0.58, t);
          trail.headRot += 0.15;
          trail.points.push({ x: trail.headX, y: trail.headY, age: 0 });
          spawnMintDust(trail.headX, trail.headY);
        },
      });
      seq.onComplete(() => {
        const end = getTarget();
        const u = this.u();
        const lockR = end.r ? Math.max(u * 0.32, Math.min(u * 0.62, end.r * 0.96)) : u * 0.44;

        // Quầng sáng bạc hà dịu + 4 cung khóa mục tiêu thanh mảnh ôm vừa món đồ
        this.particles.push({
          kind: "dream_bloom",
          x: end.x,
          y: end.y,
          r0: u * 0.12,
          r1: lockR * 1.32,
          innerColor: "rgba(248, 255, 251, 0.72)",
          midColor: "rgba(128, 226, 192, 0.28)",
          alpha0: 0.68,
          age: 0,
          life: 0.46,
        });
        this.particles.push({
          kind: "dream_lock_ring",
          x: end.x,
          y: end.y,
          rStart: lockR * 1.18,
          rLock: lockR * 0.84,
          rot0: 0.18,
          color: "#5CD4AA",
          outlineColor: "#FFFDF8",
          strokeDark: "#468F76",
          lineW: Math.max(2.6, u * 0.032),
          alpha0: 0.92,
          age: 0,
          life: 0.56,
        });

        // 5 sao 4 cánh nhỏ & 4 hạt ngọc lấp lánh nhẹ quanh món đồ
        for (let i = 0; i < 5; i++) {
          const ang = (Math.PI * 2 * i) / 5 + (Math.random() - 0.5) * 0.22;
          const dist = lockR * (0.68 + (i % 2) * 0.26);
          this.particles.push({
            kind: "dream_sparkle",
            x: end.x + Math.cos(ang) * dist,
            y: end.y + Math.sin(ang) * dist,
            vx: Math.cos(ang) * u * 0.26,
            vy: Math.sin(ang) * u * 0.26 - u * 0.08,
            drag: 3.1,
            size0: u * (0.095 + (i % 2) * 0.032),
            rot: (Math.random() - 0.5) * 0.35,
            vrot: (Math.random() - 0.5) * 1.4,
            color: i % 2 === 0 ? "#8AEBD0" : "#FFE494",
            strokeColor: "#4A8F78",
            delay: (i % 3) * 0.022,
            age: 0,
            life: 0.46 + Math.random() * 0.14,
          });
        }
        for (let i = 0; i < 4; i++) {
          const ang = (Math.PI * 2 * i) / 4 + 0.48;
          const spd = u * (0.42 + Math.random() * 0.26);
          this.particles.push({
            kind: "dream_pearl",
            x: end.x,
            y: end.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - u * 0.12,
            drag: 3.2,
            gravity: -u * 0.05,
            r0: u * (0.024 + Math.random() * 0.014),
            color: i % 2 === 0 ? "#FFF8DC" : "#8AEBD0",
            strokeColor: "#4A8F78",
            age: 0,
            life: 0.44 + Math.random() * 0.14,
          });
        }

        if (onArrive) onArrive();
        Tween.to({
          target: trail,
          duration: 0.20,
          onUpdate: (v) => {
            trail.alpha = 1 - v;
            trail.headScale = 0.58 * (1 - v);
          },
          onComplete: () => {
            trail.done = true;
          },
        });
      });
    }

    playMagicWandStar(fromX, fromY, targetOrX, toYOrOnHit, maybeOnHit) {
      const isObj = targetOrX && typeof targetOrX === "object";
      const getTarget = typeof targetOrX === "function"
        ? targetOrX
        : isObj
          ? () => targetOrX
          : () => ({ x: targetOrX, y: toYOrOnHit });
      const onHit = (typeof targetOrX === "function" || isObj) ? toYOrOnHit : maybeOnHit;

      const init = getTarget();
      const sideSign = fromX <= init.x ? -1 : 1;

      const trail = {
        points: [],
        headX: fromX,
        headY: fromY,
        headScale: 0.90,
        headRot: (35 * Math.PI) / 180,
        headKind: "wand_star",
        color: "#F8BD6A",
        shadowColor: "rgba(156, 98, 84, 0.28)",
        coreColor: "#FFFDF6",
        glowColor: "rgba(255, 206, 146, 0.48)",
        headSp: "art/boosters/magic_wand_star.png",
        width: this.w * 0.024,
        maxAge: 0.34,
        alpha: 1,
        done: false,
      };
      this.ribbons.push(trail);
      const uUnit = this.u();
      const wandCols = ["#FFE082", "#FFA6BC", "#C7AEFF", "#FFC294"];

      Tween.to({
        target: trail,
        duration: 0.40,
        ease: Tween.Ease.InOutQuad,
        onUpdate: (t) => {
          const cur = getTarget();
          const midX = (fromX + cur.x) * 0.5 + sideSign * this.w * 0.10;
          const midY = Math.min(fromY, cur.y) - this.h * 0.11;
          const u = 1 - t;
          trail.headX = u * u * fromX + 2 * u * t * midX + t * t * cur.x;
          trail.headY = u * u * fromY + 2 * u * t * midY + t * t * cur.y;
          trail.headRot += 0.18;
          trail.points.push({ x: trail.headX, y: trail.headY, age: 0 });
          if (Math.random() < 0.58) {
            const col = wandCols[Math.floor(Math.random() * wandCols.length)];
            const pick = Math.random();
            if (pick < 0.52) {
              this.particles.push({
                kind: "dream_sparkle",
                x: trail.headX + (Math.random() - 0.5) * 10,
                y: trail.headY + (Math.random() - 0.5) * 10,
                vx: (Math.random() - 0.5) * 22,
                vy: 6 + Math.random() * 14,
                drag: 2.8,
                size0: uUnit * (0.075 + Math.random() * 0.038),
                rot: (Math.random() - 0.5) * 0.4,
                vrot: (Math.random() - 0.5) * 1.8,
                color: col,
                strokeColor: DREAMORY_STROKE_WARM,
                age: 0,
                life: 0.36 + Math.random() * 0.14,
              });
            } else if (pick < 0.80) {
              this.particles.push({
                kind: "dream_pearl",
                x: trail.headX + (Math.random() - 0.5) * 8,
                y: trail.headY + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 18,
                vy: 7 + Math.random() * 12,
                drag: 2.8,
                r0: uUnit * (0.020 + Math.random() * 0.012),
                color: col,
                strokeColor: DREAMORY_STROKE_WARM,
                age: 0,
                life: 0.34 + Math.random() * 0.14,
              });
            } else {
              this.particles.push({
                kind: "dream_petal",
                shape: Math.random() < 0.55 ? "heart" : "diamond",
                x: trail.headX + (Math.random() - 0.5) * 8,
                y: trail.headY + (Math.random() - 0.5) * 8,
                vx: (Math.random() - 0.5) * 22,
                vy: 6 + Math.random() * 14,
                gravity: uUnit * 0.30,
                drag: 2.8,
                swayAmp: uUnit * 0.04,
                swaySpd: 4.2,
                phase: Math.random() * 6.28,
                size0: uUnit * (0.060 + Math.random() * 0.024),
                rot: Math.random() * Math.PI * 2,
                vrot: (Math.random() - 0.5) * 3.6,
                color: col,
                strokeColor: DREAMORY_STROKE_WARM,
                age: 0,
                life: 0.38 + Math.random() * 0.14,
              });
            }
          }
        },
        onComplete: () => {
          const end = getTarget();
          const u = this.u();
          // Vụ nổ phép thuật gọn gàng, nhẹ nhàng: quầng kem-oải hương + 1 vòng sóng mảnh + cánh hoa, trái tim & sao nhỏ xinh
          this.particles.push({
            kind: "dream_bloom",
            x: end.x,
            y: end.y,
            r0: u * 0.14,
            r1: u * 0.86,
            innerColor: "rgba(255, 250, 230, 0.78)",
            midColor: "rgba(212, 186, 255, 0.30)",
            alpha0: 0.70,
            age: 0,
            life: 0.48,
          });
          this.particles.push({
            kind: "dream_ring",
            x: end.x,
            y: end.y,
            age: 0,
            life: 0.42,
            r0: u * 0.14,
            r1: u * 0.66,
            lineW0: 2.6,
            strokeColor: "#F5C06B",
            fillColor: "rgba(255, 246, 218, 0.14)",
            alpha0: 0.74,
          });

          const shapes = ["heart", "pill", "diamond"];
          for (let i = 0; i < 7; i++) {
            const ang = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.24;
            const spd = u * (0.68 + Math.random() * 0.38);
            this.particles.push({
              kind: "dream_petal",
              shape: shapes[i % shapes.length],
              x: end.x + Math.cos(ang) * u * 0.08,
              y: end.y + Math.sin(ang) * u * 0.08,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - u * 0.16,
              gravity: u * 0.36,
              drag: 3.0,
              swayAmp: u * 0.05,
              swaySpd: 4.4,
              phase: Math.random() * 6.28,
              size0: u * (0.072 + Math.random() * 0.028),
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 4.0,
              color: wandCols[i % wandCols.length],
              strokeColor: DREAMORY_STROKE_WARM,
              delay: (i % 3) * 0.014,
              age: 0,
              life: 0.54 + Math.random() * 0.18,
            });
          }
          for (let i = 0; i < 6; i++) {
            const ang = (Math.PI * 2 * i) / 6 + (Math.random() - 0.5) * 0.24;
            const dist = u * (0.24 + (i % 2) * 0.18 + Math.random() * 0.10);
            this.particles.push({
              kind: "dream_sparkle",
              x: end.x + Math.cos(ang) * dist,
              y: end.y + Math.sin(ang) * dist,
              vx: Math.cos(ang) * u * 0.24,
              vy: Math.sin(ang) * u * 0.24 - u * 0.10,
              drag: 3.0,
              size0: u * (0.10 + (i % 2) * 0.036),
              rot: (Math.random() - 0.5) * 0.35,
              vrot: (Math.random() - 0.5) * 1.4,
              color: i % 2 === 0 ? "#FFF8DC" : wandCols[(i + 1) % wandCols.length],
              strokeColor: DREAMORY_STROKE_WARM,
              delay: 0.015 + (i % 3) * 0.020,
              age: 0,
              life: 0.46 + Math.random() * 0.16,
            });
          }
          for (let i = 0; i < 5; i++) {
            const ang = (Math.PI * 2 * i) / 5 + 0.2;
            const spd = u * (0.45 + Math.random() * 0.30);
            this.particles.push({
              kind: "dream_pearl",
              x: end.x,
              y: end.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - u * 0.14,
              drag: 3.1,
              gravity: -u * 0.06,
              r0: u * (0.025 + Math.random() * 0.014),
              color: wandCols[i % wandCols.length],
              strokeColor: DREAMORY_STROKE_WARM,
              delay: 0.015 + Math.random() * 0.05,
              age: 0,
              life: 0.46 + Math.random() * 0.14,
            });
          }
          if (onHit) onHit();
          Tween.to({
            target: trail,
            duration: 0.20,
            onUpdate: (v) => {
              trail.alpha = 1 - v;
              trail.headScale = 0.90 * (1 - v);
            },
            onComplete: () => {
              trail.done = true;
            },
          });
        },
      });
    }

    playRoomClear(_titleText, onHandOff) {
      // ALL CLEAR banner text disabled per user request; keep brief shimmer & hand off cleanly to Win screen
      const u = this.u();
      this.roomClearState = null;

      Tween.delayedCall(0.12, () => {
        AudioSvc.playSfx("LevelEndRewardsScreenShimmer", 0.55);
        for (let i = 0; i < 18; i++) {
          const col = DREAMORY_PASTELS[i % DREAMORY_PASTELS.length];
          this.particles.push({
            kind: "dream_sparkle",
            x: this.w * (0.10 + Math.random() * 0.80),
            y: this.h * (0.14 + Math.random() * 0.68),
            vx: (Math.random() - 0.5) * 14,
            vy: -12 - Math.random() * 20,
            drag: 1.6,
            size: u * (0.10 + Math.random() * 0.12),
            rot: (Math.random() - 0.5) * 0.5,
            vrot: (Math.random() - 0.5) * 1.2,
            color: col,
            coreColor: "#FFFDF6",
            delay: Math.random() * 0.35,
            age: 0,
            life: 0.55 + Math.random() * 0.30,
          });
        }
      });

      Tween.delayedCall(0.75, () => {
        this.roomClearState = null;
        if (onHandOff) onHandOff();
      });
    }

    startWinConfetti() {
      this.confettiActive = true;
      this.confettiTimer = 0;
      this.confettiElapsed = 0;
      const u = this.u();

      // Chớp sáng ấm nhẹ khai màn tạo cú bùng nổ ngay lập tức
      this.dlgParticles.push({
        kind: "win_flash",
        x: this.w * 0.5,
        y: this.h * 0.44,
        alpha0: 0.26,
        age: 0,
        life: 0.26,
      });

      // 2 quầng sáng ấm ở 2 góc pháo giấy
      for (const side of [0, 1]) {
        this.dlgParticles.push({
          kind: "dream_bloom",
          x: side === 0 ? this.w * 0.06 : this.w * 0.94,
          y: this.h * 0.84,
          r0: u * 0.16,
          r1: u * 1.15,
          innerColor: "rgba(255, 246, 206, 0.58)",
          midColor: "rgba(255, 192, 212, 0.24)",
          alpha0: 0.78,
          age: 0,
          life: 0.52,
        });
      }

      // Hồi 1 (Khai màn bùng nổ): Pháo giấy 2 góc bắn mạnh + 1 đợt bồi nhanh
      this._spawnConfettiBurst(40, false);
      this._spawnBokehRise(8);
      Tween.delayedCall(0.22, () => {
        if (!this.confettiActive) return;
        this._spawnConfettiBurst(14, false);
      });

      // Chuỗi 3 quả pháo hoa phóng liên hoàn 1-2-3 ôm lấy Logo TIDY ROOM
      Tween.delayedCall(0.04, () => {
        if (!this.confettiActive) return;
        this.launchWinFirework(
          this.w * 0.12,
          this.h * 0.94,
          this.w * 0.22,
          this.h * 0.30,
          1.50
        );
      });
      Tween.delayedCall(0.18, () => {
        if (!this.confettiActive) return;
        this.launchWinFirework(
          this.w * 0.88,
          this.h * 0.94,
          this.w * 0.78,
          this.h * 0.28,
          1.60
        );
      });
      Tween.delayedCall(0.36, () => {
        if (!this.confettiActive) return;
        this.launchWinFirework(
          this.w * 0.50,
          this.h * 0.96,
          this.w * 0.50,
          this.h * 0.22,
          1.70
        );
      });
    }

    stopWinConfetti() {
      this.confettiActive = false;
    }

    // Phóng quả pháo hoa từ dưới lên theo quỹ đạo cong giảm tốc rồi nổ ở đỉnh
    launchWinFirework(startX, startY, targetX, targetY, scale = 1.0, forcedPair = null) {
      const pairs = [
        ["#FFD966", "#FFF5C8"], // Vàng mật ong
        ["#FF8FB1", "#FFD9E6"], // Hồng đào
        ["#86E5C5", "#D8FFF0"], // Bạc hà
        ["#96D2FF", "#E2F4FF"], // Xanh trời
        ["#CFA8FF", "#F2E6FF"], // Oải hương
      ];
      const pair = forcedPair || pairs[Math.floor(Math.random() * pairs.length)];
      const ctrlX = (startX + targetX) * 0.5 + (targetX < this.w * 0.5 ? -this.w * 0.06 : this.w * 0.06);
      const ctrlY = Math.min(startY, targetY) + Math.abs(startY - targetY) * 0.18;
      this.dlgParticles.push({
        kind: "firework_rocket",
        x0: startX,
        y0: startY,
        cx: ctrlX,
        cy: ctrlY,
        x1: targetX,
        y1: targetY,
        x: startX,
        y: startY,
        scale,
        color: pair[0],
        coreColor: pair[1],
        pair,
        trail: [{ x: startX, y: startY }],
        age: 0,
        life: 0.36 + Math.random() * 0.07,
      });
    }

    // Hạt ánh sáng vàng/đào mềm (bokeh) trôi ngược từ dưới lên kiểu Dreamory
    _spawnBokehRise(count) {
      const u = this.u();
      const colors = ["#FFE89E", "#FFD0DC", "#FFF6D6", "#D9C4FF"];
      for (let i = 0; i < count; i++) {
        // Ưu tiên sát 2 rìa để giữ trung tâm thoáng sạch
        const sidePick = Math.random();
        const x =
          sidePick < 0.44
            ? this.w * (0.03 + Math.random() * 0.20)
            : sidePick < 0.88
            ? this.w * (0.77 + Math.random() * 0.20)
            : this.w * (0.26 + Math.random() * 0.48);
        this.dlgParticles.push({
          kind: "bokeh_rise",
          x,
          y: this.h * (0.74 + Math.random() * 0.28),
          vx: (Math.random() - 0.5) * 10,
          vy: -(this.h * (0.08 + Math.random() * 0.09)),
          r: u * (0.030 + Math.random() * 0.042),
          phase: Math.random() * 6.28,
          color: colors[i % colors.length],
          alpha0: 0.26 + Math.random() * 0.22,
          age: 0,
          life: 2.0 + Math.random() * 1.1,
        });
      }
    }

    // Bông pháo hoa vật lý thật (2 tầng tia có đuôi thuôn nhọn, hãm phanh không khí, võng trọng lực & nhấp nháy tắt dần)
    playWinFirework(x, y, scale = 1.0, forcedPair = null) {
      const u = this.u() * scale;
      const target = this.dlgParticles;
      const pairs = [
        ["#FFD966", "#FFF5C8"],
        ["#FF8FB1", "#FFD9E6"],
        ["#86E5C5", "#D8FFF0"],
        ["#96D2FF", "#E2F4FF"],
        ["#CFA8FF", "#F2E6FF"],
      ];
      const pair = forcedPair || pairs[Math.floor(Math.random() * pairs.length)];
      const mainCol = pair[0];
      const lightCol = pair[1];

      // 1. Chớp tâm nổ ấm gọn (không dùng vòng tròn nét cứng để pháo tự nhiên như thật)
      target.push({
        kind: "dream_bloom",
        x,
        y,
        r0: u * 0.10,
        r1: u * 0.95,
        innerColor: "rgba(255, 252, 232, 0.76)",
        midColor: "rgba(255, 214, 186, 0.24)",
        alpha0: 0.72,
        age: 0,
        life: 0.28,
      });

      // 2. Vòng ngoài (26 tia): phân bố mặt cầu 3D chiếu 2D -> vươn rộng tự nhiên, hãm phanh rồi võng mềm
      const outerCount = 26;
      const strokeSc = Math.min(1.3, 0.85 + scale * 0.28);
      for (let i = 0; i < outerCount; i++) {
        const ang = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.20;
        const depthScale = 0.56 + 0.44 * Math.sqrt(Math.random());
        const spd = u * (2.85 + Math.random() * 0.95) * depthScale;
        target.push({
          kind: "firework_spark",
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.20,
          drag: 2.85,
          gravity: u * 1.15,
          width: (2.6 + Math.random() * 1.2) * strokeSc,
          color: i % 4 === 0 ? lightCol : mainCol,
          coreColor: "#FFFDF6",
          phase: Math.random() * 6.28,
          twinkle: true,
          trail: [{ x, y }],
          maxTrail: 11,
          age: 0,
          life: 0.86 + Math.random() * 0.30,
        });
      }

      // 3. Vòng nhị trong (12 tia vàng kem): tạo chiều sâu 2 tầng như pháo hoa thật
      const innerCount = 12;
      for (let i = 0; i < innerCount; i++) {
        const ang = (Math.PI * 2 * i) / innerCount + (Math.random() - 0.5) * 0.26;
        const spd = u * (1.30 + Math.random() * 0.62);
        target.push({
          kind: "firework_spark",
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.12,
          drag: 3.15,
          gravity: u * 0.86,
          width: (1.9 + Math.random() * 0.8) * strokeSc,
          color: "#FFE89A",
          coreColor: "#FFFDF8",
          phase: Math.random() * 6.28,
          twinkle: true,
          trail: [{ x, y }],
          maxTrail: 8,
          age: 0,
          life: 0.58 + Math.random() * 0.22,
        });
      }
    }

    // Cao trào gọn gàng khi hiện PERFECT! + đống xu (tiết chế để đoạn sau sạch thoáng)
    playWinRevealBurst(x, y) {
      const u = this.u();
      const target = this.dlgParticles;

      // 1. Chớp sáng ấm nhẹ (0.22s)
      target.push({
        kind: "win_flash",
        x,
        y,
        alpha0: 0.22,
        age: 0,
        life: 0.22,
      });

      // 2. Quầng bloom ấm + 1 vòng sóng gọn
      target.push({
        kind: "dream_bloom",
        x,
        y,
        r0: u * 0.22,
        r1: u * 1.55,
        innerColor: "rgba(255, 248, 212, 0.62)",
        midColor: "rgba(255, 198, 168, 0.24)",
        alpha0: 0.70,
        age: 0,
        life: 0.52,
      });
      target.push({
        kind: "dream_ring",
        x,
        y,
        age: 0,
        life: 0.48,
        r0: u * 0.20,
        r1: u * 1.35,
        lineW0: 3.6,
        strokeColor: "#FFE38A",
        fillColor: "rgba(255, 246, 214, 0.10)",
        alpha0: 0.78,
      });

      // 3. 10 cánh hoa/trái tim + 8 sao nhỏ bung gọn từ tâm đống xu
      const shapes = ["heart", "petal", "pill", "diamond"];
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.24;
        const spd = u * (1.20 + Math.random() * 0.70);
        target.push({
          kind: "dream_petal",
          shape: shapes[i % shapes.length],
          x: x + Math.cos(ang) * u * 0.10,
          y: y + Math.sin(ang) * u * 0.10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - u * 0.24,
          gravity: u * 0.54,
          drag: 2.45,
          size: u * (0.095 + Math.random() * 0.045),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 4.6,
          phase: Math.random() * Math.PI * 2,
          wobbleSpd: 4.5 + Math.random() * 2.2,
          color: DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          age: 0,
          life: 0.78 + Math.random() * 0.28,
        });
      }
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.28;
        const dist = u * (0.48 + Math.random() * 0.62);
        target.push({
          kind: "dream_sparkle",
          x: x + Math.cos(ang) * dist,
          y: y + Math.sin(ang) * dist,
          vx: Math.cos(ang) * u * 0.22,
          vy: Math.sin(ang) * u * 0.22 - u * 0.14,
          drag: 2.5,
          size: u * (0.11 + Math.random() * 0.08),
          rot: (Math.random() - 0.5) * 0.4,
          vrot: (Math.random() - 0.5) * 1.2,
          color: DREAMORY_PASTELS[(i + 1) % DREAMORY_PASTELS.length],
          coreColor: "#FFFDF6",
          delay: 0.03 + Math.random() * 0.12,
          age: 0,
          life: 0.60 + Math.random() * 0.26,
        });
      }
    }

    _spawnConfettiBurst(count, gentleRain = false, edgesOnly = false) {
      const shapes = ["pill", "heart", "petal", "diamond", "star4"];
      const brightPastels = ["#FFD96B", "#FFA4BC", "#8CE6C6", "#9ED8FF", "#D2B8FF", "#FFB892", "#FFF4C2"];
      for (let i = 0; i < count; i++) {
        let x, y, vx, vy, depthScale;
        if (gentleRain) {
          const edgePick = Math.random();
          if (edgesOnly) {
            // Chế độ hậu âm: 100% sát 2 mép ngoài để giữ khung thưởng hoàn toàn sạch thoáng
            if (edgePick < 0.5) {
              x = this.w * (0.02 + Math.random() * 0.16);
            } else {
              x = this.w * (0.82 + Math.random() * 0.16);
            }
            depthScale = 0.85 + Math.random() * 0.28;
          } else if (edgePick < 0.40) {
            x = this.w * (0.03 + Math.random() * 0.20);
            depthScale = 0.95 + Math.random() * 0.30;
          } else if (edgePick < 0.80) {
            x = this.w * (0.77 + Math.random() * 0.20);
            depthScale = 0.95 + Math.random() * 0.30;
          } else {
            x = this.w * (0.26 + Math.random() * 0.48);
            depthScale = 0.70 + Math.random() * 0.20;
          }
          y = -14 - Math.random() * 28;
          vx = (Math.random() - 0.5) * 32;
          vy = (54 + Math.random() * 68) * depthScale;
        } else {
          // Pháo giấy 2 góc dưới: lực phóng ban đầu lớn + drag cao để vút lên nhanh rồi bung xoè lơ lửng
          const fromLeft = i % 2 === 0;
          x = fromLeft ? -4 : this.w + 4;
          y = this.h * (0.78 + Math.random() * 0.14);
          const ang = fromLeft
            ? -Math.PI * (0.27 + Math.random() * 0.18)
            : -Math.PI * (0.55 + Math.random() * 0.18);
          const spd = this.h * (0.82 + Math.random() * 0.48);
          vx = Math.cos(ang) * spd;
          vy = Math.sin(ang) * spd;
          depthScale = 0.82 + Math.random() * 0.38;
        }
        this.dlgParticles.push({
          kind: "confetti",
          shape: shapes[(i + Math.floor(Math.random() * shapes.length)) % shapes.length],
          x,
          y,
          vx,
          vy,
          gravity: gentleRain ? this.h * 0.10 : this.h * 0.34,
          drag: gentleRain ? 1.65 : 2.35,
          rot: Math.random() * 6.28,
          vrot: (Math.random() - 0.5) * 6.0,
          phase: Math.random() * 6.28,
          wobbleSpd: 3.4 + Math.random() * 2.8,
          size: this.w * (0.023 + Math.random() * 0.013) * depthScale,
          color: brightPastels[i % brightPastels.length],
          age: 0,
          life: gentleRain ? 3.5 + Math.random() * 1.2 : 2.5 + Math.random() * 0.9,
        });
      }
    }

    // Hiệu ứng thu xu tinh tế ngay icon ví: tông vàng kem gọn nhẹ, không che chữ số tiền
    playCoinArriveVfx(x, y, isFinal = false) {
      const u = this.u();
      const target = this.dlgParticles;
      const goldColors = ["#FFE68A", "#FFF8DC", "#FFD466"];

      target.push({
        kind: "dream_ring",
        x,
        y,
        age: 0,
        life: isFinal ? 0.40 : 0.26,
        r0: u * 0.08,
        r1: u * (isFinal ? 0.44 : 0.28),
        lineW0: isFinal ? 3.0 : 2.0,
        strokeColor: isFinal ? "#FFE382" : "#FFF0B3",
        fillColor: isFinal ? "rgba(255, 244, 196, 0.20)" : null,
        alpha0: isFinal ? 0.88 : 0.62,
      });

      const starCount = isFinal ? 5 : 2;
      for (let i = 0; i < starCount; i++) {
        const ang = (Math.PI * 2 * i) / starCount + Math.random() * 0.8;
        const spd = u * (isFinal ? 0.48 + Math.random() * 0.32 : 0.30 + Math.random() * 0.22);
        target.push({
          kind: "dream_sparkle",
          x: x + Math.cos(ang) * u * 0.06,
          y: y + Math.sin(ang) * u * 0.06,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          drag: 3.4,
          size: u * (isFinal ? 0.11 + Math.random() * 0.05 : 0.075 + Math.random() * 0.035),
          rot: (Math.random() - 0.5) * 0.5,
          vrot: (Math.random() - 0.5) * 1.8,
          color: goldColors[i % goldColors.length],
          coreColor: "#FFFDF6",
          age: 0,
          life: isFinal ? 0.42 + Math.random() * 0.14 : 0.28 + Math.random() * 0.10,
        });
      }

      const pearlCount = isFinal ? 4 : 1;
      for (let i = 0; i < pearlCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = u * (0.28 + Math.random() * 0.34);
        target.push({
          kind: "dream_pearl",
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          drag: 3.0,
          r: u * (isFinal ? 0.024 + Math.random() * 0.014 : 0.018 + Math.random() * 0.010),
          color: goldColors[(i + 1) % goldColors.length],
          age: 0,
          life: isFinal ? 0.38 : 0.26,
        });
      }
    }

    playCoinCollect(startX, startY, targetX, targetY, count, onEachArrive, onAllDone) {
      this.img("art/new_ui/coin_paw.png");
      const n = Math.min(10, Math.max(6, count || 8));
      const goldTrail = ["#FFE898", "#FFF7D6", "#FFD873"];
      let arrived = 0;
      for (let i = 0; i < n; i++) {
        const fan = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0; // -1..1
        const spreadX = startX + fan * this.w * 0.14 + (Math.random() - 0.5) * this.w * 0.05;
        const spreadY = startY + (Math.random() - 0.5) * this.h * 0.045 + Math.abs(fan) * this.h * 0.018;
        // Cong ngang tự nhiên trong khung màn hình, không vọt qua mép trên
        const arcDir = i % 2 === 0 ? -1 : 1;
        const midX = (spreadX + targetX) * 0.5 + arcDir * this.w * (0.10 + Math.random() * 0.10);
        const midY = Math.max(targetY + 12, Tween.lerp(spreadY, targetY, 0.52) + (Math.random() - 0.5) * this.h * 0.06);

        const coin = {
          kind: "coin3d",
          x: startX,
          y: startY,
          size: this.w * 0.076,
          scale: 0.45,
          frameOffset: Math.floor(Math.random() * 9),
          fps: 18 * (0.94 + Math.random() * 0.24),
          age: 0,
          alpha: 0,
          done: false,
        };
        this.dlgParticles.push(coin);

        const seq = Tween.sequence(coin);
        seq.appendInterval(i * 0.042);
        seq.append({
          duration: 0.15,
          ease: Tween.Ease.OutBack,
          onStart: () => {
            coin.alpha = 1;
            AudioSvc.playSfx("CoinAppear", 0.42, 0.98 + i * 0.02);
          },
          onUpdate: (v) => {
            coin.x = Tween.lerp(startX, spreadX, v);
            coin.y = Tween.lerp(startY, spreadY, v);
            coin.scale = Tween.lerp(0.45, 1.04, Math.min(1.1, v));
          },
        });
        let trailTick = 0;
        seq.append({
          duration: 0.42,
          ease: Tween.Ease.InOutQuad,
          onUpdate: (t) => {
            const u = 1 - t;
            coin.x = u * u * spreadX + 2 * u * t * midX + t * t * targetX;
            coin.y = u * u * spreadY + 2 * u * t * midY + t * t * targetY;
            // Thu gọn nhẹ khi chui vào icon coin trên góc
            coin.scale = t < 0.72 ? 1.0 : Tween.lerp(1.0, 0.62, (t - 0.72) / 0.28);
            trailTick++;
            if (trailTick % 6 === 0 && t > 0.12 && t < 0.86) {
              this.dlgParticles.push({
                kind: trailTick % 12 === 0 ? "dream_sparkle" : "dream_pearl",
                x: coin.x + (Math.random() - 0.5) * 6,
                y: coin.y + (Math.random() - 0.5) * 6,
                vx: (Math.random() - 0.5) * 10,
                vy: -6 - Math.random() * 10,
                drag: 2.8,
                size: this.u() * (0.055 + Math.random() * 0.03),
                r: this.u() * (0.016 + Math.random() * 0.010),
                rot: Math.random() * 0.4,
                vrot: (Math.random() - 0.5) * 1.5,
                color: goldTrail[(i + trailTick) % goldTrail.length],
                coreColor: "#FFFDF6",
                age: 0,
                life: 0.26 + Math.random() * 0.12,
              });
            }
          },
        });
        seq.onComplete(() => {
          coin.done = true;
          arrived++;
          const isFinal = arrived >= n;
          AudioSvc.playSfx("CoinHit", isFinal ? 0.72 : 0.56, 1.0 + arrived * 0.03);
          this.playCoinArriveVfx(targetX, targetY, isFinal);
          if (onEachArrive) onEachArrive(arrived, n);
          if (isFinal && onAllDone) onAllDone();
        });
      }
    }

    startDialogAmbient(x, y, radius = 80, color = "#FFE37A") {
      this.dlgAmbient = { x, y, radius, color, timer: 0 };
    }

    stopDialogAmbient() {
      this.dlgAmbient = null;
    }

    playSlotStretchVfx(x, y) {
      this.playBurst(x, y, 0.85, true);
      this.playEnterStars(x, y, 5, 0.9, true);
      const shapes = ["pill", "heart", "petal", "diamond"];
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
        const spd = 75 + Math.random() * 115;
        this.dlgParticles.push({
          kind: "confetti",
          shape: shapes[i % shapes.length],
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          gravity: 210,
          drag: 2.0,
          size: 9 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 8,
          phase: Math.random() * 6.28,
          wobbleSpd: 5 + Math.random() * 3,
          color: DREAMORY_PASTELS[i % DREAMORY_PASTELS.length],
          age: 0,
          life: 0.62 + Math.random() * 0.25,
        });
      }
    }

    updateAndRender(dt) {
      if (!this.ctx) return;

      if (this.dlgAmbient) {
        this.dlgAmbient.timer += dt;
        if (this.dlgAmbient.timer >= 0.36) {
          this.dlgAmbient.timer = 0;
          const a = Math.random() * Math.PI * 2;
          const r = (0.38 + Math.random() * 0.66) * this.dlgAmbient.radius;
          const isSparkle = Math.random() < 0.65;
          const col = Math.random() < 0.65 ? "#FFE89E" : DREAMORY_PASTELS[Math.floor(Math.random() * DREAMORY_PASTELS.length)];
          if (isSparkle) {
            this.dlgParticles.push({
              kind: "dream_sparkle",
              x: this.dlgAmbient.x + Math.cos(a) * r,
              y: this.dlgAmbient.y + Math.sin(a) * r,
              vx: (Math.random() - 0.5) * 10,
              vy: -12 - Math.random() * 16,
              drag: 1.9,
              size: 8 + Math.random() * 6,
              rot: (Math.random() - 0.5) * 0.4,
              vrot: (Math.random() - 0.5) * 1.2,
              color: col,
              coreColor: "#FFFDF6",
              age: 0,
              life: 0.72 + Math.random() * 0.34,
            });
          } else {
            this.dlgParticles.push({
              kind: "dream_pearl",
              x: this.dlgAmbient.x + Math.cos(a) * r,
              y: this.dlgAmbient.y + Math.sin(a) * r,
              vx: (Math.random() - 0.5) * 10,
              vy: -14 - Math.random() * 16,
              drag: 1.6,
              r: 2.2 + Math.random() * 2.0,
              color: col,
              age: 0,
              life: 0.75 + Math.random() * 0.34,
            });
          }
        }
      }

      if (this.confettiActive) {
        this.confettiElapsed = (this.confettiElapsed || 0) + dt;
        this.confettiTimer += dt;
        const interval = 0.36;
        if (this.confettiTimer >= interval) {
          this.confettiTimer = 0;
          this._spawnConfettiBurst(6, true, false);
          this._confettiTick = ((this._confettiTick || 0) + 1) % 2;
          if (this._confettiTick === 0) this._spawnBokehRise(1);
        }
      }

      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);

      this._updateAndDrawRibbons(ctx, dt);
      this._drawFlyers(ctx, dt);
      this._updateAndDrawParticles(ctx, this.particles, dt);
      this._updateAndDrawBanners(ctx, dt);
      this._drawRoomClear(ctx);

      if (this.dlgCtx) {
        const dctx = this.dlgCtx;
        dctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        dctx.clearRect(0, 0, this.w, this.h);
        this._updateAndDrawParticles(dctx, this.dlgParticles, dt);
      }
    }

    _updateAndDrawRibbons(ctx, dt) {
      for (let i = this.ribbons.length - 1; i >= 0; i--) {
        const r = this.ribbons[i];
        if (r.done) {
          this.ribbons.splice(i, 1);
          continue;
        }
        const maxAge = r.maxAge || 0.36;
        for (let j = r.points.length - 1; j >= 0; j--) {
          r.points[j].age += dt;
          if (r.points[j].age > maxAge) r.points.splice(j, 1);
        }
        if (r.points.length >= 2) {
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          const n = r.points.length;
          // Dải lụa ma thuật Dreamory 3 lớp: viền ấm tách nền -> thân pastel tươi -> lõi kem bóng
          for (let j = 1; j < n; j++) {
            const p0 = r.points[j - 1];
            const p1 = r.points[j];
            const frac = j / (n - 1);
            const easeW = Math.pow(frac, 0.85);
            const alphaTail = Math.pow(frac, 1.35) * r.alpha;

            if (r.shadowColor) {
              ctx.globalCompositeOperation = "source-over";
              ctx.strokeStyle = r.shadowColor;
              ctx.globalAlpha = alphaTail * 0.42;
              ctx.lineWidth = Math.max(2.0, r.width * 1.24 * easeW);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }

            ctx.globalCompositeOperation = "source-over";
            ctx.strokeStyle = r.color;
            ctx.globalAlpha = alphaTail * 0.88;
            ctx.lineWidth = Math.max(1.5, r.width * easeW);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            if (r.coreColor) {
              ctx.globalCompositeOperation = "source-over";
              ctx.strokeStyle = r.coreColor;
              ctx.globalAlpha = alphaTail * 0.82;
              ctx.lineWidth = Math.max(0.9, r.width * 0.42 * easeW);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        if (r.headScale > 0.02) {
          ctx.save();
          // Quầng sáng mềm gọn dưới đầu booster
          const glowR = this.w * 0.068 * r.headScale;
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = r.alpha * 0.58;
          const g = ctx.createRadialGradient(r.headX, r.headY, 0, r.headX, r.headY, glowR);
          g.addColorStop(0, "#FFFDF5");
          g.addColorStop(0.45, r.glowColor || "rgba(255, 224, 150, 0.45)");
          g.addColorStop(1, "rgba(255, 224, 150, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(r.headX, r.headY, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = r.alpha;
          ctx.translate(r.headX, r.headY);

          if (r.headKind === "magnifier_star") {
            // Đầu bay Kính lúp nhỏ xinh: hào quang dịu + sao 4 cánh ngọc lam mảnh mai
            const hImg = this.img(r.headSp);
            if (hImg) {
              const gsz = this.w * 0.095 * r.headScale;
              ctx.save();
              ctx.rotate(r.headRot * 0.6);
              ctx.globalAlpha = r.alpha * 0.58;
              ctx.drawImage(hImg, -gsz * 0.5, -gsz * 0.5, gsz, gsz);
              ctx.restore();
            }
            const sr = this.w * 0.034 * r.headScale;
            const inner = sr * 0.28;
            ctx.save();
            ctx.rotate(r.headRot);
            ctx.beginPath();
            ctx.moveTo(0, -sr);
            ctx.quadraticCurveTo(inner * 0.45, -inner * 0.45, sr, 0);
            ctx.quadraticCurveTo(inner * 0.45, inner * 0.45, 0, sr);
            ctx.quadraticCurveTo(-inner * 0.45, inner * 0.45, -sr, 0);
            ctx.quadraticCurveTo(-inner * 0.45, -inner * 0.45, 0, -sr);
            ctx.closePath();
            ctx.lineJoin = "round";
            ctx.strokeStyle = "#FFFDF8";
            ctx.lineWidth = Math.max(2.0, sr * 0.18);
            ctx.stroke();
            ctx.strokeStyle = r.starStroke || "#49947B";
            ctx.lineWidth = Math.max(1.2, sr * 0.09);
            ctx.stroke();
            const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, sr);
            sg.addColorStop(0, "#FFFDF6");
            sg.addColorStop(0.55, r.starColor || "#7CE6C2");
            sg.addColorStop(1, "#52CFA4");
            ctx.fillStyle = sg;
            ctx.fill();
            ctx.restore();
          } else {
            const hImg = this.img(r.headSp);
            if (hImg) {
              ctx.save();
              ctx.rotate(r.headRot);
              const sz = this.w * 0.098 * r.headScale;
              ctx.shadowColor = "rgba(122, 66, 78, 0.24)";
              ctx.shadowBlur = 6;
              ctx.shadowOffsetY = 2;
              ctx.drawImage(hImg, -sz * 0.5, -sz * 0.5, sz, sz);
              ctx.restore();
            }
          }

          // 2 hạt sáng vệ tinh nhỏ xíu xoay nhẹ quanh đầu booster
          for (let s = 0; s < 2; s++) {
            const ang = r.headRot * 1.45 + s * Math.PI;
            const dist = this.w * 0.036 * r.headScale;
            const ox = Math.cos(ang) * dist;
            const oy = Math.sin(ang) * dist;
            const pr = this.w * (s === 0 ? 0.007 : 0.0055) * r.headScale;
            ctx.beginPath();
            ctx.arc(ox, oy, Math.max(1.2, pr), 0, Math.PI * 2);
            ctx.fillStyle = s === 0 ? "#FFFDF5" : r.color;
            ctx.fill();
            ctx.strokeStyle = r.starStroke || DREAMORY_STROKE_WARM;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }

          ctx.restore();
        }
      }
    }

    _drawFlyers(ctx, dt) {
      for (let i = this.flyers.length - 1; i >= 0; i--) {
        const f = this.flyers[i];
        if (f.done) {
          this.flyers.splice(i, 1);
          continue;
        }
        if (f.hidden || !f.img) continue;

        if (f.trailPts && f.trailPts.length > 0) {
          for (let j = f.trailPts.length - 1; j >= 0; j--) {
            f.trailPts[j].age += dt;
            if (f.trailPts[j].age > 0.22) f.trailPts.splice(j, 1);
          }
          if (f.trailPts.length >= 2) {
            this._drawPawFlightTrail(ctx, f.trailPts, f.size * 0.10);
          }
        }

        const maxDim = Math.max(1, f.img.naturalWidth || f.img.width, f.img.naturalHeight || f.img.height);
        const w = ((f.img.naturalWidth || f.img.width) / maxDim) * f.size;
        const h = ((f.img.naturalHeight || f.img.height) / maxDim) * f.size;
        const flipX = f.mirrorX ? -1 : 1;
        const flipY = f.mirrorY ? -1 : 1;

        if (f.showShadow) {
          const t = f.shadowT;
          const lift = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
          const offY = 12 * lift + 2;
          const shScale = Tween.lerp(0.95, 0.80, lift);
          ctx.save();
          ctx.globalAlpha = 0.18 * Tween.lerp(0.50, 1, lift);
          ctx.translate(f.x, f.y + offY);
          ctx.rotate(f.rot);
          ctx.scale(flipX * f.sx * shScale, flipY * f.sy * shScale);
          this._drawSilhouette(ctx, f.img, -w * 0.5, -h * 0.5, w, h, DREAMORY_SHADOW_SOFT);
          ctx.restore();
        }

        ctx.save();
        if (f.clipBottomY !== null) {
          ctx.beginPath();
          ctx.rect(0, 0, this.w, f.clipBottomY);
          ctx.clip();
        }
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.scale(flipX * f.sx, flipY * f.sy);
        ctx.drawImage(f.img, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      }
    }

    // Vệt gió mật ong – hồng đào thanh mảnh làm nền êm cho chuỗi dấu chân mèo
    _drawPawFlightTrail(ctx, pts, maxHalfW) {
      const n = pts.length;
      if (n < 2) return;
      const left = [];
      const right = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(n - 1, i + 1)];
        let tx = next.x - prev.x;
        let ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        tx /= len;
        ty /= len;
        const nx = -ty;
        const ny = tx;
        const frac = i / (n - 1);
        const taper = Math.pow(frac, 1.35) * (1 - Math.min(1, p.age / 0.22) * 0.5);
        const hw = Math.max(0.4, maxHalfW * taper);
        left.push({ x: p.x + nx * hw, y: p.y + ny * hw });
        right.push({ x: p.x - nx * hw, y: p.y - ny * hw });
      }
      const pStart = pts[0];
      const pEnd = pts[n - 1];
      ctx.save();
      const grad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      grad.addColorStop(0, "rgba(255, 190, 206, 0)");
      grad.addColorStop(0.5, "rgba(255, 224, 152, 0.36)");
      grad.addColorStop(1, "rgba(255, 248, 220, 0.68)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Vẽ bàn chân mèo tròn mũm mĩm chuẩn art style 2D Cozy (lông kem sáng liền khối + viền nâu #5E2E0E + đệm & 4 hạt đậu hồng)
    _drawCatPaw(ctx, r, topColor, botColor, strokeColor, halo = true) {
      if (r <= 0.6) return;
      // 4 chỏm ngón tròn bọc ngoài + thân bàn chân tạo silhouette liền khối cực dễ thương
      const outerToes = [
        { x: -0.58 * r, y: -0.06 * r, rx: 0.25 * r, ry: 0.28 * r, a: -0.35 },
        { x: -0.22 * r, y: -0.44 * r, rx: 0.26 * r, ry: 0.30 * r, a: -0.10 },
        { x: 0.22 * r, y: -0.44 * r, rx: 0.26 * r, ry: 0.30 * r, a: 0.10 },
        { x: 0.58 * r, y: -0.06 * r, rx: 0.25 * r, ry: 0.28 * r, a: 0.35 },
      ];
      const traceOuter = (mode) => {
        // Thân bàn chân tròn đầy đặn
        ctx.beginPath();
        ctx.ellipse(0, 0.20 * r, 0.62 * r, 0.50 * r, 0, 0, Math.PI * 2);
        if (mode === "stroke") ctx.stroke(); else ctx.fill();
        // 4 chỏm ngón nối liền khối
        for (let t = 0; t < outerToes.length; t++) {
          const tb = outerToes[t];
          ctx.beginPath();
          ctx.ellipse(tb.x, tb.y, tb.rx, tb.ry, tb.a, 0, Math.PI * 2);
          if (mode === "stroke") ctx.stroke(); else ctx.fill();
        }
      };

      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Lớp 0: Bóng đổ nâu ấm nhẹ giúp bàn chân nổi bật rõ ràng trên nền gỗ cam lv1
      if (halo) {
        ctx.save();
        ctx.shadowColor = "rgba(94, 46, 14, 0.32)";
        ctx.shadowBlur = Math.max(2.5, r * 0.26);
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = Math.max(1.2, r * 0.14);
        ctx.fillStyle = "#5E2E0E";
        traceOuter("fill");
        ctx.restore();
      }

      // Lớp 1: Viền nâu cacao chuẩn art game (#5E2E0E) bao quanh toàn bộ silhouette liền khối
      ctx.strokeStyle = strokeColor || "#5E2E0E";
      ctx.lineWidth = Math.max(2.2, r * 0.22);
      traceOuter("stroke");

      // Lớp 2: Tô đè màu lông mèo trắng kem sáng mượt (#FFFDF7 -> #FCE8C2) để xóa sạch nét chồng bên trong
      const furGrad = ctx.createLinearGradient(0, -0.74 * r, 0, 0.70 * r);
      furGrad.addColorStop(0, "#FFFFFF");
      furGrad.addColorStop(0.62, "#FFF9EE");
      furGrad.addColorStop(1, "#F7E0B8");
      ctx.fillStyle = furGrad;
      traceOuter("fill");

      // Lớp 3: Đệm lòng bàn chân hình hạt đậu/trái tim bo tròn mềm bên trong
      const padGrad = ctx.createLinearGradient(0, -0.05 * r, 0, 0.50 * r);
      padGrad.addColorStop(0, topColor || "#FF9EB8");
      padGrad.addColorStop(1, botColor || "#FF789B");
      ctx.fillStyle = padGrad;
      ctx.beginPath();
      ctx.moveTo(0, -0.02 * r);
      ctx.bezierCurveTo(0.22 * r, -0.02 * r, 0.37 * r, 0.12 * r, 0.36 * r, 0.31 * r);
      ctx.bezierCurveTo(0.35 * r, 0.45 * r, 0.20 * r, 0.50 * r, 0.08 * r, 0.44 * r);
      ctx.quadraticCurveTo(0, 0.40 * r, -0.08 * r, 0.44 * r);
      ctx.bezierCurveTo(-0.20 * r, 0.50 * r, -0.35 * r, 0.45 * r, -0.36 * r, 0.31 * r);
      ctx.bezierCurveTo(-0.37 * r, 0.12 * r, -0.22 * r, -0.02 * r, 0, -0.02 * r);
      ctx.closePath();
      ctx.fill();

      // Lớp 4: 4 hạt đậu ngón chân (toe beans) tròn xinh nằm gọn trong 4 chỏm lông kem
      for (let t = 0; t < outerToes.length; t++) {
        const tb = outerToes[t];
        ctx.beginPath();
        ctx.ellipse(tb.x * 0.96, tb.y * 0.94, tb.rx * 0.54, tb.ry * 0.54, tb.a, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lớp 5: Chấm sáng tinh tế trên đệm chính (giữ nét phẳng mịn Cozy 2D, không bóng nhựa)
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.ellipse(-0.10 * r, 0.16 * r, 0.095 * r, 0.055 * r, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Dấu chân mèo pastel phiên bản mini thanh mảnh & long lanh (lông trắng kem + đệm pastel đa sắc)
    _drawSparkleCatPaw(ctx, r, topColor, botColor, strokeColor) {
      if (r <= 0.6) return;
      const outerToes = [
        { x: -0.58 * r, y: -0.06 * r, rx: 0.25 * r, ry: 0.28 * r, a: -0.35 },
        { x: -0.22 * r, y: -0.44 * r, rx: 0.26 * r, ry: 0.30 * r, a: -0.10 },
        { x: 0.22 * r, y: -0.44 * r, rx: 0.26 * r, ry: 0.30 * r, a: 0.10 },
        { x: 0.58 * r, y: -0.06 * r, rx: 0.25 * r, ry: 0.28 * r, a: 0.35 },
      ];
      const traceOuter = (mode) => {
        ctx.beginPath();
        ctx.ellipse(0, 0.20 * r, 0.62 * r, 0.50 * r, 0, 0, Math.PI * 2);
        if (mode === "stroke") ctx.stroke(); else ctx.fill();
        for (let t = 0; t < outerToes.length; t++) {
          const tb = outerToes[t];
          ctx.beginPath();
          ctx.ellipse(tb.x, tb.y, tb.rx, tb.ry, tb.a, 0, Math.PI * 2);
          if (mode === "stroke") ctx.stroke(); else ctx.fill();
        }
      };

      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // Viền trắng sáng nhẹ bao ngoài khối bàn chân pastel
      ctx.strokeStyle = strokeColor || "#FFFFFF";
      ctx.lineWidth = Math.max(1.2, r * 0.20);
      traceOuter("stroke");

      // Thân bàn chân trắng sữa trong trẻo
      ctx.fillStyle = "#FFFDF9";
      traceOuter("fill");

      // Đệm & 4 hạt đậu ngón chân tô màu pastel đa sắc nổi bật
      const padGrad = ctx.createLinearGradient(0, -0.50 * r, 0, 0.50 * r);
      padGrad.addColorStop(0, topColor || "#FFE5F1");
      padGrad.addColorStop(1, botColor || "#FFA8CE");
      ctx.fillStyle = padGrad;
      ctx.beginPath();
      ctx.moveTo(0, -0.02 * r);
      ctx.bezierCurveTo(0.22 * r, -0.02 * r, 0.37 * r, 0.12 * r, 0.36 * r, 0.31 * r);
      ctx.bezierCurveTo(0.35 * r, 0.45 * r, 0.20 * r, 0.50 * r, 0.08 * r, 0.44 * r);
      ctx.quadraticCurveTo(0, 0.40 * r, -0.08 * r, 0.44 * r);
      ctx.bezierCurveTo(-0.20 * r, 0.50 * r, -0.35 * r, 0.45 * r, -0.36 * r, 0.31 * r);
      ctx.bezierCurveTo(-0.37 * r, 0.12 * r, -0.22 * r, -0.02 * r, 0, -0.02 * r);
      ctx.closePath();
      ctx.fill();
      for (let t = 0; t < outerToes.length; t++) {
        const tb = outerToes[t];
        ctx.beginPath();
        ctx.ellipse(tb.x * 0.96, tb.y * 0.94, tb.rx * 0.56, tb.ry * 0.56, tb.a, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawSilkyTrail(ctx, pts, maxHalfW) {
      const n = pts.length;
      if (n < 2) return;
      const left = [];
      const right = [];
      const leftCore = [];
      const rightCore = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(n - 1, i + 1)];
        let tx = next.x - prev.x;
        let ty = next.y - prev.y;
        const len = Math.hypot(tx, ty) || 1;
        tx /= len;
        ty /= len;
        const nx = -ty;
        const ny = tx;
        const frac = i / (n - 1);
        const taper = Math.pow(frac, 1.35) * (1 - Math.min(1, p.age / 0.22) * 0.45);
        const hw = Math.max(0.4, maxHalfW * taper);
        const chw = hw * 0.42;
        left.push({ x: p.x + nx * hw, y: p.y + ny * hw });
        right.push({ x: p.x - nx * hw, y: p.y - ny * hw });
        leftCore.push({ x: p.x + nx * chw, y: p.y + ny * chw });
        rightCore.push({ x: p.x - nx * chw, y: p.y - ny * chw });
      }
      const pStart = pts[0];
      const pEnd = pts[n - 1];
      ctx.save();
      const grad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      grad.addColorStop(0, "rgba(255, 198, 214, 0)");
      grad.addColorStop(0.45, "rgba(255, 224, 178, 0.46)");
      grad.addColorStop(1, "rgba(255, 248, 224, 0.78)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
      ctx.fill();

      const coreGrad = ctx.createLinearGradient(pStart.x, pStart.y, pEnd.x, pEnd.y);
      coreGrad.addColorStop(0, "rgba(255, 252, 242, 0)");
      coreGrad.addColorStop(0.6, "rgba(255, 252, 242, 0.45)");
      coreGrad.addColorStop(1, "rgba(255, 253, 246, 0.85)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.moveTo(leftCore[0].x, leftCore[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(leftCore[i].x, leftCore[i].y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(rightCore[i].x, rightCore[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawSilhouette(ctx, img, x, y, w, h, color) {
      const iw = Math.max(2, Math.ceil(w));
      const ih = Math.max(2, Math.ceil(h));
      if (this._tintCanvas.width < iw || this._tintCanvas.height < ih) {
        this._tintCanvas.width = Math.max(iw, this._tintCanvas.width);
        this._tintCanvas.height = Math.max(ih, this._tintCanvas.height);
      }
      const tc = this._tintCtx;
      tc.clearRect(0, 0, iw, ih);
      tc.globalCompositeOperation = "source-over";
      tc.drawImage(img, 0, 0, iw, ih);
      tc.globalCompositeOperation = "source-in";
      tc.fillStyle = color;
      tc.fillRect(0, 0, iw, ih);
      ctx.drawImage(this._tintCanvas, 0, 0, iw, ih, x, y, w, h);
    }

    _updateAndDrawParticles(ctx, list, dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        if (p.done) {
          list.splice(i, 1);
          continue;
        }
        if (p.kind === "coin3d") {
          p.age += dt;
          if (p.alpha <= 0.01) continue;
          const im = this.img("art/new_ui/coin_paw.png") || this.img("art/ui/coin_icon.png");
          if (im) {
            const nw = im.naturalWidth || 84;
            const nh = im.naturalHeight || 86;
            const sc = p.scale !== undefined ? p.scale : 1;
            const dh = p.size * sc;
            const dw = dh * (nw / Math.max(1, nh));
            const phase = p.age * 8.5 + (p.frameOffset || 0);
            const spinX = 0.68 + 0.32 * Math.abs(Math.cos(phase));
            const tilt = Math.sin(phase * 0.7) * 0.18;
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(tilt);
            ctx.scale(spinX, 1);
            ctx.drawImage(im, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();
          }
          continue;
        }

        if (p.delay && p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          list.splice(i, 1);
          continue;
        }
        const u = p.age / p.life;

        if (p.kind === "cat_touch_ripple") {
          const easeU = Tween.Ease.OutCubic(u);
          const r = Tween.lerp(p.r0, p.r1, easeU);
          const fadeOut = u < 0.20 ? 1 : Math.max(0, 1 - Math.pow((u - 0.20) / 0.80, 1.25));
          const alpha = (p.alpha0 || 0.80) * fadeOut;
          if (r <= 1 || alpha <= 0.01) continue;
          const lw = Math.max(0.8, (p.lineW0 || 2.0) * (1 - easeU * 0.5));

          ctx.save();
          ctx.translate(p.x, p.y);
          // Vầng sáng vàng kem / hồng đào additive tạo độ trong và lấp lánh
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = alpha * 0.48;
          ctx.strokeStyle = "#FFE2A8";
          ctx.lineWidth = lw + 3.0;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();

          // Vòng sóng lõi trắng tinh sắc nét
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === "cat_touch_paw") {
          let sc = 1;
          if (u < 0.28) {
            sc = Tween.lerp(0.52, 1.06, Tween.Ease.OutBack(u / 0.28));
          } else {
            sc = Tween.lerp(1.06, 0.96, (u - 0.28) / 0.72);
          }
          const fadeOut = u < 0.30 ? 1 : Math.max(0, 1 - Math.pow((u - 0.30) / 0.70, 1.4));
          const alpha = (p.alpha0 || 0.66) * fadeOut;
          const r = (p.r0 || 9) * sc;
          if (r <= 0.8 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          this._drawCatPaw(ctx, r, p.topColor, p.botColor, p.strokeColor, true);
          ctx.restore();
          continue;
        }

        if (p.kind === "cat_touch_paw_sparkle") {
          const easeU = Tween.Ease.OutCubic(u);
          const dist = Tween.lerp(p.dist0, p.dist1, easeU);
          const sx = p.x + Math.cos(p.angle) * dist;
          const sy = p.y + Math.sin(p.angle) * dist;
          // Nở bật nhanh, nhấp nháy lấp lánh nhẹ rồi thu nhỏ tan êm
          const twinkle = 0.88 + 0.12 * Math.sin(p.age * 32 + (p.twinklePhase || 0));
          const sc = (u < 0.26 ? Tween.Ease.OutBack(u / 0.26) : Math.max(0, 1 - (u - 0.26) / 0.74)) * twinkle;
          const alpha = (p.alpha0 || 0.94) * (u < 0.40 ? 1 : Math.max(0, 1 - (u - 0.40) / 0.60));
          const r = (p.r0 || 9) * sc;
          if (r <= 0.8 || alpha <= 0.01) continue;
          const rot = (p.rot0 || 0) + (p.vrot || 0) * p.age;

          ctx.save();
          ctx.translate(sx, sy);
          // 1. Hào quang pastel tỏa sáng mềm (lighter) tạo độ lung linh
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = alpha * 0.76;
          const glowR = r * 1.85;
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
          grad.addColorStop(0, p.glowColor || "rgba(255, 238, 175, 0.85)");
          grad.addColorStop(0.5, "rgba(255, 255, 255, 0.28)");
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // 2. Hình dấu chân mèo pastel mini thanh mảnh, rõ 4 ngón tròn
          ctx.rotate(rot);
          ctx.globalAlpha = alpha;
          this._drawSparkleCatPaw(ctx, r, p.topColor, p.botColor, p.strokeColor);

          // 3. Điểm lóe sao 4 cánh trắng sáng ở góc ngón tạo cảm giác lấp lánh
          const glintR = r * (0.38 + 0.16 * Math.sin(p.age * 42 + (p.twinklePhase || 0)));
          if (glintR > 0.7) {
            ctx.save();
            ctx.translate(r * 0.48, -r * 0.54);
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = alpha;
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
              const ang = (k * Math.PI) / 4;
              const rad = k % 2 === 0 ? glintR : glintR * 0.20;
              const px = Math.cos(ang) * rad;
              const py = Math.sin(ang) * rad;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "cat_touch_sparkle") {
          const easeU = Tween.Ease.OutCubic(u);
          const dist = Tween.lerp(p.dist0, p.dist1, easeU);
          const sx = p.x + Math.cos(p.angle) * dist;
          const sy = p.y + Math.sin(p.angle) * dist;
          // Lóe sáng nhanh, nhấp nháy nhẹ rồi thu nhỏ tan êm
          const twinkle = 0.84 + 0.16 * Math.sin(p.age * 34 + (p.twinklePhase || 0));
          const sc = (u < 0.28 ? Tween.Ease.OutBack(u / 0.28) : Math.max(0, 1 - (u - 0.28) / 0.72)) * twinkle;
          const alpha = (p.alpha0 || 0.96) * (u < 0.38 ? 1 : Math.max(0, 1 - (u - 0.38) / 0.62));
          const r = (p.r0 || 5) * sc;
          if (r <= 0.5 || alpha <= 0.01) continue;
          const inner = r * 0.21;
          const rot = (p.rot0 || 0) + (p.vrot || 0) * p.age;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          ctx.globalCompositeOperation = "lighter";
          // Hào quang mềm tỏa sáng (radial gradient) quanh ngôi sao
          const glowR = r * 1.45;
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
          grad.addColorStop(0, p.glowColor || "rgba(255, 240, 170, 0.75)");
          grad.addColorStop(0.55, "rgba(255, 224, 150, 0.25)");
          grad.addColorStop(1, "rgba(255, 224, 150, 0)");
          ctx.globalAlpha = alpha;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, glowR, 0, Math.PI * 2);
          ctx.fill();

          // Sao 4 cánh thanh mảnh sắc nét rực sáng
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const rad = k % 2 === 0 ? r : inner;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = p.color || "#FFFFFF";
          ctx.fill();

          // Lõi điểm sáng trắng tinh ở tâm tạo cảm giác lấp lánh
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(0.8, r * 0.24), 0, Math.PI * 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_dashed_ring") {
          const easeU = Tween.Ease.OutCubic(u);
          const r = Tween.lerp(p.r0, p.r1, easeU);
          const fadeIn = u < 0.14 ? u / 0.14 : 1;
          const fadeOut = u > 0.45 ? Math.max(0, 1 - (u - 0.45) / 0.55) : 1;
          const alpha = (p.alpha0 || 0.88) * fadeIn * fadeOut;
          if (r <= 1 || alpha <= 0.01) continue;
          const segs = p.segs || 5;
          const segSpan = (p.segSpan || Math.PI * 0.20) * (1 - easeU * 0.22);
          const rot = (p.rot0 || 0) + (p.vrot || 1.0) * p.age;
          const lw = Math.max(1.0, (p.lineW0 || 2.8) * (1 - easeU * 0.45));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          ctx.lineCap = "round";
          if (p.haloColor) {
            ctx.strokeStyle = p.haloColor;
            ctx.lineWidth = lw + 2.4;
            for (let s = 0; s < segs; s++) {
              const a0 = (s / segs) * Math.PI * 2 - segSpan * 0.5;
              ctx.beginPath();
              ctx.arc(0, 0, r, a0, a0 + segSpan);
              ctx.stroke();
            }
          }
          ctx.strokeStyle = p.color || "#FFADC2";
          ctx.lineWidth = lw;
          for (let s = 0; s < segs; s++) {
            const a0 = (s / segs) * Math.PI * 2 - segSpan * 0.5;
            ctx.beginPath();
            ctx.arc(0, 0, r, a0, a0 + segSpan);
            ctx.stroke();
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_print") {
          const damp = Math.max(0, 1 - (p.drag || 3.8) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += (p.vrot || 0) * dt;
          let sc = 1;
          let alpha = p.alpha0 !== undefined ? p.alpha0 : 1;
          if (u < 0.22) {
            sc = Tween.Ease.OutBack(u / 0.22);
          } else if (u > 0.62) {
            const k = (u - 0.62) / 0.38;
            sc = Math.max(0, 1 - k * 0.48);
            alpha *= Math.max(0, 1 - k * k);
          }
          const r = (p.r0 || 9) * sc;
          if (r <= 0.8 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          this._drawCatPaw(ctx, r, p.topColor, p.botColor, p.strokeColor, p.halo !== false);
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_stamp") {
          let sc = 1;
          let alpha = 1;
          let rise = 0;
          if (u < 0.24) {
            const k = u / 0.24;
            sc = Tween.lerp(0.35, 1.12, Tween.Ease.OutBack(k));
            rise = Tween.lerp(0, p.risePx * 0.35, k);
          } else if (u < 0.58) {
            const k = (u - 0.24) / 0.34;
            sc = Tween.lerp(1.12, 1.0, Tween.Ease.OutQuad(k));
            rise = Tween.lerp(p.risePx * 0.35, p.risePx * 0.72, k);
          } else {
            const k = (u - 0.58) / 0.42;
            sc = Tween.lerp(1.0, 1.18, Tween.Ease.OutQuad(k));
            rise = Tween.lerp(p.risePx * 0.72, p.risePx, k);
            alpha = Math.max(0, 1 - k * k);
          }
          const r = (p.r0 || 16) * sc;
          if (r <= 1 || alpha <= 0.01) continue;
          const rot = Tween.lerp(p.rot0 || 0, p.rot1 || 0, Tween.Ease.OutCubic(u));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.baseY - rise);
          ctx.rotate(rot);
          this._drawCatPaw(ctx, r, p.topColor, p.botColor, p.strokeColor, true);
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_step") {
          let sc = 1;
          let alpha = 0.92;
          if (u < 0.18) {
            sc = Tween.Ease.OutBack(u / 0.18);
          } else if (u > 0.42) {
            const k = (u - 0.42) / 0.58;
            sc = Math.max(0.25, 1 - k * 0.45);
            alpha = 0.92 * Math.max(0, 1 - k);
          }
          const r = (p.r0 || 7) * sc;
          if (r <= 0.7 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          this._drawCatPaw(ctx, r, p.topColor, p.botColor, p.strokeColor, true);
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_spark_drop") {
          const damp = Math.max(0, 1 - (p.drag || 4.4) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const sc = u < 0.18 ? Tween.Ease.OutBack(u / 0.18) : Math.max(0, 1 - (u - 0.18) / 0.82);
          const alpha = u > 0.55 ? Math.max(0, 1 - (u - 0.55) / 0.45) : 1;
          const len = (p.len0 || 10) * (0.45 + 0.55 * sc);
          const thick = (p.thick0 || 3) * sc;
          if (len <= 0.8 || thick <= 0.5 || alpha <= 0.01) continue;
          const ang = Math.atan2(p.vy, p.vx);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(len * 0.55, 0);
          ctx.quadraticCurveTo(0, thick, -len * 0.55, 0);
          ctx.quadraticCurveTo(0, -thick, len * 0.55, 0);
          ctx.closePath();
          ctx.lineJoin = "round";
          ctx.strokeStyle = p.strokeColor || PAW_STROKE_WARM;
          ctx.lineWidth = Math.max(1.0, thick * 0.45);
          ctx.stroke();
          ctx.fillStyle = p.color || "#FFE27A";
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_cloud") {
          const damp = Math.max(0, 1 - (p.drag || 4.2) * dt);
          p.vx *= damp;
          p.vy *= damp;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const easeU = Tween.Ease.OutCubic(u);
          const r = Tween.lerp(p.r0 || 6, p.r1 || 11, easeU);
          const alpha = (p.alpha0 || 0.88) * (u < 0.15 ? u / 0.15 : Math.max(0, 1 - Math.pow((u - 0.15) / 0.85, 1.5)));
          if (r <= 0.8 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.fillStyle = p.fillColor || "#FFF9EC";
          ctx.strokeStyle = p.strokeColor || PAW_STROKE_WARM;
          ctx.lineWidth = Math.max(1.0, r * 0.14);
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
          ctx.arc(-r * 0.48, r * 0.12, r * 0.46, 0, Math.PI * 2);
          ctx.arc(r * 0.48, r * 0.12, r * 0.46, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
          ctx.arc(-r * 0.48, r * 0.12, r * 0.46, 0, Math.PI * 2);
          ctx.arc(r * 0.48, r * 0.12, r * 0.46, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_mouth_glow") {
          const easeU = Tween.Ease.OutCubic(u);
          const rx = Tween.lerp(p.rx0, p.rx1, easeU);
          const ry = Tween.lerp(p.ry0, p.ry1, easeU);
          const alpha = (p.alpha0 || 0.82) * (u < 0.16 ? u / 0.16 : Math.max(0, 1 - (u - 0.16) / 0.84));
          if (rx <= 1 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.scale(1, ry / Math.max(1, rx));
          const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
          grad.addColorStop(0, "rgba(255, 253, 232, 0.95)");
          grad.addColorStop(0.55, "rgba(255, 218, 130, 0.56)");
          grad.addColorStop(1, "rgba(255, 185, 145, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "paw_mouth_ripple") {
          p.y += (p.vy || 0) * dt;
          const easeU = Tween.Ease.OutCubic(u);
          const rx = Tween.lerp(p.rx0, p.rx1, easeU);
          const ry = Tween.lerp(p.ry0, p.ry1, easeU);
          const alpha = (p.alpha0 || 0.88) * (1 - u * u);
          if (rx <= 1 || alpha <= 0.01) continue;
          const lw = Math.max(0.9, (p.lineW0 || 2.8) * (1 - easeU * 0.55));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          if (p.haloColor) {
            ctx.strokeStyle = p.haloColor;
            ctx.lineWidth = lw + 2.2;
            ctx.beginPath();
            ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
            ctx.stroke();
          }
          ctx.strokeStyle = p.color || "#FFE082";
          ctx.lineWidth = lw;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_ring") {
          const easeU = Tween.Ease.OutCubic(u);
          const r = Tween.lerp(p.r0, p.r1, easeU);
          const alpha = (p.alpha0 || 0.85) * (1 - u * u);
          if (r <= 0.5 || alpha <= 0.01) continue;
          ctx.save();
          if (p.fillColor && u < 0.75) {
            const fu = 1 - u / 0.75;
            ctx.globalAlpha = alpha * fu;
            ctx.fillStyle = p.fillColor;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.strokeStyle = p.strokeColor || "#FFAEC2";
          ctx.lineWidth = Math.max(0.6, (p.lineW0 || 2.4) * (1 - easeU * 0.75));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_bloom") {
          const easeU = Tween.Ease.OutCubic(u);
          const r = Tween.lerp(p.r0, p.r1, easeU);
          const alpha = (p.alpha0 || 0.6) * (u < 0.18 ? u / 0.18 : 1 - (u - 0.18) / 0.82);
          if (r <= 1 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          const grad = ctx.createRadialGradient(p.x, p.y, r * 0.08, p.x, p.y, r);
          grad.addColorStop(0, p.innerColor || "rgba(255, 250, 232, 0.92)");
          grad.addColorStop(0.50, p.midColor || "rgba(255, 214, 224, 0.48)");
          grad.addColorStop(1, "rgba(255, 214, 224, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_starburst") {
          const easeU = Tween.Ease.OutCubic(Math.min(1, u / 0.42));
          const r = Tween.lerp(p.r0, p.r1, easeU);
          const fadeIn = u < 0.16 ? u / 0.16 : 1;
          const fadeOut = u > 0.56 ? Math.max(0, 1 - (u - 0.56) / 0.44) : 1;
          const alpha = (p.alpha0 || 0.85) * fadeIn * fadeOut;
          if (r <= 1 || alpha <= 0.01) continue;
          const rays = p.rays || 10;
          const rot = (p.rot0 || 0) + (p.vrot || 0.6) * p.age;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          const grad = ctx.createRadialGradient(0, 0, r * 0.06, 0, 0, r);
          grad.addColorStop(0, p.colorInner || "rgba(255, 250, 222, 0.88)");
          grad.addColorStop(0.58, p.colorInner || "rgba(255, 226, 178, 0.44)");
          grad.addColorStop(1, p.colorOuter || "rgba(255, 200, 160, 0)");
          ctx.fillStyle = grad;
          const halfArc = (Math.PI / rays) * 0.44;
          for (let k = 0; k < rays; k++) {
            const a = (k / rays) * Math.PI * 2;
            const rr = k % 2 === 0 ? r : r * 0.78;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(
              Math.cos(a - halfArc) * rr * 0.55,
              Math.sin(a - halfArc) * rr * 0.55,
              Math.cos(a) * rr,
              Math.sin(a) * rr
            );
            ctx.quadraticCurveTo(
              Math.cos(a + halfArc) * rr * 0.55,
              Math.sin(a + halfArc) * rr * 0.55,
              0,
              0
            );
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_lock_ring") {
          let r;
          if (u < 0.36) {
            r = Tween.lerp(p.rStart, p.rLock, Tween.Ease.OutBack(u / 0.36));
          } else {
            const k = (u - 0.36) / 0.64;
            r = Tween.lerp(p.rLock, p.rLock * 1.14, Tween.Ease.OutQuad(k));
          }
          const fadeIn = u < 0.14 ? u / 0.14 : 1;
          const fadeOut = u > 0.64 ? Math.max(0, 1 - (u - 0.64) / 0.36) : 1;
          const alpha = (p.alpha0 || 0.95) * fadeIn * fadeOut;
          if (r <= 1 || alpha <= 0.01) continue;
          const rot = (p.rot0 || 0) + Tween.Ease.OutCubic(u) * 0.85;
          const lw = p.lineW || 5;
          const segSpan = Math.PI * 0.30;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          ctx.lineCap = "round";
          // 2 lớp thanh thoát: viền kem mảnh tách nền -> cung ngọc lam dịu
          for (let pass = 0; pass < 2; pass++) {
            ctx.strokeStyle = pass === 0
              ? (p.outlineColor || "#FFFDF8")
              : (p.color || "#5CD4AA");
            ctx.lineWidth = pass === 0 ? lw + 2.4 : lw;
            for (let q = 0; q < 4; q++) {
              const a0 = q * (Math.PI * 0.5) - segSpan * 0.5;
              ctx.beginPath();
              ctx.arc(0, 0, r, a0, a0 + segSpan);
              ctx.stroke();
            }
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_sparkle") {
          const damp = Math.max(0, 1 - (p.drag || 3.4) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += (p.vrot || 0) * dt;
          let sc = 1;
          let alpha = 1;
          if (u < 0.26) {
            sc = Tween.Ease.OutBack(u / 0.26);
          } else if (u > 0.62) {
            const k = (u - 0.62) / 0.38;
            sc = Math.max(0, 1 - Tween.Ease.InQuad(k));
            alpha = Math.max(0, 1 - k);
          }
          const r = (p.size0 != null ? p.size0 : (p.size || 10)) * sc * 0.5;
          if (r <= 0.6 || alpha <= 0.01) continue;
          const inner = r * 0.26;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(inner * 0.5, -inner * 0.5, r, 0);
          ctx.quadraticCurveTo(inner * 0.5, inner * 0.5, 0, r);
          ctx.quadraticCurveTo(-inner * 0.5, inner * 0.5, -r, 0);
          ctx.quadraticCurveTo(-inner * 0.5, -inner * 0.5, 0, -r);
          ctx.closePath();
          ctx.lineJoin = "round";
          ctx.strokeStyle = p.strokeColor || DREAMORY_STROKE_WARM;
          ctx.lineWidth = Math.max(1.2, Math.min(2.2, r * 0.28));
          ctx.stroke();
          ctx.fillStyle = p.color || "#FFF8DC";
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_petal") {
          const damp = Math.max(0, 1 - (p.drag || 3.4) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          const sway = Math.cos(p.age * (p.swaySpd || 5) + (p.phase || 0)) * (p.swayAmp || 4);
          p.x += (p.vx + sway) * dt;
          p.y += p.vy * dt;
          p.rot += (p.vrot || 0) * dt;
          let sc = 1;
          let alpha = 1;
          if (u < 0.16) sc = Tween.Ease.OutBack(u / 0.16);
          else if (u > 0.68) {
            const k = (u - 0.68) / 0.32;
            sc = Math.max(0, 1 - k * 0.55);
            alpha = Math.max(0, 1 - k);
          }
          const sz = (p.size0 != null ? p.size0 : (p.size || 10)) * sc;
          if (sz <= 0.8 || alpha <= 0.01) continue;
          const tilt = 0.55 + 0.45 * Math.cos(p.age * (p.swaySpd || 5) + (p.phase || 0));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(tilt, 1);
          ctx.beginPath();
          if (p.shape === "heart") {
            const s = sz * 0.48;
            ctx.moveTo(0, s * 0.85);
            ctx.bezierCurveTo(-s * 1.2, s * 0.15, -s * 1.0, -s * 0.95, 0, -s * 0.32);
            ctx.bezierCurveTo(s * 1.0, -s * 0.95, s * 1.2, s * 0.15, 0, s * 0.85);
            ctx.closePath();
          } else if (p.shape === "diamond") {
            const s = sz * 0.5;
            ctx.moveTo(0, -s);
            ctx.quadraticCurveTo(s * 0.45, -s * 0.45, s * 0.78, 0);
            ctx.quadraticCurveTo(s * 0.45, s * 0.45, 0, s);
            ctx.quadraticCurveTo(-s * 0.45, s * 0.45, -s * 0.78, 0);
            ctx.quadraticCurveTo(-s * 0.45, -s * 0.45, 0, -s);
            ctx.closePath();
          } else {
            const rw = sz * 0.52;
            const rh = sz * 0.30;
            const rad = rh;
            ctx.moveTo(-rw + rad, -rh);
            ctx.lineTo(rw - rad, -rh);
            ctx.arc(rw - rad, 0, rad, -Math.PI * 0.5, Math.PI * 0.5);
            ctx.lineTo(-rw + rad, rh);
            ctx.arc(-rw + rad, 0, rad, Math.PI * 0.5, Math.PI * 1.5);
            ctx.closePath();
          }
          ctx.lineJoin = "round";
          ctx.strokeStyle = p.strokeColor || DREAMORY_STROKE_WARM;
          ctx.lineWidth = Math.max(1.2, Math.min(2.0, sz * 0.18));
          ctx.stroke();
          ctx.fillStyle = p.color || "#FF9EB5";
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "dream_pearl") {
          const damp = Math.max(0, 1 - (p.drag || 3.8) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const sc = u < 0.2 ? Tween.Ease.OutBack(u / 0.2) : 1 - (u - 0.2) / 0.8 * 0.65;
          const alpha = u < 0.2 ? 1 : Math.max(0, 1 - (u - 0.2) / 0.8);
          const r = Math.max(0.6, (p.r0 != null ? p.r0 : (p.r || 4)) * sc);
          if (alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = p.strokeColor || DREAMORY_STROKE_WARM;
          ctx.lineWidth = Math.max(1.0, r * 0.36);
          ctx.stroke();
          ctx.fillStyle = p.color || "#FFF8DC";
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "touch") {
          const rOuter = Tween.lerp(p.r0, p.r1, Tween.Ease.OutCubic(u));
          const rInner = Tween.lerp(p.r0 * 0.65, p.r1 * 0.62, Tween.Ease.OutQuad(u));
          ctx.save();
          ctx.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.78})`;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, rOuter, 0, Math.PI * 2);
          ctx.stroke();
          if (u < 0.7) {
            const u2 = u / 0.7;
            ctx.fillStyle = `rgba(255,255,255,${(1 - u2) * 0.42})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, rInner, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "checkmark") {
          const im = this.img("art/vfx/checkmark_green_big.png");
          if (!im) continue;
          let sc = 1, alpha = 1;
          if (p.age < 0.16) sc = Tween.Ease.OutBack(p.age / 0.16);
          else if (p.age > 0.30) {
            const k = (p.age - 0.30) / 0.16;
            sc = Math.max(0, 1 - Tween.Ease.InBack(k));
            alpha = Math.max(0, 1 - k);
          }
          const curY = p.baseY - Tween.Ease.OutQuad(Math.min(1, p.age / 0.26)) * (this.u() * 0.13);
          const nw = im.naturalWidth || 178;
          const nh = im.naturalHeight || 155;
          const dw = p.size * Math.max(0, sc);
          const dh = dw * (nh / nw);
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.drawImage(im, p.x - dw * 0.5, curY - dh * 0.5, dw, dh);
          ctx.restore();
          continue;
        }

        if (p.kind === "cross_red") {
          const im = this.img("art/vfx/cross_red.png");
          if (!im) continue;
          let sc = 1, alpha = 1;
          if (p.age < 0.14) sc = Tween.Ease.OutBack(p.age / 0.14);
          else if (p.age > 0.36) {
            const k = (p.age - 0.36) / 0.16;
            sc = Math.max(0, 1 - k * 0.6);
            alpha = Math.max(0, 1 - k);
          }
          const rot = Math.sin(p.age * 32) * 0.14 * (1 - u);
          const sz = p.size * Math.max(0, sc);
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(rot);
          ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
          continue;
        }

        if (p.kind === "dot") {
          p.vy += (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const r = Math.max(0.8, p.size0 * (1 - u * 0.7));
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - u);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "twinkle") {
          const im = this.img(p.sp);
          if (!im) continue;
          let sc = 0, alpha = 1;
          if (u < 0.38) {
            sc = Tween.Ease.OutBack(u / 0.38);
          } else {
            const k = (u - 0.38) / 0.62;
            sc = Math.max(0, 1 - k);
            alpha = Math.max(0, 1 - k);
          }
          const sz = p.maxSize * sc;
          if (sz <= 0.5) continue;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(u * ((120 * Math.PI) / 180));
          ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
          continue;
        }

        if (p.kind === "ember") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const r = p.size0 * (1 - u * 0.75);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 1 - u;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "win_flash") {
          const peak = u < 0.22 ? u / 0.22 : Math.pow(1 - (u - 0.22) / 0.78, 1.5);
          const alpha = (p.alpha0 || 0.36) * Math.max(0, peak);
          if (alpha <= 0.005) continue;
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = alpha;
          const maxR = Math.max(this.w, this.h) * 0.85;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, maxR);
          grad.addColorStop(0, "rgba(255, 248, 212, 1)");
          grad.addColorStop(0.45, "rgba(255, 216, 178, 0.55)");
          grad.addColorStop(1, "rgba(255, 192, 212, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, this.w, this.h);
          ctx.restore();
          continue;
        }

        if (p.kind === "bokeh_rise") {
          p.x += (p.vx + Math.sin(p.age * 2.2 + (p.phase || 0)) * 12) * dt;
          p.y += p.vy * dt;
          const fadeIn = u < 0.22 ? u / 0.22 : 1;
          const fadeOut = u > 0.65 ? (1 - u) / 0.35 : 1;
          const alpha = (p.alpha0 || 0.45) * fadeIn * fadeOut;
          if (alpha <= 0.01) continue;
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = alpha;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          grad.addColorStop(0, "#FFFDF5");
          grad.addColorStop(0.38, p.color || "#FFE89E");
          grad.addColorStop(1, "rgba(255, 232, 160, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "firework_rocket") {
          const easeT = 1 - Math.pow(1 - Math.min(1, u), 2.15);
          const inv = 1 - easeT;
          p.x = inv * inv * p.x0 + 2 * inv * easeT * p.cx + easeT * easeT * p.x1;
          p.y = inv * inv * p.y0 + 2 * inv * easeT * p.cy + easeT * easeT * p.y1;
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 10) p.trail.shift();

          // Rải tàn lửa li ti rơi nhẹ sau đuôi khi phóng lên
          if (u < 0.88 && Math.random() < 0.55) {
            list.push({
              kind: "firework_ember",
              x: p.x + (Math.random() - 0.5) * 3,
              y: p.y + (Math.random() - 0.5) * 3,
              vx: (Math.random() - 0.5) * 26,
              vy: 28 + Math.random() * 32,
              r: 1.3 + Math.random() * 1.1,
              color: p.coreColor || "#FFF5C8",
              age: 0,
              life: 0.22 + Math.random() * 0.14,
            });
          }

          // Vẽ vệt đuôi thuôn nhọn (tapered glowing tail) + đầu quả pháo sáng rực
          if (p.trail.length >= 2) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.lineCap = "round";
            const n = p.trail.length;
            for (let k = 1; k < n; k++) {
              const frac = k / (n - 1);
              ctx.globalAlpha = frac * frac * 0.85;
              ctx.strokeStyle = frac > 0.65 ? "#FFFDF6" : p.color;
              ctx.lineWidth = Math.max(0.8, 3.6 * frac);
              ctx.beginPath();
              ctx.moveTo(p.trail[k - 1].x, p.trail[k - 1].y);
              ctx.lineTo(p.trail[k].x, p.trail[k].y);
              ctx.stroke();
            }
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = "#FFFDF8";
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          if (p.age + dt >= p.life && !p._detonated) {
            p._detonated = true;
            this.playWinFirework(p.x1, p.y1, p.scale, p.pair);
          }
          continue;
        }

        if (p.kind === "firework_ember") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const al = Math.max(0, 1 - u);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = al * 0.78;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.6, p.r * (1 - u * 0.5)), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "firework_spark") {
          const damp = Math.exp(-(p.drag || 3.3) * dt);
          p.vx *= damp;
          p.vy = p.vy * damp + (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.trail.push({ x: p.x, y: p.y });
          const maxT = p.maxTrail || 8;
          if (p.trail.length > maxT) p.trail.shift();

          const fade = u < 0.62 ? 1 : Math.pow(Math.max(0, 1 - (u - 0.62) / 0.38), 1.35);
          const twinkle =
            p.twinkle && u > 0.56
              ? 0.32 + 0.68 * Math.abs(Math.sin(p.age * 26 + (p.phase || 0)))
              : 1;
          const alpha = fade * twinkle;
          if (alpha <= 0.015) continue;

          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.lineCap = "round";
          const n = p.trail.length;
          for (let k = 1; k < n; k++) {
            const frac = k / (n - 1);
            ctx.globalAlpha = alpha * frac * frac * 0.90;
            ctx.strokeStyle = frac > 0.78 && u < 0.45 ? p.coreColor || "#FFFDF6" : p.color;
            ctx.lineWidth = Math.max(0.6, (p.width || 2.4) * (0.25 + 0.75 * frac));
            ctx.beginPath();
            ctx.moveTo(p.trail[k - 1].x, p.trail[k - 1].y);
            ctx.lineTo(p.trail[k].x, p.trail[k].y);
            ctx.stroke();
          }
          // Đầu tia sáng trắng kem sắc nét
          ctx.globalAlpha = alpha * 0.95;
          ctx.fillStyle = u < 0.45 ? "#FFFDF8" : p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.9, (p.width || 2.4) * 0.58 * (1 - u * 0.35)), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "confetti") {
          p.vx *= Math.max(0, 1 - p.drag * dt);
          p.vy += p.gravity * dt;
          const ph = p.phase || 0;
          const wsp = p.wobbleSpd || 4.5;
          p.x += p.vx * dt + Math.sin(p.age * wsp + ph) * 30 * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          const fadeIn = u < 0.08 ? u / 0.08 : 1;
          const fadeOut = u > 0.78 ? (1 - u) / 0.22 : 1;
          const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut));
          const tiltX = 0.44 + 0.56 * Math.abs(Math.cos(p.age * wsp + ph));
          const sz = p.size || 10;
          ctx.save();
          ctx.globalAlpha = alpha * 0.96;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(tiltX, 1);

          ctx.beginPath();
          if (p.shape === "heart") {
            const s = sz * 0.52;
            ctx.moveTo(0, s * 0.75);
            ctx.bezierCurveTo(-s * 1.15, s * 0.1, -s * 1.1, -s * 0.95, 0, -s * 0.3);
            ctx.bezierCurveTo(s * 1.1, -s * 0.95, s * 1.15, s * 0.1, 0, s * 0.75);
          } else if (p.shape === "petal") {
            const rx = sz * 0.54;
            const ry = sz * 0.34;
            ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          } else if (p.shape === "diamond") {
            const s = sz * 0.52;
            ctx.moveTo(0, -s);
            ctx.quadraticCurveTo(s * 0.35, -s * 0.35, s * 0.78, 0);
            ctx.quadraticCurveTo(s * 0.35, s * 0.35, 0, s);
            ctx.quadraticCurveTo(-s * 0.35, s * 0.35, -s * 0.78, 0);
            ctx.quadraticCurveTo(-s * 0.35, -s * 0.35, 0, -s);
          } else if (p.shape === "star4") {
            const s = sz * 0.58;
            const k = s * 0.28;
            ctx.moveTo(0, -s);
            ctx.quadraticCurveTo(k * 0.4, -k * 0.4, s, 0);
            ctx.quadraticCurveTo(k * 0.4, k * 0.4, 0, s);
            ctx.quadraticCurveTo(-k * 0.4, k * 0.4, -s, 0);
            ctx.quadraticCurveTo(-k * 0.4, -k * 0.4, 0, -s);
          } else {
            // Pill / ruy-băng bo tròn mềm
            const w = sz * 1.05;
            const h = sz * 0.52;
            const r = h * 0.5;
            ctx.moveTo(-w * 0.5 + r, -h * 0.5);
            ctx.lineTo(w * 0.5 - r, -h * 0.5);
            ctx.arc(w * 0.5 - r, 0, r, -Math.PI * 0.5, Math.PI * 0.5);
            ctx.lineTo(-w * 0.5 + r, h * 0.5);
            ctx.arc(-w * 0.5 + r, 0, r, Math.PI * 0.5, Math.PI * 1.5);
          }
          ctx.closePath();

          // Fill pastel tươi sáng + viền kem nhẹ để không bao giờ bị tối/xám trên nền tím
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 250, 238, 0.52)";
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Ánh sáng kem mỏng tạo độ bóng 2D cozy
          ctx.globalAlpha = alpha * 0.36;
          ctx.fillStyle = "#FFFDF8";
          ctx.beginPath();
          ctx.ellipse(-sz * 0.10, -sz * 0.10, sz * 0.20, sz * 0.10, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "sprite") {
          p.vy += (p.gravity || 0) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += (p.vrot || 0) * dt;
          const im = this.img(p.sp);
          if (!im) continue;
          const sz = Tween.lerp(p.size0, p.size1, u);
          const al = Tween.lerp(p.alpha0, p.alpha1, u);
          if (sz <= 0.5 || al <= 0.01) continue;
          ctx.save();
          if (p.additive) ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = Math.max(0, al);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          if (p.tint) {
            this._drawSilhouette(ctx, im, -sz * 0.5, -sz * 0.5, sz, sz, p.tint);
          } else {
            ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
          }
          ctx.restore();
          continue;
        }

        if (p.kind === "dust_puff") {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= Math.max(0, 1 - 3.6 * dt);
          p.vy *= Math.max(0, 1 - 2.4 * dt);
          const r = Tween.lerp(p.r0, p.r1, Tween.Ease.OutQuad(u));
          const alpha = p.alpha0 * (u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8);
          if (r <= 0.5 || alpha <= 0.01) continue;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          const grad = ctx.createRadialGradient(p.x, p.y, r * 0.12, p.x, p.y, r);
          if (p.warm) {
            grad.addColorStop(0, "rgba(255, 248, 232, 0.96)");
            grad.addColorStop(0.55, "rgba(248, 224, 194, 0.65)");
            grad.addColorStop(1, "rgba(240, 206, 170, 0)");
          } else {
            grad.addColorStop(0, "rgba(255, 252, 244, 0.95)");
            grad.addColorStop(0.58, "rgba(250, 236, 214, 0.62)");
            grad.addColorStop(1, "rgba(244, 220, 190, 0)");
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        if (p.kind === "cute_emote") {
          let sc = 1;
          let alpha = 1;
          if (u < 0.22) {
            sc = Tween.Ease.OutBack(u / 0.22);
          } else if (u > 0.72) {
            const k = (u - 0.72) / 0.28;
            sc = 1 - k * 0.25;
            alpha = 1 - k;
          }
          const curY = p.baseY - Tween.Ease.OutQuad(u) * p.risePx;
          const curX = p.baseX + Math.sin(p.age * 6.2 + p.phase) * p.swayPx;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.translate(curX, curY);
          ctx.scale(Math.max(0.01, sc), Math.max(0.01, sc));
          ctx.font = `${p.fontSize}px 'Poetsen One', 'Baloo2', 'Nunito', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.strokeStyle = p.strokeColor || "#6A381F";
          ctx.lineWidth = Math.max(3.2, p.fontSize * 0.18);
          ctx.strokeText(p.symbol, 0, 0);
          ctx.fillStyle = p.fillColor || "#FF7E95";
          ctx.fillText(p.symbol, 0, 0);
          ctx.restore();
        }
      }
    }

    _updateAndDrawBanners(ctx, dt) {
      for (let i = this.banners.length - 1; i >= 0; i--) {
        const b = this.banners[i];
        b.age += dt;
        if (b.age >= b.life) {
          this.banners.splice(i, 1);
          continue;
        }
        const u = b.age / b.life;

        if (b.kind === "emoji") {
          const unit = this.u();
          let sc = 1, alpha = 1;
          if (b.isClap) {
            if (u < 0.18) sc = Tween.lerp(0.55, 1.15, Tween.Ease.OutBack(u / 0.18));
            else if (u < 0.28) sc = Tween.lerp(1.15, 1.0, (u - 0.18) / 0.10);
            else if (u < 0.42) sc = 1.0 - Math.sin(((u - 0.28) / 0.14) * Math.PI) * 0.16;
            else if (u < 0.58) sc = 1.0 - Math.sin(((u - 0.42) / 0.16) * Math.PI) * 0.16;
            else if (u > 0.74) {
              const k = (u - 0.74) / 0.26;
              sc = 1 - k * 0.30;
              alpha = 1 - k;
            }
          } else {
            if (u < 0.22) sc = Tween.lerp(0.50, 1.15, Tween.Ease.OutBack(u / 0.22));
            else if (u < 0.38) sc = Tween.lerp(1.15, 1.0, (u - 0.22) / 0.16);
            else if (u > 0.72) {
              const k = (u - 0.72) / 0.28;
              sc = 1 - k * 0.22;
              alpha = 1 - k;
            }
          }
          const y = b.startY - Tween.Ease.OutQuad(u) * (unit * 0.20);
          const mainIm = this.img(b.isClap ? "art/vfx/clapping_hands.png" : "art/vfx/thumbs_up.png");
          if (mainIm) {
            const badgeR = unit * 0.265 * sc;
            const ringCol = b.isClap ? "#F6B0C4" : "#F5D276";
            const maxDim = unit * 0.35 * sc;
            const nw = mainIm.naturalWidth || 200;
            const nh = mainIm.naturalHeight || 244;
            const aspect = nw / Math.max(1, nh);
            const dw = aspect >= 1 ? maxDim : maxDim * aspect;
            const dh = aspect >= 1 ? maxDim / aspect : maxDim;

            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.translate(b.x, y);

            // Huy hiệu tròn kem trắng mini thanh lịch tách nền nhẹ nhàng
            ctx.shadowColor = "rgba(110, 72, 84, 0.22)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
            ctx.fillStyle = "#FFFDF8";
            ctx.fill();

            ctx.shadowColor = "transparent";
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // Viền đệm pastel mảnh + viền nâu ấm thanh mảnh bên ngoài
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(1, badgeR - 2.2), 0, Math.PI * 2);
            ctx.strokeStyle = ringCol;
            ctx.lineWidth = Math.max(2.0, badgeR * 0.085);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
            ctx.strokeStyle = DREAMORY_STROKE_WARM;
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Icon emoji bên trong huy hiệu
            ctx.save();
            ctx.rotate(b.isClap ? Math.sin(u * Math.PI * 6) * 0.05 : Math.sin(u * Math.PI * 3) * 0.07 * (1 - u));
            ctx.drawImage(mainIm, -dw * 0.5, -dh * 0.5, dw, dh);
            ctx.restore();

            if (b.isClap && u > 0.24 && u < 0.74) {
              const linesIm = this.img("art/vfx/clap_lines.png");
              if (linesIm) {
                const lsz = unit * 0.16 * (0.88 + Math.sin(u * Math.PI * 8) * 0.12);
                const ox = badgeR * 0.90;
                const oy = -badgeR * 0.80;
                ctx.drawImage(linesIm, ox - lsz * 0.5, oy - lsz * 0.5, lsz, lsz);
                ctx.save();
                ctx.scale(-1, 1);
                ctx.drawImage(linesIm, ox - lsz * 0.5, oy - lsz * 0.5, lsz, lsz);
                ctx.restore();
              }
            }
            ctx.restore();
          }
          continue;
        }

        const isFire = b.kind === "onfire";
        const unit = this.u();
        let sx = 1, sy = 1, alpha = 1, shakeX = 0, shakeY = 0, rot = 0;
        if (isFire) {
          if (u < 0.16) {
            const k = u / 0.16;
            sx = sy = Tween.lerp(0.65, 1.12, Tween.Ease.OutBack(k));
            alpha = Math.min(1, k * 2.5);
          } else if (u < 0.30) {
            const k = (u - 0.16) / 0.14;
            sx = sy = Tween.lerp(1.12, 1.0, Tween.Ease.OutQuad(k));
            shakeX = (Math.random() - 0.5) * 2.0 * (1 - k);
            shakeY = (Math.random() - 0.5) * 1.6 * (1 - k);
          } else if (u > 0.78) {
            const k = (u - 0.78) / 0.22;
            sx = sy = Tween.lerp(1.0, 1.06, k);
            alpha = 1 - k;
          }
          rot = Math.sin(u * Math.PI * 2) * 0.018;
        } else {
          if (u < 0.18) {
            const k = u / 0.18;
            sx = Tween.lerp(0.65, 1.12, Tween.Ease.OutBack(k));
            sy = Tween.lerp(0.70, 1.08, Tween.Ease.OutBack(k));
          } else if (u < 0.32) {
            const k = (u - 0.18) / 0.14;
            sx = Tween.lerp(1.12, 1.0, Tween.Ease.OutQuad(k));
            sy = Tween.lerp(1.08, 1.0, Tween.Ease.OutQuad(k));
          } else if (u > 0.74) {
            const k = (u - 0.74) / 0.26;
            sx = sy = 1 - k * 0.18;
            alpha = 1 - k;
          }
          rot = Tween.lerp(b.tiltRad || -0.055, (b.tiltRad || -0.055) * 0.35, u);
        }

        const curY = b.startY - Tween.Ease.OutQuad(u) * (unit * (isFire ? 0.26 : 0.28)) + shakeY;
        const fontSize = Math.round(unit * (isFire ? 0.29 : 0.255));

        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(b.x + shakeX, curY);
        ctx.rotate(rot);
        ctx.scale(sx, sy);
        ctx.font = `${fontSize}px 'Poetsen One', 'Baloo2', 'Nunito', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;

        const drawMiniStar = (px, py, sr, fillCol) => {
          const inner = sr * 0.28;
          ctx.save();
          ctx.translate(px, py);
          ctx.beginPath();
          ctx.moveTo(0, -sr);
          ctx.quadraticCurveTo(inner * 0.45, -inner * 0.45, sr, 0);
          ctx.quadraticCurveTo(inner * 0.45, inner * 0.45, 0, sr);
          ctx.quadraticCurveTo(-inner * 0.45, inner * 0.45, -sr, 0);
          ctx.quadraticCurveTo(-inner * 0.45, -inner * 0.45, 0, -sr);
          ctx.closePath();
          ctx.strokeStyle = DREAMORY_STROKE_WARM;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = fillCol;
          ctx.fill();
          ctx.restore();
        };

        const textHalfW = ctx.measureText(b.text).width * 0.5;

        if (isFire) {
          // Dreamory Cozy Fever: viền ngoài cùng nâu mận ấm (không viền trắng chói) + đế 2.5D mảnh + ruột mật ong đào dịu
          ctx.shadowColor = "rgba(88, 44, 48, 0.30)";
          ctx.shadowBlur = 6;
          ctx.shadowOffsetY = 2.5;
          ctx.strokeStyle = "#763A40";
          ctx.lineWidth = Math.max(3.8, Math.round(fontSize * 0.155));
          ctx.strokeText(b.text, 0, 2.0);

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.strokeStyle = "#8E4B52";
          ctx.lineWidth = Math.max(3.5, Math.round(fontSize * 0.145));
          ctx.strokeText(b.text, 0, 0);

          const grad = ctx.createLinearGradient(0, -fontSize * 0.48, 0, fontSize * 0.48);
          grad.addColorStop(0, "#FFF6D6");
          grad.addColorStop(0.48, "#FFD178");
          grad.addColorStop(1, "#F2927A");
          ctx.fillStyle = grad;
          ctx.fillText(b.text, 0, 0);

          const pulse = 0.88 + 0.18 * Math.sin(u * Math.PI * 5);
          drawMiniStar(-textHalfW - fontSize * 0.22, -fontSize * 0.24, fontSize * 0.18 * pulse, "#FFF4B8");
          drawMiniStar(textHalfW + fontSize * 0.22, fontSize * 0.18, fontSize * 0.15 * (1.7 - pulse), "#FFA8BE");
        } else {
          // Dreamory Cozy Praise: viền ngoài cùng tông trầm ấm cùng màu (bỏ viền trắng chói) + đế 2.5D mảnh + ruột pastel dịu
          const themes = [
            { stroke: "#A8506A", lip: "#843A51", top: "#FFF9FB", bot: "#FFC8DA", star: "#FFE494" },
            { stroke: "#A8682B", lip: "#834E1D", top: "#FFFBF0", bot: "#FFD992", star: "#FFA8BE" },
            { stroke: "#3A7E68", lip: "#2A604F", top: "#F6FFFB", bot: "#B4ECD6", star: "#FFE494" },
            { stroke: "#6A519E", lip: "#503B7C", top: "#FAF7FF", bot: "#D9C9FF", star: "#FFE494" },
          ];
          const th = themes[(b.colorSeed || 0) % themes.length];

          ctx.shadowColor = "rgba(84, 52, 62, 0.26)";
          ctx.shadowBlur = 5;
          ctx.shadowOffsetY = 2.0;
          ctx.strokeStyle = th.lip;
          ctx.lineWidth = Math.max(3.6, Math.round(fontSize * 0.145));
          ctx.strokeText(b.text, 0, 1.8);

          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.strokeStyle = th.stroke;
          ctx.lineWidth = Math.max(3.3, Math.round(fontSize * 0.135));
          ctx.strokeText(b.text, 0, 0);

          const grad = ctx.createLinearGradient(0, -fontSize * 0.48, 0, fontSize * 0.48);
          grad.addColorStop(0, th.top);
          grad.addColorStop(1, th.bot);
          ctx.fillStyle = grad;
          ctx.fillText(b.text, 0, 0);

          const pulse = 0.88 + 0.18 * Math.sin(u * Math.PI * 5);
          drawMiniStar(textHalfW + fontSize * 0.20, -fontSize * 0.24, fontSize * 0.17 * pulse, th.star);
          drawMiniStar(-textHalfW - fontSize * 0.18, fontSize * 0.18, fontSize * 0.14 * (1.7 - pulse), "#FFF8DC");
        }
        ctx.restore();
      }
    }

    _drawRoomClear(ctx) {
      const s = this.roomClearState;
      if (!s || !s.active || s.alpha <= 0.01) return;
      const fontSize = Math.round(this.u() * 0.50);
      this.drawArchedText(ctx, s.text, s.x, s.y, fontSize, s.scale, s.alpha, 14);
    }
  }

  window.VFX = new VFXEngine();
})();
