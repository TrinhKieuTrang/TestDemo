// Client-side PSD Parser + Alpha Hitbox Polygon Extractor (Zero-dependency, works on file:// and http://)
// Supports PSD v1 (8-bit & 16-bit, RGB & Grayscale), Raw / RLE PackBits / ZIP / ZIP-Prediction,
// Unicode layer names (luni), Layer Groups (lsct/lsdk), Opacity, Visibility, and User Layer Masks.
(function (global) {
  "use strict";

  class BinaryReader {
    constructor(buffer) {
      this.buffer = buffer;
      this.view = new DataView(buffer);
      this.u8 = new Uint8Array(buffer);
      this.pos = 0;
    }
    remaining() {
      return this.buffer.byteLength - this.pos;
    }
    seek(p) {
      this.pos = p;
    }
    skip(n) {
      this.pos += n;
    }
    u8Read() {
      return this.u8[this.pos++];
    }
    i16() {
      const v = this.view.getInt16(this.pos, false);
      this.pos += 2;
      return v;
    }
    u16() {
      const v = this.view.getUint16(this.pos, false);
      this.pos += 2;
      return v;
    }
    i32() {
      const v = this.view.getInt32(this.pos, false);
      this.pos += 4;
      return v;
    }
    u32() {
      const v = this.view.getUint32(this.pos, false);
      this.pos += 4;
      return v;
    }
    ascii(len) {
      let s = "";
      for (let i = 0; i < len; i++) {
        s += String.fromCharCode(this.u8[this.pos++]);
      }
      return s;
    }
    utf16be(charCount) {
      let s = "";
      for (let i = 0; i < charCount; i++) {
        const code = this.u16();
        if (code !== 0) s += String.fromCharCode(code);
      }
      return s;
    }
    slice(len) {
      const out = this.u8.subarray(this.pos, this.pos + len);
      this.pos += len;
      return out;
    }
  }

  function decodePackBits(src, offset, byteLen, out, outOffset, expectedRowBytes) {
    let p = offset;
    const end = offset + byteLen;
    let o = outOffset;
    const oEnd = outOffset + expectedRowBytes;
    while (p < end && o < oEnd) {
      let n = src[p++];
      if (n > 127) n -= 256; // signed int8
      if (n >= 0) {
        const count = Math.min(n + 1, oEnd - o, end - p);
        for (let i = 0; i < count; i++) out[o++] = src[p++];
      } else if (n !== -128) {
        const count = Math.min(1 - n, oEnd - o);
        const val = src[p++];
        for (let i = 0; i < count; i++) out[o++] = val;
      }
    }
    return o;
  }

  async function inflateZlib(bytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Trình duyệt không hỗ trợ giải nén ZIP (DecompressionStream). Hãy dùng Chrome/Edge mới hơn.");
    }
    const ds = new DecompressionStream("deflate");
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = ds.readable.getReader();
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const merged = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < chunks.length; i++) {
      merged.set(chunks[i], off);
      off += chunks[i].byteLength;
    }
    return merged;
  }

  async function decodeChannel(r, chLen, width, height, depth) {
    const startPos = r.pos;
    const endPos = startPos + chLen;
    if (width <= 0 || height <= 0 || chLen < 2) {
      r.seek(endPos);
      return null;
    }
    const compression = r.u16();
    const bytesPerSample = depth === 16 ? 2 : 1;
    const rowBytes = width * bytesPerSample;
    const totalBytes = rowBytes * height;
    let raw = null;

    if (compression === 0) {
      // Raw uncompressed
      raw = r.u8.subarray(r.pos, Math.min(r.pos + totalBytes, endPos));
    } else if (compression === 1) {
      // RLE PackBits
      const rowLens = new Uint16Array(height);
      for (let y = 0; y < height; y++) rowLens[y] = r.u16();
      raw = new Uint8Array(totalBytes);
      let dataPos = r.pos;
      for (let y = 0; y < height; y++) {
        const rl = rowLens[y];
        decodePackBits(r.u8, dataPos, rl, raw, y * rowBytes, rowBytes);
        dataPos += rl;
      }
    } else if (compression === 2 || compression === 3) {
      // ZIP / ZIP with horizontal prediction
      const compressed = r.u8.subarray(r.pos, endPos);
      raw = await inflateZlib(compressed);
      if (compression === 3) {
        if (depth === 8) {
          for (let y = 0; y < height; y++) {
            const base = y * width;
            for (let x = 1; x < width; x++) {
              raw[base + x] = (raw[base + x] + raw[base + x - 1]) & 0xff;
            }
          }
        } else if (depth === 16) {
          for (let y = 0; y < height; y++) {
            const base = y * rowBytes;
            let prev = (raw[base] << 8) | raw[base + 1];
            for (let x = 1; x < width; x++) {
              const idx = base + x * 2;
              const cur = ((raw[idx] << 8) | raw[idx + 1]) + prev;
              const v = cur & 0xffff;
              raw[idx] = (v >> 8) & 0xff;
              raw[idx + 1] = v & 0xff;
              prev = v;
            }
          }
        }
      }
    } else {
      r.seek(endPos);
      throw new Error(`Không hỗ trợ kiểu nén PSD channel = ${compression}`);
    }

    r.seek(endPos);

    // Convert 16-bit to 8-bit if needed
    if (depth === 16) {
      const out8 = new Uint8Array(width * height);
      for (let i = 0; i < out8.length; i++) {
        out8[i] = raw[i * 2] || 0;
      }
      return out8;
    }
    return raw;
  }

  function trimCanvasAlpha(srcCanvas, left, top, alphaThreshold = 6) {
    const w = srcCanvas.width;
    const h = srcCanvas.height;
    if (w <= 0 || h <= 0) return null;
    const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (d[rowOff + x * 4 + 3] >= alphaThreshold) {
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
    const out = document.createElement("canvas");
    out.width = tw;
    out.height = th;
    out.getContext("2d").drawImage(srcCanvas, minX, minY, tw, th, 0, 0, tw, th);

    return {
      canvas: out,
      left: left + minX,
      top: top + minY,
      right: left + maxX + 1,
      bottom: top + maxY + 1,
      width: tw,
      height: th,
    };
  }

  async function parsePsd(arrayBuffer, onProgress) {
    const r = new BinaryReader(arrayBuffer);
    const sig = r.ascii(4);
    if (sig !== "8BPS") {
      throw new Error("File không phải định dạng Photoshop PSD hợp lệ (thiếu chữ ký 8BPS).");
    }
    const version = r.u16();
    if (version !== 1) {
      throw new Error(`Chưa hỗ trợ file PSB lớn (version=${version}). Hãy lưu lại dưới dạng .psd chuẩn.`);
    }
    r.skip(6); // reserved
    const docChannels = r.u16();
    const docHeight = r.u32();
    const docWidth = r.u32();
    const depth = r.u16();
    const colorMode = r.u16();

    if (depth !== 8 && depth !== 16) {
      throw new Error(`Chỉ hỗ trợ PSD 8-bit hoặc 16-bit (file hiện là ${depth}-bit).`);
    }
    if (colorMode !== 3 && colorMode !== 1) {
      throw new Error(`Chỉ hỗ trợ hệ màu RGB hoặc Grayscale (file hiện là colorMode=${colorMode}). Hãy chuyển sang Image > Mode > RGB Color trong Photoshop.`);
    }

    // 1. Color Mode Data
    const colorLen = r.u32();
    r.skip(colorLen);

    // 2. Image Resources
    const resLen = r.u32();
    r.skip(resLen);

    // 3. Layer and Mask Information
    const lmLen = r.u32();
    const lmEnd = r.pos + lmLen;
    if (lmLen === 0) {
      throw new Error("File PSD không có dữ liệu Layer nào (ảnh đã flatten).");
    }

    const layerInfoLen = r.u32();
    const layerInfoEnd = r.pos + layerInfoLen;
    let rawCount = r.i16();
    const hasMergedAlpha = rawCount < 0;
    const layerCount = Math.abs(rawCount);

    const records = [];
    for (let i = 0; i < layerCount; i++) {
      const top = r.i32();
      const left = r.i32();
      const bottom = r.i32();
      const right = r.i32();
      const numChannels = r.u16();
      const channels = [];
      for (let c = 0; c < numChannels; c++) {
        const chId = r.i16();
        const chLen = r.u32();
        channels.push({ id: chId, len: chLen });
      }
      const blendSig = r.ascii(4);
      const blendKey = r.ascii(4);
      const opacity = r.u8Read();
      const clipping = r.u8Read();
      const flags = r.u8Read();
      r.skip(1); // filler

      const extraLen = r.u32();
      const extraEnd = r.pos + extraLen;

      // Layer mask data
      const maskLen = r.u32();
      let mask = null;
      if (maskLen >= 20) {
        const mTop = r.i32();
        const mLeft = r.i32();
        const mBottom = r.i32();
        const mRight = r.i32();
        const mDefaultColor = r.u8Read();
        const mFlags = r.u8Read();
        mask = {
          top: mTop,
          left: mLeft,
          bottom: mBottom,
          right: mRight,
          width: Math.max(0, mRight - mLeft),
          height: Math.max(0, mBottom - mTop),
          defaultColor: mDefaultColor,
          disabled: !!(mFlags & 2),
          inverted: !!(mFlags & 4),
        };
        r.skip(maskLen - 18);
      } else {
        r.skip(maskLen);
      }

      // Layer blending ranges
      const blendRangesLen = r.u32();
      r.skip(blendRangesLen);

      // Pascal layer name (padded to multiple of 4)
      const nameLen = r.u8Read();
      const pascalName = r.ascii(nameLen);
      const pad = (4 - ((nameLen + 1) % 4)) % 4;
      r.skip(pad);

      // Additional layer information blocks
      let unicodeName = null;
      let sectionDivider = null;
      while (r.pos + 12 <= extraEnd) {
        const asig = r.ascii(4);
        if (asig !== "8BIM" && asig !== "8B64") {
          r.seek(extraEnd);
          break;
        }
        const akey = r.ascii(4);
        const alen = r.u32();
        const apos = r.pos;
        if (akey === "luni" && alen >= 4) {
          const ucount = r.u32();
          unicodeName = r.utf16be(ucount);
        } else if ((akey === "lsct" || akey === "lsdk") && alen >= 4) {
          sectionDivider = r.u32();
        }
        r.seek(apos + alen + (alen % 2));
      }
      r.seek(extraEnd);

      records.push({
        psdIndex: i,
        name: (unicodeName || pascalName || `Layer ${i}`).trim(),
        top,
        left,
        bottom,
        right,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
        channels,
        blendKey,
        opacity,
        clipping: clipping !== 0,
        visible: !(flags & 2),
        mask,
        sectionDivider, // 1=open group, 2=closed group, 3=group end (bounding divider)
      });
    }

    // Build group hierarchy (PSD stores bottom-to-top; top-to-bottom opens groups on 1/2 and closes on 3)
    const groupStack = [];
    for (let i = records.length - 1; i >= 0; i--) {
      const rec = records[i];
      if (rec.sectionDivider === 1 || rec.sectionDivider === 2) {
        rec.isGroup = true;
        rec.groupPath = groupStack.map((g) => g.name);
        rec.effectiveVisible = rec.visible && groupStack.every((g) => g.visible);
        groupStack.push(rec);
      } else if (rec.sectionDivider === 3) {
        rec.isGroupEnd = true;
        groupStack.pop();
      } else {
        rec.isGroup = false;
        rec.groupPath = groupStack.map((g) => g.name);
        rec.effectiveVisible = rec.visible && groupStack.every((g) => g.visible);
      }
    }

    // Read channel image data in PSD order (0 .. layerCount - 1)
    const parsedLayers = [];
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const chMap = {};
      for (let c = 0; c < rec.channels.length; c++) {
        const ch = rec.channels[c];
        let cw = rec.width;
        let chH = rec.height;
        if (ch.id === -2 && rec.mask) {
          cw = rec.mask.width;
          chH = rec.mask.height;
        }
        const data = await decodeChannel(r, ch.len, cw, chH, depth);
        if (data) chMap[ch.id] = data;
      }

      if (onProgress && (i % 5 === 0 || i === records.length - 1)) {
        onProgress(i + 1, records.length);
      }

      if (rec.isGroup || rec.isGroupEnd || rec.width <= 0 || rec.height <= 0) {
        continue;
      }

      // Composite RGBA canvas for this layer
      const w = rec.width;
      const h = rec.height;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      const imgData = ctx.createImageData(w, h);
      const dst = imgData.data;

      const chR = chMap[0];
      const chG = colorMode === 1 ? chMap[0] : chMap[1];
      const chB = colorMode === 1 ? chMap[0] : chMap[2];
      const chA = chMap[-1];
      const chMask = rec.mask && !rec.mask.disabled ? chMap[-2] : null;
      const opScale = rec.opacity / 255;

      const m = rec.mask;
      for (let y = 0; y < h; y++) {
        const docY = rec.top + y;
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const di = idx * 4;
          dst[di] = chR ? chR[idx] : 0;
          dst[di + 1] = chG ? chG[idx] : 0;
          dst[di + 2] = chB ? chB[idx] : 0;
          let a = chA ? chA[idx] : 255;
          if (chMask && m) {
            const mx = rec.left + x - m.left;
            const my = docY - m.top;
            let mv = m.defaultColor;
            if (mx >= 0 && mx < m.width && my >= 0 && my < m.height) {
              mv = chMask[my * m.width + mx];
            }
            if (m.inverted) mv = 255 - mv;
            a = Math.round((a * mv) / 255);
          }
          dst[di + 3] = Math.round(a * opScale);
        }
      }
      ctx.putImageData(imgData, 0, 0);

      const trimmed = trimCanvasAlpha(canvas, rec.left, rec.top, 6);
      if (!trimmed) continue;

      parsedLayers.push({
        psdIndex: rec.psdIndex, // Bottom-to-top Z-order index (smaller = lower, larger = higher)
        name: rec.name,
        groupPath: rec.groupPath,
        visible: rec.effectiveVisible,
        ownVisible: rec.visible,
        opacity: rec.opacity,
        blendKey: rec.blendKey,
        clipping: rec.clipping,
        left: trimmed.left,
        top: trimmed.top,
        right: trimmed.right,
        bottom: trimmed.bottom,
        width: trimmed.width,
        height: trimmed.height,
        canvas: trimmed.canvas,
        fullCanvas: canvas,
        rawBounds: { left: rec.left, top: rec.top, right: rec.right, bottom: rec.bottom },
      });
    }

    r.seek(lmEnd);

    return {
      width: docWidth,
      height: docHeight,
      channels: docChannels,
      depth,
      colorMode,
      hasMergedAlpha,
      layers: parsedLayers, // Already sorted bottom-to-top (exact game Z-order!)
    };
  }

  // ================= ALPHA POLYGON EXTRACTOR (1:1 TIDY_SHAPES) =================
  function perpendicularDist(pt, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-9) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
    const t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / lenSq;
    const px = a[0] + t * dx;
    const py = a[1] + t * dy;
    return Math.hypot(pt[0] - px, pt[1] - py);
  }

  function rdpSimplify(pts, eps) {
    if (pts.length <= 3) return pts;
    let maxDist = 0;
    let idx = 0;
    const end = pts.length - 1;
    for (let i = 1; i < end; i++) {
      const d = perpendicularDist(pts[i], pts[0], pts[end]);
      if (d > maxDist) {
        maxDist = d;
        idx = i;
      }
    }
    if (maxDist > eps) {
      const left = rdpSimplify(pts.slice(0, idx + 1), eps);
      const right = rdpSimplify(pts.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[end]];
  }

  function convexHull(pts) {
    if (pts.length <= 3) return pts;
    const sorted = pts.slice().sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (let i = 0; i < sorted.length; i++) {
      const p = sorted[i];
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
      const p = sorted[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  function traceMooreContour(grid, gw, gh) {
    // Find top-most, left-most filled pixel
    let startX = -1, startY = -1;
    outer: for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (grid[y * gw + x]) {
          startX = x;
          startY = y;
          break outer;
        }
      }
    }
    if (startX < 0) return [];

    // 8-neighbors clockwise starting from West
    const dirs = [
      [-1, 0], [-1, -1], [0, -1], [1, -1],
      [1, 0], [1, 1], [0, 1], [-1, 1],
    ];
    const contour = [[startX, startY]];
    let cx = startX, cy = startY;
    let backDir = 0; // came from West
    const maxSteps = gw * gh * 4;

    for (let step = 0; step < maxSteps; step++) {
      let found = false;
      for (let k = 0; k < 8; k++) {
        const d = (backDir + k) % 8;
        const nx = cx + dirs[d][0];
        const ny = cy + dirs[d][1];
        if (nx >= 0 && nx < gw && ny >= 0 && ny < gh && grid[ny * gw + nx]) {
          cx = nx;
          cy = ny;
          backDir = (d + 5) % 8;
          if (cx === startX && cy === startY) {
            return contour;
          }
          contour.push([cx, cy]);
          found = true;
          break;
        }
      }
      if (!found) break;
    }
    return contour;
  }

  function extractAlphaPolygon(canvas, origW, origH) {
    const w = origW || canvas.width;
    const h = origH || canvas.height;
    const maxDim = 64;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const gw = Math.max(8, Math.round(w * scale));
    const gh = Math.max(8, Math.round(h * scale));

    const tmp = document.createElement("canvas");
    tmp.width = gw;
    tmp.height = gh;
    const tctx = tmp.getContext("2d", { willReadFrequently: true });
    tctx.drawImage(canvas, 0, 0, gw, gh);
    const data = tctx.getImageData(0, 0, gw, gh).data;

    // Pad by 1px border so Moore trace stays clean
    const pw = gw + 2;
    const ph = gh + 2;
    const grid = new Uint8Array(pw * ph);
    const allPts = [];
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (data[(y * gw + x) * 4 + 3] >= 24) {
          grid[(y + 1) * pw + (x + 1)] = 1;
          allPts.push([x, y]);
        }
      }
    }

    if (allPts.length < 3) {
      const hw = +(w * 0.24).toFixed(1);
      const hh = +(h * 0.24).toFixed(1);
      return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    }

    let raw = traceMooreContour(grid, pw, ph).map((p) => [p[0] - 1, p[1] - 1]);
    if (raw.length < 6) {
      raw = convexHull(allPts);
    }

    // Simplify contour to ~14-34 points
    let eps = 0.85;
    let simp = rdpSimplify(raw.concat([raw[0]]), eps);
    simp.pop();
    while (simp.length > 34 && eps < 6) {
      eps += 0.45;
      simp = rdpSimplify(raw.concat([raw[0]]), eps);
      simp.pop();
    }
    if (simp.length < 3) {
      simp = convexHull(allPts);
    }

    // Convert grid coords -> item local coords (roomBaseW = origW * 0.5, Y-up!)
    const sx = w / gw;
    const sy = h / gh;
    return simp.map(([gx, gy]) => {
      const px = (gx + 0.5) * sx;
      const py = (gy + 0.5) * sy;
      const lx = +((px - w * 0.5) * 0.5).toFixed(1);
      const ly = +((h * 0.5 - py) * 0.5).toFixed(1);
      return [lx, ly];
    });
  }

  global.PsdParser = {
    parsePsd,
    extractAlphaPolygon,
    trimCanvasAlpha,
  };
})(window);
