import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, readdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
export default async function (host, cookie) {
    const url = 'http://' + host;
    const profile = await mkdtemp(join(tmpdir(), 'hotel-chrome-'));
    const chrome = spawn(process.env.HOTEL_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], {stdio:'ignore', windowsHide:true});
    let ws;
    try {
        let port;
        for (let i=0;i<100&&!port;i++) {
            try { port = (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]; }
            catch { await delay(100); }
        }
        const [tab] = await (await fetch('http://127.0.0.1:'+port+'/json')).json();
        ws = new WebSocket(tab.webSocketDebuggerUrl);
        await new Promise((resolve,reject) => {ws.onopen=resolve;ws.onerror=reject;});
        let id=0;
        const pending=new Map();
        ws.onmessage = ({data}) => {
            const entry=JSON.parse(data);
            if (entry.method === 'Page.javascriptDialogOpening') {
                void send('Page.handleJavaScriptDialog', {accept: true});
                return;
            }
            if (!pending.has(entry.id)) return;
            const [resolve,reject]=pending.get(entry.id);
            pending.delete(entry.id);
            if (entry.error) reject(entry.error); else resolve(entry.result);
        };
        function send(method,params={}) {
            return new Promise((resolve,reject) => {
                pending.set(++id,[resolve,reject]);
                ws.send(JSON.stringify({id,method,params}));
            });
        }
        async function run(expression) {
            const result=await send('Runtime.evaluate',{expression, returnByValue:true,awaitPromise:true});
            if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
            return result.result.value;
        }
        async function until(expression) {
            for (let i=0;i<100;i++) {
                try { if (await run(expression)) return; } catch {}
                await delay(100);
            }
            throw Error('UI condition not met: '+expression);
        }
        async function open(path) { await send('Page.navigate',{url:url+path}); }
        async function chooseFile(control, path) {
            await run(`document.querySelector(${JSON.stringify(control)}).click()`);
            const {root} = await send('DOM.getDocument');
            const {nodeId} = await send('DOM.querySelector', {nodeId: root.nodeId, selector: '#media-picker'});
            await send('DOM.setFileInputFiles', {nodeId, files: [resolve(path)]});
        }
        async function screenshot(name) {
            if (!process.env.HOTEL_SCREENSHOTS) return;
            const {data} = await send('Page.captureScreenshot', {format: 'png'});
            await writeFile(join(process.env.HOTEL_SCREENSHOTS, name + '.png'), Buffer.from(data, 'base64'));
        }
        await send('Network.enable');
        await send('Page.enable');
        await send('Page.setInterceptFileChooserDialog', {enabled: true});
        const [name,value] = cookie.split('=');
        await send('Network.setCookie',{name,value,url:url+'/admin/',path:'/admin/',secure:true});
        await send('Emulation.setDeviceMetricsOverride',{width:1152,height:768,deviceScaleFactor:1,mobile:false});
        await open('/admin/');
        await until('document.querySelectorAll(".photo img").length === 2 && document.querySelector(".photo img").naturalWidth > 0');
        await screenshot('otel-panel-masaustu');
        await run('document.querySelector("[data-gallery-tab=hall]").click()');
        await until('document.querySelectorAll(".photo img").length === 1');
        await run('document.querySelector(".photo-tools button:last-child").click()');
        assert.equal(await run('document.activeElement.value'), 'Yerel salon');
        await until('document.querySelector("video").readyState >= 1');
        await run('location.hash = "preview"');
        await until('document.querySelector("iframe").contentDocument?.querySelector(".hero h1")?.textContent === "Yerel taslak"');
        await run(`document.querySelector('[data-width="390px"]').click()`);
        assert.equal(await run('document.querySelector("iframe").classList.contains("mobile")'),true);
        await run('document.querySelector("iframe").contentDocument.querySelector(".hero h1").click()');
        await until('location.hash === "#home" && document.activeElement.name === "hero"');
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await run('document.querySelector("#menu-toggle").click()');
        assert.equal(await run('document.querySelector("#menu-toggle").getAttribute("aria-expanded")'),'true');
        await run(`document.querySelector('a[href="#galleries"]').click()`);
        await until('location.hash === "#galleries" && document.querySelector("#menu-toggle").getAttribute("aria-expanded") === "false"');
        await run('window.scrollTo(0, 0)');
        assert.equal(await run('document.documentElement.scrollWidth <= 390'),true);
        await screenshot('otel-panel-mobil');
        await open('/');
        await until('document.querySelector(".hero h1")?.textContent === "Yerel taslak"');
        assert.equal(await run('document.documentElement.scrollWidth <= 390'),true);
        await run(`document.querySelector('nav a[href="#odalar"]').click();document.querySelector('.gallery-grid button').click()`);
        assert.equal(await run('document.querySelector(".lightbox").open'),true);
        await run('document.querySelector("#next").click()');
        assert.equal(await run('document.querySelector("#counter").textContent'),'2 / 2');
        await run(`document.querySelector('.lightbox').close();document.querySelector('.gallery').close();document.querySelector('nav a[href="#iletisim"]').click()`);
        assert.equal(await run('location.hash'),'#iletisim');
        assert.deepEqual(await run('[...document.querySelectorAll(".fixed a, .contact a[href^=mailto]")].map(a=>a.href)'),[
            'mailto:osmaniyebutikotel@gmail.com','https://maps.app.goo.gl/sg1k3vLRTHmDzYuS8',
            'tel:+903287770069','tel:+905419034643','https://wa.me/905419034643']);
        await run('document.querySelector("summary").click();document.querySelector("video").load()');
        await until('document.querySelector("video").readyState >= 2');
        await run('document.querySelector("video").muted = true; void document.querySelector("video").play().catch(console.error)');
        await until('document.querySelector("video").currentTime > 0.1');
        await run('document.querySelector("video").pause()');
        await send('Emulation.setDeviceMetricsOverride',{width:1152,height:768,deviceScaleFactor:1,mobile:false});
        assert.equal(await run('document.documentElement.scrollWidth <= 1152'),true);
        await open('/admin/#galleries');
        await until('document.querySelectorAll(".photo").length === 2');
        await chooseFile('#add-photo', 'IMG-20261204-WA0015.jpg');
        await until('document.querySelectorAll(".photo").length === 3');
        await run('document.querySelector(".photo:last-child .photo-tools button:first-child").click()');
        await run('document.querySelector(".photo:nth-child(2) .photo-tools button:last-child").click()');
        await chooseFile('.photo:nth-child(2) .photo-edit button:first-of-type', 'IMG-20261204-WA0014.jpg');
        await until('document.querySelector("#media-progress").hidden && document.querySelector("#media-status").textContent.includes("Dosya yüklendi")');
        await run('document.querySelector(".photo:nth-child(2) .photo-tools button:last-child").click()');
        await run('document.querySelector(".photo:nth-child(2) .photo-edit button:last-of-type").click()');
        await until('document.querySelectorAll(".photo").length === 2');
        await run('document.querySelector("[data-gallery-tab=hall]").click()');
        await chooseFile('#add-photo', 'IMG-20261204-WA0021.jpg');
        await until('document.querySelectorAll(".photo").length === 2');
        const previousVideo = await run('document.querySelector("#video-preview").src');
        await chooseFile('#change-video', 'IMG-20261204-WA0014.jpg');
        await until('document.querySelector("#media-status").textContent.includes("Geçersiz dosya")');
        assert.equal(await run('document.querySelector("#video-preview").src'), previousVideo);
        await chooseFile('#change-video', (await readdir('.')).find(name => name.endsWith('.mp4')));
        await until('document.querySelector("#media-status").textContent.includes("Dosya yüklendi")');
        assert.notEqual(await run('document.querySelector("#video-preview").src'), previousVideo);
        await until('document.querySelector("#video-preview").readyState >= 2');
        await run(`for (const [name, value] of Object.entries(${JSON.stringify({
            hero: 'Chrome yayını', phone1: '0328 555 00 69', phone2: '0541 555 46 43',
            email: 'yerel@example.test', map: 'https://example.test/yol', whatsapp: '0541 555 46 43',
            message: 'Merhaba, bilgi alabilir miyim?', title: 'Yerel SEO', description: 'Yerel açıklama',
            contactNavOrder: '1', homeNavOrder: '4',
        })})) {
            const field = document.querySelector('#editor').elements[name];
            field.value = value;
            field.dispatchEvent(new Event('input', {bubbles: true}));
        }
        document.querySelector('#editor').elements.homeNavVisible.checked = false;
        document.querySelector('[form=editor]').click()`);
        await until('document.querySelector("#draft-status").textContent.startsWith("Taslak kaydedildi")');
        assert.equal(await run('fetch("/admin/?view=published").then(response => response.json()).then(content => content.hero)'), 'Yerel taslak');
        await run('location.hash = "preview"');
        await until('document.querySelector("iframe").contentDocument?.querySelector(".hero h1")?.textContent === "Chrome yayını"');
        await until(`document.querySelector('iframe').contentDocument.querySelector('video').src !== ${JSON.stringify(previousVideo)}`);
        await run('document.querySelector(".publish").click()');
        await until('document.body.textContent.includes("Taslak yayımlandı.")');
        await open('/');
        await until('document.querySelector(".hero h1")?.textContent === "Chrome yayını"');
        assert.equal(await run('document.title'), 'Yerel SEO');
        assert.equal(await run('document.querySelector("meta[name=description]").content'), 'Yerel açıklama');
        assert.equal(await run('document.querySelector("nav a").hash'), '#iletisim');
        assert.equal(await run('document.querySelector("nav a[href=\\"#anasayfa\\"]").hidden'), true);
        assert.deepEqual(await run(`(() => {
            const targets = [];
            for (const link of document.querySelectorAll('.actions a, .contact a')) {
                link.addEventListener('click', event => { event.preventDefault(); targets.push(link.href); }, {once: true});
                link.click();
            }
            return targets;
        })()`), [
            'https://example.test/yol', 'tel:+903285550069', 'tel:+905415554643',
            'https://wa.me/905415554643?text=Merhaba%2C%20bilgi%20alabilir%20miyim%3F',
            'https://example.test/yol', 'tel:+903285550069', 'tel:+905415554643', 'mailto:yerel@example.test',
            'https://example.test/yol', 'https://example.test/yol', 'tel:+903285550069', 'tel:+905415554643',
            'https://wa.me/905415554643?text=Merhaba%2C%20bilgi%20alabilir%20miyim%3F',
        ]);
        await open('/admin/#history');
        await until('document.querySelector("#history button")');
        await run('document.querySelector("#history button").click()');
        await until('document.body.textContent.includes("Önceki sürüm yeniden yayımlandı.")');
        await open('/');
        await until('document.querySelector(".hero h1")?.textContent === "Yerel taslak"');
        assert.equal(await run('document.querySelector("video").src'), previousVideo);
        console.log('Chrome: masaüstü/mobil panel ve site, iki galeri, MP4 yükleme ve oynatma verisi, taslak/önizleme/yayın/geri alma, menü/SEO ve tüm iletişim bağlantıları doğrulandı.');
    } finally {
        ws?.close();
        chrome.kill();
        await delay(500);
        await rm(profile,{force:true,recursive:true,maxRetries:5}).catch(()=>{});
    }
}
