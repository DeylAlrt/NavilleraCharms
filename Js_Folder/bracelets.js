/* ==============================================================
   PRE-MADE BRACELETS AND THE NECKLACE: cards and product pages
   --------------------------------------------------------------
   collection.html?category=bracelets shows each bracelet as a card
   (Js_Folder/collection.js asks for them here): 2 across on phones,
   3 or 4 on bigger screens. On computers, hovering a card zooms its
   photo and slides up "Quick add" with the sizes; a click on a size
   puts that size in the cart. Anywhere else on the card opens the
   bracelet's own page: product.html?item=<name>&in=<section>
   (Js_Folder/product.js).

   The product page (productView below): the pictures (thumbnails beside
   the big one on computers, a swipeable strip on phones), the name,
   price and description (admin panel), the choices, "Add to cart", and
   fold-out Details and Size guide. "You may also like" comes after.
   Every size costs the same; each size is its own cart line
   (Js_Folder/cart.js) and the builder's server checks the size again
   (src/lib/shopOrder.ts).

   THE NECKLACE has no card: the Necklaces page
   (collection.html?category=necklaces) is its product view. In place of
   the size it asks for the chain, the flower and the letter (NECKLACE
   below); every combination costs the same and is its own cart line.
   Its pictures are in the site's files (images/necklace/).
   ============================================================== */
