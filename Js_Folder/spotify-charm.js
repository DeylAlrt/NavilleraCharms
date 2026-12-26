/* ==============================================================
   SPOTIFY CHARMS: a double charm with a song's Spotify code in it
   --------------------------------------------------------------
   Spotify charms sit in Custom Charms, behind its "Spotify Charm" switch
   (products.js). Tapping the gold or silver one opens this window: paste the
   song's Spotify link, check the song and type the artist, "Add to cart".
   The panel takes the album cover's colour (like Spotify's own share card)
   and shows the song's real, scannable Spotify code.

   Everything comes straight from Spotify in the browser, no account needed:
     open.spotify.com/oembed          the song's name and album cover
     scannables.scdn.co               the Spotify code (its bars)
     the album cover                  the panel's colour (read in a canvas)

   The frame pictures are made by the builder's scripts/make-spotify-charm-assets.mjs,
   which prints the measurements below.
   ============================================================== */
window.NavilleraSpotifyCharm = (function () {
    const GROUP = 'Spotify Charms';
    const ASSETS = 'images/spotify-charm';
    const SIZE = [1000, 474];   // the stage, in the frame pictures' pixels
    const FRAMES = {
        gold: { src: `${ASSETS}/frame-gold.webp`, metal: `${ASSETS}/metal-gold.png`, size: [1000, 474], window: [81.5, 76.2, 944.3, 346.6] },
        silver: { src: `${ASSETS}/frame-silver.webp`, metal: `${ASSETS}/metal-silver.png`, size: [1000, 467], window: [96.2, 76.9, 939.1, 342.3] },
    };
    // The panel behind both frames' windows (each frame covers its edges)
    const PANEL = [81.5, 76.2, 944.3, 346.6];
    const THUMB_W = 480;

    // Spotify's logo, as its code pictures draw it (60 × 60 at 20, 20 in a 400 × 100 code)
    const LOGO = 'M31.1897 0.0240432C14.6347 -0.632948 0.681043 12.2549 0.024052 28.8097C-0.633075 45.3665 12.2553 59.319 28.8103 59.976C45.366 60.633 59.3188 47.7458 59.976 31.1893C60.633 14.6343 47.7453 0.681005 31.1897 0.0240432ZM43.8535 43.9722C43.4793 44.6292 42.7525 44.9595 42.0468 44.8602C41.829 44.8298 41.6135 44.7582 41.4105 44.6427C37.4455 42.3855 33.1242 40.9165 28.5667 40.276C24.0095 39.6355 19.4507 39.8565 15.0169 40.9335C14.0555 41.1667 13.0871 40.5768 12.8536 39.6155C12.6202 38.654 13.2103 37.6857 14.1715 37.452C19.0471 36.2682 24.058 36.0247 29.0655 36.7285C34.073 37.4322 38.8228 39.0475 43.1828 41.5293C44.0425 42.0187 44.3428 43.1125 43.8535 43.9722ZM47.7962 36.0967C47.1842 37.2277 45.771 37.6495 44.6403 37.037C39.9998 34.527 34.9767 32.879 29.7105 32.139C24.4443 31.3988 19.1614 31.5982 14.0087 32.732C13.7298 32.7935 13.4517 32.8022 13.1846 32.7647C12.2487 32.633 11.4492 31.9355 11.2343 30.9585C10.958 29.7025 11.752 28.4602 13.008 28.184C18.7039 26.9305 24.5416 26.7097 30.3585 27.5272C36.1758 28.3447 41.7262 30.1663 46.8558 32.941C47.987 33.5527 48.408 34.9657 47.7962 36.0967ZM52.1663 27.2192C51.5905 28.3263 50.3935 28.9 49.2245 28.7358C48.9105 28.6915 48.5987 28.5942 48.3012 28.4398C42.8988 25.6305 37.0798 23.7731 31.006 22.9195C24.9326 22.0659 18.8271 22.2474 12.8592 23.4587C11.3078 23.7732 9.79528 22.7712 9.48055 21.2201C9.16582 19.669 10.1679 18.1563 11.7191 17.8414C18.3266 16.5002 25.084 16.2991 31.8038 17.2435C38.5238 18.188 44.9642 20.2439 50.9457 23.3543C52.35 24.0846 52.8963 25.815 52.1663 27.2192Z';
    const BAR_W = 6.71, BAR_STEP = 12.4214, BARS = 23;

    /** The 23 bars as dots (no song yet): what the empty charm and the tiles start from. */
    const DOTS = Array.from({ length: BARS }, (_, i) => ({ x: 100 + i * BAR_STEP, y: 50 - BAR_W / 2, w: BAR_W, h: BAR_W }));

    // A made-up code for the tiles (not a real song): heights in Spotify's 8 steps
    const TILE_LEVELS = [1, 6, 3, 3, 7, 2, 5, 1, 4, 6, 2, 8, 3, 5, 7, 2, 4, 6, 1, 5, 3, 7, 1];
    const TILE_BARS = TILE_LEVELS.map((n, i) => { const h = 4 + n * 7; return { x: 100 + i * BAR_STEP, y: 50 - h / 2, w: BAR_W, h }; });

    // The necklace's step number that turns into a tick (Js_Folder/bracelets.js, Css_Folder/bracelets.css)
    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const stepMark = n => `<span class="pv-step" aria-hidden="true"><span class="pv-step__n">${n}</span><span class="pv-step__check">${CHECK}</span></span>`;

    const isSpotify = group => group === GROUP;
    const metalOf = item => (/gold/i.test(`${item.label} ${item.file}`) ? 'gold' : 'silver');
    const pct = n => `${n}%`;

    function placePanel(el) {
        const [l, t, r, b] = PANEL, [W, H] = SIZE;
        Object.assign(el.style, { left: pct(l / W * 100), top: pct(t / H * 100), width: pct((r - l) / W * 100), height: pct((b - t) / H * 100) });
    }

    /** The code as an SVG: the logo and its bars (each bar can be animated on its own). */
    function codeSvg(bars) {
        return `<svg class="sp-code" viewBox="0 0 400 100" aria-hidden="true" focusable="false">`
            + `<g transform="translate(20 20)"><path class="sp-code__logo" d="${LOGO}"/></g>`
            + bars.map((b, i) => `<rect class="sp-code__bar" style="--i:${i};--s:${(BAR_W / b.h).toFixed(4)}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.w / 2}"/>`).join('')
            + '</svg>';
    }

    // -----------------------------------------------------------------
    // Reading the link and asking Spotify
    // -----------------------------------------------------------------

    /** The song's id from a Spotify link, or why it isn't one. */
    function readLink(text) {
        const t = String(text || '').trim();
        if (!t) return { empty: true };
        const m = t.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})/i) || t.match(/spotify:track:([A-Za-z0-9]{22})/i);
        if (m) return { id: m[1] };
        if (/spotify\.link\//i.test(t)) return { error: "That's a short link. Open it in Spotify, then tap Share → Copy link and paste the full link here." };
        const kind = t.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(album|playlist|artist|episode|show)\//i);
        if (kind) return { error: `That's a link to ${kind[1] === 'artist' ? 'an artist' : kind[1] === 'album' ? 'an album' : `a ${kind[1]}`}. Open the song itself, then tap Share → Copy link.` };
        return { error: "That's not a Spotify song link. In Spotify, open the song and tap Share → Copy link." };
    }

    const loadImage = (src, cors) => new Promise((resolve, reject) => {
        const img = new Image();
        if (cors) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });

    /**
     * The album cover's main colour: the biggest group of colourful pixels, or
     * the average when the cover is mostly black, white or grey.
     */
    function coverColour(img) {
        const N = 48, canvas = document.createElement('canvas');
        canvas.width = canvas.height = N;
        const g = canvas.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, N, N);
        const d = g.getImageData(0, 0, N, N).data;
        const bins = new Map(), all = [0, 0, 0];
        let colourful = 0;
        for (let i = 0; i < d.length; i += 4) {
            const r = d[i], gr = d[i + 1], b = d[i + 2];
            all[0] += r; all[1] += gr; all[2] += b;
            const max = Math.max(r, gr, b) / 255, min = Math.min(r, gr, b) / 255, l = (max + min) / 2;
            const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
            if (s < 0.25 || l < 0.12 || l > 0.88) continue;
            colourful++;
            const R = r / 255, G = gr / 255, B = b / 255, dd = max - min;
            let h;
            if (max === R) h = ((G - B) / dd) % 6; else if (max === G) h = (B - R) / dd + 2; else h = (R - G) / dd + 4;
            const key = `${Math.round(((h * 60 + 360) % 360) / 20) % 18}:${Math.floor(l * 4)}`;
            const bin = bins.get(key) || { n: 0, w: 0, r: 0, g: 0, b: 0 };
            bin.n++; bin.w += 0.6 + s; bin.r += r; bin.g += gr; bin.b += b;
            bins.set(key, bin);
        }
        const px = d.length / 4;
        if (colourful / px < 0.06) return all.map(v => Math.round(v / px));
        let best = null;
        bins.forEach(bin => { if (!best || bin.w > best.w) best = bin; });
        return [best.r, best.g, best.b].map(v => Math.round(v / best.n));
    }

    const luminance = rgb => {
        const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const toHex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');

    /** The bars of the song's Spotify code, from Spotify's code picture. */
    async function fetchBars(id) {
        const res = await fetch(`https://scannables.scdn.co/uri/plain/svg/000000/white/640/spotify:track:${id}`);
        if (!res.ok) throw new Error('code');
        const doc = new DOMParser().parseFromString(await res.text(), 'image/svg+xml');
        const bars = [...doc.querySelectorAll('rect')].slice(1).map(r => ({
            x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')),
            w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')),
        }));
        if (bars.length !== BARS || !bars.every(b => [b.x, b.y, b.w, b.h].every(Number.isFinite))) throw new Error('code');
        return bars;
    }

    const songs = new Map();   // id → Promise of { id, title, cover, colour, ink, bars }
    function fetchSong(id) {
        if (!songs.has(id)) {
            const job = (async () => {
                const link = `https://open.spotify.com/track/${id}`;
                // A song that doesn't exist gets an answer the browser can't read, so a
                // failed request while online means "not found", not "no connection"
                const metaRes = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`)
                    .catch(() => { throw new Error(navigator.onLine === false ? 'network' : 'missing'); });
                if (metaRes.status === 404 || metaRes.status === 400) throw new Error('missing');
                if (!metaRes.ok) throw new Error('network');
                const [meta, bars] = await Promise.all([metaRes.json(), fetchBars(id)]);
                const cover = await loadImage(meta.thumbnail_url, true);
                const rgb = coverColour(cover);
                // White bars unless the colour is light (like Spotify's own cards)
                const ink = 1.05 / (luminance(rgb) + 0.05) >= 2.6 ? '#ffffff' : '#000000';
                return { id, link, title: String(meta.title || ''), cover: meta.thumbnail_url, colour: toHex(rgb), ink, bars };
            })();
            job.catch(() => songs.delete(id));   // a failed try can be tried again
            songs.set(id, job);
        }
        return songs.get(id);
    }

    /** The cart picture: the charm with the song in it (a data URL). */
    async function makeThumb(metal, song) {
        const F = FRAMES[metal], k = THUMB_W / SIZE[0];
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_W;
        canvas.height = Math.round(SIZE[1] * k);
        const ctx = canvas.getContext('2d');
        const [l, t, r, b] = PANEL.map(n => n * k);
        ctx.fillStyle = song.colour;
        ctx.fillRect(l, t, r - l, b - t);
        // The code fills the panel's width, in the middle
        const w = r - l, h = w / 4, s = w / 400;
        ctx.save();
        ctx.translate(l, t + (b - t - h) / 2);
        ctx.scale(s, s);
        ctx.fillStyle = song.ink;
        ctx.save();
        ctx.translate(20, 20);
        ctx.fill(new Path2D(LOGO));
        ctx.restore();
        song.bars.forEach(bar => {
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(bar.x, bar.y, bar.w, bar.h, bar.w / 2); else ctx.rect(bar.x, bar.y, bar.w, bar.h);
            ctx.fill();
        });
        ctx.restore();
        ctx.drawImage(await loadImage(F.src), 0, 0, THUMB_W, F.size[1] * k);
        return canvas.toDataURL('image/webp', 0.88);
    }

    // -----------------------------------------------------------------
    // The tile on the Charms page: a live charm whose colour keeps changing
    // -----------------------------------------------------------------

    let tileWatcher = null;
    function watchTile(el) {
        if (!('IntersectionObserver' in window)) { el.classList.add('is-live'); return; }
        if (!tileWatcher) {
            tileWatcher = new IntersectionObserver(entries => entries.forEach(e => e.target.classList.toggle('is-live', e.isIntersecting)), { rootMargin: '60px' });
        }
        tileWatcher.observe(el);
    }

    /** The picture for a Spotify charm's tile (it flies to the cart like a photo). */
    function tilePicture(item, index) {
        const metal = metalOf(item);
        const el = document.createElement('div');
        el.className = `charm-photo sp-tile sp-tile--${metal}`;
        el.style.setProperty('--start', `${-(index || 0) * 4.5}s`);
        el.setAttribute('role', 'img');
        el.setAttribute('aria-label', item.label);
        el.innerHTML = `<div class="sp-tile__panel">${codeSvg(TILE_BARS)}</div><img class="sp-tile__frame" src="${FRAMES[metal].src}" alt="" decoding="async">`;
        placePanel(el.querySelector('.sp-tile__panel'));
        watchTile(el);
        return el;
    }

    // -----------------------------------------------------------------
    // The window
    // -----------------------------------------------------------------

    let sheet = null;

    function close() {
        if (!sheet || sheet.busy) return;
        const s = sheet;
        sheet = null;
        s.root.classList.remove('is-open');
        document.removeEventListener('keydown', s.onKey);
        s.timers.forEach(clearTimeout);
        setTimeout(() => s.root.remove(), 320);
        if (s.returnFocus && s.returnFocus.focus) s.returnFocus.focus({ preventScroll: true });
    }

    const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

    /**
     * Opens the window. `item` is the tapped product (what the cart gets:
     * { file, label, price, subcollection, group, img }); its metal is the
     * customer's pick (gold or silver, from the tile they tapped).
     */
    function open(item) {
        if (sheet) close();
        const metal = metalOf(item);
        const price = Number(item.price).toFixed(2);

        const root = document.createElement('div');
        root.className = 'pc-sheet sp-sheet';
        root.innerHTML = `
            <div class="pc-sheet__backdrop"></div>
            <div class="pc-sheet__panel sp-sheet__panel" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="spSheetTitle">
                <div class="pc-sheet__head sp-head">
                    <div>
                        <h2 id="spSheetTitle" class="pc-sheet__title"></h2>
                        <p class="pc-sheet__price">${price} AED</p>
                    </div>
                    <button type="button" class="pc-sheet__close" aria-label="Close">&times;</button>
                </div>
                <div class="sp-media">
                <div class="pc-sheet__stage-wrap sp-stage-wrap">
                    <div class="sp-stage is-empty" data-metal="${metal}" style="aspect-ratio:${SIZE[0]} / ${SIZE[1]}">
                        <div class="sp-panel"><div class="sp-panel__pour"></div>${codeSvg(DOTS)}</div>
                        <img class="sp-frame" src="${FRAMES[metal].src}" alt="">
                        <div class="sp-shine" aria-hidden="true" style="-webkit-mask-image:url('${FRAMES[metal].metal}');mask-image:url('${FRAMES[metal].metal}')"></div>
                    </div>
                </div>
                <dl class="sp-facts">
                    <div><dt>Colour</dt><dd class="sp-facts__colour"><span class="sp-swatch" aria-hidden="true"></span><span class="sp-facts__colour-text">From your song's album cover</span></dd></div>
                    <div><dt>Frame</dt><dd>${metal === 'gold' ? 'Gold' : 'Silver'}</dd></div>
                    <div><dt>Size</dt><dd>Double charm, takes 2 spots</dd></div>
                </dl>
                </div>
                <div class="sp-steps">
                    <div class="pv-choice pv-choice--step" data-step="link">
                        <div class="pv-choice__head">
                            <h3 class="pv-choice__title">${stepMark(1)}<label for="spLink">Add your song</label><span class="pv-choice__picked" aria-hidden="true"></span></h3>
                        </div>
                        <p class="sp-hint">In Spotify, open the song, tap Share → Copy link, and paste it here.</p>
                        <div class="sp-link">
                            <img class="sp-cover" alt="" width="48" height="48">
                            <input id="spLink" class="sp-input" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Spotify song link">
                            <button type="button" class="sp-paste" hidden>Paste</button>
                        </div>
                        <p class="sp-msg" role="alert" hidden></p>
                    </div>
                    <div class="sp-more" aria-hidden="true">
                        <div class="sp-more__inner">
                            <div class="pv-divider" aria-hidden="true"></div>
                            <div class="pv-choice pv-choice--step" data-step="names">
                                <div class="pv-choice__head">
                                    <h3 class="pv-choice__title">${stepMark(2)}Song and artist<span class="pv-choice__picked" aria-hidden="true"></span></h3>
                                </div>
                                <div class="sp-song">
                                    <label class="sp-label">Song<input id="spSong" class="sp-input" type="text" maxlength="80" autocomplete="off"></label>
                                    <label class="sp-label">Artist<input id="spArtist" class="sp-input" type="text" maxlength="80" autocomplete="off"></label>
                                </div>
                                <div class="sp-player"></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="sp-buy">
                    <p class="pv__error sp-msg--add" role="alert" hidden></p>
                    <button type="button" class="pv__add sp-add is-waiting"><span class="pv__add-text"></span></button>
                </div>
            </div>`;
        document.body.appendChild(root);

        const $ = sel => root.querySelector(sel);
        const stage = $('.sp-stage'), panel = $('.sp-panel'), pour = $('.sp-panel__pour');
        const linkInput = $('#spLink'), pasteBtn = $('.sp-paste'), msg = $('[data-step="link"] .sp-msg'), addMsg = $('.sp-msg--add');
        const more = $('.sp-more'), cover = $('.sp-cover'), songInput = $('#spSong'), artistInput = $('#spArtist');
        const player = $('.sp-player'), addBtn = $('.sp-add'), addText = $('.pv__add-text');
        const stepEl = name => $(`[data-step="${name}"]`);
        $('.pc-sheet__title').textContent = item.label;
        placePanel(panel);

        const s = sheet = {
            root, busy: false, song: null, wanted: null, timers: [], returnFocus: document.activeElement,
            onKey: e => { if (e.key === 'Escape') close(); },
        };
        document.addEventListener('keydown', s.onKey);

        // Problems with the link show under it; the song, artist and anything else above "Add to cart"
        const showMsg = (text, field) => {
            const here = field && field !== linkInput ? addMsg : (field === linkInput ? msg : addMsg);
            [msg, addMsg].forEach(el => { el.textContent = el === here ? (text || '') : ''; el.hidden = el !== here || !text; });
            if (text && field) restart(field, 'is-shaking');
        };
        [songInput, artistInput].forEach(el => el.addEventListener('input', () => { if (!addMsg.hidden) showMsg(''); refresh(); }));

        // --- The steps (like the necklace's): a tick once done, what was picked after the heading,
        // and the button saying what's still missing until everything is in ---
        let wasReady = false;
        const setPicked = (name, text) => {
            const el = stepEl(name).querySelector('.pv-choice__picked');
            if (el.textContent === text) return;
            el.textContent = text;
            if (text) restart(el, 'is-new');
        };
        const missing = () => (!s.song ? 'link' : !songInput.value.trim() ? 'song' : !artistInput.value.trim() ? 'artist' : null);
        function refresh() {
            stepEl('link').classList.toggle('is-done', !!s.song);
            setPicked('link', s.song ? songInput.value.trim() || s.song.title : '');
            stepEl('names').classList.toggle('is-done', !!s.song && !missing());
            setPicked('names', s.song ? artistInput.value.trim() : '');
            const next = missing();
            addText.textContent = next === 'link' ? 'Add your song link'
                : next === 'song' ? 'Type the song name'
                : next === 'artist' ? "Type the artist's name"
                : `Add to cart · ${price} AED`;
            addBtn.classList.toggle('is-waiting', !!next);
            // Everything in: the button glows once to say it's ready
            if (!next && !wasReady) restart(addBtn, 'is-ready');
            wasReady = !next;
        }

        refresh();
        // A light runs across the metal once the charm has popped in
        s.timers.push(setTimeout(() => { if (sheet === s) stage.classList.add('is-shining'); }, 520));

        // --- The song: link → Spotify → the reveal ---
        const reveal = song => {
            const first = !s.song;
            s.song = song;
            // The new colour pours out from the logo over the old one, then the bars rise
            pour.style.background = song.colour;
            root.style.setProperty('--song', song.colour);
            root.classList.add('has-song');
            $('.sp-swatch').style.background = song.colour;
            $('.sp-facts__colour-text').textContent = `From the cover of ${song.title}`;
            restart($('.sp-facts__colour'), 'is-new');
            panel.style.color = song.ink;
            const svg = panel.querySelector('.sp-code');
            svg.outerHTML = codeSvg(song.bars);
            stage.classList.remove('is-empty', 'is-loading');
            restart(stage, 'is-revealing');
            s.timers.push(setTimeout(() => {
                if (sheet !== s || s.song !== song) return;
                panel.style.background = song.colour;
            }, 760));

            // The album cover comes in next to the link: where the colour comes from
            cover.src = song.cover;
            $('.sp-link').classList.add('has-cover');
            restart(cover, 'is-new');
            songInput.value = song.title.slice(0, 80);
            player.innerHTML = `<iframe title="Play ${song.title.replace(/"/g, '&quot;')} on Spotify" src="https://open.spotify.com/embed/track/${song.id}?utm_source=generator" height="80" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
            more.classList.add('is-open');
            more.setAttribute('aria-hidden', 'false');
            if (first) restart(more, 'is-new');
            refresh();
        };

        let typingTimer = null;
        const check = () => {
            clearTimeout(typingTimer);
            const read = readLink(linkInput.value);
            if (read.empty) { showMsg(''); return; }
            if (read.error) { s.wanted = null; stage.classList.remove('is-loading'); showMsg(read.error, linkInput); return; }
            showMsg('');
            if (s.song && s.song.id === read.id) return;
            if (s.wanted === read.id) return;
            s.wanted = read.id;
            stage.classList.add('is-loading');
            const started = Date.now();
            fetchSong(read.id).then(song => {
                // Let the "listening" wave play a moment, so the reveal doesn't flash
                const wait = Math.max(0, 450 - (Date.now() - started));
                s.timers.push(setTimeout(() => {
                    if (sheet !== s || s.wanted !== read.id) return;
                    s.wanted = null;
                    reveal(song);
                }, wait));
            }).catch(err => {
                if (sheet !== s || s.wanted !== read.id) return;
                s.wanted = null;
                stage.classList.remove('is-loading');
                showMsg(err && err.message === 'missing'
                    ? "Spotify couldn't find that song. Please check the link and try again."
                    : "Couldn't reach Spotify. Please check your connection and try again.", linkInput);
            });
        };
        linkInput.addEventListener('input', () => {
            clearTimeout(typingTimer);
            // A pasted link goes straight away; typing waits for a pause
            typingTimer = setTimeout(check, readLink(linkInput.value).id ? 60 : 700);
        });
        linkInput.addEventListener('blur', check);
        linkInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); check(); } });

        // "Paste": fills the box from the clipboard in one tap (phones)
        if (navigator.clipboard && navigator.clipboard.readText) {
            pasteBtn.hidden = false;
            pasteBtn.addEventListener('click', async () => {
                try {
                    const text = await navigator.clipboard.readText();
                    if (sheet !== s) return;
                    linkInput.value = text.trim();
                    restart(pasteBtn, 'is-pop');
                    check();
                } catch {
                    linkInput.focus();
                    showMsg('Press and hold in the box, then choose Paste.');
                }
            });
        }

        // --- Add to cart ---
        addBtn.addEventListener('click', async () => {
            if (s.busy) return;
            if (!s.song) {
                const read = readLink(linkInput.value);
                if (read.empty) { linkInput.focus(); return showMsg('Paste your song\'s Spotify link first.', linkInput); }
                if (s.wanted) return showMsg('One moment, getting your song from Spotify…');
                check();
                return;
            }
            const song = songInput.value.trim().replace(/\s+/g, ' ');
            const artist = artistInput.value.trim().replace(/\s+/g, ' ');
            if (!song) { songInput.focus(); return showMsg('Please type the song name.', songInput); }
            if (!artist) { artistInput.focus(); return showMsg("Please type the artist's name.", artistInput); }
            s.busy = true;
            addBtn.disabled = true;
            try {
                const thumb = await makeThumb(metal, s.song);
                // The finished charm flies from the window to the cart
                const box = stage.getBoundingClientRect();
                const fly = document.createElement('img');
                fly.src = thumb;
                fly.alt = '';
                Object.assign(fly.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, zIndex: 6000, pointerEvents: 'none' });
                document.body.appendChild(fly);
                s.busy = false;
                close();
                if (window.NavilleraCart) {
                    window.NavilleraCart.add({
                        ...item,
                        img: thumb,
                        spotify: { track: s.song.id, link: s.song.link, song, artist, colour: s.song.colour, ink: s.song.ink },
                    }, fly);
                }
                requestAnimationFrame(() => fly.remove());
            } catch {
                s.busy = false;
                addBtn.disabled = false;
                showMsg('Something went wrong. Please try again.');
            }
        });

        $('.pc-sheet__close').addEventListener('click', close);
        $('.pc-sheet__backdrop').addEventListener('click', close);

        void root.offsetHeight;   // lay the closed window out first, so the slide-up always plays
        requestAnimationFrame(() => root.classList.add('is-open'));
        // Straight into the link box with a mouse; on phones the keyboard would cover the charm
        if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) linkInput.focus({ preventScroll: true });
        else $('.sp-sheet__panel').focus({ preventScroll: true });
        return true;
    }

    return { isSpotify, metalOf, tilePicture, open, readLink };
})();
