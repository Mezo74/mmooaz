/* =========================================
   Mezo Store Admin Dashboard — Logic
   ========================================= */

const API = '';
let TOKEN = localStorage.getItem('nn_admin_token') || '';
let ADMIN = JSON.parse(localStorage.getItem('nn_admin_user') || 'null');
let CATEGORIES_CACHE = [];

// ==========================================
//  API Helper
// ==========================================
async function api(endpoint, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;

    const res = await fetch(API + endpoint, { ...options, headers: { ...headers, ...options.headers } });
    const data = await res.json();
    if (!res.ok) {
        if (res.status === 401) { logout(); throw new Error('Session expired'); }
        throw new Error(data.error || 'Request failed');
    }
    return data;
}

async function apiUpload(endpoint, formData) {
    const headers = {};
    if (TOKEN) headers['Authorization'] = `Bearer ${TOKEN}`;
    const res = await fetch(API + endpoint, { method: 'POST', headers, body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data;
}

// ==========================================
//  Toast
// ==========================================
function showToast(msg) {
    const t = document.getElementById('toast');
    t.innerHTML = `<span class="material-icons-outlined" style="color:var(--primary);font-size:18px;">check_circle</span>${msg}`;
    t.classList.add('show');
    clearTimeout(window._tt);
    window._tt = setTimeout(() => t.classList.remove('show'), 2500);
}

function showError(msg) {
    const t = document.getElementById('toast');
    t.innerHTML = `<span class="material-icons-outlined" style="color:var(--error);font-size:18px;">error</span>${msg}`;
    t.classList.add('show');
    clearTimeout(window._tt);
    window._tt = setTimeout(() => t.classList.remove('show'), 3000);
}

// ==========================================
//  Modal
// ==========================================
function openModal(title, bodyHtml) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHtml;
    document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
    document.getElementById('modal-overlay').classList.remove('open');
}

// ==========================================
//  Auth
// ==========================================
function isLoggedIn() { return !!TOKEN && !!ADMIN; }

function logout() {
    TOKEN = '';
    ADMIN = null;
    localStorage.removeItem('nn_admin_token');
    localStorage.removeItem('nn_admin_user');
    document.getElementById('login-wrapper').style.display = '';
    document.getElementById('dashboard-wrapper').style.display = 'none';
    document.body.classList.add('login-page');
}

function showDashboard() {
    document.getElementById('login-wrapper').style.display = 'none';
    document.getElementById('dashboard-wrapper').style.display = 'flex';
    document.body.classList.remove('login-page');
    document.getElementById('admin-name').textContent = ADMIN.username;
    document.getElementById('admin-avatar').textContent = ADMIN.username.charAt(0).toUpperCase();

    // Hide admin management for staff
    if (ADMIN.role !== 'owner') {
        document.getElementById('admin-management-card').style.display = 'none';
    }

    loadOverview();
}

// ==========================================
//  Navigation
// ==========================================
function navigateTo(page) {
    document.querySelectorAll('.sidebar-link[data-page]').forEach(l => l.classList.remove('active'));
    const link = document.querySelector(`.sidebar-link[data-page="${page}"]`);
    if (link) link.classList.add('active');

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const pageEl = document.getElementById('page-' + page);
    if (pageEl) pageEl.classList.add('active');

    const titles = { overview: 'Overview', products: 'Products', categories: 'Categories', orders: 'Orders', settings: 'Settings' };
    document.getElementById('page-title').textContent = titles[page] || page;

    // Load page data
    if (page === 'overview') loadOverview();
    else if (page === 'products') loadProducts();
    else if (page === 'categories') loadCategories();
    else if (page === 'orders') loadOrders();
    else if (page === 'settings') loadSettings();

    // Close sidebar on mobile
    document.getElementById('sidebar').classList.remove('open');
}

// ==========================================
//  Overview Page
// ==========================================
async function loadOverview() {
    try {
        const { overview } = await api('/api/admin/analytics/overview');
        document.getElementById('stat-revenue').textContent = '$' + (overview.total_revenue || 0).toFixed(2);
        document.getElementById('stat-orders').textContent = overview.total_orders || 0;
        document.getElementById('stat-products').textContent = overview.total_products || 0;
        document.getElementById('stat-pending').textContent = overview.pending_deliveries || 0;

        // Recent orders
        const { orders } = await api('/api/orders/admin?status=&delivery_status=');
        const recentEl = document.getElementById('recent-orders');
        if (orders.length === 0) {
            recentEl.innerHTML = '<div class="empty-state"><span class="material-icons-outlined">inbox</span><p>No orders yet</p></div>';
        } else {
            recentEl.innerHTML = orders.slice(0, 5).map(o => `
                <div class="recent-order-item">
                    <div class="recent-order-info">
                        <strong>${o.order_number}</strong>
                        <span>${o.customer_email} • ${new Date(o.created_at).toLocaleDateString()}</span>
                    </div>
                    <span class="recent-order-amount">$${o.total.toFixed(2)}</span>
                </div>
            `).join('');
        }

        // Bestsellers
        const { bestsellers } = await api('/api/admin/analytics/bestsellers');
        const bestEl = document.getElementById('bestsellers-list');
        if (bestsellers.length === 0) {
            bestEl.innerHTML = '<div class="empty-state"><span class="material-icons-outlined">trending_up</span><p>No sales data</p></div>';
        } else {
            bestEl.innerHTML = bestsellers.slice(0, 5).map((b, i) => `
                <div class="bestseller-item">
                    <span class="bestseller-rank">${i + 1}</span>
                    <span style="font-size:1.3rem;">${b.emoji}</span>
                    <div class="bestseller-info">
                        <strong>${b.name}</strong>
                        <span>${b.total_qty} sold</span>
                    </div>
                    <span class="bestseller-revenue">$${b.total_revenue.toFixed(2)}</span>
                </div>
            `).join('');
        }
    } catch (err) {
        console.error(err);
    }
}

// ==========================================
//  Products Page
// ==========================================
async function loadProducts() {
    try {
        // Load categories for dropdown
        const catRes = await api('/api/categories/admin');
        CATEGORIES_CACHE = catRes.categories || [];

        const { products } = await api('/api/products/admin/all');
        const tbody = document.getElementById('products-tbody');

        if (products.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">No products yet. Add your first product!</td></tr>';
            return;
        }

        tbody.innerHTML = products.map(p => `
            <tr>
                <td>
                    <div class="product-cell">
                        <span class="product-cell-emoji">${p.emoji || '📦'}</span>
                        <div>
                            <div class="product-cell-name">${p.name}</div>
                            <div class="product-cell-slug">${p.slug}</div>
                        </div>
                    </div>
                </td>
                <td>${p.category_name || '—'}</td>
                <td><strong>$${p.price.toFixed(2)}</strong></td>
                <td><span class="badge ${p.delivery_type === 'instant' ? 'badge-success' : 'badge-warning'}">${p.delivery_type}</span></td>
                <td><span class="badge ${p.active ? 'badge-success' : 'badge-error'}">${p.active ? 'Active' : 'Inactive'}</span></td>
                <td>
                    <div class="action-btns">
                        <button class="action-btn" onclick="editProduct('${p.id}')" title="Edit"><span class="material-icons-outlined">edit</span></button>
                        <button class="action-btn danger" onclick="deleteProduct('${p.id}', '${p.name.replace(/'/g, "\\'")}')" title="Delete"><span class="material-icons-outlined">delete</span></button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showError(err.message);
    }
}

function openProductForm(product = null) {
    const isEdit = !!product;
    const catOptions = CATEGORIES_CACHE.map(c =>
        `<option value="${c.id}" ${product && product.category_id === c.id ? 'selected' : ''}>${c.name}</option>`
    ).join('');

    const features = product ? (Array.isArray(product.features) ? product.features : JSON.parse(product.features || '[]')) : [];
    const deliveryData = product ? (typeof product.delivery_data === 'object' ? product.delivery_data : JSON.parse(product.delivery_data || '{}')) : {};

    openModal(isEdit ? 'Edit Product' : 'Add Product', `
        <form id="product-form">
            <div class="form-row">
                <div class="form-group">
                    <label>Product Name *</label>
                    <input type="text" class="form-input" id="pf-name" value="${product ? product.name : ''}" required>
                </div>
                <div class="form-group">
                    <label>Emoji Icon</label>
                    <input type="text" class="form-input" id="pf-emoji" value="${product ? product.emoji : '📦'}" maxlength="4">
                </div>
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea class="form-input form-textarea" id="pf-desc">${product ? product.description : ''}</textarea>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Price ($) *</label>
                    <input type="number" step="0.01" class="form-input" id="pf-price" value="${product ? product.price : ''}" required>
                </div>
                <div class="form-group">
                    <label>Original Price ($)</label>
                    <input type="number" step="0.01" class="form-input" id="pf-original" value="${product ? product.original_price : ''}">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Category</label>
                    <select class="form-select" id="pf-category">
                        <option value="">No Category</option>
                        ${catOptions}
                    </select>
                </div>
                <div class="form-group">
                    <label>Badge Text</label>
                    <input type="text" class="form-input" id="pf-badge" value="${product ? product.badge : ''}" placeholder="NEW, HOT, -50%">
                </div>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Delivery Type</label>
                    <select class="form-select" id="pf-delivery-type">
                        <option value="instant" ${product && product.delivery_type === 'instant' ? 'selected' : ''}>Instant</option>
                        <option value="manual" ${product && product.delivery_type === 'manual' ? 'selected' : ''}>Manual</option>
                    </select>
                </div>
                <div class="form-group">
                    <label style="display:flex;align-items:center;gap:8px">
                        <input type="checkbox" id="pf-active" ${!product || product.active ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--primary);">
                        Active
                    </label>
                </div>
            </div>
            <div class="form-group">
                <label>Delivery Data (codes, links, files — one per line)</label>
                <textarea class="form-input form-textarea" id="pf-delivery-data" placeholder="Enter activation codes or download links, one per line">${deliveryData.codes ? deliveryData.codes.join('\n') : (deliveryData.link || '')}</textarea>
            </div>
            <div class="form-group">
                <label>Features (JSON array — optional)</label>
                <textarea class="form-input form-textarea" id="pf-features" placeholder='[{"icon":"bolt","title":"Feature","desc":"Description"}]'>${features.length ? JSON.stringify(features, null, 2) : ''}</textarea>
            </div>
            ${isEdit ? `
            <div class="form-group">
                <label>Upload Images</label>
                <input type="file" id="pf-images" multiple accept="image/*" style="color:var(--on-surface-variant);font-size:0.85rem;">
            </div>
            ` : ''}
            <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Update Product' : 'Create Product'}</button>
        </form>
    `);

    document.getElementById('product-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveProduct(isEdit ? product.id : null);
    });
}

async function saveProduct(id) {
    try {
        const deliveryRaw = document.getElementById('pf-delivery-data').value.trim();
        const deliveryLines = deliveryRaw.split('\n').filter(l => l.trim());
        const deliveryData = deliveryLines.length > 0
            ? (deliveryLines[0].startsWith('http') ? { link: deliveryLines[0], codes: deliveryLines } : { codes: deliveryLines })
            : {};

        let features = [];
        const featuresRaw = document.getElementById('pf-features').value.trim();
        if (featuresRaw) {
            try { features = JSON.parse(featuresRaw); } catch (e) { showError('Invalid features JSON'); return; }
        }

        const body = {
            name: document.getElementById('pf-name').value,
            description: document.getElementById('pf-desc').value,
            price: parseFloat(document.getElementById('pf-price').value) || 0,
            original_price: parseFloat(document.getElementById('pf-original').value) || 0,
            category_id: document.getElementById('pf-category').value || null,
            badge: document.getElementById('pf-badge').value,
            emoji: document.getElementById('pf-emoji').value || '📦',
            delivery_type: document.getElementById('pf-delivery-type').value,
            delivery_data: deliveryData,
            active: document.getElementById('pf-active').checked,
            features
        };

        if (id) {
            await api(`/api/products/admin/${id}`, { method: 'PUT', body: JSON.stringify(body) });

            // Upload images if provided
            const imagesInput = document.getElementById('pf-images');
            if (imagesInput && imagesInput.files.length > 0) {
                const formData = new FormData();
                for (const f of imagesInput.files) formData.append('images', f);
                await apiUpload(`/api/products/admin/${id}/images`, formData);
            }
            showToast('Product updated');
        } else {
            await api('/api/products/admin', { method: 'POST', body: JSON.stringify(body) });
            showToast('Product created');
        }

        closeModal();
        loadProducts();
    } catch (err) {
        showError(err.message);
    }
}

async function editProduct(id) {
    try {
        const { products } = await api('/api/products/admin/all');
        const product = products.find(p => p.id === id);
        if (product) openProductForm(product);
    } catch (err) {
        showError(err.message);
    }
}

async function deleteProduct(id, name) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
        await api(`/api/products/admin/${id}`, { method: 'DELETE' });
        showToast('Product deleted');
        loadProducts();
    } catch (err) {
        showError(err.message);
    }
}

// ==========================================
//  Categories Page
// ==========================================
async function loadCategories() {
    try {
        const { categories } = await api('/api/categories/admin');
        CATEGORIES_CACHE = categories;
        const tbody = document.getElementById('categories-tbody');

        if (categories.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No categories yet. Add your first category!</td></tr>';
            return;
        }

        // Count products per category
        const { products } = await api('/api/products/admin/all');
        const countMap = {};
        products.forEach(p => { if (p.category_id) countMap[p.category_id] = (countMap[p.category_id] || 0) + 1; });

        tbody.innerHTML = categories.map(c => `
            <tr>
                <td><span class="material-icons-outlined">${c.icon || 'category'}</span></td>
                <td><strong>${c.name}</strong></td>
                <td>${countMap[c.id] || 0} products</td>
                <td><span class="badge ${c.active ? 'badge-success' : 'badge-error'}">${c.active ? 'Active' : 'Inactive'}</span></td>
                <td>
                    <div class="action-btns">
                        <button class="action-btn" onclick="editCategory('${c.id}')" title="Edit"><span class="material-icons-outlined">edit</span></button>
                        <button class="action-btn danger" onclick="deleteCategory('${c.id}', '${c.name.replace(/'/g, "\\'")}')" title="Delete"><span class="material-icons-outlined">delete</span></button>
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showError(err.message);
    }
}

function openCategoryForm(category = null) {
    const isEdit = !!category;
    openModal(isEdit ? 'Edit Category' : 'Add Category', `
        <form id="category-form">
            <div class="form-group">
                <label>Category Name *</label>
                <input type="text" class="form-input" id="cf-name" value="${category ? category.name : ''}" required>
            </div>
            <div class="form-group">
                <label>Description</label>
                <textarea class="form-input form-textarea" id="cf-desc">${category ? category.description : ''}</textarea>
            </div>
            <div class="form-row">
                <div class="form-group">
                    <label>Material Icon Name</label>
                    <input type="text" class="form-input" id="cf-icon" value="${category ? category.icon : 'category'}" placeholder="category">
                </div>
                <div class="form-group">
                    <label>Sort Order</label>
                    <input type="number" class="form-input" id="cf-sort" value="${category ? category.sort_order : 0}">
                </div>
            </div>
            <div class="form-group">
                <label style="display:flex;align-items:center;gap:8px">
                    <input type="checkbox" id="cf-active" ${!category || category.active ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--primary);">
                    Active
                </label>
            </div>
            <button type="submit" class="btn btn-primary btn-block">${isEdit ? 'Update Category' : 'Create Category'}</button>
        </form>
    `);

    document.getElementById('category-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = {
            name: document.getElementById('cf-name').value,
            description: document.getElementById('cf-desc').value,
            icon: document.getElementById('cf-icon').value || 'category',
            sort_order: parseInt(document.getElementById('cf-sort').value) || 0,
            active: document.getElementById('cf-active').checked
        };
        try {
            if (isEdit) {
                await api(`/api/categories/admin/${category.id}`, { method: 'PUT', body: JSON.stringify(body) });
                showToast('Category updated');
            } else {
                await api('/api/categories/admin', { method: 'POST', body: JSON.stringify(body) });
                showToast('Category created');
            }
            closeModal();
            loadCategories();
        } catch (err) { showError(err.message); }
    });
}