window.NavilleraBracelets = (function () {
    // A copy of the builder's src/components/charmEditor/braceletSizes.ts (and size-guide.html) - keep them the same
    const SIZES = [
        { id: 'small', label: 'Small', links: 16, wrist: '14–15 cm', fit: 'Best for petite wrists or a snug fit' },
        { id: 'medium', label: 'Medium', links: 18, wrist: '16–17 cm', note: 'Most popular', fit: 'Most popular size. Comfortable for everyday wear' },
        { id: 'large', label: 'Large', links: 20, wrist: '18–19 cm', fit: 'For wider wrists or a relaxed fit' },
        { id: 'xl', label: 'XL', links: 22, wrist: '20–21 cm', fit: 'For wide wrists only' },
    ];

    // The necklace's choices and pictures (the first picture is its cover)
    const NECKLACE = {
        pictures: [1, 2, 3, 4].map(n => ({ src: `images/necklace/necklace-${n}.webp`, thumb: `images/necklace/necklace-${n}-thumb.webp` })),
        chains: [
            { id: 'snake', label: 'Snake Chain' },
            { id: 'cable', label: 'Cable Chain' },
        ],
        // `picture`: its close-up in `pictures` (the gallery goes to it when the flower is picked)
        flowers: [
            { id: 'blue', label: 'Blue Flower', thumb: 'images/necklace/necklace-4-thumb.webp', picture: 3 },
            { id: 'pink', label: 'Pink Flower', thumb: 'images/necklace/necklace-3-thumb.webp', picture: 2 },
        ],
        letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
        text: 'A dainty flower pendant with your initial on it. Pick your chain, your flower and your letter.',
    };
    const isNecklace = category => category === 'necklaces';
    // The lists above are also in the builder (src/lib/necklace.ts), which checks orders against them - keep them the same

    // The "Details" fold-out: only what the owner has confirmed
    const DETAILS = {
        bracelet: [
            ['Material', 'Stainless steel links'],
            ['Care', 'Water and tarnish resistant'],
            ['Sizes', 'Small 16 · Medium 18 · Large 20 · XL 22 links'],
        ],
        necklace: [
            ['Material', 'Stainless steel'],
            ['Care', 'Water and tarnish resistant'],
            ['Chain', 'Snake or Cable'],
            ['Flower', 'Blue or Pink'],
            ['Letter', 'Any letter, A to Z'],
        ],
    };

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
    const slugify = str => String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const esc = str => String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

    /** Replays a short CSS animation on an element (the class comes off when it ends). */
    function play(el, cls) {
        if (!el) return;
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
        el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
    }

    /* ----------------------------------------------------------
       Finding products (product.html, the reviews)
       ---------------------------------------------------------- */

    /** A bracelet's page. The necklace's is the Necklaces page. */
    function productUrl(item, sub, category) {
        if (isNecklace(category)) return 'collection.html?category=necklaces';
        return `product.html?item=${slugify(item.label)}&in=${slugify(sub.name)}`;
    }

    /** Every section of a page, with its Gold set (if it has one) as a section of its own. */
    const sectionsOf = (catalogue, category) => ((catalogue && catalogue[category]) || [])
        .flatMap(sub => [sub, sub.gold ? { ...sub, ...sub.gold } : null].filter(Boolean));

    /** Items are { label, soldOut, file, … } objects (products.js) or strings ("Label*" = sold out). */
    function toItem(raw) {
        if (raw && typeof raw === 'object') {
            return { label: raw.label, soldOut: !!raw.soldOut, file: raw.file || null, price: raw.price, group: raw.group || null, description: raw.description || '', soldOutOptions: raw.soldOutOptions || null };
        }
        const soldOut = String(raw).trim().endsWith('*');
        return { label: soldOut ? String(raw).trim().slice(0, -1).trim() : String(raw).trim(), soldOut, file: null };
    }

    /** The bracelet (or necklace) for product.html?item=…&in=…, or null. */
    function findProduct(catalogue, itemSlug, sectionSlug) {
        let fallback = null;
        for (const category of ['bracelets', 'necklaces']) {
            for (const sub of sectionsOf(catalogue, category)) {
                const raw = sub.items.find(i => slugify(toItem(i).label) === itemSlug);
                if (!raw) continue;
                const found = { item: toItem(raw), sub, category };
                if (!sectionSlug || slugify(sub.name) === sectionSlug) return found;
                fallback = fallback || found;
            }
        }
        return fallback;
    }

    /** Up to `count` other bracelets: its own section first, the ones in stock before the sold out. */
    function relatedFor(catalogue, item, sub, count = 4) {
        const all = sectionsOf(catalogue, 'bracelets').flatMap(s => s.items.map(raw => ({ item: toItem(raw), sub: s })))
            .filter(r => !(sub && r.sub.name === sub.name && r.item.label === (item && item.label)));
        const score = r => (sub && r.sub.name === sub.name ? 0 : 2) + (r.item.soldOut ? 1 : 0);
        return all.map((r, i) => ({ r, i })).sort((a, b) => score(a.r) - score(b.r) || a.i - b.i).slice(0, count).map(x => x.r);
    }

    /* ----------------------------------------------------------
       The pictures
       ---------------------------------------------------------- */

    /** A product's pictures, first one first: { src, thumb }. A bracelet has its one photo (admin panel) for now. */
    const picturesOf = (item, category) => (isNecklace(category)
        ? NECKLACE.pictures
        : [{ src: photoUrl(item.file), thumb: thumbUrl(item.file) }]);

    /**
     * The pictures in a strip: swipeable on phones (dots follow), and on the
     * product page on computers stacked, fading from one to the next.
     */
    function buildPictures(item, { hover, eager, category }) {
        const pics = picturesOf(item, category);
        const wrap = document.createElement('div');
        wrap.className = `bp-pics${hover && pics.length > 1 ? ' bp-pics--hover' : ''}`;
        wrap.dataset.index = '0';
        wrap.innerHTML = `
            <div class="bp-pics__track">${pics.map((_, i) => `<div class="bp-pic${i ? '' : ' is-current'}"><img alt=""></div>`).join('')}</div>
            ${pics.length > 1 ? `<div class="bp-pics__dots" aria-hidden="true">${pics.map((_, i) => `<span${i ? '' : ' class="is-active"'}></span>`).join('')}</div>` : ''}`;

        const imgs = wrap.querySelectorAll('.bp-pic img');
        imgs.forEach((img, i) => {
            img.alt = i ? `${item.label}, picture ${i + 1}` : item.label;
            img.decoding = 'async';
            img.draggable = false;
            if (!eager) img.loading = 'lazy';
            img.src = pics[i].src;
        });
        const first = imgs[0];
        if (first.complete) wrap.classList.add('is-ready');
        else {
            first.addEventListener('load', () => wrap.classList.add('is-ready'), { once: true });
            first.addEventListener('error', () => wrap.classList.add('is-ready'), { once: true });
        }

        // A swipe on a phone picks the picture
        const track = wrap.querySelector('.bp-pics__track');
        track.addEventListener('scroll', () => {
            if (track.scrollWidth <= track.clientWidth + 1) return;
            setCurrent(wrap, Math.round(track.scrollLeft / Math.max(track.clientWidth, 1)));
        }, { passive: true });
        return wrap;
    }

    /** Marks picture `index` as the one shown (dots, thumbnails, the computer's fade). */
    function setCurrent(wrap, index) {
        if (Number(wrap.dataset.index) === index && wrap.querySelector('.bp-pic.is-current')) return;
        wrap.dataset.index = String(index);
        wrap.querySelectorAll('.bp-pic').forEach((p, i) => p.classList.toggle('is-current', i === index));
        wrap.querySelectorAll('.bp-pics__dots span').forEach((d, i) => d.classList.toggle('is-active', i === index));
        wrap.dispatchEvent(new CustomEvent('bp-picture', { detail: index }));
    }

    /** Shows picture `index`: slides the strip on phones, fades on computers. */
    function showPicture(wrap, index) {
        const count = wrap.querySelectorAll('.bp-pic').length;
        index = (index + count) % count;
        setCurrent(wrap, index);
        const track = wrap.querySelector('.bp-pics__track');
        if (track.scrollWidth > track.clientWidth + 1) {
            track.scrollTo({ left: index * track.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
        }
    }

    /* ----------------------------------------------------------
       The cart
       ---------------------------------------------------------- */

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

    function addToCart(item, sub, category, chosen, flyFrom) {
        if (!window.NavilleraCart) return;
        window.NavilleraCart.add({
            file: item.file,
            label: item.label,
            price: item.price ?? sub.price,
            subcollection: sub.name,
            group: item.group || null,
            img: thumbUrl(item.file),
            ...cartChoices(category, chosen),
        }, flyFrom);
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
     * A bracelet's card for a grid. `sub` is its section (name, price). The
     * name is a link to its page, and the whole card is too; computers also
     * get "Quick add" with the sizes over the photo.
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

        // Quick add: a size straight into the cart (bracelets in stock; the necklace has three choices)
        if (!item.soldOut && !isNecklace(category)) {
            pictures.insertAdjacentHTML('beforeend', `
                <div class="bc-quick" role="group" aria-label="Quick add ${esc(item.label)}">
                    <p class="bc-quick__label" aria-hidden="true"><span class="bc-quick__ask">Quick add</span><span class="bc-quick__done">${CHECK}<span></span></span></p>
                    <div class="bc-quick__sizes"><div class="bc-quick__row">${SIZES.map((s, i) => `<button type="button" data-size="${s.id}" style="--i: ${i}" aria-label="Add ${s.label}, ${s.links} links, to the cart">${s.label}</button>`).join('')}</div></div>
                </div>`);
            const quick = pictures.querySelector('.bc-quick');
            let doneTimer = 0;
            quick.addEventListener('click', e => {
                const btn = e.target.closest('button[data-size]');
                if (!btn) return;
                e.preventDefault();
                e.stopPropagation();
                const size = SIZES.find(s => s.id === btn.dataset.size);
                addToCart(item, sub, category, { size: size.id }, pictures.querySelector('.bp-pic img'));
                // "✓ Medium added" for a moment
                quick.querySelector('.bc-quick__done span').textContent = `${size.label} added`;
                quick.classList.add('is-added');
                play(btn, 'is-pressed');
                clearTimeout(doneTimer);
                doneTimer = setTimeout(() => quick.classList.remove('is-added'), 1800);
            });
        }

        const info = document.createElement('div');
        info.className = 'bracelet-card__info';
        info.innerHTML = `
            <h3 class="bracelet-card__name"><a class="bracelet-card__link"></a></h3>
            <p class="bracelet-card__price"></p>`;
        const link = info.querySelector('.bracelet-card__link');
        link.href = productUrl(item, sub, category);
        link.textContent = item.label;
        if (item.soldOut) link.setAttribute('aria-label', `${item.label} (sold out)`);
        info.querySelector('.bracelet-card__price').textContent = formatPrice(item.price ?? sub.price);

        el.append(pictures, info);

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
       The choices (a bracelet's size; the necklace's chain, flower, letter)
       ---------------------------------------------------------- */

    /**
     * Each choice is a group of options; `grid` lays them out as small squares
     * (the letters). `noun` goes in "Choose your …".
     */
    function choicesFor(category, item) {
        if (!isNecklace(category)) {
            return [{
                id: 'size', noun: 'size', guide: true,
                options: SIZES.map(s => ({ id: s.id, title: s.label, note: s.note, detail: `<span>${s.links} links</span><span>Wrist ${s.wrist}</span>` })),
            }];
        }
        const out = soldOutChoices(item);
        const isOut = (kind, id) => (out[kind] || []).includes(id);
        return [
            { id: 'chain', noun: 'chain', options: NECKLACE.chains.map(c => ({ id: c.id, title: c.label, out: isOut('chain', c.id) })) },
            { id: 'flower', noun: 'flower', options: NECKLACE.flowers.map(f => ({ id: f.id, title: f.label, thumb: f.thumb, out: isOut('flower', f.id), picture: f.picture })) },
            { id: 'letter', noun: 'letter', grid: true, options: NECKLACE.letters.map(l => ({ id: l, title: l, out: isOut('letter', l) })) },
        ];
    }

    function optionHtml(option, group) {
        // A sold out choice stays in its place, greyed out, and can't be picked
        const out = option.out ? ' is-out" aria-disabled="true' : '';
        if (group.grid) {
            return `<button type="button" class="pv-letter${out}" role="radio" aria-checked="false" tabindex="-1" data-value="${option.id}"${option.out ? ` aria-label="${option.title}, sold out"` : ''}>${option.title}</button>`;
        }
        const badge = option.out ? '<span class="pv-opt__badge pv-opt__badge--out">Sold out</span>'
            : option.note ? `<span class="pv-opt__badge">${option.note}</span>` : '';
        return `
            <button type="button" class="pv-opt${option.thumb ? ' pv-opt--pic' : ''}${out}" role="radio" aria-checked="false" tabindex="-1" data-value="${option.id}">
                ${option.thumb ? `<img class="pv-opt__img" src="${option.thumb}" alt="" loading="lazy" decoding="async">` : ''}
                <span class="pv-opt__text">
                    <span class="pv-opt__title">${option.title}</span>
                    ${option.detail ? `<span class="pv-opt__detail">${option.detail}</span>` : ''}
                    ${badge}
                </span>
                <span class="pv-opt__check">${CHECK}</span>
            </button>`;
    }

    /**
     * A choice's heading and options. With more than one choice (the necklace),
     * each heading gets its number (a tick once it's picked) and a line comes
     * between them, so it's clear there's more to pick.
     */
    function groupHtml(group, index, count, level) {
        const labelId = `pvChoice-${group.id}`;
        const steps = count > 1;
        return `
            ${steps && index > 0 ? '<div class="pv-divider" aria-hidden="true"></div>' : ''}
            <div class="pv-choice${steps ? ' pv-choice--step' : ''}" data-group="${group.id}">
                <div class="pv-choice__head">
                    <h${level} id="${labelId}" class="pv-choice__title">${steps ? `<span class="pv-step" aria-hidden="true"><span class="pv-step__n">${index + 1}</span><span class="pv-step__check">${CHECK}</span></span>` : ''}Choose your ${group.noun}<span class="pv-choice__picked" aria-hidden="true"></span></h${level}>
                    ${group.guide ? '<button type="button" class="pv-choice__guide">Size guide</button>' : ''}
                </div>
                <div class="${group.grid ? 'pv-letters' : 'pv-opts'}" role="radiogroup" aria-labelledby="${labelId}">
                    ${group.options.map(o => optionHtml(o, group)).join('')}
                </div>
            </div>`;
    }

    /* ----------------------------------------------------------
       Fold-outs: Details, Size guide
       ---------------------------------------------------------- */

    function foldsHtml(category) {
        const rows = DETAILS[isNecklace(category) ? 'necklace' : 'bracelet'];
        const details = `
            <details class="pv-fold" data-fold="details" open>
                <summary><span>Details</span><span class="pv-fold__sign" aria-hidden="true"></span></summary>
                <div class="pv-fold__body"><div class="pv-fold__inner">
                    <dl class="pv-specs">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
                </div></div>
            </details>`;
        if (isNecklace(category)) return details;
        return `${details}
            <details class="pv-fold" data-fold="size">
                <summary><span>Size guide</span><span class="pv-fold__sign" aria-hidden="true"></span></summary>
                <div class="pv-fold__body"><div class="pv-fold__inner">
                    <p class="pv-guide__lead">Wrap a measuring tape or string around your wrist where you wear your bracelet. It should feel snug, not tight. Measure in centimetres and find your size below.</p>
                    <table class="pv-guide__table">
                        <thead><tr><th scope="col">Size</th><th scope="col">Links</th><th scope="col">Wrist</th><th scope="col">Fit</th></tr></thead>
                        <tbody>${SIZES.map(s => `<tr><th scope="row">${s.label}</th><td>${s.links}</td><td>${s.wrist}</td><td>${s.fit}</td></tr>`).join('')}</tbody>
                    </table>
                    <p class="pv-guide__tip"><strong>Not sure which size to choose?</strong> We recommend 18 links as a standard fit. For a snug fit, choose 1 link less. For a breathable fit, choose the exact size listed above.</p>
                    <a class="pv-guide__more" href="${SIZE_GUIDE_URL}">Open the full size guide</a>
                </div></div>
            </details>`;
    }

    /** Opens or closes a fold-out, its height easing open (a plain switch with reduced motion). */
    function setFold(det, open) {
        const body = det.querySelector('.pv-fold__body');
        if (det.open === open) return;
        if (reducedMotion() || !body.animate) { det.open = open; return; }
        body.getAnimations().forEach(a => a.cancel());
        if (open) {
            det.open = true;
            body.animate([{ height: '0px', opacity: 0 }, { height: `${body.scrollHeight}px`, opacity: 1 }],
                { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        } else {
            det.classList.add('is-closing');
            const a = body.animate([{ height: `${body.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
                { duration: 280, easing: 'cubic-bezier(0.4, 0, 1, 1)' });
            a.onfinish = () => { det.open = false; det.classList.remove('is-closing'); };
        }
    }

    /* ----------------------------------------------------------
       The product view (product.html; the Necklaces page)
       ---------------------------------------------------------- */

    /**
     * A product's page content. `level`: the name's heading level (1 on its
     * own page, 2 on the Necklaces page under the page's own heading).
     * `related`: [{ item, sub }] for "You may also like".
     */
    function productView(item, sub, category, { level = 1, related = [] } = {}) {
        const price = item.price ?? sub.price;
        item = { ...item, soldOut: wholeSoldOut(item, category) };
        const groups = choicesFor(category, item);
        const pics = picturesOf(item, category);

        const root = document.createElement('div');
        root.className = 'pv-wrap';
        root.innerHTML = `
            <article class="pv${isNecklace(category) ? ' pv--necklace' : ''}${pics.length > 1 ? ' pv--many' : ''}" aria-labelledby="pvTitle">
                <div class="pv__gallery">
                    ${pics.length > 1 ? `<div class="pv-thumbs" role="group" aria-label="Pictures">${pics.map((p, i) => `
                        <button type="button" class="pv-thumb" data-index="${i}" aria-label="Picture ${i + 1}"${i ? '' : ' aria-current="true"'}><img src="${p.thumb}" alt="" decoding="async"></button>`).join('')}
                    </div>` : ''}
                    <div class="pv-stage">
                        ${pics.length > 1 ? `
                            <button type="button" class="pv-stage__arrow pv-stage__arrow--prev" aria-label="Previous picture">${ARROW}</button>
                            <button type="button" class="pv-stage__arrow pv-stage__arrow--next" aria-label="Next picture">${ARROW}</button>` : ''}
                    </div>
                </div>
                <div class="pv__info">
                    <h${level} id="pvTitle" class="pv__title"></h${level}>
                    <p class="pv__price"><span class="pv__amount"></span>${item.soldOut ? '<span class="pv__stock">Sold out</span>' : ''}</p>
                    <p class="pv__desc"></p>
                    <div class="pv__choices">${groups.map((g, i) => groupHtml(g, i, groups.length, level + 1)).join('')}</div>
                    <p class="pv__error" role="alert" hidden></p>
                    <div class="pv__buy">
                        <button type="button" class="pv__add"><span class="pv__add-text"></span><span class="pv__add-done" aria-hidden="true">${CHECK}Added to cart</span></button>
                    </div>
                    <div class="pv__folds">${foldsHtml(category)}</div>
                </div>
            </article>
            ${related.length ? `
                <section class="pv-related" aria-labelledby="pvRelated">
                    <h${level + 1} id="pvRelated" class="pv-related__title">You may also like</h${level + 1}>
                    <div class="bracelet-grid pv-related__grid"></div>
                </section>` : ''}`;

        const view = root.querySelector('.pv');
        root.querySelector('.pv__title').textContent = item.label;
        root.querySelector('.pv__amount').textContent = formatPrice(price);
        root.querySelector('.pv__desc').textContent = item.description || (isNecklace(category) ? NECKLACE.text : DEFAULT_TEXT);

        // --- The pictures ---
        const stage = root.querySelector('.pv-stage');
        const pictures = buildPictures(item, { hover: false, eager: true, category });
        stage.prepend(pictures);
        const thumbs = [...root.querySelectorAll('.pv-thumb')];
        thumbs.forEach(t => t.addEventListener('click', () => showPicture(pictures, Number(t.dataset.index))));
        pictures.addEventListener('bp-picture', e => thumbs.forEach((t, i) => {
            if (i === e.detail) t.setAttribute('aria-current', 'true');
            else t.removeAttribute('aria-current');
        }));
        const prev = root.querySelector('.pv-stage__arrow--prev');
        const next = root.querySelector('.pv-stage__arrow--next');
        if (prev) prev.addEventListener('click', () => showPicture(pictures, Number(pictures.dataset.index) - 1));
        if (next) next.addEventListener('click', () => showPicture(pictures, Number(pictures.dataset.index) + 1));

        // Computers: the picture zooms in under the mouse, following it
        const canZoom = () => window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').matches && !reducedMotion();
        pictures.addEventListener('pointermove', e => {
            if (!canZoom() || e.target.closest('button')) { pictures.classList.remove('is-zoomed'); return; }
            const r = pictures.getBoundingClientRect();
            pictures.style.setProperty('--zx', `${((e.clientX - r.left) / r.width) * 100}%`);
            pictures.style.setProperty('--zy', `${((e.clientY - r.top) / r.height) * 100}%`);
            pictures.classList.add('is-zoomed');
        });
        pictures.addEventListener('pointerleave', () => pictures.classList.remove('is-zoomed'));

        // --- The choices ---
        const addBtn = root.querySelector('.pv__add');
        const addText = root.querySelector('.pv__add-text');
        const errorEl = root.querySelector('.pv__error');
        const chosen = {};   // group id → option id
        const groupEl = group => root.querySelector(`[data-group="${group.id}"]`);
        const optionsOf = group => [...groupEl(group).querySelectorAll('[role="radio"]')];
        const canPick = option => option.getAttribute('aria-disabled') !== 'true';
        const missing = () => groups.find(g => !chosen[g.id]);
        let wasReady = false;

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
                groupEl(group).classList.toggle('is-done', !!chosen[group.id]);
                const pickedEl = groupEl(group).querySelector('.pv-choice__picked');
                const picked = group.options.find(o => o.id === chosen[group.id]);
                if (pickedEl.textContent !== (picked ? picked.title : '')) {
                    pickedEl.textContent = picked ? picked.title : '';
                    if (picked) play(pickedEl, 'is-new');
                }
            });
            const next = missing();
            addBtn.disabled = !!item.soldOut;
            addText.textContent = item.soldOut ? 'Sold out'
                : next ? `Choose your ${next.noun}` : `Add to cart · ${formatPrice(price)}`;
            addBtn.classList.toggle('is-waiting', !item.soldOut && !!next);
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
            // A flower shows its close-up
            const picked = group.options.find(o => o.id === option.dataset.value);
            if (picked && picked.picture != null) showPicture(pictures, picked.picture);
            // Phones: the first pick in a group brings the next choice into view (chain → flower → letter)
            const next = first && !focus && missing();
            if (next && window.matchMedia('(max-width: 899px)').matches) {
                groupEl(next).scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
            }
        };

        groups.forEach(group => {
            const options = optionsOf(group);
            options.forEach((option, i) => {
                option.addEventListener('click', () => choose(group, option));
                // Arrow keys move through the options, like radio buttons (up/down by a row in a grid),
                // passing over sold out ones
                option.addEventListener('keydown', e => {
                    const across = options.filter(o => o.offsetTop === options[0].offsetTop).length;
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

        let addedTimer = 0;
        addBtn.addEventListener('click', () => {
            if (item.soldOut) return;
            const next = missing();
            if (next) {
                errorEl.textContent = `Please choose your ${next.noun} first.`;
                errorEl.hidden = false;
                play(groupEl(next).querySelector('.pv-choice__head'), 'is-nudged');
                const first = optionsOf(next).find(canPick) || optionsOf(next)[0];
                first.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
                first.focus({ preventScroll: true });
                return;
            }
            const flyFrom = pictures.querySelectorAll('.bp-pic img')[Number(pictures.dataset.index || 0)];
            addToCart(item, sub, category, chosen, flyFrom);
            // "✓ Added to cart" for a moment; the choices stay, to add another
            addBtn.classList.add('is-added');
            clearTimeout(addedTimer);
            addedTimer = setTimeout(() => addBtn.classList.remove('is-added'), 1800);
        });

        // --- Fold-outs ---
        root.querySelectorAll('.pv-fold').forEach(det => {
            det.querySelector('summary').addEventListener('click', e => {
                e.preventDefault();
                setFold(det, !det.open || det.classList.contains('is-closing'));
            });
        });
        const guideBtn = root.querySelector('.pv-choice__guide');
        if (guideBtn) {
            guideBtn.addEventListener('click', () => {
                const fold = root.querySelector('[data-fold="size"]');
                setFold(fold, true);
                fold.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
                fold.querySelector('summary').focus({ preventScroll: true });
            });
        }

        // --- You may also like ---
        const grid = root.querySelector('.pv-related__grid');
        if (grid) related.forEach(r => grid.appendChild(card(r.item, r.sub, 'bracelets')));

        refresh();
        // Comes in as it's put on the page: the pictures, then the details one after another
        if (!reducedMotion()) {
            [...view.querySelectorAll('.pv__info > *')].forEach((el, i) => el.style.setProperty('--d', `${0.08 + i * 0.06}s`));
            view.classList.add('is-entering');
        }
        return root;
    }

    return { card, productView, productUrl, findProduct, relatedFor, syncBadges, slugify, SIZES };
})();
