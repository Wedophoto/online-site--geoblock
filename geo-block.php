<?php
/**
 * ============================================================
 *  GEO-БЛОКИРОВКА + ДОСТУП ПО ПАРОЛЮ  ·  серверный вариант
 *  Версия 1.5 · PHP 7.0+
 * ------------------------------------------------------------
 *  ПОДКЛЮЧЕНИЕ: в САМОЕ НАЧАЛО каждой PHP-страницы сайта
 *  (файл geo-block.php должен лежать в корне сайта):
 *
 *      <?php require $_SERVER['DOCUMENT_ROOT'].'/geo-block.php';
 *
 *  Проверка запускается автоматически. Подключать ДО любого
 *  вывода (echo, HTML, пробелов перед <?php) — иначе cookie
 *  не установятся и пароль не сработают.
 *
 *  ПРОВЕРКА: добавьте к адресу страницы  ?gblk_test=block  —
 *  страница блокировки покажется принудительно.
 *
 *  С ВЕРСИИ 1.2: поля пароля на странице блокировки нет. Оно
 *  открывается скрыто — пять кликов подряд мышкой по слову
 *  «неудобства» в тексте уведомления (раньше — по слову «Сайт»
 *  в заголовке). Серверный вариант не отдаёт страницу
 *  заблокированному посетителю вовсе: защита ставится на страницы
 *  инструкций (api.php, blog), а каталог остаётся открытым.
 *
 *  С ВЕРСИИ 1.3: счётчик просмотров работает У ВСЕХ посетителей.
 *  Запросы api.php с action=view и action=getViews (запись и
 *  чтение счёта) проверку региона не проходят: иначе посетитель
 *  из заблокированного региона не получает ни записи счёта, ни
 *  серверных чисел на карточках. Проверка привязана к имени
 *  выполняемого скрипта, поэтому добавить ?action=view к обычной
 *  странице и обойти блокировку нельзя. Остальные действия
 *  api.php (комментарии, блог) блокируются по-прежнему.
 *
 *  С ВЕРСИИ 1.5: страница блокировки на обычных страницах сайта
 *  больше не появляется (блог открыт; блокировка — только на
 *  кнопках «Инструкция», её делает JS-вариант geo-block.js).
 *  Взамен добавлена программная выдача cookie доступа:
 *  geo-block.php?gblk_unlock=1 (см. geoblock_unlock_request) —
 *  JS-виджет после верного пароля молча вызывает его, и сервер
 *  тоже запоминает доступ на 30 дней (работают api.php и
 *  админ-действия из заблокированного региона).
 *
 *  ТРЕБОВАНИЯ: PHP 7.0+, доступ сервера к внешним geo-сервисам
 *  (ip-api.com и ipwho.is). Если сервисы недоступны, сайт
 *  работает без блокировки (сбой сервиса не «ложит» сайт).
 * ============================================================ */

if (defined('GEOBLOCK_VERSION')) { return; }   // защита от двойного подключения
define('GEOBLOCK_VERSION', '1.5');

/* ==================== НАСТРОЙКИ ==================== */

// Пароль доступа. Замените на свой. '' — блокировка без
// возможности обхода (окно пароля не показывается).
define('GEOBLOCK_PASSWORD', '03071961');

// Почта администратора — показывается на странице блокировки,
// чтобы посетитель мог запросить пароль доступа.
define('GEOBLOCK_CONTACT', 'admwedo@mail.ru');

// Произвольная секретная строка для cookie доступа — поменяйте
// на любую свою комбинацию символов.
define('GEOBLOCK_SECRET', 'zamenite-etu-stroku-9f27b1');

// Сколько дней помнить введённый пароль (cookie)
define('GEOBLOCK_COOKIE_DAYS', 30);

// Неудачных попыток ввода подряд, после которых включается пауза,
// и длительность паузы в секундах (защита от перебора пароля)
define('GEOBLOCK_MAX_TRIES', 5);
define('GEOBLOCK_LOCK_SECONDS', 60);

