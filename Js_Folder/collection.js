(function () {
    /* ==========================================================
       DOM REFERENCES
       ========================================================== */

    // Results & states
    const resultsEl = document.getElementById('collectionResults');
    const emptyEl = document.getElementById('collectionEmpty');
    const noResultsEl = document.getElementById('collectionNoResults');

    // Hero / header
    const titleEl = document.getElementById('collectionTitle');
    const blurbEl = document.getElementById('collectionBlurb');
    const crumbEl = document.getElementById('crumbCurrent');

    // Toolbar (tabs + search)
    const toolbarEl = document.getElementById('collectionToolbar');
    const tabsEl = document.getElementById('collectionTabs');
    const searchEl = document.getElementById('collectionSearch');

    // Jump nav + custom scrollbar
    const jumpNavEl = document.getElementById('jumpNav');
    const jumpNavScrollbarEl = document.getElementById('jumpNavScrollbar');
    const jumpNavTrackEl = document.getElementById('jumpNavTrack');
    const jumpNavThumbEl = document.getElementById('jumpNavThumb');
    const jumpNavButterflyEl = document.getElementById('jumpNavButterfly');

    if (!resultsEl) return;

    /* ==========================================================
       CONSTANTS
       ========================================================== */

    // Fallback for a charm without a photo (letters and numbers show themselves): a small
    // sparkle icon, in the same line style as the cart's icons
    const FALLBACK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7L11 3.5z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/></svg>';

    /* ==========================================================
       STATE
       ========================================================== */

    let currentCategory = null;

    // The products: from Supabase (Js_Folder/products.js), or catalogue-data.js if it can't be reached
    let catalogue = (typeof CATALOGUE !== 'undefined') ? CATALOGUE : {};


    /* ==========================================================
       HELPERS
       ========================================================== */

    function slugify(str) {
        return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    }

    function formatPrice(price) {
        return `${Number(price).toFixed(2)} AED`;
    }

    // The product's small picture, in Supabase Storage (see products.js)
    const charmImageUrl = file => window.NavilleraProducts.pictureUrl(file);

    // Items are either { label, soldOut, file } objects or strings ("Label*" = sold out)
    function parseItem(raw) {
        if (raw && typeof raw === 'object') {
            return { label: raw.label, soldOut: !!raw.soldOut, file: raw.file || null, price: raw.price, wasPrice: raw.wasPrice ?? null, group: raw.group || null, description: raw.description || '', soldOutOptions: raw.soldOutOptions || null };
        }
        const soldOut = raw.trim().endsWith('*');
        const label = soldOut ? raw.trim().slice(0, -1).trim() : raw.trim();
        return { label, soldOut, file: null };
    }

    function materialClass(subName) {
        const n = subName.toLowerCase();
        if (n.includes('gold')) return 'charm-tile--gold';
        if (n.includes('silver')) return 'charm-tile--silver';
        return 'charm-tile--neutral';
    }

    /* ==========================================================
       BUILDERS - charm tiles & subcollection sections
       ========================================================== */

    function buildTile(item, matClass, sub, index) {
        const tile = document.createElement('div');
        const hasPhoto = !!item.file;
        const addable = !item.soldOut;
        // A Spotify charm: a wide live tile, and a window for the song (Js_Folder/spotify-charm.js)
        // (known by its section, "Spotify Charms": it has no builder category until the builder sells it)
        const sp = window.NavilleraSpotifyCharm;
        const spotify = sp && (sp.isSpotify(sub.name) || sp.isSpotify(item.group)) ? sp : null;

        tile.className = `charm-tile ${matClass}${hasPhoto ? ' has-photo' : ''}${spotify ? ' charm-tile--wide' : ''}${item.soldOut ? ' is-sold-out' : ''}${addable ? ' is-addable' : ''}`;
        tile.title = item.soldOut ? `${item.label} (sold out)` : `Tap to add ${item.label} to cart`;
        tile.dataset.label = item.label.toLowerCase();

        // --- Add-to-cart behaviour ---
        if (addable) {
            tile.setAttribute('role', 'button');
            tile.setAttribute('tabindex', '0');
            tile.dataset.cartKey = `${sub.name}::${item.file}`;

            const addToCart = () => {
                if (!window.NavilleraCart) return;
                const product = {
                    file: item.file,
                    label: item.label,
                    price: item.price ?? sub.price,
                    // On sale: the normal price, crossed out in the cart (products.js → withSale)
                    wasPrice: item.wasPrice ?? null,
                    subcollection: sub.name,
                    group: item.group || null,
                    img: item.file ? charmImageUrl(item.file) : null,
                };
                // A photo charm asks for the customer's photo first (Js_Folder/photo-charm.js)
                const photoCharm = window.NavilleraPhotoCharm;
                if (photoCharm && photoCharm.kindOf(product.group)) {
                    photoCharm.open(product, tile.querySelector('.charm-photo'));
                    return;
                }
                // A Spotify charm asks for the song (its metal is the tile that was tapped)
                if (spotify) {
                    spotify.open(product);
                    return;
                }
                window.NavilleraCart.add(product, tile.querySelector('.charm-photo'));
            };

            tile.addEventListener('click', addToCart);
            tile.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    addToCart();
                }
            });
        }

        // --- Photo or glyph ---
        if (spotify) {
            tile.appendChild(spotify.tilePicture(item, index));
        } else if (hasPhoto) {
            const img = document.createElement('img');
            img.className = 'charm-photo sk';
            img.src = charmImageUrl(item.file);
            img.alt = item.label;
            img.loading = 'lazy';
            img.decoding = 'async';
            tile.appendChild(img);
        } else {
            const glyphSpan = document.createElement('span');
            glyphSpan.className = 'charm-glyph';
            glyphSpan.setAttribute('aria-hidden', 'true');
            if (item.label.length === 1) glyphSpan.textContent = item.label;
            else glyphSpan.innerHTML = FALLBACK_ICON;
            tile.appendChild(glyphSpan);
        }

        // --- Label (skipped for single-character charms like letters) ---
        if (item.label.length > 1) {
            const labelSpan = document.createElement('span');
            labelSpan.className = 'charm-label';
            labelSpan.textContent = item.label;
            tile.appendChild(labelSpan);
        }

        // --- Badge: "Sold Out" or "+" / quantity ---
        if (item.soldOut) {
            const badge = document.createElement('span');
            badge.className = 'sold-out-badge';
            badge.textContent = 'Sold Out';
            tile.appendChild(badge);
        } else {
            const addBadge = document.createElement('span');
            addBadge.className = 'charm-tile__add-badge';
            addBadge.setAttribute('aria-hidden', 'true');
            addBadge.textContent = '+';
            tile.appendChild(addBadge);
        }

        return tile;
    }

    function buildSubcollection(sub) {
        const slug = slugify(sub.name);

        // Subcollections with a `gold` variant get a Silver/Gold toggle
        const goldSub = sub.gold ? { ...sub, ...sub.gold } : null;
        // Custom Charms: the photo charms, or the locket / the Spotify charms with their
        // "Locket Charm" / "Spotify Charm" switches
        const variants = sub.variants || [];

        // --- Section wrapper ---
        const section = document.createElement('section');
        section.className = 'subcollection';
        section.id = slug;

        // --- Header (title, optional Gold/Silver toggle, price) ---
        const header = document.createElement('div');
        header.className = 'subcollection__header';
        header.innerHTML = `
            <div class="subcollection__title">
                <h2>${sub.name}</h2>
                ${goldSub ? '<button type="button" class="gold-toggle-btn">Gold</button>' : ''}
                ${variants.map(v => `<button type="button" class="variant-toggle-btn" aria-pressed="false">${v.label}</button>`).join('')}
            </div>
            <span class="subcollection__price"></span>
        `;

        // --- Grid of tiles (pre-made bracelets and necklaces: big product cards, Js_Folder/bracelets.js) ---
        const bracelets = (currentCategory === 'bracelets' || currentCategory === 'necklaces') && window.NavilleraBracelets;
        const grid = document.createElement('div');
        grid.className = bracelets ? 'bracelet-grid' : 'charm-grid';

        const priceEl = header.querySelector('.subcollection__price');

        const renderItems = (subData) => {
            // A section whose charms have different prices (set in Supabase) shows its lowest
            const from = subData.samePrice === false ? 'from ' : '';
            // On sale (products.js → withSale): the normal price crossed out, and a Sale tag
            const sale = subData.wasPrice != null && subData.wasPrice > subData.price;
            priceEl.classList.toggle('is-sale', sale);
            priceEl.innerHTML = sale
                ? `${from}<s class="subcollection__was">${formatPrice(subData.wasPrice)}</s> <span class="subcollection__now">${formatPrice(subData.price)}</span> &middot; ${subData.unit} <span class="sale-tag">Sale</span>`
                : `${from}${formatPrice(subData.price)} &middot; ${subData.unit}`;
            grid.innerHTML = '';

            if (subData.items.length === 0) {
                const soon = document.createElement('p');
                soon.className = 'charm-grid__empty';
                soon.textContent = `${subData.name} are coming soon.`;
                grid.appendChild(soon);
                return;
            }

            const matClass = materialClass(subData.name);
            const items = subData.items.map(parseItem);
            // Sections marked `sortItems: true` show their links A–Z
            if (subData.sortItems) items.sort((a, b) => a.label.localeCompare(b.label));

            items.forEach((item, i) => {
                grid.appendChild(bracelets ? bracelets.card(item, subData, currentCategory) : buildTile(item, matClass, subData, i));
            });
            syncCartBadges();
        };

        // Render Silver first
        renderItems(sub);

        // --- Swap between Silver and Gold sets (items, price, cart name) ---
        if (goldSub) {
            const btn = header.querySelector('.gold-toggle-btn');

            btn.addEventListener('click', () => {
                const isGold = btn.classList.toggle('is-gold');
                btn.textContent = isGold ? 'Silver' : 'Gold';
                renderItems(isGold ? goldSub : sub);
            });
        }

        // --- Swap between the photo charms and the locket / the Spotify charms
        // (the switch that's on reads "Photo Charm", to go back) ---
        if (variants.length) {
            const btns = [...header.querySelectorAll('.variant-toggle-btn')];
            btns.forEach((btn, i) => btn.addEventListener('click', () => {
                const on = !btn.classList.contains('is-on');
                btns.forEach((b, j) => {
                    const lit = on && j === i;
                    b.classList.toggle('is-on', lit);
                    b.setAttribute('aria-pressed', String(lit));
                    b.textContent = lit ? variants[j].backLabel : variants[j].label;
                });
                renderItems(on ? { ...sub, ...variants[i] } : sub);
            }));

            // Search: "spotify" or "locket" turns on the switch whose charms match
            // (and a search for a photo charm turns it back off)
            const has = (set, q) => set.items.some(raw => parseItem(raw).label.toLowerCase().includes(q));
            section.showMatching = (q) => {
                const lit = btns.findIndex(b => b.classList.contains('is-on'));
                const showing = lit >= 0 ? variants[lit] : sub;
                if (has(showing, q)) return;
                const i = variants.findIndex(v => has(v, q) || v.label.toLowerCase().includes(q));
                if (i >= 0) btns[i].click();
                else if (lit >= 0 && has(sub, q)) btns[lit].click();
            };
        }

        section.append(header, grid);
        return { section, slug, itemCount: sub.items.length };
    }

    /* ==========================================================
       RENDERING & CATEGORY SWITCHING
       ========================================================== */

    function render(category) {
        const meta = (typeof CATEGORY_META !== 'undefined') ? CATEGORY_META[category] : null;
        const data = catalogue[category] || null;

        // Unknown category
        if (!meta || !data) {
            titleEl.textContent = 'Collection Not Found';
            blurbEl.textContent = "We couldn't find that collection. Pick one from the homepage.";
            crumbEl.textContent = 'Collections';
            if (toolbarEl) toolbarEl.hidden = true;
            emptyEl.hidden = false;
            emptyEl.querySelector('p').textContent = "We couldn't find that collection.";
            return;
        }

        document.title = `${meta.title} | NavilleraCharms`;
        titleEl.textContent = meta.title;
        blurbEl.textContent = meta.blurb;
        crumbEl.textContent = meta.title;

        // Known category with no items yet
        if (data.length === 0) {
            if (toolbarEl) toolbarEl.hidden = true;
            emptyEl.hidden = false;
            return;
        }

        // The Necklaces page is the necklace itself (its pictures and choices, Js_Folder/bracelets.js),
        // with bracelets under it in "You may also like"
        if (category === 'necklaces' && window.NavilleraBracelets) {
            const sub = data.find(s => s.items.length);
            if (toolbarEl) toolbarEl.hidden = true;
            if (!sub) { emptyEl.hidden = false; return; }
            const B = window.NavilleraBracelets;
            resultsEl.appendChild(B.productView(parseItem(sub.items[0]), sub, category, { level: 2, related: B.relatedFor(catalogue, null, null) }));
            return;
        }

        // Subcollection sections + matching jump-nav chips
        // Sections (and their jump-nav chips) are shown by price, lowest first;
        // sections with the same price keep their order from catalogue-data.js.
        // Pinned sections (a negative order in products.js, e.g. the photo charms) come first.
        const pinned = sub => Math.min(sub.order ?? 0, 0);
        const sorted = [...data].sort((a, b) => pinned(a) - pinned(b) || a.price - b.price);

        sorted.forEach(sub => {
            const { section, slug } = buildSubcollection(sub);
            resultsEl.appendChild(section);

            const chip = document.createElement('a');
            chip.href = `#${slug}`;
            chip.className = 'jumpnav__chip';
            chip.textContent = sub.name;
            jumpNavEl.appendChild(chip);
        });
    }

    function updateActiveTab(category) {
        if (!tabsEl) return;
        tabsEl.querySelectorAll('.collection-tabs__btn').forEach(btn => {
            const isActive = btn.dataset.category === category;
            btn.classList.toggle('is-active', isActive);
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
    }

    function switchCategory(category, { pushState = true, scroll = true } = {}) {
        currentCategory = category;

        // Reset page state
        resultsEl.innerHTML = '';
        jumpNavEl.innerHTML = '';
        if (searchEl) searchEl.value = '';
        if (noResultsEl) noResultsEl.hidden = true;
        if (emptyEl) emptyEl.hidden = true;
        if (toolbarEl) toolbarEl.hidden = false;

        // Draw the new category
        render(category);
        updateJumpNavFade();
        syncCartBadges();
        updateActiveTab(category);

        if (pushState) {
            const url = `${window.location.pathname}?category=${category}`;
            history.pushState({ category }, '', url);
        }
        if (scroll) {
            const hero = document.querySelector('.collection-hero');
            if (hero) hero.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    /* ==========================================================
       CART BADGES
       ========================================================== */

    function syncCartBadges() {
        if (!window.NavilleraCart || !window.NavilleraCart.getQty) return;
        if (window.NavilleraBracelets) window.NavilleraBracelets.syncBadges(resultsEl);
        resultsEl.querySelectorAll('.charm-tile[data-cart-key]').forEach(tile => {
            const badge = tile.querySelector('.charm-tile__add-badge');
            if (!badge) return;
            const qty = window.NavilleraCart.getQty(tile.dataset.cartKey);
            const inCart = qty > 0;
            badge.textContent = inCart ? (qty > 99 ? '99+' : String(qty)) : '+';
            badge.classList.toggle('has-qty', inCart);
        });
    }

    /* ==========================================================
       SEARCH
       ========================================================== */

    function applySearch(query) {
        const q = query.trim().toLowerCase();
        let anyVisible = false;

        resultsEl.querySelectorAll('.subcollection').forEach(section => {
            let sectionHasMatch = false;
            if (q && section.showMatching) section.showMatching(q);
            section.querySelectorAll('.charm-tile, .bracelet-card').forEach(tile => {
                const matches = !q || tile.dataset.label.includes(q);
                tile.hidden = !matches;
                if (matches) sectionHasMatch = true;
            });
            section.hidden = !sectionHasMatch && !!q;
            if (sectionHasMatch) anyVisible = true;

            const chip = jumpNavEl.querySelector(`a[href="#${section.id}"]`);
            if (chip) chip.hidden = !sectionHasMatch;
        });

        if (noResultsEl) noResultsEl.hidden = anyVisible || !q;
        updateJumpNavFade();
    }

    /* ==========================================================
       JUMP NAV - scroll fade & custom scrollbar
       ========================================================== */

    function updateJumpNavThumb() {
        if (!jumpNavThumbEl || jumpNavEl.scrollWidth <= 0) return;
        const widthPct = Math.max((jumpNavEl.clientWidth / jumpNavEl.scrollWidth) * 100, 8);
        const maxScroll = jumpNavEl.scrollWidth - jumpNavEl.clientWidth;
        const leftPct = maxScroll > 0 ? (jumpNavEl.scrollLeft / maxScroll) * (100 - widthPct) : 0;
        jumpNavThumbEl.style.width = widthPct + '%';
        jumpNavThumbEl.style.left = leftPct + '%';
        if (jumpNavButterflyEl) jumpNavButterflyEl.style.left = (leftPct + widthPct) + '%';
    }

    function updateJumpNavFade() {
        const overflowing = jumpNavEl.scrollWidth > jumpNavEl.clientWidth + 1;
        jumpNavEl.classList.toggle('is-scrollable', overflowing);
        if (jumpNavScrollbarEl) jumpNavScrollbarEl.classList.toggle('is-visible', overflowing);
        updateJumpNavThumb();
    }

    /* ==========================================================
       INIT
       ========================================================== */

    const params = new URLSearchParams(window.location.search);
    const category = (params.get('category') || '').toLowerCase();
    const productsReady = window.NavilleraProducts ? window.NavilleraProducts.load() : Promise.resolve(null);
    productsReady.then(rows => {
        if (rows) catalogue = window.NavilleraProducts.toCatalogue(rows);
        switchCategory(currentCategory ?? category, { pushState: false, scroll: false });
    });

    /* ==========================================================
       EVENT LISTENERS
       ========================================================== */

    // --- Cart ---
    window.addEventListener('navillera-cart-updated', syncCartBadges);

    // --- Category tabs ---
    if (tabsEl) {
        tabsEl.querySelectorAll('.collection-tabs__btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const cat = btn.dataset.category;
                if (cat === currentCategory) return;
                switchCategory(cat);
            });
        });
    }

    // --- Browser back / forward ---
    window.addEventListener('popstate', () => {
        const p = new URLSearchParams(window.location.search);
        const cat = (p.get('category') || '').toLowerCase();
        switchCategory(cat, { pushState: false, scroll: false });
    });

    // --- Re-measure jump nav once web fonts load ---
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(updateJumpNavFade);
    }

    // --- Search ---
    if (searchEl) {
        searchEl.addEventListener('input', () => applySearch(searchEl.value));
    }

    // --- Jump nav: scroll, resize, vertical wheel → horizontal scroll ---
    jumpNavEl.addEventListener('scroll', updateJumpNavThumb, { passive: true });
    window.addEventListener('resize', updateJumpNavFade);

    jumpNavEl.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        e.preventDefault();
        jumpNavEl.scrollLeft += e.deltaY;
    }, { passive: false });

    // --- Jump nav: click / drag on the custom scrollbar track ---
    if (jumpNavTrackEl) {
        let dragging = false;

        const scrollToClientX = (clientX) => {
            const rect = jumpNavTrackEl.getBoundingClientRect();
            const maxScroll = jumpNavEl.scrollWidth - jumpNavEl.clientWidth;
            if (maxScroll <= 0 || rect.width <= 0) return;
            const fraction = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
            jumpNavEl.scrollLeft = fraction * maxScroll;
        };

        jumpNavTrackEl.addEventListener('pointerdown', (e) => {
            dragging = true;
            jumpNavTrackEl.setPointerCapture(e.pointerId);
            scrollToClientX(e.clientX);
        });
        jumpNavTrackEl.addEventListener('pointermove', (e) => {
            if (dragging) scrollToClientX(e.clientX);
        });
        ['pointerup', 'pointercancel'].forEach(evt => {
            jumpNavTrackEl.addEventListener(evt, () => { dragging = false; });
        });
    }
})();
