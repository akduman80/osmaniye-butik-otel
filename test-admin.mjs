import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtemp, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {randomBytes} from 'node:crypto';

const socket = createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const host = '127.0.0.1:' + socket.address().port;
await new Promise(resolve => socket.close(resolve));
const privateDir = await mkdtemp(join(tmpdir(), 'hotel-admin-test-'));
const env = {...process.env, HOTEL_ADMIN_DATA: privateDir, HOTEL_LOCAL_TEST: '1'};
const args = ['-d', 'upload_max_filesize=64M', '-d', 'post_max_size=72M', ...process.argv.slice(2)];
const server = spawn('php', [...args, '-S', host], {env, stdio: 'ignore'});
const base = 'http://' + host + '/admin/';
let cookie = '';
let csrf = '';
async function request(path = '', values) {
    const response = await fetch(base + path, {
        redirect: 'manual',
        headers: cookie ? {cookie} : {},
        body: values instanceof FormData ? values : values && new URLSearchParams({...values, csrf}),
        method: values ? 'POST' : 'GET',
    });
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return response;
}
async function form() {
    const response = await request();
    assert.equal(response.status, 200);
    const html = await response.text();
    csrf = html.match(/name="csrf" value="([a-f0-9]+)"/)[1];
    return html;
}
async function upload(kind, bytes, name, token = csrf) {
    const data = new FormData();
    data.set('csrf', token);
    data.set('action', 'upload');
    data.set('kind', kind);
    data.set('media', new Blob([bytes]), name);
    return request('?upload=1', data);
}
try {
    for (let i = 0; i < 30; i++) {
        try { await request('?view=published'); break; } catch { await delay(100); }
    }
    assert.equal((await request('?view=draft')).status, 403);
    assert.deepEqual(await (await request('?view=published')).json(), {});
    const legacy = {footer: 'Önceki sürümün alt bilgisi'};
    const seed = spawnSync('php', [...args, '-r',
        '$db = new PDO("sqlite:" . getenv("HOTEL_ADMIN_DATA") . "/hotel.sqlite"); ' +
        '$db->prepare("INSERT INTO settings (key,value) VALUES (?,?)")->execute(["published", $argv[1]]);',
    JSON.stringify(legacy)], {env, encoding: 'utf8'});
    assert.equal(seed.status, 0, seed.stderr);
    const image = await readFile('IMG-20261204-WA0014.jpg');
    await form();
    assert.equal((await request('', {action: 'draft', hero: 'Yetkisiz düzenleme'})).status, 403);
    assert.equal((await request('', {action: 'publish'})).status, 403);
    assert.equal((await request('', {action: 'restore', revision: '1'})).status, 403);
    assert.equal((await upload('photo', image, 'photo.jpg')).status, 403);
    const setup = spawnSync('php', [...args, 'admin/index.php', 'setup'], {env, encoding: 'utf8'});
    assert.equal(setup.status, 0, setup.stderr);
    const token = setup.stdout.match(/#([a-f0-9]{64})/)[1];
    const password = 'Local-test-1-' + randomBytes(20).toString('hex');
    assert.equal((await request('', {action: 'password', token, password, repeat: password})).status, 303);
    await form();
    assert.equal((await request('', {action: 'password', token, password, repeat: password})).status, 200);
    assert.equal((await request('', {action: 'login', username: 'osmaniyebutikotel', password})).status, 303);
    const html = await form();
    assert.match(html, /Önceki sürümün alt bilgisi/);
    assert.match(html, /IMG-20261204-WA0014\.jpg/);
    const fields = Object.fromEntries([...html.matchAll(/<textarea[^>]+name="(\w+)">([^<]*)<\/textarea>/g)]
        .map(([, key, value]) => [key, value.replaceAll('&amp;', '&')]));
    fields.hero = 'Yerel taslak';
    assert.equal((await request('', {...fields, action: 'draft'})).status, 303);
    assert.equal((await (await request('?view=draft')).json()).hero, fields.hero);
    assert.deepEqual(await (await request('?view=published')).json(), legacy);
    assert.equal((await request('', {action: 'publish'})).status, 303);
    assert.equal((await (await request('?view=published')).json()).hero, fields.hero);
    const roomUpload = await upload('photo', image, 'room.jpg');
    assert.equal(roomUpload.status, 200);
    const room = {...await roomUpload.json(), alt: 'Yerel oda'};
    const hallUpload = await upload('photo', image, 'hall.jpg');
    assert.equal(hallUpload.status, 200);
    const hall = {...await hallUpload.json(), alt: 'Yerel salon'};
    assert.notEqual(room.src, hall.src);
    assert.equal((await fetch('http://' + host + room.src)).status, 404);
    const movie = (await readdir('.')).find(name => name.endsWith('.mp4'));
    const videoUpload = await upload('video', await readFile(movie), 'video.mp4');
    assert.equal(videoUpload.status, 200);
    const {src: videoSrc} = await videoUpload.json();
    assert.equal((await upload('video', image, 'wrong.mp4')).status, 422);
    assert.equal((await upload('photo', Buffer.alloc(13 * 1024 * 1024), 'big.jpg')).status, 422);
    assert.equal((await upload('photo', image, 'csrf.jpg', 'wrong')).status, 403);
    const originalPhoto = {src: 'IMG-20261204-WA0015.jpg', alt: 'Mevcut oda'};
    const mediaFields = {roomsPhotos: JSON.stringify([room, originalPhoto]), hallPhotos: JSON.stringify([hall]), videoSrc};
    assert.equal((await request('', {...mediaFields, action: 'draft'})).status, 303);
    assert.deepEqual((await (await request('?view=draft')).json()).roomsPhotos, [room, originalPhoto]);
    assert.equal((await (await request('?view=draft')).json()).videoSrc, videoSrc);
    assert.equal((await fetch('http://' + host + videoSrc)).status, 404);
    assert.equal((await request('', {action: 'publish'})).status, 303);
    if (process.env.HOTEL_BROWSER_CHECK) await (await import('./.local-browser-check.mjs')).default(host, cookie);
    const movieRange = await fetch('http://' + host + videoSrc, {headers: {Range: 'bytes=0-31'}});
    assert.equal(movieRange.status, 206);
    assert.equal((await movieRange.arrayBuffer()).byteLength, 32);
    assert.equal((await fetch('http://' + host + room.src)).status, 200);
    const replacement = await upload('photo', image, 'replacement.jpg');
    assert.equal(replacement.status, 200);
    const replaced = {...await replacement.json(), alt: 'Değiştirilen oda'};
    assert.equal((await request('', {action: 'draft', roomsPhotos: JSON.stringify([originalPhoto, replaced]), hallPhotos: '[]'})).status, 303);
    assert.deepEqual((await (await request('?view=draft')).json()).roomsPhotos, [originalPhoto, replaced]);
    assert.equal((await request('', {action: 'publish'})).status, 303);
    assert.equal((await fetch('http://' + host + hall.src)).status, 404);
    const latest = (await form()).match(/name="revision" value="(\d+)"/)[1];
    assert.equal((await request('', {action: 'restore', revision: latest})).status, 303);
    const restored = await (await request('?view=published')).json();
    assert.deepEqual(restored.hallPhotos, [hall]);
    assert.equal(restored.videoSrc, videoSrc);
    assert.equal((await fetch('http://' + host + hall.src)).status, 200);
    assert.equal((await request('', {action: 'restore', revision: '1'})).status, 303);
    assert.deepEqual(await (await request('?view=published')).json(), legacy);
    assert.equal((await request('', {action: 'logout'})).status, 303);
    assert.equal((await request('?view=draft')).status, 403);
    assert.match(await form(), /Şifremi unuttum/);
    const recovery = spawnSync('php', [...args, 'admin/index.php', 'recover'], {env, encoding: 'utf8'});
    assert.equal(recovery.status, 0, recovery.stderr);
    const recoveryToken = recovery.stdout.match(/#([a-f0-9]{64})/)[1];
    const recoveredPassword = 'Local-recovery-1-' + randomBytes(20).toString('hex');
    assert.equal((await request('', {action: 'password', token: recoveryToken, password: recoveredPassword, repeat: recoveredPassword})).status, 303);
    await form();
    assert.equal((await request('', {action: 'login', username: 'osmaniyebutikotel', password: recoveredPassword})).status, 303);
    console.log('Admin: kurulum, yerel şifre kurtarma, token tekrarı, oturum ve CSRF; eski veri, taslak, yayın ve geri alma; iki galeri, sıralama, değiştirme, kaldırma, MP4 byte-range, geçersiz ve büyük dosya doğrulandı.');
} finally {
    const closed = new Promise(resolve => server.once('close', resolve));
    if (server.kill()) await closed;
    await rm(privateDir, {recursive: true, force: true});
}
