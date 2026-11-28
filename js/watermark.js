/* Защита изображений: при попытке сохранить картинку или страницу инструкции
   отдаём копию с водяным знаком «Скачано с www.ведо.рф».
   Если браузер запрещает обработку локальных файлов (file://), открываем
   версию для печати с водяным знаком — её можно сохранить в PDF. */
(function () {
  'use strict';

  var TEXT = 'Скачано с www.ведо.рф';
  var menu = null;

  function injectStyle() {
    if (document.getElementById('wm-style')) return;
    var st = document.createElement('style');
    st.id = 'wm-style';
    st.textContent =
      'img{-webkit-touch-callout:none;}' +
      '.wm-menu{position:fixed;z-index:2147483000;min-width:230px;padding:6px;' +
      'background:#131a2e;border:1px solid rgba(255,255,255,.16);border-radius:12px;' +
      'box-shadow:0 24px 60px -18px rgba(0,0,0,.85);font-family:"Onest","Segoe UI",sans-serif;}' +
      '.wm-menu[hidden]{display:none;}' +
      '.wm-menu button{display:flex;align-items:center;gap:9px;width:100%;padding:10px 12px;' +
      'border:0;border-radius:9px;background:transparent;color:#e9edf8;font:inherit;font-size:13.5px;' +
      'font-weight:600;text-align:left;cursor:pointer;}' +
      '.wm-menu button:hover{background:rgba(139,92,246,.22);}' +
      '.wm-menu .wm-ico{width:20px;text-align:center;color:#22d3ee;}' +
      '.wm-menu .wm-cancel{color:#98a4bd;font-weight:500;}' +
      '.wm-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483001;' +
      'padding:11px 18px;border-radius:999px;background:rgba(10,15,28,.96);color:#e9edf8;' +
      'border:1px solid rgba(255,255,255,.16);font:600 13px "Onest","Segoe UI",sans-serif;' +
      'box-shadow:0 18px 40px -18px #000;}';
    document.head.appendChild(st);
  }

  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'wm-toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  /* ---------- наложение водяного знака на canvas ---------- */
  function drawWatermark(img) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    var fs = Math.max(16, Math.round(w / 26));
    ctx.font = '700 ' + fs + 'px Arial, "Segoe UI", sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    var tw = ctx.measureText(TEXT).width;
    var stepX = tw * 1.55;
    var stepY = fs * 3.2;
    var R = Math.ceil(Math.sqrt(w * w + h * h) / 2) + stepY;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 7);
    var row = 0;
    for (var y = -R; y <= R; y += stepY, row++) {
      var off = (row % 2) ? stepX / 2 : 0;
      for (var x = -R; x <= R; x += stepX) {
        ctx.fillText(TEXT, x + off, y);
      }
    }
    ctx.restore();
    return c;
  }

  function fileName(img) {
    var src = img.currentSrc || img.getAttribute('src') || 'stranica';
    var base = src.split('/').pop().split('?')[0].replace(/\.(webp|jpe?g|png|gif|avif)$/i, '');
    if (!base || base === 'stranica') base = (document.title || 'instrukciya').replace(/[^\wа-яА-ЯёЁ-]+/g, '-').slice(0, 60);
    return base + '-vedo.jpg';
  }

  function printVersion(img) {
    var src = img.currentSrc || img.src;
    var w = window.open('', '_blank');
    if (!w) { toast('Разрешите всплывающие окна, чтобы скачать с водяным знаком'); return; }
    var title = document.title || 'Инструкция';
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='460' height='230'>" +
      "<text x='12' y='120' font-family='Arial' font-size='24' font-weight='bold' " +
      "fill='rgba(0,0,0,0.55)' transform='rotate(-26 230 115)'>" + TEXT + "</text></svg>";
    var bg = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
    var html = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' + title +
      '</title><style>@page{margin:0}body{margin:0;background:#fff}img{-webkit-user-drag:none}' +
      '.pg{position:relative;display:inline-block;max-width:100%}' +
      '.pg img{display:block;max-width:100%;height:auto}' +
      '.pg::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;' +
      'background-image:' + bg + ';background-size:460px 230px;pointer-events:none}' +
      '.no-print{font:14px Arial;padding:10px;color:#444}</style></head><body>' +
      '<div class="no-print">Файл с водяным знаком. В окне печати выберите «Сохранить как PDF».</div>' +
      '<div class="pg"><img src="' + src + '" alt="" draggable="false"></div>' +
      '<script>document.addEventListener("contextmenu",function(e){if(e.target.tagName==="IMG")e.preventDefault()});window.addEventListener("load",function(){setTimeout(function(){window.print()},350)});<\/script>' +
      '</body></html>';
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  function downloadImage(img) {
    if (!img) return;
    var canvas;
    try {
      canvas = drawWatermark(img);
    } catch (e) {
      printVersion(img);
      return;
    }
    var name = fileName(img);
    try {
      canvas.toBlob(function (blob) {
        if (!blob) { printVersion(img); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
        toast('Скачивается копия с водяным знаком');
      }, 'image/jpeg', 0.92);
    } catch (e) {
      printVersion(img);
    }
  }

  /* ---------- контекстное меню ---------- */
  function buildMenu() {
    menu = document.createElement('div');
    menu.className = 'wm-menu';
    menu.hidden = true;
    menu.innerHTML =
      '<button type="button" class="wm-dl"><span class="wm-ico">⬇</span>Скачать с водяным знаком</button>' +
      '<button type="button" class="wm-cancel"><span class="wm-ico">✕</span>Отмена</button>';
    document.body.appendChild(menu);

    menu.querySelector('.wm-dl').addEventListener('click', function () {
      var img = menu._img;
      hideMenu();
      downloadImage(img);
    });
    menu.querySelector('.wm-cancel').addEventListener('click', hideMenu);
  }

  function hideMenu() {
    if (menu) { menu.hidden = true; menu._img = null; }
  }

  function showMenu(x, y, img) {
    if (!menu) buildMenu();
    menu._img = img;
    menu.hidden = false;
    var r = menu.getBoundingClientRect();
    var left = Math.min(x, window.innerWidth - r.width - 8);
    var top = Math.min(y, window.innerHeight - r.height - 8);
    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = Math.max(8, top) + 'px';
  }

  function imageFrom(target) {
    if (!target || !target.closest) return null;
    var img = target.closest('img');
    if (img) return img;
    var vp = target.closest('.rd-viewport');
    if (vp) return vp.querySelector('img');
    return null;
  }

  injectStyle();

  document.addEventListener('contextmenu', function (e) {
    var img = imageFrom(e.target);
    if (!img) return;
    e.preventDefault();
    showMenu(e.clientX, e.clientY, img);
  }, false);

  document.addEventListener('dragstart', function (e) {
    if (imageFrom(e.target)) e.preventDefault();
  }, false);

  document.addEventListener('mousedown', function (e) {
    if (!menu || menu.hidden) return;
    if (!menu.contains(e.target)) hideMenu();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') hideMenu();
  });

  window.addEventListener('scroll', hideMenu, true);
  window.addEventListener('resize', hideMenu);

  window.WedoWM = {
    download: downloadImage,
    print: printVersion,
    showMenu: showMenu
  };
})();
