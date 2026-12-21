<?php
/* Пути действий, которые публичны для cross-origin (счётчик просмотров со страниц инструкций на GitHub Pages) */
  $isPublicView = isset($_GET['action']) && in_array($_GET['action'], ['view', 'getViews'], true);
  require __DIR__ . '/../geo-block.php'; // гео-блокировка: доступ по паролю (см. ИНСТРУКЦИЯ)
  /* Два действия счётчика geo-block.php пропускает сам (и ставит маркер
     версии X-GeoBlock-Version); здесь им нужны только CORS-заголовки,
     чтобы браузер не ругался на маячки со страниц GitHub Pages. */
  if ($isPublicView) {
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST');
  }
// /api/api.php

// Подключение Parsedown (библиотека для конвертации Markdown в HTML)
// Способ 1: через Composer (раскомментировать если есть vendor)
// require __DIR__ . '/vendor/autoload.php';

// Способ 2: прямая загрузка файла Parsedown.php
// Скачайте Parsedown.php с https://github.com/erusev/parsedown/releases
// и положите в папку /api/libs/Parsedown.php
if (file_exists(__DIR__ . '/libs/Parsedown.php')) {
  require __DIR__ . '/libs/Parsedown.php';
} elseif (file_exists(__DIR__ . '/vendor/autoload.php')) {
  require __DIR__ . '/vendor/autoload.php';
}

// Настройки
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/php_errors.log');

header('Content-Type: application/json');

// Пути
$rootDir = dirname(__DIR__);
$dataFile = $rootDir . '/data/database.json';

/* ---- СЧЁТЧИК ПРОСМОТРОВ (v2, пересобран «с нуля») ----
   ХРАНИЛИЩЕ. Канонический накопитель лежит ВНЕ корня сайта
   (../wedo-views/views.json), куда заливка сайта не достаёт: полная
   заливка физически не может затереть накопленные просмотры. Если
   хостинг не даёт писать выше корня — работаем прямо с
   data/views.json. Формат файла прежний: {"views": {"slug": число}}.
   ПЕРЕНОС И САМОВОССТАНОВЛЕНИЕ. При каждом обращении счётчик читает
   ОБА файла — канонический и «заливаемую» копию data/views.json —
   и по каждому slug берёт набольшее значение (merge-max), а при
   записи сохраняет объединённое в канонический. Поэтому имеющееся
   количество просмотров переносится автоматически и не теряется,
   даже если один из файлов случайно перезаписать старой копией. */
$viewsAltDir = dirname($rootDir) . '/wedo-views';
$viewsDataFile = $rootDir . '/data/views.json';        // «заливаемая» копия (источник переноса)
$viewsWritable = is_dir($viewsAltDir) ? is_writable($viewsAltDir) : is_writable(dirname($rootDir));
if ($viewsWritable && !is_dir($viewsAltDir)) { @mkdir($viewsAltDir, 0775, true); }
if ($viewsWritable && is_dir($viewsAltDir)) {
  $viewsFile = $viewsAltDir . '/views.json';
  $viewsCooldownFile = $viewsAltDir . '/views_cooldown.json';
} else {
  $viewsFile = $viewsDataFile;
  $viewsCooldownFile = $rootDir . '/data/views_cooldown.json';
}

/* Окно дедупликации одного открытия: 15 секунд на пару «IP + slug».
   Одно открытие может прийти двумя маячками — с сайта в момент клика
   по кнопке «Инструкция» (js/instr-views.js) и с самой читалки через
   3 секунды присутствия (js/reader.js, её страницы живут на GitHub
   Pages). Оба склеиваются в один просмотр; открытие позже окна —
   честный новый счёт. */
$viewsDedupeSec = 15;
$catalogFile = $rootDir . '/data/catalog.json';       // источник карточек каталога (правит админка)
$blogDir = $rootDir . '/blog/';
$templateFile = $rootDir . '/templates/post_template.html';
$uploadDir = $rootDir . '/uploads/';

// Создаем папки
$dirs = [$blogDir, $uploadDir, dirname($dataFile)];
foreach ($dirs as $dir) {
  if (!file_exists($dir)) {
    mkdir($dir, 0777, true);
  }
}

// --- ФУНКЦИИ БАЗЫ ДАННЫХ ---

function loadDB($file)
{
  if (!file_exists($file))
    return [];
  $content = file_get_contents($file);
  $data = json_decode($content, true);
  // Единый формат: объект с ключом 'posts'
  if (isset($data['posts']) && is_array($data['posts'])) {
    return array_values($data['posts']);
  }
  // Допускается устаревший формат: сам файл — плоский массив постов
  if (is_array($data) && !isset($data['posts'])) {
    return array_values($data);
  }
  return [];
}