// Кэш ответа geo-сервиса по IP в секундах (86400 = сутки),
// чтобы не спрашивать geo-сервис на каждой странице
define('GEOBLOCK_CACHE_TTL', 86400);

// Пути, где проверка не выполняется (админка, логин)
$GEOBLOCK_SKIP_PATHS = array('/wp-admin/', '/wp-login.php');

// IP, для которых блокировка не действует (например, ваш адрес —
// для собственной проверки; можно посмотреть на whoer.net)
$GEOBLOCK_ALLOW_IPS = array(
    // '5.6.7.8',
);

// Заблокированные города и области. Правило срабатывает, если:
//  1) город посетителя совпал с одним из «city», или
//  2) область посетителя совпала с одним из «region», или
//  3) он ближе «radius» километров от точки lat/lon.
// Названия пишите в разных вариантах (рус/англ): ip-api.com
// отвечает по-русски, ipwho.is — по-русски или по-английски.
$GEOBLOCK_RULES = array(
    array(
        'title'  => 'Нижнего Новгорода',   // подставится в текст страницы
        'city'   => array('нижний новгород', 'nizhny novgorod', 'nizhniy novgorod',
                          'nizhnij novgorod', 'gorky', 'gorkiy'),
        'region' => array(),
        'lat' => 56.3269, 'lon' => 44.0059, 'radius' => 30,
    ),
    // Чтобы заблокировать ВСЮ Нижегородскую область — раскомментируйте.
    // Область реально ловится по названию («region»): его отдают geo-сервисы
    // почти всем посетителям области. Радиус 90 км — только запасной вариант.
    // Больше 90 км ставить НЕ стоит: на 110–150 км уже начинаются соседние
    // регионы (Йошкар-Ола, Иваново, Чебоксары). Ближний север области
    // (Семёнов, Шахунья и др.) при желании добавьте в «city».
    // array(
    //     'title'  => 'Нижегородской области',
    //     'city'   => array('семенов', 'шахунья', 'урен', 'shakhunya', 'uren'),
    //     'region' => array('нижегородская', 'nizhny novgorod oblast'),
    //     'lat' => 56.3269, 'lon' => 44.0059, 'radius' => 90,
    // ),
);

$GEOBLOCK_TEXTS = array(
    'title'   => 'Сайт недоступен в вашем регионе',
    'notice'  => 'К сожалению, в настоящее время сайт не работает на территории {region}. Приносим извинения за доставленные неудобства.',
    'contact' => 'По вопросам доступа:',
    'pass'    => 'Пароль доступа',
    'button'  => 'Открыть сайт',
    'wrong'   => 'Неверный пароль. Попробуйте ещё раз.',
    'lock'    => 'Слишком много неудачных попыток. Подождите минуту и попробуйте снова.',
);

/* ==================== ЯДРО (далее менять не нужно) ==================== */

if (!function_exists('geoblock_norm')) {
/** нормализация строки: нижний регистр, ё→е, без дефисов и знаков */
function geoblock_norm($s) {
    $s = trim((string)$s);
    if (function_exists('mb_strtolower')) {
        $s = mb_strtolower($s, 'UTF-8');
    } else {
        $s = strtolower($s);
        $s = strtr($s, array('Ё'=>'ё','Й'=>'й','Ц'=>'ц','У'=>'у','К'=>'к','Е'=>'е','Н'=>'н','Г'=>'г','Ш'=>'ш','Щ'=>'щ','З'=>'з','Х'=>'х','Ъ'=>'ъ','Ф'=>'ф','Ы'=>'ы','В'=>'в','А'=>'а','П'=>'п','Р'=>'р','О'=>'о','Л'=>'л','Д'=>'д','Ж'=>'ж','Э'=>'э','Я'=>'я','Ч'=>'ч','С'=>'с','М'=>'м','И'=>'и','Т'=>'т','Ь'=>'ь','Б'=>'б','Ю'=>'ю'));
    }
    $s = str_replace('ё', 'е', $s);
    $s = preg_replace('/[\s\-–—_.,()]+/u', ' ', $s);
    $s = preg_replace('/[^0-9a-zа-я ]/ui', '', $s);
    return trim($s);
}
}

