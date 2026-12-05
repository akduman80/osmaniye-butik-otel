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
document.querySelectorAll('[data-confirm]').forEach(form => {
    form.addEventListener('submit', event => {
        if (!confirm(form.dataset.confirm)) event.preventDefault();
    });
});
document.querySelectorAll('[data-width]').forEach(button => {
    button.addEventListener('click', () => {
        document.querySelector('iframe').classList.toggle('mobile', button.dataset.width === '390px');
    });
});
window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== document.querySelector('iframe')?.contentWindow) return;
    if (typeof event.data?.hotelField !== 'string') return;
    document.getElementById('editor').querySelectorAll('textarea').forEach(field => {
        if (field.name === event.data.hotelField) field.focus();
    });
});
