// The sale pop-up: while a sale is on (prices in Supabase, see products.js →
// withSale), the first page someone opens in a visit shows an envelope that
// opens, and the sale card rises out of it. Closed, it stays as a small
// "Sale" button in the bottom-left corner that opens it again.
//
// The card is the shop's End of Year Clearance Sale poster, drawn here (SVG)
// so its text stays sharp: the hands photo and the "Navi" mark are in
// images/sale/, the charms are the shop's own pictures. Fonts as in the
// poster (Canva): Luxurious Script and Poppins; Tinos and Baskervville
// stand in for Times New Roman MT Condensed and ITC New Baskerville, which
// can't be used on a website.
//
// The charm builder (builder.navilleracharms.com) shows it too, from this
// same file: <script src=".../Js_Folder/sale-popup.js" data-ends-at="(ISO
// time)">. There the sale's end comes from that attribute, and SHOP NOW
// closes the card (the visitor is already shopping).
(function () {
    const SCRIPT = document.currentScript;
    // The site's folder, wherever this file is loaded from (the pictures and styles are next to it)
    const BASE = SCRIPT && SCRIPT.src ? new URL('../', SCRIPT.src).href : '';
    const P = window.NavilleraProducts || builderProducts(SCRIPT && SCRIPT.dataset.endsAt);
    if (!P) return;
    const IN_BUILDER = !window.NavilleraProducts;

    /** In the builder: the sale's end from the script tag, and the shop's pictures as products.js finds them. */
    function builderProducts(endsAt) {
        if (!endsAt) return null;
        const PICTURES_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co/storage/v1/object/public/charms';
        return {
            load: () => Promise.resolve([]),
            saleEndsAt: () => endsAt,
            pictureUrl: file => `${PICTURES_URL}/thumbs/${file.replace(/\.(png|jpe?g|webp)$/i, '').split('/').map(encodeURIComponent).join('/')}.webp`,
        };
    }

    const SEEN_KEY = 'navillera-sale-seen';
    const FONTS_URL = 'https://fonts.googleapis.com/css2?family=Luxurious+Script&family=Tinos:wght@700&family=Baskervville:ital,wght@1,700&family=Poppins:ital,wght@0,700;0,800;1,800&display=swap';
    const SHOP_URL = `${BASE}collection.html?category=links`;
    const STYLES_URL = `${BASE}Css_Folder/sale-popup.css`;

    /** The sale's last day in the UAE ("8 Jan"): an end at midnight belongs to the day before. */
    const lastDay = endsAt => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dubai' })
        .format(new Date(Date.parse(endsAt) - 1));

    // ------------------------------------------------------------------
    // The card (the poster, 461 × 577)
    // ------------------------------------------------------------------

    // The light-blue pixel butterfly over the photo, cross by cross (copied
    // from the poster): one row per line, runs of crosses as start (2 base-36
    // digits) + length (1 digit), on a grid of 4.77 × 4.94.
    const MOSAIC = '   2i3 2g5 2f6 1t12d8 1t22c8 1s42b32f5 1s42a22f6 1r52922e7 1r62822d8 1r11t52722b12g4 1q21t52632b12g5 1q21t62532922f6 1q21w32522912e12i4 1q21w42472c22i4 1q11y323a2h5 1q11s11v11y42342c12f22i5 1q11s11v11y22152c32j4 1q11t31x12142d12j4 1q31w22132d22h7 1q31x11z12132d42k4 1q21y52d22k4 1q21y12022c22k4 1q21y12022c12j6 1m11q21y42b12g22j6 1l31q21y32a22e22k4 1l21r21y32952k4 1l11r21y32912d12h8 1l11r21y32812d42k4 1h21l21s11y32712d22k3 1h21m11s11y22712c32i5 1h11m21s21y22612f22j4 1h11n11t11y22512f12j3 1i11o11t21y22512e52k5 1i21o21t21y22412d32k5 1k11q11u21y22b32h8 1l21q21u21y22312932e22n1 1n21r21v11y22312822c12o1 1o21s21v21y22312722a12o1 1q51w21z22212522812o1 1s61z22212432n2 1v62222512l4 1w72852fa 1w72412j3 1yb2k3 2042a42j22m3 2172e7 2292i4 23a2k3 2532a52n2 2c42o1 2e4 2f22i2 2h52o1 2j6 2m2';
    const GRID = { x0: 2, dx: 4.77, y0: 1.6, dy: 4.94 };
    const cross = (x, y, r) => `M${(x - r).toFixed(1)} ${(y - r).toFixed(1)}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`;

    /** The butterfly in bands of rows, so a shimmer can run down it. */
    function mosaicPaths(bands) {
        const paths = Array.from({ length: bands }, () => '');
        MOSAIC.split(' ').forEach((row, j) => {
            const y = GRID.y0 + j * GRID.dy;
            for (let k = 0; k + 3 <= row.length; k += 3) {
                const start = parseInt(row.slice(k, k + 2), 36), len = parseInt(row[k + 2], 36);
                for (let i = start; i < start + len; i++) paths[Math.floor((j / 59) * bands)] += cross(GRID.x0 + i * GRID.dx, y, 1.45);
            }
        });
        return paths;
    }

    /** A sparkle made of crosses (the three on the left of the photo). */
    function pixelSpark(cx, cy, rx, ry) {
        let d = '';
        for (let j = -Math.ceil(ry / GRID.dy); j <= Math.ceil(ry / GRID.dy); j++) {
            for (let i = -Math.ceil(rx / GRID.dx); i <= Math.ceil(rx / GRID.dx); i++) {
                const x = i * GRID.dx, y = j * GRID.dy;
                if (Math.pow(Math.abs(x) / rx, 0.72) + Math.pow(Math.abs(y) / ry, 0.72) <= 1) d += cross(cx + x, cy + y, 1.35);
            }
        }
        return d;
    }

    // A four-point sparkle, 1 across from its middle
    const SPARK = 'M0-1C.2-.2.2-.2 1 0C.2.2.2.2 0 1C-.2.2-.2.2-1 0C-.2-.2-.2-.2 0-1Z';
    const sparkle = (x, y, r, fill, i) =>
        `<g transform="translate(${x} ${y}) scale(${r})"><path class="sc-twinkle" style="--i:${i}" fill="${fill}" d="${SPARK}"/></g>`;

    // The charms around the price: the shop's own pictures (256 px, `box` is
    // where the charm is in its picture), placed and turned as on the poster.
    const CHARMS = [
        { file: 'Dangling Links/Dangling_Silver_Links (27).png', box: [84, 30, 170, 225], at: [35, 406.5], h: 93, turn: 0 },
        { file: 'Premium Links/Premium_Silver_Links (16).png', box: [7, 21, 250, 231], at: [373.5, 380], w: 43, turn: 0 },
        { file: 'Premium Links/Premium_Gold_Links (20).png', box: [8, 26, 248, 222], at: [428.5, 408], w: 42, turn: -9 },
        { file: 'Premium Links/Premium_Gold_Links (26).png', box: [11, 23, 252, 234], at: [55, 495], w: 43, turn: 9 },
        { file: 'Premium Links/Premium_Silver_Links (17).png', box: [5, 18, 252, 236], at: [111.5, 525.5], w: 46, turn: -7 },
        { file: 'Dangling Links/Dangling_Gold_Links (7).png', box: [46, 36, 215, 254], at: [426.5, 519.5], h: 63, turn: 7 },
    ];
    function charm(c, i) {
        const [x0, y0, x1, y1] = c.box;
        const k = c.h ? c.h / (y1 - y0) : c.w / (x1 - x0);
        const mx = ((x0 + x1) / 2) * k, my = ((y0 + y1) / 2) * k;
        return `<g transform="translate(${c.at[0]} ${c.at[1]}) rotate(${c.turn})"><g class="sc-charm" style="--i:${i}">
            <image href="${P.pictureUrl(c.file)}" x="${-mx}" y="${-my}" width="${256 * k}" height="${256 * k}"/></g></g>`;
    }

    function cardSvg() {
        const bands = mosaicPaths(8);
        return `
<svg class="sale-card__art" viewBox="0 0 461 577" role="img" aria-labelledby="saleCardTitle">
  <title id="saleCardTitle">End of Year Clearance Sale. Up to 50% off all Italian charm links!</title>
  <defs>
    <filter id="scCharmShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.4" flood-color="#000" flood-opacity="0.22"/></filter>
    <filter id="scTitleShadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.2" flood-color="#d46a9c" flood-opacity="0.35"/></filter>
    <filter id="scSoftShadow" x="-5%" y="-10%" width="110%" height="130%"><feDropShadow dx="0.8" dy="1.4" stdDeviation="0.6" flood-color="#000" flood-opacity="0.13"/></filter>
  </defs>
  <rect width="461" height="577" fill="#f5f5f5"/>
  <image class="sc-photo" href="${BASE}images/sale/hands.webp" width="461" height="292" preserveAspectRatio="xMidYMid slice"/>
  <g class="sc-mosaic" fill="none" stroke="#c4ecff" stroke-width="1.35" stroke-linecap="round">
    ${bands.map((d, i) => `<path style="--i:${i}" d="${d}"/>`).join('')}
  </g>
  <g fill="none" stroke-width="1" stroke-linecap="round">
    <path class="sc-pixel-spark" style="--i:0" stroke="#f4f9fc" stroke-width="1.45" d="${pixelSpark(57, 107, 34, 40)}"/>
    <path class="sc-pixel-spark" style="--i:1" stroke="#dcf0fa" stroke-width="1.45" d="${pixelSpark(94, 70, 19, 23)}"/>
  </g>
  <g transform="translate(64 45) scale(8 9)"><path class="sc-pixel-spark" style="--i:2" fill="#cfe6f3" d="${SPARK}"/></g>
  <image class="sc-logo" href="${BASE}images/sale/navi.png" x="197" y="12" width="70" height="45.2"/>

  <g class="sc-title">
    <path stroke="#ff7ebc" stroke-width="1.7" d="M312 307.3H448M63 328.3H147"/>
    <g fill="#fd9ac8" stroke="#fdfcf8" stroke-linejoin="round" paint-order="stroke" filter="url(#scTitleShadow)">
      <text class="sc-script" x="13" y="329.4" font-size="140.6" stroke-width="8">E</text>
      <text class="sc-bold" x="79" y="312" font-size="42.3" stroke-width="5" textLength="59.1" lengthAdjust="spacingAndGlyphs">ND</text>
      <text class="sc-bold" x="143" y="301.8" font-size="22.5" stroke-width="4" textLength="29.9" lengthAdjust="spacingAndGlyphs">of</text>
      <text class="sc-script" x="167.8" y="329.9" font-size="139.5" stroke-width="8">Y</text>
      <text class="sc-bold" x="232.1" y="313" font-size="46.5" stroke-width="5" textLength="75.2" lengthAdjust="spacingAndGlyphs">EAR</text>
    </g>
    <text class="sc-condensed" x="213" y="344.6" font-size="43.3" fill="#fd9ac8" filter="url(#scSoftShadow)" textLength="240.3" lengthAdjust="spacingAndGlyphs">CLEARANCE SALE</text>
  </g>

  <g class="sc-price" fill="#1a5ba3">
    <text class="sc-up" x="72.6" y="421.3" font-size="39.8" textLength="95" lengthAdjust="spacingAndGlyphs">Up to</text>
    <text class="sc-off" x="103.1" y="475.3" font-size="65.8" textLength="262.1" lengthAdjust="spacingAndGlyphs">50% OFF</text>
    <text class="sc-tag" x="194.3" y="495.6" font-size="20" fill="#00469b" textLength="179.3" lengthAdjust="spacingAndGlyphs">All Italian Charm Links!</text>
  </g>

  <g class="sc-sparkles">
    ${sparkle(107, 360, 13, '#fd9ac8', 0)}${sparkle(317, 383, 11, '#bde9ff', 1)}${sparkle(157, 514, 10, '#bde9ff', 2)}
    ${sparkle(175, 530, 13, '#ffd150', 3)}${sparkle(389, 522, 10, '#ffd150', 4)}${sparkle(392, 551, 12, '#fd9ac8', 5)}
  </g>
  <g class="sc-charms" filter="url(#scCharmShadow)">${CHARMS.map(charm).join('')}</g>
</svg>`;
    }

    // ------------------------------------------------------------------
    // The envelope
    // ------------------------------------------------------------------

    const ENVELOPE_BACK = `<svg viewBox="0 0 112 74" preserveAspectRatio="none" aria-hidden="true">
        <rect width="112" height="74" rx="3" fill="#f39fc5"/>
        <path d="M3 3H109L56 40Z" fill="#ffdcea"/></svg>`;
    const ENVELOPE_POCKET = `<svg viewBox="0 0 112 74" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 3.5L52 41.5Q56 44.5 60 41.5L112 3.5V71Q112 74 109 74H3Q0 74 0 71Z" fill="#fcc6de"/>
        <path d="M0.5 73L46 37.5M111.5 73L66 37.5" stroke="#f3a6c8" stroke-width="0.7" fill="none"/></svg>`;
    const ENVELOPE_FLAP = `<svg viewBox="0 0 112 46" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 2.5Q0 0 3 0H109Q112 0 112 2.5L60 43.5Q56 46.5 52 43.5Z" fill="#f9b6d4"/></svg>`;
    const ENVELOPE_FLAP_INSIDE = `<svg viewBox="0 0 112 46" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 2.5Q0 0 3 0H109Q112 0 112 2.5L60 43.5Q56 46.5 52 43.5Z" fill="#ffe6f0"/></svg>`;
    const SEAL = `<svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="#0f2a4f"/><circle cx="20" cy="20" r="15" fill="none" stroke="#fd9ac8" stroke-width="1.2"/>
        <path d="${SPARK}" transform="translate(20 20) scale(9)" fill="#fff"/></svg>`;
    const CLOSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    const ENVELOPE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 6.5L12 13l8.5-6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    let stylesReady = null;
    function loadStyles() {
        if (!stylesReady) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = STYLES_URL;
            stylesReady = new Promise(resolve => { link.onload = link.onerror = resolve; });
            document.head.appendChild(link);
        }
        return stylesReady;
    }

    let fontsReady = null;
    function loadFonts() {
        if (fontsReady) return fontsReady;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = FONTS_URL;
        document.head.appendChild(link);
        const wanted = ['118px "Luxurious Script"', '700 40px Poppins', '800 40px Poppins', 'italic 800 40px Poppins', '700 37px Tinos', 'italic 700 21px Baskervville'];
        const ready = new Promise(resolve => { link.onload = resolve; link.onerror = resolve; })
            .then(() => Promise.all(wanted.map(f => document.fonts.load(f, 'EYND50%OFFAll'))));
        // Never wait long: the card shows with the fonts that are there
        fontsReady = Promise.race([ready, new Promise(r => setTimeout(r, 2500))]).catch(() => {});
        return fontsReady;
    }
    const loadImage = src => new Promise(resolve => { const img = new Image(); img.onload = img.onerror = resolve; img.src = src; });

    let pop = null;          // the open pop-up
    let reopenBtn = null;

    function close() {
        if (!pop) return;
        const { el, returnFocus } = pop;
        pop.skip();
        pop = null;
        document.removeEventListener('keydown', onKey);
        el.classList.add('is-leaving');
        el.querySelector('.sale-pop__stage').animate(
            [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(24px) scale(0.94)' }],
            { duration: 320, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
        el.querySelector('.sale-pop__backdrop').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' })
            .finished.then(() => el.remove(), () => el.remove());
        document.documentElement.classList.remove('sale-pop-open');
        showReopen();
        if (returnFocus && returnFocus.focus) returnFocus.focus({ preventScroll: true });
    }
    const onKey = e => { if (e.key === 'Escape') close(); };

    async function open(endsAt) {
        if (pop) return;
        const returnFocus = document.activeElement;
        await Promise.all([loadStyles(), loadFonts(), loadImage(`${BASE}images/sale/hands.webp`)]);
        if (pop) return;
        if (reopenBtn) reopenBtn.classList.remove('is-shown');

        const el = document.createElement('div');
        el.className = 'sale-pop';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', `End of Year Clearance Sale, until ${lastDay(endsAt)}`);
        el.tabIndex = -1;
        el.innerHTML = `
            <div class="sale-pop__backdrop"></div>
            <div class="sale-pop__stage">
                <div class="sale-env">
                    <div class="sale-env__back">${ENVELOPE_BACK}</div>
                    <div class="sale-env__flap"><div class="sale-env__flap-out">${ENVELOPE_FLAP}</div><div class="sale-env__flap-in">${ENVELOPE_FLAP_INSIDE}</div></div>
                    <div class="sale-card">${cardSvg()}
                        <button type="button" class="sale-pop__close" aria-label="Close">${CLOSE_ICON}</button>
                        ${IN_BUILDER
                            ? '<button type="button" class="sale-pop__shop">SHOP NOW</button>'
                            : `<a class="sale-pop__shop" href="${SHOP_URL}">SHOP NOW</a>`}
                    </div>
                    <div class="sale-env__pocket">${ENVELOPE_POCKET}</div>
                    <span class="sale-env__seal">${SEAL}</span>
                </div>
            </div>`;
        document.body.appendChild(el);
        document.documentElement.classList.add('sale-pop-open');
        try { sessionStorage.setItem(SEEN_KEY, '1'); } catch {}

        pop = { el, returnFocus, skip: () => {} };
        el.querySelector('.sale-pop__backdrop').addEventListener('click', close);
        el.querySelector('.sale-pop__close').addEventListener('click', close);
        el.querySelector('.sale-pop__shop').addEventListener('click', () => {
            try { sessionStorage.setItem(SEEN_KEY, '1'); } catch {}
            if (IN_BUILDER) close();
        });
        document.addEventListener('keydown', onKey);
        el.focus({ preventScroll: true });
        play(el, pop);
    }

    /**
     * The envelope comes in, its seal pops, the flap opens, the card rises out,
     * the envelope drops away and the card comes forward. A tap skips to the end.
     * (The motion plays with reduced motion too, as on the rest of the site.)
     */
    function play(el, state) {
        const $ = s => el.querySelector(s);
        const card = $('.sale-card'), flap = $('.sale-env__flap'), seal = $('.sale-env__seal');
        const running = [];
        let skipped = false;
        const anim = (node, frames, opts) => { const a = node.animate(frames, { fill: 'both', ...opts }); running.push(a); return a.finished.catch(() => {}); };
        const parts = [$('.sale-env__back'), flap, $('.sale-env__pocket'), seal];
        const finish = () => {
            if (skipped) return;
            skipped = true;
            running.forEach(a => { try { a.finish(); } catch {} });
            el.classList.add('is-open');
        };
        state.skip = finish;
        $('.sale-env').addEventListener('click', finish);

        // Where the card sits in each step (W = the card's width)
        const inside = 'translateY(calc(var(--w) * 0.1)) scale(0.54)';
        const risen = 'translateY(calc(var(--w) * -0.36)) scale(0.56)';
        const clear = 'translateY(calc(var(--w) * -0.6)) scale(0.6)';
        card.style.transform = inside;

        anim($('.sale-pop__backdrop'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        (async () => {
            // The envelope (with the card in it) drops in; `translate`, so each part keeps its own transform
            const drop = [
                { translate: '0 -70vh', opacity: 0 },
                { translate: '0 calc(var(--w) * 0.03)', opacity: 1, offset: 0.7 },
                { translate: '0 0', opacity: 1 },
            ];
            const dropOpts = { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', delay: 100 };
            [...parts, card].forEach(n => anim(n, drop, dropOpts));
            await anim($('.sale-env'), [{ opacity: 1 }, { opacity: 1 }], dropOpts);
            if (skipped) return;
            await anim(seal, [
                { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)' },
                { transform: 'translate(-50%, -50%) rotate(-12deg) scale(1.08)', offset: 0.3 },
                { transform: 'translate(-50%, -50%) rotate(10deg) scale(1.08)', offset: 0.6 },
                { transform: 'translate(-50%, -50%) rotate(0deg) scale(1.25)', opacity: 1, offset: 0.8 },
                { transform: 'translate(-50%, -50%) rotate(0deg) scale(1.6)', opacity: 0 },
            ], { duration: 520, easing: 'ease-in-out' });
            if (skipped) return;
            // The flap folds up over its top edge, showing its inside, and goes behind the card halfway
            const flapOpen = anim(flap, [
                { transform: 'scaleY(1)', easing: 'cubic-bezier(0.55, 0, 1, 0.45)' },
                { transform: 'scaleY(0)', offset: 0.5, easing: 'cubic-bezier(0, 0.55, 0.45, 1)' },
                { transform: 'scaleY(-1)' },
            ], { duration: 520 });
            setTimeout(() => flap.classList.add('is-behind'), 260);
            await flapOpen;
            if (skipped) return;
            await anim(card, [{ transform: inside }, { transform: risen }], { duration: 650, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
            if (skipped) return;
            await anim(card, [{ transform: risen }, { transform: clear }], { duration: 380, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' });
            if (skipped) return;
            card.classList.add('is-front');
            parts.forEach(n => anim(n, [{ translate: '0 0', opacity: 1 }, { translate: '0 calc(var(--w) * 0.9)', opacity: 0 }],
                { duration: 520, easing: 'cubic-bezier(0.55, 0, 0.75, 0.3)' }));
            await anim(card, [
                { transform: clear },
                { transform: 'translateY(calc(var(--w) * 0.02)) scale(1.02)', offset: 0.75 },
                { transform: 'none' },
            ], { duration: 680, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', delay: 60 });
            finish();
        })();
    }

    // ------------------------------------------------------------------
    // The small "Sale" button (bottom left) that opens it again
    // ------------------------------------------------------------------

    function showReopen() {
        if (!reopenBtn) return;
        requestAnimationFrame(() => reopenBtn.classList.add('is-shown'));
    }
    function addReopen(endsAt) {
        reopenBtn = document.createElement('button');
        reopenBtn.type = 'button';
        reopenBtn.className = 'sale-reopen';
        reopenBtn.innerHTML = `${ENVELOPE_ICON}<span><b>Sale</b> until ${lastDay(endsAt)}</span>`;
        reopenBtn.setAttribute('aria-label', `End of Year Clearance Sale, until ${lastDay(endsAt)}. Open`);
        reopenBtn.addEventListener('click', () => open(endsAt));
        document.body.appendChild(reopenBtn);
    }

    // Read now: the cart takes ?ziina= out of the address as the page starts
    const backFromPayment = /[?&]ziina=/.test(location.search);

    function start() {
        P.load().then(async rows => {
            const endsAt = P.saleEndsAt(rows);
            if (!endsAt || Date.parse(endsAt) <= Date.now()) return;
            await loadStyles();
            addReopen(endsAt);
            let seen = false;
            try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch {}
            // ?sale opens it again (to check it)
            if (/[?&]sale\b/.test(location.search)) seen = false;
            // Back from paying: the payment's result box (cart.js / the builder's cart) comes first
            const paying = () => backFromPayment || !!document.querySelector('.cart-result, [data-payment-result]');
            if (seen || paying()) showReopen();
            else setTimeout(() => (paying() ? showReopen() : open(endsAt)), 900);   // after the page's own entrance
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
