// Engine hoạt ảnh chuẩn DOTween (Ease, Tween, Sequence, Punch, Shake)
(function () {
  "use strict";

  const PI = Math.PI;
  const Ease = {
    Linear: (t) => t,
    OutQuad: (t) => t * (2 - t),
    InQuad: (t) => t * t,
    InOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
    OutCubic: (t) => 1 - Math.pow(1 - t, 3),
    InCubic: (t) => t * t * t,
    InOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    OutSine: (t) => Math.sin((t * PI) / 2),
    InSine: (t) => 1 - Math.cos((t * PI) / 2),
    InOutSine: (t) => -(Math.cos(PI * t) - 1) / 2,
    OutBack: (t, s = 1.70158) => {
      const u = t - 1;
      return u * u * ((s + 1) * u + s) + 1;
    },
    InBack: (t, s = 1.70158) => t * t * ((s + 1) * t - s),
  };

  const _active = [];

  class TweenItem {
    constructor(opts) {
      this.target = opts.target || null;
      this.duration = Math.max(0.0001, opts.duration || 0);
      this.delay = Math.max(0, opts.delay || 0);
      this.ease = opts.ease || Ease.OutQuad;
      this.overshoot = opts.overshoot !== undefined ? opts.overshoot : 1.70158;
      this.onUpdate = opts.onUpdate || null;
      this.onStart = opts.onStart || null;
      this.onComplete = opts.onComplete || null;
      this.loops = opts.loops || 1; // -1 infinite
      this.yoyo = !!opts.yoyo;
      this.ignorePause = opts.ignorePause !== false;
      this.elapsed = 0;
      this.started = false;
      this.killed = false;
      this.loopIndex = 0;
    }

    kill() {
      this.killed = true;
    }

    step(dt) {
      if (this.killed) return true;
      if (this.delay > 0) {
        this.delay -= dt;
        if (this.delay > 0) return false;
        dt = -this.delay;
        this.delay = 0;
      }
      if (!this.started) {
        this.started = true;
        if (this.onStart) this.onStart();
      }
      this.elapsed += dt;
      while (this.elapsed >= this.duration && !this.killed) {
        if (this.loops !== -1 && this.loopIndex + 1 >= this.loops) {
          const rawEnd = this.yoyo && this.loopIndex % 2 === 1 ? 0 : 1;
          const eEnd = this.ease(rawEnd, this.overshoot);
          if (this.onUpdate) this.onUpdate(eEnd, rawEnd);
          this.killed = true;
          if (this.onComplete) this.onComplete();
          return true;
        }
        this.elapsed -= this.duration;
        this.loopIndex++;
      }
      if (!this.killed) {
        let u = Math.min(1, Math.max(0, this.elapsed / this.duration));
        if (this.yoyo && this.loopIndex % 2 === 1) u = 1 - u;
        const val = this.ease(u, this.overshoot);
        if (this.onUpdate) this.onUpdate(val, u);
      }
      return this.killed;
    }
  }

  class Sequence {
    constructor(target = null) {
      this.target = target;
      this.items = []; // { start, duration, fn, started, done, update }
      this.cursor = 0;
      this.totalDuration = 0;
      this.elapsed = 0;
      this.killed = false;
      this._onComplete = null;
      _active.push(this);
    }

    append(stepDef) {
      return this.insert(this.cursor, stepDef, true);
    }

    join(stepDef) {
      const prevStart = this._lastAppendStart !== undefined ? this._lastAppendStart : 0;
      return this.insert(prevStart, stepDef, false);
    }

    appendInterval(sec) {
      this._lastAppendStart = this.cursor;
      this.cursor += Math.max(0, sec);
      this.totalDuration = Math.max(this.totalDuration, this.cursor);
      return this;
    }

    appendCallback(fn) {
      return this.insertCallback(this.cursor, fn);
    }

    insertCallback(at, fn) {
      this.items.push({
        start: at,
        duration: 0,
        isCallback: true,
        fn,
        done: false,
      });
      this.totalDuration = Math.max(this.totalDuration, at);
      return this;
    }

    insert(at, stepDef, advanceCursor = false) {
      const dur = Math.max(0.0001, stepDef.duration || 0.0001);
      const ease = stepDef.ease || Ease.OutQuad;
      const overshoot = stepDef.overshoot !== undefined ? stepDef.overshoot : 1.70158;
      this.items.push({
        start: at,
        duration: dur,
        ease,
        overshoot,
        onStart: stepDef.onStart || null,
        onUpdate: stepDef.onUpdate || null,
        onComplete: stepDef.onComplete || null,
        started: false,
        done: false,
      });
      if (advanceCursor) {
        this._lastAppendStart = at;
        this.cursor = at + dur;
      }
      this.totalDuration = Math.max(this.totalDuration, at + dur);
      return this;
    }

    onComplete(fn) {
      this._onComplete = fn;
      return this;
    }

    kill() {
      this.killed = true;
    }

    step(dt) {
      if (this.killed) return true;
      this.elapsed += dt;
      const t = this.elapsed;

      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (it.done || t < it.start) continue;
        if (it.isCallback) {
          it.done = true;
          if (it.fn) it.fn();
          if (this.killed) return true;
          continue;
        }
        if (!it.started) {
          it.started = true;
          if (it.onStart) it.onStart();
        }
        const raw = Math.min(1, Math.max(0, (t - it.start) / it.duration));
        const val = it.ease(raw, it.overshoot);
        if (it.onUpdate) it.onUpdate(val, raw);
        if (t >= it.start + it.duration) {
          it.done = true;
          if (it.onComplete) it.onComplete();
          if (this.killed) return true;
        }
      }

      if (t >= this.totalDuration) {
        for (let i = 0; i < this.items.length; i++) {
          const it = this.items[i];
          if (!it.done) {
            it.done = true;
            if (it.isCallback && it.fn) it.fn();
            else {
              if (!it.started && it.onStart) it.onStart();
              if (it.onUpdate) it.onUpdate(it.ease(1, it.overshoot), 1);
              if (it.onComplete) it.onComplete();
            }
          }
        }
        this.killed = true;
        if (this._onComplete) this._onComplete();
        return true;
      }
      return false;
    }
  }

  const Tween = {
    Ease,
    to(opts) {
      const item = new TweenItem(opts);
      _active.push(item);
      return item;
    },
    delayedCall(delay, fn, target = null) {
      const item = new TweenItem({
        target,
        delay: Math.max(0.0001, delay),
        duration: 0.0001,
        onComplete: fn,
      });
      _active.push(item);
      return item;
    },
    sequence(target = null) {
      return new Sequence(target);
    },
    punch(target, duration, onSample, onDone, vibrato = 4) {
      return Tween.to({
        target,
        duration,
        ease: Ease.Linear,
        onUpdate: (_, u) => {
          const decay = Math.pow(1 - u, 1.6);
          const wave = Math.sin(u * PI * vibrato) * decay;
          onSample(wave, u);
        },
        onComplete: () => {
          onSample(0, 1);
          if (onDone) onDone();
        },
      });
    },
    killTarget(target) {
      if (!target) return;
      for (let i = 0; i < _active.length; i++) {
        if (_active[i].target === target) _active[i].kill();
      }
    },
    update(dt) {
      const clamped = Math.min(0.05, Math.max(0, dt));
      for (let i = _active.length - 1; i >= 0; i--) {
        const done = _active[i].step(clamped);
        if (done) _active.splice(i, 1);
      }
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
  };

  window.Tween = Tween;
})();
