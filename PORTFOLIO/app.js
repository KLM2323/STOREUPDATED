// ============================================================
//   STORE INVENTORY MANAGEMENT - app.js
//   Features: Add/Edit/Delete stock, Stock In/Out, Old Stock
//             view, Full Tracking Log, Dashboard, LocalStorage
// ============================================================

// ==================== DATA LAYER ====================
const STORAGE_KEYS = {
    INVENTORY: 'sim_inventory',
    TRACKING: 'sim_tracking',
};

function loadInventory() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.INVENTORY) || '[]');
}

function saveInventory(data) {
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(data));
}

function loadTracking() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.TRACKING) || '[]');
}

function saveTracking(data) {
    localStorage.setItem(STORAGE_KEYS.TRACKING, JSON.stringify(data));
}

function addTrackingEntry(itemName, sku, action, details) {
    const logs = loadTracking();
    logs.unshift({
        id: generateId(),
        timestamp: new Date().toISOString(),
        itemName,
        sku,
        action,
        details,
    });
    saveTracking(logs);
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// ==================== NAVIGATION ====================
const navLinks = document.querySelectorAll('.nav-link');
const pages = document.querySelectorAll('.page');
const pageTitle = document.getElementById('pageTitle');
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');

const PAGE_TITLES = {
    'dashboard': 'Dashboard',
    'add-stock': 'Add New Stock',
    'inventory': 'All Inventory',
    'old-stock': 'Old Stock',
    'tracking': 'Stock Tracking',
};

navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        switchPage(page);
    });
});

function switchPage(pageName) {
    // Update nav
    navLinks.forEach(l => l.classList.remove('active'));
    document.querySelector(`.nav-link[data-page="${pageName}"]`)?.classList.add('active');

    // Update page
    pages.forEach(p => p.classList.remove('active'));
    const targetPage = document.getElementById(`page-${pageName}`);
    if (targetPage) targetPage.classList.add('active');

    // Update title
    pageTitle.textContent = PAGE_TITLES[pageName] || 'Dashboard';

    // Close mobile sidebar
    sidebar.classList.remove('open');

    // Sync bottom nav
    syncBottomNav(pageName);

    // Render appropriate data
    if (pageName === 'dashboard') refreshDashboard();
    if (pageName === 'inventory') renderInventory();
    if (pageName === 'old-stock') renderOldStock();
    if (pageName === 'tracking') renderTracking();
}

// Mobile menu
menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('open');
});

// Close sidebar when clicking outside on mobile
document.addEventListener('click', (e) => {
    if (window.innerWidth <= 768 &&
        !sidebar.contains(e.target) &&
        !menuToggle.contains(e.target)) {
        sidebar.classList.remove('open');
    }
});

// ==================== DASHBOARD ====================
function refreshDashboard() {
    const inventory = loadInventory();
    const tracking = loadTracking();
    const now = new Date();

    // Stats
    document.getElementById('totalItems').textContent = inventory.length;
    document.getElementById('totalQuantity').textContent = inventory.reduce((sum, i) => sum + i.quantity, 0);

    const lowStock = inventory.filter(i => i.quantity <= i.lowStockThreshold);
    document.getElementById('lowStockCount').textContent = lowStock.length;

    const oldStock = inventory.filter(i => {
        const age = Math.floor((now - new Date(i.dateAdded)) / (1000 * 60 * 60 * 24));
        return age >= 90;
    });
    document.getElementById('oldStockCount').textContent = oldStock.length;

    // Recent Activity
    const activityEl = document.getElementById('recentActivity');
    const recentLogs = tracking.slice(0, 8);
    if (recentLogs.length === 0) {
        activityEl.innerHTML = '<p class="empty-msg">No recent activity</p>';
    } else {
        activityEl.innerHTML = recentLogs.map(log => {
            const colorMap = {
                'ADDED': 'green', 'UPDATED': 'blue', 'STOCK_IN': 'green',
                'STOCK_OUT': 'orange', 'DELETED': 'red'
            };
            const color = colorMap[log.action] || 'blue';
            return `
                <div class="activity-item">
                    <span class="activity-dot ${color}"></span>
                    <div>
                        <div class="activity-text"><strong>${log.itemName}</strong> — ${log.details}</div>
                        <div class="activity-time">${formatDateTime(log.timestamp)}</div>
                    </div>
                </div>`;
        }).join('');
    }

    // Low Stock List
    const lowStockEl = document.getElementById('lowStockList');
    if (lowStock.length === 0) {
        lowStockEl.innerHTML = '<p class="empty-msg">All items are well stocked!</p>';
    } else {
        lowStockEl.innerHTML = lowStock.map(i => `
            <div class="low-stock-item">
                <div>
                    <div class="low-stock-name">${escapeHtml(i.name)}</div>
                    <small style="color:var(--text-secondary)">${escapeHtml(i.sku)}</small>
                </div>
                <span class="low-stock-qty">${i.quantity} left</span>
            </div>
        `).join('');
    }
}