if (!function_exists('geoblock_hav')) {
/** расстояние между точками по координатам, км */
function geoblock_hav($lat1, $lon1, $lat2, $lon2) {
    $dLat = deg2rad($lat2 - $lat1);
    $dLon = deg2rad($lon2 - $lon1);
    $a = sin($dLat / 2) * sin($dLat / 2)
       + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) * sin($dLon / 2);
    return 2 * 6371 * atan2(sqrt($a), sqrt(1 - $a));
}
}

if (!function_exists('geoblock_match')) {
/** подходит ли город/область/координаты под правило блокировки */
function geoblock_match($rules, $geo) {
    $c = geoblock_norm(isset($geo['city']) ? $geo['city'] : '');
    $r = geoblock_norm(isset($geo['region']) ? $geo['region'] : '');
    foreach ((array)$rules as $rule) {
        foreach ((array)(isset($rule['city']) ? $rule['city'] : array()) as $v) {
            $n = geoblock_norm($v);
            if ($n !== '' && $c !== '' && ($c === $n || strpos($c, $n) !== false)) return $rule;
        }
        foreach ((array)(isset($rule['region']) ? $rule['region'] : array()) as $v) {
            $n = geoblock_norm($v);
            if ($n !== '' && $r !== '' && ($r === $n || strpos($r, $n) !== false)) return $rule;
        }
        if (!empty($rule['radius']) && isset($rule['lat'], $rule['lon'])
            && isset($geo['lat']) && $geo['lat'] !== null
            && isset($geo['lon']) && $geo['lon'] !== null) {
            if (geoblock_hav($geo['lat'], $geo['lon'], $rule['lat'], $rule['lon']) <= $rule['radius']) {
                return $rule;
            }
        }
    }
    return null;
}
}

if (!function_exists('geoblock_client_ip')) {
/** IP посетителя: Cloudflare → (за прокси) X-Forwarded-For → прямое соединение */
function geoblock_client_ip() {
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])
        && filter_var($_SERVER['HTTP_CF_CONNECTING_IP'], FILTER_VALIDATE_IP)) {
        return $_SERVER['HTTP_CF_CONNECTING_IP'];
    }
    $remote = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    $remoteIsPublic = $remote && filter_var($remote, FILTER_VALIDATE_IP,
        FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
    if (!$remoteIsPublic && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        foreach ($parts as $p) {
            $p = trim($p);
            if ($p && filter_var($p, FILTER_VALIDATE_IP,
                FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return $p;
            }
        }
    }
    return $remote;
}
}

