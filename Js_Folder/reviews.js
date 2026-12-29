// Customer reviews on the homepage.
//
// The reviews are added in the admin panel (https://builder.navilleracharms.com/admin
// → Reviews) and read from the Supabase `reviews` table. Each one is a looping
// video, a photo, or just the customer's words, with their name, an optional
// face photo and the bracelet they're wearing. The section stays hidden until
// there's one.
//
// Computers: four cards across, gliding to the right without end. The mouse
// over them eases the glide to a stop; a drag or a sideways trackpad scroll
// moves them by hand, and the glide carries on when the mouse leaves.
// Phones: one card at a time, with the ones either side small and close by,
// like the stories on Instagram. Each stays for its video's length (or a few
// seconds for a photo), then the next one comes in from the right: as the row
// moves, the card leaving shrinks to the left and the next grows into the
// middle. A swipe moves it, a press-and-hold pauses it.
// Tapping a card opens it large, with sound. "Wearing …" opens that bracelet's
// page (product.html), so a review leads straight to it;
// "Customized Bracelet" leads to the builder.
(function () {
    const section = document.getElementById('reviews');
    const rail = document.getElementById('reviewsRail');
    const track = document.getElementById('reviewsTrack');
    if (!section || !rail || !track) return;
    const head = section.querySelector('.reviews__head');

    // Public on purpose: this key can only read the reviews that are shown.
    const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_pJ9zqlsj92-PfgkMmntg3w_6Zz3h588';
    const FILES_URL = `${SUPABASE_URL}/storage/v1/object/public/reviews/`;
    const CACHE_KEY = 'navillera-reviews-v3';
    const CACHE_MS = 60 * 1000;
    const COLUMNS = 'id,name,quote,video_path,poster_path,photo_path,avatar_path,wearing';

    const GLIDE = 56;                       // computers: pixels a second
    const BUILDER_URL = 'https://builder.navilleracharms.com/';
    const CUSTOM_PICTURE = 'https://ik.imagekit.io/jdwr5wztm/image1.png?tr=w-120,q-70';
    // Phones: how long each card stays (seconds). A video stays for its own
    // length within these limits, and loops if it's shorter.
    const VIDEO_MIN = 6, VIDEO_MAX = 15, PHOTO_SECONDS = 6;
    // Phones: the cards either side, as a share of the middle one's size, and their gap to it
    const SIDE_SCALE = 0.5, SIDE_GAP = 10;
    const STEP_MS = 620;                    // phones: one card to the next
    const wordsSeconds = text => Math.min(10, Math.max(5, 3 + (text || '').length * 0.04));

    const phone = window.matchMedia('(max-width: 640px)');
    const mod = (a, n) => ((a % n) + n) % n;
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOut = t => 1 - Math.pow(1 - t, 4);   // quick to start, settling softly

    const ICON = {
        right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l10-6.2a.8.8 0 0 0 0-1.4l-10-6.2a.8.8 0 0 0-1.2.7z" fill="currentColor"/></svg>',
        pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.5v13M15.5 5.5v13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
        close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    };

    function load() {
        try {
            const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            if (cached && Date.now() - cached.at < CACHE_MS && Array.isArray(cached.rows)) return Promise.resolve(cached.rows);
        } catch {}
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        return fetch(`${SUPABASE_URL}/rest/v1/reviews?select=${COLUMNS}&order=sort_order,created_at.desc`, {
            headers: { apikey: SUPABASE_KEY },
            signal: controller.signal,
        })
            .then(res => (res.ok ? res.json() : []))
            .then(rows => {
                rows = Array.isArray(rows) ? rows : [];
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows })); } catch {}
                return rows;
            })
            .catch(() => [])
            .finally(() => clearTimeout(timer));
    }

    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text != null) node.textContent = text;
        return node;
    };

    // ---------- The bracelets people are wearing (for "Wearing …") ----------

    let catalogue = null;
    const products = window.NavilleraProducts
        ? window.NavilleraProducts.load().then(rows => (catalogue = rows ? window.NavilleraProducts.toCatalogue(rows) : null))
        : Promise.resolve(null);

    const plain = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

    /** The bracelet called `name`, and its section, or null. */
    function findBracelet(name) {
        const want = plain(name);
        for (const sub of (catalogue && catalogue.bracelets) || []) {
            for (const s of [sub, sub.gold].filter(Boolean)) {
                const item = s.items.find(i => plain(i.label) === want);
                if (item) return { item: { ...item, description: item.description || '' }, sub: s };
            }
        }
        return null;
    }

    /** "Customized Bracelet": one built in the builder, not a pre-made one. */
    const isCustom = name => plain(name) === 'customized bracelet';

    function openBracelet(name, from) {
        if (isCustom(name)) { window.location.href = BUILDER_URL; return; }
        const found = findBracelet(name);
        if (found && window.NavilleraBracelets) {
            window.location.href = window.NavilleraBracelets.productUrl(found.item, found.sub, 'bracelets');
        } else {
            window.location.href = 'collection.html?category=bracelets';
        }
    }

    // ---------- The pieces of a review ----------

    const kindOf = r => (r.video_path ? 'video' : r.photo_path ? 'photo' : 'words');

    function avatarOf(review) {
        const avatar = el('span', 'rv-avatar');
        avatar.setAttribute('aria-hidden', 'true');
        if (review.avatar_path) {
            const face = el('img');
            face.src = FILES_URL + review.avatar_path;
            face.alt = '';
            face.loading = 'lazy';
            face.decoding = 'async';
            face.draggable = false;
            avatar.append(face);
        } else {
            avatar.textContent = review.name.trim().charAt(0).toUpperCase();
        }
        return avatar;
    }

    function whoOf(review) {
        const who = el('div', 'rv-who');
        who.append(avatarOf(review), el('p', 'rv-who__name', review.name));
        return who;
    }

    function wearButton(review) {
        const wear = el('button', 'rv-wear');
        wear.type = 'button';
        const custom = isCustom(review.wearing);
        wear.setAttribute('aria-label', custom ? 'Build your own bracelet' : `Shop the ${review.wearing}`);
        const thumb = el('span', 'rv-wear__thumb');
        const text = el('span', 'rv-wear__text');
        text.append(el('span', 'rv-wear__small', 'Wearing'), el('span', 'rv-wear__name', review.wearing));
        const go = el('span', 'rv-wear__go');
        go.innerHTML = ICON.right;
        wear.append(thumb, text, go);
        if (custom) {
            const img = el('img');
            img.src = CUSTOM_PICTURE;
            img.alt = '';
            img.loading = 'lazy';
            img.draggable = false;
            thumb.append(img);
            return wear;
        }
        // The bracelet's own picture, once the products have loaded
        products.then(() => {
            const found = findBracelet(review.wearing);
            if (found && found.item.file && window.NavilleraProducts) {
                const img = el('img');
                img.src = window.NavilleraProducts.pictureUrl(found.item.file);
                img.alt = '';
                img.loading = 'lazy';
                img.draggable = false;
                thumb.append(img);
            }
        });
        return wear;
    }

    /** The video, photo or words of a review. In the row a video is muted and loads when it comes into view. */
    function mediaOf(review, large) {
        const kind = kindOf(review);
        if (kind === 'video') {
            const video = el('video', 'rv-media');
            video.loop = true;
            video.playsInline = true;
            video.setAttribute('playsinline', '');
            if (review.poster_path) video.poster = FILES_URL + review.poster_path;
            if (large) {
                video.preload = 'auto';
                video.src = FILES_URL + review.video_path;
            } else {
                video.muted = true;
                video.defaultMuted = true;
                video.setAttribute('muted', '');
                video.setAttribute('aria-hidden', 'true');
                video.preload = 'none';
                video.dataset.src = FILES_URL + review.video_path;
            }
            return video;
        }
        if (kind === 'photo') {
            const img = el('img', 'rv-media rv-media--photo');
            img.src = FILES_URL + review.photo_path;
            img.alt = `${review.name} wearing ${review.wearing || 'their Navillera bracelet'}`;
            img.loading = 'lazy';
            img.decoding = 'async';
            img.draggable = false;
            return img;
        }
        const words = el('div', 'rv-words');
        words.append(el('p', 'rv-words__quote', `“${review.quote}”`));
        return words;
    }

    function card(review, k) {
        const kind = kindOf(review);
        const node = el('article', `rv-card rv-card--${kind}`);
        node.dataset.review = k;
        node.setAttribute('aria-label', `Review by ${review.name}`);
        const inner = el('div', 'rv-card__in');

        const frame = el('button', 'rv-card__frame');
        frame.type = 'button';
        frame.setAttribute('aria-label', kind === 'video' ? `Watch ${review.name}’s video with sound` : `Open ${review.name}’s review`);
        frame.append(mediaOf(review, false));
        if (kind === 'video') {
            // The video plays without sound here; a tap opens it with sound
            const play = el('span', 'rv-card__play');
            play.innerHTML = ICON.soundOff;
            frame.append(play);
        }
        const timer = el('span', 'rv-card__timer');
        timer.append(el('span'));
        frame.append(timer);

        const meta = el('div', 'rv-card__meta');
        meta.append(whoOf(review));
        if (kind !== 'words' && review.quote) meta.append(el('p', 'rv-card__quote', review.quote));
        if (review.wearing) meta.append(wearButton(review));

        inner.append(frame, meta);
        node.append(inner);
        return node;
    }

    // ---------- The row ----------
    //
    // The cards are laid out right to left (the first review on the right), as
    // several copies of the whole set side by side, and the row is moved to the
    // right by `offset` pixels, wrapped to one set's width: the copies take
    // turns, so it never runs out.

    let reviews = [];
    let count = 0;
    let cards = [];
    let videos = [];
    let lead = 0;            // copies to the left of the first visible set
    let offset = 0;          // how far the row has moved right, in pixels
    let speed = 0;
    let tween = null;
    let step = 0, setWidth = 0, base = 0, per = 4, cardW = 0;
    let mode = 'still';      // 'glide' (computers), 'step' (phones) or 'still' (they all fit)
    let elapsed = 0;
    let durations = [];
    let lastTime = 0;
    let lastWidth = 0;
    const holds = new Set(); // why it's stopped: hover, focus, touch, viewer, offscreen, tab

    /** Whether it's stopped. The mouse resting on it only stops the computers' glide: the phones' row keeps to its timer. */
    const held = () => (mode === 'glide' ? holds.size > 0 : [...holds].some(why => why !== 'hover'));

    function setHold(why, on) {
        if (on) holds.add(why); else holds.delete(why);
        if (why === 'offscreen' || why === 'tab' || why === 'viewer') syncVideos();
    }

    function measure() {
        const mobile = phone.matches;
        const railWidth = rail.clientWidth;
        const box = head.getBoundingClientRect();
        const gap = mobile ? 14 : railWidth < 1024 ? 20 : 24;
        per = mobile ? 1 : railWidth < 1024 ? 2 : 4;
        // A gliding row runs edge to edge, so its cards share the screen's whole
        // width: four whole, and the one gliding in or out at the edge. A row
        // that stays still keeps to the margins.
        const span = count > per ? railWidth : box.width;
        // Phones: room either side for the small cards to show
        const byWidth = mobile ? Math.min(railWidth * 0.68, 320) : (span - gap * (per - 1)) / per;
        // Short screens: narrower cards, so the heading and a whole card fit on the
        // screen below the navbar: on a phone the card and its words, on a computer its picture and name
        const navbar = document.querySelector('.navbar');
        const headSpace = head.offsetHeight + parseFloat(getComputedStyle(head).marginBottom);
        const room = window.innerHeight - (navbar ? navbar.offsetHeight : 0) - headSpace - (mobile ? 216 : 84);
        const byHeight = room / (mobile ? 14 / 9 : 13.5 / 9);
        const cardWidth = Math.max(Math.min(byWidth, byHeight), mobile ? 200 : 210);
        section.style.setProperty('--card-w', `${cardWidth}px`);
        section.style.setProperty('--gap', `${gap}px`);
        cardW = cardWidth;
        step = cardWidth + gap;
        setWidth = count * step;
        base = mobile ? (railWidth - cardWidth) / 2 : box.left - rail.getBoundingClientRect().left;
        mode = count <= per ? 'still' : mobile ? 'step' : 'glide';
        section.classList.toggle('reviews--still', mode === 'still');
        section.classList.toggle('reviews--step', mode === 'step');
        section.classList.toggle('reviews--glide', mode === 'glide');
        return railWidth;
    }

    function hideCopy(node) {
        node.setAttribute('aria-hidden', 'true');
        node.querySelectorAll('button').forEach(b => { b.tabIndex = -1; });
    }

    let builtMode = null;
    function build() {
        const wasMode = builtMode;
        const was = step ? offset / step : null;          // where it was, in cards
        const railWidth = measure();
        builtMode = mode;
        lastWidth = window.innerWidth;
        lead = mode === 'still' ? 0 : Math.ceil(base / setWidth) + 1;
        const sets = mode === 'still' ? 1 : lead + Math.ceil((railWidth - base) / setWidth) + 1;

        videoWatch.disconnect();
        const nodes = [];
        for (let s = 0; s < sets; s++) {
            for (let p = 0; p < count; p++) {
                // Phones go left to right (the next one comes in from the right);
                // computers right to left, as their row glides right
                const k = mode === 'glide' ? count - 1 - p : p;
                const node = card(reviews[k], k);
                if (s !== lead) hideCopy(node);
                nodes.push(node);
            }
        }
        track.replaceChildren(...nodes);
        cards = nodes;
        videos = [];
        cards.forEach(node => {
            const video = node.querySelector('video');
            if (!video) return;
            videos.push(video);
            videoWatch.observe(video);
            const k = Number(node.dataset.review);
            video.addEventListener('loadedmetadata', () => {
                if (isFinite(video.duration) && video.duration > 0) durations[k] = Math.min(VIDEO_MAX, Math.max(VIDEO_MIN, video.duration));
            });
        });

        tween = null;
        // Phones start on the first review; computers with the first four in view
        const start = mode === 'step' ? 0 : Math.min(per, count);
        offset = (was == null || wasMode !== mode ? start : mode === 'step' ? Math.round(was) : was) * step;
        place();
        markCentre();
        if (entered) cards.forEach(node => node.classList.add('is-shown'));
    }

    function place() {
        const x = mode === 'still' ? base : base - lead * setWidth + mod(offset, setWidth);
        track.style.transform = `translate3d(${x}px, 0, 0)`;
        if (mode === 'step') shape(x);
    }

    /**
     * Phones: each card's size from how far it is from the middle, so as the row
     * moves the middle one shrinks away to the side and the next grows into its
     * place. The small ones sit close to the middle card (SIDE_GAP), not a whole
     * card's width away.
     */
    function shape(x) {
        const near = cardW / 2 + SIDE_GAP + (SIDE_SCALE * cardW) / 2;   // a side card's centre, from the middle
        const far = SIDE_SCALE * cardW + SIDE_GAP;                      // and each one after it
        let middle = null;
        cards.forEach((node, i) => {
            const d = (x + i * step - base) / step;                     // cards from the middle (− left, + right)
            const a = Math.abs(d);
            if (a > 3.5) return;                                        // off the screen
            const t = Math.min(a, 1);
            const scale = 1 - (1 - SIDE_SCALE) * t;
            const at = Math.sign(d) * (a <= 1 ? a * near : near + (a - 1) * far);
            node.style.transform = `translate3d(${at - d * step}px, 0, 0) scale(${scale})`;
            node.style.opacity = String(Math.max(0, 1 - 0.45 * t - 0.4 * Math.max(0, a - 1)));
            node.style.zIndex = String(10 - Math.round(a * 2));
            const meta = node.querySelector('.rv-card__meta');
            if (meta) meta.style.opacity = String(Math.max(0, 1 - a * 2.5));
            if (a < 0.5) middle = node;
        });
        cards.forEach(node => { if (node.classList.contains('is-centre') !== (node === middle)) node.classList.toggle('is-centre'); });
    }

    /** Phones: the card in the middle, and which review it is. */
    function centre() {
        const node = cards[lead * count - mod(Math.round(offset / step), count)];
        return { node, index: node ? Number(node.dataset.review) : 0 };
    }

    function markCentre() {
        const middle = mode === 'step' ? centre().node : null;
        cards.forEach(node => node.classList.toggle('is-centre', node === middle));
    }

    // The row always moves smoothly, even when the device asks for less motion (the owner's choice)
    function moveTo(to, ms, done) {
        tween = { from: offset, to, start: performance.now(), ms, done, curve: mode === 'step' ? easeOut : ease };
    }

    /** The way to the next review: phones bring it in from the right, computers from the left. */
    const forward = () => (mode === 'step' ? -1 : 1);

    /** Moves the row one card (+1 right, −1 left). */
    function nudge(direction) {
        if (mode === 'still' || !count) return;
        elapsed = 0;
        const n = (tween ? Math.round(tween.to / step) : Math.round(offset / step)) + direction;
        moveTo(n * step, mode === 'step' ? STEP_MS : 850, () => {
            speed = 0;
            if (mode === 'step') arrive();
        });
    }

    /** Phones: a card has come to the middle. Its video starts from the beginning. */
    function arrive() {
        elapsed = 0;
        markCentre();
        const video = centre().node?.querySelector('video');
        if (video) { try { video.currentTime = 0; } catch {} }
        syncVideos();
    }

    function paintTimer() {
        if (mode !== 'step') return;
        const { node, index } = centre();
        const bar = node?.querySelector('.rv-card__timer span');
        if (bar) bar.style.transform = `scaleX(${Math.min(elapsed / (durations[index] || PHOTO_SECONDS), 1)})`;
    }

    function tick(now) {
        requestAnimationFrame(tick);
        const dt = Math.min(now - (lastTime || now), 100) / 1000;
        lastTime = now;
        if (!count || mode === 'still') return;

        if (tween) {
            const t = Math.min((now - tween.start) / tween.ms, 1);
            offset = tween.from + (tween.to - tween.from) * tween.curve(t);
            place();
            if (t >= 1) { const done = tween.done; tween = null; if (done) done(); }
            return;
        }
        if (drag && drag.moving) return;

        if (mode === 'glide') {
            // Eases to a stop under the mouse, and back up to speed after
            const target = held() ? 0 : GLIDE;
            speed += (target - speed) * (1 - Math.exp(-dt * 3.5));
            if (target === 0 && Math.abs(speed) < 1) speed = 0;
            if (speed) { offset += speed * dt; place(); }
        } else if (mode === 'step') {
            if (!held()) {
                elapsed += dt;
                if (elapsed >= (durations[centre().index] || PHOTO_SECONDS)) nudge(forward());
            }
            paintTimer();
        }
    }

    // ---------- Videos: only the ones in view play ----------

    const seen = new WeakMap();
    const videoWatch = new IntersectionObserver(entries => {
        entries.forEach(entry => seen.set(entry.target, entry.intersectionRatio));
        syncVideos();
    }, { threshold: [0, 0.55] });

    function syncVideos() {
        const live = !holds.has('offscreen') && !holds.has('tab') && !holds.has('viewer');
        videos.forEach(video => {
            if (live && (seen.get(video) || 0) >= 0.55) {
                if (!video.src) { video.src = video.dataset.src; video.preload = 'auto'; }
                video.play().catch(() => {});
            } else if (!video.paused) {
                video.pause();
            }
        });
    }

    // ---------- Moving it by hand: drag, swipe, trackpad; hold to pause ----------

    let drag = null;
    let swallowClick = false;
    rail.addEventListener('pointerdown', e => {
        if (e.button > 0 || mode === 'still') return;
        if (e.pointerType === 'mouse' && mode !== 'glide') return;
        if (e.target.closest('.rv-wear')) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), from: tween ? tween.to : offset, moving: false, lastX: e.clientX, lastAt: performance.now(), velocity: 0 };
        setHold('touch', true);
    });
    rail.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moving) {
            if (e.pointerType !== 'mouse' && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; setHold('touch', false); return; }
            if (Math.abs(dx) < 8) return;
            drag.moving = true;
            tween = null;
            speed = 0;
            section.classList.add('is-dragging');
            try { rail.setPointerCapture(e.pointerId); } catch {}
        }
        // How fast it's moving, to carry on a little after letting go
        const now = performance.now();
        const dt = (now - drag.lastAt) / 1000;
        if (dt > 0) drag.velocity = drag.velocity * 0.6 + ((e.clientX - drag.lastX) / dt) * 0.4;
        drag.lastX = e.clientX;
        drag.lastAt = now;
        offset = drag.from + dx;
        place();
    });
    function letGo(e) {
        if (!drag || e.pointerId !== drag.id) return;
        const { moving, from, at, velocity, lastAt } = drag;
        const dx = e.clientX - drag.x;
        drag = null;
        section.classList.remove('is-dragging');
        setHold('touch', false);
        // A press-and-hold only pauses: letting go doesn't open the card
        const held = performance.now() - at > 400;
        if (!moving && !held) return;
        swallowClick = true;
        setTimeout(() => { swallowClick = false; }, 0);
        if (!moving) return;
        if (mode === 'step') {
            const n = Math.round(from / step) + (dx > 50 ? 1 : dx < -50 ? -1 : 0);
            elapsed = 0;
            moveTo(n * step, 450, arrive);
        } else if (performance.now() - lastAt < 80) {
            // A flick keeps going, then eases back into the glide (or to a stop under the mouse)
            speed = Math.max(-2500, Math.min(2500, velocity));
        }
    }
    rail.addEventListener('pointerup', letGo);
    rail.addEventListener('pointercancel', letGo);
    // A long press on a phone shouldn't open the "Save video" menu
    rail.addEventListener('contextmenu', e => { if (mode === 'step') e.preventDefault(); });

    // A sideways trackpad scroll, or Shift + the mouse wheel
    rail.addEventListener('wheel', e => {
        if (mode !== 'glide') return;
        const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (!sideways) return;
        e.preventDefault();
        tween = null;
        speed = 0;
        offset -= sideways * (e.deltaMode === 1 ? 16 : 1);
        place();
    }, { passive: false });

    track.addEventListener('click', e => {
        if (swallowClick) { e.preventDefault(); e.stopPropagation(); return; }
        const node = e.target.closest('.rv-card');
        if (!node) return;
        const review = reviews[Number(node.dataset.review)];
        const wear = e.target.closest('.rv-wear');
        if (wear) return openBracelet(review.wearing, wear);
        const frame = e.target.closest('.rv-card__frame');
        if (!frame) return;
        // Phones: a card at the side comes to the middle first
        if (mode === 'step' && !node.classList.contains('is-centre')) {
            const middle = rail.getBoundingClientRect().width / 2;
            return nudge(node.getBoundingClientRect().left < middle ? 1 : -1);
        }
        openViewer(Number(node.dataset.review), frame);
    });

    // ---------- Computers: hover, keys ----------

    rail.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setHold('hover', true); });
    rail.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setHold('hover', false); });
    section.addEventListener('focusin', e => { if (e.target.matches(':focus-visible') && e.target.closest('.reviews__rail')) setHold('focus', true); });
    section.addEventListener('focusout', () => setHold('focus', false));
    section.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') { e.preventDefault(); nudge(forward()); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-forward()); }
    });

    document.addEventListener('visibilitychange', () => setHold('tab', document.hidden));

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
        // Phones resize as the address bar comes and goes: only a new width matters
        if (window.innerWidth === lastWidth || !count) return;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(build, 150);
    });

    // ---------- The large view, with sound ----------

    let viewer = null, parts = null, shown = 0, returnTo = null;

    function makeViewer() {
        viewer = el('dialog', 'rv-viewer');
        viewer.setAttribute('aria-label', 'Customer review');
        viewer.innerHTML = `
            <div class="rv-viewer__box">
                <div class="rv-viewer__media"></div>
                <div class="rv-viewer__side">
                    <div class="rv-viewer__info"></div>
                    <div class="rv-viewer__nav">
                        <button type="button" class="rv-viewer__btn" data-step="-1" aria-label="Previous review">${ICON.left}</button>
                        <span class="rv-viewer__count"></span>
                        <button type="button" class="rv-viewer__btn" data-step="1" aria-label="Next review">${ICON.right}</button>
                    </div>
                </div>
            </div>
            <button type="button" class="rv-viewer__btn rv-viewer__close" aria-label="Close">${ICON.close}</button>`;
        document.body.append(viewer);
        parts = {
            box: viewer.querySelector('.rv-viewer__box'),
            media: viewer.querySelector('.rv-viewer__media'),
            info: viewer.querySelector('.rv-viewer__info'),
            count: viewer.querySelector('.rv-viewer__count'),
        };
        viewer.querySelector('.rv-viewer__close').addEventListener('click', () => viewer.close());
        viewer.addEventListener('click', e => { if (e.target === viewer || e.target === parts.box) viewer.close(); });
        viewer.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => show(shown + Number(b.dataset.step))));
        viewer.addEventListener('keydown', e => {
            if (e.key === 'ArrowRight') { e.preventDefault(); show(shown + 1); }
            if (e.key === 'ArrowLeft') { e.preventDefault(); show(shown - 1); }
        });
        viewer.addEventListener('close', () => {
            parts.media.replaceChildren();
            document.documentElement.classList.remove('rv-locked');
            setHold('viewer', false);
            if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
        });
    }

    function show(k) {
        shown = mod(k, count);
        const review = reviews[shown];
        const kind = kindOf(review);

        const media = mediaOf(review, true);
        const pieces = [media];
        if (kind === 'video') {
            // Pause and sound: two plain icons over the video, like a story's
            const controls = el('div', 'rv-viewer__controls');
            const pause = el('button', 'rv-viewer__btn rv-viewer__pause');
            pause.type = 'button';
            const sound = el('button', 'rv-viewer__btn rv-viewer__sound');
            sound.type = 'button';
            const paintPause = () => {
                pause.innerHTML = media.paused ? ICON.play : ICON.pause;
                pause.setAttribute('aria-label', media.paused ? 'Play the video' : 'Pause the video');
                pop(pause);
            };
            const paint = () => {
                sound.innerHTML = media.muted ? ICON.soundOff : ICON.soundOn;
                sound.setAttribute('aria-label', media.muted ? 'Turn the sound on' : 'Turn the sound off');
                pop(sound);
            };
            const toggle = () => (media.paused ? media.play().catch(() => {}) : media.pause());
            pause.addEventListener('click', e => { e.stopPropagation(); toggle(); });
            sound.addEventListener('click', e => { e.stopPropagation(); media.muted = !media.muted; paint(); });
            media.addEventListener('click', toggle);
            media.addEventListener('play', paintPause);
            media.addEventListener('pause', paintPause);
            media.muted = false;
            // If the browser won't play sound yet, it plays muted and the button turns it on
            media.play().catch(() => { media.muted = true; paint(); media.play().catch(() => {}); });
            paint();
            paintPause();
            controls.append(pause, sound);
            pieces.push(controls);
        }
        parts.media.replaceChildren(...pieces);

        const info = [whoOf(review)];
        if (kind !== 'words' && review.quote) info.push(el('p', 'rv-viewer__quote', review.quote));
        if (review.wearing) {
            const wear = wearButton(review);
            wear.addEventListener('click', () => { viewer.close(); openBracelet(review.wearing, returnTo || wear); });
            info.push(wear);
        }
        parts.info.replaceChildren(...info);
        parts.count.textContent = `${shown + 1} of ${count}`;

        parts.box.classList.remove('is-swap');
        void parts.box.offsetWidth;
        parts.box.classList.add('is-swap');
    }

    /** A button's icon pops in when it changes */
    function pop(button) {
        button.classList.remove('is-pop');
        void button.offsetWidth;
        button.classList.add('is-pop');
    }

    function openViewer(k, from) {
        if (!viewer) makeViewer();
        returnTo = from;
        setHold('viewer', true);
        document.documentElement.classList.add('rv-locked');
        viewer.showModal();
        show(k);
    }

    // ---------- Coming into view ----------

    let entered = false;
    let inView = false;

    function enter() {
        if (entered || !cards.length) return;
        entered = true;
        // The cards in view rise one after another, left to right
        const width = window.innerWidth;
        cards
            .map(node => ({ node, left: node.getBoundingClientRect().left }))
            .filter(c => c.left > -c.node.offsetWidth && c.left < width)
            .sort((a, b) => a.left - b.left)
            .forEach((c, order) => c.node.style.setProperty('--d', order));
        section.classList.add('is-in');
        cards.forEach(node => node.classList.add('is-shown'));
        setTimeout(() => section.classList.add('is-settled'), 2800);
    }

    new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        setHold('offscreen', !inView);
        if (inView) enter();
    }, { threshold: 0.15 }).observe(section);

    // The heading's letters rise one by one; screen readers get the word whole
    const title = section.querySelector('.reviews__title');
    if (title && !title.querySelector('.rv-letters')) {
        const word = title.textContent.trim();
        title.textContent = '';
        const spoken = el('span', 'rv-sr', word);
        const letters = el('span', 'rv-letters');
        letters.setAttribute('aria-hidden', 'true');
        // Word by word, so a long heading can still wrap between its words
        let i = 0;
        word.split(/\s+/).forEach((part, w) => {
            if (w) letters.append(' ');
            const group = el('span', 'rv-word');
            [...part].forEach(ch => {
                const letter = el('span', null, ch);
                letter.style.setProperty('--l', i++);
                group.append(letter);
            });
            letters.append(group);
        });
        title.append(spoken, letters);
    }


    // ---------- Start ----------

    setHold('offscreen', true);
    load().then(rows => {
        reviews = rows.filter(r => r && r.name && (r.video_path || r.photo_path || r.quote));
        count = reviews.length;
        if (!count) return;
        durations = reviews.map(r => (r.video_path ? 8 : r.photo_path ? PHOTO_SECONDS : wordsSeconds(r.quote)));
        section.hidden = false;
        section.classList.add('rv-ready');
        build();
        phone.addEventListener('change', build);
        if (inView) enter();
        requestAnimationFrame(tick);
    });
})();
