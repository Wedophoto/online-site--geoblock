// Ввод: клавиатура + свайпы на сенсорных экранах
export class Input {
  constructor(handlers) {
    this.h = handlers;
    this._touch = null;
    this._keys = new Set();
    this.enabled = false;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.code;
      if (!this.enabled) {
        if (k === 'Space' || k === 'Enter' || k === 'KeyP') { if (this.h.any) this.h.any(k); }
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyP'].includes(k)) e.preventDefault();
      switch (k) {
        case 'ArrowLeft': case 'KeyA': this.h.left && this.h.left(); break;
        case 'ArrowRight': case 'KeyD': this.h.right && this.h.right(); break;
        case 'ArrowUp': case 'KeyW': case 'Space': this.h.jump && this.h.jump(); break;
        case 'ArrowDown': case 'KeyS': this.h.slide && this.h.slide(); break;
        case 'KeyP': case 'Escape': this.h.pause && this.h.pause(); break;
      }
    });

    const el = document.getElementById('game-wrap');
    const opt = { passive: false };
    el.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      const t = e.changedTouches[0];
      this._touch = { x: t.clientX, y: t.clientY, id: t.identifier, t: performance.now() };
    }, opt);
    el.addEventListener('touchmove', (e) => { if (this.enabled) e.preventDefault(); }, opt);
    el.addEventListener('touchend', (e) => {
      if (!this.enabled || !this._touch) return;
      const t = e.changedTouches[0];
      if (t.identifier !== this._touch.id) return;
      this._swipe(t.clientX - this._touch.x, t.clientY - this._touch.y);
      this._touch = null;
    }, opt);
    el.addEventListener('touchcancel', () => { this._touch = null; }, opt);
  }
  _swipe(dx, dy) {
    const TH = 26;
    if (Math.abs(dx) < TH && Math.abs(dy) < TH) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx > 0) this.h.right && this.h.right(); else this.h.left && this.h.left();
    } else {
      if (dy < 0) this.h.jump && this.h.jump(); else this.h.slide && this.h.slide();
    }
  }
}
