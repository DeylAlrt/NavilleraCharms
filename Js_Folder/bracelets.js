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
   ============================================================== */
window.NavilleraBracelets = (function () {
    // A copy of the builder's src/components/charmEditor/braceletSizes.ts (and size-guide.html) - keep them the same
    const SIZES = [
        { id: 'small', label: 'Small', links: 16, wrist: '14–15 cm' },
        { id: 'medium', label: 'Medium', links: 18, wrist: '16–17 cm', note: 'Most popular' },
        { id: 'large', label: 'Large', links: 20, wrist: '18–19 cm' },
        { id: 'xl', label: 'XL', links: 22, wrist: '20–21 cm' },
    ];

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
    const picturesOf = item => [photoUrl(item.file)];

    /** The pictures, side by side in a swipeable strip (dots when there's more than one). */
    function buildPictures(item, { hover, eager }) {
        const urls = picturesOf(item);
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

    /** A bracelet's card for the collection grid. `sub` is its section (name, price). */
    function card(item, sub) {
        const el = document.createElement('article');
        el.className = `bracelet-card${item.soldOut ? ' is-sold-out' : ''}`;
        el.dataset.label = item.label.toLowerCase();
        el.dataset.cartKey = keyOf(item, sub);

        const pictures = buildPictures(item, { hover: true });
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
        openBtn.setAttribute('aria-label', `${item.label}: choose a size${item.soldOut ? ' (sold out)' : ''}`);
        info.querySelector('.bracelet-card__price').textContent = formatPrice(item.price ?? sub.price);

        el.append(pictures, info);
        // The whole card opens it (a swipe on a phone isn't a tap); the name is the keyboard's way in
        el.addEventListener('click', () => open(item, sub, openBtn));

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

    function sizeOptionHtml(size) {
        return `
            <button type="button" class="bp-size" role="radio" aria-checked="false" tabindex="-1" data-size="${size.id}">
                <span class="bp-size__text">
                    <span class="bp-size__title">${size.label}${size.note ? ` <span class="bp-size__badge">${size.note}</span>` : ''}</span>
                    <span class="bp-size__detail">${size.links} links &middot; wrist ${size.wrist}</span>
                </span>
                <span class="bp-size__check">${CHECK}</span>
            </button>`;
    }

    /** Opens the popup for a bracelet. `fromEl` gets the focus back when it closes. */
    function open(item, sub, fromEl) {
        if (sheet) close();
        const price = item.price ?? sub.price;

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

                    <div class="bp-sheet__size-head">
                        <h3 id="bpSizeLabel">Choose your size</h3>
                        <a href="${SIZE_GUIDE_URL}" target="_blank" rel="noopener">Size guide</a>
                    </div>
                    <div class="bp-sheet__sizes" role="radiogroup" aria-labelledby="bpSizeLabel">
                        ${SIZES.map(sizeOptionHtml).join('')}
                    </div>
                    <p class="bp-sheet__error" role="alert" hidden></p>
                    <div class="bp-sheet__buy">
                        <button type="button" class="bp-sheet__add"></button>
                    </div>
                </div>
            </div>`;
        root.querySelector('.bp-sheet__title').textContent = item.label;
        root.querySelector('.bp-sheet__price').textContent = formatPrice(price);
        root.querySelector('.bp-sheet__desc').textContent = item.description || DEFAULT_TEXT;

        const gallery = root.querySelector('.bp-sheet__gallery');
        const pictures = buildPictures(item, { hover: false, eager: true });
        gallery.prepend(pictures);

        const options = [...root.querySelectorAll('.bp-size')];
        const addBtn = root.querySelector('.bp-sheet__add');
        const errorEl = root.querySelector('.bp-sheet__error');
        let chosen = null;

        const refresh = () => {
            options.forEach(o => {
                const on = o.dataset.size === (chosen && chosen.id);
                o.setAttribute('aria-checked', String(on));
                o.tabIndex = on || (!chosen && o === options[0]) ? 0 : -1;
            });
            addBtn.disabled = !!item.soldOut;
            addBtn.textContent = item.soldOut ? 'Sold out'
                : chosen ? `Add to cart · ${formatPrice(price)}` : 'Choose your size';
        };

        const choose = (option, focus) => {
            chosen = SIZES.find(s => s.id === option.dataset.size);
            errorEl.hidden = true;
            refresh();
            if (focus) option.focus();
        };

        options.forEach((option, i) => {
            option.addEventListener('click', () => choose(option));
            // Arrow keys move through the sizes, like radio buttons
            option.addEventListener('keydown', e => {
                const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                e.preventDefault();
                choose(options[(i + step + options.length) % options.length], true);
            });
        });

        addBtn.addEventListener('click', () => {
            if (item.soldOut) return;
            if (!chosen) {
                errorEl.textContent = 'Please choose your size first.';
                errorEl.hidden = false;
                options[0].focus();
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
                size: chosen.id,
                sizeLabel: chosen.label,
                sizeDetail: `${chosen.links} links`,
            };
            close();
            if (window.NavilleraCart) window.NavilleraCart.add(product, flyFrom);
        });

        // Gallery arrows (computers; phones swipe), when there's more than one picture
        if (picturesOf(item).length > 1) {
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
        // The popup itself takes the focus (Tab goes on to the close button and the sizes)
        root.querySelector('.bp-sheet__panel').focus({ preventScroll: true });
    }

    return { card, open, syncBadges, SIZES };
})();
