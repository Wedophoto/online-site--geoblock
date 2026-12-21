/* Окно выбора платформы для кнопки «Приложение Wedo».
   Ссылки берутся из js/media.js (window.WEDO_SOFT). */
(function () {
  'use strict';

  var modal = document.getElementById('appModal');
  var btn = document.getElementById('appBtn');
  if (!modal || !btn) return;

  var card = modal.querySelector('.app-card');
  var opts = {
    android: modal.querySelector('[data-app="android"]'),
    windows: modal.querySelector('[data-app="windows"]')
  };
  var soft = window.WEDO_SOFT || {};
  var lastFocus = null;

  Object.keys(opts).forEach(function (key) {
    var el = opts[key];
    var info = soft[key];
    if (!el) return;
    if (!info || !info.file) {
      el.setAttribute('href', '#');
      el.setAttribute('aria-disabled', 'true');
      return;
    }
    el.setAttribute('href', encodeURI(info.file));
    if (/^https?:/i.test(info.file)) {
      /* онлайн-версия: установщики лежат на Google Drive */
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener');
      el.removeAttribute('download');
    } else {
      el.setAttribute('download', info.file.split('/').pop());
    }
    var meta = el.querySelector('.app-opt-meta');
    if (meta && info.meta) meta.textContent = info.meta;
    var size = el.querySelector('.app-opt-size');
    if (size) size.textContent = info.size || '';
  });

  function open() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    var first = modal.querySelector('.app-opt');
    if (first && first.focus) first.focus();
  }

  function close() {
    modal.hidden = true;
    document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  btn.addEventListener('click', function (e) {
    e.preventDefault();
    open();
  });

  modal.addEventListener('click', function (e) {
    if (e.target === modal || e.target.classList.contains('app-modal-back') ||
        e.target.classList.contains('app-x')) {
      close();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) close();
    if (e.key === 'Tab' && !modal.hidden && card) {
      var items = card.querySelectorAll('a[href], button');
      var list = Array.prototype.filter.call(items, function (n) { return !n.disabled; });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* закрыть, если пользователь перешёл по ссылке-скачиванию */
  Object.keys(opts).forEach(function (key) {
    if (opts[key]) opts[key].addEventListener('click', function () {
      setTimeout(close, 400);
    });
  });
})();
