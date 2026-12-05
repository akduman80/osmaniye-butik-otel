async function applyHotelContent() {
    const preview = new URLSearchParams(location.search).get('hotel-preview') === '1';
    const response = await fetch('/admin/?view=' + (preview ? 'draft' : 'published'), {cache: 'no-store'});
    if (!response.ok) return;
    const content = await response.json();

    const labels = {
        title: 'title', hero: '.hero h1', subtitle: '.hero p', discover: '.section > h2',
        video: 'summary', contact: '.contact h2', footer: 'footer',
        homeNav: 'nav a:nth-child(1)', roomNav: 'nav a:nth-child(2)',
        hallNav: 'nav a:nth-child(3)', contactNav: 'nav a:nth-child(4)',
        call: '.action.call h2', chat: '.action.whatsapp h2',
    };
    if (preview && window.parent !== window) {
        const editable = {...labels, rooms: '#odalar', hall: '#dugun', address: '.contact div > a:first-of-type'};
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
    function replaceLink(selector, label, url) {
        document.querySelectorAll(selector).forEach(link => {
            link.href = url;
            if (label !== null) link.replaceChildren(label);
        });
    }
    if (content.description) {
        const meta = document.createElement('meta');
        meta.name = 'description';
        meta.content = content.description;
        document.head.append(meta);
    }
    for (const [key, id] of [['rooms', 'odalar'], ['hall', 'dugun']]) {
        if (!content[key]) continue;
        sets[key].title = content[key];
        document.getElementById(id).lastChild.textContent = content[key];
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
