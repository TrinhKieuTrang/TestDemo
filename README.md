# Tiny Room (Tidy Room) — Bản Web 1:1 Game Gốc (Home + Level 1–8)

Bản Web hoàn chỉnh đối chiếu **1:1** với source gốc `Tiny-Room` (`libil2cpp.so` + `ripped_project`) và video walkthrough thực tế: đầy đủ **Màn Home 3 Tab (`Shop` / `Home` / `Rank`)**, lộ trình màn chơi dọc, hệ thống **Mạng (`Lives`) & Xu (`Coins`)**, **Level 1–8**, **3 Boosters (`Magnifier` Lv.3, `Magic Wand` Lv.5, `Magic Hand` Lv.7)**, cơ chế **Revive `EgoBucket` bên trái + `+60s`**, toàn bộ **Popup/Button/Font** và **VFX hạt/ánh sáng**.

## 1. Cách chạy game
- **Mở trực tiếp:** Nhấp đúp thẳng vào `index.html` (chạy trực tiếp trên `file://`, không cần cài đặt).
- **Nhảy nhanh tới màn bất kỳ qua URL:** `index.html#home`, `index.html#lv1` … `index.html#lv8`.

## 2. Cấu trúc thư mục
- `index.html` — Khung HTML toàn bộ màn Loading, Home Scene 3 Tab, Gameplay HUD, Tutorial, Dialogs & Win 5 pha.
- `css/style.css`, `css/fonts.css` — Giao diện chuẩn tỉ lệ 9-slice / `MirroredSprite`, theme độ khó `Normal` (Xanh), `Hard` (Tím), `SuperHard` (Đỏ).
- `js/tween.js`, `js/audio.js`, `js/vfx.js`, `js/ui.js`, `js/game.js` — Engine Tween, Âm thanh 19 SFX + BGM, VFX hạt/ruy-băng/xu 3D, UI/Popup & Core Gameplay.
- `data/` — Dữ liệu `levels.js` (Lv.1–8), đa giác va chạm/che khuất `shapes.js` (477 vật phẩm), `localization.js`, `art-config.js`.
- `art/` — 654 sprite PNG sạch alpha, 3 font gốc (`BangoPro.otf`, `Baloo2-ExtraBold.ttf`, `Nunito-Black.ttf`) và âm thanh `.ogg`.
- `tools/export_assets.py` — Script trích xuất & ghép chuẩn `MirroredSprite` / 9-slice / tách alpha hạt Additive từ Unity gốc.