function saveDB($file, $data)
{
  $fp = fopen($file, 'c+');
  if (flock($fp, LOCK_EX)) {
    ftruncate($fp, 0);
    // Формируем единую структуру
    $output = ['posts' => $data];
    fwrite($fp, json_encode($output, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    flock($fp, LOCK_UN);
  }
  fclose($fp);
}

/* --- ПРОСМОТРЫ ИНСТРУКЦИЙ (серверный накопитель) --- */

function loadViews($file, $legacyFile = null)
{
  /* по каждому slug берём набольшее из двух файлов (merge-max):
     перенесённые просмотры не теряются, даже если один из файлов
     перезаписан старой копией */
  $out = [];
  foreach (array($file, $legacyFile) as $f) {
    if (!$f || !file_exists($f)) continue;
    $data = json_decode((string)@file_get_contents($f), true);
    if (!is_array($data) || !isset($data['views']) || !is_array($data['views'])) continue;
    foreach ($data['views'] as $s => $n) {
      $n = (int)$n;
      if ($n > (isset($out[$s]) ? $out[$s] : 0)) $out[$s] = $n;
    }
  }
  return $out;
}

function saveViews($file, $map)
{
  $fp = fopen($file, 'c+');
  if (flock($fp, LOCK_EX)) {
    ftruncate($fp, 0);
    fwrite($fp, json_encode(['views' => $map], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    flock($fp, LOCK_UN);
  }
  fclose($fp);
  /* зеркальная копия в data/ (если это не тот же файл): страховка на
     случай отката/потери канонического файла — merge-max при чтении
     восстановит числа из зеркала */
  global $viewsDataFile;
  if (!empty($viewsDataFile) && realpath($viewsDataFile) !== realpath($file)) {
    @file_put_contents($viewsDataFile, json_encode(['views' => $map], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);
  }
}

function viewsSlugValid($slug)
{
  return is_string($slug) && $slug !== '' && preg_match('/^[a-z0-9][a-z0-9-]{0,99}$/', $slug) === 1;
}

function viewsClientIp()
{
  /* реальный IP посетителя: за прокси хостинга REMOTE_ADDR — адрес
     самого прокси, и все посетители делили бы один ключ кулдауна */
  $xff = isset($_SERVER['HTTP_X_FORWARDED_FOR']) ? (string)$_SERVER['HTTP_X_FORWARDED_FOR'] : '';
  foreach (explode(',', $xff) as $p) {
    $p = trim($p);
    if ($p && filter_var($p, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
      return $p;
    }
  }
  return isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0';
}

function viewsCooldownKey($slug)
{
  return md5(viewsClientIp() . '|' . $slug);
}

function viewsCooldownRemaining($file, $key, $windowSec)
{
  if (!file_exists($file))
    return 0;
  $raw = file_get_contents($file);
  $data = json_decode($raw, true);
  $t = (is_array($data) && isset($data[$key])) ? (int)$data[$key] : 0;
  if ($t <= 0)
    return 0;
  return max(0, $windowSec - (time() - $t));
}

function viewsCooldownTouch($file, $key)
{
  $data = [];
  if (file_exists($file)) {
    $data = json_decode((string)@file_get_contents($file), true);
    if (!is_array($data))
      $data = [];
  }
  $now = time();
  $data[$key] = $now;
  /* файл держим маленьким: метки старше 10 минут выбрасываем */
  foreach ($data as $k => $t) {
    if (!is_int($t) || ($now - $t) > 600)
      unset($data[$k]);
  }
  @file_put_contents($file, json_encode($data), LOCK_EX);
}

/* --- АДМИНКА: авторизация (cookie-сессия, sha256 как в geo-block) --- */

$adminAuthFile = $rootDir . '/admin/.auth.json';
$adminCookie = 'adm_t';

/* База инструкций на GitHub (те же значения, что в js/instr-base.js).
   ASSETS — картинки/PDF: raw.githubusercontent отдаёт их корректно.
   PAGES  — страницы инструкций: raw HTML отдаёт как text/plain, поэтому
            для open.html/читалок нужен GitHub Pages. Пусто = локальная папка. */
if (!defined('INSTR_ASSETS_BASE'))
  define('INSTR_ASSETS_BASE', 'https://raw.githubusercontent.com/Wedophoto/online-site--geoblock/refs/heads/main/');
if (!defined('INSTR_PAGES_BASE'))
  define('INSTR_PAGES_BASE', 'https://wedophoto.github.io/online-site--geoblock/');

function admHash($login, $pass)
{
  return hash('sha256', $login . '|' . $pass);
}

function admCookieSign($login, $exp)
{
  return hash('sha256', 'adm|' . GEOBLOCK_SECRET . '|' . $login . '|' . $exp);
}

function admCookieValue($login)
{
  $exp = time() + 8 * 3600;
  return $login . ':' . $exp . ':' . admCookieSign($login, $exp);
}

function admSetCookie($name, $value, $exp)
{
  $opts = array(
    'path' => '/', 'samesite' => 'Lax',
    'secure' => geoblock_is_https(), 'httponly' => false,
  );
  if (PHP_VERSION_ID >= 70300) { $opts['expires'] = $exp; } else { $opts['expire'] = $exp; }
  setcookie($name, $value, $opts);
}

function admCheck()
{
  global $adminCookie;
  $c = isset($_COOKIE[$adminCookie]) ? (string)$_COOKIE[$adminCookie] : '';
  $parts = explode(':', $c);
  if (count($parts) !== 3)
    return '';
  list($login, $exp, $sig) = $parts;
  if ($login === '' || !is_numeric($exp) || (int)$exp < time())
    return '';
  if (hash_equals(admCookieSign($login, (int)$exp), $sig))
    return $login;
  return '';
}

function admRequire()
{
  if (admCheck() !== '') return;
  header('Content-Type: application/json');
  http_response_code(401);
  echo json_encode(['success' => false, 'message' => 'Не авторизован']);
  exit;
}

function loadAdminAuth()
{
  global $adminAuthFile;
  if (!file_exists($adminAuthFile))
    return ['login' => '', 'hash' => ''];
  $d = json_decode(file_get_contents($adminAuthFile), true);
  return is_array($d) ? $d : ['login' => '', 'hash' => ''];
}

function catalogLoad()
{
  global $catalogFile;
  if (!file_exists($catalogFile))
    return [];
  $d = json_decode(file_get_contents($catalogFile), true);
  return is_array($d) ? $d : [];
}

function catalogSave($data)
{
  global $catalogFile;
  $fp = fopen($catalogFile, 'c+');
  if (flock($fp, LOCK_EX)) {
    ftruncate($fp, 0);
    fwrite($fp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    flock($fp, LOCK_UN);
  }
  fclose($fp);
}

/* Патч карточки прямо в статической странице рубрики (teams/<x>.htm):
   заголовок | блок сложности | видео-чип в фото карточки id="m<num>". */
function patchCardArticle($html, $num, $title, $diff, $video)
{
  $start = strpos($html, 'id="m' . $num . '"');
  if ($start === false || $start < 60) return $html;
  $open = strrpos(substr($html, 0, $start), '<article');
  $close = strpos($html, '</article>', $start);
  if ($open === false || $close === false) return $html;
  $inner = substr($html, $open, $close - $open + 9);

  // название (одинарные кавычки в title как в исходной разметке)
  $tEsc = htmlspecialchars($title, ENT_QUOTES);
  $inner = preg_replace_callback(
    "/<h3 class=\"model-title\" title='[^']*'>[^<]*<\\/h3>/",
    function () use ($tEsc) { return "<h3 class=\"model-title\" title='" . $tEsc . "'>" . $tEsc . "</h3>"; },
    $inner
  );

  // блок сложности
  $diffRe = '/<div class="diff(?:-none)?"[^>]*>(?:<div class="diff-seg"[^>]*>.*?<\\/div>\\s*){0,3}<\\/div>\\s*/s';
  if ($diff === '') {
    $inner = preg_replace($diffRe, '<div class="diff-none">уровень не указан</div>', $inner, 1);
  } else {
    $cls = ['Начальный' => 'd1', 'Средний' => 'd2', 'Сложный' => 'd3'];
    $seg = function ($name, $on) { return '<div class="diff-seg' . ($on ? ' on ' . $on : '') . '" data-level="' . $name . '">' . $name . '</div>'; };
    $blk = '<div class="diff" role="img" aria-label="Сложность: ' . $diff . '">'
      . $seg('Начальный', $diff === 'Начальный' ? 'd1' : '')
      . $seg('Средний', $diff === 'Средний' ? 'd2' : '')
      . $seg('Сложный', $diff === 'Сложный' ? 'd3' : '') . '</div>';
    $inner = preg_replace($diffRe, $blk, $inner, 1);
  }

  // видео-чип
  $hasChip = strpos($inner, 'class="video-chip"') !== false;
  if ($video !== '' && preg_match('/^https?:\\/\\//', $video)) {
    $chip = '<a class="video-chip" href="' . htmlspecialchars($video, ENT_QUOTES) . '" target="_blank" rel="noopener" title="Смотреть видео" aria-label="Смотреть видео">'
      . '<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
      . '<rect x="3.1" y="7" width="12.7" height="9.9" rx="3"/><path d="M16.6 12 20.4 8.6v6.8z"/><rect x="20.9" y="8.6" width="1.1" height="6.8" rx="0.55"/></svg></a>';
    if ($hasChip) {
      $inner = preg_replace('/<a class="video-chip"[^>]*>.*?<\\/a>\\s*/s', $chip, $inner, 1);
    } else {
      $inner = preg_replace('/(<img[^>]*>)/s', '$1' . $chip, $inner, 1);
    }
  } elseif ($hasChip) {
    $inner = preg_replace('/<a class="video-chip"[^>]*>.*?<\\/a>\\s*/s', '', $inner, 1);
  }

  $inner = instrPathsInArticle($inner);
  return substr($html, 0, $open) . $inner;
}

function instrPdfHref($slug)
{
  if (INSTR_PAGES_BASE === '') return '../instructions/open.html?slug=' . $slug;
  return rtrim(INSTR_PAGES_BASE, '/') . '/instructions/open.html?slug=' . $slug;
}

/* заменить в HTML карточки пути на инструкции: картинки → INSTR_ASSETS_BASE,
   ссылки «Инструкция» → INSTR_PAGES_BASE (если задан) */
function instrPathsInArticle($inner)
{
  if (INSTR_ASSETS_BASE !== '') {
    $base = rtrim(INSTR_ASSETS_BASE, '/') . '/';
    $inner = preg_replace('/(src|data-fb)="(?:\.\.\/|\/)instructions\/images\/([^"]+)"/', '$1="' . $base . 'instructions/images/$2"', $inner);
  }
  if (INSTR_PAGES_BASE !== '') {
    $p = rtrim(INSTR_PAGES_BASE, '/');
    $inner = preg_replace_callback('/\.\.\/instructions\/open\.html\?slug=([^"&]+)/', function ($m) use ($p) {
      return $p . '/instructions/open.html?slug=' . $m[1];
    }, $inner);
  }
  return $inner;
}

function slugify($text)
{
  // Сначала заменяем кириллицу на латиницу
  $converter = array(
    'а' => 'a',
    'б' => 'b',
    'в' => 'v',
    'г' => 'g',
    'д' => 'd',
    'е' => 'e',
    'ё' => 'e',
    'ж' => 'zh',
    'з' => 'z',
    'и' => 'i',
    'й' => 'y',
    'к' => 'k',
    'л' => 'l',
    'м' => 'm',
    'н' => 'n',
    'о' => 'o',
    'п' => 'p',
    'р' => 'r',
    'с' => 's',
    'т' => 't',
    'у' => 'u',
    'ф' => 'f',
    'х' => 'h',
    'ц' => 'c',
    'ч' => 'ch',
    'ш' => 'sh',
    'щ' => 'shch',
    'ь' => '',
    'ы' => 'y',
    'ъ' => '',
    'э' => 'e',
    'ю' => 'yu',
    'я' => 'ya',

    // Заглавные буквы
    'А' => 'a',
    'Б' => 'b',
    'В' => 'v',
    'Г' => 'g',
    'Д' => 'd',
    'Е' => 'e',
    'Ё' => 'e',
    'Ж' => 'zh',
    'З' => 'z',
    'И' => 'i',
    'Й' => 'y',
    'К' => 'k',
    'Л' => 'l',
    'М' => 'm',
    'Н' => 'n',
    'О' => 'o',
    'П' => 'p',
    'Р' => 'r',
    'С' => 's',
    'Т' => 't',
    'У' => 'u',
    'Ф' => 'f',
    'Х' => 'h',
    'Ц' => 'c',
    'Ч' => 'ch',
    'Ш' => 'sh',
    'Щ' => 'shch',
    'Ь' => '',
    'Ы' => 'y',
    'Ъ' => '',
    'Э' => 'e',
    'Ю' => 'yu',
    'Я' => 'ya'
  );

  // Транслитерация
  $text = strtr($text, $converter);

  // Заменяем пробелы и другие нежелательные символы на дефисы
  $text = preg_replace('~[^\pL\d]+~u', '-', $text);

  // Удаляем дефисы в начале и конце
  $text = trim($text, '-');

  // Приводим к нижнему регистру
  $text = strtolower($text);

  // Удаляем все, что не является буквой, цифрой или дефисом
  $text = preg_replace('~[^a-z0-9-]+~', '', $text);

  return $text;
}

function generatePost($postData, $blogDir, $templateFile)
{
  // Мы получаем уже готовый HTML от marked.js или от Parsedown
  $contentHtml = $postData['content'];

  $title = htmlspecialchars($postData['title']);
  // Для описания берем текст, вырезая теги, чтобы не было крякозябр в meta description
  $description = mb_substr(strip_tags($contentHtml), 0, 150) . '...';

  $date = date('d.m.Y', strtotime($postData['created_at'] ?? 'now'));
  $tags = implode(', ', $postData['tags']);
  $imageUrl = $postData['image_url'] ?? '';
  $imageHtml = $imageUrl ? "<img src=\"{$imageUrl}\" alt=\"{$title}\" class=\"cover-image\">" : '';

  if (!file_exists($templateFile)) {
    throw new Exception("Шаблон не найден");
  }
  $template = file_get_contents($templateFile);

  $finalHtml = str_replace(
    ['{TITLE}', '{DESCRIPTION}', '{CONTENT}', '{DATE}', '{TAGS}', '{IMAGE_URL}', '{IMAGE_HTML}'],
    [$title, $description, $contentHtml, $date, $tags, $imageUrl, $imageHtml],
    $template
  );

  $slug = $postData['slug'];
  $filePath = $blogDir . $slug . '.html';

  if (file_put_contents($filePath, $finalHtml) === false) {
    throw new Exception("Ошибка записи HTML");
  }
  return $filePath;
}

// --- НОВАЯ ФУНКЦИЯ: создание страницы из Markdown ---
function createPageFromMarkdown($markdown, $title, $tags = [], $imageUrl = '', $blogDir, $templateFile, $dataFile, &$db)
{
  // Проверяем наличие библиотеки Parsedown
  if (!class_exists('Parsedown')) {
    throw new Exception("Parsedown library not found. Please install it in /api/libs/Parsedown.php or via Composer");
  }

  $parsedown = new Parsedown();
  $htmlContent = $parsedown->text($markdown);

  $slug = slugify($title);
  if (empty($slug)) {
    $slug = 'post-' . uniqid();
  }

  // Проверка уникальности slug
  $i = 1;
  $originalSlug = $slug;
  while (file_exists($blogDir . $slug . '.html')) {
    $slug = $originalSlug . '-' . $i++;
  }

  $postData = [
    'id' => uniqid(),
    'title' => $title,
    'slug' => $slug,
    'content' => $markdown, // В БД сохраняем Markdown
    'tags' => array_values($tags),
    'image_url' => $imageUrl,
    'created_at' => date('c'),
    'updated_at' => date('c')
  ];

  // Сохраняем в БД
  $db[] = $postData;
  saveDB($dataFile, $db);

  // Генерируем HTML страницу (подменяем content на HTML)
  $postForHtml = $postData;
  $postForHtml['content'] = $htmlContent;
  generatePost($postForHtml, $blogDir, $templateFile);

  return ['slug' => $slug, 'id' => $postData['id']];
}

// --- ОБРАБОТКА ЗАПРОСА ---

try {
  // 1. Сбор входящих данных
  $input = [];

  // Проверяем GET
  if (isset($_GET['action'])) {
    $input = $_GET;
  }
  // Проверяем POST
  elseif (isset($_POST['action'])) {
    $input = $_POST;
  }
  // Проверяем JSON внутри POST (FormData из админки)
  elseif (isset($_POST['json_data'])) {
    $jsonInside = json_decode($_POST['json_data'], true);
    if ($jsonInside) {
      $input = array_merge($_POST, $jsonInside);
    }
  }
  // Проверяем сырой JSON (для удаления)
  else {
    $raw = file_get_contents('php://input');
    if (!empty($raw)) {
      $decoded = json_decode($raw, true);
      if ($decoded)
        $input = $decoded;
    }
  }

  $action = $input['action'] ?? '';

  if (empty($action)) {
    throw new Exception("Action is empty");
  }

  $db = loadDB($dataFile);

  // --- GET TAGS (СТАРЫЙ) ---
  if ($action === 'getTags') {
    $allTags = [];
    foreach ($db as $post) {
      if (isset($post['tags']) && is_array($post['tags'])) {
        $allTags = array_merge($allTags, $post['tags']);
      }
    }
    // Убираем дубликаты
    $allTags = array_unique($allTags);
    echo json_encode(['tags' => array_values($allTags)]);
    exit;
  }

  // --- ПРОСМОТР ИНСТРУКЦИИ: +1 в накопитель (кулдаун по IP+slug 1 с) ---
  if ($action === 'view') {
    $slug = strtolower(isset($input['slug']) ? (string)$input['slug'] : '');
    if (!viewsSlugValid($slug)) {
      http_response_code(400);
      echo json_encode(['success' => false, 'message' => 'Bad slug']);
      exit;
    }
    $map = loadViews($viewsFile, $viewsDataFile);
    $n = isset($map[$slug]) ? (int)$map[$slug] : 0;
    $cdKey = viewsCooldownKey($slug);
    if (viewsCooldownRemaining($viewsCooldownFile, $cdKey, $viewsDedupeSec) > 0) {
      echo json_encode(['success' => true, 'slug' => $slug, 'views' => $n, 'cooldown' => true]);
      exit;
    }
    $map[$slug] = $n + 1;
    saveViews($viewsFile, $map);  // сохраняется и merge-max: перенос просмотров завершается сам
    viewsCooldownTouch($viewsCooldownFile, $cdKey);
    echo json_encode(['success' => true, 'slug' => $slug, 'views' => $n + 1]);
    exit;
  }

  // --- ПРОСМОТРЫ СПИСКОМ (для синхронизации бейджей в каталоге) ---
  if ($action === 'getViews') {
    $raw = isset($input['slugs']) ? (string)$input['slugs'] : '';
    if ($raw === '')
      $raw = isset($input['slug']) ? (string)$input['slug'] : '';
    $want = [];
    foreach (explode(',', $raw) as $s) {
      $s = strtolower(trim($s));
      if ($s !== '' && viewsSlugValid($s))
        $want[$s] = true;
    }
    $map = loadViews($viewsFile, $viewsDataFile);
    /* перенос/самовосстановление прямо при чтении: если канонический
       файл не содержит какие-то из объединённых значений (первая
       миграция или откат файла) — записываем объединённое */
    if ($viewsFile !== $viewsDataFile) {
      $cur = json_decode((string)@file_get_contents($viewsFile), true);
      $curMap = (is_array($cur) && isset($cur['views']) && is_array($cur['views'])) ? $cur['views'] : [];
      foreach ($map as $s => $n) {
        if (!isset($curMap[$s]) || (int)$curMap[$s] !== (int)$n) {
          saveViews($viewsFile, $map);
          break;
        }
      }
    }
    $out = [];
    foreach (array_keys($want) as $s)
      $out[$s] = isset($map[$s]) ? (int)$map[$s] : 0;
    echo json_encode(['success' => true, 'views' => $out]);
    exit;
  }

  // --- АДМИНКА: вход/выход (cookie-сессия) ---
  if ($action === 'login') {
    $auth = loadAdminAuth();
    $login = (string)($input['login'] ?? '');
    $pass  = (string)($input['pass'] ?? '');
    $noPass = ($auth['hash'] === '' || $auth['login'] === '');
    if ($noPass || admHash($login, $pass) !== $auth['hash']) {
      sleep(1);
      echo json_encode(['success' => false, 'message' => $noPass ? 'Пароль админки не задан на сервере (admin/.auth.json)' : 'Неверный логин или пароль']);
      exit;
    }
    admSetCookie($adminCookie, admCookieValue($auth['login']), time() + 8 * 3600);
    echo json_encode(['success' => true, 'login' => $auth['login']]);
    exit;
  }

  if ($action === 'logout') {
    admSetCookie($adminCookie, '', time() - 3600);
    echo json_encode(['success' => true]);
    exit;
  }

  // --- АДМИНКА: каталог карточек (GET) ---
  if ($action === 'getCatalog') {
    admRequire();
    echo json_encode(['success' => true, 'cards' => array_values(catalogLoad())]);
    exit;
  }

  // --- АДМИНКА: правка карточки (патчит catalog.json + search-data.js + teams/*.htm) ---
  if ($action === 'saveCard') {
    admRequire();
    $slug = strtolower((string)($input['slug'] ?? ''));
    if (!viewsSlugValid($slug)) throw new Exception('Bad slug');
    $title   = (string)($input['title'] ?? '');
    $diff    = in_array($input['difficulty'] ?? '', ['', 'Начальный', 'Средний', 'Сложный'], true) ? $input['difficulty'] : '';
    $comment = (string)($input['comment'] ?? '');
    $video   = (string)($input['video'] ?? '');
    if ($video === '#' || $video === 'none' || $video === 'null') $video = '';

    $cat = catalogLoad();
    $found = false;
    foreach ($cat as &$it) {
      if (isset($it['slug']) && $it['slug'] === $slug) {
        if ($title !== '') $it['name'] = $title;
        $it['difficulty'] = $diff;
        $it['comment'] = $comment;
        $it['video'] = $video !== '' ? $video : '#';
        $found = true;
        break;
      }
    }
    unset($it);
    if (!$found) throw new Exception('Карточка не найдена в catalog.json');
    catalogSave($cat);

    $searchFile = $rootDir . '/js/search-data.js';
    if (file_exists($searchFile)) {
      $sd = file_get_contents($searchFile);
      if (preg_match('/\{[^{}]*"s":"' . preg_quote($slug, '/') . '"[^{}]*\}/s', $sd, $m)) {
        $item = $m[0];
        $newItem = preg_replace('/"n":"[^"\\\\]*(?:\\\\.[^"\\\\]*)*"/', '"n":"' . str_replace('"', '\\"', $title) . '"', $item);
        $newItem = preg_replace('/"d":"[^"\\\\]*(?:\\\\.[^"\\\\]*)*"/', '"d":"' . $diff . '"', $newItem);
        if ($newItem !== $item) file_put_contents($searchFile, str_replace($item, $newItem, $sd));
      }
    }

    $num = '';
    foreach ($cat as $it2) { if (isset($it2['slug']) && $it2['slug'] === $slug) { $num = isset($it2['num']) ? (string)$it2['num'] : ''; break; } }
    if ($num !== '') {
      foreach (glob($rootDir . '/teams/*.htm') as $tf) {
        $html = file_get_contents($tf);
        if (strpos($html, 'id="m' . $num . '"') === false) continue;
        file_put_contents($tf, patchCardArticle($html, $num, $title, $diff, $video));
      }
    }
    echo json_encode(['success' => true, 'slug' => $slug, 'num' => $num]);
    exit;
  }

  // --- АДМИНКА: замена изображения карточки ---
  if ($action === 'uploadCardImage') {
    admRequire();
    $slug = strtolower((string)($input['slug'] ?? ''));
    $num  = (string)($input['num'] ?? '');
    $cat  = catalogLoad();
    foreach ($cat as $it) { if (isset($it['slug']) && $it['slug'] === $slug) { if ($num === '' && isset($it['num'])) $num = (string)$it['num']; break; } }
    if (!viewsSlugValid($slug) || $num === '' || !preg_match('/^\d+$/', $num)) throw new Exception('Bad slug/num');
    if (empty($_FILES['image_file']) || $_FILES['image_file']['error'] !== UPLOAD_ERR_OK) throw new Exception('Файл не получен');
    $ext = strtolower(pathinfo($_FILES['image_file']['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['webp', 'jpg', 'jpeg', 'png', 'gif'], true)) throw new Exception('Формат: webp/jpg/png');
    $dir = $rootDir . '/instructions/images/';
    if (!is_dir($dir)) { @mkdir($dir, 0777, true); }
    $base = $dir . $num;
    if (!@move_uploaded_file($_FILES['image_file']['tmp_name'], $base . '.webp')) throw new Exception('Ошибка записи файла');
    @copy($base . '.webp', $base . '.jpg');
    $imgPath = (INSTR_ASSETS_BASE !== '' ? rtrim(INSTR_ASSETS_BASE, '/') . '/' : '../') . 'instructions/images/' . $num . '.webp';
    foreach ($cat as &$it) { if (isset($it['slug']) && $it['slug'] === $slug) { $it['img'] = $imgPath; break; } }
    unset($it);
    catalogSave($cat);
    if (INSTR_ASSETS_BASE !== '') {
      $abase = rtrim(INSTR_ASSETS_BASE, '/') . '/';
      foreach (glob($rootDir . '/teams/*.htm') as $tf) {
        $html = file_get_contents($tf);
        if (strpos($html, 'id="m' . $num . '"') === false) continue;
        $html = preg_replace('/(src|data-fb)="(?:\.\.\/|\/)instructions\/images\/(\d+)\.webp"/', '$1="' . $abase . 'instructions/images/$2.webp"', $html);
        file_put_contents($tf, $html);
      }
    } else {
      foreach (glob($rootDir . '/teams/*.htm') as $tf) {
        $html = file_get_contents($tf);
        if (strpos($html, 'id="m' . $num . '"') === false) continue;
        file_put_contents($tf, preg_replace('/(instructions\/images\/)' . $num . '(\.webp)/', '$1' . $num . '$2', $html));
      }
    }
    $srcOut = $imgPath;
    echo json_encode(['success' => true, 'slug' => $slug, 'num' => $num, 'src' => $srcOut]);
    exit;
  }

  // --- НОВЫЙ API: конвертация Markdown в HTML (без сохранения) ---
  if ($action === 'markdownToHtml') {
    $markdown = $input['markdown'] ?? '';
    if (empty($markdown)) {
      throw new Exception("Markdown is required");
    }

    // Проверяем наличие библиотеки Parsedown
    if (!class_exists('Parsedown')) {
      throw new Exception("Parsedown library not found. Please install it in /api/libs/Parsedown.php or via Composer");
    }

    $parsedown = new Parsedown();
    $html = $parsedown->text($markdown);

    echo json_encode(['success' => true, 'html' => $html]);
    exit;
  }

  // --- НОВЫЙ API: создание страницы из Markdown с автоматической публикацией ---
  if ($action === 'createPageFromMarkdown') {
    $title = $input['title'] ?? '';
    $markdown = $input['markdown'] ?? '';
    $tags = $input['tags'] ?? [];
    $imageUrl = $input['image_url'] ?? '';

    if (empty($title)) {
      throw new Exception("Title is required");
    }
    if (empty($markdown)) {
      throw new Exception("Markdown is required");
    }

    // Обрабатываем теги
    if (!is_array($tags)) {
      $tags = array_map('trim', explode(',', $tags));
      $tags = array_filter($tags);
    }

    $result = createPageFromMarkdown($markdown, $title, $tags, $imageUrl, $blogDir, $templateFile, $dataFile, $db);

    echo json_encode(['success' => true, 'slug' => $result['slug'], 'id' => $result['id']]);
    exit;
  }

  // --- SAVE / UPDATE (СТАРЫЙ, ИСПРАВЛЕННЫЙ) ---
  if ($action === 'savePost' || $action === 'updatePost') {
    $id = $input['id'] ?? null;
    $title = $input['title'] ?? 'Без названия';

    // HTML для генерации страницы (пришел из админки)
    $htmlForPage = $input['content'] ?? '';

    // Markdown для хранения в БД
    $markdown = $input['markdown'] ?? '';

    $tagsStr = $input['tags'] ?? '';
    // Обрабатываем теги (пришел массив или строка)
    if (is_array($tagsStr)) {
      $tags = array_filter($tagsStr);
    } else {
      $tags = array_map('trim', explode(',', $tagsStr));
      $tags = array_filter($tags);
    }

    $currentImage = $input['image_url'] ?? '';

    // Обработка файла
    if (isset($_FILES['image_file']) && $_FILES['image_file']['error'] === UPLOAD_ERR_OK) {
      $ext = pathinfo($_FILES['image_file']['name'], PATHINFO_EXTENSION);
      $filename = uniqid() . '.' . $ext;
      if (move_uploaded_file($_FILES['image_file']['tmp_name'], $uploadDir . $filename)) {
        $currentImage = '../uploads/' . $filename;
      }
    }

    // Генерация Slug
    $slug = slugify($title);
    if (empty($slug)) {
      $slug = 'post-' . uniqid();
    }

    if (!$id) {
      // Проверка уникальности slug для НОВОЙ статьи
      $i = 1;
      $originalSlug = $slug;
      while (file_exists($blogDir . $slug . '.html')) {
        $slug = $originalSlug . '-' . $i++;
      }
    } else {
      // Для редактирования ищем старый slug, чтобы не менять ссылку
      $found = false;
      foreach ($db as $p) {
        if ($p['id'] === $id) {
          $slug = $p['slug'];
          $found = true;
          break;
        }
      }
      // Если не нашли (странно), но ID есть, генерируем новый
      if (!$found) {
        $i = 1;
        $originalSlug = $slug;
        while (file_exists($blogDir . $slug . '.html')) {
          $slug = $originalSlug . '-' . $i++;
        }
      }
    }

    $postData = [
      'id' => $id ?: uniqid(),
      'title' => $title,
      'slug' => $slug,
      'content' => $markdown, // В БД сохраняем ТОЛЬКО Markdown
      'tags' => array_values($tags),
      'image_url' => $currentImage,
      'created_at' => date('c'),
      'updated_at' => date('c')
    ];

    // Обновление или Создание
    if ($id) {
      $updated = false;
      foreach ($db as &$p) {
        if ($p['id'] === $id) {
          // Сохраняем старую дату создания
          $postData['created_at'] = $p['created_at'];
          $p = $postData;
          $updated = true;
          break;
        }
      }
      if (!$updated)
        $db[] = $postData;
    } else {
      $db[] = $postData;
    }

    saveDB($dataFile, $db);

    // Для генерации страницы используем HTML из запроса
    $tempPostData = $postData;
    $tempPostData['content'] = $htmlForPage; // Временно подменяем для генерации
    generatePost($tempPostData, $blogDir, $templateFile);

    echo json_encode(['success' => true, 'slug' => $slug]);
    exit;
  }

  // --- DELETE (СТАРЫЙ) ---
  elseif ($action === 'deletePost') {
    $id = $input['id'] ?? '';
    $found = false;

    foreach ($db as $key => $post) {
      if ($post['id'] === $id) {
        $htmlFile = $blogDir . $post['slug'] . '.html';
        if (file_exists($htmlFile))
          unlink($htmlFile);
        unset($db[$key]);
        $found = true;
        break;
      }
    }

    if ($found) {
      saveDB($dataFile, array_values($db));
      echo json_encode(['success' => true]);
    } else {
      throw new Exception("Пост не найден");
    }
    exit;
  }

  // --- GET POSTS (СТАРЫЙ) ---
  elseif ($action === 'getPosts') {
    echo json_encode(['posts' => array_values($db)]);
    exit;
  } else {
    throw new Exception("Неизвестное действие: " . $action);
  }

} catch (Exception $e) {
  http_response_code(500);
  echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}