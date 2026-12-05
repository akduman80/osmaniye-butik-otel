const token = location.hash.slice(1);
if (/^[a-f0-9]{64}$/.test(token)) {
    const field = document.querySelector('[name="token"]');
    if (field) {
        field.value = token;
        document.querySelector('#password').hidden = false;
        document.querySelector('#login').hidden = true;
    }
    history.replaceState(null, '', location.pathname);
}
const editor = document.querySelector('#editor');
if (editor) initializeDashboard();

function initializeDashboard() {
    const pages = [...document.querySelectorAll('[data-page]')];
    const sidebar = document.querySelector('#sidebar-links');
    const toggle = document.querySelector('#menu-toggle');
    const frame = document.querySelector('iframe');
    const status = document.querySelector('#draft-status');
    const save = document.querySelector('[form=editor]');
    const publish = document.querySelector('.publish');
    let dirty = false;
    let edits = 0;
    let saving = false;
    let busy = false;
    let activePage;

    function route() {
        const requested = location.hash.slice(1);
        const page = pages.some(panel => panel.dataset.page === requested) ? requested : 'galleries';
        if (activePage !== page) {
            activePage = page;
            window.scrollTo(0, 0);
        }
        pages.forEach(panel => { panel.hidden = panel.dataset.page !== page; });
        sidebar.querySelectorAll('nav a').forEach(link => {
            if (link.hash === '#' + page) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        document.querySelectorAll('[name=page]').forEach(field => { field.value = page; });
        toggle.setAttribute('aria-expanded', 'false');
        if (page === 'preview' && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
    }

    function changed() {
        dirty = true;
        edits++;
        status.textContent = 'Kaydedilmemiş değişiklikler var. Önizleme ve yayın yalnızca kayıtlı içeriği kullanır.';
    }

    route();
    window.addEventListener('hashchange', route);
    toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') === 'false'));
    sidebar.querySelector('nav').addEventListener('click', event => {
        if (event.target.closest('a')) toggle.setAttribute('aria-expanded', 'false');
    });
    editor.addEventListener('input', changed);
    editor.addEventListener('submit', async event => {
        event.preventDefault();
        if (saving || busy) return;
        const revision = edits;
        const fields = new FormData(editor);
        fields.set('action', 'draft');
        saving = save.disabled = true;
        status.textContent = 'Taslak kaydediliyor…';
        try {
            const response = await fetch('/admin/?save=1', {method: 'POST', body: fields});
            if (response.status !== 204) {
                throw new Error(response.status === 403 ? 'Oturum sona erdi. Girişinizi kontrol edin.' :
                    response.status === 422 ? await response.text() : 'Taslak kaydedilemedi. Lütfen tekrar deneyin.');
            }
            dirty = edits !== revision;
            publish.disabled = false;
            status.textContent = dirty ? 'Taslak kaydedildi. Sonraki değişiklikler henüz kaydedilmedi.' :
                'Taslak kaydedildi. Ziyaretçiler yayındaki sürümü görüyor.';
            if (frame.hasAttribute('src')) frame.src = frame.dataset.src;
        } catch (error) {
            status.textContent = error instanceof TypeError ? 'Bağlantı kesildi. Taslağı yeniden kaydedebilirsiniz.' : error.message;
        } finally {
            saving = save.disabled = false;
        }
    });
    editor.addEventListener('invalid', event => {
        location.hash = event.target.closest('[data-page]').dataset.page;
        route();
        event.target.focus();
    }, true);
    window.addEventListener('beforeunload', event => {
        if (!dirty) return;
        event.preventDefault();
        event.returnValue = '';
    });
    document.querySelectorAll('[data-confirm]').forEach(form => {
        form.addEventListener('submit', event => {
            if (busy || saving) {
                event.preventDefault();
                return;
            }
            if (!confirm(form.dataset.confirm + (dirty ? ' Kaydedilmemiş değişiklikler kaybolacak.' : ''))) event.preventDefault();
            else dirty = false;
        });
    });
    const previewModes = document.querySelectorAll('[data-width]');
    previewModes.forEach(button => {
        button.onclick = () => {
            frame.classList.toggle('mobile', button.dataset.width === '390px');
            previewModes.forEach(mode => mode.setAttribute('aria-pressed', String(mode === button)));
        };
    });
    window.addEventListener('message', event => {
        if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
        const field = [...editor.querySelectorAll('textarea')].find(item => item.name === event.data?.hotelField);
        if (!field) return;
        location.hash = field.closest('[data-page]').dataset.page;
        route();
        field.focus();
    });

    const photoList = document.querySelector('#photo-list');
    const picker = document.querySelector('#media-picker');
    const progress = document.querySelector('#media-progress');
    const mediaStatus = document.querySelector('#media-status');
    const video = document.querySelector('#video-preview');
    const galleries = Object.fromEntries(['rooms', 'hall'].map(key => [
        key, JSON.parse(editor.elements[key + 'Photos'].value),
    ]));
    let selected = 'rooms';
    let selection;

    function button(label, action, accessibleName = label) {
        const control = document.createElement('button');
        control.type = 'button';
        control.textContent = label;
        control.setAttribute('aria-label', accessibleName);
        control.onclick = action;
        return control;
    }

    function update(key) {
        editor.elements[key + 'Photos'].value = JSON.stringify(galleries[key]);
        changed();
    }

    function render(focusIndex = -1) {
        const photos = galleries[selected];
        photoList.replaceChildren();
        photos.forEach((photo, index) => {
            const card = document.createElement('article');
            card.className = 'photo';
            const image = new Image();
            image.src = new URL(photo.src, location.origin + '/');
            image.alt = photo.alt;
            const controls = document.createElement('div');
            controls.className = 'photo-tools';
            function move(offset) {
                if (busy) return;
                const destination = index + offset;
                [photos[index], photos[destination]] = [photos[destination], photos[index]];
                update(selected);
                render(destination);
            }
            const up = button('↑', () => move(-1), (index + 1) + '. fotoğrafı öne al');
            const down = button('↓', () => move(1), (index + 1) + '. fotoğrafı arkaya al');
            up.disabled = index === 0;
            down.disabled = index === photos.length - 1;
            const edit = document.createElement('div');
            edit.className = 'photo-edit';
            edit.hidden = true;
            const editButton = button('Düzenle', () => {
                edit.hidden = !edit.hidden;
                editButton.setAttribute('aria-expanded', String(!edit.hidden));
                if (!edit.hidden) alt.focus();
            }, (index + 1) + '. fotoğrafı düzenle');
            editButton.setAttribute('aria-expanded', 'false');
            const label = document.createElement('label');
            label.textContent = 'Alternatif metin';
            const alt = document.createElement('input');
            alt.value = photo.alt;
            alt.maxLength = 200;
            alt.oninput = () => {
                image.alt = photo.alt = alt.value;
                update(selected);
            };
            label.append(alt);
            edit.append(label, button('Fotoğrafı değiştir', () => pick('photo', index)),
                button('Kaldır', () => {
                    if (busy || !confirm('Fotoğraf bu galeriden kaldırılsın mı?')) return;
                    photos.splice(index, 1);
                    update(selected);
                    render(Math.min(index, photos.length - 1));
                }));
            controls.append(up, down, editButton);
            card.append(image, controls, edit);
            photoList.append(card);
            if (index === focusIndex) editButton.focus();
        });
        if (!photos.length) photoList.textContent = 'Bu galeride henüz fotoğraf yok.';
    }

    function pick(kind, index) {
        if (busy || saving) return;
        if (kind === 'photo' && index === undefined && galleries[selected].length >= 100) {
            mediaStatus.textContent = 'Galeri en fazla 100 fotoğraf içerebilir.';
            return;
        }
        selection = {kind, index, gallery: selected};
        picker.accept = kind === 'video' ? 'video/mp4,.mp4' : 'image/jpeg,image/png,image/webp';
        picker.value = '';
        picker.click();
    }

    document.querySelectorAll('[data-gallery-tab]').forEach(tab => {
        tab.onclick = () => {
            selected = tab.dataset.galleryTab;
            document.querySelectorAll('[data-gallery-tab]').forEach(item => {
                item.setAttribute('aria-pressed', String(item === tab));
            });
            render();
        };
    });
    document.querySelector('#add-photo').onclick = () => pick('photo');
    document.querySelector('#change-video').onclick = () => pick('video');
    document.querySelector('#change-hero').onclick = () => pick('hero');
    picker.onchange = () => {
        const file = picker.files[0];
        if (!file || busy) return;
        const {kind, index, gallery} = selection;
        const form = new FormData();
        form.set('action', 'upload');
        form.set('csrf', editor.elements.csrf.value);
        form.set('kind', kind);
        form.set('media', file);
        const request = new XMLHttpRequest();
        request.open('POST', '/admin/?upload=1');
        busy = true;
        save.disabled = true;
        progress.hidden = false;
        progress.removeAttribute('value');
        mediaStatus.textContent = 'Dosya yükleniyor…';
        request.upload.onprogress = event => {
            if (event.lengthComputable) progress.value = 100 * event.loaded / event.total;
        };
        async function applyUpload() {
            if (request.status !== 200) {
                mediaStatus.textContent = request.status === 422 ? request.responseText :
                    request.status === 413 ? 'Dosya yükleme sınırını aşıyor.' : 'Yükleme başarısız. Oturumu ve dosyayı kontrol edin.';
                return;
            }
            const {src} = JSON.parse(request.responseText);
            if (kind === 'video') {
                mediaStatus.textContent = 'Videonun tarayıcıda açılması kontrol ediliyor…';
                await checkVideo(src);
                editor.elements.videoSrc.value = src;
                video.removeAttribute('poster');
                video.src = src;
                changed();
            } else if (kind === 'hero') {
                editor.elements.heroSrc.value = src;
                document.querySelector('#hero-preview').src = src;
                changed();
            } else {
                const photos = galleries[gallery];
                if (index === undefined) photos.push({src, alt: ''});
                else photos[index].src = src;
                update(gallery);
                if (selected === gallery) render();
            }
            mediaStatus.textContent = 'Dosya yüklendi. Taslağa eklemek için “Taslağı kaydet” düğmesine basın.';
        }
        function finishUpload() {
            busy = false;
            save.disabled = false;
            progress.hidden = true;
        }
        request.onload = () => applyUpload().catch(error => {
            mediaStatus.textContent = error instanceof SyntaxError ? 'Yükleme yanıtı okunamadı. Lütfen tekrar deneyin.' : error.message;
        }).finally(finishUpload);
        request.onerror = request.onabort = () => {
            mediaStatus.textContent = 'Yükleme kesildi. Mevcut medya korunuyor.';
            finishUpload();
        };
        request.send(form);
    };
    render();
}

function checkVideo(src) {
    return new Promise((resolve, reject) => {
        const probe = document.createElement('video');
        probe.preload = 'auto';
        const timer = setTimeout(() => finish(false), 15000);
        function finish(playable) {
            clearTimeout(timer);
            probe.onloadeddata = probe.onerror = null;
            probe.removeAttribute('src');
            probe.load();
            if (playable) resolve();
            else reject(new Error('Video bu tarayıcıda oynatılamadı. H.264 kodlamalı bir MP4 deneyin.'));
        }
        probe.onloadeddata = () => finish(probe.videoWidth > 0);
        probe.onerror = () => finish(false);
        probe.src = src;
    });
}
