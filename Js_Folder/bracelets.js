/* ==============================================================
   PRE-MADE BRACELETS: product cards and their popup
   --------------------------------------------------------------
   collection.html?category=bracelets shows each bracelet as a card
   (Js_Folder/collection.js asks for them here): 2 × 2 on phones,
   3 or 4 across on bigger screens.

   Each card shows the bracelet's square photo (admin panel) as
   uploaded. picturesOf() is where more pictures per bracelet will go:
   with two, computers fade to the second on hover and phones swipe.

   Tapping a card opens the popup: the pictures, the description
   (admin panel), the size and "Add to cart". Every size costs the same.
   Each size is its own cart line (Js_Folder/cart.js), and the builder's
   server checks the size again (src/lib/shopOrder.ts).

   NECKLACES (collection.html?category=necklaces) use the same cards and
   popup. In place of the size, the popup asks for the chain, the flower
   and the letter (NECKLACE below); every combination costs the same and
   is its own cart line. Their pictures are in the site's files
   (images/necklace/), not the admin panel.
   ============================================================== */
window.NavilleraBracelets = (function () {
    // A copy of the builder's src/components/charmEditor/braceletSizes.ts (and size-guide.html) - keep them the same
    const SIZES = [
        { id: 'small', label: 'Small', links: 16, wrist: '14–15 cm' },
        { id: 'medium', label: 'Medium', links: 18, wrist: '16–17 cm', note: 'Most popular' },
        { id: 'large', label: 'Large', links: 20, wrist: '18–19 cm' },
        { id: 'xl', label: 'XL', links: 22, wrist: '20–21 cm' },
    ];

    // The necklace's choices and pictures (the first picture is the card's cover)
    const NECKLACE = {
        pictures: [1, 2, 3, 4].map(n => `images/necklace/necklace-${n}.webp`),
        chains: [
            { id: 'snake', label: 'Snake Chain' },
            { id: 'cable', label: 'Cable Chain' },
        ],
        // `picture`: its close-up in `pictures` (the popup slides to it when the flower is picked)
        flowers: [
            { id: 'blue', label: 'Blue Flower', thumb: 'images/necklace/necklace-4-thumb.webp', picture: 3 },
            { id: 'pink', label: 'Pink Flower', thumb: 'images/necklace/necklace-3-thumb.webp', picture: 2 },
        ],
        letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
        text: 'A dainty flower pendant with your initial on it. Pick your chain, your flower and your letter.',
    };
    const isNecklace = category => category === 'necklaces';
    // The lists above are also in the builder (src/lib/necklace.ts), which checks orders against them - keep them the same

    /** A necklace's sold out choices (admin panel), e.g. { chain: ['cable'], letter: ['Q'] }. */
    const soldOutChoices = item => item.soldOutOptions || {};

    /** Sold out as a whole: switched off in admin, or every chain (or flower, or letter) is gone. */
    function wholeSoldOut(item, category) {
        if (item.soldOut || !isNecklace(category)) return !!item.soldOut;
        const out = soldOutChoices(item);
        const gone = (kind, ids) => ids.every(id => (out[kind] || []).includes(id));
        return gone('chain', NECKLACE.chains.map(c => c.id)) || gone('flower', NECKLACE.flowers.map(f => f.id)) || gone('letter', NECKLACE.letters);
    }

    // Shown when a bracelet has no description of its own (admin panel → Description)
    const DEFAULT_TEXT = 'A ready-to-wear Italian charm bracelet, put together by us and made in your size. You can add or swap charms any time.';
    const SIZE_GUIDE_URL = 'size-guide.html';

    const formatPrice = price => `${Number(price).toFixed(2)} AED`;
    const photoUrl = file => (window.NavilleraProducts ? window.NavilleraProducts.photoUrl(file) : file);
    const thumbUrl = file => (window.NavilleraProducts ? window.NavilleraProducts.pictureUrl(file) : file);
    const keyOf = (item, sub) => `${sub.name}::${item.file}`;
    const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ----------------------------------------------------------
       The pictures (cards and popup)
       ---------------------------------------------------------- */

    /**
     * A bracelet's pictures, first one first. For now that is its one photo
     * (admin panel), shown as uploaded. With a second picture, cards fade to it
     * on hover (computers) and phones swipe to it; the popup shows them all.
     */
    const picturesOf = (item, category) => (isNecklace(category) ? NECKLACE.pictures : [photoUrl(item.file)]);

    /** The pictures, side by side in a swipeable strip (dots when there's more than one). */
    function buildPictures(item, { hover, eager, category }) {
        const urls = picturesOf(item, category);
        const wrap = document.createElement('div');
        wrap.className = `bp-pics${hover && urls.length > 1 ? ' bp-pics--hover' : ''}`;
        wrap.innerHTML = `
            <div class="bp-pics__track">${urls.map(() => '<div class="bp-pic"><img alt=""></div>').join('')}</div>
            ${urls.length > 1 ? `<div class="bp-pics__dots" aria-hidden="true">${urls.map((_, i) => `<span${i ? '' : ' class="is-active"'}></span>`).join('')}</div>` : ''}`;

        const imgs = wrap.querySelectorAll('.bp-pic img');
        imgs.forEach((img, i) => {
            img.alt = i ? `${item.label}, picture ${i + 1}` : item.label;
            img.decoding = 'async';
            if (!eager) img.loading = 'lazy';
            img.src = urls[i];
        });
        const first = imgs[0];
        if (first.complete) wrap.classList.add('is-ready');
        else {
            first.addEventListener('load', () => wrap.classList.add('is-ready'), { once: true });
            first.addEventListener('error', () => wrap.classList.add('is-ready'), { once: true });
        }

        // Dots follow the swipe
        const track = wrap.querySelector('.bp-pics__track');
        const dots = wrap.querySelectorAll('.bp-pics__dots span');
        track.addEventListener('scroll', () => {
            const index = Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
            dots.forEach((d, i) => d.classList.toggle('is-active', i === index));
            wrap.dataset.index = String(index);
        }, { passive: true });
        return wrap;
    }

    /** Slides the strip to picture `index` (0 = the first). */
    function showPicture(wrap, index) {
        const track = wrap.querySelector('.bp-pics__track');
        track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    /** Shows the next (+1) or previous (-1) picture. */
    function stepPicture(wrap, step) {
        const track = wrap.querySelector('.bp-pics__track');
        const count = wrap.querySelectorAll('.bp-pic').length;
        const index = (Number(wrap.dataset.index || 0) + step + count) % count;
        track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }

    /* ----------------------------------------------------------
       Cards
       ---------------------------------------------------------- */

    // Cards rise in as they reach the screen, one after another
    const entering = 'IntersectionObserver' in window
        ? new IntersectionObserver(entries => entries.forEach(e => {
            if (!e.isIntersecting) return;
            entering.unobserve(e.target);
            e.target.classList.add('is-in');
        }), { rootMargin: '0px 0px -8% 0px' })
        : null;
    let cardCount = 0;

    /**
     * A bracelet's (or necklace's) card for the collection grid. `sub` is its
     * section (name, price), `category` the page it's on ('necklaces' asks for
     * the chain, flower and letter instead of the size).
     */
    function card(item, sub, category) {
        const el = document.createElement('article');
        item = { ...item, soldOut: wholeSoldOut(item, category) };
        el.className = `bracelet-card${item.soldOut ? ' is-sold-out' : ''}`;
        el.dataset.label = item.label.toLowerCase();
        el.dataset.cartKey = keyOf(item, sub);

        const pictures = buildPictures(item, { hover: true, category });
        pictures.classList.add('bracelet-card__pics');
        const sold = item.soldOut ? '<span class="bracelet-card__sold">Sold out</span>' : '';
        pictures.insertAdjacentHTML('beforeend', `${sold}<span class="bracelet-card__in-cart" hidden></span>`);

        const info = document.createElement('div');
        info.className = 'bracelet-card__info';
        info.innerHTML = `
            <h3 class="bracelet-card__name"><button type="button" class="bracelet-card__open"></button></h3>
            <p class="bracelet-card__price"></p>`;
        const openBtn = info.querySelector('.bracelet-card__open');
        openBtn.textContent = item.label;
        const ask = isNecklace(category) ? 'choose your chain, flower and letter' : 'choose a size';
        openBtn.setAttribute('aria-label', `${item.label}: ${ask}${item.soldOut ? ' (sold out)' : ''}`);
        info.querySelector('.bracelet-card__price').textContent = formatPrice(item.price ?? sub.price);

        el.append(pictures, info);
        // The whole card opens it (a swipe on a phone isn't a tap); the name is the keyboard's way in
        el.addEventListener('click', () => open(item, sub, openBtn, category));

        if (entering && !reducedMotion()) {
            el.classList.add('will-enter');
            el.style.setProperty('--i', String(cardCount++ % 4));
            entering.observe(el);
        }
        return el;
    }

    /** "2 in cart" on the cards (all sizes together). */
    function syncBadges(root) {
        const cart = window.NavilleraCart;
        if (!cart || !cart.getQty) return;
        (root || document).querySelectorAll('.bracelet-card[data-cart-key]').forEach(el => {
            const badge = el.querySelector('.bracelet-card__in-cart');
            if (!badge) return;
            const qty = cart.getQty(el.dataset.cartKey);
            badge.hidden = qty <= 0;
            badge.textContent = `${qty > 99 ? '99+' : qty} in cart`;
        });
    }

    /* ----------------------------------------------------------
       The popup
       ---------------------------------------------------------- */

    const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

    let sheet = null;   // the open popup: { root, onKey, returnFocus }

    function close() {
        if (!sheet) return;
        const s = sheet;
        sheet = null;
        s.root.classList.remove('is-open');
        document.documentElement.classList.remove('bp-open');
        document.removeEventListener('keydown', s.onKey);
        setTimeout(() => s.root.remove(), 300);
        if (s.returnFocus && s.returnFocus.focus) s.returnFocus.focus({ preventScroll: true });
    }

    /**
     * What the popup asks for: a bracelet's size, or a necklace's chain, flower
     * and letter. Each choice is a group of options; `grid` lays them out as
     * small squares (the letters). `noun` goes in "Choose your …".
     */
    function choicesFor(category, item) {
        if (!isNecklace(category)) {
            return [{
                id: 'size', noun: 'size', link: { href: SIZE_GUIDE_URL, text: 'Size guide' },
                options: SIZES.map(s => ({ id: s.id, title: s.label, note: s.note, detail: `${s.links} links &middot; wrist ${s.wrist}` })),
            }];
        }
        const out = soldOutChoices(item);
        const isOut = (kind, id) => (out[kind] || []).includes(id);
        return [
            { id: 'chain', noun: 'chain', options: NECKLACE.chains.map(c => ({ id: c.id, title: c.label, out: isOut('chain', c.id) })) },
            { id: 'flower', noun: 'flower', options: NECKLACE.flowers.map(f => ({ id: f.id, title: f.label, out: isOut('flower', f.id), picture: f.picture })) },
            { id: 'letter', noun: 'letter', grid: true, options: NECKLACE.letters.map(l => ({ id: l, title: l, out: isOut('letter', l) })) },
        ];
    }

    function optionHtml(option, group) {
        // A sold out choice stays in its place, greyed out, and can't be picked
        const out = option.out ? ' is-out" aria-disabled="true' : '';
        if (group.grid) {
            return `<button type="button" class="bp-letter${out}" role="radio" aria-checked="false" tabindex="-1" data-value="${option.id}"${option.out ? ` aria-label="${option.title}, sold out"` : ''}>${option.title}</button>`;
        }
        const badge = option.out ? ' <span class="bp-size__badge bp-size__badge--out">Sold out</span>'
            : option.note ? ` <span class="bp-size__badge">${option.note}</span>` : '';
        return `
            <button type="button" class="bp-size${out}" role="radio" aria-checked="false" tabindex="-1" data-value="${option.id}">
                <span class="bp-size__text">
                    <span class="bp-size__title">${option.title}${badge}</span>
                    ${option.detail ? `<span class="bp-size__detail">${option.detail}</span>` : ''}
                </span>
                <span class="bp-size__check">${CHECK}</span>
            </button>`;
    }

    /**
     * A choice's heading and options. With more than one choice (necklaces),
     * each heading gets its number (a tick once it's picked) and a line comes
     * between them, so it's clear there's more to pick.
     */
    function groupHtml(group, index, count) {
        const labelId = `bpChoice-${group.id}`;
        const steps = count > 1;
        return `
            ${steps && index > 0 ? `<div class="bp-sheet__divider" aria-hidden="true" style="--d: ${0.07 + index * 0.1}s"></div>` : ''}
            <div class="bp-sheet__choice${steps ? ' bp-sheet__choice--step' : ''}" data-group="${group.id}" style="--d: ${0.12 + index * 0.1}s">
                <div class="bp-sheet__size-head">
                    <h3 id="${labelId}">${steps ? `<span class="bp-step" aria-hidden="true"><span class="bp-step__n">${index + 1}</span><span class="bp-step__check">${CHECK}</span></span>` : ''}Choose your ${group.noun}<span class="bp-sheet__picked" aria-hidden="true"></span></h3>
                    ${group.link ? `<a href="${group.link.href}" target="_blank" rel="noopener">${group.link.text}</a>` : ''}
                </div>
                <div class="${group.grid ? 'bp-sheet__letters' : 'bp-sheet__sizes'}" role="radiogroup" aria-labelledby="${labelId}">
                    ${group.options.map(o => optionHtml(o, group)).join('')}
                </div>
            </div>`;
    }

    /** What goes in the cart for the choices made (`chosen`: group id → option id). */
    function cartChoices(category, chosen) {
        if (!isNecklace(category)) {
            const size = SIZES.find(s => s.id === chosen.size);
            return { size: size.id, sizeLabel: size.label, sizeDetail: `${size.links} links` };
        }
        const chain = NECKLACE.chains.find(c => c.id === chosen.chain);
        const flower = NECKLACE.flowers.find(f => f.id === chosen.flower);
        return {
            img: flower.thumb,
            necklace: { chain: chain.id, flower: flower.id, letter: chosen.letter },
            choiceText: `${chain.label} · ${flower.label} · Letter ${chosen.letter}`,
        };
    }

    /** Opens the popup for a bracelet or necklace. `fromEl` gets the focus back when it closes. */
    function open(item, sub, fromEl, category) {
        if (sheet) close();
        const price = item.price ?? sub.price;
        item = { ...item, soldOut: wholeSoldOut(item, category) };
        const groups = choicesFor(category, item);

        const root = document.createElement('div');
        root.className = 'bp-sheet';
        root.innerHTML = `
            <div class="bp-sheet__backdrop"></div>
            <div class="bp-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="bpSheetTitle" tabindex="-1">
                <button type="button" class="bp-sheet__close" aria-label="Close">&times;</button>
                <div class="bp-sheet__gallery">
                    <button type="button" class="bp-sheet__arrow bp-sheet__arrow--prev" aria-label="Previous picture" hidden>${ARROW}</button>
                    <button type="button" class="bp-sheet__arrow bp-sheet__arrow--next" aria-label="Next picture" hidden>${ARROW}</button>
                </div>
                <div class="bp-sheet__details">
                    <h2 id="bpSheetTitle" class="bp-sheet__title"></h2>
                    <p class="bp-sheet__price"></p>
                    <p class="bp-sheet__desc"></p>
                    ${groups.map((group, i) => groupHtml(group, i, groups.length)).join('')}
                    <p class="bp-sheet__error" role="alert" hidden></p>
                    <div class="bp-sheet__buy">
                        <button type="button" class="bp-sheet__add"></button>
                    </div>
                </div>
            </div>`;
        root.querySelector('.bp-sheet__title').textContent = item.label;
        root.querySelector('.bp-sheet__price').textContent = formatPrice(price);
        root.querySelector('.bp-sheet__desc').textContent = item.description || (isNecklace(category) ? NECKLACE.text : DEFAULT_TEXT);

        const gallery = root.querySelector('.bp-sheet__gallery');
        const pictures = buildPictures(item, { hover: false, eager: true, category });
        gallery.prepend(pictures);

        const addBtn = root.querySelector('.bp-sheet__add');
        const errorEl = root.querySelector('.bp-sheet__error');
        const chosen = {};   // group id → option id
        const optionsOf = group => [...root.querySelectorAll(`[data-group="${group.id}"] [role="radio"]`)];
        const canPick = option => option.getAttribute('aria-disabled') !== 'true';
        const missing = () => groups.find(g => !chosen[g.id]);
        let wasReady = false;

        /** Replays a short CSS animation on an element (the class comes off when it ends). */
        const play = (el, cls) => {
            el.classList.remove(cls);
            void el.offsetWidth;
            el.classList.add(cls);
            el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
        };

        const refresh = () => {
            groups.forEach(group => {
                const options = optionsOf(group);
                const firstFree = options.find(canPick);
                options.forEach(o => {
                    const on = o.dataset.value === chosen[group.id];
                    o.setAttribute('aria-checked', String(on));
                    o.tabIndex = on || (!chosen[group.id] && o === firstFree) ? 0 : -1;
                });
                // The heading shows what was picked: "Choose your letter · A"
                root.querySelector(`[data-group="${group.id}"]`).classList.toggle('is-done', !!chosen[group.id]);
                const pickedEl = root.querySelector(`[data-group="${group.id}"] .bp-sheet__picked`);
                const picked = group.options.find(o => o.id === chosen[group.id]);
                if (pickedEl && pickedEl.textContent !== (picked ? picked.title : '')) {
                    pickedEl.textContent = picked ? picked.title : '';
                    if (picked) play(pickedEl, 'is-new');
                }
            });
            const next = missing();
            addBtn.disabled = !!item.soldOut;
            addBtn.textContent = item.soldOut ? 'Sold out'
                : next ? `Choose your ${next.noun}` : `Add to cart · ${formatPrice(price)}`;
            // Everything chosen: the button gives a little glow to say it's ready
            const ready = !item.soldOut && !next;
            if (ready && !wasReady) play(addBtn, 'is-ready');
            wasReady = ready;
        };

        const choose = (group, option, focus) => {
            if (!canPick(option)) { play(option, 'is-nudged'); return; }
            const first = !chosen[group.id];
            chosen[group.id] = option.dataset.value;
            errorEl.hidden = true;
            refresh();
            if (focus) option.focus();
            // A flower slides the pictures to its close-up
            const picked = group.options.find(o => o.id === option.dataset.value);
            if (picked && picked.picture != null) showPicture(pictures, picked.picture);
            // The first pick in a group brings the next choice into view (necklaces: chain → flower → letter)
            const next = first && !focus && missing();
            if (next) root.querySelector(`[data-group="${next.id}"]`).scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
        };

        groups.forEach(group => {
            const options = optionsOf(group);
            options.forEach((option, i) => {
                option.addEventListener('click', () => choose(group, option));
                // Arrow keys move through the options, like radio buttons (up/down by a row in the letters),
                // passing over sold out ones
                option.addEventListener('keydown', e => {
                    const across = group.grid ? options.filter(o => o.offsetTop === options[0].offsetTop).length : 1;
                    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[e.key];
                    if (!step) return;
                    e.preventDefault();
                    const unit = Math.sign(step);
                    let to = i + step;
                    for (let tries = 0; tries < options.length; tries++) {
                        if (group.grid) { if (to < 0 || to >= options.length) return; }
                        else to = (to + options.length) % options.length;
                        if (canPick(options[to])) break;
                        to += unit;
                    }
                    if (options[to] && canPick(options[to])) choose(group, options[to], true);
                });
            });
        });

        addBtn.addEventListener('click', () => {
            if (item.soldOut) return;
            const next = missing();
            if (next) {
                errorEl.textContent = `Please choose your ${next.noun} first.`;
                errorEl.hidden = false;
                play(root.querySelector(`[data-group="${next.id}"] .bp-sheet__size-head`), 'is-nudged');
                const first = optionsOf(next).find(canPick) || optionsOf(next)[0];
                first.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
                first.focus({ preventScroll: true });
                return;
            }
            const flyFrom = pictures.querySelectorAll('.bp-pic img')[Number(pictures.dataset.index || 0)];
            const product = {
                file: item.file,
                label: item.label,
                price,
                subcollection: sub.name,
                group: item.group || null,
                img: thumbUrl(item.file),
                ...cartChoices(category, chosen),
            };
            close();
            if (window.NavilleraCart) window.NavilleraCart.add(product, flyFrom);
        });

        // Gallery arrows (computers; phones swipe), when there's more than one picture
        if (picturesOf(item, category).length > 1) {
            const prev = root.querySelector('.bp-sheet__arrow--prev');
            const next = root.querySelector('.bp-sheet__arrow--next');
            prev.hidden = next.hidden = false;
            prev.addEventListener('click', () => stepPicture(pictures, -1));
            next.addEventListener('click', () => stepPicture(pictures, 1));
        }

        const s = sheet = {
            root,
            returnFocus: fromEl || document.activeElement,
            onKey: e => { if (e.key === 'Escape') close(); },
        };
        root.querySelector('.bp-sheet__backdrop').addEventListener('click', close);
        root.querySelector('.bp-sheet__close').addEventListener('click', close);
        document.addEventListener('keydown', s.onKey);

        refresh();
        document.body.appendChild(root);
        document.documentElement.classList.add('bp-open');
        requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-open')));
        // The popup itself takes the focus (Tab goes on to the close button and the choices)
        root.querySelector('.bp-sheet__panel').focus({ preventScroll: true });
    }

    return { card, open, syncBadges, SIZES };
})();
