// Магазин скинов: покупка за собранные детали (валюта) и выбор активного скина.
import { store } from './storage.js';
import { SKINS, SKIN_BY_ID } from './skins.js';

const $ = (id) => document.getElementById(id);

export class Shop {
  constructor(opts) {
    this.onChange = (opts && opts.onChange) || function () {};
    this.panel = $('shop-panel');
    this.grid = $('shop-grid');
    this.coinsEl = $('shop-coins');
    this.closeBtn = $('shop-close');
    if (this.closeBtn) this.closeBtn.onclick = () => this.hide();
    if (this.panel) this.panel.addEventListener('click', (e) => { if (e.target === this.panel) this.hide(); });
  }

  show() {
    this.render();
    if (this.panel) this.panel.classList.remove('hidden');
  }
  hide() { if (this.panel) this.panel.classList.add('hidden'); }
  isOpen() { return this.panel && !this.panel.classList.contains('hidden'); }

  owns(id) { const s = SKIN_BY_ID[id]; return !!s && (s.price === 0 || store.owns(id)); }

  buy(id) {
    const s = SKIN_BY_ID[id];
    if (!s || this.owns(id)) return { ok: false, reason: 'owned' };
    if (!store.spendCoins(s.price)) return { ok: false, reason: 'coins' };
    store.ownSkin(id);
    this.render();
    this.onChange();
    return { ok: true };
  }

  select(id) {
    if (!this.owns(id)) return false;
    store.setSkin(id);
    this.render();
    this.onChange();
    return true;
  }

  render() {
    if (!this.grid) return;
    const coins = store.get().coins || 0;
    if (this.coinsEl) this.coinsEl.textContent = coins;
    const active = store.getSkin();
    this.grid.innerHTML = '';
    for (const s of SKINS) {
      const owned = this.owns(s.id);
      const isActive = active === s.id;
      const card = document.createElement('div');
      card.className = 'skin-card' + (owned ? ' owned' : ' locked') + (isActive ? ' active' : '');
      card.innerHTML = `
        <div class="sc-fig" style="--t:#${s.torso.toString(16).padStart(6, '0')};--a:#${s.acc.toString(16).padStart(6, '0')};--l:#${s.legs.toString(16).padStart(6, '0')};--h:#${s.hatC.toString(16).padStart(6, '0')}">
          <i class="sc-head"></i><i class="sc-body"></i><i class="sc-legs"></i><i class="sc-hat"></i>
        </div>
        <div class="sc-name">${s.name}</div>
        <div class="sc-tag">${s.tag || ''}</div>
        <button class="sc-btn" data-id="${s.id}">${owned ? (isActive ? 'ВЫБРАН' : 'ВЫБРАТЬ') : '🪙 ' + s.price}</button>`;
      this.grid.appendChild(card);
    }
    this.grid.querySelectorAll('.sc-btn').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        if (this.owns(id)) {
          this.select(id);
        } else {
          const res = this.buy(id);
          if (res.ok) { this.select(id); }
          else if (res.reason === 'coins' && this.coinsEl) {
            this.coinsEl.classList.remove('flash'); void this.coinsEl.offsetWidth;
            this.coinsEl.classList.add('flash');
          }
        }
      };
    });
  }
}