if (!function_exists('geoblock_geo_lookup')) {
/** город/область/координаты по IP: кэш → ip-api.com (ru) → ipwho.is (ru). null = не определилось */
function geoblock_geo_lookup($ip) {
    if (!$ip || !filter_var($ip, FILTER_VALIDATE_IP)) return null;

    $dir = sys_get_temp_dir() . '/gblk_cache';
    if (!is_dir($dir)) { @mkdir($dir, 0755, true); }
    $file = $dir . '/' . md5($ip) . '.json';
    if (is_file($file)) {
        $d = json_decode((string)@file_get_contents($file), true);
        if (is_array($d) && isset($d['ts'])) {
            $ttl = !empty($d['data']) ? GEOBLOCK_CACHE_TTL : 3600;
            if ((time() - (int)$d['ts']) < $ttl) {
                return !empty($d['data']) ? $d['data'] : null;
            }
        }
    }

    $out = null;
    $ctx = stream_context_create(array('http' => array(
        'timeout' => 3, 'ignore_errors' => true, 'header' => "User-Agent: geoblock\r\n",
    )));

    // источник 1: ip-api.com — бесплатный, отвечает по-русски (по http)
    $raw = @file_get_contents('http://ip-api.com/json/' . rawurlencode($ip)
        . '?lang=ru&fields=status,city,regionName,lat,lon', false, $ctx);
    $j = $raw ? json_decode($raw, true) : null;
    if (is_array($j) && isset($j['status']) && $j['status'] === 'success') {
        $out = array(
            'city'   => isset($j['city']) ? (string)$j['city'] : '',
            'region' => isset($j['regionName']) ? (string)$j['regionName'] : '',
            'lat'    => isset($j['lat']) ? (float)$j['lat'] : null,
            'lon'    => isset($j['lon']) ? (float)$j['lon'] : null,
        );
    }

    // источник 2: ipwho.is — бесплатный, по https
    if ($out === null) {
        $raw2 = @file_get_contents('https://ipwho.is/' . rawurlencode($ip) . '?lang=ru', false, $ctx);
        $j2 = $raw2 ? json_decode($raw2, true) : null;
        if (is_array($j2) && !empty($j2['success'])) {
            $out = array(
                'city'   => isset($j2['city']) ? (string)$j2['city'] : '',
                'region' => isset($j2['region']) ? (string)$j2['region'] : '',
                'lat'    => isset($j2['latitude']) ? (float)$j2['latitude'] : null,
                'lon'    => isset($j2['longitude']) ? (float)$j2['longitude'] : null,
            );
        }
    }

    @file_put_contents($file, json_encode(array('ts' => time(), 'data' => $out)));
    return $out;
}
}

if (!function_exists('geoblock_cookie_value')) {
/** значение cookie доступа (без пароля в открытом виде) */
function geoblock_cookie_value() {
    return hash('sha256', GEOBLOCK_PASSWORD . '|' . GEOBLOCK_SECRET);
}
}

if (!function_exists('geoblock_is_https')) {
function geoblock_is_https() {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') return true;
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https') return true;
    return false;
}
}

