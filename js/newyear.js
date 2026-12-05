/* ============================================================
   NEW YEAR DECORATION — Каталог WEDO
   Снегопад на canvas + гирлянда фонариков + ёлочный шар у логотипа
   + праздничный бейдж с обратным отсчётом (на главной) + звезда
   на карточке «Новогодние». Уважает prefers-reduced-motion.
   Самостоятельно определяет путь к корню сайта (для подстраниц).
   ============================================================ */
(function () {
  "use strict";

  var REDUCED = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- путь к корню сайта относительно текущего документа ---------- */
  function rootPath() {
    var p = location.pathname.replace(/\\/g, "/");
    // убираем имя файла
    var slash = p.lastIndexOf("/");
    if (slash >= 0) p = p.substring(0, slash + 1); // с завершающим /
    else p = "/";
    // страницы в teams/, blog/, contacts/, privacy/, disclaimer/, assistant/ и т.п.
    var parts = p.split("/").filter(Boolean);
    if (parts.length && /^[a-z]/i.test(parts[parts.length - 1])) {
      // если последний сегмент — каталог (а не точка), поднимаемся на уровень
      // определяем по наличию файла в пути: если путь заканчивается на /<dir>/
      // и это известный подкаталог — поднимаемся
    }
    // Простой эвристический способ: подсчитать «глубину» по числу сегментов
    // после корня. Корневые файлы (index.html, tests.htm …) => parts пусто => "../"
    // Файлы в teams/*.htm, blog/*.html, contacts/index.html => parts = ["dir"] => "../../"? нет
    // На самом деле все подстраницы лежат ровно на один уровень ниже корня
    // (teams/, blog/, contacts/, privacy/, disclaimer/), значит нужен один "../".
    // Если документ в корне — parts пуст => "" (без подъёма).
    if (parts.length > 0) return "../";
    return "";
  }

  function tag(name, attrs, children) {
    var el = document.createElement(name);
    if (attrs) for (var k in attrs) {
      if (k === "class") el.className = attrs[k];
      else if (k === "style") el.setAttribute("style", attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    if (children) children.forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  /* ============================================================
     СНЕГОПАД на canvas
     ============================================================ */
  function initSnow() {
    if (REDUCED) return;
    var canvas = document.getElementById("nySnow");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    var W = 0, H = 0, flakes = [], raf = null, running = true;

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.floor(W * DPR);
      canvas.height = Math.floor(H * DPR);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      build();
    }

    function build() {
      var small = W < 640;
      var target = small ? 26 : Math.min(80, Math.floor(W / 16));
      flakes = [];
      for (var i = 0; i < target; i++) flakes.push(makeFlake(true));
    }

    function makeFlake(spread) {
      // три «слоя» глубины: 0 — дальний (мелкий, тусклый), 1 — средний, 2 — ближний
      var layer = Math.random() < 0.5 ? 0 : (Math.random() < 0.7 ? 1 : 2);
      var size, alpha, speed;
      if (layer === 0) { size = 1.0 + Math.random() * 1.0; alpha = 0.30 + Math.random() * 0.20; speed = 0.25 + Math.random() * 0.25; }
      else if (layer === 1) { size = 1.6 + Math.random() * 1.4; alpha = 0.45 + Math.random() * 0.25; speed = 0.45 + Math.random() * 0.4; }
      else { size = 2.4 + Math.random() * 2.2; alpha = 0.65 + Math.random() * 0.30; speed = 0.7 + Math.random() * 0.6; }
      return {
        x: Math.random() * W,
        y: spread ? Math.random() * H : -10 - Math.random() * 40,
        r: size,
        a: alpha,
        s: speed,
        sway: 0.4 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02
      };
    }

    function drawFlake(f) {
      ctx.globalAlpha = f.a;
      // ближние снежинки — с лёгким голубоватым ореолом
      if (f.r > 2.4) {
        var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2.2);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(0.5, "rgba(223,231,247,0.55)");
        g.addColorStop(1, "rgba(223,231,247,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    var t = 0;
    function frame() {
      if (!running) return;
      t += 0.016;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.s;
        f.x += Math.sin(t * f.sway + f.phase) * 0.5;
        f.phase += f.spin;
        if (f.y - f.r > H) { var nf = makeFlake(false); flakes[i] = nf; continue; }
        if (f.x < -10) f.x = W + 10;
        else if (f.x > W + 10) f.x = -10;
        drawFlake(f);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }

    function start() { if (raf == null) { running = true; raf = requestAnimationFrame(frame); } }
    function stop()  { running = false; if (raf) { cancelAnimationFrame(raf); raf = null; } }

    resize();
    start();
    window.addEventListener("resize", function () { clearTimeout(window.__nyResize); window.__nyResize = setTimeout(resize, 180); }, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });
  }

  /* ============================================================
     ГИРЛЯНДА фонариков вдоль нижнего края шапки
     ============================================================ */
  var BULB_COLORS = [
    { c: "#fbbf24", g: "rgba(251,191,36,0.6)" },  // золото
    { c: "#ef4444", g: "rgba(239,68,68,0.55)" },  // красный
    { c: "#22c55e", g: "rgba(34,197,94,0.55)" },  // зелёный
    { c: "#22d3ee", g: "rgba(34,211,238,0.6)" },  // циан
    { c: "#8b5cf6", g: "rgba(139,92,246,0.6)" },  // фиолет
    { c: "#f472b6", g: "rgba(244,114,182,0.55)" },// розовый
    { c: "#ffffff", g: "rgba(255,255,255,0.6)" }  // белый
  ];

  function injectGarland(topbar) {
    if (!topbar) return;
    if (topbar.querySelector(".ny-garland")) return;
    var count = Math.max(12, Math.min(34, Math.floor(window.innerWidth / 42)));
    var g = tag("div", { class: "ny-garland", "aria-hidden": "true" });
    for (var i = 0; i < count; i++) {
      var col = BULB_COLORS[i % BULB_COLORS.length];
      var b = tag("span", { class: "ny-bulb", style: "--c:" + col.c + ";--g:" + col.g });
      b.style.animationDelay = (i * 0.13 % 1.7).toFixed(2) + "s";
      g.appendChild(b);
    }
    topbar.appendChild(g);
  }

  /* ============================================================
     ЁЛОЧНЫЙ ШАР у логотипа
     ============================================================ */
  function injectBauble(topbar) {
    if (!topbar) return;
    var brand = topbar.querySelector(".brand");
    if (!brand || brand.querySelector(".ny-bauble")) return;
    // цвет шара подбираем по странице: на «Новогодние» — золото, иначе циан
    var here = location.pathname.toLowerCase();
    var palette = here.indexOf("novogodnie") >= 0
      ? { c: "#fbbf24", g: "rgba(251,191,36,0.6)" }
      : { c: "#22d3ee", g: "rgba(34,211,238,0.6)" };
    var b = tag("span", {
      class: "ny-bauble",
      "aria-hidden": "true",
      style: "--ny-bc:" + palette.c + ";--ny-bg:" + palette.g
    }, [
      tag("span", { class: "ny-string" }),
      tag("span", { class: "ny-cap" }),
      tag("span", { class: "ny-ball" })
    ]);
    brand.appendChild(b);
  }

  /* ============================================================
     ПРАЗДНИЧНЫЙ БЕЙДЖ с обратным отсчётом — только на главной
     ============================================================ */
  function nyYearForNow() {
    var now = new Date();
    var m = now.getMonth(); // 0..11
    if (m === 11) return now.getFullYear() + 1;   // декабрь → наступающий = след. год
    if (m === 0)  return now.getFullYear();       // январь → только что наступивший
    return now.getFullYear() + 1;                 // остальные → след. год
  }

  function nextNewYearDate() {
    var y = nyYearForNow();
    return new Date(y, 0, 1, 0, 0, 0);
  }

  function fmtCountdown(ms) {
    if (ms < 0) ms = 0;
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600);  s -= h * 3600;
    var m = Math.floor(s / 60);    s -= m * 60;
    if (d > 0) return { d: d, h: h, m: m, s: s, label: d + "д " + h + "ч " + m + "м" };
    return { d: 0, h: h, m: m, s: s, label: h + "ч " + m + "м " + s + "с" };
  }

  function injectEyebrow() {
    var hero = document.querySelector(".hero");
    if (!hero) return;
    if (hero.querySelector(".ny-eyebrow")) return;
    var year = nyYearForNow();

    var sf1 = tag("span", { class: "ny-sf", "aria-hidden": "true" });
    sf1.textContent = "❄";
    var txt = tag("span", { class: "ny-txt" });
    txt.textContent = "С Новым " + year + " годом!";
    var sf2 = tag("span", { class: "ny-sf", "aria-hidden": "true" });
    sf2.textContent = "❄";
    var count = tag("span", { class: "ny-count" });
    count.innerHTML = "до праздника <b>—</b>";

    var eb = tag("div", { class: "ny-eyebrow", role: "status", "aria-live": "polite" }, [sf1, txt, sf2, count]);
    hero.insertBefore(eb, hero.firstChild);

    function update() {
      var left = nextNewYearDate() - new Date();
      var info = fmtCountdown(left);
      count.innerHTML = "до праздника <b>" + info.label + "</b>";
    }
    update();
    setInterval(update, 1000);
  }

  /* ============================================================
     ЗВЕЗДА на карточке «Новогодние» (на главной)
     ============================================================ */
  function injectStar() {
    var cards = document.querySelectorAll('.cat-card[href$="novogodnie-16.htm"]');
    cards.forEach(function (card) {
      if (card.querySelector(".ny-star")) return;
      var star = tag("span", { class: "ny-star", "aria-hidden": "true" });
      star.textContent = "⭐";
      card.appendChild(star);
    });
  }

  /* ============================================================
     АВТО-ВКЛЮЧЕНИЕ по датам: 1 декабря — 14 января
     ?ny=1 — принудительно включить (для теста/превью),
     ?ny=0 — принудительно выключить.
     ============================================================ */
  function nySeasonActive() {
    var q = location.search || "";
    if (/[?&]ny=1\b/.test(q)) return true;
    if (/[?&]ny=0\b/.test(q)) return false;
    var now = new Date();
    var m = now.getMonth();        // 0..11
    var d = now.getDate();
    if (m === 11) return true;            // декабрь (1..31)
    if (m === 0 && d <= 14) return true;  // январь 1..14
    return false;
  }

  /* ============================================================
     МУЗЫКАЛЬНАЯ ГИРЛЯНДА ШАРОВ — Web Audio, ХРУСТАЛЬНЫЙ ПЕРЕЗВОН
     Тембр тонкостенного стекла: FM-ядро с негармоническим
     отношением + расстроенный носитель (медленное биение-«перелив»)
     + высокие негармонические парциалы + лёгкий «тинь» касания.
     Ноты — мажорная пентатоника в верхнем регистре (C6…E7).
     Стерео-панорама шара зависит от позиции: взмах мышкой
     влево-вправо рождает переливающийся арпеджио.
     ============================================================ */
  // Палитра навеяна референсом (ёлочные шары на лентах): циан, синий,
  // лайм, фиолет, голубой в полоску, красный, золото. Ноты по-прежнему
  // идут снизу вверх слева направо — удобный для арпеджио звукоряд.
  var MNOTES = [
    { f: 1046.50, c: "#22d3ee", g: "rgba(34,211,238,0.6)",  pat: "glitter" }, // C6 циан
    { f: 1174.66, c: "#3b82f6", g: "rgba(59,130,246,0.6)",  pat: "snow"    }, // D6 синий
    { f: 1318.51, c: "#84cc16", g: "rgba(132,204,22,0.6)",  pat: "solid"   }, // E6 лайм
    { f: 1567.98, c: "#a855f7", g: "rgba(168,85,247,0.6)",  pat: "solid"   }, // G6 фиолет
    { f: 1760.00, c: "#38bdf8", g: "rgba(56,189,248,0.6)",  pat: "stripe"  }, // A6 голубой
    { f: 2093.00, c: "#ef4444", g: "rgba(239,68,68,0.6)",   pat: "solid"   }, // C7 красный
    { f: 2637.02, c: "#fbbf24", g: "rgba(251,191,36,0.6)",  pat: "solid"   }  // E7 золото
  ];
  // Оттенки хвои для «бахромы» еловых лапок
  var FIR_SHADES = ["#2f8e22", "#3aa62f", "#54b83a", "#7fcf4a"];

  var audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { audioCtx = new AC(); } catch (e) { return null; }
    }
    if (audioCtx.state === "suspended" && audioCtx.resume) {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  function playNote(freq, pan) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var t0 = ctx.currentTime;
    var p = Math.max(-1, Math.min(1, pan));

    // мастер-шина: лёгкое касание → длинный хрустальный звон (~1.9 с)
    var master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(0.11, t0 + 0.004);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);

    // стерео-панорама по позиции шара
    if (ctx.createStereoPanner) {
      var panNode = ctx.createStereoPanner();
      panNode.pan.value = p * 0.85;
      master.connect(panNode);
      panNode.connect(ctx.destination);
    } else {
      master.connect(ctx.destination);
    }

    // --- ядро: FM-синтез стекла (негармоническое отношение ~1.41) ---
    // высокий индекс на старте даёт яркую «стеклянную» атаку, затем
    // затухает → остаётся чистый звон носителя.
    var modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 3.2, t0);
    modGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
    var mod = ctx.createOscillator();
    mod.type = "sine";
    mod.frequency.value = freq * 1.41;
    mod.connect(modGain);

    var carrier = ctx.createOscillator();
    carrier.type = "sine";
    carrier.frequency.value = freq;
    modGain.connect(carrier.frequency);              // частотная модуляция
    var carGain = ctx.createGain();
    carGain.gain.value = 0.8;
    carrier.connect(carGain);
    carGain.connect(master);
    carrier.start(t0); carrier.stop(t0 + 2.0);
    mod.start(t0);    mod.stop(t0 + 0.6);

    // --- расстроенный носитель: медленное биение ~4.5 Гц = «перелив»,
    // и слегка смещён по стерео в сторону, противоположную основному.
    var carrier2 = ctx.createOscillator();
    carrier2.type = "sine";
    carrier2.frequency.value = freq + 4.5;
    var carGain2 = ctx.createGain();
    carGain2.gain.setValueAtTime(0.0001, t0);
    carGain2.gain.exponentialRampToValueAtTime(0.42, t0 + 0.006);
    carGain2.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.7);
    if (ctx.createStereoPanner) {
      var pan2 = ctx.createStereoPanner();
      pan2.pan.value = Math.max(-1, Math.min(1, p - 0.22 * (p >= 0 ? 1 : -1)));
      carrier2.connect(carGain2); carGain2.connect(pan2); pan2.connect(ctx.destination);
    } else {
      carrier2.connect(carGain2); carGain2.connect(master);
    }
    carrier2.start(t0); carrier2.stop(t0 + 1.8);

    // --- высокие негармонические парциалы: хрустальный блеск ---
    [{ r: 2.76, g: 0.14 }, { r: 5.40, g: 0.05 }].forEach(function (pp) {
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * pp.r;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(pp.g, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + 1.6);
    });

    // --- «тинь» лёгкого касания стекла: короткий высокочастотный всплеск ---
    var click = ctx.createOscillator();
    click.type = "triangle";
    click.frequency.value = freq * 5.9;
    var clickG = ctx.createGain();
    clickG.gain.setValueAtTime(0.07, t0);
    clickG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    click.connect(clickG); clickG.connect(master);
    click.start(t0); click.stop(t0 + 0.06);
  }

  function buildMusicalGarland() {
    // только на страницах с .hero (главная и tests.htm)
    var host = document.querySelector(".hero");
    if (!host || host.querySelector(".ny-mgarland")) return;

    var small = window.innerWidth < 640;
    var count = small ? 5 : 7;
    var notes = MNOTES.slice(0, count);

    var g = tag("div", {
      class: "ny-mgarland",
      role: "group",
      "aria-label": "Музыкальная гирлянда: проведите курсором по шарам"
    });

    // --- еловая «бахрома» сверху: лапки разной высоты и оттенка ---
    var fir = tag("div", { class: "ny-mfir", "aria-hidden": "true" });
    var sprigs = Math.max(16, Math.min(60, Math.floor(window.innerWidth / 22)));
    for (var s = 0; s < sprigs; s++) {
      var sp = tag("span", { class: "ny-sprig" });
      sp.style.setProperty("--ny-fir", FIR_SHADES[s % FIR_SHADES.length]);
      sp.style.setProperty("--h", (14 + (s % 4) * 4) + "px"); // 14..26px
      sp.style.setProperty("--skew", (((s % 2) ? 1 : -1) * (4 + (s % 3) * 3)) + "deg");
      sp.style.animationDelay = (s * 0.07 % 1.3).toFixed(2) + "s";
      fir.appendChild(sp);
    }
    g.appendChild(fir);

    notes.forEach(function (n, i) {
      var pan = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;  // -1 (слева) .. 1 (справа)
      var wrap = tag("div", {
        class: "ny-mball-wrap",
        style: "--mc:" + n.c + ";--mg:" + n.g
      });
      // лента цвета шара
      wrap.appendChild(tag("div", { class: "ny-mribbon" }));
      // бант из той же ленты
      var bow = tag("div", { class: "ny-mbow" });
      bow.appendChild(tag("span", { "aria-hidden": "true" }));
      wrap.appendChild(bow);
      // серебряная петелька-колечко
      wrap.appendChild(tag("div", { class: "ny-mring" }));
      // рифлёный серебряный колпачок
      wrap.appendChild(tag("div", { class: "ny-mcap" }));
      // сам шар с узором
      var ball = tag("div", {
        class: "ny-mball ny-pat-" + (n.pat || "solid"),
        tabindex: "0",
        role: "button",
        "aria-label": "Сыграть ноту"
      });
      wrap.appendChild(ball);
      g.appendChild(wrap);

      var lastHit = 0;
      function strike() {
        var t = Date.now();
        if (t - lastHit < 100) return;   // кулдаун на шар — не «строчит» при дрожании
        lastHit = t;
        playNote(n.f, pan);
        ball.classList.add("ny-hit");
        wrap.classList.add("ny-swing");
        setTimeout(function () {
          ball.classList.remove("ny-hit");
          wrap.classList.remove("ny-swing");
        }, 320);
      }
      ball.addEventListener("pointerenter", strike);
      ball.addEventListener("pointerdown", strike);   // тап на тач-устройствах
      ball.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " " || e.code === "Space") {
          e.preventDefault();
          strike();
        }
      });
    });

    host.insertBefore(g, host.firstChild);

    // «разбудить» AudioContext при первом взаимодействии на странице
    var primed = false;
    function prime() {
      if (primed) return;
      primed = true;
      ensureAudio();
      document.removeEventListener("pointerdown", prime);
      document.removeEventListener("pointermove", prime);
    }
    document.addEventListener("pointerdown", prime);
    document.addEventListener("pointermove", prime, { passive: true });
  }

  /* ============================================================
     ИНИЦИАЛИЗАЦИЯ
     ============================================================ */
  function init() {
    // Авто-включение новогодней темы: 1 декабря — 14 января
    // (?ny=1 / ?ny=0 — ручное переопределение для теста)
    if (!nySeasonActive()) return;

    document.body.classList.add("ny-on");

    // На время новогодней темы прячем «WWW.ВЕДО.РФ» с главной (только
    // hero-title со ссылкой на vedo.rf). Вне сезона класс не добавляется —
    // заголовок возвращается на место. (CSS: body.ny-on .hero-title.ny-season-hidden)
    var heroLink = document.querySelector(".hero-link");
    if (heroLink) {
      var heroTitle = heroLink.closest(".hero-title");
      if (heroTitle) heroTitle.classList.add("ny-season-hidden");
    }

    // canvas для снегопада (первым делом, чтобы css z-index корректно лёг)
    if (!document.getElementById("nySnow")) {
      var c = tag("canvas", { id: "nySnow", "aria-hidden": "true" });
      document.body.appendChild(c);
    }
    initSnow();

    var topbar = document.querySelector(".topbar");
    injectGarland(topbar);
    injectBauble(topbar);
    injectEyebrow();
    injectStar();
    buildMusicalGarland();  // музыкальная гирлянда (все экраны)
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
