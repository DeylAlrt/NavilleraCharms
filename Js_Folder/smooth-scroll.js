// Smooth scrolling with a mouse wheel or trackpad.
//
// Each turn of the wheel moves a target, and the page eases towards it
// instead of jumping, so a scroll glides and settles. Only the wheel is
// eased: touch, the keyboard, the scrollbar and links scroll as usual.
// The wheel is left alone when something else wants it: a sideways scroll,
// zooming (Ctrl), a box that can scroll on its own (the cart, a popup), a
// popup that has locked the page, or a handler that has taken it already
// (the reviews row, which turns a sideways scroll into moving the cards).
(function () {
    const EASE = 0.12;   // seconds: how quickly the page catches up (smaller is snappier)
    const root = document.documentElement;

    let target = window.scrollY;
    let current = window.scrollY;
    let running = false;
    let last = 0;

    const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);
    const locked = () => getComputedStyle(root).overflowY === 'hidden' || getComputedStyle(document.body).overflowY === 'hidden';

    // A box between the pointer and the page that can still scroll this way takes the wheel itself
    function boxScrolls(el, delta) {
        for (; el && el !== document.body && el !== root; el = el.parentElement) {
            if (el.closest('dialog[open]')) return true;
            const style = getComputedStyle(el);
            if (!/(auto|scroll)/.test(style.overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
            if (delta < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        }
        return false;
    }

    function frame(now) {
        // Something else moved the page (a key, the scrollbar, a link): let it have the page
        if (Math.abs(window.scrollY - current) > 3) { running = false; return; }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        current += (target - current) * (1 - Math.exp(-dt / EASE));
        if (Math.abs(target - current) < 0.5) current = target;
        window.scrollTo({ top: current, behavior: 'instant' });
        // The browser rounds the position; keep our own so the ease stays smooth
        if (current === target) { running = false; return; }
        requestAnimationFrame(frame);
    }

    window.addEventListener('wheel', e => {
        if (e.defaultPrevented || e.ctrlKey || e.shiftKey) return;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        const delta = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
        if (!delta || locked() || boxScrolls(e.target, delta)) return;
        e.preventDefault();
        if (!running) {
            target = current = window.scrollY;
            running = true;
            last = performance.now();
            requestAnimationFrame(frame);
        }
        target = Math.min(maxScroll(), Math.max(0, target + delta));
    }, { passive: false });
})();
