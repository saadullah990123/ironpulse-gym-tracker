/**
 * Dashboard Analytics & One-Button WhatsApp Broadcast Controller
 */
document.addEventListener('DOMContentLoaded', () => {
  let revenueChart = null;

  async function loadDashboard() {
    try {
      const data = await GymApp.apiFetch('/api/dashboard');
      renderKpis(data.kpis);
      await renderRevenueChart(data.monthly_chart || []);
      renderDefaulters(data.top_defaulters || []);
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  }

  function renderKpis(k) {
    document.getElementById('kpiGrid').innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Today's Revenue</div>
        <div class="stat-value tabular-nums">${GymApp.formatMoney(k.today_revenue)}</div>
        <div class="stat-meta">Collected today</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Monthly Revenue</div>
        <div class="stat-value tabular-nums">${GymApp.formatMoney(k.monthly_revenue)}</div>
        <div class="stat-meta">Current calendar month</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Yearly Revenue</div>
        <div class="stat-value tabular-nums">${GymApp.formatMoney(k.yearly_revenue)}</div>
        <div class="stat-meta">Year-to-date total</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending Fees</div>
        <div class="stat-value tabular-nums" style="color:var(--status-pending-text);">${k.pending_fee_count}</div>
        <div class="stat-meta">Active members unpaid</div>
      </div>
    `;

    document.getElementById('kpiOpsGrid').innerHTML = `
      <div class="stat-card">
        <div class="stat-label">Total Members</div>
        <div class="stat-value tabular-nums">${k.total_members}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active Members</div>
        <div class="stat-value tabular-nums">${k.active_members}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Present Today</div>
        <div class="stat-value tabular-nums" style="color:var(--status-verified-text);">${k.present_today}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Absent All Month</div>
        <div class="stat-value tabular-nums">${k.inactive_this_month}</div>
      </div>
    `;
  }

  function applyRevenueChartTheme() {
    if (!revenueChart) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';

    revenueChart.options.plugins.legend.labels.color = textColor;
    revenueChart.options.scales.x.ticks.color = textColor;
    revenueChart.options.scales.y.ticks.color = textColor;
    revenueChart.options.scales.y.grid.color = gridColor;
    revenueChart.update('none');
  }

  async function renderRevenueChart(monthly) {
    const skel = document.getElementById('chartSkeleton');
    const wrap = document.getElementById('chartWrapper');
    const Chart = await GymApp.loadChartJs();
    skel.style.display = 'none';
    wrap.style.display = 'block';

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    const labels = monthly.map((m) => m.month);
    const totalRevenue = monthly.map((m) => m.total_revenue);
    const verifiedRevenue = monthly.map((m) => m.verified_revenue);

    if (revenueChart) {
      revenueChart.data.labels = labels;
      revenueChart.data.datasets[0].data = totalRevenue;
      revenueChart.data.datasets[1].data = verifiedRevenue;
      revenueChart.options.plugins.legend.labels.color = textColor;
      revenueChart.options.scales.x.ticks.color = textColor;
      revenueChart.options.scales.y.ticks.color = textColor;
      revenueChart.options.scales.y.grid.color = gridColor;
      revenueChart.update();
      return;
    }

    const ctx = document.getElementById('monthlyRevenueChart').getContext('2d');
    revenueChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: `Total Revenue (${GymApp.currency})`,
            data: totalRevenue,
            backgroundColor: '#2563eb',
            borderRadius: 6,
          },
          {
            label: `Verified (${GymApp.currency})`,
            data: verifiedRevenue,
            backgroundColor: '#16a34a',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        resizeDelay: 100,
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 650, easing: 'easeOutQuart' },
        transitions: { active: { animation: { duration: 120 } } },
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            mode: 'index',
            intersect: false,
            backgroundColor: '#1f242b',
            titleColor: '#ffffff',
            bodyColor: '#ffffff',
            borderColor: 'rgba(255,255,255,0.14)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 10,
            boxPadding: 4,
          },
        },
        scales: {
          x: { ticks: { color: textColor, maxRotation: 0, minRotation: 0 }, grid: { display: false } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } },
        },
      },
    });
  }

  function renderDefaulters(rows) {
    const container = document.getElementById('defaultersContainer');
    if (!rows.length) {
      container.innerHTML = `<p style="color:var(--text-muted);margin:0;">All active members are up to date on fees.</p>`;
      return;
    }
    container.innerHTML = `
      <div class="table-wrap" style="border:none;">
        <table style="min-width:340px;">
          <thead>
            <tr>
              <th>Member</th>
              <th class="text-right">Due</th>
              <th class="text-right">Overdue</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr>
                <td>
                  <a href="/members/${r.member_id}" style="font-weight:600;color:var(--accent-primary);">${GymApp.escapeHtml(r.name)}</a>
                  <div style="font-size:12px;color:var(--text-muted);">${GymApp.escapeHtml(r.phone)}</div>
                </td>
                <td class="text-right tabular-nums">${GymApp.formatMoney(r.total_due)}</td>
                <td class="text-right tabular-nums" style="color:var(--status-pending-text);font-weight:600;">
                  ${r.days_overdue > 0 ? `${r.days_overdue}d` : 'Due'}
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function loadMessageLogs() {
    try {
      const data = await GymApp.apiFetch('/api/message-logs');
      const body = document.getElementById('messageLogsBody');
      const logs = data.logs || [];
      if (!logs.length) {
        body.innerHTML = `<tr><td colspan="5" style="color:var(--text-muted);">No WhatsApp messages logged yet.</td></tr>`;
        return;
      }
      body.innerHTML = logs
        .map(
          (l) => `
        <tr>
          <td><strong>${GymApp.escapeHtml(l.direction)}</strong></td>
          <td>${GymApp.escapeHtml(l.member_name)}</td>
          <td class="tabular-nums">${GymApp.escapeHtml(l.phone)}</td>
          <td style="max-width:420px;">${GymApp.escapeHtml(l.message_body)}</td>
          <td>${GymApp.escapeHtml(l.delivery_status)}</td>
        </tr>`
        )
        .join('');
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  }

  // ONE-BUTTON WhatsApp Broadcast
  document.getElementById('broadcastWhatsappBtn').addEventListener('click', async () => {
    const confirmed = await GymApp.confirmAction({
      title: 'Send WhatsApp Broadcast',
      message: 'Send an individual fee & membership reminder message to every active member?',
      confirmLabel: 'Send Now',
      danger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('broadcastWhatsappBtn');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
      const res = await GymApp.apiFetch('/api/whatsapp/broadcast', { method: 'POST', body: JSON.stringify({}) });
      document.getElementById('broadcastSummaryBody').innerHTML = `
        <div class="form-grid" style="margin-bottom:16px;">
          <div class="stat-card"><div class="stat-label">Sent (Twilio)</div><div class="stat-value tabular-nums" style="color:var(--status-verified-text);">${res.sent}</div></div>
          <div class="stat-card"><div class="stat-label">Console Logged</div><div class="stat-value tabular-nums">${res.console_logged}</div></div>
          <div class="stat-card"><div class="stat-label">Failed</div><div class="stat-value tabular-nums" style="color:var(--status-pending-text);">${res.failed}</div></div>
          <div class="stat-card"><div class="stat-label">Total Members</div><div class="stat-value tabular-nums">${res.total}</div></div>
        </div>
        <p style="font-size:13px;color:var(--text-muted);margin:0;">
          When Twilio environment variables are not configured, messages are logged to the server console and recorded in message_logs.
        </p>
      `;
      document.getElementById('broadcastModal').classList.add('open');
      GymApp.showToast(`Broadcast finished for ${res.total} active members.`);
      loadMessageLogs();
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send message to all members';
    }
  });

  document.getElementById('refreshLogsBtn').addEventListener('click', loadMessageLogs);
  window.addEventListener('themechange', applyRevenueChartTheme);

  loadDashboard();
  loadMessageLogs();
});
