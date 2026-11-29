"""Пересобрать js/media.js по реальному содержимому папки soft/.

    python tools/scan_media.py

- soft:  первый *.apk → Android, первый *.exe/*.msi → Windows;
- music: НЕ сканируется — плейлист «Робомузыки» живёт в облаке
  (Google Диск, папка audio, ссылки уже прописаны в js/media.js) и
  перезаписывается из локальной папки music/ только если в текущем
  файле нет облачных ссылок (обратная совместимость).

Если папки soft/ нет — часть soft остаётся прежней (скрипт сообщает об этом).
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOFT = os.path.join(ROOT, "soft")
MUSIC = os.path.join(ROOT, "music")
OUT = os.path.join(ROOT, "js", "media.js")

SOUND_EXT = (".mp3", ".m4a", ".ogg", ".wav")
CLOUD_MARKER = "drive.usercontent.google.com/uc?export=download"


def read_existing():
    text = ""
    path = OUT
    if os.path.exists(path):
        text = open(path, encoding="utf-8").read()
    return text


def scene_soft():
    if not os.path.isdir(SOFT):
        return None
    files = [f for f in os.listdir(SOFT) if os.path.isfile(os.path.join(SOFT, f))]
    android = next((f for f in files if f.lower().endswith(".apk") or "android" in f.lower()), None)
    windows = next((f for f in files if f.lower().endswith((".exe", ".msi")) or "win" in f.lower()), None)
    if not android and not windows:
        return None
    out = {}
    for key, name, label, meta in (("android", android, "Android", "APK · планшет или телефон"),
                                   ("windows", windows, "Windows", "EXE · установщик для компьютера")):
        if not name:
            continue
        size = os.path.getsize(os.path.join(SOFT, name))
        out[key] = {
            "file": "soft/" + name,
            "label": label,
            "meta": meta,
            "size": "%.1f МБ" % (size / 1048576) if size > 1048576 else "%d КБ" % max(1, size // 1024),
        }
    return out or None


def clean_title(stem):
    t = re.sub(r"^\s*\d{1,3}\s*[-._)]\s*", "", stem)
    return t.strip() or stem


def scan_music(old_order=None):
    if not os.path.isdir(MUSIC):
        return None
    files = [f for f in os.listdir(MUSIC) if f.lower().endswith(SOUND_EXT)]
    if not files:
        return None
    order = {name: i for i, name in enumerate(old_order or [])}
    files.sort(key=lambda f: (order.get(f, 10 ** 6), f.lower()))
    return [{"title": clean_title(os.path.splitext(f)[0]), "artist": "Mai", "file": "music/" + f}
            for f in files]


def existing_song_order(text):
    return re.findall(r'"file":\s*"music/([^"]+)"', text) or re.findall(
        r'file:\s*"music/([^"]+)"', text)


def js_value(obj, indent=2):
    pad = " " * indent
    if isinstance(obj, dict):
        inner = ",\n".join('%s  "%s": %s' % (pad, k, js_value(v, indent + 2)) for k, v in obj.items())
        return "{\n%s\n%s}" % (inner, pad)
    if isinstance(obj, list):
        inner = ",\n".join("%s  %s" % (pad, js_value(v, indent + 2)) for v in obj)
        return "[\n%s\n%s]" % (inner, pad)
    return '"%s"' % str(obj).replace("\\", "\\\\").replace('"', '\\"')


def main():
    old = read_existing()
    soft = scene_soft()
    # Облачный плейлист (Google Диск) не перезаписываем локальной папкой music/.
    use_cloud_playlist = bool(old) and CLOUD_MARKER in old
    songs = None if use_cloud_playlist else scan_music(existing_song_order(old))

    if soft is None:
        m = re.search(r"window\.WEDO_SOFT = \{.*?\n\s*};", old, re.S)
        soft_js = m.group(0) if m else "window.WEDO_SOFT = {};"
        print("soft/: папка пуста или не найдена — оставляю прежние пути")
    else:
        soft_js = "window.WEDO_SOFT = " + js_value(soft) + ";"
        print("soft/: android =", soft.get("android", {}).get("file"), "| windows =", soft.get("windows", {}).get("file"))

    if songs is None:
        m = re.search(r"window\.WEDO_SONGS = \[.*?\n\s*];", old, re.S)
        songs_js = m.group(0) if m else "window.WEDO_SONGS = [];"
        if use_cloud_playlist:
            print("music/: облачный плейлист (Google Диск) — оставляю без изменений")
        else:
            print("music/: папка пуста или не найдена — оставляю прежний плейлист")
    else:
        songs_js = "window.WEDO_SONGS = " + js_value(songs) + ";"
        print("music/: треков", len(songs))

    text = (
        "/* Данные о вложениях сайта: установщики приложения и плейлист «Робомузыки».\n"
        "   Плейлист — облачный (Google Диск, папка audio); не перезаписывать из music/. */\n\n"
        + soft_js + "\n\n" + songs_js + "\n"
    )
    open(OUT, "w", encoding="utf-8", newline="\n").write(text)
    print("записан", OUT)


if __name__ == "__main__":
    main()