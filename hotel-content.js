const site = document.querySelector('.site-scroll');
const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#main-menu');
const mobileMenu = matchMedia('(max-width: 819px)');
const gallery = document.querySelector('.gallery');
const box = document.querySelector('.lightbox');
const video = document.querySelector('video');
const sets = {
    rooms: {
        title: 'Odalarımız',
        photos: [
            {src: 'IMG-20261204-WA0014.jpg', alt: 'İki ayrı yataklı otel odası'},
            {src: 'IMG-20261204-WA0015.jpg', alt: 'Çift kişilik otel odası'},
        ],
    },
    hall: {
        title: 'Düğün Salonumuz',
        photos: [
            {src: 'IMG-20261204-WA0021.jpg', alt: 'Masalar ve beyaz sandalyelerle düğün salonu'},
            {src: 'IMG-20261204-WA0018.jpg', alt: 'Düğün salonunun diğer bölümü'},
        ],
    },
};
let activeSet;
let photoIndex = 0;
let galleryTrigger;

function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Ana menüyü kapat' : 'Ana menüyü aç');
}

document.querySelector('.site-header').classList.add('menu-ready');
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
mobileMenu.addEventListener('change', () => setMenu(false));
document.addEventListener('click', event => {
    if (!event.target.closest('.site-header')) setMenu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true' && !gallery.open) {
        event.preventDefault();
        setMenu(false);
        menu.focus();
    }
    if (!box.open) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showPhoto(photoIndex + (event.key === 'ArrowLeft' ? -1 : 1));
    }
});

function showPhoto(index) {
    const count = activeSet.photos.length;
    photoIndex = (index + count) % count;
    const photo = activeSet.photos[photoIndex];
    const image = box.querySelector('img');
    image.src = photo.src;
    image.alt = photo.alt;
    box.querySelector('#counter').textContent = (photoIndex + 1) + ' / ' + count;
    box.querySelectorAll('.viewer button').forEach(button => { button.hidden = count < 2; });
}

function openGallery(key, trigger) {
    activeSet = sets[key];
    galleryTrigger = trigger;
    gallery.querySelector('h2').textContent = activeSet.title;
    const grid = gallery.querySelector('.gallery-grid');
    grid.replaceChildren();
    activeSet.photos.forEach((photo, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', activeSet.title + ', ' + (index + 1) + '. fotoğrafı büyüt');
        const image = new Image();
        image.loading = 'lazy';
        image.decoding = 'async';
        image.src = photo.src;
        image.alt = photo.alt;
        button.append(image);
        button.addEventListener('click', () => {
            showPhoto(index);
            box.showModal();
        });
        grid.append(button);
    });
    if (!activeSet.photos.length) grid.textContent = 'Bu galeride henüz fotoğraf yok.';
    gallery.showModal();
}

function updateCurrentLink() {
    const target = location.hash || '#anasayfa';
    navigation.querySelectorAll('a').forEach(link => {
        if (link.getAttribute('href') === target && !link.hidden) {
            link.setAttribute('aria-current', target === '#anasayfa' ? 'page' : 'location');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

function goHome(event) {
    event.preventDefault();
    if (location.hash !== '#anasayfa') history.pushState(null, '', '#anasayfa');
    site.scrollTo({top: 0});
    updateCurrentLink();
}

document.querySelector('.brand').addEventListener('click', goHome);
navigation.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented) return;
    const target = link.getAttribute('href');
    const useMobileMenu = mobileMenu.matches;
    if (useMobileMenu) menu.focus({preventScroll: true});
    setMenu(false);
    if (target === '#anasayfa') goHome(event);
    if (target !== '#odalar' && target !== '#dugun') return;
    event.preventDefault();
    if (location.hash !== target) history.pushState(null, '', target);
    const card = document.getElementById(target.slice(1));
    card.scrollIntoView({behavior: 'instant', block: 'center'});
    updateCurrentLink();
    openGallery(card.dataset.gallery, useMobileMenu ? menu : link);
});
window.addEventListener('hashchange', updateCurrentLink);
updateCurrentLink();

document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('click', () => openGallery(card.dataset.gallery, card));
});
box.querySelector('#prev').addEventListener('click', () => showPhoto(photoIndex - 1));
box.querySelector('#next').addEventListener('click', () => showPhoto(photoIndex + 1));
for (const dialog of [gallery, box]) {
    dialog.querySelector('.close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
        if (event.target === dialog) {
            const rect = dialog.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
        }
    });
}
gallery.addEventListener('close', () => galleryTrigger?.focus({preventScroll: true}));

video.closest('details').addEventListener('toggle', event => {
    if (event.currentTarget.open) video.preload = 'metadata';
    else video.pause();
});

