<?php
declare(strict_types=1);
require __DIR__ . '/media.php';

const GROUPS = ['home' => 'Ana sayfa', 'galleries' => 'Galeriler', 'menu' => 'Menü', 'buttons' => 'Butonlar', 'contact' => 'İletişim', 'seo' => 'SEO'];
const NAV_TARGETS = ['homeNav' => '#anasayfa', 'roomNav' => '#odalar', 'hallNav' => '#dugun', 'contactNav' => '#iletisim'];

const OWNER = 'osmaniyebutikotel';
const OWNER_EMAIL = 'osmaniyebutikotel@gmail.com';
const FIELDS = [
    'title' => ['SEO', 'Sayfa başlığı', 'Osmaniye Butik Otel | Otel & Düğün Salonu'],
    'description' => ['SEO', 'Meta açıklaması', 'Konaklama, düğün ve özel davetler'],
    'hero' => ['Ana sayfa', 'Ana başlık', 'Osmaniye Butik Otel'],
    'subtitle' => ['Ana sayfa', 'Alt başlık', 'Konaklama, düğün ve özel davetler'],
    'brandName' => ['Ana sayfa', 'Üst logo metni', "OSMANİYE\nBUTİK OTEL"],
    'brandSubtitle' => ['Ana sayfa', 'Üst logo alt başlığı', 'Otel & Düğün Salonu'],
    'discover' => ['Ana sayfa', 'Galeri bölümü başlığı', 'Otelimizi Keşfedin'],
    'rooms' => ['Ana sayfa', 'Otel kartı ve galeri başlığı', 'Odalarımız'],
    'hall' => ['Ana sayfa', 'Düğün salonu kartı ve galeri başlığı', 'Düğün Salonumuz'],
    'mapTitle' => ['İletişim', 'Harita kartı başlığı', '⌖ Konumumuzu Açın'],
    'mapDetail' => ['İletişim', 'Harita kartı açıklaması', 'Google Haritalar’da yol tarifi'],
    'mapNote' => ['İletişim', 'Harita kartı notu', 'Gerçek konum bağlantısı · Harita görseli değildir'],
    'video' => ['Ana sayfa', 'Video başlığı', 'Otel tanıtım videosu'],
    'contact' => ['İletişim', 'İletişim başlığı', 'Bize Ulaşın'],
    'address' => ['İletişim', 'Adres', "Akyar Mahallesi, 25070 Sokak, Polis Evi Üstü,\nMerkez / Osmaniye"],
    'phone1' => ['İletişim', 'Sabit telefon', '0328 777 00 69'],
    'phone2' => ['İletişim', 'Cep telefonu', '0541 903 46 43'],
    'whatsapp' => ['İletişim', 'WhatsApp numarası', '0541 903 46 43'],
    'message' => ['İletişim', 'Hazır WhatsApp mesajı', ''],
    'email' => ['İletişim', 'E-posta', 'osmaniyebutikotel@gmail.com'],
    'map' => ['İletişim', 'Harita bağlantısı (HTTPS)', 'https://maps.app.goo.gl/sg1k3vLRTHmDzYuS8'],
    'place' => ['Butonlar', 'Konum butonu', 'Konuma Git'],
    'call' => ['Butonlar', 'Arama başlığı', '☎ Hemen Ara'],
    'chat' => ['Butonlar', 'WhatsApp başlığı', 'WhatsApp’tan Yazın'],
    'homeNav' => ['Menü', 'Ana sayfa', 'Ana Sayfa'],
    'roomNav' => ['Menü', 'Odalar', 'Odalar'],
    'hallNav' => ['Menü', 'Düğün salonu', 'Düğün Salonu'],
    'contactNav' => ['Menü', 'İletişim', 'İletişim'],
    'footer' => ['Ana sayfa', 'Alt bilgi', '© 2026 Osmaniye Butik Otel ve Düğün Salonu'],
];