if (!function_exists('geoblock_render')) {
/** страница блокировки (плашка + форма пароля) */
function geoblock_render($ruleTitle, $errorMsg = '', $locked = false) {
    $T   = $GLOBALS['GEOBLOCK_TEXTS'];
    $esc = function ($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); };
    $notice    = str_replace('{region}', $ruleTitle !== null ? (string)$ruleTitle : 'вашего региона', $T['notice']);
    $showForm  = (GEOBLOCK_PASSWORD !== '') && !$locked;
    header('Content-Type: text/html; charset=UTF-8', true);
    header('X-Robots-Tag: noindex, nofollow', true);
    ?><!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title><?php echo $esc($T['title']); ?></title>
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;height:100%}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;background:rgba(15,23,42,.98)}
.ovl{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
.card{width:100%;max-width:460px;background:#fff;border-radius:16px;padding:clamp(24px,6vw,40px);text-align:center;box-shadow:0 24px 80px rgba(0,0,0,.45)}
.icon{margin:0 auto 14px;width:64px;height:64px;border-radius:50%;background:#eff6ff;display:flex;align-items:center;justify-content:center}
.title{margin:0 0 12px;font-size:clamp(19px,4.8vw,22px);font-weight:700;color:#0f172a;line-height:1.3}
.notice{margin:0 0 22px;font-size:15px;color:#475569;line-height:1.6}
#gb-hit{cursor:default;user-select:none;-webkit-user-select:none}
form{margin:0;text-align:left}
.label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em}
.input{display:block;width:100%;padding:12px 14px;font-size:16px;color:#0f172a;background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:10px;outline:none}
.input:focus{border-color:#2563eb;background:#fff}
.btn{display:block;width:100%;margin-top:12px;padding:12px 16px;font-size:16px;font-weight:600;color:#fff;background:#2563eb;border:none;border-radius:10px;cursor:pointer}
.btn:hover{background:#1d4ed8}
.error{margin-top:10px;font-size:14px;color:#dc2626;font-weight:500}
.hint{margin-top:12px;font-size:13px;color:#94a3b8;line-height:1.5}
.mail{color:#2563eb;font-weight:600;text-decoration:none;white-space:nowrap}
.mail:hover{text-decoration:underline}
.shake{animation:gblk-shake .4s ease}
@keyframes gblk-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}
</style>
</head>
<body>
<div class="ovl">
  <div class="card<?php echo $errorMsg !== '' ? ' shake' : ''; ?>">
    <div class="icon" aria-hidden="true">
      <svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z" fill="#2563eb"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>
    </div>
    <h1 class="title"><?php echo $esc($T['title']); ?></h1>
    <p class="notice"><?php
    // слово «неудобства» выделяется span#gb-hit — пять кликов подряд
    // по нему открывают форму пароля (если пароль задан)
    $np = preg_split('/(неудобства)/iu', (string)$notice, 2, PREG_SPLIT_DELIM_CAPTURE);
    if (GEOBLOCK_PASSWORD !== '' && is_array($np) && count($np) === 3) {
        echo $esc($np[0]) . '<span id="gb-hit">' . $esc($np[1]) . '</span>' . $esc($np[2]);
    } elseif (GEOBLOCK_PASSWORD !== '') {
        echo '<span id="gb-hit">' . $esc($notice) . '</span>';
    } else {
        echo $esc($notice);
    }
    ?></p>
<?php if ($showForm): ?>
    <form method="post" action="" autocomplete="off" id="gblk-form"<?php echo $errorMsg !== '' ? '' : ' style="display:none"'; ?>>
      <label class="label" for="gblk-pass"><?php echo $esc($T['pass']); ?></label>
      <input class="input" id="gblk-pass" type="password" name="gblk_pass" required<?php echo $errorMsg !== '' ? ' autofocus' : ''; ?>>
      <button class="btn" type="submit"><?php echo $esc($T['button']); ?></button>
<?php if ($errorMsg !== ''): ?>
      <div class="error"><?php echo $esc($errorMsg); ?></div>
<?php endif; ?>
    </form>
<?php elseif ($locked): ?>
    <div class="error"><?php echo $esc($T['lock']); ?></div>
<?php endif; ?>
<?php if (GEOBLOCK_CONTACT !== ''): ?>
    <div class="hint"><?php echo $esc(isset($T['contact']) ? $T['contact'] : 'По вопросам доступа:'); ?> <a class="mail" href="mailto:<?php echo $esc(GEOBLOCK_CONTACT); ?>"><?php echo $esc(GEOBLOCK_CONTACT); ?></a></div>
<?php endif; ?>
  </div>
</div>
<?php if ($showForm): ?>
<script>
(function(){
  var n=0,t=0;
  var form=document.getElementById('gblk-form'),hit=document.getElementById('gb-hit');
  if(!form||!hit)return;
  document.addEventListener('click',function(e){
    if(!e.target||!e.target.closest||!e.target.closest('#gb-hit')){n=0;return;}
    var now=Date.now();n=(now-t<=2500)?n+1:1;t=now;
    if(n>=5){n=0;form.style.display='';var i=document.getElementById('gblk-pass');if(i)i.focus();}
  },true);
})();
</script>
<?php endif; ?>
</body>
</html>
<?php
    exit;
}
}

if (!function_exists('geoblock_handle_post')) {
/** обработка формы ввода пароля */
function geoblock_handle_post($ruleTitle) {
    if (GEOBLOCK_PASSWORD === '') { geoblock_render($ruleTitle); }
    if (session_status() === PHP_SESSION_NONE) { @session_start(); }

    $fails = isset($_SESSION['gblk_fails']) ? (int)$_SESSION['gblk_fails'] : 0;
    $last  = isset($_SESSION['gblk_last'])  ? (int)$_SESSION['gblk_last']  : 0;
    if ($fails >= GEOBLOCK_MAX_TRIES && (time() - $last) < GEOBLOCK_LOCK_SECONDS) {
        geoblock_render($ruleTitle, '', true);
    }

    $pass = isset($_POST['gblk_pass']) ? trim((string)$_POST['gblk_pass']) : '';
    if ($pass !== '' && hash_equals(GEOBLOCK_PASSWORD, $pass)) {
        $_SESSION['gblk_fails'] = 0;
        $ttl = time() + GEOBLOCK_COOKIE_DAYS * 86400;
        $opts = array(
            'path'     => '/',
            'samesite' => 'Lax',
            'httponly' => false, // без httponly: JS-вариант видит cookie и не показывает свою плашку повторно
            'secure'   => geoblock_is_https(),
        );
        // PHP 7.3+ понимает ключ 'expires'; на PHP 8 'expire' вызвал бы ошибку
        if (PHP_VERSION_ID >= 70300) { $opts['expires'] = $ttl; }
        else                         { $opts['expire']  = $ttl; }
        setcookie('gblk_ok', geoblock_cookie_value(), $opts);
        // возвращаем на ту же страницу, убрав служебный параметр теста
        $uri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
        $uri = preg_replace('/([?&])gblk_test=block&?/i', '$1', $uri);
        $uri = str_replace(array('?&', '&&'), array('?', '&'), $uri);
        $uri = preg_replace('/\?$/', '', $uri);
        if ($uri === '') { $uri = '/'; }
        header('Location: ' . $uri, true, 303);
        exit;
    }

    $_SESSION['gblk_fails'] = $fails + 1;
    $_SESSION['gblk_last']  = time();
    sleep(1); // замедляем перебор пароля
    geoblock_render($ruleTitle, $GLOBALS['GEOBLOCK_TEXTS']['wrong']);
}
}

if (!function_exists('geoblock_guard')) {
/** главная проверка: определяет регион и решает — показать сайт или блокировку */
function geoblock_guard() {
    $uri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '';

    // служебные пути (админка, логин) не блокируем
    foreach ((array)$GLOBALS['GEOBLOCK_SKIP_PATHS'] as $p) {
        if ($p !== '' && stripos($uri, $p) !== false) return;
    }

    // СЧЁТЧИК ПРОСМОТРОВ РАБОТАЕТ У ВСЕХ (v1.3). Запросы к api.php,
    // которые только пишут или читают счёт просмотров (action=view и
    // action=getViews), проверку региона не проходят: иначе посетитель
    // из заблокированного региона не получает ни записи счёта, ни
    // серверных чисел на карточках. Проверка привязана к имени
    // выполняемого скрипта, поэтому добавить «?action=view» к обычной
    // странице и обойти блокировку нельзя. Остальные действия api.php
    // (комментарии, блог) блокируются по-прежнему.
    $gblkScript = isset($_SERVER['SCRIPT_NAME']) ? basename($_SERVER['SCRIPT_NAME']) : '';
    if ($gblkScript === 'api.php'
        && isset($_GET['action'])
        && in_array((string)$_GET['action'], array('view', 'getViews'), true)) {
        // маркер версии: check_update.html по этому заголовку видит,
        // что на сервере работает именно новый файл (старый v1.2 его не ставит)
        header('X-GeoBlock-Version: 1.5');
        return;
    }

    $ip = geoblock_client_ip();

    // пароль отправлен формой — обрабатываем ДО принудительного тест-показа,
    // чтобы ввод пароля работал и на адресе с ?gblk_test=block
    if (isset($_POST['gblk_pass'])) {
        $geoP  = geoblock_geo_lookup($ip);
        $ruleP = $geoP ? geoblock_match($GLOBALS['GEOBLOCK_RULES'], $geoP) : null;
        if ($ruleP !== null) { geoblock_handle_post($ruleP['title']); }
    }

    // принудительный показ страницы блокировки — для проверки вида
    if (isset($_GET['gblk_test']) && $_GET['gblk_test'] === 'block') {
        $geo0  = geoblock_geo_lookup(geoblock_client_ip());
        $rule0 = $geo0 ? geoblock_match($GLOBALS['GEOBLOCK_RULES'], $geo0) : null;
        geoblock_render($rule0 !== null ? $rule0['title'] : null);
    }

    // IP из белого списка — без блокировки
    foreach ((array)$GLOBALS['GEOBLOCK_ALLOW_IPS'] as $a) {
        if ($a && $a === $ip) return;
    }

    // пароль уже введён (cookie) — пускаем
    if (GEOBLOCK_PASSWORD !== '' && isset($_COOKIE['gblk_ok'])
        && hash_equals(geoblock_cookie_value(), (string)$_COOKIE['gblk_ok'])) {
        return;
    }

    // определяем регион по IP
    $geo = geoblock_geo_lookup($ip);
    if ($geo === null) return; // geo-сервис недоступен — не блокируем сайт из-за сбоя

    $rule = geoblock_match($GLOBALS['GEOBLOCK_RULES'], $geo);
    if ($rule === null) return; // регион разрешён

    // регион заблокирован
    geoblock_render($rule['title']);
}
}

if (!function_exists('geoblock_unlock_request')) {
/** Программная выдача cookie доступа: запрос с параметром gblk_unlock=1
 *  и паролем (POST gblk_pass или GET gblk_pass). Используется JS-виджетом:
 *  после верного пароля на плашке он молча вызывает этот адрес, чтобы
 *  сервер ТОЖЕ запомнил доступ на 30 дней — тогда из заблокированного
 *  региона работают api.php и админ-действия. Форма на странице
 *  блокировки работает по-прежнему. */
function geoblock_unlock_request() {
    if (GEOBLOCK_PASSWORD === '') return;
    $flag = isset($_POST['gblk_unlock']) ? $_POST['gblk_unlock']
          : (isset($_GET['gblk_unlock']) ? $_GET['gblk_unlock'] : null);
    if ((string)$flag !== '1') return;

    header('Content-Type: text/plain; charset=UTF-8', true);
    header('X-Robots-Tag: noindex, nofollow', true);

    if (session_status() === PHP_SESSION_NONE) { @session_start(); }
    $fails = isset($_SESSION['gblk_fails']) ? (int)$_SESSION['gblk_fails'] : 0;
    $last  = isset($_SESSION['gblk_last'])  ? (int)$_SESSION['gblk_last']  : 0;
    if ($fails >= GEOBLOCK_MAX_TRIES && (time() - $last) < GEOBLOCK_LOCK_SECONDS) {
        echo 'locked';
        exit;
    }

    $pass = isset($_POST['gblk_pass']) ? trim((string)$_POST['gblk_pass'])
          : (isset($_GET['gblk_pass']) ? trim((string)$_GET['gblk_pass']) : '');
    if ($pass !== '' && hash_equals(GEOBLOCK_PASSWORD, $pass)) {
        $_SESSION['gblk_fails'] = 0;
        $ttl = time() + GEOBLOCK_COOKIE_DAYS * 86400;
        $opts = array(
            'path'     => '/',
            'samesite' => 'Lax',
            'httponly' => false,
            'secure'   => geoblock_is_https(),
        );
        if (PHP_VERSION_ID >= 70300) { $opts['expires'] = $ttl; }
        else                         { $opts['expire']  = $ttl; }
        setcookie('gblk_ok', geoblock_cookie_value(), $opts);
        echo 'ok';
        exit;
    }

    $_SESSION['gblk_fails'] = $fails + 1;
    $_SESSION['gblk_last']  = time();
    sleep(1); // замедляем перебор пароля
    echo 'wrong';
    exit;
}
}

// Автозапуск при подключении файла на сайте.
// Отключить: define('GEOBLOCK_NO_AUTO', true); до require (используется в тестах).
if (PHP_SAPI !== 'cli' && !defined('GEOBLOCK_NO_AUTO')) {
    geoblock_unlock_request(); // ?gblk_unlock=1 — выдача cookie доступа
    geoblock_guard();
}
