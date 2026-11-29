<?php
require __DIR__ . '/../geo-block.php'; // гео-блокировка: доступ по паролю (см. ИНСТРУКЦИЯ)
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

// Лог
$debugLog = __DIR__ . '/debug_log.txt';
file_put_contents($debugLog, "--- " . date('H:i:s') . " ---\n", FILE_APPEND);

header('Content-Type: application/json');

// Пути
$rootDir = dirname(__DIR__);
$dataFile = $rootDir . '/data/database.json';
$viewsFile = $rootDir . '/data/views.json';          // накопитель просмотров: {"views": {"<slug>": N}}
$viewsCooldownFile = $rootDir . '/data/views_cooldown.json'; // кулдаун учёта: ip:slug → timestamp
$viewsCooldownSec = 300;                              // один и тот же slug с одного IP не чаще раза в 5 минут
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

function loadViews($file)
{
  if (!file_exists($file))
    return [];
  $content = file_get_contents($file);
  $data = json_decode($content, true);
  return (is_array($data) && isset($data['views']) && is_array($data['views'])) ? $data['views'] : [];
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
}

function viewsSlugValid($slug)
{
  return is_string($slug) && $slug !== '' && preg_match('/^[a-z0-9][a-z0-9-]{0,99}$/', $slug) === 1;
}

function viewsCooldownKey($slug)
{
  $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : '0';
  return md5($ip . '|' . $slug);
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
  if (file_exists($file)) {
    $data = json_decode(file_get_contents($file), true);
    if (!is_array($data))
      $data = [];
  } else {
    $data = [];
  }
  $data[$key] = time();
  file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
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

  file_put_contents($debugLog, "Action: " . $action . "\n", FILE_APPEND);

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

  // --- ПРОСМОТР ИНСТРУКЦИИ: +1 в data/views.json (с кулдауном по IP+slug) ---
  if ($action === 'view') {
    $slug = isset($input['slug']) ? (string)$input['slug'] : '';
    if (!viewsSlugValid($slug)) {
      http_response_code(400);
      echo json_encode(['success' => false, 'message' => 'Bad slug']);
      exit;
    }
    $map = loadViews($viewsFile);
    $n = isset($map[$slug]) ? (int)$map[$slug] : 0;
    $cdKey = viewsCooldownKey($slug);
    if (viewsCooldownRemaining($viewsCooldownFile, $cdKey, $viewsCooldownSec) > 0) {
      echo json_encode(['success' => true, 'slug' => $slug, 'views' => $n, 'cooldown' => true]);
      exit;
    }
    $map[$slug] = $n + 1;
    saveViews($viewsFile, $map);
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
      $s = trim($s);
      if ($s !== '' && viewsSlugValid($s))
        $want[$s] = true;
    }
    $map = loadViews($viewsFile);
    $out = [];
    foreach (array_keys($want) as $s)
      $out[$s] = isset($map[$s]) ? (int)$map[$s] : 0;
    echo json_encode(['success' => true, 'views' => $out]);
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
  $msg = $e->getMessage();
  file_put_contents($debugLog, "Error: " . $msg . "\n", FILE_APPEND);
  echo json_encode(['success' => false, 'message' => $msg]);
}