// ==================== ADD / EDIT STOCK ====================
let editingItemId = null;

function handleAddStock(e) {
    e.preventDefault();

    const name = document.getElementById('itemName').value.trim();
    const sku = document.getElementById('itemSKU').value.trim();
    const category = document.getElementById('itemCategory').value;
    const quantity = parseInt(document.getElementById('itemQuantity').value);
    const price = parseFloat(document.getElementById('itemPrice').value);
    const supplier = document.getElementById('itemSupplier').value.trim();
    const dateAdded = document.getElementById('itemDate').value;
    const lowStockThreshold = parseInt(document.getElementById('lowStockThreshold').value) || 10;
    const notes = document.getElementById('itemNotes').value.trim();

    const inventory = loadInventory();

    if (editingItemId) {
        // Update existing
        const idx = inventory.findIndex(i => i.id === editingItemId);
        if (idx === -1) {
            showToast('Item not found!', 'error');
            return;
        }
        const oldItem = { ...inventory[idx] };
        inventory[idx] = {
            ...inventory[idx],
            name, sku, category, quantity, price, supplier, dateAdded, lowStockThreshold, notes,
            lastModified: new Date().toISOString()
        };
        saveInventory(inventory);

        // Build change details
        const changes = [];
        if (oldItem.name !== name) changes.push(`Name: ${oldItem.name} → ${name}`);
        if (oldItem.quantity !== quantity) changes.push(`Qty: ${oldItem.quantity} → ${quantity}`);
        if (oldItem.price !== price) changes.push(`Price: ₹${oldItem.price} → ₹${price}`);
        if (oldItem.category !== category) changes.push(`Category changed`);
        addTrackingEntry(name, sku, 'UPDATED', changes.length > 0 ? changes.join(', ') : 'Item details updated');

        showToast('Stock updated successfully!', 'success');
        editingItemId = null;
        document.getElementById('formSubmitBtn').innerHTML = '&#10133; Add Stock';
    } else {
        // Check duplicate SKU
        if (inventory.some(i => i.sku.toLowerCase() === sku.toLowerCase())) {
            showToast('An item with this SKU already exists!', 'error');
            return;
        }

        const newItem = {
            id: generateId(),
            name, sku, category, quantity, price, supplier, dateAdded, lowStockThreshold, notes,
            createdAt: new Date().toISOString(),
            lastModified: new Date().toISOString()
        };
        inventory.push(newItem);
        saveInventory(inventory);
        addTrackingEntry(name, sku, 'ADDED', `New stock added — Qty: ${quantity}, Price: ₹${price}, Category: ${category}`);

        showToast('New stock added successfully!', 'success');
    }

    resetForm();
}

function resetForm() {
    document.getElementById('stockForm').reset();
    document.getElementById('itemDate').value = todayDate();
    editingItemId = null;
    document.getElementById('formSubmitBtn').innerHTML = '&#10133; Add Stock';
}

