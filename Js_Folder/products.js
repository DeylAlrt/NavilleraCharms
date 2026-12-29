// Products come from the Supabase `products` table, so prices, sold out,
// hiding and new products are changed in the admin panel
// (https://builder.navilleracharms.com/admin) - no code change or redeploy. If
// Supabase can't be reached, the collection pages use Js_Folder/catalogue-data.js
// as a backup.
//
// NavilleraProducts.load() → a Promise of the rows (or null if unavailable).
// NavilleraProducts.toCatalogue(rows) → the same shape as CATALOGUE in
// catalogue-data.js, so the collection page draws them the same way.
// NavilleraProducts.pictureUrl(file) → a product's small picture (collection tiles, cart).
// NavilleraProducts.photoUrl(file) → its big photo (the bracelet cards).
// NavilleraProducts.currentSection(name) → today's name for a renamed section.
// NavilleraProducts.saleEndsAt(rows) → when the sale on now ends (ISO time), or null.
window.NavilleraProducts = (function () {
    /**
     * Sections that changed name (December 2026: "Links" became "Charms", and
     * the photo charms became Custom Charms with the locket as its "Locket
     * Charm" switch). The builder keeps the same list (Charms/src/lib/productNames.ts).
     * Rows get today's names as they load, so the page is right before and
     * after the database is renamed, and carts from before still work (cart.js).
     */
    const RENAMED = {
        'Photo Charms': 'Custom Charms',
        'Locket Links': 'Locket Charms',
        'Concave Links': 'Concave Charms',
        'Gold Concave Links': 'Gold Concave Charms',
        'Letter Links': 'Letter Charms',
        'Gold Letter Links': 'Gold Letter Charms',
        'Number Links': 'Number Charms',
        'Gold Number Links': 'Gold Number Charms',
        'Colored Links': 'Colored Charms',
        'Gold Colored Links': 'Gold Colored Charms',
        'Gold Outline Links': 'Gold Outline Charms',
        'Dangling Links': 'Dangling Charms',
        'Gold Dangling Links': 'Gold Dangling Charms',
        'Twin Chain Links': 'Twin Chain Charms',
        'Keychain Links': 'Keychain Charms',
    };
    const currentSection = name => (name && RENAMED[name]) || name;
    const withCurrentNames = rows => rows.map(r => ({
        ...r,
        name: String(r.name || '').replace(/Keychain Link$/, 'Keychain Charm'),
        section: currentSection(r.section),
        builder_category: currentSection(r.builder_category),
    }));

    // Public on purpose: this key can only read products that aren't hidden.
    const SUPABASE_URL = 'https://bdmblwuvbcfosadnmskv.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_pJ9zqlsj92-PfgkMmntg3w_6Zz3h588';
    // The product pictures, in Supabase Storage (made when a photo is added in the admin panel)
    const PICTURES_URL = `${SUPABASE_URL}/storage/v1/object/public/charms`;

    /** The 256 px copy: "Concave Links/Concave_Silver_Links (1).png" → …/thumbs/Concave%20Links/Concave_Silver_Links%20(1).webp */
    function pictureUrl(file) {
        if (/^https?:\/\//i.test(file)) return file;   // a full photo link set in Supabase
        const base = file.replace(/\.(png|jpe?g|webp)$/i, '').split('/').map(encodeURIComponent).join('/');
        return `${PICTURES_URL}/thumbs/${base}.webp`;
    }
    /** The big copy (1080 px or so): the bracelet cards and their popup (Js_Folder/bracelets.js). */
    function photoUrl(file) {
        if (/^https?:\/\//i.test(file)) return file;
        const base = file.replace(/\.(png|jpe?g|webp)$/i, '').split('/').map(encodeURIComponent).join('/');
        return `${PICTURES_URL}/photos/${base}.webp`;
    }
    // builder_category: what the bundle offer goes by (cart.js → LINK_BUNDLE)
    // description: a pre-made bracelet's (or the necklace's) text in its popup (typed in the admin panel)
    // sold_out_options: the necklace's sold out chains, flowers and letters (admin panel)
    // sale_*: a sale price and when it's on (see withSale below)
    const BASE_COLUMNS = 'name,category,section,builder_category,price_aed,image_path,image_url,sold_out,sort_order';
    const SALE_COLUMNS = 'sale_price_aed,sale_starts_at,sale_ends_at';
    const COLUMNS_STEPS = [`${BASE_COLUMNS},description,sold_out_options,${SALE_COLUMNS}`, `${BASE_COLUMNS},description,sold_out_options`, `${BASE_COLUMNS},description`, BASE_COLUMNS];
    const CACHE_KEY = 'navillera-products-v5';   // v5: rows have the sale columns
    const CACHE_MS = 60 * 1000;       // a change in Supabase shows within about a minute
    const TIMEOUT_MS = 5000;

    let loading = null;

    /**
     * Sale prices (e.g. the End of Year Clearance Sale, 28 Dec – 8 Jan): a product
     * whose sale_price_aed is under its price, between sale_starts_at and
     * sale_ends_at, costs its sale price everywhere (the pages, the cart, the
     * bundle), and keeps its normal price in was_price_aed to show it crossed
     * out. price_aed itself is never changed in Supabase, so the sale ends on
     * its own. Checkout prices it the same way (Charms/src/lib/sale.ts).
     */
    function isOnSale(r, now) {
        if (r.sale_price_aed == null || r.sale_price_aed === '') return false;
        const sale = Number(r.sale_price_aed);
        if (!isFinite(sale) || sale < 0 || sale >= Number(r.price_aed)) return false;
        const starts = r.sale_starts_at ? Date.parse(r.sale_starts_at) : -Infinity;
        const ends = r.sale_ends_at ? Date.parse(r.sale_ends_at) : Infinity;
        return starts <= now && now < ends;
    }
    const withSale = rows => {
        const now = Date.now();
        return rows.map(r => (isOnSale(r, now) ? { ...r, price_aed: Number(r.sale_price_aed), was_price_aed: Number(r.price_aed) } : r));
    };
    /** When the sale on now ends (the latest end among the products on sale), or null. */
    function saleEndsAt(rows) {
        let last = null;
        (rows || []).forEach(r => {
            if (r.was_price_aed == null || !r.sale_ends_at) return;
            const t = Date.parse(r.sale_ends_at);
            if (isFinite(t) && (last === null || t > last)) last = t;
        });
        return last === null ? null : new Date(last).toISOString();
    }

    function readCache() {
        try {
            const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
            if (cached && Date.now() - cached.at < CACHE_MS && Array.isArray(cached.rows)) return cached.rows;
        } catch {}
        return null;
    }

    function load() {
        if (loading) return loading;
        const cached = readCache();
        if (cached) return (loading = Promise.resolve(withSale(withCurrentNames(cached))));

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
        const get = columns => fetch(`${SUPABASE_URL}/rest/v1/products?select=${columns}&order=category,section,sort_order`, {
            headers: { apikey: SUPABASE_KEY },
            signal: controller ? controller.signal : undefined,
        });
        loading = get(COLUMNS_STEPS[0])
            // A column Supabase doesn't have yet (400): the products without it, rather than none
            .then(res => (res.status === 400 ? get(COLUMNS_STEPS[1]) : res))
            .then(res => (res.status === 400 ? get(COLUMNS_STEPS[2]) : res))
            .then(res => (res.status === 400 ? get(COLUMNS_STEPS[3]) : res))
            .then(res => {
                if (!res.ok) throw new Error('Supabase answered ' + res.status);
                return res.json();
            })
            .then(rows => {
                if (!Array.isArray(rows) || rows.length === 0) throw new Error('No products came back');
                try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows })); } catch {}
                return withSale(withCurrentNames(rows));
            })
            .catch(err => {
                console.warn('Could not load products from Supabase. Using catalogue-data.js:', err);
                return null;
            })
            .finally(() => { if (timer) clearTimeout(timer); });
        return loading;
    }

    const isSoldOut = row => !!row.sold_out;
    const fileOf = row => row.image_path || row.image_url;

    /**
     * Builds the collection pages' sections from the rows: in catalogue-data.js's
     * order (new sections after), with its per-section settings (unit, A–Z), and a
     * section's "Gold …" twin attached as its Silver/Gold toggle.
     */
    function toCatalogue(rows) {
        const shop = (typeof SHOP !== 'undefined') ? SHOP : {};
        const settings = {};      // section name → { unit, sortAZ, order }
        // The photo charms come first on Charms (the locket and the Spotify charms are their switches, below)
        settings['Custom Charms'] = { order: -1 };
        // (the Spotify charms come next if there's ever no Custom Charms to switch from)
        settings['Spotify Charms'] = { order: -0.5 };
        let order = 0;
        Object.values(shop).forEach(sections => sections.forEach(s => {
            settings[s.name] = { unit: s.unit, sortAZ: !!s.sortAZ, order: order++ };
            if (s.gold) settings[s.gold.name || `Gold ${s.name}`] = { unit: s.unit, sortAZ: !!s.sortAZ, order: order++ };
        }));

        // Group the rows into sections per category
        const byCategory = {};
        rows.forEach(row => {
            const sections = byCategory[row.category] || (byCategory[row.category] = {});
            const sec = sections[row.section] || (sections[row.section] = { name: row.section, rows: [] });
            sec.rows.push(row);
        });

        const catalogue = { links: [], bracelets: [], necklaces: [], watch: [], keychain: [] };
        Object.entries(byCategory).forEach(([category, sections]) => {
            const defaultUnit = category === 'links' ? 'each charm' : 'each';
            const build = sec => {
                const set = settings[sec.name] || {};
                const sorted = [...sec.rows].sort((a, b) => a.sort_order - b.sort_order);
                const prices = sorted.map(r => Number(r.price_aed));
                // On sale: the lowest normal price too, to show crossed out (withSale)
                const onSale = sorted.filter(r => r.was_price_aed != null);
                const wasPrices = sorted.map(r => Number(r.was_price_aed ?? r.price_aed));
                return {
                    name: sec.name,
                    price: Math.min(...prices),
                    wasPrice: onSale.length ? Math.min(...wasPrices) : null,
                    samePrice: prices.every(p => p === prices[0]),
                    unit: set.unit || defaultUnit,
                    sortItems: !!set.sortAZ,
                    order: set.order ?? Infinity,
                    items: sorted.map(r => ({ label: r.name, file: fileOf(r), soldOut: isSoldOut(r), price: Number(r.price_aed), wasPrice: r.was_price_aed ?? null, group: r.builder_category || null, description: r.description || '', soldOutOptions: r.sold_out_options || null })),
                };
            };
            const all = Object.values(sections).map(build);
            const names = new Set(all.map(s => s.name));
            // "Gold X" with an "X" next to it becomes X's Gold toggle
            const golds = new Map(all.filter(s => s.name.startsWith('Gold ') && names.has(s.name.slice(5))).map(s => [s.name.slice(5), s]));
            // The locket and the Spotify charms are Custom Charms' "Locket Charm" and
            // "Spotify Charm" switches, not sections of their own
            const variants = !names.has('Custom Charms') ? [] : [['Locket Charms', 'Locket Charm'], ['Spotify Charms', 'Spotify Charm']]
                .map(([name, label]) => { const s = all.find(x => x.name === name); return s ? { ...s, label, backLabel: 'Photo Charm' } : null; })
                .filter(Boolean);
            const isVariant = s => variants.some(v => v.name === s.name);
            catalogue[category] = all
                .filter(s => !(s.name.startsWith('Gold ') && names.has(s.name.slice(5))) && !isVariant(s))
                .map(s => (golds.has(s.name) ? { ...s, gold: golds.get(s.name) } : s))
                .map(s => (variants.length && s.name === 'Custom Charms' ? { ...s, variants } : s))
                .sort((a, b) => a.order - b.order);
        });
        return catalogue;
    }

    /** Latest price, sold out and bundle group by cart key ("<section>::<file>"), for the cart. */
    function byCartKey(rows) {
        const map = new Map();
        rows.forEach(r => map.set(`${r.section}::${fileOf(r)}`, { price: Number(r.price_aed), wasPrice: r.was_price_aed ?? null, soldOut: isSoldOut(r), group: r.builder_category || null }));
        return map;
    }

    return { load, toCatalogue, byCartKey, pictureUrl, photoUrl, currentSection, saleEndsAt };
})();
