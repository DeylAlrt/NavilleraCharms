/* ==============================================================
   A PRE-MADE BRACELET'S PAGE (product.html?item=<name>&in=<section>)
   --------------------------------------------------------------
   Finds the bracelet in the products (Js_Folder/products.js, or
   catalogue-data.js if Supabase can't be reached) and shows it with
   NavilleraBracelets.productView (Js_Folder/bracelets.js), with
   "You may also like" under it. The necklace's page is the Necklaces
   page, so a link to it here goes there.
   ============================================================== */
(function () {
    const B = window.NavilleraBracelets;
    const rootEl = document.getElementById('productRoot');
    const crumbCategory = document.getElementById('crumbCategory');
    const crumbCurrent = document.getElementById('crumbCurrent');
    if (!B || !rootEl) return;

    const params = new URLSearchParams(window.location.search);
    const itemSlug = B.slugify(params.get('item') || '');
    const sectionSlug = B.slugify(params.get('in') || '');

    function notFound() {
        document.title = 'Bracelet not found | NavilleraCharms';
        crumbCurrent.textContent = 'Not found';
        rootEl.innerHTML = `
            <div class="pv-missing">
                <h1>We couldn't find that bracelet</h1>
                <p>It may have been renamed or taken off the shop.</p>
                <a href="collection.html?category=bracelets">See all bracelets</a>
            </div>`;
    }

    const ready = window.NavilleraProducts ? window.NavilleraProducts.load() : Promise.resolve(null);
    ready.then(rows => {
        const catalogue = rows ? window.NavilleraProducts.toCatalogue(rows) : (typeof CATALOGUE !== 'undefined' ? CATALOGUE : {});
        const found = itemSlug && B.findProduct(catalogue, itemSlug, sectionSlug);
        if (!found) { notFound(); return; }
        if (found.category === 'necklaces') { window.location.replace(B.productUrl(found.item, found.sub, found.category)); return; }

        const { item, sub, category } = found;
        document.title = `${item.label} | NavilleraCharms`;
        crumbCategory.textContent = 'Bracelets';
        crumbCategory.href = 'collection.html?category=bracelets';
        crumbCurrent.textContent = item.label;

        rootEl.replaceChildren(B.productView(item, sub, category, { level: 1, related: B.relatedFor(catalogue, item, sub) }));
        B.syncBadges(rootEl);
    }).catch(notFound);

    window.addEventListener('navillera-cart-updated', () => B.syncBadges(rootEl));
})();
