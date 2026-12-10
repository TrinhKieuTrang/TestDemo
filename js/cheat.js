// Side Cheat / QA Debug Panel for Tidy Room 1:1 Web Edition
// Hooks cleanly into window.Game, window.UI, window.VFX, window.AudioSvc without altering core game logic.
(function () {
  "use strict";

  const state = {
    godMode: false,
    unlockAllBoosters: false,
    hideBoosters: false,
    hideAllUI: false,
    freezeTimer: false,
    autoPlay: false,
    vignetteForced: false,
    muted: false,
    origIsItemCovered: null,
    origGetBoosterUnlockLevel: null,
    autoPlayTimer: null,
    lastLog: "Ready — F2 để ẩn/hiện panel",
  };

  function G() {
    return window.Game;
  }

  function setLog(msg) {
    state.lastLog = msg;
    const el = document.getElementById("cp-log");
    if (el) el.textContent = msg;
  }

  function ensureHooks() {
    const g = G();
    if (!g) return false;
    if (!state.origIsItemCovered && typeof g.isItemCovered === "function") {
      state.origIsItemCovered = g.isItemCovered.bind(g);
      g.isItemCovered = function (item) {
        if (state.godMode) return false;
        return state.origIsItemCovered(item);
      };
    }
    if (!state.origGetBoosterUnlockLevel && typeof g._getBoosterUnlockLevel === "function") {
      state.origGetBoosterUnlockLevel = g._getBoosterUnlockLevel.bind(g);
      g._getBoosterUnlockLevel = function (key) {
        if (state.unlockAllBoosters) return 1;
        return state.origGetBoosterUnlockLevel(key);
      };
    }
    return true;
  }

  function refreshAllUI() {
    const g = G();
    if (!g || !window.UI) return;
    g.saveState();
    UI.setCoins(g.coins, g.modalOpen || false);
    g._refreshBasketsUI();
    g._refreshTrayUI();
    g._refreshEgoUI();
    g._refreshBoostersUI(false);
    g._updateVignette();
    updateTelemetry();
  }

  function getActiveWantedCategories(g) {
    const cats = new Set();
    (g.baskets || []).forEach((b) => {
      if (b.unlocked && b.hasOrder && !b.completing && b.pendingCount < b.targetCount) {
        cats.add(b.categoryType);
      }
    });
    return cats;
  }

  function findAutoPickCandidate(g, allowCovered = true) {
    const alive = (g.roomItems || []).filter((it) => it && !it.collected);
    if (alive.length === 0) return null;
    const wanted = getActiveWantedCategories(g);

    // 1. Uncovered item matching an active basket
    let cand = alive.find((it) => wanted.has(it.categoryType) && !g.isItemCovered(it));
    if (cand) return { item: cand, force: false };

    // 2. Covered item matching an active basket (force pick)
    if (allowCovered) {
      cand = alive.find((it) => wanted.has(it.categoryType));
      if (cand) return { item: cand, force: true };
    }

    // 3. Any uncovered item (goes to tray)
    cand = alive.find((it) => !g.isItemCovered(it));
    if (cand) return { item: cand, force: false };

    // 4. Fallback any alive item
    return allowCovered ? { item: alive[0], force: true } : null;
  }

  function consumeCategoryFromOrders(g, categoryType) {
    if (!g) return;
    // 1. Ưu tiên trừ vào giỏ đang mở cùng loại và chưa đủ (tính cả pendingCount đang bay)
    for (let i = 0; i < (g.baskets || []).length; i++) {
      const b = g.baskets[i];
      if (b && b.unlocked && b.hasOrder && !b.completing && b.categoryType === categoryType) {
        if (b.collectedCount + b.pendingCount < b.targetCount) {
          b.collectedCount++;
          if (window.UI && UI.setBasketCount) {
            UI.setBasketCount(i, b.collectedCount, b.targetCount);
          }
          if (b.collectedCount >= b.targetCount && b.pendingCount === 0) {
            g.completedBaskets++;
            b.completing = false;
            b.hasOrder = false;
            b.collectedCount = 0;
            b.pendingCount = 0;
            g._assignNextOrder(i, true);
          }
          return;
        }
      }
    }
    // 2. Nếu không có giỏ đang mở cần loại này, trừ trong orderQueue
    const q = g.orderQueue || [];
    for (let i = 0; i < q.length; i++) {
      if (q[i] && q[i].Type === categoryType && q[i].Count > 0) {
        q[i].Count--;
        if (q[i].Count <= 0) {
          q.splice(i, 1);
        }
        return;
      }
    }
  }

  function syncAfterOrderMutation(g) {
    if (!g) return;
    // Gán order mới cho các giỏ đã mở nhưng đang trống (nếu còn orderQueue)
    for (let i = 0; i < (g.baskets || []).length; i++) {
      const b = g.baskets[i];
      if (b && b.unlocked && !b.hasOrder && !b.completing && (g.orderQueue || []).length > 0) {
        g._assignNextOrder(i, true);
      }
    }
    g._refreshBasketsUI();
    g._refreshTrayUI();
    g._refreshEgoUI();
    g._updateVignette();
    if (typeof g._checkProgressMilestone === "function") g._checkProgressMilestone();
    if (typeof g._refreshLevel1TapTutorial === "function") g._refreshLevel1TapTutorial();
    g._pullFromEgoAndTray();
    g._checkEnd();
  }

  function clearBoardForWin(g) {
    (g.roomItems || []).forEach((it) => {
      if (it) it.collected = true;
    });
    g.collectedItems = (g.roomItems || []).length;
    g.tray = [];
    g.egoItems = [];
    g.orderQueue = [];
    (g.baskets || []).forEach((b) => {
      if (!b) return;
      b.hasOrder = false;
      b.completing = false;
      b.collectedCount = 0;
      b.pendingCount = 0;
    });
    g._refreshBasketsUI();
    g._refreshTrayUI();
    g._refreshEgoUI();
    g._updateVignette();
  }

  // ================= CHEAT ACTIONS =================
  const Actions = {
    goLevel(lv) {
      const g = G();
      if (!g) return;
      ensureHooks();
      stopAutoPlay();
      g.startLevel(lv);
      setLog(`Đã chuyển sang Lv.${lv}`);
      updateTelemetry();
    },

    restartLevel() {
      const g = G();
      if (!g) return;
      stopAutoPlay();
      g.startLevel(g.currentLevel || 1);
      setLog(`Restart Lv.${g.currentLevel}`);
    },

    prevLevel() {
      const g = G();
      if (!g) return;
      const lv = Math.max(1, (g.currentLevel || 1) - 1);
      Actions.goLevel(lv);
    },

    nextLevel() {
      const g = G();
      if (!g) return;
      const lv = Math.min(5, (g.currentLevel || 1) + 1);
      Actions.goLevel(lv);
    },

    roomTour() {
      const g = G();
      if (!g) return;
      g.playRoomTour();
      setLog("Chạy Room Tour");
    },

    async playEnding(lvArg) {
      const g = G();
      if (!g) return;
      ensureHooks();
      stopAutoPlay();
      const targetLv = lvArg ? parseInt(lvArg, 10) : (g.currentLevel || 1);
      if (window.UI && UI.closeModal) UI.closeModal();
      g.modalOpen = false;
      g.isPaused = false;
      if (g.currentLevel !== targetLv || g.levelEnded) {
        await g.startLevel(targetLv);
      }
      if (window.UI && UI.hideTutorial) UI.hideTutorial();
      if (window.Lv1Story && targetLv === 1) window.Lv1Story.reset();
      clearBoardForWin(g);
      g.zoom = 1.0;
      g.panX = 0;
      g.panY = 0;
      g.levelEnded = false;
      g._triggerWin();
      setLog(`Đang phát Ending Lv.${targetLv}`);
      updateTelemetry();
    },

    resetZoom() {
      const g = G();
      if (!g) return;
      g.zoom = 1.0;
      g.panX = 0;
      g.panY = 0;
      g._clampPan();
      setLog("Đã reset Zoom về 1.0x");
    },

    resetSave() {
      stopAutoPlay();
      if (window.TidyStorage) {
        window.TidyStorage.removeByPrefix("TR_WEB_");
      } else {
        try {
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith("TR_WEB_")) keys.push(k);
          }
          keys.forEach((k) => localStorage.removeItem(k));
        } catch (_) {}
      }
      const g = G();
      if (g) {
        g.coins = 1000;
        g.savedLevel = 1;
        g.levelsCleared = 0;
        g.lives = 5;
        g.nextLifeTs = 0;
        g.magnifierCount = 1;
        g.magicWandCount = 1;
        g.magicHandCount = 1;
        g.egoTooltipSeen = false;
        g.saveState();
        g.startLevel(1);
      }
      setLog("Đã xóa toàn bộ save TR_WEB_* và về Lv.1");
    },

    addCoins(delta) {
      const g = G();
      if (!g) return;
      g.coins = Math.max(0, (g.coins || 0) + delta);
      g.saveState();
      UI.setCoins(g.coins, g.modalOpen || false);
      setLog(`Coins: ${g.coins}`);
      updateTelemetry();
    },

    setCoins(val) {
      const g = G();
      if (!g) return;
      const num = Math.max(0, parseInt(val, 10) || 0);
      g.coins = num;
      g.saveState();
      UI.setCoins(g.coins, g.modalOpen || false);
      setLog(`Set Coins = ${g.coins}`);
      updateTelemetry();
    },

    setLives(val) {
      const g = G();
      if (!g) return;
      g.lives = Math.max(0, Math.min(5, val));
      g.saveState();
      setLog(`Lives = ${g.lives}/5`);
      updateTelemetry();
    },

    addBoosters(mag, wand, hand) {
      const g = G();
      if (!g) return;
      g.magnifierCount = Math.max(0, g.magnifierCount + mag);
      g.magicWandCount = Math.max(0, g.magicWandCount + wand);
      g.magicHandCount = Math.max(0, g.magicHandCount + hand);
      g.saveState();
      g._refreshBoostersUI(false);
      setLog(`Boosters: Mag=${g.magnifierCount}, Wand=${g.magicWandCount}, Hand=${g.magicHandCount}`);
      updateTelemetry();
    },

    setAllBoosters(val) {
      const g = G();
      if (!g) return;
      g.magnifierCount = val;
      g.magicWandCount = val;
      g.magicHandCount = val;
      g.saveState();
      g._refreshBoostersUI(false);
      setLog(`Set tất cả Boosters = ${val}`);
      updateTelemetry();
    },

    resetTutorials() {
      ["MAGNIFIER", "WAND", "HAND", "MAGICWAND", "MAGICHAND"].forEach((k) => {
        if (window.TidyStorage) window.TidyStorage.remove(`TR_WEB_TUT_${k}`);
      });
      if (window.TidyStorage) window.TidyStorage.remove("TR_WEB_EGO_TIP");
      const g = G();
      if (g) {
        g.egoTooltipSeen = false;
        g._refreshBoostersUI(false);
      }
      setLog("Đã reset Free Booster Tut & Ego Tooltip");
    },

    autoPickOne() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded || g.modalOpen) return;
      const res = findAutoPickCandidate(g, true);
      if (!res) {
        setLog("Không còn item nào trong phòng");
        return;
      }
      if (res.force) {
        g._forceCollectIntoBasketOrTray(res.item);
        setLog(`Force pick: ${g.getCategoryName(res.item.categoryType)}`);
      } else {
        g._collectRoomItem(res.item);
        setLog(`Auto pick: ${g.getCategoryName(res.item.categoryType)}`);
      }
      updateTelemetry();
    },

    clearOneBasket() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const bIdx = g.baskets.findIndex((b) => b.unlocked && b.hasOrder && !b.completing);
      if (bIdx < 0) {
        setLog("Không có giỏ nào đang có order");
        return;
      }
      const b = g.baskets[bIdx];
      const need = Math.max(0, b.targetCount - b.collectedCount - b.pendingCount);
      let taken = 0;

      // Remove matching items from room first
      for (let i = 0; i < g.roomItems.length && taken < need; i++) {
        const it = g.roomItems[i];
        if (it && !it.collected && !it._wandTargeted && it.categoryType === b.categoryType) {
          it.collected = true;
          g.collectedItems++;
          taken++;
        }
      }
      // Also clear matching tray items if still needed
      for (let i = g.tray.length - 1; i >= 0 && taken < need; i--) {
        if (g.tray[i].categoryType === b.categoryType && !g.tray[i].inFlight && !g.tray[i].reserved) {
          g.tray.splice(i, 1);
          taken++;
        }
      }
      // Also clear matching ego items if still needed
      for (let i = g.egoItems.length - 1; i >= 0 && taken < need; i--) {
        if (g.egoItems[i].categoryType === b.categoryType && !g.egoItems[i].reserved) {
          g.egoItems.splice(i, 1);
          taken++;
        }
      }

      g._refreshTrayUI();
      g._refreshEgoUI();
      g._updateVignette();
      if (typeof g._checkProgressMilestone === "function") g._checkProgressMilestone();

      if (b.pendingCount === 0) {
        // Set pendingCount = 1 so _onItemArrivedBasket decrements it cleanly to 0
        b.collectedCount = b.targetCount - 1;
        b.pendingCount = 1;
        g._onItemArrivedBasket(bIdx, 1.0);
      } else {
        b.collectedCount = Math.max(b.collectedCount + taken, b.targetCount - b.pendingCount);
        if (window.UI && UI.setBasketCount) {
          UI.setBasketCount(bIdx, b.collectedCount, b.targetCount);
        }
      }
      setLog(`Đã hoàn thành giỏ #${bIdx + 1} (${g.getCategoryName(b.categoryType)})`);
      updateTelemetry();
    },

    clearHalfItems() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const alive = (g.roomItems || []).filter((it) => it && !it.collected && !it._wandTargeted);
      if (alive.length === 0) {
        syncAfterOrderMutation(g);
        setLog("Phòng không còn vật phẩm nào");
        updateTelemetry();
        return;
      }
      const toRemove = Math.max(1, Math.ceil(alive.length * 0.5));
      let removed = 0;
      for (let i = 0; i < alive.length && removed < toRemove; i++) {
        const it = alive[i];
        it.collected = true;
        g.collectedItems++;
        consumeCategoryFromOrders(g, it.categoryType);
        removed++;
      }
      syncAfterOrderMutation(g);
      setLog(`Đã dọn nhanh ${removed} vật (${Math.round((g.collectedItems / Math.max(1, g.totalItems)) * 100)}%)`);
      updateTelemetry();
    },

    instantWin(diffOverride = null) {
      const g = G();
      if (!g) return;
      stopAutoPlay();
      UI.closeModal();
      g.modalOpen = false;
      g.isPaused = false;
      g.levelEnded = false;
      if (window.UI && UI.hideTutorial) UI.hideTutorial();
      if (diffOverride !== null && g.levelData) {
        g.levelData = Object.assign({}, g.levelData, { Difficulty: diffOverride });
        UI.setDifficultyTheme(diffOverride);
      }
      clearBoardForWin(g);
      g._triggerWin();
      const label = diffOverride === 2 ? "Super Hard x5" : diffOverride === 1 ? "Hard x3" : diffOverride === 0 ? "Normal x1" : "Current";
      setLog(`Trigger Win (${label})`);
      updateTelemetry();
    },

    unlockAllBaskets() {
      const g = G();
      if (!g) return;
      let count = 0;
      g.baskets.forEach((b, idx) => {
        if (!b.unlocked) {
          b.unlocked = true;
          g._assignNextOrder(idx, true);
          count++;
        }
      });
      g._refreshBasketsUI();
      g._pullFromEgoAndTray();
      setLog(count > 0 ? `Đã mở khóa thêm ${count} giỏ (3/3)` : "Tất cả giỏ đã mở sẵn");
      updateTelemetry();
    },

    unlockAllTray() {
      const g = G();
      if (!g) return;
      g.unlockedTraySlots = 7;
      g._refreshTrayUI();
      g._updateVignette();
      setLog("Đã mở khóa đủ 7/7 ô khay");
      updateTelemetry();
    },

    fillTray(leaveOne = true) {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const targetLen = leaveOne ? Math.max(1, g.unlockedTraySlots - 1) : g.unlockedTraySlots;
      const wanted = getActiveWantedCategories(g);
      let added = 0;

      // Pick non-matching alive items first so they stay in tray
      const pool = g.roomItems.filter((it) => !it.collected && !wanted.has(it.categoryType));
      const fallback = g.roomItems.filter((it) => !it.collected);
      const src = pool.length > 0 ? pool : fallback;

      while (g.tray.length < targetLen && src.length > 0) {
        const it = src.shift();
        if (!it || it.collected) continue;
        it.collected = true;
        g.collectedItems++;
        g.tray.push({
          categoryType: it.categoryType,
          img: it.img,
          imgSrc: it.imgSrc,
          mirrorX: it.scaleX < 0,
          mirrorY: it.scaleY < 0,
          reserved: false,
          inFlight: false,
        });
        added++;
      }

      g._refreshTrayUI();
      g._updateVignette();
      if (leaveOne && g.tray.length === g.unlockedTraySlots - 1) {
        UI.showToast(g.t("ONE_SLOT_LEFT", "One slot left!"));
      }
      if (!leaveOne && g.tray.length >= g.unlockedTraySlots) {
        g.triggerFail(false);
        setLog(`Nhồi đầy khay (${g.tray.length}/${g.unlockedTraySlots}) -> Trigger Fail`);
      } else if (leaveOne) {
        setLog(`Nhồi khay tới ${g.tray.length}/${g.unlockedTraySlots} (Warn)`);
      } else {
        setLog(`Không đủ đồ trong phòng để nhồi đầy khay (${g.tray.length}/${g.unlockedTraySlots})`);
      }
      updateTelemetry();
    },

    clearTray() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const kept = [];
      let cleared = 0;
      for (let i = 0; i < (g.tray || []).length; i++) {
        const it = g.tray[i];
        if (it && (it.reserved || it.inFlight)) {
          kept.push(it);
        } else if (it) {
          consumeCategoryFromOrders(g, it.categoryType);
          cleared++;
        }
      }
      g.tray = kept;
      syncAfterOrderMutation(g);
      setLog(cleared > 0 ? `Đã dọn ${cleared} vật trên khay (đồng bộ order)` : "Khay trống hoặc vật đang bay");
      updateTelemetry();
    },

    addEgoItem() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const wanted = getActiveWantedCategories(g);
      const it =
        g.roomItems.find((x) => x && !x.collected && !x._wandTargeted && !wanted.has(x.categoryType)) ||
        g.roomItems.find((x) => x && !x.collected && !x._wandTargeted);
      if (!it) {
        setLog("Không còn vật trong phòng để đưa vào EgoBucket");
        return;
      }
      it.collected = true;
      g.collectedItems++;
      g.egoItems.push({
        categoryType: it.categoryType,
        img: it.img,
        imgSrc: it.imgSrc,
        mirrorX: it.scaleX < 0,
        reserved: false,
      });
      UI.setTrayEgoShifted(true);
      UI.showEgoBucket(g.egoItems, g.egoItems.length === 1, null);
      UI.refreshEgoBucket(g.egoItems);
      UI.playEgoLand();
      if (typeof g._checkProgressMilestone === "function") g._checkProgressMilestone();
      setLog(`Đã chuyển 1 vật vào EgoBucket (${g.egoItems.length})`);
      updateTelemetry();
    },

    clearEgo() {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      const kept = [];
      let cleared = 0;
      for (let i = 0; i < (g.egoItems || []).length; i++) {
        const it = g.egoItems[i];
        if (it && it.reserved) {
          kept.push(it);
        } else if (it) {
          consumeCategoryFromOrders(g, it.categoryType);
          cleared++;
        }
      }
      g.egoItems = kept;
      if (g.egoItems.length === 0) {
        UI.hideEgoPopup();
        UI.hideEgoBucketAnimated();
        UI.setTrayEgoShifted(false);
      }
      syncAfterOrderMutation(g);
      setLog(cleared > 0 ? `Đã dọn ${cleared} vật EgoBucket (đồng bộ order)` : "EgoBucket trống");
      updateTelemetry();
    },

    useBooster(key) {
      const g = G();
      if (!g || !g.isPlaying || g.levelEnded) return;
      if (key !== "magicHand" && g.magicHandArmed) {
        g._disarmMagicHand();
      }
      if (key === "magnifier") {
        g._useMagnifier(true);
        setLog("Kích hoạt Magnifier (Free)");
      } else if (key === "magicWand") {
        g._useMagicWand(true);
        setLog("Kích hoạt Magic Wand (Free)");
      } else if (key === "magicHand") {
        if (g.magicHandArmed) {
          g._disarmMagicHand();
          setLog("Tắt Magic Hand");
        } else {
          g._armMagicHand(true);
          setLog("Bật Magic Hand (Free)");
        }
      }
      updateTelemetry();
    },

    toggleGodMode() {
      ensureHooks();
      state.godMode = !state.godMode;
      setLog(`No-Cover Pick (God Mode): ${state.godMode ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    toggleUnlockAllBoosters() {
      ensureHooks();
      state.unlockAllBoosters = !state.unlockAllBoosters;
      const g = G();
      if (g) g._refreshBoostersUI(false);
      setLog(`Mở khóa UI 3 Boosters mọi màn: ${state.unlockAllBoosters ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    toggleHideBoosters() {
      state.hideBoosters = !state.hideBoosters;
      const shell = document.getElementById("game-shell");
      if (shell) shell.classList.toggle("cheat-hide-boosters", state.hideBoosters);
      document.body.classList.toggle("cheat-hide-boosters", state.hideBoosters);
      const g = G();
      if (state.hideBoosters && g && g.magicHandArmed) {
        g.magicHandArmed = false;
        if (window.UI && UI.setMagicHandArmed) UI.setMagicHandArmed(false);
      }
      setLog(`Ẩn Booster UI: ${state.hideBoosters ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    toggleHideAllUI() {
      state.hideAllUI = !state.hideAllUI;
      const shell = document.getElementById("game-shell");
      if (shell) shell.classList.toggle("cheat-hide-all-ui", state.hideAllUI);
      document.body.classList.toggle("cheat-hide-all-ui", state.hideAllUI);
      setLog(`Ẩn toàn bộ UI: ${state.hideAllUI ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    forceIdleHint() {
      const g = G();
      if (!g || !g.isPlaying) return;
      g.idleHintTimer = 99;
      g._tickIdleHint(0.05);
      setLog("Đã kích hoạt Idle Hint");
    },

    toggleAutoPlay() {
      if (state.autoPlay) {
        stopAutoPlay();
        setLog("Auto-Play: OFF");
      } else {
        state.autoPlay = true;
        state.autoPlayTimer = setInterval(() => {
          const g = G();
          if (!g || !g.isPlaying || g.levelEnded || g.modalOpen || g.isPaused) return;
          if (g.activeFlights > 2) return;
          const res = findAutoPickCandidate(g, true);
          if (!res) {
            stopAutoPlay();
            return;
          }
          if (res.force) g._forceCollectIntoBasketOrTray(res.item);
          else g._collectRoomItem(res.item);
        }, 320);
        setLog("Auto-Play: ON (tự nhặt mỗi 0.32s)");
      }
      updateToggleButtons();
    },

    // Timer
    toggleTimer() {
      const g = G();
      if (!g) return;
      g.hasTimer = !g.hasTimer;
      if (g.hasTimer) {
        if (g.remainingTime <= 0) g.remainingTime = 120;
        g.timerStarted = !state.freezeTimer;
        UI.setTimer(true, g.remainingTime);
        setLog(`Bật Timer (${Math.ceil(g.remainingTime)}s)`);
      } else {
        g.timerStarted = false;
        UI.setTimer(false, 0);
        g._updateVignette();
        setLog("Tắt Timer");
      }
      updateTelemetry();
    },

    adjustTimer(deltaSec) {
      const g = G();
      if (!g) return;
      g.hasTimer = true;
      g.remainingTime = Math.max(1, (g.remainingTime || 0) + deltaSec);
      if (!state.freezeTimer) g.timerStarted = true;
      UI.setTimer(true, g.remainingTime);
      g._updateVignette();
      setLog(`Timer = ${Math.ceil(g.remainingTime)}s`);
      updateTelemetry();
    },

    setTimerSec(sec) {
      const g = G();
      if (!g) return;
      g.hasTimer = true;
      g.remainingTime = Math.max(1, sec);
      if (!state.freezeTimer) g.timerStarted = true;
      UI.setTimer(true, g.remainingTime);
      g._updateVignette();
      setLog(`Set Timer = ${sec}s`);
      updateTelemetry();
    },

    toggleFreezeTimer() {
      state.freezeTimer = !state.freezeTimer;
      const g = G();
      if (g && g.hasTimer) {
        g.timerStarted = !state.freezeTimer;
      }
      setLog(`Freeze Timer: ${state.freezeTimer ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    // Popups & Tutorials
    openPopup(kind) {
      const g = G();
      if (!g || !window.UI) return;
      if (kind === "close") {
        UI.closeModal();
        g.modalOpen = false;
        g.isPaused = false;
        setLog("Đã đóng Modal");
        return;
      }
      UI.closeModal();
      g.modalOpen = false;
      g.isPaused = false;

      if (kind === "pause") {
        g.openPause();
      } else if (kind === "lifeWarn") {
        g.modalOpen = true;
        g.isPaused = true;
        UI.openLifeWarningDialog(
          "Restart Level?",
          "Restart",
          () => {
            UI.closeModal();
            g.modalOpen = false;
            g.isPaused = false;
            g.startLevel(g.currentLevel);
          },
          () => {
            UI.closeModal();
            g.modalOpen = false;
            g.isPaused = false;
          }
        );
      } else if (kind === "unlockBasket") {
        const lockedIdx = (g.baskets || []).findIndex((b) => b && !b.unlocked);
        if (lockedIdx < 0) {
          setLog("Tất cả giỏ (3/3) đã mở khóa sẵn");
          return;
        }
        if (g.tapTutActive) {
          g.tapTutActive = false;
          g._clearAllTutorialGlows();
          UI.hideTutorial();
        }
        g.openBasketUnlock(lockedIdx);
      } else if (kind === "unlockTray") {
        if (g.unlockedTraySlots >= 7) {
          setLog("Khay đã mở đủ 7/7 ô sẵn");
          return;
        }
        if (g.tapTutActive) {
          g.tapTutActive = false;
          g._clearAllTutorialGlows();
          UI.hideTutorial();
        }
        g.openTrayUnlock(g.unlockedTraySlots);
      } else if (kind === "buyMag") {
        g._openBoosterBuy("magnifier");
      } else if (kind === "buyWand") {
        g._openBoosterBuy("wand");
      } else if (kind === "buyHand") {
        g._openBoosterBuy("hand");
      } else if (kind === "failTray") {
        if (g.levelEnded) {
          setLog("Màn đã kết thúc, hãy Restart trước");
          return;
        }
        g.triggerFail(false);
      } else if (kind === "failTime") {
        if (g.levelEnded) {
          setLog("Màn đã kết thúc, hãy Restart trước");
          return;
        }
        g.triggerFail(true);
      } else if (kind === "lose") {
        g.modalOpen = true;
        g.isPaused = true;
        UI.openLoseDialog(g.currentLevel, () => {
          UI.closeModal();
          g.modalOpen = false;
          g.isPaused = false;
          g.startLevel(g.currentLevel);
        });
      } else if (kind === "moreLives") {
        g._openMoreLives();
      }
      setLog(`Mở Popup: ${kind}`);
    },

    testTutorial(kind) {
      const g = G();
      if (!g || !window.UI) return;
      if (kind === "tap") {
        if (window.Lv1Story && Lv1Story.isOpeningActive && Lv1Story.isOpeningActive()) {
          Lv1Story.reset();
        }
        UI.resetHudPositions();
        g._startLevel1TapTutorial();
        setLog("Hiện Lv.1 Tap Tutorial");
      } else if (kind === "pinch") {
        g.pinchTutActive = true;
        UI.showPinchTutorial("Pinch with two fingers\nto zoom in!");
        setLog("Hiện Pinch Tutorial");
      } else if (kind === "hide") {
        g.tapTutActive = false;
        g.pinchTutActive = false;
        g.activeBoosterTut = null;
        g._clearAllTutorialGlows();
        UI.hideTutorial();
        setLog("Đã ẩn Tutorial");
      }
    },

    testMilestone(pct) {
      if (!window.UI) return;
      const to = pct / 100;
      const from = Math.max(0, to - 0.25);
      UI.playProgressMilestone(from, to, "Clean");
      setLog(`Test Progress Milestone ${pct}%`);
    },

    testToast() {
      if (!window.UI) return;
      UI.showToast("Cheat Test Toast — One slot left!");
      setLog("Đã hiện Toast");
    },

    toggleVignette() {
      if (!window.UI) return;
      state.vignetteForced = !state.vignetteForced;
      UI.setVignette(state.vignetteForced);
      setLog(`Vignette đỏ: ${state.vignetteForced ? "ON" : "OFF"}`);
      updateToggleButtons();
    },

    toggleMute() {
      if (!window.AudioSvc) return;
      state.muted = !state.muted;
      if (typeof AudioSvc.setMusicEnabled === "function") AudioSvc.setMusicEnabled(!state.muted);
      if (typeof AudioSvc.setSfxEnabled === "function") AudioSvc.setSfxEnabled(!state.muted);
      setLog(`Audio: ${state.muted ? "MUTED" : "ON"}`);
      updateToggleButtons();
    },
  };

  function stopAutoPlay() {
    if (state.autoPlayTimer) {
      clearInterval(state.autoPlayTimer);
      state.autoPlayTimer = null;
    }
    state.autoPlay = false;
    updateToggleButtons();
  }

  // ================= DOM BUILDER =================
  function buildPanel() {
    if (document.getElementById("cheat-panel")) return;

    // Floating reopen button
    const fab = document.createElement("button");
    fab.id = "cheat-toggle-fab";
    fab.type = "button";
    fab.innerHTML = "🛠️ Cheat (F2)";
    fab.addEventListener("click", () => setPanelOpen(true));
    document.body.appendChild(fab);

    const aside = document.createElement("aside");
    aside.id = "cheat-panel";
    aside.setAttribute("aria-label", "Cheat Panel");

    // Prevent clicks inside cheat panel from triggering window pointerdown handlers in ui.js
    aside.addEventListener("pointerdown", (e) => e.stopPropagation());

    const levelsHtml = [1, 2, 3, 4, 5]
      .map((lv) => {
        const d = (window.TIDY_LEVELS && window.TIDY_LEVELS[lv]) || {};
        const tag = d.Difficulty === 2 ? " SH" : d.Difficulty === 1 ? " H" : "";
        const cls = d.Difficulty === 2 ? " red" : d.Difficulty === 1 ? " purple" : "";
        return `<button class="cp-btn${cls}" data-lv="${lv}">Lv.${lv}${tag}</button>`;
      })
      .join("");

    aside.innerHTML = `
      <div class="cp-header">
        <div class="cp-title-wrap">
          <span class="cp-title">🛠️ Tidy Room Cheat</span>
          <span id="cp-diff-badge" class="cp-badge">NORMAL</span>
        </div>
        <div class="cp-head-actions">
          <a href="psd-tester.html" class="cp-icon-btn" style="text-decoration:none;" title="Mở công cụ nạp file PSD test level cho Art &amp; GD">🎨 PSD Tool</a>
          <button id="cp-collapse-btn" class="cp-icon-btn" title="Ẩn panel (F2)">Ẩn</button>
        </div>
      </div>

      <div class="cp-stats">
        <div class="cp-stat"><span class="cp-stat-k">Level</span><span id="st-lv" class="cp-stat-v">1</span></div>
        <div class="cp-stat"><span class="cp-stat-k">Items</span><span id="st-items" class="cp-stat-v">0/0</span></div>
        <div class="cp-stat"><span class="cp-stat-k">Tray / Ego</span><span id="st-tray" class="cp-stat-v">0/5 · 0</span></div>
        <div class="cp-stat"><span class="cp-stat-k">Coins / ♥</span><span id="st-res" class="cp-stat-v">1000 · 5</span></div>
      </div>

      <div class="cp-body">
        <!-- 1. LEVELS -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>1. Màn chơi & Camera</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-5">${levelsHtml}</div>
            <div class="cp-grid-3">
              <button class="cp-btn" data-act="prevLevel">◀ Prev</button>
              <button class="cp-btn amber" data-act="restartLevel">↻ Restart</button>
              <button class="cp-btn" data-act="nextLevel">Next ▶</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn" data-act="roomTour">🎥 Tour</button>
              <button class="cp-btn" data-act="resetZoom">🔍 Zoom 1x</button>
              <button class="cp-btn red" data-act="resetSave">🗑 Reset Save</button>
            </div>
            <div class="cp-grid-5">
              <button class="cp-btn purple" data-act="playEnding" data-arg="1">🐱 End 1</button>
              <button class="cp-btn purple" data-act="playEnding" data-arg="2">🐱 End 2</button>
              <button class="cp-btn purple" data-act="playEnding" data-arg="3">🐱 End 3</button>
              <button class="cp-btn purple" data-act="playEnding" data-arg="4">🐱 End 4</button>
              <button class="cp-btn purple" data-act="playEnding" data-arg="5">🐱 End 5</button>
            </div>
          </div>
        </section>

        <!-- 2. RESOURCES -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>2. Tài nguyên (Coins / Lives / Boosters)</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-3">
              <button class="cp-btn green" data-act="addCoins" data-arg="1000">+1,000 Xu</button>
              <button class="cp-btn green" data-act="addCoins" data-arg="10000">+10,000 Xu</button>
              <button class="cp-btn red" data-act="setCoins" data-arg="0">Set 0 Xu</button>
            </div>
            <div class="cp-row">
              <input id="cp-coin-input" class="cp-input" type="number" min="0" value="5000" placeholder="Nhập số xu..." />
              <button class="cp-btn" id="cp-coin-set-btn">Set Coins</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn green" data-act="setLives" data-arg="5">♥ Full (5)</button>
              <button class="cp-btn amber" data-act="setLives" data-arg="1">♥ Set 1</button>
              <button class="cp-btn red" data-act="setLives" data-arg="0">♥ Set 0</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn green" data-act="addBoosters" data-arg="5,5,5">+5 All Bst</button>
              <button class="cp-btn red" data-act="setAllBoosters" data-arg="0">0 All Bst</button>
              <button class="cp-btn" data-act="resetTutorials">Reset Free Tut</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn" data-act="addBoosters" data-arg="1,0,0">+1 Mag (<span id="st-mag">1</span>)</button>
              <button class="cp-btn" data-act="addBoosters" data-arg="0,1,0">+1 Wand (<span id="st-wand">1</span>)</button>
              <button class="cp-btn" data-act="addBoosters" data-arg="0,0,1">+1 Hand (<span id="st-hand">1</span>)</button>
            </div>
          </div>
        </section>

        <!-- 3. GAMEPLAY ACTIONS -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>3. Gameplay & Thắng / Thua</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-2">
              <button class="cp-btn green" data-act="autoPickOne">✨ Auto Pick 1</button>
              <button class="cp-btn green" data-act="clearOneBasket">🧺 Xong 1 Giỏ</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="clearHalfItems">⚡ Dọn 50% Phòng</button>
              <button class="cp-btn" id="cp-btn-autoplay" data-act="toggleAutoPlay">🤖 Auto-Play: OFF</button>
            </div>
            <div class="cp-grid-4">
              <button class="cp-btn green" data-act="instantWin">🏆 Win</button>
              <button class="cp-btn green" data-act="instantWin" data-arg="0">Win x1</button>
              <button class="cp-btn purple" data-act="instantWin" data-arg="1">Win x3</button>
              <button class="cp-btn red" data-act="instantWin" data-arg="2">Win x5</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="unlockAllBaskets">🔓 Mở 3/3 Giỏ</button>
              <button class="cp-btn" data-act="unlockAllTray">🔓 Mở 7/7 Khay</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn amber" data-act="fillTray" data-arg="1">Khay Warn</button>
              <button class="cp-btn red" data-act="fillTray" data-arg="0">Full → Fail</button>
              <button class="cp-btn" data-act="clearTray">Dọn Khay</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="addEgoItem">+1 EgoBucket</button>
              <button class="cp-btn" data-act="clearEgo">Dọn EgoBucket</button>
            </div>
          </div>
        </section>

        <!-- 4. BOOSTERS & GOD MODE -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>4. Boosters & God Mode</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-3">
              <button class="cp-btn purple" data-act="useBooster" data-arg="magnifier">🔍 Magnifier</button>
              <button class="cp-btn purple" data-act="useBooster" data-arg="magicWand">✦ Wand</button>
              <button class="cp-btn purple" data-act="useBooster" data-arg="magicHand">✋ Hand</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" id="cp-btn-god" data-act="toggleGodMode">🛡️ No-Cover: OFF</button>
              <button class="cp-btn" id="cp-btn-unlock-bst" data-act="toggleUnlockAllBoosters">🔓 Show 3 Bst: OFF</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" id="cp-btn-hide-bst" data-act="toggleHideBoosters">🙈 Ẩn Booster: OFF</button>
              <button class="cp-btn" id="cp-btn-hide-all-ui" data-act="toggleHideAllUI">👁️ Ẩn All UI: OFF</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="forceIdleHint">👆 Force Idle Hint</button>
              <button class="cp-btn" id="cp-btn-mute" data-act="toggleMute">🔊 Audio: ON</button>
            </div>
          </div>
        </section>

        <!-- 5. TIMER -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>5. Timer (Đồng hồ)</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="toggleTimer">⏱ Bật/Tắt Timer</button>
              <button class="cp-btn" id="cp-btn-freeze" data-act="toggleFreezeTimer">❄️ Freeze: OFF</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn green" data-act="adjustTimer" data-arg="30">+30s</button>
              <button class="cp-btn amber" data-act="adjustTimer" data-arg="-30">-30s</button>
              <button class="cp-btn red" data-act="setTimerSec" data-arg="5">Set 5s</button>
            </div>
          </div>
        </section>

        <!-- 6. POPUPS & TUTORIALS & HUD -->
        <section class="cp-sec">
          <button class="cp-sec-head" type="button"><span>6. Test Popups, Tutorials & VFX</span><span class="cp-sec-arrow">▼</span></button>
          <div class="cp-sec-body">
            <div class="cp-grid-3">
              <button class="cp-btn" data-act="openPopup" data-arg="pause">Pause</button>
              <button class="cp-btn" data-act="openPopup" data-arg="lifeWarn">Life Warn</button>
              <button class="cp-btn" data-act="openPopup" data-arg="moreLives">More Lives</button>
              <button class="cp-btn" data-act="openPopup" data-arg="unlockBasket">Unlock Giỏ</button>
              <button class="cp-btn" data-act="openPopup" data-arg="unlockTray">Unlock Khay</button>
              <button class="cp-btn" data-act="openPopup" data-arg="buyMag">Buy Mag</button>
              <button class="cp-btn" data-act="openPopup" data-arg="buyWand">Buy Wand</button>
              <button class="cp-btn" data-act="openPopup" data-arg="buyHand">Buy Hand</button>
              <button class="cp-btn amber" data-act="openPopup" data-arg="failTray">Fail Tray</button>
              <button class="cp-btn amber" data-act="openPopup" data-arg="failTime">Fail Time</button>
              <button class="cp-btn red" data-act="openPopup" data-arg="lose">Lose</button>
              <button class="cp-btn" data-act="openPopup" data-arg="close">✕ Đóng Modal</button>
            </div>
            <div class="cp-grid-3">
              <button class="cp-btn" data-act="testTutorial" data-arg="tap">Tut Lv.1</button>
              <button class="cp-btn" data-act="testTutorial" data-arg="pinch">Tut Pinch</button>
              <button class="cp-btn" data-act="testTutorial" data-arg="hide">Ẩn Tut</button>
            </div>
            <div class="cp-grid-4">
              <button class="cp-btn" data-act="testMilestone" data-arg="25">25%</button>
              <button class="cp-btn" data-act="testMilestone" data-arg="50">50%</button>
              <button class="cp-btn" data-act="testMilestone" data-arg="75">75%</button>
              <button class="cp-btn" data-act="testMilestone" data-arg="100">100%</button>
            </div>
            <div class="cp-grid-2">
              <button class="cp-btn" data-act="testToast">💬 Test Toast</button>
              <button class="cp-btn" id="cp-btn-vig" data-act="toggleVignette">🔴 Vignette: OFF</button>
            </div>
          </div>
        </section>
      </div>

      <div id="cp-log" class="cp-footer">${state.lastLog}</div>
    `;

    document.body.appendChild(aside);

    // Collapsible sections
    aside.querySelectorAll(".cp-sec-head").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.parentElement.classList.toggle("closed");
      });
    });

    // Collapse panel button
    document.getElementById("cp-collapse-btn").addEventListener("click", () => setPanelOpen(false));

    // Level buttons
    aside.querySelectorAll("[data-lv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        Actions.goLevel(parseInt(btn.getAttribute("data-lv"), 10));
      });
    });

    // Set custom coins button
    document.getElementById("cp-coin-set-btn").addEventListener("click", () => {
      const inp = document.getElementById("cp-coin-input");
      Actions.setCoins(inp ? inp.value : 0);
    });

    // Generic action dispatcher
    aside.querySelectorAll("[data-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-act");
        const arg = btn.getAttribute("data-arg");
        if (!Actions[act]) return;
        if (act === "addCoins" || act === "setCoins" || act === "setLives" || act === "setAllBoosters" || act === "adjustTimer" || act === "setTimerSec" || act === "testMilestone") {
          Actions[act](parseInt(arg, 10));
        } else if (act === "addBoosters") {
          const [a, b, c] = (arg || "0,0,0").split(",").map((n) => parseInt(n, 10) || 0);
          Actions.addBoosters(a, b, c);
        } else if (act === "fillTray") {
          Actions.fillTray(arg === "1");
        } else if (act === "instantWin") {
          Actions.instantWin(arg !== null ? parseInt(arg, 10) : null);
        } else if (arg !== null) {
          Actions[act](arg);
        } else {
          Actions[act]();
        }
      });
    });

    // Keyboard shortcut F2
    window.addEventListener("keydown", (e) => {
      if (e.key === "F2") {
        e.preventDefault();
        const isCollapsed = aside.classList.contains("collapsed");
        setPanelOpen(isCollapsed);
      }
    });

    // Open by default on desktop
    setPanelOpen(true);
  }

  function setPanelOpen(open) {
    const panel = document.getElementById("cheat-panel");
    const fab = document.getElementById("cheat-toggle-fab");
    if (!panel || !fab) return;
    if (open) {
      panel.classList.remove("collapsed");
      fab.classList.remove("visible");
      document.body.classList.add("cheat-open");
    } else {
      panel.classList.add("collapsed");
      fab.classList.add("visible");
      document.body.classList.remove("cheat-open");
    }
    // Trigger game canvas resize so #game-shell recalculates crisp DPR if needed
    window.dispatchEvent(new Event("resize"));
  }

  function updateToggleButtons() {
    const setToggle = (id, label, on) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = `${label}: ${on ? "ON" : "OFF"}`;
      el.classList.toggle("toggle-on", on);
    };
    setToggle("cp-btn-god", "🛡️ No-Cover", state.godMode);
    setToggle("cp-btn-unlock-bst", "🔓 Show 3 Bst", state.unlockAllBoosters);
    setToggle("cp-btn-hide-bst", "🙈 Ẩn Booster", state.hideBoosters);
    setToggle("cp-btn-hide-all-ui", "👁️ Ẩn All UI", state.hideAllUI);
    setToggle("cp-btn-freeze", "❄️ Freeze", state.freezeTimer);
    setToggle("cp-btn-autoplay", "🤖 Auto-Play", state.autoPlay);
    setToggle("cp-btn-vig", "🔴 Vignette", state.vignetteForced);
    const muteEl = document.getElementById("cp-btn-mute");
    if (muteEl) {
      muteEl.textContent = state.muted ? "🔇 Audio: MUTED" : "🔊 Audio: ON";
      muteEl.classList.toggle("red", state.muted);
    }
  }

  function updateTelemetry() {
    const g = G();
    if (!g) return;
    ensureHooks();

    if (state.freezeTimer && g.hasTimer && g.timerStarted) {
      g.timerStarted = false;
    }

    const stLv = document.getElementById("st-lv");
    const stItems = document.getElementById("st-items");
    const stTray = document.getElementById("st-tray");
    const stRes = document.getElementById("st-res");
    const stMag = document.getElementById("st-mag");
    const stWand = document.getElementById("st-wand");
    const stHand = document.getElementById("st-hand");
    const badge = document.getElementById("cp-diff-badge");

    const alive = (g.roomItems || []).filter((it) => it && !it.collected).length;
    if (stLv) stLv.textContent = `Lv.${g.currentLevel || 1}`;
    if (stItems) stItems.textContent = `${g.collectedItems || 0}/${g.totalItems || 0} (${alive})`;
    if (stTray) stTray.textContent = `${(g.tray || []).length}/${g.unlockedTraySlots || 5} · ${(g.egoItems || []).length}`;
    if (stRes) stRes.textContent = `${g.coins || 0} · ${g.lives || 0}`;
    if (stMag) stMag.textContent = String(g.magnifierCount || 0);
    if (stWand) stWand.textContent = String(g.magicWandCount || 0);
    if (stHand) stHand.textContent = String(g.magicHandCount || 0);

    if (badge) {
      const diff = (g.levelData && g.levelData.Difficulty) || 0;
      badge.textContent = diff === 2 ? "SUPER HARD x5" : diff === 1 ? "HARD x3" : "NORMAL";
      badge.className = "cp-badge" + (diff === 2 ? " superhard" : diff === 1 ? " hard" : "");
    }

    // Highlight active level button
    document.querySelectorAll("#cheat-panel [data-lv]").forEach((btn) => {
      const lv = parseInt(btn.getAttribute("data-lv"), 10);
      btn.classList.toggle("active", lv === g.currentLevel);
    });
  }

  function boot() {
    if (window.AudioSvc) {
      state.muted = !AudioSvc.musicEnabled && !AudioSvc.sfxEnabled;
    }
    buildPanel();
    updateToggleButtons();
    setInterval(updateTelemetry, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.CheatPanel = { Actions, setPanelOpen, state };
})();
