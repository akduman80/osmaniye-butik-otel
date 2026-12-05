async function applyHotelContent() {
    const preview = new URLSearchParams(location.search).get('hotel-preview') === '1';
    const response = await fetch('/admin/?view=' + (preview ? 'draft' : 'published'), {cache: 'no-store'});
    if (!response.ok) return;
    const content = await response.json();

    const labels = {
        title: 'title', hero: '.hero h1', subtitle: '.hero p', discover: '.section > h2',
        brandName: '.brand strong', brandSubtitle: '.brand em',
        video: 'summary', contact: '.contact h2', footer: 'footer',
        homeNav: 'nav a:nth-child(1)', roomNav: 'nav a:nth-child(2)',
        hallNav: 'nav a:nth-child(3)', contactNav: 'nav a:nth-child(4)',
        call: '.action.call h2', chat: '.action.whatsapp h2',
        mapTitle: '.contact .map strong', mapDetail: '.contact .map span', mapNote: '.contact .map small',
    };
    if (preview && window.parent !== window) {
        const editable = {
            ...labels, rooms: '#odalar', hall: '#dugun', address: '.contact div > a:first-of-type',
            place: '.action .place', email: '.contact a[href^="mailto:"]',
            phone1: '.contact a:nth-of-type(2), .action.call a:nth-of-type(1)',
            phone2: '.contact a:nth-of-type(3), .action.call a:nth-of-type(2)',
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
    const nav = document.querySelector('header nav');
    const navLinks = [...nav.querySelectorAll('a')].map((link, index) => {
        const key = ['homeNav', 'roomNav', 'hallNav', 'contactNav'][index];
        const target = content[key + 'Target'];
        if (typeof target === 'string' && (/^https:\/\//.test(target) ||
            ['#anasayfa', '#odalar', '#dugun', '#iletisim'].includes(target))) {
            link.setAttribute('href', target);
        }
        link.hidden = content[key + 'Visible'] === false;
        if (link.hidden) link.style.display = 'none';
        return {link, order: content[key + 'Order'] ?? index + 1};
    });
    navLinks.sort((a, b) => a.order - b.order).forEach(({link}) => nav.append(link));
    function mediaSource(src) {
        return typeof src === 'string' && (/^\/admin\/\?media=[a-f0-9]{32}\.(jpg|png|webp|mp4)$/.test(src) ||
            /^IMG[-_][a-z0-9_-]+\.jpg$/i.test(src));
    }
    if (mediaSource(content.videoSrc) && content.videoSrc.endsWith('.mp4')) {
        document.querySelector('video').src = content.videoSrc;
    }
    if (mediaSource(content.heroSrc) && !content.heroSrc.endsWith('.mp4')) {
        document.querySelector('.hero').style.backgroundImage =
            `linear-gradient(0deg,#0009,transparent 70%),url("${content.heroSrc}")`;
    }
    for (const [key, id] of [['rooms', 'odalar'], ['hall', 'dugun']]) {
        const card = document.getElementById(id);
        if (content[key]) {
            sets[key].title = content[key];
            card.lastChild.textContent = content[key];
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
            link.lastChild.textContent = content.place;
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
    if (content.whatsapp) {
        const query = content.message ? '?text=' + encodeURIComponent(content.message) : '';
        replaceLink('.action.whatsapp a', content.whatsapp, 'https://wa.me/' + phone(content.whatsapp) + query);
    }
    if (content.email) replaceLink('.contact a[href^="mailto:"]', content.email, 'mailto:' + content.email);
}
applyHotelContent().catch(() => {
    // The original static page remains available if the content service is offline.
});
