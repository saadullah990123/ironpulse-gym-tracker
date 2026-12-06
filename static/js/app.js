/**
 * IronPulse Gym Management System - Core Client Utilities
 * Handles CSRF-safe fetch(), Light/Dark theme persistence, Toasts, Modals, and Lazy Chart.js loading.
 */

window.GymApp = (() => {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  const currency = document.querySelector('meta[name="currency-symbol"]')?.getAttribute('content') || 'Rs';
  let chartJsPromise = null;

  // Theme management
  function initTheme() {
    const saved = localStorage.getItem('gym_theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    updateThemeIcon(saved);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('gym_theme', next);
    updateThemeIcon(next);
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
  }

  function updateThemeIcon(theme) {
    const label = document.getElementById('themeToggleLabel');
    if (label) {
      label.textContent = theme === 'dark' ? 'Light' : 'Dark';
    }
  }

  // Mobile sidebar drawer
  function toggleSidebar(forceOpen) {
    const sidebar = document.getElementById('appSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (!sidebar || !overlay) return;
    const isOpen = typeof forceOpen === 'boolean' ? forceOpen : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', isOpen);
    overlay.classList.toggle('open', isOpen);
  }

  // CSRF-safe JSON fetch helper
  async function apiFetch(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'X-CSRF-Token': csrfToken,
      ...(options.headers || {}),
    };
    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  // Toast notifications
  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3800);
  }

  // Confirmation modal
  let confirmResolver = null;
  function confirmAction({ title, message, confirmLabel = 'Confirm', danger = true }) {
    const backdrop = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const okBtn = document.getElementById('confirmModalOk');
    if (!backdrop || !titleEl || !msgEl || !okBtn) {
      return Promise.resolve(false);
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    okBtn.textContent = confirmLabel;
    okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    backdrop.classList.add('open');

    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function resolveConfirm(result) {
    const backdrop = document.getElementById('confirmModal');
    if (backdrop) backdrop.classList.remove('open');
    if (confirmResolver) {
      confirmResolver(result);
      confirmResolver = null;
    }
  }

  // Lazy-load Chart.js from CDN only on pages needing charts
  function loadChartJs() {
    if (window.Chart) return Promise.resolve(window.Chart);
    if (!chartJsPromise) {
      chartJsPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js';
        script.async = true;
        script.onload = () => resolve(window.Chart);
        script.onerror = () => reject(new Error('Failed to load Chart.js'));
        document.head.appendChild(script);
      });
    }
    return chartJsPromise;
  }

  function formatMoney(amount) {
    const num = Number(amount || 0);
    return `${currency} ${num.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
    document.getElementById('mobileMenuBtn')?.addEventListener('click', () => toggleSidebar());
    document.getElementById('sidebarOverlay')?.addEventListener('click', () => toggleSidebar(false));
    document.getElementById('confirmModalCancel')?.addEventListener('click', () => resolveConfirm(false));
    document.getElementById('confirmModalOk')?.addEventListener('click', () => resolveConfirm(true));
  });

  return {
    apiFetch,
    showToast,
    confirmAction,
    loadChartJs,
    formatMoney,
    escapeHtml,
    currency,
  };
})();
