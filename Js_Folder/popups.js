// Pop-ups: where and when to find the shop's stall.
//
// The pop-ups are added in the admin panel (https://builder.navilleracharms.com/admin
// → Pop-ups) and read from the Supabase `popups` table. Each runs from its
// first day to its last (the same day for one day), opening and closing at the
// same times each day, and can have an event name ("Spot Camp 2026") and a
// photo of the place. A pop-up leaves the site once its last day is over.
//
// popups.html: a calendar page like the ones the shop posts on Instagram:
// spiral rings, the month in script, soft blue and cream squares on the empty
// days, and each pop-up as a sticker across its days (its name, and the place
// and city by a pin). Tapping one opens its details (photo, dates, times,
// address, directions) in a window over the page, which slides up from the
// bottom on phones. Under the calendar, a short "Coming up" list opens the
// same window. A link to popups.html#<id> opens that pop-up straight away.
// index.html: a "Next pop-up" strip under the hero, linking to the page. It
// stays hidden while nothing is coming up.
(function () {
    const page = document.getElementById('popupsPage');
    const strip = document.getElementById('nextPopup');
    if (!page && !strip) return;

    // Public on purpose: this key can only read the pop-ups that haven't ended.
    const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_pJ9zqlsj92-PfgkMmntg3w_6Zz3h588';
    const PHOTOS_URL = `${SUPABASE_URL}/storage/v1/object/public/popups/`;
    const CACHE_KEY = 'navillera-popups-v4';
    const CACHE_MS = 60 * 1000;
    const COLUMNS = 'id,event_name,place,address,map_url,starts_on,ends_on,opens_at,closes_at,photo_path';
    const MONTHS_AHEAD = 12;
    const TONES = 2;   // the stickers' colours, in turn: blue, cream (popups.css: .tone-0, .tone-1)

    const ICON = {
        arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        date: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
        time: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
        // The red pin on the stickers
        pinFill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12Z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#ffffff"/></svg>',
        pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    };

    // ---- Dates: "2026-12-12" is a day on the calendar, the same everywhere ----
    const pad = n => String(n).padStart(2, '0');
    const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return ymd(d); };
    const today = () => ymd(new Date());
    const say = (s, opts) => dateOf(s).toLocaleDateString('en-GB', opts);
    /** "Sat 12 Dec", with "Dec" and the year only when asked ("Sat 9 Jan 2027") */
    const dayName = (s, { month = true, year = false } = {}) =>
        [say(s, { weekday: 'short' }), dateOf(s).getDate(), month && say(s, { month: 'short' }), year && dateOf(s).getFullYear()].filter(Boolean).join(' ');

    /** "Sat 12 Dec", or "Sat 12 – Mon 14 Dec" */
    function datesOf(p) {
        const year = dateOf(p.ends_on).getFullYear() !== new Date().getFullYear();
        if (p.starts_on === p.ends_on) return dayName(p.starts_on, { year });
        const sameMonth = p.starts_on.slice(0, 7) === p.ends_on.slice(0, 7);
        return `${dayName(p.starts_on, { month: !sameMonth })} – ${dayName(p.ends_on, { year })}`;
    }

    /** "11:00" → "11am", "16:30" → "4:30pm" */
    function timeOf(hhmm) {
        const [h, m] = hhmm.split(':').map(Number);
        return `${h % 12 || 12}${m ? `:${pad(m)}` : ''}${h < 12 ? 'am' : 'pm'}`;
    }
    const hoursOf = p => `${timeOf(p.opens_at)}–${timeOf(p.closes_at)}`;

    /** What it's called: the event's name, or else the place */
    const nameOf = p => p.event_name || p.place;
    /** The address's last part, usually the city: "Saadiyat Island, Abu Dhabi" → "Abu Dhabi" */
    const cityOf = p => p.address.split(',').map(x => x.trim()).filter(Boolean).pop() || '';
    /** The small line on its sticker: "Manarat Al Saadiyat, Abu Dhabi", or just the city under a place's name */
    function whereOf(p) {
        const city = cityOf(p);
        if (!p.event_name) return city.toLowerCase() === p.place.toLowerCase() ? '' : city;
        return !city || city.toLowerCase() === p.place.toLowerCase() ? p.place : `${p.place}, ${city}`;
    }

    /** "Get directions": the pop-up's own Google Maps link (set in the admin panel), or else a search for the place */
    const MAP_LINK = /^https:\/\/((www\.)?google\.[a-z.]{2,7}\/maps|maps\.google\.[a-z.]{2,7}\/|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i;
    const mapLink = p => (p.map_url && MAP_LINK.test(p.map_url) ? p.map_url : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.place}, ${p.address}`)}`);
    const onNow = p => p.starts_on <= today() && p.ends_on >= today();
    const covers = (p, day) => p.starts_on <= day && p.ends_on >= day;

    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- Loading ----
    function load() {
        try {
            const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            if (cached && Date.now() - cached.at < CACHE_MS && Array.isArray(cached.rows)) return Promise.resolve(cached.rows);
        } catch {}
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        return fetch(`${SUPABASE_URL}/rest/v1/popups?select=${COLUMNS}&order=starts_on,opens_at`, {
            headers: { apikey: SUPABASE_KEY },
            signal: controller.signal,
        })
            .then(res => { if (!res.ok) throw new Error(`Pop-ups: ${res.status}`); return res.json(); })
            .then(rows => {
                rows = (Array.isArray(rows) ? rows : []).map(r => ({ ...r, opens_at: String(r.opens_at).slice(0, 5), closes_at: String(r.closes_at).slice(0, 5) }));
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows })); } catch {}
                return rows;
            })
            .finally(() => clearTimeout(timer));
    }

    // Only the ones that haven't ended (by the visitor's own date), each with its colour
    const upcomingOf = rows => rows.filter(p => p.ends_on >= today()).map((p, i) => ({ ...p, tone: i % TONES }));

    load()
        .then(rows => {
            const list = upcomingOf(rows);
            if (strip) showStrip(list);
            if (page) showPage(list);
        })
        .catch(() => { if (page) showPage(null); });

    // =====================================================================
    // Homepage: "Next pop-up"
    // =====================================================================
    function showStrip(list) {
        const next = list[0];
        if (!next) return;
        const link = strip.querySelector('.next-popup__card');
        const label = onNow(next) ? 'On now' : 'Next pop-up';
        link.href = `popups.html#${encodeURIComponent(next.id)}`;
        strip.querySelector('.next-popup__month').textContent = say(next.starts_on, { month: 'short' });
        strip.querySelector('.next-popup__day').textContent = dateOf(next.starts_on).getDate();
        strip.querySelector('.next-popup__label').textContent = label;
        strip.querySelector('.next-popup__place').textContent = nameOf(next);
        strip.querySelector('.next-popup__when').innerHTML = `${esc(datesOf(next))} · <span class="pop-nowrap">${esc(hoursOf(next))}</span>`;
        link.setAttribute('aria-label', `${label}: ${nameOf(next)}, ${datesOf(next)}, ${hoursOf(next)}. See it on the Pop-ups page`);
        strip.hidden = false;
        // Rises in when it comes into view
        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver(entries => {
                if (entries.some(e => e.isIntersecting)) { strip.classList.add('is-in'); io.disconnect(); }
            }, { threshold: 0.3 });
            io.observe(strip);
        } else strip.classList.add('is-in');
    }

    // =====================================================================
    // The Pop-ups page
    // =====================================================================
    function showPage(list) {
        const listEl = document.getElementById('popList');
        listEl.removeAttribute('aria-busy');
        const failed = list === null;
        list = list || [];

        // The "Coming up" list
        if (failed) document.getElementById('popFailed').hidden = false;
        else if (!list.length) document.getElementById('popEmpty').hidden = false;
        listEl.innerHTML = list.map((p, i) => `
            <li style="--i:${i}">
                <button type="button" class="pop-line tone-${p.tone}" data-id="${esc(p.id)}">
                    <span class="pop-line__dot" aria-hidden="true"></span>
                    <span class="pop-line__date">${esc(datesOf(p))}</span>
                    <span class="pop-line__place">${esc(nameOf(p))}${onNow(p) ? ' <span class="pop-line__now">On now</span>' : ''}</span>
                    <span class="pop-line__time">${esc(hoursOf(p))}</span>
                    <span class="pop-line__go" aria-hidden="true">${ICON.chev}</span>
                </button>
            </li>`).join('');

        const sheet = details(list);
        const cal = calendar(list, sheet);
        page.addEventListener('click', e => {
            const btn = e.target.closest('.pop-line');
            if (btn) sheet.open([btn.dataset.id], btn);
        });

        page.classList.add('is-ready');

        // popups.html#<id>: open that pop-up (from the homepage strip)
        const wanted = decodeURIComponent(location.hash.slice(1));
        const p = wanted && list.find(x => x.id === wanted);
        if (p) { cal.show(p.starts_on); sheet.open([p.id]); }
    }

    // ---- The calendar page ----
    // The empty days' soft squares, like the story's: the same day always gets the same one
    const TINTS = ['', '', '', '', '', 'sky', 'sky', 'sky', 'cream', 'cream', 'cream', 'blue', 'gold', 'mist'];
    function tintOf(day, always) {
        let h = 2166136261;
        for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
        const pick = always ? TINTS.filter(Boolean) : TINTS;
        return pick[h % pick.length];
    }
    const TILTS = [-1.2, 0.8, -0.5, 1.1];

    function calendar(list, sheet) {
        const monthEl = document.getElementById('calMonth');
        const monthName = document.getElementById('calMonthName');
        const yearEl = document.getElementById('calYear');
        const prev = document.getElementById('calPrev');
        const next = document.getElementById('calNext');

        const now = new Date();
        const first = new Date(now.getFullYear(), now.getMonth(), 1);
        const last = new Date(now.getFullYear(), now.getMonth() + MONTHS_AHEAD, 1);
        const monthOf = s => new Date(dateOf(s).getFullYear(), dateOf(s).getMonth(), 1);
        // Opens on the month of the next pop-up (this month if one is on now)
        let shown = list.length ? monthOf(onNow(list[0]) ? today() : list[0].starts_on) : first;
        if (shown > last) shown = last;

        function draw(direction) {
            const y = shown.getFullYear(), m = shown.getMonth();
            monthName.textContent = shown.toLocaleDateString('en-GB', { month: 'long' });
            yearEl.textContent = y;
            prev.disabled = shown <= first;
            next.disabled = shown >= last;

            // Whole weeks, Monday to Sunday, around the month
            const lead = (new Date(y, m, 1).getDay() + 6) % 7;
            let day = ymd(new Date(y, m, 1 - lead));
            const end = ymd(new Date(y, m + 1, 0));
            const rows = [];
            let bar = 0, cell = 0;
            while (day <= end) {
                const days = Array.from({ length: 7 }, (_, i) => addDays(day, i));
                const weekEnd = days[6];

                // The pop-ups in this week, each one bar from its first day to its last here
                const parts = list
                    .filter(p => p.starts_on <= weekEnd && p.ends_on >= day)
                    .map(p => {
                        const from = p.starts_on < day ? 0 : days.indexOf(p.starts_on);
                        const to = p.ends_on > weekEnd ? 6 : days.indexOf(p.ends_on);
                        return { p, from, to, before: p.starts_on < day, after: p.ends_on > weekEnd };
                    })
                    .sort((a, b) => a.from - b.from || b.to - a.to);
                // Bars that would overlap go on the next line down
                const lanes = [];
                for (const part of parts) {
                    let lane = lanes.findIndex(lastTo => lastTo < part.from);
                    if (lane < 0) { lane = lanes.length; lanes.push(part.to); } else lanes[lane] = part.to;
                    part.lane = lane;
                }

                const cells = days.map(d => {
                    const cls = ['cal-day'];
                    const inMonth = d.slice(0, 7) === ymd(shown).slice(0, 7);
                    if (!inMonth) cls.push('is-out');
                    if (d === today()) cls.push('is-today');
                    else if (d < today()) cls.push('is-past');
                    const pops = list.filter(p => covers(p, d));
                    // A pop-up's days stay plain paper, under its sticker; the others get a soft square
                    if (pops.length) cls.push('has-pop');
                    else { const tint = tintOf(d, !inMonth); if (tint) cls.push(`tint-${tint}`); }
                    const n = inMonth || pops.length ? `<span class="cal-day__n">${dateOf(d).getDate()}</span>` : '';
                    return `<div class="${cls.join(' ')}" data-day="${d}" style="--c:${cell++}"${pops.length ? ` data-ids="${esc(pops.map(p => p.id).join(' '))}"` : ''}>${n}</div>`;
                }).join('');

                // Each pop-up's sticker, a little crooked like a real one (straight where it carries on)
                const stickers = parts.map(({ p, from, to, before, after, lane }) => {
                    const k = bar++;
                    const cls = ['cal-sticker', `tone-${p.tone}`];
                    if (from === to) cls.push('is-one-day');
                    if (before) cls.push('is-cont-left');
                    if (after) cls.push('is-cont-right');
                    if (!before && k % 2 === 0) cls.push('has-tape');
                    const tilt = before || after ? 0 : TILTS[k % TILTS.length];
                    const where = whereOf(p);
                    const label = `${nameOf(p)}${p.event_name ? ` at ${p.place}` : ''}, ${datesOf(p)}, ${hoursOf(p)}`;
                    return `<button type="button" class="${cls.join(' ')}" data-id="${esc(p.id)}" style="grid-column:${from + 1} / ${to + 2};grid-row:${lane + 1};--k:${k};--r:${tilt}deg" aria-label="${esc(label)}"><span class="cal-sticker__name">${esc(nameOf(p))}</span>${where ? `<span class="cal-sticker__where">${ICON.pinFill}<span>${esc(where)}</span></span>` : ''}</button>`;
                }).join('');

                rows.push(`<div class="cal-row" style="--lanes:${lanes.length}"><div class="cal-row__days">${cells}</div><div class="cal-row__stickers">${stickers}</div></div>`);
                day = addDays(day, 7);
            }
            monthEl.innerHTML = rows.join('');
            if (direction) {
                monthEl.classList.remove('is-from-left', 'is-from-right');
                void monthEl.offsetWidth;   // restart the slide
                monthEl.classList.add(direction > 0 ? 'is-from-right' : 'is-from-left');
            }
        }

        monthEl.addEventListener('click', e => {
            const sticker = e.target.closest('.cal-sticker');
            if (sticker) return sheet.open([sticker.dataset.id], sticker);
            // A day under a sticker opens what's on it too (the day number above it)
            const dayEl = e.target.closest('.cal-day.has-pop');
            if (dayEl) sheet.open(dayEl.dataset.ids.split(' '), dayEl.closest('.cal-row').querySelector(`.cal-sticker[data-id="${CSS.escape(dayEl.dataset.ids.split(' ')[0])}"]`));
        });

        prev.addEventListener('click', () => { if (shown > first) { shown = new Date(shown.getFullYear(), shown.getMonth() - 1, 1); draw(-1); } });
        next.addEventListener('click', () => { if (shown < last) { shown = new Date(shown.getFullYear(), shown.getMonth() + 1, 1); draw(1); } });

        draw(0);
        return {
            /** Turns to the month of a day ("2027-01-09") */
            show(day) {
                const m = monthOf(day);
                if (m >= first && m <= last && m.getTime() !== shown.getTime()) { shown = m; draw(0); }
            },
        };
    }

    // ---- The details window ----
    function details(list) {
        const dialog = document.getElementById('popSheet');
        const body = document.getElementById('popSheetBody');
        let returnTo = null;

        function card(p) {
            return `
            <article class="pop-card tone-${p.tone}">
                ${p.photo_path ? `<div class="pop-card__photo"><img src="${esc(PHOTOS_URL + p.photo_path)}" alt="${esc(p.place)}" decoding="async"></div>` : '<div class="pop-card__band" aria-hidden="true"></div>'}
                <div class="pop-card__body">
                    ${onNow(p) ? '<p class="pop-card__now">On now</p>' : ''}
                    <h2 class="pop-card__place">${esc(nameOf(p))}</h2>
                    <ul class="pop-card__facts">
                        <li>${ICON.date}<span>${esc(datesOf(p))}</span></li>
                        <li>${ICON.time}<span>${esc(hoursOf(p))}${p.starts_on !== p.ends_on ? ' each day' : ''}</span></li>
                        <li>${ICON.pin}<span>${p.event_name ? `<strong>${esc(p.place)}</strong><br>` : ''}${esc(p.address)}</span></li>
                    </ul>
                    <a class="pop-card__go" href="${esc(mapLink(p))}" target="_blank" rel="noopener noreferrer">Get directions${ICON.arrow}<span class="visually-hidden"> (opens Maps)</span></a>
                </div>
            </article>`;
        }

        function open(ids, from) {
            const pops = ids.map(id => list.find(p => p.id === id)).filter(Boolean);
            if (!pops.length || typeof dialog.showModal !== 'function') return;
            returnTo = from || document.activeElement;
            body.innerHTML = pops.map(card).join('');
            dialog.setAttribute('aria-label', pops.map(nameOf).join(', '));
            dialog.classList.remove('is-closing');
            if (!dialog.open) dialog.showModal();
            document.documentElement.classList.add('pop-locked');
            body.scrollTop = 0;
            body.focus({ preventScroll: true });
            // Back in history closes it (phones), and a shared link keeps the pop-up
            if (location.hash !== `#${pops[0].id}`) history.replaceState(null, '', `#${encodeURIComponent(pops[0].id)}`);
        }

        function close() {
            if (!dialog.open || dialog.classList.contains('is-closing')) return;
            const done = () => {
                dialog.classList.remove('is-closing');
                dialog.close();
                document.documentElement.classList.remove('pop-locked');
                history.replaceState(null, '', location.pathname + location.search);
                if (returnTo && document.contains(returnTo)) returnTo.focus({ preventScroll: true });
            };
            if (calm()) return done();
            dialog.classList.add('is-closing');
            setTimeout(done, 260);
        }

        dialog.querySelector('.pop-sheet__close').addEventListener('click', close);
        // A tap on the dimmed page around it
        dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
        dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });

        return { open };
    }
})();
