// Движок рендера: Three.js, свет, качество, камера
import * as THREE from '../lib/three.module.js';
import { RoomEnvironment } from '../lib/environments/RoomEnvironment.js';

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfe8ff, 60, 210);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 520);
    this.camera.position.set(0, 5, -9);

    // Окружение для «пластиковых» отражений
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envSc = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(envSc, 0.04).texture;
    envSc.dispose();
    pmrem.dispose();

    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x7f8f66, 0.85);
    this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.18);
    this.scene.add(this.amb);
    this.sun = new THREE.DirectionalLight(0xfff3d9, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.near = 10; sc.far = 130; sc.left = -30; sc.right = 30; sc.top = 40; sc.bottom = -30;
    this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);
    this.quality = this.isMobile ? 1 : 2; // 0 низкое, 1 среднее, 2 высокое
    this._applyQuality();

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this._fpsAcc = 0; this._fpsN = 0; this._fpsTimer = 0;
  }
  _applyQuality() {
    const dpr = window.devicePixelRatio || 1;
    // на телефонах держим разумный потолок пикселей ради стабильных FPS
    const cap = this.isMobile ? (this.quality === 2 ? 1.7 : this.quality === 1 ? 1.5 : 1) : (this.quality === 2 ? 2 : this.quality === 1 ? 1.6 : 1);
    this.renderer.setPixelRatio(Math.min(dpr, cap));
    this.sun.castShadow = this.quality > 0;
    this.sun.shadow.mapSize.set(this.quality === 2 ? 2048 : 1024, this.quality === 2 ? 2048 : 1024);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  // Автоматическое снижение качества при просадке FPS
  autoQuality(dt) {
    this._fpsAcc += dt; this._fpsN++; this._fpsTimer += dt;
    if (this._fpsTimer < 3) return;
    const fps = this._fpsN / this._fpsAcc;
    this._fpsAcc = 0; this._fpsN = 0; this._fpsTimer = 0;
    if (fps < 34 && this.quality > 0) { this.quality--; this._applyQuality(); }
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