async function editCategory(id) {
    const cat = CATEGORIES_CACHE.find(c => c.id === id);
    if (cat) openCategoryForm(cat);
}

async function deleteCategory(id, name) {
    if (!confirm(`Delete "${name}"? Products in this category will become uncategorized.`)) return;
    try {
        await api(`/api/categories/admin/${id}`, { method: 'DELETE' });
        showToast('Category deleted');
        loadCategories();
    } catch (err) { showError(err.message); }
}

// ==========================================
//  Orders Page
// ==========================================
async function loadOrders() {
    try {
        const status = document.getElementById('order-status-filter').value;
        const delivery = document.getElementById('order-delivery-filter').value;
        let url = '/api/orders/admin?';
        if (status) url += `status=${status}&`;
        if (delivery) url += `delivery_status=${delivery}&`;

        const { orders } = await api(url);
        const tbody = document.getElementById('orders-tbody');

        if (orders.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">No orders found</td></tr>';
            return;
        }

        tbody.innerHTML = orders.map(o => `
            <tr>
                <td><strong>${o.order_number}</strong></td>
                <td>
                    <div>${o.customer_name || '—'}</div>
                    <div style="font-size:0.72rem;color:var(--on-surface-variant);">${o.customer_email}</div>
                </td>
                <td><strong>$${o.total.toFixed(2)}</strong></td>
                <td><span class="badge ${o.status === 'completed' ? 'badge-success' : o.status === 'cancelled' ? 'badge-error' : 'badge-warning'}">${o.status}</span></td>
                <td><span class="badge ${o.delivery_status === 'delivered' ? 'badge-success' : 'badge-warning'}">${o.delivery_status}</span></td>
                <td style="font-size:0.78rem;color:var(--on-surface-variant);">${new Date(o.created_at).toLocaleString()}</td>
                <td>
                    <div class="action-btns">
                        <button class="action-btn" onclick="viewOrder('${o.id}')" title="View"><span class="material-icons-outlined">visibility</span></button>
                        ${o.delivery_status !== 'delivered' ? `<button class="action-btn" onclick="deliverOrder('${o.id}')" title="Deliver"><span class="material-icons-outlined">send</span></button>` : ''}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        showError(err.message);
    }
}

async function viewOrder(id) {
    try {
        const { order } = await api(`/api/orders/admin/${id}`);
        const items = order.items || [];
        const dd = order.delivery_data || {};

        openModal(`Order ${order.order_number}`, `
            <div style="margin-bottom:16px;">
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Customer</span>
                    <strong>${order.customer_name || order.customer_email}</strong>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Email</span>
                    <span>${order.customer_email}</span>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Status</span>
                    <span class="badge ${order.status === 'completed' ? 'badge-success' : 'badge-warning'}">${order.status}</span>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Delivery</span>
                    <span class="badge ${order.delivery_status === 'delivered' ? 'badge-success' : 'badge-warning'}">${order.delivery_status}</span>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Total</span>
                    <strong style="color:var(--primary);">$${order.total.toFixed(2)}</strong>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span style="color:var(--on-surface-variant);">Date</span>
                    <span>${new Date(order.created_at).toLocaleString()}</span>
                </div>
            </div>
            <h4 style="margin-bottom:8px;">Items</h4>
            ${items.map(it => `
                <div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid rgba(72,71,77,0.08);">
                    <span style="font-size:1.3rem;">${it.emoji || '📦'}</span>
                    <div style="flex:1;">
                        <strong style="font-size:0.85rem;">${it.name}</strong>
                        <div style="font-size:0.72rem;color:var(--on-surface-variant);">Qty: ${it.qty}</div>
                    </div>
                    <span style="font-weight:700;color:var(--primary);">$${(it.price * it.qty).toFixed(2)}</span>
                </div>
            `).join('')}
            ${Object.keys(dd).length > 0 ? `
                <h4 style="margin:16px 0 8px;">Delivery Data</h4>
                <pre style="background:var(--surface-container-lowest);padding:12px;border-radius:8px;font-size:0.78rem;overflow-x:auto;color:var(--on-surface-variant);">${JSON.stringify(dd, null, 2)}</pre>
            ` : ''}
            <div style="display:flex;gap:8px;margin-top:16px;">
                <select id="order-status-change" class="form-select" style="flex:1;">
                    <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                    <option value="completed" ${order.status === 'completed' ? 'selected' : ''}>Completed</option>
                    <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                </select>
                <button class="btn btn-primary" onclick="updateOrderStatus('${order.id}')">Update</button>
            </div>
        `);
    } catch (err) { showError(err.message); }
}

async function updateOrderStatus(id) {
    try {
        const status = document.getElementById('order-status-change').value;
        await api(`/api/orders/admin/${id}/status`, { method: 'PUT', body: JSON.stringify({ status }) });
        showToast('Order status updated');
        closeModal();
        loadOrders();
    } catch (err) { showError(err.message); }
}

async function deliverOrder(id) {
    openModal('Deliver Order', `
        <form id="deliver-form">
            <div class="form-group">
                <label>Delivery Data (codes, links, or info)</label>
                <textarea class="form-input form-textarea" id="deliver-data" placeholder="Enter activation codes or download links..."></textarea>
            </div>
            <button type="submit" class="btn btn-success btn-block">
                <span class="material-icons-outlined">send</span> Mark as Delivered
            </button>
        </form>
    `);

    document.getElementById('deliver-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const raw = document.getElementById('deliver-data').value.trim();
            const lines = raw.split('\n').filter(l => l.trim());
            const delivery_data = lines.length ? { codes: lines } : {};
            await api(`/api/orders/admin/${id}/deliver`, { method: 'PUT', body: JSON.stringify({ delivery_data }) });
            showToast('Order marked as delivered');
            closeModal();
            loadOrders();
        } catch (err) { showError(err.message); }
    });
}

// ==========================================
//  Settings Page
// ==========================================
async function loadSettings() {
    if (ADMIN.role === 'owner') {
        try {
            const { admins } = await api('/api/admin/admins');
            const list = document.getElementById('admins-list');
            list.innerHTML = admins.map(a => `
                <div class="admin-item">
                    <div style="width:36px;height:36px;border-radius:50%;background:var(--gradient-primary);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.85rem;color:#000;">${a.username.charAt(0).toUpperCase()}</div>
                    <div class="admin-item-info">
                        <strong>${a.username}</strong>
                        <span class="badge ${a.role === 'owner' ? 'badge-primary' : 'badge-secondary'}">${a.role}</span>
                    </div>
                    ${a.id !== ADMIN.id ? `<button class="btn btn-sm btn-danger" onclick="deleteAdmin('${a.id}', '${a.username}')">Remove</button>` : ''}
                </div>
            `).join('');
        } catch (err) { console.error(err); }
    }
}

async function deleteAdmin(id, username) {
    if (!confirm(`Remove admin "${username}"?`)) return;
    try {
        await api(`/api/admin/admins/${id}`, { method: 'DELETE' });
        showToast('Admin removed');
        loadSettings();
    } catch (err) { showError(err.message); }
}

function openAddAdminForm() {
    openModal('Add Admin', `
        <form id="add-admin-form">
            <div class="form-group">
                <label>Username</label>
                <input type="text" class="form-input" id="aa-username" required>
            </div>
            <div class="form-group">
                <label>Password</label>
                <input type="password" class="form-input" id="aa-password" required>
            </div>
            <div class="form-group">
                <label>Role</label>
                <select class="form-select" id="aa-role">
                    <option value="staff">Staff</option>
                    <option value="owner">Owner</option>
                </select>
            </div>
            <button type="submit" class="btn btn-primary btn-block">Create Admin</button>
        </form>
    `);

    document.getElementById('add-admin-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await api('/api/admin/admins', {
                method: 'POST',
                body: JSON.stringify({
                    username: document.getElementById('aa-username').value,
                    password: document.getElementById('aa-password').value,
                    role: document.getElementById('aa-role').value
                })
            });
            showToast('Admin created');
            closeModal();
            loadSettings();
        } catch (err) { showError(err.message); }
    });
}

// ==========================================
//  Init
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    // Login form
    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById('login-error');
        errorEl.textContent = '';

        try {
            const data = await api('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({
                    username: document.getElementById('login-username').value,
                    password: document.getElementById('login-password').value
                })
            });
            TOKEN = data.token;
            ADMIN = data.admin;
            localStorage.setItem('nn_admin_token', TOKEN);
            localStorage.setItem('nn_admin_user', JSON.stringify(ADMIN));
            showDashboard();
        } catch (err) {
            errorEl.textContent = err.message || 'Invalid credentials';
        }
    });

    // Check existing session
    if (isLoggedIn()) {
        showDashboard();
    }

    // Sidebar navigation
    document.querySelectorAll('.sidebar-link[data-page]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            navigateTo(link.dataset.page);
        });
    });

    // Logout
    document.getElementById('logout-btn').addEventListener('click', (e) => {
        e.preventDefault();
        logout();
    });

    // Menu toggle (mobile)
    document.getElementById('menu-toggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });

    // Modal close
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal-overlay').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) closeModal();
    });

    // Add buttons
    document.getElementById('add-product-btn').addEventListener('click', () => openProductForm());
    document.getElementById('add-category-btn').addEventListener('click', () => openCategoryForm());
    document.getElementById('add-admin-btn')?.addEventListener('click', () => openAddAdminForm());

    // Order filters
    document.getElementById('order-status-filter').addEventListener('change', loadOrders);
    document.getElementById('order-delivery-filter').addEventListener('change', loadOrders);

    // Password form
    document.getElementById('password-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            await api('/api/auth/password', {
                method: 'PUT',
                body: JSON.stringify({
                    current_password: document.getElementById('current-password').value,
                    new_password: document.getElementById('new-password').value
                })
            });
            showToast('Password updated');
            document.getElementById('current-password').value = '';
            document.getElementById('new-password').value = '';
        } catch (err) { showError(err.message); }
    });
});
