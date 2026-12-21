/* Плеер «Робомузыка»: треки из js/media.js (облако Google Диск, папка audio). */
(function () {
  'use strict';

  var songs = window.WEDO_SONGS || [];
  var audio = document.getElementById('audio');
  var player = document.getElementById('player');
  var list = document.getElementById('playlist');
  var countEl = document.getElementById('listCount');
  var note = document.getElementById('note');
  var nowTitle = document.getElementById('nowTitle');
  var nowArtist = document.getElementById('nowArtist');
  var seek = document.getElementById('seek');
  var curTime = document.getElementById('curTime');
  var durTime = document.getElementById('durTime');
  var playBtn = document.getElementById('playBtn');
  var iconPlay = document.getElementById('iconPlay');
  var iconPause = document.getElementById('iconPause');
  var prevBtn = document.getElementById('prevBtn');
  var nextBtn = document.getElementById('nextBtn');
  var volume = document.getElementById('volume');

  if (!audio || !list || !songs.length) return;

  var index = -1;
  var rows = [];
  var retryAlternate = false;

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    sec = Math.round(sec);
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* На всякий случай приводим любую ссылку Диска к прямому CDN-варианту:
   drive.google.com/uc при кросс-сайтовом аудио отдаёт 403 (ESF-шлюз режет
   медиа с чужим реферером), drive.usercontent.google.com отдаёт файл напрямую. */
  function cdnify(file) {
    var m = String(file).match(/id=([A-Za-z0-9_-]+)/);
    if (!m) return file;
    return 'https://drive.usercontent.google.com/uc?export=download&confirm=t&id=' + m[1];
  }

  function src(i) {
    return encodeURI(cdnify(songs[i].file));
  }

  /* Шаговые варианты ссылки на файл Google Диска:
   0 — прямой CDN drive.usercontent.google.com (drive.google.com/uc для кросс-сайтового
       аудио отдаёт 403 по политике ESF, CDN — отдаёт аудио как есть),
   1 — шлюз drive.google.com/uc с confirm=t,
   2 — тот же шлюз с export=view (inline-disposition). */
  function driveSteps(file) {
    var m = String(file).match(/id=([A-Za-z0-9_-]+)/);
    if (!m) return [file];
    var id = m[1];
    return [
      'https://drive.usercontent.google.com/uc?export=download&confirm=t&id=' + id,
      'https://drive.google.com/uc?export=download&confirm=t&id=' + id,
      'https://drive.google.com/uc?export=view&id=' + id
    ];
  }

  function buildList() {
    songs.forEach(function (song, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'song';
      b.innerHTML =
        '<span class="song-num">' + (i + 1) + '</span>' +
        '<span class="song-title"></span>' +
        '<span class="song-dur">—:—</span>' +
        '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
      b.querySelector('.song-title').textContent = song.title;
      b.addEventListener('click', function () {
        if (index === i) { toggle(); } else { select(i, true); }
      });
      li.appendChild(b);
      list.appendChild(li);
      rows.push(b);
    });
    if (countEl) countEl.textContent = songs.length + ' треков';
  }

  function mark(i) {
    rows.forEach(function (r, n) {
      r.classList.toggle('on', n === i);
      r.setAttribute('aria-current', n === i ? 'true' : 'false');
    });
    if (songs[i]) {
      nowTitle.textContent = songs[i].title;
      nowArtist.textContent = songs[i].artist || '';
      document.title = songs[i].title + ' — Робомузыка';
    }
  }

  function setPlaying(on) {
    player.classList.toggle('playing', on);
    iconPlay.hidden = on;
    iconPause.hidden = !on;
    playBtn.setAttribute('aria-label', on ? 'Пауза' : 'Играть');
  }

  function select(i, autoplay) {
    index = (i + songs.length) % songs.length;
    retryAlternate = false;
    audio._driveSteps = driveSteps(songs[i].file);
    audio._driveIdx = 0;
    audio.src = src(index);
    mark(index);
    setPlaying(false);
    seek.value = 0;
    curTime.textContent = '0:00';
    durTime.textContent = '0:00';
    if (note) { note.textContent = 'Треки загружаются из папки music рядом с сайтом.'; note.classList.remove('error'); }
    if (autoplay) play();
  }

  function play() {
    if (index < 0) { select(0, true); return; }
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function () {
        setPlaying(false);
        if (note) {
          note.textContent = 'Не удалось начать трек — проверьте, что файлы доступны по ссылке на Google Диске (папка «audio»).';
          note.classList.add('error');
        }
      });
    }
  }

  function pause() { audio.pause(); }

  function toggle() { if (audio.paused) play(); else pause(); }

  playBtn.addEventListener('click', toggle);
  prevBtn.addEventListener('click', function () { select(index <= 0 ? songs.length - 1 : index - 1, true); });
  nextBtn.addEventListener('click', function () { select(index + 1, true); });

  audio.addEventListener('play', function () { setPlaying(true); });
  audio.addEventListener('pause', function () { setPlaying(false); });
  audio.addEventListener('ended', function () { select(index + 1, true); });

  audio.addEventListener('loadedmetadata', function () {
    durTime.textContent = fmt(audio.duration);
    var row = rows[index];
    if (row) row.querySelector('.song-dur').textContent = fmt(audio.duration);
  });

  audio.addEventListener('timeupdate', function () {
    if (!audio.duration) return;
    seek.value = Math.round(audio.currentTime / audio.duration * 1000);
    curTime.textContent = fmt(audio.currentTime);
  });

  audio.addEventListener('error', function () {
    if (index < 0) return;
    var steps = audio._driveSteps || [];
    var stepIdx = audio._driveIdx || 0;
    if (stepIdx < steps.length) {
      audio._driveIdx = stepIdx + 1;
      audio.src = encodeURI(steps[stepIdx]);
      audio.load();
      audio.play().catch(function () {});
      return;
    }
    if (note) {
      note.textContent = 'Не удалось открыть трек из Google Диска: ' + songs[index].file +
        ' — проверьте, что файл доступен по ссылке (папка «audio» расшарена «Всем, у кого есть ссылка»).';
      note.classList.add('error');
    }
    setPlaying(false);
  });

  seek.addEventListener('input', function () {
    if (!audio.duration) return;
    audio.currentTime = seek.value / 1000 * audio.duration;
  });

  try {
    var saved = parseFloat(localStorage.getItem('wedo-volume'));
    if (saved >= 0 && saved <= 1) volume.value = saved;
  } catch (e) { /* file:// может запрещать localStorage */ }
  audio.volume = parseFloat(volume.value);
  volume.addEventListener('input', function () {
    audio.volume = parseFloat(volume.value);
    try { localStorage.setItem('wedo-volume', String(audio.volume)); } catch (e) {}
  });

  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); audio.currentTime = Math.max(0, audio.currentTime - 5); }
  });

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('nexttrack', function () { select(index + 1, true); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { select(index - 1, true); });
    } catch (e) {}
  }

  buildList();
  mark(-1);
  nowTitle.textContent = 'Выберите трек';
})();