function editItem(id) {
    const inventory = loadInventory();
    const item = inventory.find(i => i.id === id);
    if (!item) return;

    editingItemId = id;

    document.getElementById('itemName').value = item.name;
    document.getElementById('itemSKU').value = item.sku;
    document.getElementById('itemCategory').value = item.category;
    document.getElementById('itemQuantity').value = item.quantity;
    document.getElementById('itemPrice').value = item.price;
    document.getElementById('itemSupplier').value = item.supplier || '';
    document.getElementById('itemDate').value = item.dateAdded;
    document.getElementById('lowStockThreshold').value = item.lowStockThreshold || 10;
    document.getElementById('itemNotes').value = item.notes || '';
    document.getElementById('formSubmitBtn').innerHTML = '&#9999;&#65039; Update Stock';

    switchPage('add-stock');
}

function deleteItem(id) {
    if (!confirm('Are you sure you want to delete this item?')) return;

    const inventory = loadInventory();
    const item = inventory.find(i => i.id === id);
    if (!item) return;

    const updated = inventory.filter(i => i.id !== id);
    saveInventory(updated);
    addTrackingEntry(item.name, item.sku, 'DELETED', `Removed from inventory — Last Qty: ${item.quantity}`);

    showToast('Item deleted!', 'info');
    renderInventory();
    renderOldStock();
    refreshDashboard();
}

// ==================== INVENTORY TABLE ====================
function renderInventory() {
    const inventory = loadInventory();
    const search = (document.getElementById('searchInventory')?.value || '').toLowerCase();
    const category = document.getElementById('filterCategory')?.value || '';
    const sortBy = document.getElementById('sortBy')?.value || 'date-desc';

    let filtered = inventory.filter(item => {
        const matchSearch = !search ||
            item.name.toLowerCase().includes(search) ||
            item.sku.toLowerCase().includes(search) ||
            (item.supplier && item.supplier.toLowerCase().includes(search));
        const matchCategory = !category || item.category === category;
        return matchSearch && matchCategory;
    });

    // Sort
    filtered.sort((a, b) => {
        switch (sortBy) {
            case 'date-desc': return new Date(b.dateAdded) - new Date(a.dateAdded);
            case 'date-asc': return new Date(a.dateAdded) - new Date(b.dateAdded);
            case 'name-asc': return a.name.localeCompare(b.name);
            case 'name-desc': return b.name.localeCompare(a.name);
            case 'qty-asc': return a.quantity - b.quantity;
            case 'qty-desc': return b.quantity - a.quantity;
            default: return 0;
        }
    });

    const tbody = document.getElementById('inventoryBody');
    const emptyMsg = document.getElementById('emptyInventory');

    if (filtered.length === 0) {
        tbody.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }

    emptyMsg.style.display = 'none';
    tbody.innerHTML = filtered.map((item, idx) => {
        const status = getStockStatus(item);
        return `<tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(item.name)}</strong></td>
            <td>${escapeHtml(item.sku)}</td>
            <td>${escapeHtml(item.category)}</td>
            <td>${item.quantity}</td>
            <td>₹${item.price.toFixed(2)}</td>
            <td>${escapeHtml(item.supplier || '—')}</td>
            <td>${formatDate(item.dateAdded)}</td>
            <td>${status}</td>
            <td class="actions-cell">
                <button class="btn btn-sm btn-info" onclick="openAdjustModal('${item.id}')" title="Stock In/Out">&#128260;</button>
                <button class="btn btn-sm btn-warning" onclick="editItem('${item.id}')" title="Edit">&#9999;&#65039;</button>
                <button class="btn btn-sm btn-danger" onclick="deleteItem('${item.id}')" title="Delete">&#128465;</button>
            </td>
        </tr>`;
    }).join('');
}

function getStockStatus(item) {
    if (item.quantity === 0) return '<span class="badge badge-danger">Out of Stock</span>';
    if (item.quantity <= item.lowStockThreshold) return '<span class="badge badge-warning">Low Stock</span>';
    return '<span class="badge badge-success">In Stock</span>';
}

