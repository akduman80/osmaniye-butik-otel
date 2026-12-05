<?php
const ORIGINAL_VIDEO = 'Osmaniye%20Butik%20Otel%20ve%20Dugun%20Salonu%20-%20Tanitim%20%28sesli%29%20%281%29.mp4';
const ORIGINAL_HERO = 'IMG_20261204_135109.jpg';
const PHOTOS = [
    'rooms' => [
        ['src' => 'IMG-20261204-WA0014.jpg', 'alt' => 'İki ayrı yataklı otel odası'],
        ['src' => 'IMG-20261204-WA0015.jpg', 'alt' => 'Otel odası'],
    ],
    'hall' => [
        ['src' => 'IMG-20261204-WA0021.jpg', 'alt' => 'Masalar ve beyaz sandalyelerle düğün salonu'],
        ['src' => 'IMG-20261204-WA0018.jpg', 'alt' => 'Düğün salonu'],
    ],
];
const MEDIA_TYPES = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'mp4' => 'video/mp4'];

function privateDir(): string {
    return getenv('HOTEL_ADMIN_DATA') ?: dirname(__DIR__, 2) . '/hotel-admin-private';
}

function mediaLimit(bool $video): int {
    $limits = [$video ? 200 * 1024 * 1024 : 12 * 1024 * 1024];
    foreach (['upload_max_filesize', 'post_max_size'] as $setting) {
        $size = ini_parse_quantity(ini_get($setting));
        if ($size > 0) $limits[] = max(0, $size - ($setting === 'post_max_size' ? 65536 : 0));
    }
    return min($limits);
}

function mediaLimitLabel(bool $video): string {
    $hundredths = intdiv(mediaLimit($video) * 100, 1024 * 1024);
    return number_format($hundredths / 100, 2, ',', '');
}

function mediaPath(string $id): ?string {
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp|mp4)$/D', $id)) return null;
    return privateDir() . '/media/' . $id;
}

function validMedia(string $src, bool $video): bool {
    if ($video && $src === ORIGINAL_VIDEO) return true;
    if (!$video && ($src === ORIGINAL_HERO || in_array($src, array_column(array_merge(...array_values(PHOTOS)), 'src'), true))) return true;
    $prefix = '/admin/?media=';
    if (!str_starts_with($src, $prefix)) return false;
    $path = mediaPath(substr($src, strlen($prefix)));
    return $path !== null && str_ends_with($path, '.mp4') === $video && is_file($path);
}

function uploadMedia(): string {
    $file = $_FILES['media'] ?? [];
    $video = input('kind') === 'video';
    if (($file['error'] ?? null) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'] ?? '')) {
        throw new DomainException('Dosya yüklenemedi; dosyayı ve boyut sınırını kontrol edin.');
    }
    if ($file['size'] <= 0 || $file['size'] > mediaLimit($video)) {
        throw new DomainException('Dosya boyutu izin verilen sınırı aşıyor.');
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $extension = array_search($mime, MEDIA_TYPES, true);
    if (!$extension || ($extension === 'mp4') !== $video ||
        (!$video && (getimagesize($file['tmp_name'])['mime'] ?? '') !== $mime)) {
        throw new DomainException('Geçersiz dosya türü. Fotoğraf: JPEG, PNG veya WebP; video: MP4.');
    }
    $id = bin2hex(random_bytes(16)) . '.' . $extension;
    $path = mediaPath($id);
    $directory = dirname($path);
    if ((!is_dir($directory) && !@mkdir($directory, 0700) && !is_dir($directory)) || is_link($directory) ||
        !@move_uploaded_file($file['tmp_name'], $path)) {
        throw new DomainException('Dosya kaydedilemedi.');
    }
    return '/admin/?media=' . $id;
}

function saveMediaFields(array &$content): void {
    foreach (array_keys(PHOTOS) as $key) {
        if (!isset($_POST[$key . 'Photos'])) continue;
        $photos = json_decode(input($key . 'Photos'), true);
        if (!is_array($photos) || !array_is_list($photos) || count($photos) > 100) {
            throw new DomainException('Galeri en fazla 100 fotoğraf içerebilir.');
        }
        foreach ($photos as $photo) {
            if (!is_string($photo['src'] ?? null) || !validMedia($photo['src'], false) ||
                !is_string($photo['alt'] ?? null) || strlen($photo['alt']) > 800 || !preg_match('//u', $photo['alt'])) {
                throw new DomainException('Fotoğraf veya alternatif metin geçersiz.');
            }
        }
        $content[$key . 'Photos'] = $photos;
    }
    if (isset($_POST['videoSrc'])) {
        if (!validMedia(input('videoSrc'), true)) throw new DomainException('Video geçersiz.');
        $content['videoSrc'] = input('videoSrc');
    }
    if (isset($_POST['heroSrc'])) {
        if (!validMedia(input('heroSrc'), false)) throw new DomainException('Ana görsel geçersiz.');
        $content['heroSrc'] = input('heroSrc');
    }
}

function serveMedia(string $id, PDO $db, bool $signedIn): never {
    $path = mediaPath($id);
    if (!$path || !is_file($path) || (!$signedIn && !publishedMedia($db, '/admin/?media=' . $id))) {
        http_response_code(404);
        exit;
    }
    $size = filesize($path);
    $start = 0;
    $end = $size - 1;
    header('Content-Type: ' . MEDIA_TYPES[pathinfo($path, PATHINFO_EXTENSION)]);
    header('Accept-Ranges: bytes');
    $range = $_SERVER['HTTP_RANGE'] ?? '';
    if ($range !== '') {
        if (!preg_match('/^bytes=(\d*)-(\d*)$/D', $range, $parts) || ($parts[1] === '' && $parts[2] === '')) {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            exit;
        }
        if ($parts[1] === '') {
            $start = max(0, $size - (int) $parts[2]);
        } else {
            $start = (int) $parts[1];
            if ($parts[2] !== '') $end = min($end, (int) $parts[2]);
        }
        if ($start > $end) {
            http_response_code(416);
            header("Content-Range: bytes */$size");
            exit;
        }
        http_response_code(206);
        header("Content-Range: bytes $start-$end/$size");
    }
    $remaining = $end - $start + 1;
    header('Content-Length: ' . $remaining);
    if ($_SERVER['REQUEST_METHOD'] === 'HEAD') exit;
    $file = fopen($path, 'rb');
    fseek($file, $start);
    while ($remaining > 0 && !feof($file)) {
        $chunk = fread($file, min($remaining, 65536));
        if ($chunk === false || $chunk === '') break;
        echo $chunk;
        $remaining -= strlen($chunk);
    }
    fclose($file);
    exit;
}

function publishedMedia(PDO $db, string $src): bool {
    $content = json_decode(get($db, 'published'), true) ?: [];
    if (($content['videoSrc'] ?? null) === $src || ($content['heroSrc'] ?? null) === $src) return true;
    foreach (array_keys(PHOTOS) as $key) {
        if (in_array($src, array_column($content[$key . 'Photos'] ?? [], 'src'), true)) return true;
    }
    return false;
}