function e(string $value): string {
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function input(string $key): string {
    return is_string($_POST[$key] ?? null) ? $_POST[$key] : '';
}

function state(): PDO {
    $dir = privateDir();
    if (PHP_SAPI !== 'cli') {
        $root = realpath($_SERVER['DOCUMENT_ROOT']);
        $parent = realpath(dirname($dir));
        $normalize = static fn ($path) => str_replace('\\', '/', PHP_OS_FAMILY === 'Windows' ? strtolower($path) : $path);
        $resolved = realpath($dir) ?: ($parent ? $parent . '/' . basename($dir) : '');
        if (!$root || !$parent || $normalize($resolved) === $normalize($root) || str_starts_with($normalize($resolved), $normalize($root) . '/')) {
            throw new RuntimeException('Geçersiz veri dizini.');
        }
    }
    umask(0077);
    if (!is_dir($dir) && !mkdir($dir, 0700) && !is_dir($dir)) {
        throw new RuntimeException('Veri dizini oluşturulamadı.');
    }
    if (is_link($dir)) {
        throw new RuntimeException('Geçersiz veri dizini.');
    }
    $db = new PDO('sqlite:' . $dir . '/hotel.sqlite');
    $db->exec('PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, content TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE IF NOT EXISTS attempts (client TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);');
    return $db;
}

function get(PDO $db, string $key): string {
    $stmt = $db->prepare('SELECT value FROM settings WHERE key=?');
    $stmt->execute([$key]);
    return (string) $stmt->fetchColumn();
}

function put(PDO $db, string $key, string $value): void {
    $db->prepare('INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')->execute([$key, $value]);
}

function transaction(PDO $db, callable $operation): void {
    $db->exec('BEGIN IMMEDIATE');
    try {
        $operation();
        $db->exec('COMMIT');
    } catch (Throwable $error) {
        $db->exec('ROLLBACK');
        throw $error;
    }
}

function settings(PDO $db, string $key): array {
    return (json_decode(get($db, $key), true) ?: []) + array_map(fn ($field) => $field[2], FIELDS);
}

function issuePasswordLink(PDO $db, bool $recover, bool $email): string {
    $token = bin2hex(random_bytes(32));
    $link = 'https://osmaniyebutikotel.com/admin/#' . $token;
    transaction($db, function () use ($db, $token, $link, $recover, $email) {
        if ((get($db, 'password') !== '') !== $recover) {
            throw new DomainException('Bu işlem artık geçerli değil. Yönetici girişini yeniden açın.');
        }
        if ($email && (int) get($db, 'mail_sent') > time() - 300) {
            throw new DomainException('Yakın zamanda bağlantı gönderildi. Gelen kutusunu kontrol edin veya beş dakika sonra tekrar deneyin.');
        }
        put($db, 'token', hash('sha256', $token));
        put($db, 'expires', (string) (time() + 900));
        if ($email) {
            $body = "Yonetici sifrenizi olusturmak veya yenilemek icin bu baglantiyi acin:\n\n"
                . $link . "\n\nBaglanti 15 dakika ve tek kullanim icin gecerlidir.\n"
                . "Bu istegi siz yapmadiysaniz bu e-postayi yok sayin.\n";
            if (!@mail(OWNER_EMAIL, 'Osmaniye Butik Otel - Yonetici sifresi', $body, [
                'From' => 'Osmaniye Butik Otel <no-reply@osmaniyebutikotel.com>',
                'Content-Type' => 'text/plain; charset=UTF-8',
            ])) {
                throw new DomainException('E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin.');
            }
            put($db, 'mail_sent', (string) time());
        }
    });
    return $link;
}

if (PHP_SAPI === 'cli') {
    if (!in_array($argv[1] ?? '', ['setup', 'recover'], true)) {
        exit("Kullanım: php admin/index.php setup|recover\n");
    }
    $db = state();
    $link = issuePasswordLink($db, $argv[1] === 'recover', false);
    echo "15 dakika geçerli tek kullanımlık bağlantı (yalnızca site sahibine iletin):\n";
    echo $link . "\n";
    exit;
}

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; frame-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
$https = in_array(strtolower((string) ($_SERVER['HTTPS'] ?? '')), ['on', '1', 'https'], true)
    || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https'
    || (string) ($_SERVER['SERVER_PORT'] ?? '') === '443';
if (!$https && getenv('HOTEL_LOCAL_TEST') !== '1') {
    http_response_code(403);
    exit('HTTPS gerekli.');
}

$db = state();
$resource = $_GET['view'] ?? '';
if ($resource === 'published') {
    header('Content-Type: application/json; charset=utf-8');
    echo get($db, 'published') ?: '{}';
    exit;
}
session_set_cookie_params(['path' => '/admin/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
ini_set('session.use_strict_mode', '1');
session_start();
$generation = get($db, 'generation');
$signedIn = isset($_SESSION['generation'], $_SESSION['active']) &&
    $_SESSION['generation'] === $generation && time() - $_SESSION['active'] < 1800;
if ($signedIn) {
    $_SESSION['active'] = time();
}
if (is_string($_GET['media'] ?? null)) {
    session_write_close();
    serveMedia($_GET['media'], $db, $signedIn);
}
if ($resource === 'draft') {
    header('Content-Type: application/json; charset=utf-8');
    if (!$signedIn) {
        http_response_code(403);
        exit('{}');
    }
    echo get($db, 'draft') ?: get($db, 'published') ?: '{}';
    exit;
}
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
$error = '';
$notice = $_SESSION['notice'] ?? '';
unset($_SESSION['notice']);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $saveRequest = ($_GET['save'] ?? '') === '1' && input('action') === 'draft';
    if (isset($_GET['upload']) && !$_POST) {
        http_response_code(413);
        exit('Dosya sunucu yükleme sınırını aşıyor.');
    }
    if (!hash_equals($_SESSION['csrf'], input('csrf'))) {
        http_response_code(403);
        exit('Oturum doğrulanamadı.');
    }
    try {
        $action = input('action');
        if (!$signedIn && in_array($action, ['setup-email', 'recover-email'], true)) {
            issuePasswordLink($db, $action === 'recover-email', true);
            $_SESSION['notice'] = 'Bağlantı kayıtlı e-posta adresine gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.';
        } elseif ($action === 'login') {
            $client = hash('sha256', $_SERVER['REMOTE_ADDR']);
            $accepted = false;
            transaction($db, function () use ($db, $client, &$accepted, $generation) {
                $db->prepare('DELETE FROM attempts WHERE until < ?')->execute([time()]);
                $query = $db->prepare('SELECT count FROM attempts WHERE client=?');
                $query->execute([$client]);
                if ((int) $query->fetchColumn() >= 5) {
                    return;
                }
                $accepted = input('username') === OWNER && get($db, 'generation') === $generation &&
                    strlen(input('password')) <= 512 && password_verify(input('password'), get($db, 'password'));
                if ($accepted) {
                    $db->prepare('DELETE FROM attempts WHERE client=?')->execute([$client]);
                } else {
                    $db->prepare('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(client) DO UPDATE SET count=count+1')
                        ->execute([$client, time() + 900]);
                }
            });
            if (!$accepted) {
                throw new DomainException('Giriş başarısız. Bilgilerinizi kontrol edin veya 15 dakika sonra tekrar deneyin.');
            }
            session_regenerate_id(true);
            $_SESSION = ['generation' => $generation, 'active' => time()];
        } elseif ($action === 'password') {
            $password = input('password');
            if (strlen($password) < 14 || strlen($password) > 512 || $password !== input('repeat')
                || !preg_match('/\p{L}/u', $password) || !preg_match('/\d/', $password)) {
                throw new DomainException('Şifreler aynı olmalı; en az 14 karakter, bir harf ve bir rakam içermeli.');
            }
            transaction($db, function () use ($db, $signedIn, $generation, $password) {
                $authorized = $signedIn
                    ? (get($db, 'generation') === $generation && password_verify(input('current'), get($db, 'password')))
                    : ((int) get($db, 'expires') >= time() && hash_equals(get($db, 'token'), hash('sha256', input('token'))));
                if (!$authorized) {
                    throw new DomainException('Bağlantı veya mevcut şifre geçersiz.');
                }
                put($db, 'password', password_hash($password, PASSWORD_ARGON2ID));
                put($db, 'generation', bin2hex(random_bytes(16)));
                $db->exec("DELETE FROM settings WHERE key IN ('token','expires')");
            });
            session_regenerate_id(true);
            $_SESSION = [];
        } elseif (!$signedIn) {
            http_response_code(403);
            exit('Giriş gerekli.');
        } elseif ($action === 'logout') {
            session_destroy();
        } elseif ($action === 'upload') {
            $src = uploadMedia();
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['src' => $src], JSON_THROW_ON_ERROR);
            exit;
        } else {
            transaction($db, function () use ($db, $action, $generation) {
                if (get($db, 'generation') !== $generation) {
                    throw new DomainException('Oturumunuz sona erdi.');
                }
                if ($action === 'draft') {
                    $content = settings($db, get($db, 'draft') !== '' ? 'draft' : 'published');
                    foreach (FIELDS as $key => $field) {
                        $value = isset($_POST[$key]) ? trim(input($key)) : $content[$key];
                        if ((!$value && $key !== 'message') || strlen($value) > 1000 || !preg_match('//u', $value)) {
                            throw new DomainException($field[1] . ': geçersiz değer.');
                        }
                        $content[$key] = $value;
                    }
                    foreach (['phone1', 'phone2', 'whatsapp'] as $key) {
                        if (!preg_match('/^\+?[0-9 ()-]{7,24}$/D', $content[$key]) ||
                            !preg_match('/^\d{10,15}$/D', preg_replace('/\D/', '', $content[$key]))) {
                            throw new DomainException('Telefon numarasını kontrol edin.');
                        }
                    }
                    if (!filter_var($content['email'], FILTER_VALIDATE_EMAIL) ||
                        !filter_var($content['map'], FILTER_VALIDATE_URL) || !str_starts_with($content['map'], 'https://')) {
                        throw new DomainException('E-posta ve HTTPS harita bağlantısını kontrol edin.');
                    }
                    saveMediaFields($content);
                    if (isset($_POST['homeNavTarget'])) {
                        foreach (NAV_TARGETS as $key => $default) {
                            $target = input($key . 'Target');
                            if (!in_array($target, NAV_TARGETS, true) && (!str_starts_with($target, 'https://') || !filter_var($target, FILTER_VALIDATE_URL))) {
                                throw new DomainException('Menü hedefi bir site bölümü veya HTTPS bağlantısı olmalı.');
                            }
                            $content[$key . 'Target'] = $target;
                            $content[$key . 'Visible'] = input($key . 'Visible') === '1';
                            $content[$key . 'Order'] = (int) input($key . 'Order');
                        }
                    }
                    put($db, 'draft', json_encode($content, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
                    return;
                }
                $current = get($db, 'published') ?: '{}';
                if ($action === 'publish') {
                    $next = get($db, 'draft');
                    if ($next === '') throw new DomainException('Yayımlanacak kayıtlı taslak yok.');
                } elseif ($action === 'restore') {
                    $stmt = $db->prepare('SELECT content FROM history WHERE id=?');
                    $stmt->execute([input('revision')]);
                    $next = $stmt->fetchColumn();
                    if ($next === false) throw new DomainException('Bu sürüm bulunamadı.');
                } else {
                    throw new DomainException('Geçersiz işlem.');
                }
                if ($next && $next !== $current) {
                    $db->prepare('INSERT INTO history(content) VALUES (?)')->execute([$current]);
                    put($db, 'published', $next);
                }
                if ($action === 'publish') $db->exec("DELETE FROM settings WHERE key='draft'");
            });
            if ($saveRequest) {
                http_response_code(204);
                exit;
            }
            $_SESSION['notice'] = match ($action) {
                'draft' => 'Taslak kaydedildi. Yayındaki içerik değişmedi.',
                'publish' => 'Taslak yayımlandı.',
                'restore' => 'Önceki sürüm yeniden yayımlandı.',
                default => '',
            };
        }
        $page = input('page');
        $anchor = isset(GROUPS[$page]) || in_array($page, ['preview', 'history', 'password'], true) ? '#' . $page : '';
        header('Location: /admin/' . $anchor, true, 303);
        exit;
    } catch (DomainException | PDOException $exception) {
        $error = $exception instanceof DomainException ? $exception->getMessage() : 'İşlem kaydedilemedi. Lütfen tekrar deneyin.';
        if ($saveRequest || isset($_GET['upload'])) {
            http_response_code($exception instanceof DomainException ? 422 : 500);
            header('Content-Type: text/plain; charset=utf-8');
            exit($error);
        }
    }
}
$csrf = '<input type="hidden" name="csrf" value="' . e($_SESSION['csrf']) . '">';
$content = settings($db, get($db, 'draft') !== '' ? 'draft' : 'published');
?>
<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Otel Yönetimi</title><link rel="stylesheet" href="panel.css?v=<?= filemtime(__DIR__ . '/panel.css') ?>"><script src="panel.js?v=<?= filemtime(__DIR__ . '/panel.js') ?>" defer></script></head>
<body class="<?= $signedIn ? 'dashboard' : 'guest' ?>"><aside class="sidebar"><a class="brand" href="/admin/">Osmaniye<br>Butik Otel</a>
<?php if ($signedIn): ?><button type="button" id="menu-toggle" aria-expanded="false" aria-controls="sidebar-links">Yönetim menüsü</button>
<div id="sidebar-links"><nav aria-label="Yönetim">
<?php $icons = ['home'=>'⌂','galleries'=>'▧','menu'=>'☰','buttons'=>'↗','contact'=>'✉','seo'=>'⌕','preview'=>'↗','history'=>'↶','password'=>'♙']; ?>
<?php foreach (GROUPS + ['preview'=>'Önizleme','history'=>'Sürüm geçmişi','password'=>'Şifre'] as $id => $label): ?>
<a href="#<?= $id ?>"><span aria-hidden="true"><?= $icons[$id] ?></span><?= e($label) ?></a>
<?php endforeach; ?></nav>
<form method="post" data-confirm="Oturumu kapatmak istediğinizden emin misiniz?"><?= $csrf ?><button name="action" value="logout">Çıkış</button></form></div><?php endif; ?>
</aside><main>
<?php if ($signedIn): $hasDraft = get($db, 'draft') !== ''; ?>
<div class="toolbar">
<p id="draft-status" role="status"><?= e($notice !== '' ? $notice : ($hasDraft ? 'Kayıtlı taslak var. Ziyaretçiler yayındaki sürümü görüyor.' : 'Yayındaki içerik gösteriliyor. Kayıtlı taslak yok.')) ?></p>
<a class="button" href="#preview"><span class="button-icon" aria-hidden="true">◉</span>Önizle</a>
<button form="editor" name="action" value="draft"><span class="button-icon" aria-hidden="true">▤</span>Taslağı kaydet</button>
<form method="post" data-confirm="Kayıtlı taslak ziyaretçilere gösterilsin mi?"><?= $csrf ?>
<input type="hidden" name="page"><button class="publish" name="action" value="publish" <?= $hasDraft ? '' : 'disabled' ?>><span class="button-icon" aria-hidden="true">↥</span>Taslağı yayımla</button></form>
</div>
<progress id="media-progress" max="100" aria-label="Medya yükleme ilerlemesi" hidden></progress><p id="media-status" role="status"></p>
<?php else: ?><h1>Otel yönetimi</h1><?php endif; ?>
<?php if ($error !== ''): ?><p role="alert"><?= e($error) ?></p><?php endif; ?>
<?php if (!$signedIn && $notice !== ''): ?><p role="status"><?= e($notice) ?></p><?php endif; ?>
<?php if ($signedIn): ?>
<form id="editor" method="post"><?= $csrf ?><input type="hidden" name="page">
<?php foreach (GROUPS as $id => $group): ?>
<div data-page="<?= $id ?>" <?= $id === 'galleries' ? '' : 'hidden' ?>><h1><?= e($group) ?></h1>
<?php if ($id === 'buttons'): ?><p class="subtitle">Numaraları, hazır WhatsApp mesajını ve yol tarifi bağlantısını <a href="#contact">İletişim</a> bölümünden düzenleyin.</p><?php endif; ?>
<?php if ($id === 'galleries'): ?>
<p class="subtitle">Otel ve düğün salonu fotoğrafları</p>
<div class="gallery-tabs" aria-label="Galeriler">
<button type="button" data-gallery-tab="rooms" aria-pressed="true">Butik Otel</button>
<button type="button" data-gallery-tab="hall" aria-pressed="false">Düğün Salonu</button>
</div>
<section>
<div class="photo-upload"><button type="button" id="add-photo">＋ Fotoğraf ekle</button>
<small>JPEG, PNG veya WebP · En fazla <?= e(mediaLimitLabel(false)) ?> MiB</small></div>
<div id="photo-list" class="photo-list"></div>
<?php foreach (PHOTOS as $key => $defaults): ?>
<input type="hidden" name="<?= $key ?>Photos" value="<?= e(json_encode($content[$key . 'Photos'] ?? $defaults, JSON_THROW_ON_ERROR)) ?>">
<?php endforeach; ?>
</section>
<section><h2>Tanıtım videosu</h2>
<?php $videoSrc = $content['videoSrc'] ?? ORIGINAL_VIDEO; ?>
<div class="video-card"><video id="video-preview" controls playsinline preload="metadata" src="<?= e(str_starts_with($videoSrc, '/') ? $videoSrc : '../' . $videoSrc) ?>" <?= $videoSrc === ORIGINAL_VIDEO ? 'poster="../' . e(ORIGINAL_HERO) . '"' : '' ?>></video>
<div><button type="button" id="change-video"><span class="button-icon" aria-hidden="true">▷</span>Video değiştir</button>
<small>MP4 (H.264 önerilir) · En fazla <?= e(mediaLimitLabel(true)) ?> MiB</small></div></div>
<input type="hidden" name="videoSrc" value="<?= e($videoSrc) ?>">
</section>
<?php else: ?><section class="fields">
<?php foreach (FIELDS as $key => $field): if ($field[0] !== $group) continue; ?>
<div><label><?= e($field[1]) ?><textarea maxlength="1000" rows="<?= in_array($key, ['address', 'brandName', 'description', 'message'], true) ? 3 : 2 ?>" name="<?= e($key) ?>"><?= e($content[$key]) ?></textarea></label>
<?php if (isset(NAV_TARGETS[$key])): ?>
<label>Hedef<input name="<?= $key ?>Target" value="<?= e($content[$key . 'Target'] ?? NAV_TARGETS[$key]) ?>" required></label>
<label>Sıra<input type="number" name="<?= $key ?>Order" value="<?= (int) ($content[$key . 'Order'] ?? array_search($key, array_keys(NAV_TARGETS), true) + 1) ?>" required></label>
<label class="check"><input type="checkbox" name="<?= $key ?>Visible" value="1" <?= ($content[$key . 'Visible'] ?? true) ? 'checked' : '' ?>> Menüde göster</label>
<?php endif; ?></div>
<?php endforeach; ?>
<?php if ($id === 'home'): $heroSrc = $content['heroSrc'] ?? ORIGINAL_HERO; ?>
<div><h2>Ana görsel</h2><img id="hero-preview" class="hero-preview" src="<?= e(str_starts_with($heroSrc, '/') ? $heroSrc : '../' . $heroSrc) ?>" alt="Ana görsel önizlemesi">
<input type="hidden" name="heroSrc" value="<?= e($heroSrc) ?>">
<button type="button" id="change-hero">Ana görseli değiştir</button>
<small>JPEG, PNG veya WebP · En fazla <?= e(mediaLimitLabel(false)) ?> MiB</small></div>
<?php endif; ?>
</section><?php endif; ?></div>
<?php endforeach; ?>
<input type="file" id="media-picker" hidden>
</form><section id="preview" data-page="preview" hidden><h2>Site önizlemesi</h2><p>Kayıtlı taslak gösterilir. Taslak yoksa yayındaki içerik gösterilir.</p>
<button type="button" data-width="100%" aria-pressed="true">Masaüstü</button> <button type="button" data-width="390px" aria-pressed="false">Mobil</button>
<div class="preview-viewport"><iframe title="Site içeriği önizlemesi" data-src="/?hotel-preview=1" sandbox="allow-scripts allow-same-origin"></iframe></div></section>
<section id="history" data-page="history" hidden><h2>Sürüm geçmişi</h2>
<?php foreach ($db->query('SELECT id,created FROM history ORDER BY id DESC LIMIT 30') as $row): ?>
<form method="post" data-confirm="Bu sürüm ziyaretçilere gösterilsin mi?"><?= $csrf ?>
<input type="hidden" name="revision" value="<?= (int) $row['id'] ?>">
<button name="action" value="restore"><?= e($row['created']) ?> UTC sürümünü geri yükle</button></form>
<?php endforeach; ?></section>
<?php else: ?>
<section id="login"><h2>Yönetici girişi</h2><form method="post"><?= $csrf ?>
<label>Kullanıcı adı<input name="username" autocomplete="username" required></label>
<label>Şifre<input type="password" name="password" autocomplete="current-password" required></label>
<button name="action" value="login">Giriş yap</button></form>
<form method="post"><?= $csrf ?>
<?php if (get($db, 'password') === ''): ?>
<button name="action" value="setup-email">Şifre belirle</button>
<?php else: ?>
<button name="action" value="recover-email">Şifremi unuttum</button>
<?php endif; ?>
</form></section>
<?php endif; ?>
<section id="password" data-page="password" hidden><h2><?= $signedIn ? 'Şifreyi değiştir' : 'Şifrenizi belirleyin' ?></h2>
<form method="post"><?= $csrf ?>
<?php if ($signedIn): ?><label>Mevcut şifre<input type="password" name="current" autocomplete="current-password" required></label>
<?php else: ?><input type="hidden" name="token"><?php endif; ?>
<label>Yeni şifre<input type="password" name="password" autocomplete="new-password" minlength="14" maxlength="512" required></label>
<label>Yeni şifre tekrar<input type="password" name="repeat" autocomplete="new-password" minlength="14" maxlength="512" required></label>
<button name="action" value="password">Şifreyi kaydet</button></form></section>
</main></body></html>
