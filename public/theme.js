const key = 'theoremika:appearance';
const valid = (s) => s === 'auto' || s === 'light' || s === 'dark';
const media = window.matchMedia('(prefers-color-scheme: dark)');
let mode = 'auto';
try {
    const saved = localStorage.getItem(key);
    if (valid(saved))
        mode = saved;
}
catch { }
export function syncTheme() {
    const scheme = mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode;
    const html = document.documentElement;
    html.dataset.theme = mode;
    html.dataset.scheme = scheme;
    for (const el of document.querySelectorAll('[data-do="theme"]')) {
        const val = el.dataset.val;
        if (valid(val))
            el.setAttribute('aria-pressed', String(mode === val));
    }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', scheme === 'dark' ? '#10151e' : '#f6f5f0');
}
export function setTheme(theme) {
    if (!valid(theme))
        return;
    mode = theme;
    try {
        localStorage.setItem(key, theme);
    }
    catch { }
    syncTheme();
}
media.addEventListener('change', () => syncTheme());
window.addEventListener('storage', e => { if (e.key === key) {
    mode = valid(e.newValue) ? e.newValue : 'auto';
    syncTheme();
} });
syncTheme();