async function applyHotelContent() {
    const preview = new URLSearchParams(location.search).get('hotel-preview') === '1';
    const response = await fetch('/admin/?view=' + (preview ? 'draft' : 'published'), {cache: 'no-store'});
    if (!response.ok) return;
    const content = await response.json();

    const labels = {
        title: 'title', hero: '.hero h1', subtitle: '.hero p', discover: '.section > h2',
        brandName: '.brand strong', brandSubtitle: '.brand em',
        video: 'summary span', contact: '.contact h2', footer: 'footer',
        homeNav: 'nav a:nth-child(1)', roomNav: 'nav a:nth-child(2)',
        hallNav: 'nav a:nth-child(3)', contactNav: 'nav a:nth-child(4)',
        call: '.action.call h2', chat: '.action.whatsapp h2',
        mapTitle: '.contact .map strong', mapDetail: '.contact .map span', mapNote: '.contact .map small',
    };
    if (preview && window.parent !== window) {
        const editable = {
            ...labels, rooms: '#odalar', hall: '#dugun', address: '.contact div > a:first-of-type',
            place: '.action .place', email: '.contact a[href^="mailto:"]',
            phone1: '.contact a:nth-of-type(2), .action .first-phone, .reservation',
            phone2: '.contact a:nth-of-type(3), .action .second-phone',
            whatsapp: '.action.whatsapp a',
        };
        for (const [key, selector] of Object.entries(editable)) {
            document.querySelectorAll(selector).forEach(node => {
                node.addEventListener('click', event => {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    window.parent.postMessage({hotelField: key}, location.origin);
                }, true);
            });
        }
    }
    if (Object.keys(content).length === 0) return;
    Object.entries(labels).forEach(([key, selector]) => {
        if (typeof content[key] !== 'string') return;
        document.querySelectorAll(selector).forEach(node => { node.textContent = content[key]; });
    });
    if (content.brandName) {
        document.querySelector('.brand strong').style.whiteSpace = 'pre-line';
        document.querySelector('.brand').setAttribute('aria-label', content.brandName.replace(/\s+/g, ' ') + ' ana sayfa');
    }
    if (content.video) video.setAttribute('aria-label', content.video);
    if (content.mapNote) {
        document.querySelector('.contact .map small').hidden =
            content.mapNote === 'Gerçek konum bağlantısı · Harita görseli değildir';
    }
    function replaceLink(selector, label, url) {
        document.querySelectorAll(selector).forEach(link => {
            link.href = url;
            if (label !== null) link.replaceChildren(label);
        });
    }
    if (content.description) {
        const meta = document.querySelector('meta[name="description"]') ?? document.createElement('meta');
        meta.name = 'description';
        meta.content = content.description;
        if (!meta.isConnected) document.head.append(meta);
    }
    const navLinks = [...navigation.querySelectorAll('a')].map((link, index) => {
        const key = ['homeNav', 'roomNav', 'hallNav', 'contactNav'][index];
        const target = content[key + 'Target'];
        if (typeof target === 'string' && (/^https:\/\//.test(target) ||
            ['#anasayfa', '#odalar', '#dugun', '#iletisim'].includes(target))) {
            link.setAttribute('href', target);
        }
        link.hidden = content[key + 'Visible'] === false;
        return {link, order: content[key + 'Order'] ?? index + 1};
    });
    navLinks.sort((a, b) => a.order - b.order).forEach(({link}) => navigation.append(link));
    updateCurrentLink();
    function mediaSource(src) {
        return typeof src === 'string' && (/^\/admin\/\?media=[a-f0-9]{32}\.(jpg|png|webp|mp4)$/.test(src) ||
            /^IMG[-_][a-z0-9_-]+\.jpg$/i.test(src));
    }
    if (mediaSource(content.videoSrc) && content.videoSrc.endsWith('.mp4')) {
        video.src = content.videoSrc;
    }
    if (mediaSource(content.heroSrc) && !content.heroSrc.endsWith('.mp4') &&
        content.heroSrc !== 'IMG_20261204_135109.jpg') {
        const heroImage = document.querySelector('.hero-image');
        heroImage.removeAttribute('srcset');
        heroImage.src = content.heroSrc;
    }
    for (const [key, id] of [['rooms', 'odalar'], ['hall', 'dugun']]) {
        const card = document.getElementById(id);
        if (content[key]) {
            sets[key].title = content[key];
            card.querySelector('.card-label').textContent = content[key];
        }
        if (Array.isArray(content[key + 'Photos'])) {
            const photos = content[key + 'Photos'].filter(photo => mediaSource(photo?.src) && typeof photo.alt === 'string');
            sets[key].photos = photos;
            const image = card.querySelector('img');
            image.hidden = photos.length === 0;
            if (photos.length) {
                image.src = photos[0].src;
                image.alt = photos[0].alt;
            }
        }
    }
    if (content.map?.startsWith('https://')) {
        replaceLink('.contact div > a:first-of-type', content.address ?? null, content.map);
        replaceLink('.contact .map, .action .place', null, content.map);
        if (content.address) {
            document.querySelector('.contact div > a:first-of-type').style.whiteSpace = 'pre-line';
        }
    }
    if (content.place) {
        document.querySelectorAll('.action .place').forEach(link => {
            link.querySelector('span').textContent = content.place;
        });
    }
    function phone(label) {
        const digits = label.replace(/\D/g, '');
        if (label.startsWith('+')) return digits;
        return digits.length === 10 || (digits.length === 11 && digits.startsWith('0'))
            ? '90' + digits.slice(-10) : digits;
    }
    for (const [key, index] of [['phone1', 1], ['phone2', 2]]) {
        if (!content[key]) continue;
        replaceLink(`.contact a[href^="tel:"]:nth-of-type(${index + 1}), .action.call a:nth-of-type(${index})`,
            content[key], 'tel:+' + phone(content[key]));
    }
    if (content.phone1) {
        const reservation = document.querySelector('.reservation');
        reservation.href = 'tel:+' + phone(content.phone1);
        reservation.querySelector('strong').textContent = content.phone1;
    }
    if (content.whatsapp) {
        const query = content.message ? '?text=' + encodeURIComponent(content.message) : '';
        replaceLink('.action.whatsapp a', content.whatsapp, 'https://wa.me/' + phone(content.whatsapp) + query);
    }
    if (content.email) replaceLink('.contact a[href^="mailto:"]', content.email, 'mailto:' + content.email);
}
applyHotelContent().catch(() => {
    // The original static page remains available if the content service is offline.
});
