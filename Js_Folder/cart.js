(function () {
    const STORAGE_KEY = 'navillera-cart';

    // Orders, promo codes and online payments go through the charm builder's
    // server, which prices the cart itself from the products in Supabase and
    // emails the shop - prices and names in the browser are never trusted.
    const API = 'https://builder.navilleracharms.com/api';
    const ZIINA_PAYMENT_ENDPOINT = `${API}/shop-payment-intent`;
    const ORDER_ENDPOINT = `${API}/shop-order`;
    const PROMO_ENDPOINT = `${API}/check-promo`;
    // Back from Ziina: asks whether the payment really went through (the server asks Ziina)
    const PAYMENT_STATUS_ENDPOINT = `${API}/payment-status`;
    // The Ziina payment on its way, kept while the customer is on Ziina's page
    const PENDING_PAYMENT_KEY = 'navillera-ziina-payment';

    // Spam protection (Js_Folder/human-check.js): set up when the order form first opens.
    const humanCheckTools = window.NavilleraHumanCheck || { honeypotHtml: () => '', mount: () => ({ enabled: false, getToken: () => '', reset() {} }) };
    let humanCheck = null;
    // --------------------------------------------------------------------

    // { code, percent, minSpend } once the server accepts a code. A code with a minimum
    // spend stays here while the cart is below it, and works once it's reached.
    let appliedPromo = null;

    // --- Bundle offer: 10 Premium, Dangling or Custom links → up to 8 Classic links free
    // (photo, locket and Spotify charms count as Premium).
    // One bundle per order; the priciest Classic links are the free ones. A copy of
    // the charm builder's src/lib/linkBundle.ts (the server prices orders with that
    // one) - keep the two the same. ---
    const LINK_BUNDLE = {
        premiumNeeded: 10,
        freeClassic: 8,
        // Builder categories in Supabase ("Gold Premium Charms" is in "Premium Charms")
        premium: ['Premium Charms', 'Animals', 'Cars', 'Characters', 'Flags', 'Sports', 'Dangling Charms', 'Custom Charms', 'Locket Charms', 'Spotify Charms'],
        classic: ['Plain Charms', 'Colored Charms', 'Concave Charms', 'Gold Outline Charms'],
    };

    /** An item's builder category (from Supabase), or else its section without "Gold " in front. */
    function bundleGroupOf(item) {
        if (item.group) return item.group;
        const section = (item.subcollection || '').split(/ [\u2014(]/)[0].trim();   // "Plain Charms (Colors)" → "Plain Charms"
        if (LINK_BUNDLE.premium.includes(section) || LINK_BUNDLE.classic.includes(section)) return section;
        return section.startsWith('Gold ') ? section.slice(5) : section;
    }

    function workOutBundle() {
        let premiumCount = 0;
        const classic = [];
        cart.forEach(item => {
            const group = bundleGroupOf(item);
            if (LINK_BUNDLE.premium.includes(group)) premiumCount += item.qty;
            else if (LINK_BUNDLE.classic.includes(group)) classic.push(item);
        });
        const unlocked = premiumCount >= LINK_BUNDLE.premiumNeeded;
        const freeQty = new Map();
        let left = unlocked ? LINK_BUNDLE.freeClassic : 0;
        let saving = 0;
        classic.slice().sort((a, b) => b.price - a.price).forEach(item => {
            const n = Math.min(left, item.qty);
            if (n <= 0) return;
            freeQty.set(itemKey(item), n);
            saving += n * item.price;
            left -= n;
        });
        return {
            premiumCount,
            unlocked,
            premiumToGo: Math.max(LINK_BUNDLE.premiumNeeded - premiumCount, 0),
            freeUsed: unlocked ? LINK_BUNDLE.freeClassic - left : 0,
            freeLeft: left,
            freeQty,
            saving: Math.round(saving * 100) / 100,
        };
    }

    /** The progress line at the top of the cart, or null before any Premium link is in it. */
    function bundleMessage(b) {
        const { premiumNeeded, freeClassic } = LINK_BUNDLE;
        if (!b.unlocked) {
            if (b.premiumCount === 0) return null;
            return `${b.premiumCount}/${premiumNeeded} Premium charms. Add ${b.premiumToGo} more Premium, Dangling or Custom charm${b.premiumToGo === 1 ? '' : 's'} to get ${freeClassic} Classic charms free.`;
        }
        if (b.freeLeft > 0) return `You can now pick ${freeClassic} free Classic charms (Plain, Colored, Concave or Outline charms). ${b.freeLeft} of ${freeClassic} left.`;
        return `All ${freeClassic} free Classic charms picked. You save ${b.saving.toFixed(2)} AED.`;
    }

    /** Same as the builder's src/lib/promoRules.ts: delivery never counts towards a minimum spend. */
    function minSpendProblem(code, minSpend, itemsTotal) {
        if (!minSpend || Math.round(itemsTotal * 100) / 100 >= minSpend) return null;
        const more = Math.round((minSpend - itemsTotal) * 100) / 100;
        return `${code} needs at least AED ${minSpend.toFixed(2)} of items (delivery doesn't count). Add AED ${more.toFixed(2)} more to use it.`;
    }

    function readCart() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(parsed)) return [];
            // Pictures are always made fresh from the product's photo name, so carts
            // saved before the pictures moved to Supabase Storage still show them
            const pictureUrl = window.NavilleraProducts && window.NavilleraProducts.pictureUrl;
            // Sections renamed since the cart was filled ("Concave Links" → "Concave Charms": products.js)
            const rename = (window.NavilleraProducts && window.NavilleraProducts.currentSection) || (name => name);
            return parsed.map(item => {
                if (!item || typeof item !== 'object') return item;
                const next = { ...item, subcollection: rename(item.subcollection), group: rename(item.group) };
                if (typeof next.label === 'string') next.label = next.label.replace(/Keychain Link$/, 'Keychain Charm');
                // (a photo charm keeps its own picture: the charm with the customer's photo in it,
                // and a necklace its flower's picture, from the site's files)
                // (a Spotify charm too: the charm with the song's colour and code)
                if (pictureUrl && next.file && !next.photo && !next.necklace && !next.spotify) next.img = pictureUrl(next.file);
                return next;
            });
        } catch {
            return [];
        }
    }

    let cart = readCart();
    let bundleWasUnlocked = workOutBundle().unlocked;

    function persist() {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch {}
        // The 10th Premium link just went in: say the Classic links are free now
        const unlocked = workOutBundle().unlocked;
        if (unlocked && !bundleWasUnlocked) showBundlePopup();
        if (!unlocked) hideBundlePopup();
        bundleWasUnlocked = unlocked;
        renderItems();
        updateBadge();
        window.dispatchEvent(new CustomEvent('navillera-cart-updated'));
    }

    /** Any text from the saved cart (names, sections, sizes, a Spotify charm's song), safe to put in the cart's HTML. */
    const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    /** The product's key, "<section>::<file>" (the same for every photo charm of a product). */
    function baseKey(item) {
        return `${item.subcollection}::${item.file}`;
    }

    /**
     * A cart line's key: every photo charm is its own line (its own photo), and
     * a pre-made bracelet has a line per size, and a necklace a line per chain,
     * flower and letter (Js_Folder/bracelets.js).
     */
    function itemKey(item) {
        if (item.photo) return `${baseKey(item)}::${item.photo.path}`;
        // A Spotify charm has a line per song (the same song twice is 2 of that line)
        if (item.spotify) return `${baseKey(item)}::spotify:${item.spotify.track}`;
        if (item.necklace) return `${baseKey(item)}::necklace:${item.necklace.chain}-${item.necklace.flower}-${item.necklace.letter}`;
        return item.size ? `${baseKey(item)}::size:${item.size}` : baseKey(item);
    }

    /** How many of a product ("<section>::<file>") are in the cart. */
    function getQty(key) {
        return cart.filter(i => baseKey(i) === key).reduce((sum, i) => sum + i.qty, 0);
    }

    // `fromEl` (optional) is the tapped charm's picture: a copy of it flies
    // into the cart icon, then the icon bounces (Css_Folder/interactions.css).
    function addToCart(item, fromEl) {
        const key = itemKey(item);
        const existing = !item.photo && cart.find(i => itemKey(i) === key);
        if (existing) {
            existing.qty += 1;
        } else {
            cart.push({ ...item, qty: 1 });
        }
        persist();
        showToast(item.size ? `${item.label} (${item.sizeLabel})` : item.necklace ? `${item.label} (${item.choiceText})` : item.spotify ? `${item.label} (${item.spotify.song})` : item.label);
        flyToCart(fromEl, bumpCartIcon);
    }

    function bumpCartIcon() {
        const btn = document.getElementById('cartBtn');
        if (!btn) return;
        btn.classList.remove('is-bumped');
        void btn.offsetWidth; // restart the animation on quick repeat taps
        btn.classList.add('is-bumped');
    }

    function flyToCart(fromEl, onArrive) {
        const btn = document.getElementById('cartBtn');
        const from = fromEl && fromEl.getBoundingClientRect();
        const to = btn && btn.getBoundingClientRect();
        if (!from || !to || !from.width || !to.width || !fromEl.animate) { onArrive(); return; }

        const fly = fromEl.cloneNode(true);
        fly.className = 'cart-fly';
        fly.removeAttribute('loading');
        fly.style.left = from.left + 'px';
        fly.style.top = from.top + 'px';
        fly.style.width = from.width + 'px';
        fly.style.height = from.height + 'px';
        document.body.appendChild(fly);

        const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
        const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
        fly.animate([
            { transform: 'translate(0, 0) scale(1)', opacity: 1 },
            { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 60}px) scale(0.75)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.4 },
        ], { duration: 650, easing: 'ease-in-out' }).onfinish = () => {
            fly.remove();
            onArrive();
        };
    }

    function removeFromCart(key) {
        cart = cart.filter(i => itemKey(i) !== key);
        persist();
    }

    function setQty(key, qty) {
        if (qty <= 0) { removeFromCart(key); return; }
        const item = cart.find(i => itemKey(i) === key);
        if (!item) return;
        item.qty = qty;
        persist();
    }

    function cartCount() {
        return cart.reduce((sum, i) => sum + i.qty, 0);
    }

    function cartSubtotal() {
        return cart.reduce((sum, i) => sum + i.price * i.qty, 0);
    }

    /** The items after the free bundle links - what a promo code's minimum spend and % go by. */
    function cartItemsTotal() {
        return Math.max(Math.round((cartSubtotal() - workOutBundle().saving) * 100) / 100, 0);
    }

    function promoProblem() {
        return appliedPromo ? minSpendProblem(appliedPromo.code, appliedPromo.minSpend, cartItemsTotal()) : null;
    }

    /** The applied code, while the cart reaches its minimum spend. */
    function activePromo() {
        return appliedPromo && !promoProblem() ? appliedPromo : null;
    }

    function cartDiscount() {
        const promo = activePromo();
        return promo ? Math.round(cartItemsTotal() * promo.percent * 100) / 100 : 0;
    }

    function cartTotalAfterDiscount() {
        return Math.max(cartItemsTotal() - cartDiscount(), 0);
    }

    // --- Line icons (same set and style as the charm builder's Icon.tsx): 24px grid,
    // rounded strokes, drawn in the text colour ---
    const ICON_PATHS = {
        sparkles: '<path d="M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7L11 3.5z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"/>',
        message: '<path d="M12 4a8 8 0 1 1-4 14.9L4 20l1.1-3.9A8 8 0 0 1 12 4z"/>',
        plane: '<path d="M12 2.5c.9 0 1.5.8 1.5 1.8v5.2l7.5 4.5v2l-7.5-2.3V18l2 1.5V21L12 20l-3.5 1v-1.5l2-1.5v-4.3L3 16v-2l7.5-4.5V4.3c0-1 .6-1.8 1.5-1.8z"/>',
        phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
        bag: '<path d="M5.5 8h13l-1 12.5h-11z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
        metro: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 10h12M8.5 17l-2 4M15.5 17l2 4"/><circle cx="9" cy="13.5" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="13.5" r="1" fill="currentColor" stroke="none"/>',
        home: '<path d="M3.5 11L12 3.8l8.5 7.2"/><path d="M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
        card: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>',
        cash: '<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
        bank: '<path d="M3.5 9.5L12 4.5l8.5 5H3.5z"/><path d="M6 12v5M10 12v5M14 12v5M18 12v5M4 20h16"/>',
        success: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13M12 16.5h.01"/>',
    };

    function iconSvg(name, extraClass = '') {
        return `<svg class="cart-icon${extraClass ? ' ' + extraClass : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`;
    }

    // --- Delivery & payment choices (kept in sync with the charm builder's
    // src/components/charmEditor/orderOptions.ts) ---
    const DELIVERY_OPTIONS = [
        { id: 'pickup', method: 'pickup', title: 'Pick up', detail: 'Barsha Heights (Tecom)', fee: 0 },
        { id: 'metro-dic-sat', method: 'metro', title: 'DIC Metro', detail: 'Saturday', fee: 0 },
        { id: 'metro-dic', method: 'metro', title: 'DIC Metro', detail: 'Thursday or Friday', fee: 3 },
        { id: 'metro-moe', method: 'metro', title: 'MOE Metro', detail: 'Thursday or Friday', fee: 6 },
        { id: 'metro-dmcc', method: 'metro', title: 'DMCC Metro', detail: 'Thursday or Friday', fee: 6 },
        { id: 'metro-burjuman', method: 'metro', title: 'Burjuman Metro', detail: 'Thursday or Friday', fee: 9 },
        { id: 'metro-union', method: 'metro', title: 'Union Metro', detail: 'Thursday or Friday', fee: 9 },
        { id: 'home', method: 'home', title: 'Home delivery', detail: 'Anywhere in the UAE (Jeebly)', fee: 20, needsAddress: true },
    ];
    const DELIVERY_METHODS = [
        { method: 'pickup', icon: 'bag', title: 'Pick up', detail: 'Barsha Heights (Tecom)', price: 'FREE' },
        { method: 'metro', icon: 'metro', title: 'Metro meet-up', detail: 'We meet you at a metro station', price: 'FREE – 9 AED' },
        { method: 'home', icon: 'home', title: 'Home delivery', detail: 'Anywhere in the UAE (Jeebly)', price: '20 AED' },
    ];
    const PAYMENT_OPTIONS = [
        { id: 'ziina', icon: 'card', title: 'Pay online now (Ziina)', detail: "You'll be redirected to Ziina to pay securely (card, Apple Pay or Google Pay)" },
        { id: 'cod', icon: 'cash', title: 'Cash on Delivery', detail: 'Pay in cash when you get your order' },
        { id: 'bank', icon: 'bank', title: 'Bank Transfer', detail: "We'll send our bank details on WhatsApp" },
    ];

    let deliveryMethod = null;   // 'pickup' | 'metro' | 'home'
    let deliveryOptionId = '';   // one of DELIVERY_OPTIONS (metro needs a station picked too)
    let paymentMethod = null;    // one of PAYMENT_OPTIONS

    function getDeliveryOption() {
        return DELIVERY_OPTIONS.find(o => o.id === deliveryOptionId) || null;
    }

    function getDeliveryFee() {
        const option = getDeliveryOption();
        return option ? option.fee : 0;
    }

    function formatFee(fee) {
        return fee === 0 ? 'FREE' : `${fee} AED`;
    }

    function describeDelivery(option, address) {
        if (option.method === 'pickup') return `Pick up: ${option.detail}`;
        if (option.method === 'metro') return `Metro meet-up: ${option.title} (${option.detail})`;
        return `Home delivery (Jeebly), Address: ${address.trim()}`;
    }

    /** A big tap-to-choose card that behaves like a radio button. */
    function optionCardHtml({ group, value, icon, title, detail, price, disabled }) {
        return `
            <button type="button" class="cart-option" role="radio" aria-checked="false" data-group="${group}" data-value="${value}"${disabled ? ' disabled' : ''}>
                ${icon ? `<span class="cart-option__icon" aria-hidden="true">${iconSvg(icon)}</span>` : ''}
                <span class="cart-option__text">
                    <span class="cart-option__title">${title}</span>
                    <span class="cart-option__detail">${detail}</span>
                </span>
                ${price ? `<span class="cart-option__price${price === 'FREE' ? ' cart-option__price--free' : ''}">${price}</span>` : ''}
                <span class="cart-option__check" aria-hidden="true"></span>
            </button>`;
    }

    let overlayEl, drawerEl, itemsEl, emptyMsgEl, summaryEl;
    let subtotalValueEl, summaryTotalValueEl;
    let formEl, statusEl, deliveryFeeValueEl, totalValueEl;
    let promoInputEl, promoApplyBtnEl, promoMsgEl, discountRowEl, discountValueEl;
    let formDiscountRowEl, formDiscountValueEl;

    function buildDrawer() {
        overlayEl = document.createElement('div');
        overlayEl.className = 'cart-overlay';
        overlayEl.id = 'cartOverlay';

        drawerEl = document.createElement('aside');
        drawerEl.className = 'cart-drawer';
        drawerEl.setAttribute('aria-label', 'Shopping cart');
        drawerEl.innerHTML = `
            <div class="cart-drawer__header">
                <h2>My Cart</h2>
                <button type="button" class="cart-drawer__close" id="cartCloseBtn" aria-label="Close cart">&times;</button>
            </div>

            <div class="cart-drawer__items" id="cartItems"></div>
            <p class="cart-drawer__empty" id="cartEmptyMsg" hidden>
                Your cart is empty. Browse the <a href="collection.html?category=links">charm collection</a> to add some.
            </p>

            <div class="cart-drawer__summary" id="cartSummary">
                <h3 class="cart-form__totals-heading">Price Details</h3>
                <div class="cart-drawer__row"><span>Total Product Price</span><span id="cartSubtotalValue">0.00 AED</span></div>

                <div class="cart-promo">
                    <input type="text" id="cartPromoInput" class="cart-promo__input" placeholder="Promo code" autocomplete="off">
                    <button type="button" class="cart-promo__btn" id="cartPromoApplyBtn">Apply</button>
                </div>
                <p class="cart-promo__msg" id="cartPromoMsg" role="status" aria-live="polite"></p>

                <div class="cart-drawer__row cart-drawer__row--discount" id="cartBundleRow" hidden>
                    <span id="cartBundleLabel">Free Classic charms</span><span id="cartBundleValue">-0.00 AED</span>
                </div>
                <div class="cart-drawer__row cart-drawer__row--discount" id="cartDiscountRow" hidden>
                    <span>Discount</span><span id="cartDiscountValue">-0.00 AED</span>
                </div>

                <div class="cart-drawer__row cart-drawer__row--total"><span>Order Total</span><span id="cartSummaryTotalValue">0.00 AED</span></div>
                <div class="cart-actions">
                    <button type="button" class="cart-btn cart-btn--secondary" id="cartBackBtn">Back</button>
                    <button type="button" class="cart-btn cart-btn--primary" id="cartProceedBtn">Proceed Order</button>
                </div>
            </div>

            <form class="cart-order-form" id="cartOrderForm" novalidate hidden>
                <p class="cart-form__intro">Just 3 easy steps ${iconSvg('sparkles', 'cart-icon--accent')}</p>

                <section class="cart-step">
                    <h3 class="cart-step__heading"><span class="cart-step__num">1</span>Your details</h3>
                    <label class="cart-form__label">Email address
                        <input type="email" name="email" class="cart-form__input" placeholder="you@example.com" autocomplete="email" required>
                    </label>
                    <label class="cart-form__label">Mobile number (WhatsApp)
                        <input type="tel" name="phone" class="cart-form__input" placeholder="971 5X XXX XXXX" inputmode="numeric" autocomplete="tel" required>
                        <span class="cart-form__hint">We'll message you on WhatsApp ${iconSvg('message')}</span>
                    </label>
                    <label class="cart-form__label">Your name
                        <input type="text" name="name" class="cart-form__input" autocomplete="name" required>
                    </label>
                </section>

                <section class="cart-step">
                    <h3 class="cart-step__heading"><span class="cart-step__num">2</span>How do you want to get it?</h3>
                    <div class="cart-options" role="radiogroup" aria-label="Delivery option">
                        ${DELIVERY_METHODS.map(m => optionCardHtml({ group: 'method', value: m.method, icon: m.icon, title: m.title, detail: m.detail, price: m.price })).join('')}
                        ${optionCardHtml({ group: 'method', value: 'international', icon: 'plane', title: 'International shipping', detail: 'Coming soon', disabled: true })}
                    </div>

                    <div class="cart-suboptions" id="cartMetroStations" hidden>
                        <span class="cart-form__label">Pick a metro station</span>
                        <div class="cart-options" role="radiogroup" aria-label="Metro station">
                            ${DELIVERY_OPTIONS.filter(o => o.method === 'metro').map(o => optionCardHtml({ group: 'station', value: o.id, title: o.title, detail: o.detail, price: formatFee(o.fee) })).join('')}
                        </div>
                    </div>

                    <label class="cart-form__label" id="cartAddressField" hidden>Your home address
                        <textarea name="address" class="cart-form__input cart-form__textarea" placeholder="Building, street, area, emirate"></textarea>
                    </label>
                </section>

                <section class="cart-step">
                    <h3 class="cart-step__heading"><span class="cart-step__num">3</span>How do you want to pay?</h3>
                    <div class="cart-options" role="radiogroup" aria-label="Payment option">
                        ${PAYMENT_OPTIONS.map(p => optionCardHtml({ group: 'payment', value: p.id, icon: p.icon, title: p.title, detail: p.detail })).join('')}
                    </div>
                </section>

                <label class="cart-form__label"><span>Anything else? <span class="cart-form__optional">(optional)</span></span>
                    <textarea name="notes" class="cart-form__input cart-form__textarea" placeholder="e.g. a gift message"></textarea>
                </label>

                <p class="cart-form__note">${iconSvg('phone')}<span><strong>Note:</strong> Further details will be sent to your WhatsApp number.</span></p>

                <div class="cart-form__totals">
                    <h3 class="cart-form__totals-heading">Price Details</h3>
                    <div class="cart-drawer__row"><span>Charms</span><span id="cartFormSubtotal">0.00 AED</span></div>
                    <div class="cart-drawer__row cart-drawer__row--discount" id="cartFormBundleRow" hidden><span id="cartFormBundleLabel">Free Classic charms</span><span id="cartFormBundleValue">-0.00 AED</span></div>
                    <div class="cart-drawer__row cart-drawer__row--discount" id="cartFormDiscountRow" hidden><span>Discount</span><span id="cartFormDiscountValue">-0.00 AED</span></div>
                    <div class="cart-drawer__row"><span>Delivery</span><span id="cartDeliveryFeeValue">Not chosen</span></div>
                    <div class="cart-drawer__row cart-drawer__row--total"><span>Total to pay</span><span id="cartTotalValue">0.00 AED</span></div>
                </div>

                ${humanCheckTools.honeypotHtml()}
                <div id="cartHumanCheck"></div>

                <p class="cart-order-status" id="cartOrderStatus" role="status" aria-live="polite"></p>
                <div class="cart-actions">
                    <button type="button" class="cart-btn cart-btn--secondary" id="cartFormBackBtn">Back</button>
                    <button type="submit" class="cart-btn cart-btn--primary" id="cartFormSubmitBtn">Place my order</button>
                </div>
            </form>
        `;

        document.body.appendChild(overlayEl);
        document.body.appendChild(drawerEl);
        buildToast();
        buildBundlePopup();

        itemsEl = drawerEl.querySelector('#cartItems');
        emptyMsgEl = drawerEl.querySelector('#cartEmptyMsg');
        summaryEl = drawerEl.querySelector('#cartSummary');
        subtotalValueEl = drawerEl.querySelector('#cartSubtotalValue');
        summaryTotalValueEl = drawerEl.querySelector('#cartSummaryTotalValue');
        formEl = drawerEl.querySelector('#cartOrderForm');
        statusEl = drawerEl.querySelector('#cartOrderStatus');
        deliveryFeeValueEl = drawerEl.querySelector('#cartDeliveryFeeValue');
        totalValueEl = drawerEl.querySelector('#cartTotalValue');
        promoInputEl = drawerEl.querySelector('#cartPromoInput');
        promoApplyBtnEl = drawerEl.querySelector('#cartPromoApplyBtn');
        promoMsgEl = drawerEl.querySelector('#cartPromoMsg');
        discountRowEl = drawerEl.querySelector('#cartDiscountRow');
        discountValueEl = drawerEl.querySelector('#cartDiscountValue');
        formDiscountRowEl = drawerEl.querySelector('#cartFormDiscountRow');
        formDiscountValueEl = drawerEl.querySelector('#cartFormDiscountValue');

        overlayEl.addEventListener('click', closeDrawer);
        drawerEl.querySelector('#cartCloseBtn').addEventListener('click', closeDrawer);
        drawerEl.querySelector('#cartBackBtn').addEventListener('click', closeDrawer);
        drawerEl.querySelector('#cartProceedBtn').addEventListener('click', showOrderForm);
        drawerEl.querySelector('#cartFormBackBtn').addEventListener('click', hideOrderForm);
        formEl.addEventListener('click', handleOptionClick);
        formEl.querySelector('input[name="phone"]').addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 15);
        });
        formEl.addEventListener('submit', handleOrderSubmit);
        promoApplyBtnEl.addEventListener('click', applyPromoCode);
        promoInputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); applyPromoCode(); }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && drawerEl.classList.contains('is-open')) closeDrawer();
        });
    }

    /** Asks the server about the code (Supabase). "First order only" is checked again when ordering. */
    function applyPromoCode() {
        const code = (promoInputEl.value || '').trim().toUpperCase();
        if (!code) {
            promoMsgEl.textContent = 'Enter a promo code.';
            promoMsgEl.className = 'cart-promo__msg cart-promo__msg--error';
            return;
        }

        promoApplyBtnEl.disabled = true;
        fetch(PROMO_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
        })
            .then(res => res.json().catch(() => ({ success: false })))
            .then(result => {
                if (!result.success) {
                    appliedPromo = null;
                    promoMsgEl.textContent = result.error || "That code isn't valid.";
                    promoMsgEl.className = 'cart-promo__msg cart-promo__msg--error';
                } else {
                    // The message (applied, or how much more to add) is written by renderItems()
                    appliedPromo = { code: result.code, percent: result.percent, minSpend: result.minSpend || null };
                }
                renderItems();
            })
            .catch(() => {
                promoMsgEl.textContent = "We couldn't check the code right now. Please try again.";
                promoMsgEl.className = 'cart-promo__msg cart-promo__msg--error';
            })
            .finally(() => { promoApplyBtnEl.disabled = false; });
    }

    /** The server turned the code down when ordering: take it off, so the next try goes through without it. */
    function dropPromo(message) {
        appliedPromo = null;
        if (promoInputEl) promoInputEl.value = '';
        if (promoMsgEl) { promoMsgEl.textContent = message; promoMsgEl.className = 'cart-promo__msg cart-promo__msg--error'; }
        renderItems();
    }

    function renderItems() {
        if (!itemsEl) return;
        itemsEl.innerHTML = '';

        const isEmpty = cart.length === 0;
        emptyMsgEl.hidden = !isEmpty;
        summaryEl.hidden = isEmpty;

        const bundle = workOutBundle();
        const bundleText = bundleMessage(bundle);
        if (bundleText) {
            const note = document.createElement('p');
            note.className = 'cart-bundle' + (bundle.unlocked ? ' cart-bundle--unlocked' : '');
            note.setAttribute('role', 'status');
            note.innerHTML = iconSvg('sparkles', 'cart-icon--accent');
            note.appendChild(document.createElement('span')).textContent = bundleText;
            itemsEl.appendChild(note);
        }

        cart.forEach(item => {
            const key = itemKey(item);
            const free = bundle.freeQty.get(key) || 0;
            const fullPrice = (item.price * item.qty).toFixed(2);
            // On sale (products.js → withSale): the normal price crossed out
            const onSale = item.wasPrice != null && item.wasPrice > item.price;
            const priceHtml = free > 0
                ? `<s class="cart-item__was">${((onSale ? item.wasPrice : item.price) * item.qty).toFixed(2)} AED</s> ${(item.price * (item.qty - free)).toFixed(2)} AED <span class="cart-item__free">${free === item.qty ? 'Free' : `${free} free`}</span>`
                : onSale ? `<s class="cart-item__was">${(item.wasPrice * item.qty).toFixed(2)} AED</s> ${fullPrice} AED <span class="sale-tag">Sale</span>`
                : `${fullPrice} AED`;
            const row = document.createElement('div');
            row.className = 'cart-item';
            row.innerHTML = `
                <button type="button" class="cart-item__remove" aria-label="Remove ${escapeHtml(item.label)}">&times;</button>
                <div class="cart-item__thumb">${item.img ? `<img src="${escapeHtml(item.img)}" alt="" loading="lazy" decoding="async">` : ''}</div>
                <div class="cart-item__info">
                    <span class="cart-item__label">${escapeHtml(item.label)}</span>
                    <span class="cart-item__sub">${escapeHtml(item.subcollection)}</span>
                    ${item.size ? `<span class="cart-item__size">Size: <strong>${escapeHtml(item.sizeLabel)}</strong>${item.sizeDetail ? ` &middot; ${escapeHtml(item.sizeDetail)}` : ''}</span>` : ''}
                    ${item.necklace ? `<span class="cart-item__size">${escapeHtml(item.choiceText).replace(/ · /g, ' &middot; ')}</span>` : ''}
                    ${item.spotify ? `<span class="cart-item__song"><strong>${escapeHtml(item.spotify.song)}</strong> &middot; ${escapeHtml(item.spotify.artist)}</span>` : ''}
                    ${item.photo ? '<span class="cart-item__photo-note">With your photo</span>' : `<div class="cart-item__qty-row">
                        <span class="cart-item__qty-text">Qty:</span>
                        <button type="button" class="cart-item__qty-btn" data-action="dec">&minus;</button>
                        <span class="cart-item__qty-value">${escapeHtml(item.qty)}</span>
                        <button type="button" class="cart-item__qty-btn" data-action="inc">+</button>
                    </div>`}
                    <span class="cart-item__price">${priceHtml}</span>
                </div>
            `;
            if (!item.photo) {
                row.querySelector('[data-action="dec"]').addEventListener('click', () => setQty(key, item.qty - 1));
                row.querySelector('[data-action="inc"]').addEventListener('click', () => setQty(key, item.qty + 1));
            }
            row.querySelector('.cart-item__remove').addEventListener('click', () => removeFromCart(key));
            itemsEl.appendChild(row);
        });

        const subtotal = cartSubtotal();
        const discount = cartDiscount();
        if (subtotalValueEl) subtotalValueEl.textContent = `${subtotal.toFixed(2)} AED`;
        showBundleRow(drawerEl.querySelector('#cartBundleRow'), bundle);

        // Promo message: applied, or how much more the cart needs for the code's minimum spend
        if (appliedPromo && promoMsgEl) {
            const problem = promoProblem();
            promoMsgEl.textContent = problem || `"${appliedPromo.code}" applied: ${Math.round(appliedPromo.percent * 100)}% off!`;
            promoMsgEl.className = 'cart-promo__msg ' + (problem ? 'cart-promo__msg--error' : 'cart-promo__msg--success');
        }
        if (discountRowEl) discountRowEl.hidden = discount <= 0;
        if (discountValueEl) discountValueEl.textContent = `-${discount.toFixed(2)} AED`;
        if (summaryTotalValueEl) summaryTotalValueEl.textContent = `${cartTotalAfterDiscount().toFixed(2)} AED`;

        updateFormTotals();
    }

    /** "Free Classic links (8)  -28.00 AED", shown once some links are free. */
    function showBundleRow(row, bundle) {
        if (!row) return;
        row.hidden = bundle.saving <= 0;
        row.firstElementChild.textContent = `Free Classic charms (${bundle.freeUsed})`;
        row.lastElementChild.textContent = `-${bundle.saving.toFixed(2)} AED`;
    }

    function updateFormTotals() {
        if (!formEl) return;
        showBundleRow(formEl.querySelector('#cartFormBundleRow'), workOutBundle());
        const subtotal = cartSubtotal();
        const discount = cartDiscount();
        const fee = getDeliveryFee();
        const total = cartTotalAfterDiscount() + fee;
        formEl.querySelector('#cartFormSubtotal').textContent = `${subtotal.toFixed(2)} AED`;
        if (formDiscountRowEl) formDiscountRowEl.hidden = discount <= 0;
        if (formDiscountValueEl) formDiscountValueEl.textContent = `-${discount.toFixed(2)} AED`;
        deliveryFeeValueEl.textContent = getDeliveryOption() ? formatFee(fee) : 'Not chosen';
        totalValueEl.textContent = `${total.toFixed(2)} AED`;
        const submitBtn = document.getElementById('cartFormSubmitBtn');
        if (submitBtn && !submitBtn.disabled) submitBtn.textContent = paymentMethod === 'ziina' ? 'Continue to payment' : 'Place my order';
    }

    function handleOptionClick(e) {
        const card = e.target.closest('.cart-option');
        if (!card || card.disabled) return;
        const { group, value } = card.dataset;
        if (group === 'method') {
            deliveryMethod = value;
            deliveryOptionId = value === 'metro' ? '' : DELIVERY_OPTIONS.find(o => o.method === value).id;
        } else if (group === 'station') {
            deliveryOptionId = value;
        } else if (group === 'payment') {
            paymentMethod = value;
        }
        updateDeliveryUI();
    }

    /** Syncs the option cards, the metro/address/date fields that depend on them, and the totals. */
    function updateDeliveryUI() {
        if (!formEl) return;
        const option = getDeliveryOption();
        const selectedFor = { method: deliveryMethod, station: deliveryOptionId, payment: paymentMethod };
        formEl.querySelectorAll('.cart-option').forEach(card => {
            card.setAttribute('aria-checked', String(selectedFor[card.dataset.group] === card.dataset.value));
        });

        formEl.querySelector('#cartMetroStations').hidden = deliveryMethod !== 'metro';
        formEl.querySelector('#cartAddressField').hidden = !(option && option.needsAddress);
        updateFormTotals();
    }

    function resetOrderChoices() {
        deliveryMethod = null;
        deliveryOptionId = '';
        paymentMethod = null;
        updateDeliveryUI();
    }

    /** Plain-language reason the form can't be sent yet, or null when it's complete. */
    function findMissingStep(data) {
        const option = getDeliveryOption();
        if (!data.email || !data.phone || !data.name) return 'Please fill in your email, WhatsApp number and name (step 1).';
        if (data.phone.replace(/\D/g, '').length < 7) return 'Please type your full WhatsApp number with the country code (step 1), e.g. 971 50 123 4567.';
        if (!deliveryMethod) return 'Please choose how you want to get your order (step 2).';
        if (!option) return 'Please choose a metro station (step 2).';
        if (option.needsAddress && !(data.address || '').trim()) return 'Please type your home address (step 2).';
        if (!paymentMethod) return 'Please choose how you want to pay (step 3).';
        if (humanCheck && humanCheck.enabled && !humanCheck.getToken()) return 'Please tick the "I\'m human" check.';
        return null;
    }

    function updateBadge() {
        const btn = document.getElementById('cartBtn');
        if (!btn) return;
        let badge = btn.querySelector('.cart-badge');
        const count = cartCount();

        if (count === 0) {
            if (badge) badge.remove();
            return;
        }

        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'cart-badge';
            btn.appendChild(badge);
        }
        badge.textContent = count > 99 ? '99+' : String(count);
    }

    function openDrawer() {
        overlayEl.classList.add('is-active');
        drawerEl.classList.add('is-open');
        document.body.classList.add('cart-open');
    }

    let toastEl, toastLabelEl, toastHideTimer;

    function buildToast() {
        toastEl = document.createElement('div');
        toastEl.className = 'cart-toast';
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        toastEl.innerHTML = `
            <span class="cart-toast__check" aria-hidden="true">&check;</span>
            <span class="cart-toast__text">Added <strong id="cartToastLabel"></strong> to cart</span>
            <button type="button" class="cart-toast__view-btn" id="cartToastViewBtn">View Cart</button>
        `;
        document.body.appendChild(toastEl);
        toastLabelEl = toastEl.querySelector('#cartToastLabel');
        toastEl.querySelector('#cartToastViewBtn').addEventListener('click', () => {
            hideToast();
            openDrawer();
        });
    }

    // --- "You can now pick 8 free Classic links" popup ---
    let bundlePopEl, bundlePopTimer;

    function buildBundlePopup() {
        bundlePopEl = document.createElement('div');
        bundlePopEl.className = 'cart-bundle-pop';
        bundlePopEl.setAttribute('role', 'status');
        bundlePopEl.setAttribute('aria-live', 'polite');
        bundlePopEl.innerHTML = `
            <div class="cart-bundle-pop__row">
                <span class="cart-bundle-pop__icon" aria-hidden="true">${iconSvg('sparkles')}</span>
                <div>
                    <p class="cart-bundle-pop__title">Bundle unlocked!</p>
                    <p class="cart-bundle-pop__text">You can now pick ${LINK_BUNDLE.freeClassic} free Classic charms! Any Plain, Colored, Concave or Outline charms you add (up to ${LINK_BUNDLE.freeClassic}) are on us.</p>
                </div>
            </div>
            <button type="button" class="cart-btn cart-btn--primary cart-bundle-pop__btn">Got it</button>
        `;
        bundlePopEl.querySelector('.cart-bundle-pop__btn').addEventListener('click', hideBundlePopup);
        document.body.appendChild(bundlePopEl);
    }

    function showBundlePopup() {
        if (!bundlePopEl) return;
        hideToast();
        bundlePopEl.classList.add('is-visible');
        clearTimeout(bundlePopTimer);
        bundlePopTimer = setTimeout(hideBundlePopup, 8000);
    }

    function hideBundlePopup() {
        if (!bundlePopEl) return;
        bundlePopEl.classList.remove('is-visible');
        clearTimeout(bundlePopTimer);
    }

    function showToast(label) {
        if (bundlePopEl && bundlePopEl.classList.contains('is-visible')) return;
        toastLabelEl.textContent = label;
        toastEl.classList.add('is-visible');
        clearTimeout(toastHideTimer);
        toastHideTimer = setTimeout(hideToast, 2500);
    }

    function hideToast() {
        toastEl.classList.remove('is-visible');
        clearTimeout(toastHideTimer);
    }

    function closeDrawer() {
        overlayEl.classList.remove('is-active');
        drawerEl.classList.remove('is-open');
        document.body.classList.remove('cart-open');
        hideOrderForm();
    }

    function showOrderForm() {
        summaryEl.hidden = true;
        itemsEl.hidden = true;
        formEl.hidden = false;
        if (!humanCheck) humanCheck = humanCheckTools.mount(formEl.querySelector('#cartHumanCheck'));
        updateFormTotals();
    }

    function hideOrderForm() {
        formEl.hidden = true;
        itemsEl.hidden = false;
        summaryEl.hidden = cart.length === 0;
        statusEl.textContent = '';
        statusEl.className = 'cart-order-status';
    }

    /** What the server needs for an order; it prices and describes the cart itself. */
    function orderBody(data, option) {
        return {
            name: data.name,
            phone: data.phone,
            email: data.email,
            address: data.address || '',
            notes: data.notes || '',
            deliveryOptionId: option.id,
            paymentMethod,
            promoCode: activePromo() ? appliedPromo.code : '',
            items: cart.map(i => ({ subcollection: i.subcollection, file: i.file, qty: i.qty, ...(i.photo ? { photo: { path: i.photo.path, crop: i.photo.crop } } : {}), ...(i.size ? { size: i.size } : {}), ...(i.necklace ? { necklace: i.necklace } : {}), ...(i.spotify ? { spotify: { track: i.spotify.track, song: i.spotify.song, artist: i.spotify.artist, colour: i.spotify.colour, ink: i.spotify.ink } } : {}) })),
            website: data.website || '',
            turnstileToken: humanCheck ? humanCheck.getToken() : '',
        };
    }

    /** Sends the order to the server and returns its answer. Each "I'm human" pass is good for one send. */
    function postOrder(url, body) {
        return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        })
            .then(res => res.json().catch(() => ({ success: false, error: 'No answer from the server. Please try again.' })))
            .finally(() => { if (humanCheck) humanCheck.reset(); });
    }

    /** The promo code was refused when ordering: say why and take it off. True if that happened. */
    function handlePromoRefused(result) {
        if (!result.promoInvalid) return false;
        dropPromo(result.error);
        statusEl.textContent = `${result.error} The code has been removed. Press the button again to continue without it.`;
        statusEl.className = 'cart-order-status cart-order-status--error';
        return true;
    }

    /** Pay online: ask the server for a Ziina payment, then go to Ziina's page. */
    function startZiinaPayment(data, option) {
        const submitBtn = document.getElementById('cartFormSubmitBtn');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Opening Ziina...';
        statusEl.textContent = '';
        statusEl.className = 'cart-order-status';

        const resetButton = () => { submitBtn.disabled = false; submitBtn.textContent = 'Continue to payment'; };
        postOrder(ZIINA_PAYMENT_ENDPOINT, { ...orderBody(data, option), returnPath: window.location.pathname + window.location.search })
            .then(result => {
                if (handlePromoRefused(result)) { resetButton(); return; }
                if (!result.success) throw new Error(result.error || 'Could not start online payment.');
                // The cart stays saved until Ziina confirms the payment, so cancelling keeps it.
                if (result.payment_id) keepPendingPayment(result.payment_id);
                window.location.assign(result.redirect_url);
            })
            .catch(err => {
                console.error('Ziina payment failed to start:', err);
                statusEl.textContent = 'Could not start online payment: ' + err.message;
                statusEl.className = 'cart-order-status cart-order-status--error';
                resetButton();
            });
    }

    function keepPendingPayment(id) {
        try { localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ id, at: Date.now() })); } catch {}
    }

    /** The payment started in this browser in the last day (and forgets it). */
    function takePendingPayment() {
        try {
            const saved = JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || 'null');
            localStorage.removeItem(PENDING_PAYMENT_KEY);
            return saved && typeof saved.id === 'string' && Date.now() - saved.at < 86400000 ? saved.id : null;
        } catch {
            return null;
        }
    }

    /** Asks the server (which asks Ziina) whether the payment went through, a few times over ~10 seconds. Resolves to the order number (0 if unknown), or null if not paid (yet). */
    async function checkPayment(id) {
        for (let attempt = 0; attempt < 5; attempt++) {
            if (attempt) await new Promise(resolve => setTimeout(resolve, 2500));
            try {
                const res = await fetch(PAYMENT_STATUS_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
                const data = await res.json();
                if (data.success && data.paid) return typeof data.orderNumber === 'number' ? data.orderNumber : 0;
                if (res.status === 429) break;
            } catch {}
        }
        return null;
    }

    /**
     * Back from Ziina (?ziina=success / cancel / failed): tidy the address bar and show the result.
     * "success" in the address proves nothing, so the payment is checked with the server first:
     * only a real payment says "Payment successful" and empties the cart.
     */
    function handleZiinaReturn() {
        const params = new URLSearchParams(window.location.search);
        const outcome = params.get('ziina');
        if (!outcome) return;

        params.delete('ziina');
        const query = params.toString();
        window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
        if (!['success', 'cancel', 'failed'].includes(outcome)) return;
        const paymentId = takePendingPayment();

        const messages = {
            checking: ['Checking your payment…', ''],
            success: ['Payment successful!', "Thank you! Your order is confirmed. We'll message you on WhatsApp soon."],
            waiting: ['Waiting for Ziina', "Ziina hasn't confirmed your payment yet. Your cart is still saved. If the payment went through, we'll message you on WhatsApp."],
            cancel: ['Payment canceled', 'No payment was taken. Your cart is still saved. You can try again, or choose Cash on Delivery or Bank Transfer.'],
            failed: ['Payment failed', 'No payment was taken. Your cart is still saved. Please try again or choose another way to pay.'],
        };

        const modal = document.createElement('div');
        modal.className = 'cart-result';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-live', 'polite');
        modal.innerHTML = '<div class="cart-result__backdrop"></div>';
        let state = null;
        const close = () => {
            if (state === 'checking') return;
            modal.remove();
            if (state !== 'success') openDrawer();
        };
        /** Puts one state in the box (it springs in again for each). */
        const show = (next, orderNumber) => {
            state = next;
            const old = modal.querySelector('.cart-result__box');
            if (old) old.remove();
            const box = document.createElement('div');
            box.className = `cart-result__box cart-result__box--${next}`;
            box.innerHTML = next === 'checking'
                ? '<span class="cart-result__spin" aria-hidden="true"></span><p class="cart-result__title"></p>'
                : `${iconSvg(next === 'success' ? 'success' : 'alert', 'cart-result__icon')}
                   <p class="cart-result__title"></p>
                   <p class="cart-result__text"></p>
                   <button type="button" class="cart-btn cart-btn--primary cart-result__btn">Close</button>`;
            box.querySelector('.cart-result__title').textContent = messages[next][0];
            const textEl = box.querySelector('.cart-result__text');
            if (textEl) textEl.textContent = next === 'success' && orderNumber
                ? `Thank you! Your order #${orderNumber} is confirmed. We'll message you on WhatsApp soon.`
                : messages[next][1];
            const btn = box.querySelector('.cart-result__btn');
            if (btn) btn.addEventListener('click', close);
            modal.appendChild(box);
        };
        modal.querySelector('.cart-result__backdrop').addEventListener('click', close);
        document.body.appendChild(modal);

        if (outcome !== 'success') return show(outcome);
        if (!paymentId) return show('waiting');
        show('checking');
        checkPayment(paymentId).then(orderNumber => {
            if (orderNumber === null) return show('waiting');
            cart = [];
            appliedPromo = null;
            persist();
            show('success', orderNumber);
        });
    }

    function handleOrderSubmit(e) {
        e.preventDefault();

        if (cart.length === 0) return;

        const data = Object.fromEntries(new FormData(formEl).entries());
        const missing = findMissingStep(data);
        if (missing) {
            statusEl.textContent = missing;
            statusEl.className = 'cart-order-status cart-order-status--error';
            return;
        }

        const option = getDeliveryOption();

        if (paymentMethod === 'ziina') {
            startZiinaPayment(data, option);
            return;
        }

        const submitBtn = document.getElementById('cartFormSubmitBtn');
        const originalLabel = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = 'SENDING...';
        statusEl.textContent = '';
        statusEl.className = 'cart-order-status';

        postOrder(ORDER_ENDPOINT, orderBody(data, option))
            .then(result => {
                if (handlePromoRefused(result)) return;
                if (!result.success) throw new Error(result.error || 'Something went wrong sending your order.');
                statusEl.textContent = result.orderNumber
                    ? `Thank you! Your order #${result.orderNumber} is sent. We'll message you on WhatsApp soon.`
                    : "Thank you! Your order is sent. We'll message you on WhatsApp soon.";
                statusEl.className = 'cart-order-status cart-order-status--success';
                cart = [];
                appliedPromo = null;
                if (promoInputEl) promoInputEl.value = '';
                if (promoMsgEl) { promoMsgEl.textContent = ''; promoMsgEl.className = 'cart-promo__msg'; }
                persist();
                formEl.reset();
                resetOrderChoices();
                setTimeout(closeDrawer, 3500);
            })
            .catch((err) => {
                console.error('Order failed to send:', err);
                statusEl.textContent = (err && err.message && err.message !== 'Failed to fetch')
                    ? err.message + ' You can also DM us on Instagram.'
                    : 'Something went wrong sending your order. Please try again or DM us on Instagram.';
                statusEl.className = 'cart-order-status cart-order-status--error';
            })
            .finally(() => {
                submitBtn.disabled = false;
                submitBtn.textContent = originalLabel;
            });
    }

    /** Prices in a saved cart can be out of date: refresh them from Supabase. */
    function refreshCartFromSupabase() {
        if (!window.NavilleraProducts || cart.length === 0) return;
        window.NavilleraProducts.load().then(rows => {
            if (!rows) return;
            const latest = window.NavilleraProducts.byCartKey(rows);
            let changed = false;
            cart.forEach(item => {
                const now = latest.get(baseKey(item));
                if (now && now.price !== item.price) { item.price = now.price; changed = true; }
                // A sale starting or ending
                if (now && (now.wasPrice ?? null) !== (item.wasPrice ?? null)) { item.wasPrice = now.wasPrice ?? null; changed = true; }
                if (now && now.group && now.group !== item.group) { item.group = now.group; changed = true; }
            });
            if (changed) persist();
        });
    }

    buildDrawer();
    renderItems();
    updateBadge();

    refreshCartFromSupabase();

    const cartBtn = document.getElementById('cartBtn');
    if (cartBtn) cartBtn.addEventListener('click', openDrawer);

    handleZiinaReturn();

    window.NavilleraCart = { add: addToCart, getQty };
})();