// ==================== OLD STOCK ====================
function renderOldStock() {
    const inventory = loadInventory();
    const now = new Date();

    const oldItems = inventory
        .map(item => {
            const age = Math.floor((now - new Date(item.dateAdded)) / (1000 * 60 * 60 * 24));
            return { ...item, age };
        })
        .filter(item => item.age >= 90)
        .sort((a, b) => b.age - a.age);

    const tbody = document.getElementById('oldStockBody');
    const emptyMsg = document.getElementById('emptyOldStock');

    if (oldItems.length === 0) {
        tbody.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }

    emptyMsg.style.display = 'none';
    tbody.innerHTML = oldItems.map((item, idx) => `
        <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(item.name)}</strong></td>
            <td>${escapeHtml(item.sku)}</td>
            <td>${escapeHtml(item.category)}</td>
            <td>${item.quantity}</td>
            <td>₹${item.price.toFixed(2)}</td>
            <td>${formatDate(item.dateAdded)}</td>
            <td><span class="badge badge-danger">${item.age} days</span></td>
            <td class="actions-cell">
                <button class="btn btn-sm btn-info" onclick="openAdjustModal('${item.id}')" title="Stock In/Out">&#128260;</button>
                <button class="btn btn-sm btn-warning" onclick="editItem('${item.id}')" title="Edit">&#9999;&#65039;</button>
            </td>
        </tr>
    `).join('');
}

// ==================== TRACKING LOG ====================
function renderTracking() {
    const logs = loadTracking();
    const search = (document.getElementById('searchTracking')?.value || '').toLowerCase();
    const actionFilter = document.getElementById('filterAction')?.value || '';

    let filtered = logs.filter(log => {
        const matchSearch = !search ||
            log.itemName.toLowerCase().includes(search) ||
            log.sku.toLowerCase().includes(search) ||
            log.details.toLowerCase().includes(search);
        const matchAction = !actionFilter || log.action === actionFilter;
        return matchSearch && matchAction;
    });

    const tbody = document.getElementById('trackingBody');
    const emptyMsg = document.getElementById('emptyTracking');

    if (filtered.length === 0) {
        tbody.innerHTML = '';
        emptyMsg.style.display = 'block';
        return;
    }

    emptyMsg.style.display = 'none';
    tbody.innerHTML = filtered.map((log, idx) => {
        const actionBadge = getActionBadge(log.action);
        return `<tr>
            <td>${idx + 1}</td>
            <td>${formatDateTime(log.timestamp)}</td>
            <td><strong>${escapeHtml(log.itemName)}</strong></td>
            <td>${escapeHtml(log.sku)}</td>
            <td>${actionBadge}</td>
            <td>${escapeHtml(log.details)}</td>
        </tr>`;
    }).join('');
}

function getActionBadge(action) {
    const map = {
        'ADDED': '<span class="badge badge-success">Added</span>',
        'UPDATED': '<span class="badge badge-info">Updated</span>',
        'STOCK_IN': '<span class="badge badge-success">Stock In</span>',
        'STOCK_OUT': '<span class="badge badge-warning">Stock Out</span>',
        'DELETED': '<span class="badge badge-danger">Deleted</span>',
    };
    return map[action] || `<span class="badge badge-info">${action}</span>`;
}

// ==================== STOCK ADJUST MODAL ====================
let adjustingItemId = null;

function openAdjustModal(id) {
    const inventory = loadInventory();
    const item = inventory.find(i => i.id === id);
    if (!item) return;

    adjustingItemId = id;
    document.getElementById('modalTitle').textContent = 'Adjust Stock — ' + item.name;
    document.getElementById('modalItemInfo').innerHTML =
        `<strong>${escapeHtml(item.name)}</strong> (${escapeHtml(item.sku)})<br>
         Current Quantity: <strong>${item.quantity}</strong>`;
    document.getElementById('adjustType').value = 'in';
    document.getElementById('adjustQty').value = '';
    document.getElementById('adjustReason').value = '';
    document.getElementById('stockModal').classList.add('show');
}

function closeModal() {
    document.getElementById('stockModal').classList.remove('show');
    adjustingItemId = null;
}

