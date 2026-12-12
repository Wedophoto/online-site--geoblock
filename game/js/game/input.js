// Ввод: клавиатура + свайпы + экранные кнопки для Android/телефонов.
// Принципы мобильного управления:
//  • свайп срабатывает МГНОВЕННО при пересечении порога (не ждём отпуская палец);
//  • палец не отрываем — после свайпа точка отсчёта перезаряжается,
//    можно сделать следующий свайп тем же касанием;
//  • экранные кнопки — крупные, с pointerdown (без задержки клика),
//    поддерживают мультитач (рулить и прыгать одновременно);
//  • никакой прокрутки/зума страницы — только игра.
export class Input {
  constructor(handlers) {
    this.h = handlers;
    this._sw = null;          // активный свайп: { id, x, y }
    this._keys = new Set();
    this.enabled = false;
    this.SWIPE_TH = 24;       // порог срабатывания свайпа, px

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
      if (this._sw === null) {
        const t = e.changedTouches[0];
        this._sw = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    }, opt);
    el.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      e.preventDefault(); // никакой прокрутки страницы
      if (!this._sw) {
        const t0 = e.changedTouches[0];
        this._sw = { id: t0.identifier, x: t0.clientX, y: t0.clientY };
        return;
      }
      for (const t of e.changedTouches) {
        if (t.identifier !== this._sw.id) continue;
        const dx = t.clientX - this._sw.x, dy = t.clientY - this._sw.y;
        if (Math.abs(dx) < this.SWIPE_TH && Math.abs(dy) < this.SWIPE_TH) continue;
        if (Math.abs(dx) > Math.abs(dy)) {
          if (dx > 0) this.h.right && this.h.right(); else this.h.left && this.h.left();
        } else {
          if (dy < 0) this.h.jump && this.h.jump(); else this.h.slide && this.h.slide();
        }
        // перезарядка: следующий свайп — тем же касанием, не отпуская палец
        this._sw.x = t.clientX;
        this._sw.y = t.clientY;
      }
    }, opt);
    el.addEventListener('touchend', (e) => {
      if (!this._sw) return;
      for (const t of e.changedTouches) {
        if (t.identifier === this._sw.id) this._sw = null;
      }
    }, opt);
    el.addEventListener('touchcancel', () => { this._sw = null; }, opt);

    // Экранные кнопки: pointerdown = мгновенный отклик; мультитач — каждая
    // кнопка независима; touchstart с preventDefault — без дублей и эмуляции click
    const btn = (id, fn) => {
      const b = document.getElementById(id);
      if (!b) return;
      const act = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.enabled) fn();
      };
      b.addEventListener('pointerdown', act, { passive: false });
      b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    btn('tc-left', () => this.h.left && this.h.left());
    btn('tc-right', () => this.h.right && this.h.right());
    btn('tc-jump', () => this.h.jump && this.h.jump());
    btn('tc-slide', () => this.h.slide && this.h.slide());

    // Двойной тап/зум страницы — под запретом
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  }
}
