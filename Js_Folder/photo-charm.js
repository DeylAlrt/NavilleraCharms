/* ==============================================================
   PHOTO CHARMS: the customer's photo inside the link
   --------------------------------------------------------------
   Tapping a product in "Custom Charms" (or its "Locket Charm" switch) opens this
   sheet: pick a photo, drag / pinch / scroll / slide to fit it, and
   "Add to cart". The original photo is uploaded (the builder's
   /api/photo-upload, kept private for printing) and the cart line
   keeps its path and the crop. Each photo charm is its own cart line.

   The measurements come from the builder's src/lib/photoCharms.ts
   (scripts/make-photo-charm-assets.mjs makes the pictures).
   ============================================================== */
window.NavilleraPhotoCharm = (function () {
    const API = 'https://builder.navilleracharms.com/api';
    const ASSETS = 'https://bdmblwuvbcfosadnmskv.supabase.co/storage/v1/object/public/charms/photo-charm/v2';

    // Today's names, and the old ones (carts from before the rename: products.js)
    const GROUPS = { 'Custom Charms': 'frame', 'Locket Charms': 'locket', 'Photo Charms': 'frame', 'Locket Links': 'locket' };
    const FRAMES = {
        silver: { src: `${ASSETS}/frame-silver.webp`, size: [800, 800], window: [88.4, 227.6, 676, 574] },
        gold: { src: `${ASSETS}/frame-gold.webp`, size: [800, 800], window: [82.4, 229.6, 680.4, 578.4] },
    };
    const LOCKET = {
        frames: [0, 1, 2, 3, 4].map(i => `${ASSETS}/locket-${i}.webp`),
        mask: `${ASSETS}/locket-mask.png`,
        size: [720, 626],
        window: [377.1, 275.7, 657.7, 541.6],
        // Sideways shift (% of the width) that centres each frame: the closed locket sits right of the middle
        shift: [-21.04, -18.82, -11.94, -8.4, 0],
    };
    const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const MAX_BYTES = 25 * 1024 * 1024;
    const MAX_ZOOM = 5;
    const THUMB_W = 240;

    /** 'frame' / 'locket' for a product in a photo section, otherwise undefined. */
    const kindOf = group => (group ? GROUPS[group] : undefined);

    const frameFor = (kind, name) => (kind === 'locket'
        ? { src: LOCKET.frames[4], size: LOCKET.size, window: LOCKET.window }
        : FRAMES[/gold/i.test(name) ? 'gold' : 'silver']);

    /** The part of the photo inside the window, as fractions. */
    function cropOf(frame, size, v) {
        const Wn = frame.window[2] - frame.window[0], Hn = frame.window[3] - frame.window[1];
        const s = Math.max(Wn / size[0], Hn / size[1]) * v.z;
        const w = Wn / (size[0] * s), h = Hn / (size[1] * s);
        return { x: v.cx - w / 2, y: v.cy - h / 2, w, h };
    }

    /** Keeps the window covered: zoom in range, no edge of the photo showing. */
    function clampView(frame, size, v) {
        const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
        const { w, h } = cropOf(frame, size, { z, cx: 0.5, cy: 0.5 });
        const clamp = (c, half) => Math.min(1 - half, Math.max(half, c));
        return { z, cx: clamp(v.cx, w / 2), cy: clamp(v.cy, h / 2) };
    }

    const pct = n => `${n}%`;
    function placeWindow(el, frame) {
        const [l, t, r, b] = frame.window, [W, H] = frame.size;
        Object.assign(el.style, { left: pct(l / W * 100), top: pct(t / H * 100), width: pct((r - l) / W * 100), height: pct((b - t) / H * 100) });
    }
    function placePhoto(img, crop) {
        Object.assign(img.style, {
            width: pct(100 / crop.w), height: pct(100 / crop.h),
            left: pct(-crop.x / crop.w * 100), top: pct(-crop.y / crop.h * 100),
        });
    }

    const loadImage = (src, cors) => new Promise((resolve, reject) => {
        const img = new Image();
        if (cors) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        // Its own copy for drawing: one the page already shows may not be marked for sharing
        img.src = cors ? `${src}?draw=1` : src;
    });

    /** The cart picture: the charm with the photo in it (a data URL). */
    async function makeThumb(kind, frame, photo, crop) {
        const [W, H] = frame.size, k = THUMB_W / W;
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_W;
        canvas.height = Math.round(H * k);
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        const [l, t, r, b] = frame.window.map(n => n * k);
        const pw = photo.naturalWidth, ph = photo.naturalHeight;
        const drawPhoto = c => c.drawImage(photo, crop.x * pw, crop.y * ph, crop.w * pw, crop.h * ph, l, t, r - l, b - t);
        const picture = await loadImage(frame.src, true);
        if (kind === 'locket') {
            ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
            // The photo only inside the heart
            const layer = document.createElement('canvas');
            layer.width = canvas.width; layer.height = canvas.height;
            const lc = layer.getContext('2d');
            drawPhoto(lc);
            lc.globalCompositeOperation = 'destination-in';
            lc.drawImage(await loadImage(LOCKET.mask, true), 0, 0, layer.width, layer.height);
            ctx.drawImage(layer, 0, 0);
        } else {
            drawPhoto(ctx);
            ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
        }
        return canvas.toDataURL('image/webp', 0.85);
    }

    /** Uploads the original photo; resolves to its path for the order. */
    async function upload(file) {
        let link;
        try {
            const res = await fetch(`${API}/photo-upload`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contentType: file.type }) });
            link = await res.json();
        } catch { link = null; }
        if (!link || !link.success) throw new Error((link && link.error) || 'Could not upload your photo. Please check your connection and try again.');
        const put = await fetch(link.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file }).catch(() => null);
        if (!put || !put.ok) throw new Error('Your photo did not upload. Please check your connection and try again.');
        return link.path;
    }

    const ICON_ADD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M3 16l5-4.5 4 3.5 3-2.5 6 4.5"/><path d="M19 2v5M16.5 4.5h5"/></svg>';

    let sheet = null;   // the open sheet's elements and state

    function close() {
        if (!sheet || sheet.busy) return;
        const s = sheet;
        sheet = null;
        s.root.classList.remove('is-open');
        document.removeEventListener('keydown', s.onKey);
        if (s.url) URL.revokeObjectURL(s.url);
        s.timers.forEach(clearTimeout);
        setTimeout(() => s.root.remove(), 300);
        if (s.returnFocus && s.returnFocus.focus) s.returnFocus.focus();
    }

    /**
     * Opens the sheet for a product. `item` is what the cart gets ({ file, label,
     * price, subcollection, group, img }); `fromEl` the tapped picture (flies to the cart).
     */
    function open(item, fromEl) {
        const kind = kindOf(item.group);
        if (!kind) return false;
        if (sheet) close();
        const frame = frameFor(kind, `${item.label} ${item.file}`);

        const root = document.createElement('div');
        root.className = 'pc-sheet';
        root.innerHTML = `
            <div class="pc-sheet__backdrop"></div>
            <div class="pc-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="pcSheetTitle">
                <div class="pc-sheet__head">
                    <div>
                        <h2 id="pcSheetTitle" class="pc-sheet__title"></h2>
                        <p class="pc-sheet__price"></p>
                    </div>
                    <button type="button" class="pc-sheet__close" aria-label="Close">&times;</button>
                </div>
                <div class="pc-sheet__stage-wrap">
                    <div class="pc-stage pc-stage--${kind}" style="aspect-ratio:${frame.size[0]} / ${frame.size[1]}"></div>
                </div>
                <div class="pc-sheet__hint"></div>
                <div class="pc-sheet__zoom" hidden>
                    <span aria-hidden="true">&minus;</span>
                    <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" value="1" aria-label="Zoom">
                    <span aria-hidden="true">+</span>
                </div>
                <p class="pc-sheet__error" role="alert" hidden></p>
                <div class="pc-sheet__actions">
                    <button type="button" class="pc-btn pc-btn--ghost" data-act="change" hidden>Change photo</button>
                    <button type="button" class="pc-btn pc-btn--main" data-act="main">Choose a photo</button>
                </div>
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
            </div>`;
        root.querySelector('.pc-sheet__title').textContent = item.label;
        root.querySelector('.pc-sheet__price').textContent = `${Number(item.price).toFixed(2)} AED`;
        document.body.appendChild(root);

        const stage = root.querySelector('.pc-stage');
        const hint = root.querySelector('.pc-sheet__hint');
        const zoomRow = root.querySelector('.pc-sheet__zoom');
        const zoom = zoomRow.querySelector('input');
        const errorEl = root.querySelector('.pc-sheet__error');
        const mainBtn = root.querySelector('[data-act="main"]');
        const changeBtn = root.querySelector('[data-act="change"]');
        const input = root.querySelector('input[type="file"]');

        const s = sheet = {
            root, busy: false, url: null, image: null, size: null, file: null,
            view: { z: 1, cx: 0.5, cy: 0.5 }, timers: [], returnFocus: document.activeElement,
            onKey: e => { if (e.key === 'Escape') close(); },
        };
        document.addEventListener('keydown', s.onKey);

        // --- The picture: window (photo) + frame, or the locket opening ---
        const win = document.createElement('div');
        win.className = 'pc-stage__window';
        placeWindow(win, frame);
        const photoImg = document.createElement('img');
        photoImg.className = 'pc-stage__photo';
        photoImg.alt = 'Your photo';
        photoImg.draggable = false;
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'pc-stage__add';
        addBtn.setAttribute('aria-label', 'Add a photo');
        addBtn.innerHTML = ICON_ADD;
        placeWindow(addBtn, frame);

        let locketImgs = [];
        if (kind === 'frame') {
            win.classList.add('pc-stage__window--empty');
            stage.appendChild(win);
            const pic = document.createElement('img');
            pic.className = 'pc-stage__frame';
            pic.src = frame.src;
            pic.alt = '';
            stage.appendChild(pic);
            stage.appendChild(addBtn);
        } else {
            locketImgs = LOCKET.frames.map((src, i) => {
                const img = document.createElement('img');
                img.className = 'pc-stage__frame';
                img.src = src;
                img.alt = i === 4 ? item.label : '';
                img.style.opacity = i === 0 ? '1' : '0';
                stage.appendChild(img);
                return img;
            });
            const masked = document.createElement('div');
            masked.className = 'pc-stage__heart';
            masked.style.webkitMaskImage = masked.style.maskImage = `url("${LOCKET.mask}")`;
            masked.appendChild(win);
            stage.appendChild(masked);
            addBtn.hidden = true;
            stage.appendChild(addBtn);
            stage.style.translate = `${LOCKET.shift[0]}% 0`;
            // The locket opens
            [1, 2, 3, 4].forEach(step => s.timers.push(setTimeout(() => {
                locketImgs.forEach((img, i) => { img.style.opacity = i === step ? '1' : '0'; });
                stage.style.translate = `${LOCKET.shift[step]}% 0`;
                if (step === 4 && !s.image) addBtn.hidden = false;
            }, 350 + step * 110)));
        }

        const setHint = () => {
            hint.innerHTML = s.image
                ? '<strong>Move and zoom your photo</strong><span>Drag it, pinch, or use the slider.</span>'
                : `<button type="button" class="pc-sheet__pick"><strong>Tap to add photo</strong><span>Your picture goes inside the ${kind === 'locket' ? 'heart' : 'charm'}.</span></button>`;
            const pickBtn = hint.querySelector('.pc-sheet__pick');
            if (pickBtn) pickBtn.addEventListener('click', () => input.click());
        };
        setHint();

        const showError = text => { errorEl.textContent = text || ''; errorEl.hidden = !text; };

        const render = () => {
            if (!s.image) return;
            s.view = clampView(frame, s.size, s.view);
            placePhoto(photoImg, cropOf(frame, s.size, s.view));
            zoom.value = String(s.view.z);
        };

        input.addEventListener('change', () => {
            const file = input.files && input.files[0];
            input.value = '';
            if (!file) return;
            showError('');
            if (!TYPES.includes(file.type)) return showError('Please choose a JPG, PNG or WebP photo.');
            if (file.size > MAX_BYTES) return showError('That photo is too big (over 25 MB). Please choose a smaller one.');
            const url = URL.createObjectURL(file);
            loadImage(url).then(img => {
                if (sheet !== s) { URL.revokeObjectURL(url); return; }
                if (s.url) URL.revokeObjectURL(s.url);
                Object.assign(s, { url, image: img, file, size: [img.naturalWidth, img.naturalHeight], view: { z: 1, cx: 0.5, cy: 0.5 } });
                photoImg.src = url;
                if (!photoImg.parentNode) win.appendChild(photoImg);
                win.classList.remove('pc-stage__window--empty');
                addBtn.hidden = true;
                stage.classList.add('has-photo');
                zoomRow.hidden = false;
                changeBtn.hidden = false;
                mainBtn.textContent = 'Add to cart';
                setHint();
                render();
            }).catch(() => { URL.revokeObjectURL(url); showError('That photo could not be opened. Please choose another one.'); });
        });

        // --- Drag to move, two fingers to zoom, mouse wheel to zoom ---
        const pointers = new Map();
        stage.addEventListener('pointerdown', e => {
            if (!s.image) return;
            stage.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        });
        stage.addEventListener('pointermove', e => {
            const before = pointers.get(e.pointerId);
            if (!before || !s.image) return;
            const others = [...pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const scale = stage.clientWidth / frame.size[0];
            const per = cropOf(frame, s.size, s.view).w / ((frame.window[2] - frame.window[0]) * scale);
            let dx = e.clientX - before.x, dy = e.clientY - before.y, z = s.view.z;
            if (others.length === 1) {
                const o = others[0];
                const was = Math.hypot(before.x - o.x, before.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y);
                if (was > 10) z *= now / was;
                dx /= 2; dy /= 2;
            }
            s.view = { z, cx: s.view.cx - dx * per, cy: s.view.cy - dy * per * (s.size[0] / s.size[1]) };
            render();
        });
        const lift = e => pointers.delete(e.pointerId);
        stage.addEventListener('pointerup', lift);
        stage.addEventListener('pointercancel', lift);
        stage.addEventListener('wheel', e => {
            if (!s.image) return;
            e.preventDefault();
            s.view = { ...s.view, z: s.view.z * Math.exp(-e.deltaY * 0.0015) };
            render();
        }, { passive: false });
        zoom.addEventListener('input', () => { s.view = { ...s.view, z: Number(zoom.value) }; render(); });

        // --- Buttons ---
        const add = async () => {
            if (!s.image || s.busy) return;
            s.busy = true;
            showError('');
            mainBtn.disabled = changeBtn.disabled = true;
            mainBtn.textContent = 'Uploading your photo…';
            try {
                const crop = cropOf(frame, s.size, s.view);
                const r5 = n => Math.round(Math.min(1, Math.max(0, n)) * 1e5) / 1e5;
                const cropped = { x: r5(crop.x), y: r5(crop.y), w: r5(crop.w), h: r5(crop.h) };
                const [thumb, path] = await Promise.all([makeThumb(kind, frame, s.image, crop), upload(s.file)]);
                s.busy = false;
                const fly = stage.cloneNode(true);
                close();
                if (window.NavilleraCart) window.NavilleraCart.add({ ...item, img: thumb, photo: { path, crop: cropped } }, fromEl || fly);
            } catch (err) {
                s.busy = false;
                mainBtn.disabled = changeBtn.disabled = false;
                mainBtn.textContent = 'Add to cart';
                showError(err.message || 'Something went wrong. Please try again.');
            }
        };
        mainBtn.addEventListener('click', () => (s.image ? add() : input.click()));
        changeBtn.addEventListener('click', () => input.click());
        addBtn.addEventListener('click', () => input.click());
        root.querySelector('.pc-sheet__close').addEventListener('click', close);
        root.querySelector('.pc-sheet__backdrop').addEventListener('click', close);

        void root.offsetHeight;   // lay the closed sheet out first, so the slide-up always plays
        requestAnimationFrame(() => root.classList.add('is-open'));
        mainBtn.focus({ preventScroll: true });
        return true;
    }

    return { kindOf, open };
})();