function confirmAdjustStock() {
    if (!adjustingItemId) return;

    const type = document.getElementById('adjustType').value;
    const qty = parseInt(document.getElementById('adjustQty').value);
    const reason = document.getElementById('adjustReason').value.trim() || 'No reason provided';

    if (!qty || qty <= 0) {
        showToast('Please enter a valid quantity!', 'error');
        return;
    }

    const inventory = loadInventory();
    const idx = inventory.findIndex(i => i.id === adjustingItemId);
    if (idx === -1) return;

    const item = inventory[idx];

    if (type === 'out' && qty > item.quantity) {
        showToast(`Cannot remove ${qty} items. Only ${item.quantity} in stock!`, 'error');
        return;
    }

    const oldQty = item.quantity;
    if (type === 'in') {
        item.quantity += qty;
    } else {
        item.quantity -= qty;
    }
    item.lastModified = new Date().toISOString();
    inventory[idx] = item;
    saveInventory(inventory);

    const actionType = type === 'in' ? 'STOCK_IN' : 'STOCK_OUT';
    const actionLabel = type === 'in' ? 'Stock In' : 'Stock Out';
    addTrackingEntry(
        item.name,
        item.sku,
        actionType,
        `${actionLabel}: ${qty} units (${oldQty} → ${item.quantity}) — ${reason}`
    );

    showToast(`${actionLabel}: ${qty} units for ${item.name}`, 'success');
    closeModal();
    renderInventory();
    renderOldStock();
    refreshDashboard();
}

// ==================== CLEAR ALL DATA ====================
function confirmClearAll() {
    if (!confirm('⚠️ This will permanently delete ALL inventory and tracking data. Are you sure?')) return;
    if (!confirm('This action CANNOT be undone. Proceed?')) return;

    localStorage.removeItem(STORAGE_KEYS.INVENTORY);
    localStorage.removeItem(STORAGE_KEYS.TRACKING);

    showToast('All data cleared!', 'info');
    refreshDashboard();
    renderInventory();
    renderOldStock();
    renderTracking();
}

// ==================== UTILITIES ====================
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast ' + type + ' show';

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function todayDate() {
    const d = new Date();
    return d.toISOString().split('T')[0];
}

function updateCurrentDate() {
    const d = new Date();
    document.getElementById('currentDate').textContent = d.toLocaleDateString('en-IN', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    });
}

// ==================== PWA: SERVICE WORKER ====================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('[PWA] Service Worker registered:', reg.scope))
            .catch(err => console.warn('[PWA] SW registration failed:', err));
    });
}

// ==================== PWA: INSTALL PROMPT ====================
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    // Show install banner
    const banner = document.getElementById('installBanner');
    if (banner) banner.classList.add('show');
});

function dismissInstall() {
    document.getElementById('installBanner')?.classList.remove('show');
}

document.getElementById('installBtn')?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log('[PWA] Install outcome:', outcome);
    deferredPrompt = null;
    document.getElementById('installBanner')?.classList.remove('show');
});

window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    document.getElementById('installBanner')?.classList.remove('show');
    showToast('App installed successfully! \u{1F389}', 'success');
});

// ==================== MOBILE BOTTOM NAV ====================
const bottomNavItems = document.querySelectorAll('.bottom-nav-item');
bottomNavItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        switchPage(page);
        // Update bottom nav active state
        bottomNavItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');
    });
});

// Sync bottom nav when sidebar nav is used
function syncBottomNav(pageName) {
    bottomNavItems.forEach(i => {
        i.classList.toggle('active', i.dataset.page === pageName);
    });
}

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    updateCurrentDate();
    document.getElementById('itemDate').value = todayDate();
    refreshDashboard();

    // Handle deep link from PWA shortcuts
    const hash = window.location.hash.replace('#', '');
    if (hash && PAGE_TITLES[hash]) {
        switchPage(hash);
    }

    // Detect standalone mode
    if (window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true) {
        document.body.classList.add('pwa-standalone');
    }
});
