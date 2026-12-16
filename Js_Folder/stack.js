// Stacking sections on the homepage (Css_Folder/stack.css).
//
// The .stack__panel sticks once it's been seen in full: at the top of the
// screen on computers (their navbar slides away while scrolling down), just
// below the navbar on phones (theirs stays), or, if it's taller than the
// screen, when its bottom reaches the bottom of the screen. The sections after it (.stack__over) are one sheet
// that slides up over it; as the sheet comes up, the panel gets --cover from
// 0 to 1 (it shrinks and darkens). After that the sheet just scrolls on.
(function () {
    const stacks = [...document.querySelectorAll('.stack')]
        .map(el => ({ el, panel: el.querySelector(':scope > .stack__panel') }))
        .filter(s => s.panel);
    if (!stacks.length) return;
    const navbar = document.querySelector('.navbar');
    const phone = window.matchMedia('(max-width: 768px)');

    // The first section of the sheet that's showing (the reviews stay hidden until they've loaded)
    const sheetTop = s => [...s.el.querySelectorAll(':scope > .stack__over')].find(el => !el.hidden);

    function measure() {
        const navBottom = phone.matches && navbar ? navbar.offsetHeight : 0;
        stacks.forEach(s => {
            const top = Math.min(navBottom, window.innerHeight - s.panel.offsetHeight);
            s.panel.style.setProperty('--stick', `${Math.round(top)}px`);
        });
        update();
    }

    let queued = false;
    function update() {
        queued = false;
        const screen = window.innerHeight;
        stacks.forEach(s => {
            const next = sheetTop(s);
            if (!next) { s.panel.style.removeProperty('--cover'); return; }
            const nextTop = next.getBoundingClientRect().top;
            const stick = parseFloat(s.panel.style.getPropertyValue('--stick')) || 0;
            // How far the sheet has come up over it: from the bottom of the screen to where it's stuck
            const cover = Math.min(1, Math.max(0, (screen - nextTop) / Math.max(1, screen - stick)));
            s.panel.style.setProperty('--cover', cover.toFixed(3));
            // The sheet has passed its top: everything after keeps covering it, so hide it
            s.panel.classList.toggle('is-buried', nextTop <= stick + 1);
        });
    }
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', measure);
    // A section can change height (the reviews appear once they've loaded)
    if ('ResizeObserver' in window) {
        const watch = new ResizeObserver(measure);
        stacks.forEach(s => [...s.el.children].forEach(el => watch.observe(el)));
    }
    const appear = new MutationObserver(measure);
    stacks.forEach(s => [...s.el.children].forEach(el => appear.observe(el, { attributes: true, attributeFilter: ['hidden'] })));
    measure();
})();
