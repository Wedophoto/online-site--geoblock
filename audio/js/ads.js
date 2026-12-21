/* Рекламный блок на главной: загрузка с Google Apps Script, кэш и ротация.
   Разметка: #adsSection, #floatingBlocks, #block1…4, #hideAllAdsBtn. */
(function () {
  'use strict';

  var GAS_APP_URL =
    'https://script.google.com/macros/s/AKfycbyQBWZZRrIGT6HIy78uvYqNqqo2CDISHIqOPMPTEG1mCvH4gxEn9QJXqlYaHVAV0zBu/exec';
  var CACHE_KEY = 'wedo_ads_cache';
  var CACHE_TS_KEY = 'wedo_ads_timestamp';
  var CACHE_TTL = 3600000;
  var BLOCKS = ['block1', 'block2', 'block3', 'block4'];

  var section = document.getElementById('adsSection');
  var hideBtn = document.getElementById('hideAllAdsBtn');
  if (!section) return;

  var allAds = [];
  var currentAds = [];
  var shownHistory = [];
  var rotationTimer = null;

  function saveCache(ads) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(ads));
      localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
    } catch (e) { /* приватный режим — просто работаем без кэша */ }
  }

  function loadCache() {
    try {
      var ts = parseInt(localStorage.getItem(CACHE_TS_KEY) || '0', 10);
      if (!ts || Date.now() - ts > CACHE_TTL) return null;
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var ads = JSON.parse(raw);
      return Array.isArray(ads) && ads.length ? ads : null;
    } catch (e) { return null; }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stopVideos() {
    var videos = section.querySelectorAll('video');
    Array.prototype.forEach.call(videos, function (v) {
      try { v.pause(); v.currentTime = 0; } catch (e) { }
    });
  }

  function render() {
    var any = false;
    BLOCKS.forEach(function (id, i) {
      var box = document.getElementById(id);
      if (!box) return;
      var ad = currentAds[i];
      if (!ad || (!ad.imageUrl && !ad.videoUrl)) {
        box.innerHTML = '';
        box.classList.add('is-empty');
        return;
      }
      any = true;
      box.classList.remove('is-empty');
      var isVideo = ad.mediaType === 'video' && ad.videoUrl;
      var url = isVideo ? ad.videoUrl : ad.imageUrl;
      var media = isVideo
        ? '<video muted autoplay loop playsinline preload="metadata"><source src="' + esc(url) + '" type="video/mp4"></video>'
        : '<img src="' + esc(url) + '" alt="Реклама" loading="lazy">';
      box.innerHTML = ad.linkUrl
        ? '<a href="' + esc(ad.linkUrl) + '" target="_blank" rel="noopener noreferrer">' + media + '</a>'
        : media;
      if (isVideo) {
        setTimeout(function () {
          var v = box.querySelector('video');
          if (v) { v.muted = true; v.play().catch(function () { }); }
        }, 60);
      }
    });
    section.classList.toggle('is-empty', !any);
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function rotate() {
    var pool = allAds.filter(function (ad) { return shownHistory.indexOf(ad.id) === -1; });
    if (pool.length < 4) {
      shownHistory = [];
      pool = allAds.slice();
    }
    var picked = shuffle(pool).slice(0, 4);
    picked.forEach(function (ad) { shownHistory.push(ad.id); });
    if (shownHistory.length > 12) shownHistory = shownHistory.slice(-12);
    currentAds = picked;
    while (currentAds.length < 4) currentAds.push(null);

    BLOCKS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.add('fade-out');
    });
    setTimeout(function () {
      stopVideos();
      render();
      BLOCKS.forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.classList.remove('fade-out');
      });
    }, 280);
  }

  function start(ads) {
    allAds = ads;
    if (rotationTimer) clearInterval(rotationTimer);
    if (allAds.length < 4) {
      currentAds = allAds.slice();
      render();
      return;
    }
    rotate();
    rotationTimer = setInterval(rotate, 10000);
  }

  function load() {
    var cached = loadCache();
    if (cached) start(cached);

    fetch(GAS_APP_URL + '?action=getAds&t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var fresh = Array.isArray(data) ? data : [];
        if (!fresh.length) { if (!cached) section.classList.add('is-empty'); return; }
        var a = allAds.map(function (x) { return x.id; }).join(',');
        var b = fresh.map(function (x) { return x.id; }).join(',');
        if (a !== b) {
          saveCache(fresh);
          start(fresh);
        } else if (cached) {
          saveCache(fresh);
        }
      })
      .catch(function () {
        if (!cached) section.classList.add('is-empty');
      });
  }

  if (hideBtn) {
    hideBtn.addEventListener('click', function () {
      section.classList.add('ads-hidden');
      if (rotationTimer) clearInterval(rotationTimer);
      stopVideos();
    });
  }

  load();
})();
