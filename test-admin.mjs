import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';

const socket = createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const host = '127.0.0.1:' + socket.address().port;
await new Promise(resolve => socket.close(resolve));
const privateDir = await mkdtemp(join(tmpdir(), 'hotel-admin-test-'));
const env = {...process.env, HOTEL_ADMIN_DATA: privateDir, HOTEL_LOCAL_TEST: '1'};
const args = process.argv.slice(2);
const server = spawn('php', [...args, '-S', host], {env, stdio: 'ignore'});
const base = 'http://' + host + '/admin/';
let cookie = '';
let csrf = '';
async function request(path = '', values) {
    const response = await fetch(base + path, {
        redirect: 'manual',
        headers: cookie ? {cookie} : {},
        body: values && new URLSearchParams({...values, csrf}),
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
try {
    for (let i = 0; i < 30; i++) {
        try { await request('?view=published'); break; } catch { await delay(100); }
    }
    assert.equal((await request('?view=draft')).status, 403);
    assert.deepEqual(await (await request('?view=published')).json(), {});
    await form();
    assert.equal((await request('', {action: 'publish'})).status, 403);
    const setup = spawnSync('php', [...args, 'admin/index.php', 'setup'], {env, encoding: 'utf8'});
    assert.equal(setup.status, 0, setup.stderr);
    const token = setup.stdout.match(/#([a-f0-9]{64})/)[1];
    const password = 'Local-only-test-password-53';
    assert.equal((await request('', {action: 'password', token, password, repeat: password})).status, 303);
    await form();
    assert.equal((await request('', {action: 'password', token, password, repeat: password})).status, 200);
    assert.equal((await request('', {action: 'login', username: 'osmaniyebutikotel', password})).status, 303);
    const html = await form();
    const fields = Object.fromEntries([...html.matchAll(/<textarea[^>]+name="(\w+)">([^<]*)<\/textarea>/g)]
        .map(([, key, value]) => [key, value.replaceAll('&amp;', '&')]));
    fields.hero = 'Yerel taslak';
    assert.equal((await request('', {...fields, action: 'draft'})).status, 303);
    assert.equal((await (await request('?view=draft')).json()).hero, fields.hero);
    assert.deepEqual(await (await request('?view=published')).json(), {});
    assert.equal((await request('', {action: 'publish'})).status, 303);
    assert.equal((await (await request('?view=published')).json()).hero, fields.hero);
    assert.equal((await request('', {action: 'restore', revision: '1'})).status, 303);
    assert.deepEqual(await (await request('?view=published')).json(), {});
    assert.equal((await request('', {action: 'logout'})).status, 303);
    assert.equal((await request('?view=draft')).status, 403);
    console.log('Admin: kurulum, token tekrarı, giriş, yetkisiz istek, taslak, yayın, geri alma ve çıkış doğrulandı.');
} finally {
    const closed = new Promise(resolve => server.once('close', resolve));
    if (server.kill()) await closed;
    await rm(privateDir, {recursive: true, force: true});
}
