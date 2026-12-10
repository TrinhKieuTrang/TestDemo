// PSD Level Tester Controller (Art & GD Workflow)
// Runs 100% client-side: parses .psd -> trims alpha -> builds polygons -> injects into real TidyRoomGame.
(function () {
  "use strict";

  const DESIGN_HEIGHT = 1560;
  const CAT_COLORS = [
    "#38bdf8", "#f472b6", "#fbbf24", "#34d399", "#a78bfa",
    "#fb7185", "#2dd4bf", "#f97316", "#60a5fa", "#c084fc",
  ];
  const UI_GROUP_NAMES = new Set(["win", "lose", "tut", "chat", "màn_play", "man_play", "ui", "hud"]);

  const state = {
    gameReady: false,
    fileName: "",
    psd: null,
    // Ordered bottom-to-top (index 0 = lowest Z-order, last = highest Z-order)
    entries: [],
    bgEntryId: null,
    categories: [], // [{ id: 100, name: "Nhóm 1", color: "#...", iconEntryId: null }]
    selectedEntryIds: new Set(),
    nextCatId: 100,
    levelLoadedOnce: false,
    analyticsTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  function setStatus(msg, type = "info") {
    const bar = $("psd-status-bar");
    if (!bar) return;
    if (!msg) {
      bar.className = "status-bar hidden";
      bar.textContent = "";
      return;
    }
    bar.className = `status-bar ${type}`;
    bar.textContent = msg;
  }

  function isUiGroupPath(groupPath) {
    if (!Array.isArray(groupPath) || groupPath.length === 0) return false;
    return groupPath.some((g) => UI_GROUP_NAMES.has(String(g || "").trim().toLowerCase()));
  }

  function detectBackgroundEntry(entries, psdW, psdH) {
    const visible = entries.filter((e) => e.psdVisible && !e.isUiLayer);
    const pool = visible.length > 0 ? visible : entries;
    // 1. Exact/keyword match on name
    const bgRegex = /^(back|bg|background|room|floor|phong|nen|nền)(\b|_|-|\s|$)/i;
    for (let i = 0; i < pool.length; i++) {
      if (bgRegex.test(pool[i].name.trim())) return pool[i].id;
    }
    // 2. Bottom-most large layer covering >= 80% of canvas
    for (let i = 0; i < Math.min(4, pool.length); i++) {
      const e = pool[i];
      if (e.width >= psdW * 0.8 && e.height >= psdH * 0.8) {
        return e.id;
      }
    }
    return null;
  }

  function autoAssignCategories(entries, bgId) {
    const activeItems = entries.filter((e) => e.enabled && e.id !== bgId);
    state.categories = [];
    state.nextCatId = 100;

    if (activeItems.length === 0) return;

    // Strategy A: If items are organized into >= 2 meaningful sub-groups in PSD
    const genericGroup = /^(group\s*\d*|items?|all|layer.*|\d+\s*-\s*.*)$/i;
    const subGroupNames = new Map();
    activeItems.forEach((e) => {
      const leaf = e.groupPath.length > 0 ? e.groupPath[e.groupPath.length - 1] : "";
      if (leaf && !genericGroup.test(leaf.trim())) {
        if (!subGroupNames.has(leaf)) subGroupNames.set(leaf, []);
        subGroupNames.get(leaf).push(e);
      }
    });

    if (subGroupNames.size >= 2 && subGroupNames.size <= 12) {
      const catByName = new Map();
      subGroupNames.forEach((list, gName) => {
        const cid = state.nextCatId++;
        const color = CAT_COLORS[state.categories.length % CAT_COLORS.length];
        state.categories.push({ id: cid, name: gName, color, iconEntryId: list[0].id });
        catByName.set(gName, cid);
        list.forEach((e) => { e.categoryId = cid; });
      });
      // Any remaining ungrouped items -> first category
      const fallbackCid = state.categories[0].id;
      activeItems.forEach((e) => {
        if (!e.categoryId) e.categoryId = fallbackCid;
      });
      return;
    }

    // Strategy B: Prefix naming like "100-n1", "Snack_1", "Book-2"
    const prefixMap = new Map();
    let prefixMatched = 0;
    activeItems.forEach((e) => {
      const m = e.name.match(/^([a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]+)[_-]/);
      if (m) {
        const key = m[1];
        if (!prefixMap.has(key)) prefixMap.set(key, []);
        prefixMap.get(key).push(e);
        prefixMatched++;
      }
    });

    if (prefixMatched >= activeItems.length * 0.7 && prefixMap.size >= 2 && prefixMap.size <= 12) {
      prefixMap.forEach((list, pName) => {
        const cid = state.nextCatId++;
        const color = CAT_COLORS[state.categories.length % CAT_COLORS.length];
        const locName = (window.TIDY_LOC && window.TIDY_LOC[`ROOM_ITEM_${pName}`]) || pName;
        state.categories.push({ id: cid, name: locName, color, iconEntryId: list[0].id });
        list.forEach((e) => { e.categoryId = cid; });
      });
      const fallbackCid = state.categories[0].id;
      activeItems.forEach((e) => {
        if (!e.categoryId) e.categoryId = fallbackCid;
      });
      return;
    }

    // Strategy C: Numeric/generic names (like DemoLV1.psd "1..25") -> split evenly into 5 groups for instant playtest
    const groupCount = Math.min(5, Math.max(2, Math.round(activeItems.length / 5)));
    autoSplitIntoGroups(groupCount, false);
  }

  function autoSplitIntoGroups(numGroups, rerender = true) {
    const activeItems = state.entries.filter((e) => e.enabled && e.id !== state.bgEntryId);
    const n = Math.max(1, Math.min(numGroups, Math.max(1, activeItems.length)));
    state.categories = [];
    state.nextCatId = 100;
    for (let i = 0; i < n; i++) {
      state.categories.push({
        id: state.nextCatId++,
        name: `Nhóm ${i + 1}`,
        color: CAT_COLORS[i % CAT_COLORS.length],
        iconEntryId: null,
      });
    }
    // Round-robin assignment across Z-order so each order mixes top & bottom items naturally
    activeItems.forEach((e, idx) => {
      const cat = state.categories[idx % n];
      e.categoryId = cat.id;
      if (!cat.iconEntryId) cat.iconEntryId = e.id;
    });
    if (rerender) {
      renderAllPanels();
      setStatus(`Đã tự chia ${activeItems.length} vật phẩm vào ${n} nhóm. Bấm "Chơi Test Level" để chạy thử ngay.`, "ok");
    }
  }

  async function handlePsdFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".psd")) {
      setStatus(`File "${file.name}" không phải đuôi .psd.`, "error");
      return;
    }

    setStatus(`Đang giải mã ${file.name} (${(file.size / 1048576).toFixed(2)} MB)...`, "info");
    $("psd-filename").textContent = file.name;
    $("psd-meta").textContent = "Đang đọc cấu trúc layer & pixel...";

    try {
      const buf = await file.arrayBuffer();
      const psd = await window.PsdParser.parsePsd(buf, (done, total) => {
        if (done % 8 === 0 || done === total) {
          $("psd-meta").textContent = `Đang giải mã layer ${done}/${total}...`;
        }
      });

      if (!psd.layers || psd.layers.length === 0) {
        throw new Error("Không tìm thấy layer hình ảnh nào có nội dung trong file PSD này.");
      }

      state.fileName = file.name;
      state.psd = psd;
      state.selectedEntryIds.clear();

      // Build layer entries (bottom-to-top Z-order)
      state.entries = psd.layers.map((layer, idx) => {
        const uiLayer = isUiGroupPath(layer.groupPath);
        const thumbUrl = layer.canvas.toDataURL("image/png");
        return {
          id: `layer_${idx}_${layer.psdIndex}`,
          psdIndex: layer.psdIndex,
          name: layer.name,
          groupPath: layer.groupPath,
          psdVisible: layer.visible,
          isUiLayer: uiLayer,
          enabled: layer.visible && !uiLayer,
          left: layer.left,
          top: layer.top,
          right: layer.right,
          bottom: layer.bottom,
          width: layer.width,
          height: layer.height,
          canvas: layer.canvas,
          fullCanvas: layer.fullCanvas,
          rawBounds: layer.rawBounds,
          thumbUrl,
          categoryId: null,
          polygon: null,
        };
      });

      state.bgEntryId = detectBackgroundEntry(state.entries, psd.width, psd.height);
      if (state.bgEntryId) {
        const bgE = state.entries.find((e) => e.id === state.bgEntryId);
        if (bgE) bgE.enabled = false; // Background is not a collectible item
      }

      autoAssignCategories(state.entries, state.bgEntryId);

      const itemCount = state.entries.filter((e) => e.enabled && e.id !== state.bgEntryId).length;
      $("psd-meta").textContent = `${psd.width}×${psd.height}px • ${state.entries.length} layers • ${itemCount} items`;

      $("btn-play-level").disabled = false;
      $("btn-save-preset").disabled = false;
      $("btn-export-level").disabled = false;
      $("btn-shuffle-orders").disabled = false;

      renderAllPanels();

      if (itemCount === 0) {
        setStatus(
          `File "${file.name}" không có layer vật phẩm rời nào đang hiện (có thể đây là file UI như man_play.psd). Bạn có thể bật "Hiện layer ẩn" hoặc nạp file PSD level có tách layer vật phẩm (như DemoLV1.psd / item_mau.psd).`,
          "warn"
        );
      } else {
        setStatus(`Đã nạp "${file.name}": ${itemCount} vật phẩm, ${state.categories.length} nhóm. Đang khởi chạy level test...`, "ok");
        await launchCustomLevel();
      }
    } catch (err) {
      console.error("[PSD Tester] Parse failed:", err);
      setStatus(`Lỗi đọc PSD "${file.name}": ${err.message || err}`, "error");
      $("psd-meta").textContent = "Giải mã thất bại — không fallback về level cũ.";
    }
  }

  function buildCenteredBackgroundCanvas(bgEntry, psdW, psdH, K) {
    const targetH = DESIGN_HEIGHT;
    const psdCenterX = psdW * 0.5;
    let halfW = psdW * 0.5;

    if (bgEntry) {
      const leftReach = psdCenterX - bgEntry.left;
      const rightReach = bgEntry.right - psdCenterX;
      // Symmetric pan margin around PSD center (matches LV1 study.png rule)
      const symHalf = Math.min(leftReach, rightReach);
      if (symHalf > halfW) {
        halfW = symHalf;
      }
    }

    const outW = Math.max(Math.round(psdW * K), Math.round(halfW * 2 * K));
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#170b63";
    ctx.fillRect(0, 0, outW, targetH);

    if (bgEntry) {
      // Draw background so PSD (psdCenterX, psdH/2) maps exactly to (outW/2, targetH/2)
      const dx = (bgEntry.left - psdCenterX) * K + outW * 0.5;
      const dy = bgEntry.top * K;
      const dw = bgEntry.width * K;
      const dh = bgEntry.height * K;
      ctx.drawImage(bgEntry.canvas, dx, dy, dw, dh);
    }

    return { canvas, width: outW, height: targetH };
  }

  function canvasToImage(canvas) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("Không thể tạo HTMLImageElement từ canvas layer."));
      im.src = canvas.toDataURL("image/png");
    });
  }

  async function buildLevelPayload() {
    if (!state.psd) throw new Error("Chưa nạp file PSD.");
    const activeItems = state.entries.filter((e) => e.enabled && e.id !== state.bgEntryId);
    if (activeItems.length === 0) {
      throw new Error("Chưa có layer vật phẩm nào được bật. Hãy tick chọn ít nhất 1 layer item.");
    }

    const psdW = state.psd.width;
    const psdH = state.psd.height;
    const K = DESIGN_HEIGHT / psdH;
    const itemScale = +(2 * K).toFixed(4); // Since game uses roomBaseW = origW * 0.5

    const bgEntry = state.entries.find((e) => e.id === state.bgEntryId) || null;
    const bgBuilt = buildCenteredBackgroundCanvas(bgEntry, psdW, psdH, K);
    const bgId = `psd_bg_${Date.now()}`;
    const bgPath = `art/backgrounds/${bgId}.png`;
    const bgImg = await canvasToImage(bgBuilt.canvas);

    const images = { [bgPath]: bgImg };
    const manifest = { [bgPath]: { w: bgBuilt.width, h: bgBuilt.height } };
    const shapes = {};
    const categoryNames = {};
    const categoryIcons = {};

    // Ensure every active item has a valid category
    if (state.categories.length === 0) {
      autoSplitIntoGroups(Math.min(5, activeItems.length), false);
    }
    const validCatIds = new Set(state.categories.map((c) => c.id));
    const fallbackCatId = state.categories[0].id;

    const countByCat = new Map();
    const itemsData = [];

    for (let i = 0; i < activeItems.length; i++) {
      const e = activeItems[i];
      const catId = validCatIds.has(e.categoryId) ? e.categoryId : fallbackCatId;
      e.categoryId = catId;
      const idxInCat = (countByCat.get(catId) || 0) + 1;
      countByCat.set(catId, idxInCat);

      const itemId = `${catId}-p${i + 1}`;
      const imgPath = `art/items/${itemId}.png`;
      const im = await canvasToImage(e.canvas);
      images[imgPath] = im;
      manifest[imgPath] = { w: e.width, h: e.height };

      if (!e.polygon) {
        e.polygon = window.PsdParser.extractAlphaPolygon(e.canvas, e.width, e.height);
      }
      shapes[itemId] = { Img: e.polygon, Touch: null };

      const cxPsd = (e.left + e.right) * 0.5;
      const cyPsd = (e.top + e.bottom) * 0.5;
      const rx = +((cxPsd - psdW * 0.5) * K).toFixed(2);
      const ry = +((psdH * 0.5 - cyPsd) * K).toFixed(2);

      e.runtimeItemId = itemId;
      itemsData.push({
        Id: itemId,
        Kind: "",
        LayerName: e.name,
        X: rx,
        Y: ry,
        ScaleX: itemScale,
        ScaleY: itemScale,
        Angle: 0,
      });
    }

    const orders = [];
    state.categories.forEach((cat) => {
      const cnt = countByCat.get(cat.id) || 0;
      if (cnt > 0) {
        orders.push({ Type: cat.id, Count: cnt });
        categoryNames[cat.id] = cat.name || `Nhóm ${cat.id}`;
        // Find icon thumbnail for basket
        const iconEntry =
          activeItems.find((e) => e.id === cat.iconEntryId && e.categoryId === cat.id) ||
          activeItems.find((e) => e.categoryId === cat.id);
        if (iconEntry) {
          categoryIcons[cat.id] = iconEntry.thumbUrl;
        }
      }
    });

    const timeLimit = Math.max(15, parseInt($("cfg-time-limit").value || "90", 10));
    const difficulty = parseInt($("cfg-difficulty").value || "0", 10);
    const enableTimer = !!$("cfg-timer-enable").checked;
    const initialUnlockedBaskets = parseInt($("cfg-baskets").value || "3", 10);
    const initialUnlockedTraySlots = parseInt($("cfg-tray-slots").value || "5", 10);
    const coverThreshold = parseFloat($("cfg-cover-threshold").value || "4.5") / 100;

    const cleanTitle = state.fileName.replace(/\.psd$/i, "");

    return {
      levelData: {
        LevelNumber: 1,
        LevelLabel: "PSD",
        Title: cleanTitle,
        Background: bgId,
        TimeLimit: timeLimit,
        Difficulty: difficulty,
        Orders: orders,
        Items: itemsData,
      },
      images,
      manifest,
      shapes,
      categoryNames,
      categoryIcons,
      config: {
        initialUnlockedBaskets,
        initialUnlockedTraySlots,
        enableTimer,
        coverThreshold,
      },
    };
  }

  async function launchCustomLevel() {
    if (!window.Game) {
      setStatus("Game engine chưa sẵn sàng, vui lòng thử lại sau 1 giây.", "warn");
      return;
    }
    try {
      setStatus("Đang tạo hitbox đa giác & nạp level vào engine...", "info");
      const payload = await buildLevelPayload();
      $("stage-empty-overlay").classList.add("hidden");
      const report = await window.Game.loadCustomLevel(payload);
      state.levelLoadedOnce = true;
      $("btn-stage-restart").disabled = false;
      $("btn-refresh-analytics").disabled = false;

      // Sync overlay toggles
      syncOverlaySettings();
      renderAnalytics(report);

      setStatus(
        `Đang test "${state.fileName}": ${report.total} items • ${report.freeCount} mở / ${report.blockedCount} bị che (${Math.round(report.blockedRatio * 100)}%) — Đánh giá: ${report.grade}`,
        "ok"
      );

      // Start light periodic refresh of analytics while GD plays
      if (state.analyticsTimer) clearInterval(state.analyticsTimer);
      state.analyticsTimer = setInterval(() => {
        if (window.Game && window.Game.customLevelMode && window.Game.isPlaying) {
          const activePane = document.querySelector(".tab-pane.active");
          if (activePane && activePane.id === "tab-analytics") {
            renderAnalytics(window.Game.getDifficultyReport());
          }
        }
      }, 900);
    } catch (err) {
      console.error("[PSD Tester] Launch failed:", err);
      setStatus(`Không thể chạy level: ${err.message || err}`, "error");
    }
  }

  function syncOverlaySettings() {
    if (!window.Game || !window.Game.debugOverlay) return;
    window.Game.debugOverlay.showHitbox = !!$("ov-hitbox").checked;
    window.Game.debugOverlay.showBlocked = !!$("ov-blocked").checked;
    window.Game.debugOverlay.showZOrder = !!$("ov-zorder").checked;
  }

  function highlightItemOnCanvas(runtimeItemId) {
    if (!window.Game || !window.Game.debugOverlay) return;
    window.Game.debugOverlay.highlightItemId = runtimeItemId || null;
  }

  // ================= RENDER UI PANELS =================
  function renderAllPanels() {
    renderBgSelect();
    renderLayersList();
    renderOrdersList();
    renderBatchBar();
  }

  function renderBgSelect() {
    const sel = $("bg-layer-select");
    sel.innerHTML = "";
    const noneOpt = document.createElement("option");
    noneOpt.value = "";
    noneOpt.textContent = "— Không dùng nền (Màu tối) —";
    sel.appendChild(noneOpt);

    // Show bottom-to-top or top-to-bottom
    state.entries.forEach((e, idx) => {
      const opt = document.createElement("option");
      opt.value = e.id;
      opt.textContent = `[Z${idx + 1}] ${e.name} (${e.width}×${e.height})`;
      if (e.id === state.bgEntryId) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function renderBatchBar() {
    const bar = $("batch-assign-bar");
    const count = state.selectedEntryIds.size;
    if (count === 0) {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    $("batch-selected-label").textContent = `Đã chọn ${count} layer:`;
    const sel = $("batch-cat-select");
    sel.innerHTML = "";
    state.categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = String(c.id);
      opt.textContent = c.name;
      sel.appendChild(opt);
    });
  }

  function renderLayersList() {
    const listEl = $("layers-list");
    const showHidden = !!$("chk-show-hidden").checked;
    const enabledCount = state.entries.filter((e) => e.enabled && e.id !== state.bgEntryId).length;
    $("tab-layers-count").textContent = String(enabledCount);

    if (state.entries.length === 0) {
      listEl.innerHTML = `<div class="empty-hint">Nạp 1 file <code>.psd</code> để xem danh sách layer, vị trí Z-order và gán nhóm vật phẩm.</div>`;
      return;
    }

    listEl.innerHTML = "";
    // Display top-to-bottom (highest Z-order at top, just like Photoshop!)
    for (let i = state.entries.length - 1; i >= 0; i--) {
      const e = state.entries[i];
      if (!showHidden && !e.psdVisible && !e.enabled && e.id !== state.bgEntryId) continue;

      const isBg = e.id === state.bgEntryId;
      const row = document.createElement("div");
      row.className = `layer-row${!e.enabled && !isBg ? " disabled" : ""}${isBg ? " is-bg" : ""}`;

      // Checkbox enable/disable (or multi-select with Shift/Ctrl)
      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.checked = isBg ? false : e.enabled;
      chk.disabled = isBg;
      chk.title = isBg ? "Đang chọn làm Background" : "Bật/tắt vật phẩm trong level";
      chk.addEventListener("change", () => {
        e.enabled = chk.checked;
        if (e.enabled && !e.categoryId && state.categories.length > 0) {
          e.categoryId = state.categories[0].id;
        }
        renderLayersList();
        renderOrdersList();
      });

      const thumb = document.createElement("img");
      thumb.className = "layer-thumb";
      thumb.src = e.thumbUrl;
      thumb.alt = "";
      thumb.addEventListener("click", () => {
        if (isBg) return;
        if (state.selectedEntryIds.has(e.id)) state.selectedEntryIds.delete(e.id);
        else state.selectedEntryIds.add(e.id);
        row.style.outline = state.selectedEntryIds.has(e.id) ? "2px solid #3b82f6" : "";
        renderBatchBar();
      });
      if (state.selectedEntryIds.has(e.id)) {
        row.style.outline = "2px solid #3b82f6";
      }

      const info = document.createElement("div");
      info.className = "layer-info";
      const gp = e.groupPath.length > 0 ? e.groupPath.join(" / ") + " • " : "";
      info.innerHTML = `
        <div class="layer-name" title="${e.name}">${e.name}${isBg ? " (BG)" : ""}${!e.psdVisible ? " [Ẩn]" : ""}</div>
        <div class="layer-meta">Z${i + 1} • ${gp}${e.width}×${e.height}px</div>
      `;

      // Category dropdown
      const catSel = document.createElement("select");
      catSel.className = "layer-cat-select";
      if (isBg) {
        catSel.disabled = true;
        catSel.innerHTML = `<option>Background</option>`;
      } else {
        state.categories.forEach((c) => {
          const opt = document.createElement("option");
          opt.value = String(c.id);
          opt.textContent = c.name;
          if (e.categoryId === c.id) opt.selected = true;
          catSel.appendChild(opt);
        });
        const curCat = state.categories.find((c) => c.id === e.categoryId);
        if (curCat) catSel.style.borderLeft = `3px solid ${curCat.color}`;
        catSel.addEventListener("change", () => {
          e.categoryId = parseInt(catSel.value, 10);
          renderLayersList();
          renderOrdersList();
        });
      }

      // Z-order buttons (move up = higher index = on top; move down = lower index = behind)
      const zBtns = document.createElement("div");
      zBtns.className = "layer-z-btns";
      const upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.className = "z-btn";
      upBtn.textContent = "▲";
      upBtn.title = "Đẩy lên trên (Z cao hơn)";
      upBtn.disabled = i >= state.entries.length - 1;
      upBtn.addEventListener("click", () => {
        if (i < state.entries.length - 1) {
          const tmp = state.entries[i + 1];
          state.entries[i + 1] = state.entries[i];
          state.entries[i] = tmp;
          renderLayersList();
        }
      });
      const dnBtn = document.createElement("button");
      dnBtn.type = "button";
      dnBtn.className = "z-btn";
      dnBtn.textContent = "▼";
      dnBtn.title = "Đẩy xuống dưới (Z thấp hơn)";
      dnBtn.disabled = i <= 0;
      dnBtn.addEventListener("click", () => {
        if (i > 0) {
          const tmp = state.entries[i - 1];
          state.entries[i - 1] = state.entries[i];
          state.entries[i] = tmp;
          renderLayersList();
        }
      });
      zBtns.appendChild(upBtn);
      zBtns.appendChild(dnBtn);

      row.addEventListener("mouseenter", () => {
        if (e.runtimeItemId) highlightItemOnCanvas(e.runtimeItemId);
      });
      row.addEventListener("mouseleave", () => {
        highlightItemOnCanvas(null);
      });

      row.appendChild(chk);
      row.appendChild(thumb);
      row.appendChild(info);
      row.appendChild(catSel);
      row.appendChild(zBtns);
      listEl.appendChild(row);
    }
  }

  function renderOrdersList() {
    const container = $("orders-list");
    container.innerHTML = "";
    if (state.categories.length === 0) {
      container.innerHTML = `<div class="empty-hint" style="padding:14px;">Chưa có nhóm đơn hàng nào.</div>`;
      return;
    }

    const activeItems = state.entries.filter((e) => e.enabled && e.id !== state.bgEntryId);

    state.categories.forEach((cat, idx) => {
      const members = activeItems.filter((e) => e.categoryId === cat.id);
      const iconEntry = members.find((e) => e.id === cat.iconEntryId) || members[0] || null;

      const row = document.createElement("div");
      row.className = "order-row";
      row.style.borderLeftColor = cat.color;

      const idxEl = document.createElement("div");
      idxEl.className = "order-idx";
      idxEl.textContent = `#${idx + 1}`;

      const ic = document.createElement("img");
      ic.className = "order-icon";
      ic.src = iconEntry ? iconEntry.thumbUrl : "art/new_ui/box_open.png";
      ic.alt = "";

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "order-name-input";
      nameInput.value = cat.name;
      nameInput.addEventListener("input", () => {
        cat.name = nameInput.value;
        // Update layer dropdown labels without losing focus
        if (window.Game && window.Game.customCategoryNames) {
          window.Game.customCategoryNames[cat.id] = cat.name;
        }
      });

      const countEl = document.createElement("div");
      countEl.className = "order-count";
      countEl.textContent = `${members.length} món`;

      const moveWrap = document.createElement("div");
      moveWrap.className = "order-move-btns";

      const up = document.createElement("button");
      up.type = "button";
      up.className = "mini-btn";
      up.textContent = "↑";
      up.disabled = idx === 0;
      up.addEventListener("click", () => {
        if (idx > 0) {
          const tmp = state.categories[idx - 1];
          state.categories[idx - 1] = state.categories[idx];
          state.categories[idx] = tmp;
          renderOrdersList();
        }
      });

      const dn = document.createElement("button");
      dn.type = "button";
      dn.className = "mini-btn";
      dn.textContent = "↓";
      dn.disabled = idx === state.categories.length - 1;
      dn.addEventListener("click", () => {
        if (idx < state.categories.length - 1) {
          const tmp = state.categories[idx + 1];
          state.categories[idx + 1] = state.categories[idx];
          state.categories[idx] = tmp;
          renderOrdersList();
        }
      });

      moveWrap.appendChild(up);
      moveWrap.appendChild(dn);

      row.appendChild(idxEl);
      row.appendChild(ic);
      row.appendChild(nameInput);
      row.appendChild(countEl);
      row.appendChild(moveWrap);
      container.appendChild(row);
    });
  }

  function renderAnalytics(report) {
    if (!report) return;
    $("kpi-total").textContent = String(report.total);
    $("kpi-free").textContent = String(report.freeCount);
    $("kpi-blocked").textContent = `${report.blockedCount} (${Math.round(report.blockedRatio * 100)}%)`;
    $("kpi-depth").textContent = `${report.maxDepth} tầng`;

    const gradeEl = $("analytics-grade");
    gradeEl.innerHTML = `Độ khó ước lượng: <strong>${report.grade}</strong> • ${report.overlapPairs} cặp chồng lớp (ngưỡng che ${$("cfg-cover-val").textContent}).`;

    // Per-order breakdown
    const ordEl = $("analytics-orders");
    ordEl.innerHTML = "";
    (report.byOrder || []).forEach((o) => {
      const rem = Math.max(1, o.remaining);
      const freePct = (o.free / rem) * 100;
      const blkPct = (o.blocked / rem) * 100;
      const div = document.createElement("div");
      div.className = "ao-row";
      div.innerHTML = `
        <div class="ao-top">
          <strong>#${o.orderIndex} ${o.name}</strong>
          <span>${o.free} mở / ${o.blocked} che (còn ${o.remaining})</span>
        </div>
        <div class="ao-bar">
          <div class="ao-bar-free" style="width:${freePct}%"></div>
          <div class="ao-bar-blocked" style="width:${blkPct}%"></div>
        </div>
      `;
      ordEl.appendChild(div);
    });

    // Blocked details
    const blkEl = $("analytics-blocked-list");
    blkEl.innerHTML = "";
    if (!report.blockedDetails || report.blockedDetails.length === 0) {
      blkEl.innerHTML = `<div class="empty-hint" style="padding:12px;">Không có vật phẩm nào đang bị che!</div>`;
      return;
    }

    report.blockedDetails.forEach((d) => {
      const item = document.createElement("div");
      item.className = "blocked-item";
      const blockersText = d.blockedBy.map((b) => `${b.name} (Z${b.zOrder})`).join(", ");
      item.innerHTML = `
        <div><strong>${d.name}</strong> (Z${d.zOrder}) — bị che <b>${d.coverPct}%</b></div>
        <div class="blocked-by">Bị đè bởi: ${blockersText}</div>
      `;
      item.addEventListener("mouseenter", () => highlightItemOnCanvas(d.id));
      item.addEventListener("mouseleave", () => highlightItemOnCanvas(null));
      blkEl.appendChild(item);
    });
  }

  // ================= PRESET & EXPORT JSON =================
  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saveMappingPreset() {
    if (!state.psd) return;
    const bgEntry = state.entries.find((e) => e.id === state.bgEntryId);
    const preset = {
      version: 1,
      psdFile: state.fileName,
      bgLayerName: bgEntry ? bgEntry.name : null,
      categories: state.categories.map((c) => ({ id: c.id, name: c.name, color: c.color })),
      layers: state.entries.map((e, zIdx) => ({
        name: e.name,
        groupPath: e.groupPath,
        enabled: e.enabled,
        categoryId: e.categoryId,
        zIndex: zIdx,
      })),
      config: {
        enableTimer: !!$("cfg-timer-enable").checked,
        timeLimit: parseInt($("cfg-time-limit").value || "90", 10),
        baskets: parseInt($("cfg-baskets").value || "3", 10),
        traySlots: parseInt($("cfg-tray-slots").value || "5", 10),
        difficulty: parseInt($("cfg-difficulty").value || "0", 10),
        coverThresholdPct: parseFloat($("cfg-cover-threshold").value || "4.5"),
      },
    };
    const base = state.fileName.replace(/\.psd$/i, "") || "level";
    downloadJson(`${base}_mapping.json`, preset);
    setStatus(`Đã lưu mapping "${base}_mapping.json".`, "ok");
  }

  async function loadMappingPreset(file) {
    if (!file || !state.psd) {
      setStatus("Hãy nạp file PSD trước khi nạp file Mapping JSON.", "warn");
      return;
    }
    try {
      const text = await file.text();
      const preset = JSON.parse(text);
      if (Array.isArray(preset.categories) && preset.categories.length > 0) {
        state.categories = preset.categories.map((c, idx) => ({
          id: Number(c.id) || 100 + idx,
          name: c.name || `Nhóm ${idx + 1}`,
          color: c.color || CAT_COLORS[idx % CAT_COLORS.length],
          iconEntryId: null,
        }));
        state.nextCatId = Math.max(...state.categories.map((c) => c.id)) + 1;
      }
      if (preset.bgLayerName) {
        const bg = state.entries.find((e) => e.name === preset.bgLayerName);
        if (bg) state.bgEntryId = bg.id;
      }
      if (Array.isArray(preset.layers)) {
        const byKey = new Map();
        preset.layers.forEach((l) => {
          byKey.set(`${(l.groupPath || []).join("/")}|${l.name}`, l);
          if (!byKey.has(l.name)) byKey.set(l.name, l);
        });
        state.entries.forEach((e) => {
          const hit = byKey.get(`${e.groupPath.join("/")}|${e.name}`) || byKey.get(e.name);
          if (hit) {
            e.enabled = !!hit.enabled && e.id !== state.bgEntryId;
            if (hit.categoryId) e.categoryId = Number(hit.categoryId);
          }
        });
      }
      if (preset.config) {
        $("cfg-timer-enable").checked = !!preset.config.enableTimer;
        if (preset.config.timeLimit) $("cfg-time-limit").value = preset.config.timeLimit;
        if (preset.config.baskets) $("cfg-baskets").value = preset.config.baskets;
        if (preset.config.traySlots) $("cfg-tray-slots").value = preset.config.traySlots;
        if (typeof preset.config.difficulty === "number") $("cfg-difficulty").value = preset.config.difficulty;
        if (preset.config.coverThresholdPct) {
          $("cfg-cover-threshold").value = preset.config.coverThresholdPct;
          $("cfg-cover-val").textContent = `${preset.config.coverThresholdPct}%`;
        }
      }
      renderAllPanels();
      setStatus(`Đã nạp mapping từ "${file.name}". Bấm "Chơi Test Level" để áp dụng.`, "ok");
    } catch (err) {
      setStatus(`Lỗi đọc file Mapping JSON: ${err.message}`, "error");
    }
  }

  async function exportLevelDataJson() {
    try {
      const payload = await buildLevelPayload();
      const out = {
        level: payload.levelData,
        shapes: payload.shapes,
        manifest: payload.manifest,
        categoryNames: payload.categoryNames,
      };
      const base = state.fileName.replace(/\.psd$/i, "") || "custom_level";
      downloadJson(`${base}_level_export.json`, out);
      setStatus(`Đã xuất "${base}_level_export.json" (chuẩn TIDY_LEVELS + TIDY_SHAPES + manifest).`, "ok");
    } catch (err) {
      setStatus(`Lỗi xuất JSON: ${err.message}`, "error");
    }
  }

  // ================= EVENT WIRING =================
  function wireDragDrop(el) {
    if (!el) return;
    ["dragenter", "dragover"].forEach((ev) => {
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add("drag-over");
      });
    });
    ["dragleave", "drop"].forEach((ev) => {
      el.addEventListener(ev, (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove("drag-over");
      });
    });
    el.addEventListener("drop", (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) handlePsdFile(files[0]);
    });
  }

  function initUiEvents() {
    const fileInput = $("psd-file-input");
    const openPicker = () => {
      fileInput.value = "";
      fileInput.click();
    };
    $("btn-pick-psd").addEventListener("click", (e) => { e.stopPropagation(); openPicker(); });
    $("btn-empty-pick").addEventListener("click", openPicker);
    $("psd-dropzone").addEventListener("click", openPicker);
    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) handlePsdFile(fileInput.files[0]);
    });

    wireDragDrop($("psd-dropzone"));
    wireDragDrop($("stage-drop-card"));
    // Global drop fallback anywhere on window
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        const f = e.dataTransfer.files[0];
        if (f.name.toLowerCase().endsWith(".psd")) handlePsdFile(f);
      }
    });

    // Primary buttons
    $("btn-play-level").addEventListener("click", () => launchCustomLevel());
    $("btn-stage-restart").addEventListener("click", () => {
      if (window.Game && window.Game.customLevelMode) {
        window.Game.startLevel(1, { resume: false }).then(() => {
          renderAnalytics(window.Game.getDifficultyReport());
        });
      }
    });
    $("btn-save-preset").addEventListener("click", saveMappingPreset);
    $("preset-file-input").addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        loadMappingPreset(e.target.files[0]);
        e.target.value = "";
      }
    });
    $("btn-export-level").addEventListener("click", exportLevelDataJson);

    // Aspect ratio switcher
    document.querySelectorAll(".aspect-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".aspect-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const shell = $("game-shell");
        if (shell) {
          shell.style.aspectRatio = btn.dataset.aspect;
          setTimeout(() => {
            if (window.Game && window.Game._resizeAll) window.Game._resizeAll();
          }, 40);
        }
      });
    });

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        const target = $(`tab-${btn.dataset.tab}`);
        if (target) target.classList.add("active");
        if (btn.dataset.tab === "analytics" && window.Game && window.Game.customLevelMode) {
          renderAnalytics(window.Game.getDifficultyReport());
        }
      });
    });

    // Background select & hidden layers toggle
    $("bg-layer-select").addEventListener("change", (e) => {
      const prevBg = state.bgEntryId;
      state.bgEntryId = e.target.value || null;
      if (prevBg) {
        const oldE = state.entries.find((x) => x.id === prevBg);
        if (oldE && oldE.psdVisible && !oldE.isUiLayer) oldE.enabled = true;
      }
      if (state.bgEntryId) {
        const newE = state.entries.find((x) => x.id === state.bgEntryId);
        if (newE) newE.enabled = false;
      }
      renderLayersList();
      renderOrdersList();
    });
    $("chk-show-hidden").addEventListener("change", () => renderLayersList());

    // Auto-split buttons
    document.querySelectorAll("[data-autosplit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.psd) return;
        autoSplitIntoGroups(parseInt(btn.dataset.autosplit, 10), true);
      });
    });

    // Add custom category
    $("btn-add-cat").addEventListener("click", () => {
      const cid = state.nextCatId++;
      state.categories.push({
        id: cid,
        name: `Nhóm ${state.categories.length + 1}`,
        color: CAT_COLORS[state.categories.length % CAT_COLORS.length],
        iconEntryId: null,
      });
      renderAllPanels();
    });

    // Batch assign
    $("btn-batch-apply").addEventListener("click", () => {
      const cid = parseInt($("batch-cat-select").value, 10);
      state.entries.forEach((e) => {
        if (state.selectedEntryIds.has(e.id)) e.categoryId = cid;
      });
      state.selectedEntryIds.clear();
      renderAllPanels();
    });
    $("btn-batch-clear").addEventListener("click", () => {
      state.selectedEntryIds.clear();
      renderLayersList();
      renderBatchBar();
    });

    // Shuffle orders
    $("btn-shuffle-orders").addEventListener("click", () => {
      for (let i = state.categories.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = state.categories[i];
        state.categories[i] = state.categories[j];
        state.categories[j] = tmp;
      }
      renderOrdersList();
    });

    // Cover threshold live slider
    $("cfg-cover-threshold").addEventListener("input", (e) => {
      const pct = parseFloat(e.target.value);
      $("cfg-cover-val").textContent = `${pct}%`;
      if (window.Game && window.Game.customLevelMode) {
        window.Game.customConfig.coverThreshold = pct / 100;
        renderAnalytics(window.Game.getDifficultyReport());
      }
    });

    // Debug overlay checkboxes
    ["ov-hitbox", "ov-blocked", "ov-zorder"].forEach((id) => {
      $(id).addEventListener("change", syncOverlaySettings);
    });

    // Refresh analytics
    $("btn-refresh-analytics").addEventListener("click", () => {
      if (window.Game && window.Game.customLevelMode) {
        renderAnalytics(window.Game.getDifficultyReport());
      }
    });
  }

  window.onTidyPsdTesterReady = function () {
    state.gameReady = true;
    if (window.Game && window.Game._resizeAll) {
      window.Game._resizeAll();
    }
  };

  window.addEventListener("DOMContentLoaded", initUiEvents);
})();
