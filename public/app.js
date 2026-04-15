/* =========================================
   NEON_NOIRE — Digital Product Store
   Storefront Logic (API-connected)
   ========================================= */

const API_BASE = '';

// ==========================================
//  Fetch Helpers
// ==========================================
async function fetchProducts(category = '', search = '') {
    try {
        let url = `${API_BASE}/api/products?`;
        if (category) url += `category=${encodeURIComponent(category)}&`;
        if (search) url += `search=${encodeURIComponent(search)}&`;
        const res = await fetch(url);
        const data = await res.json();
        return data.products || [];
    } catch (err) {
        console.error('Failed to fetch products:', err);
        return [];
    }
}

async function fetchProduct(slug) {
    try {
        const res = await fetch(`${API_BASE}/api/products/${slug}`);
        if (!res.ok) return null;
        const data = await res.json();
        return data.product || null;
    } catch (err) {
        console.error('Failed to fetch product:', err);
        return null;
    }
}

async function fetchCategories() {
    try {
        const res = await fetch(`${API_BASE}/api/categories`);
        const data = await res.json();
        return data.categories || [];
    } catch (err) {
        console.error('Failed to fetch categories:', err);
        return [];
    }
}

async function submitOrder(orderData) {
    try {
        const res = await fetch(`${API_BASE}/api/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Order failed');
        return data.order;
    } catch (err) {
        console.error('Failed to submit order:', err);
        throw err;
    }
}

// ==========================================
//  CART — State Management (localStorage)
// ==========================================
class Cart {
    constructor() {
        this.items = JSON.parse(localStorage.getItem('mezoStoreCart')) || [];
        this.updateUI();
    }

    add(product) {
        const existing = this.items.find(i => i.id === product.id);
        if (existing) {
            existing.qty += 1;
        } else {
            this.items.push({
                id: product.id,
                name: product.name,
                price: product.price,
                emoji: product.emoji || '📦',
                slug: product.slug,
                qty: 1
            });
        }
        this.save();
        this.updateUI();
        showToast(`${product.name} added to cart`);
    }

    remove(productId) {
        this.items = this.items.filter(i => i.id !== productId);
        this.save();
        this.updateUI();
    }

    getTotal() {
        return this.items.reduce((sum, i) => sum + (i.price * i.qty), 0);
    }

    getCount() {
        return this.items.reduce((sum, i) => sum + i.qty, 0);
    }

    clear() {
        this.items = [];
        this.save();
        this.updateUI();
    }

    save() {
        localStorage.setItem('mezoStoreCart', JSON.stringify(this.items));
    }

    updateUI() {
        const badges = document.querySelectorAll('#cart-badge');
        const count = this.getCount();
        badges.forEach(b => {
            b.textContent = count;
            b.style.display = count > 0 ? 'flex' : 'none';
        });

        const cartItemsEl = document.getElementById('cart-items');
        const cartTotalEl = document.getElementById('cart-total-value');

        if (cartItemsEl) {
            if (this.items.length === 0) {
                cartItemsEl.innerHTML = `<div class="cart-empty"><span class="material-icons-outlined">shopping_bag</span><p>Your cart is empty</p></div>`;
            } else {
                cartItemsEl.innerHTML = this.items.map(item => `
                    <div class="cart-item">
                        <div class="cart-item-icon">${item.emoji}</div>
                        <div class="cart-item-info">
                            <strong>${item.name}</strong>
                            <span>Qty: ${item.qty}</span>
                        </div>
                        <span class="cart-item-price">$${(item.price * item.qty).toFixed(2)}</span>
                        <button class="cart-item-remove" data-remove="${item.id}">✕</button>
                    </div>
                `).join('');

                cartItemsEl.querySelectorAll('.cart-item-remove').forEach(btn => {
                    btn.addEventListener('click', () => this.remove(btn.dataset.remove));
                });
            }
        }

        if (cartTotalEl) {
            cartTotalEl.textContent = `$${this.getTotal().toFixed(2)}`;
        }
    }
}

// ==========================================
//  TOAST Notification
// ==========================================
function showToast(message) {
    let toast = document.querySelector('.toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.className = 'toast';
        document.body.appendChild(toast);
    }
    toast.innerHTML = `<span class="material-icons-outlined">check_circle</span>${message}`;
    toast.classList.add('show');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ==========================================
//  DOM Ready
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const cart = new Cart();
    window._cart = cart;

    // --- Navbar scroll effect ---
    const navbar = document.getElementById('navbar');
    if (navbar) {
        window.addEventListener('scroll', () => {
            navbar.style.background = window.scrollY > 50 ? 'rgba(14, 14, 19, 0.95)' : 'rgba(14, 14, 19, 0.8)';
        });
    }

    // --- Search toggle ---
    const searchToggle = document.getElementById('search-toggle');
    const searchOverlay = document.getElementById('search-overlay');
    const searchClose = document.getElementById('search-close');
    const searchInput = document.getElementById('search-input');

    if (searchToggle && searchOverlay) {
        searchToggle.addEventListener('click', () => {
            searchOverlay.classList.add('open');
            if (searchInput) searchInput.focus();
        });
    }
    if (searchClose && searchOverlay) {
        searchClose.addEventListener('click', () => searchOverlay.classList.remove('open'));
    }
    const bnavSearch = document.getElementById('bnav-search');
    if (bnavSearch && searchOverlay) {
        bnavSearch.addEventListener('click', (e) => {
            e.preventDefault();
            searchOverlay.classList.add('open');
            if (searchInput) searchInput.focus();
        });
    }

    // Search functionality
    if (searchInput) {
        let searchTimeout;
        searchInput.addEventListener('input', () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(async () => {
                const query = searchInput.value.trim();
                if (query.length >= 2) {
                    const products = await fetchProducts('', query);
                    const productsGrid = document.getElementById('products-grid');
                    if (productsGrid) {
                        renderProducts(products, productsGrid, cart);
                        searchOverlay.classList.remove('open');
                        document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            }, 500);
        });
    }

    // --- Cart Drawer ---
    const cartToggle = document.getElementById('cart-toggle');
    const cartDrawer = document.getElementById('cart-drawer');
    const cartOverlay = document.getElementById('cart-overlay');
    const cartClose = document.getElementById('cart-close');

    function openCart() {
        if (cartDrawer) cartDrawer.classList.add('open');
        if (cartOverlay) cartOverlay.classList.add('open');
    }
    function closeCart() {
        if (cartDrawer) cartDrawer.classList.remove('open');
        if (cartOverlay) cartOverlay.classList.remove('open');
    }

    if (cartToggle) cartToggle.addEventListener('click', openCart);
    if (cartClose) cartClose.addEventListener('click', closeCart);
    if (cartOverlay) cartOverlay.addEventListener('click', closeCart);

    // --- Render Products grid (index.html) ---
    const productsGrid = document.getElementById('products-grid');
    if (productsGrid) {
        const allProducts = await fetchProducts();
        renderProducts(allProducts, productsGrid, cart);

        // Render categories dynamically
        const categories = await fetchCategories();
        const categoriesGrid = document.querySelector('.categories-grid');
        if (categoriesGrid && categories.length > 0) {
            categoriesGrid.innerHTML = categories.map(c => `
                <div class="category-card" data-category="${c.slug}">
                    <div class="cat-icon-wrap">
                        <span class="material-icons-outlined">${c.icon || 'category'}</span>
                    </div>
                    <h3>${c.name}</h3>
                    <p>${c.description || ''}</p>
                </div>
            `).join('');

            // Category click
            categoriesGrid.querySelectorAll('.category-card').forEach(card => {
                card.addEventListener('click', async () => {
                    const slug = card.dataset.category;
                    const filtered = await fetchProducts(slug);
                    renderProducts(filtered, productsGrid, cart);
                    document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });

                    // Update chips
                    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
                });
            });
        }

        // Filter chips — rebuild from categories
        const filterChips = document.querySelector('.filter-chips');
        if (filterChips && categories.length > 0) {
            filterChips.innerHTML = `<button class="chip active" data-filter="all">All</button>` +
                categories.map(c => `<button class="chip" data-filter="${c.slug}">${c.name}</button>`).join('');

            filterChips.querySelectorAll('.chip').forEach(chip => {
                chip.addEventListener('click', async () => {
                    filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
                    chip.classList.add('active');
                    const filter = chip.dataset.filter;
                    const filtered = filter === 'all' ? await fetchProducts() : await fetchProducts(filter);
                    renderProducts(filtered, productsGrid, cart);
                });
            });
        }
    }

    // --- Related products (product.html) ---
    const relatedGrid = document.getElementById('related-products-grid');
    if (relatedGrid) {
        const allProducts = await fetchProducts();
        const shuffled = allProducts.sort(() => Math.random() - 0.5).slice(0, 4);
        renderProducts(shuffled, relatedGrid, cart);
    }

    // --- Product Detail page ---
    if (document.getElementById('product-detail-page')) {
        const params = new URLSearchParams(window.location.search);
        const productId = params.get('id');
        if (productId) {
            const product = await fetchProduct(productId);
            if (product) {
                loadProductDetail(product);

                // Add to cart
                const addToCartBtn = document.getElementById('add-to-cart-btn');
                if (addToCartBtn) {
                    addToCartBtn.addEventListener('click', () => cart.add(product));
                }
                const buyNowBtn = document.getElementById('buy-now-btn');
                if (buyNowBtn) {
                    buyNowBtn.addEventListener('click', () => {
                        cart.add(product);
                        window.location.href = 'checkout.html';
                    });
                }
            }
        }
    }

    // --- Checkout page ---
    if (document.getElementById('checkout-page')) {
        loadCheckout(cart);
    }

    // --- Explore btn scroll ---
    const exploreBtn = document.getElementById('explore-btn');
    if (exploreBtn) {
        exploreBtn.addEventListener('click', () => {
            document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });
        });
    }
    const learnMoreBtn = document.getElementById('learn-more-btn');
    if (learnMoreBtn) {
        learnMoreBtn.addEventListener('click', () => {
            document.getElementById('categories-section')?.scrollIntoView({ behavior: 'smooth' });
        });
    }

    // --- Intersection Observer for scroll animations ---
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

    document.querySelectorAll('.category-card, .section-header, .cta-content, .asset-card, .history-item').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(20px)';
        el.style.transition = 'opacity 0.6s ease-out, transform 0.6s ease-out';
        observer.observe(el);
    });
});

// ==========================================
//  Load Product Detail
// ==========================================
function loadProductDetail(product) {
    const titleEl = document.getElementById('product-detail-title');
    const descEl = document.getElementById('product-detail-desc');
    const iconEl = document.getElementById('product-icon-large');
    const badgeEl = document.getElementById('product-badge');
    const priceEl = document.getElementById('price-current');
    const origEl = document.getElementById('price-original');
    const saveEl = document.getElementById('price-save');
    const breadcrumbName = document.getElementById('breadcrumb-name');
    const breadcrumbCat = document.getElementById('breadcrumb-category');
    const typeChip = document.getElementById('product-type-chip');
    const featuresEl = document.getElementById('product-features');

    if (titleEl) titleEl.textContent = product.name;
    if (descEl) descEl.textContent = product.description;
    if (iconEl) iconEl.textContent = product.emoji || '📦';
    if (badgeEl) { badgeEl.textContent = product.badge || ''; badgeEl.style.display = product.badge ? '' : 'none'; }
    if (priceEl) priceEl.textContent = `$${product.price.toFixed(2)}`;
    if (origEl) {
        if (product.original_price && product.original_price > product.price) {
            origEl.textContent = `$${product.original_price.toFixed(2)}`;
            origEl.style.display = '';
        } else { origEl.style.display = 'none'; }
    }
    if (saveEl) {
        if (product.original_price && product.original_price > product.price) {
            const pct = Math.round((1 - product.price / product.original_price) * 100);
            saveEl.textContent = `SAVE ${pct}%`;
            saveEl.style.display = '';
        } else { saveEl.style.display = 'none'; }
    }
    if (breadcrumbName) breadcrumbName.textContent = product.name;
    if (breadcrumbCat) breadcrumbCat.textContent = product.category_name || 'Product';
    if (typeChip) typeChip.textContent = product.category_name || 'Digital License';

    if (featuresEl && product.features && product.features.length > 0) {
        featuresEl.innerHTML = product.features.map(f => `
            <div class="feature-item">
                <span class="material-icons-outlined">${f.icon || 'star'}</span>
                <div>
                    <strong>${f.title}</strong>
                    <p>${f.desc}</p>
                </div>
            </div>
        `).join('');
    }

    document.title = `${product.name} — Mezo Store`;
}

// ==========================================
//  Load Checkout
// ==========================================
function loadCheckout(cart) {
    const checkoutItems = document.getElementById('checkout-items');
    const subtotalEl = document.getElementById('checkout-subtotal');
    const feeEl = document.getElementById('checkout-fee');
    const discountEl = document.getElementById('checkout-discount');
    const totalEl = document.getElementById('checkout-total-final');

    if (checkoutItems && cart.items.length > 0) {
        checkoutItems.innerHTML = cart.items.map(item => `
            <div class="checkout-item">
                <div class="checkout-item-icon">${item.emoji}</div>
                <div class="checkout-item-info">
                    <strong>${item.name}</strong>
                    <span>Digital License • Instant Unlock</span>
                </div>
                <span class="checkout-item-price">$${(item.price * item.qty).toFixed(2)}</span>
            </div>
        `).join('');

        const subtotal = cart.getTotal();
        const fee = Math.round(subtotal * 0.02 * 100) / 100;
        let discount = 0;
        const total = subtotal + fee - discount;

        if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
        if (feeEl) feeEl.textContent = `$${fee.toFixed(2)}`;
        if (discountEl) discountEl.textContent = `-$${discount.toFixed(2)}`;
        if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
    } else if (checkoutItems) {
        checkoutItems.innerHTML = `<p style="color: var(--on-surface-variant); padding: var(--space-lg); text-align:center;">No items in cart. <a href="index.html" style="color: var(--primary);">Browse Market</a></p>`;
    }

    // Card formatting
    const cardNumber = document.getElementById('card-number');
    if (cardNumber) {
        cardNumber.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            val = val.match(/.{1,4}/g)?.join(' ') || val;
            e.target.value = val;
        });
    }
    const cardExpiry = document.getElementById('card-expiry');
    if (cardExpiry) {
        cardExpiry.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            if (val.length > 2) val = val.slice(0, 2) + '/' + val.slice(2);
            e.target.value = val;
        });
    }

    // Payment methods
    document.querySelectorAll('.payment-option').forEach(opt => {
        opt.addEventListener('click', () => {
            document.querySelectorAll('.payment-option').forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
        });
    });

    // Promo code
    const promoBtn = document.getElementById('apply-promo-btn');
    if (promoBtn) {
        promoBtn.addEventListener('click', () => {
            const input = document.getElementById('promo-input');
            if (input && input.value.trim().toUpperCase() === 'NEON10') {
                const subtotal = cart.getTotal();
                const discount = Math.round(subtotal * 0.1 * 100) / 100;
                const fee = Math.round(subtotal * 0.02 * 100) / 100;
                const total = subtotal + fee - discount;
                if (discountEl) discountEl.textContent = `-$${discount.toFixed(2)}`;
                if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
                showToast('Promo code applied! 10% off');
            } else {
                showToast('Invalid promo code');
            }
        });
    }

    // Checkout form submit → real API
    const form = document.getElementById('checkout-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const email = document.getElementById('email')?.value;
            const name = document.getElementById('card-name')?.value;
            const promo = document.getElementById('promo-input')?.value;

            if (!email) {
                showToast('Please enter your email');
                return;
            }

            try {
                const order = await submitOrder({
                    customer_email: email,
                    customer_name: name || '',
                    items: cart.items.map(i => ({ id: i.id, qty: i.qty })),
                    payment_method: document.querySelector('.payment-option.active input')?.value || 'card',
                    promo_code: promo || ''
                });

                showToast('Purchase complete! Order: ' + order.order_number);
                cart.clear();
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 2000);
            } catch (err) {
                showToast('Order failed: ' + err.message);
            }
        });
    }
}

// ==========================================
//  Render Products Helper
// ==========================================
function renderProducts(products, container, cart) {
    if (products.length === 0) {
        container.innerHTML = `
            <div style="grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--on-surface-variant);">
                <span class="material-icons-outlined" style="font-size:48px;display:block;margin-bottom:12px;">search_off</span>
                <p>No products available yet</p>
            </div>
        `;
        return;
    }

    container.innerHTML = products.map(p => `
        <div class="product-card" data-id="${p.slug || p.id}">
            <div class="product-card-image">
                ${p.badge ? `<span class="product-card-badge">${p.badge}</span>` : ''}
                ${p.images && p.images.length > 0
                    ? `<img src="${p.images[0]}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover;">`
                    : `<span class="product-emoji">${p.emoji || '📦'}</span>`
                }
            </div>
            <div class="product-card-body">
                <div class="product-card-category">${p.category_name || p.category_slug || ''}</div>
                <div class="product-card-name">${p.name}</div>
                <div class="product-card-desc">${p.description}</div>
                <div class="product-card-footer">
                    <span class="product-card-price">$${p.price.toFixed(2)}</span>
                    <button class="product-card-action add-btn" data-product='${JSON.stringify({id:p.id,name:p.name,price:p.price,emoji:p.emoji||'📦',slug:p.slug})}' title="Add to cart">
                        <span class="material-icons-outlined">add_shopping_cart</span>
                    </button>
                </div>
            </div>
        </div>
    `).join('');

    // Add to cart
    container.querySelectorAll('.add-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const product = JSON.parse(btn.dataset.product);
            cart.add(product);
        });
    });

    // Card click → detail
    container.querySelectorAll('.product-card').forEach(card => {
        card.addEventListener('click', () => {
            window.location.href = `product.html?id=${card.dataset.id}`;
        });
    });
}
