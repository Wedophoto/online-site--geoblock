// Процедурный звук на WebAudio — без внешних файлов
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.sfxOn = true; this.musicOn = true;
    this.snapCount = 0;
    this.musicTimer = null;
    this.step = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxOn ? 0.85 : 0;
    this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.gain.value = this.musicOn ? 0.3 : 0;
    this.mus.connect(this.master);
    this._startMusic();
  }
  setSfx(on) { this.sfxOn = on; if (this.sfx) this.sfx.gain.value = on ? 0.85 : 0; }
  setMusic(on) { this.musicOn = on; if (this.mus) this.mus.gain.value = on ? 0.3 : 0; }
  _tone(freq, dur, type, vol, dest, when, slideTo) {
    if (!this.ctx) return;
    const t0 = when || this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.2, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(dest || this.sfx);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  _noise(dur, vol, filterFreq, when) {
    if (!this.ctx) return;
    const t0 = when || this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq || 900;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t0);
  }
  collect(n) { const p = 520 * Math.pow(1.059, Math.min(n || 0, 14)); this._tone(p, 0.09, 'square', 0.16); this._tone(p * 1.5, 0.07, 'square', 0.08); }
  gold() { this._tone(880, 0.1, 'triangle', 0.25); this._tone(1320, 0.14, 'triangle', 0.2, null, this.ctx ? this.ctx.currentTime + 0.07 : 0); }
  gear() { this._tone(340, 0.12, 'sawtooth', 0.16, null, null, 500); this._tone(680, 0.1, 'square', 0.12); }
  rare() { [660, 830, 990, 1320].forEach((f, i) => this._tone(f, 0.12, 'triangle', 0.22, null, this.ctx ? this.ctx.currentTime + i * 0.06 : 0)); }
  power() { [440, 554, 659, 880].forEach((f, i) => this._tone(f, 0.16, 'square', 0.2, null, this.ctx ? this.ctx.currentTime + i * 0.07 : 0)); }
  jump() { this._tone(300, 0.16, 'square', 0.14, null, null, 620); }
  slide() { this._noise(0.22, 0.18, 700); }
  land() { this._noise(0.07, 0.1, 500); }
  snap() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this._lastSnap && now - this._lastSnap < 0.06) return;
    this._lastSnap = now;
    this._tone(850 + Math.random() * 550, 0.05, 'square', 0.06);
  }
  whoosh() { this._noise(0.3, 0.14, 1400); }
  crash() { this._noise(0.5, 0.5, 600); this._tone(160, 0.4, 'sawtooth', 0.3, null, null, 60); }
  fall() { this._tone(700, 0.7, 'sine', 0.2, null, null, 120); }
  smash() { this._noise(0.18, 0.3, 1100); this._tone(200, 0.15, 'square', 0.2, null, null, 90); }
  record() { [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, 0.22, 'triangle', 0.26, null, this.ctx ? this.ctx.currentTime + i * 0.09 : 0)); }
  ui() { this._tone(600, 0.06, 'square', 0.12); }
  fork() { this._tone(392, 0.14, 'triangle', 0.2); this._tone(587, 0.18, 'triangle', 0.2, null, this.ctx ? this.ctx.currentTime + 0.1 : 0); }
  // Новшества Roblox-стиля
  badge() { [660, 880, 1100].forEach((f, i) => this._tone(f, 0.14, 'triangle', 0.24, null, this.ctx ? this.ctx.currentTime + i * 0.09 : 0)); }
  levelup() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, 0.17, 'square', 0.2, null, this.ctx ? this.ctx.currentTime + i * 0.08 : 0)); }
  quest() { this._tone(700, 0.1, 'triangle', 0.2); this._tone(1050, 0.14, 'triangle', 0.18, null, this.ctx ? this.ctx.currentTime + 0.08 : 0); }
  lucky() { [880, 1174, 1568, 2093].forEach((f, i) => this._tone(f, 0.1, 'triangle', 0.18, null, this.ctx ? this.ctx.currentTime + i * 0.05 : 0)); }
  // ОХОТНИК
  alarm() { // тревога появления
    [220, 220, 175].forEach((f, i) => this._tone(f, 0.26, 'sawtooth', 0.26, null, this.ctx ? this.ctx.currentTime + i * 0.24 : 0));
  }
  shoot() { // выстрел
    this._tone(980, 0.2, 'sawtooth', 0.26, null, null, 160);
    this._noise(0.1, 0.16, 2400);
  }
  charge() { // прицеливание флангового выстрела: нарастающие «пиковые» сигналы
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    [520, 660, 880].forEach((f, i) => this._tone(f, 0.09, 'square', 0.22, null, t0 + i * 0.13));
    this._tone(880, 0.22, 'sawtooth', 0.18, null, t0 + 0.42, 1500);
  }
  huntStrike() { // настигающий рывок
    [330, 262, 196, 147].forEach((f, i) => this._tone(f, 0.14, 'square', 0.24, null, this.ctx ? this.ctx.currentTime + i * 0.1 : 0));
  }
  enemyDown() { // охотник уничтожен щитом
    this._noise(0.4, 0.4, 1000);
    [523, 659, 880, 1174].forEach((f, i) => this._tone(f, 0.16, 'triangle', 0.24, null, this.ctx ? this.ctx.currentTime + i * 0.07 : 0));
  }
  catchPush() { // толчок охотника
    this._noise(0.35, 0.5, 500);
    this._tone(90, 0.35, 'sawtooth', 0.35, null, null, 45);
  }
  // Жизни
  heartLost() { this._tone(420, 0.2, 'square', 0.24, null, null, 190); }
  heal() { this._tone(523, 0.12, 'triangle', 0.22); this._tone(784, 0.16, 'triangle', 0.2, null, this.ctx ? this.ctx.currentTime + 0.09 : 0); }
  rescue() { this._tone(300, 0.2, 'sine', 0.2, null, null, 700); this._tone(880, 0.14, 'triangle', 0.18, null, this.ctx ? this.ctx.currentTime + 0.16 : 0); }
  _startMusic() {
    if (!this.ctx) return;
    const scale = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3]; // пентатоника
    const base = 220;
    const beat = 60 / 128 / 2; // 16-е доли
    let next = this.ctx.currentTime + 0.1;
    const loop = () => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.25) {
        const st = this.step % 16;
        if (st % 4 === 0) {
          const bass = [0, 0, 5, 3][Math.floor(this.step / 16) % 4];
          this._tone(base / 2 * Math.pow(2, bass / 12), beat * 3.2, 'triangle', 0.30, this.mus, next);
        }
        if (st % 2 === 0 || st === 7 || st === 13) {
          const n = scale[(this.step * 5) % scale.length];
          this._tone(base * Math.pow(2, n / 12), beat * 1.6, 'square', 0.10, this.mus, next);
        }
        if (st === 4 || st === 12) this._noiseAt(next, 0.05, 0.10, 3000);
        next += beat;
        this.step++;
      }
      this.musicTimer = setTimeout(loop, 90);
    };
    loop();
  }
  _noiseAt(when, dur, vol, freq) {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(f); f.connect(g); g.connect(this.mus);
    src.start(when);
  }
  dispose() { if (this.musicTimer) clearTimeout(this.musicTimer); if (this.ctx) this.ctx.close(); this.ctx = null; }
}
