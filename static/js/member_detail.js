/**
 * Member Detail Page: Body Result (BMI, Weight Chart, Weight Log) + 5-Meal Diet Schedule
 */
document.addEventListener('DOMContentLoaded', () => {
  const memberId = window.TARGET_MEMBER_ID;
  let weightChart = null;

  document.getElementById('newWeightDate').value = new Date().toISOString().slice(0, 10);

  async function loadMemberDetail() {
    try {
      const data = await GymApp.apiFetch(`/api/members/${memberId}`);
      renderHeader(data.member, data.monthly_attendance);
      renderBodyKpis(data.member, data.bmi);
      renderDiet(data.diet_plan);
      renderPayments(data.payments || []);
      await renderWeightChart(data.weight_logs || []);
      document.getElementById('newWeightKg').value = data.member.current_weight;
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  }

  function renderHeader(m, monthlyVisits) {
    document.getElementById('memberHeaderPanel').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <h2 style="margin:0;font-size:20px;">${GymApp.escapeHtml(m.name)}</h2>
          <div style="font-size:13px;color:var(--text-muted);margin-top:4px;">
            ${GymApp.escapeHtml(m.phone)} · Age ${m.age} · ${GymApp.escapeHtml(m.gender)} · Goal: <strong style="text-transform:capitalize;">${GymApp.escapeHtml(m.goal)}</strong>
          </div>
        </div>
        <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
          <div style="font-size:13px;">Monthly Visits: <strong class="tabular-nums">${monthlyVisits}</strong></div>
          <div style="font-size:13px;">Total Fee: <strong class="tabular-nums">${GymApp.formatMoney(m.total_fee)}</strong></div>
          <span class="fee-badge static ${m.fee_status.toLowerCase()}">${GymApp.escapeHtml(m.fee_status)}</span>
        </div>
      </div>
    `;
  }

  function renderBodyKpis(m, bmi) {
    const delta = (Number(m.current_weight) - Number(m.starting_weight)).toFixed(1);
    const deltaText = Number(delta) > 0 ? `+${delta} kg` : `${delta} kg`;
    document.getElementById('weightDeltaLabel').textContent = `Change: ${deltaText}`;

    document.getElementById('bodyKpis').innerHTML = `
      <div class="stat-card">
        <div class="stat-label">BMI Score</div>
        <div class="stat-value tabular-nums">${bmi.bmi}</div>
        <div class="stat-meta">${GymApp.escapeHtml(bmi.category)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Starting Weight</div>
        <div class="stat-value tabular-nums">${m.starting_weight} kg</div>
        <div class="stat-meta">Joined ${GymApp.escapeHtml(m.join_date)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Current Weight</div>
        <div class="stat-value tabular-nums">${m.current_weight} kg</div>
        <div class="stat-meta">Height: ${m.height_cm} cm</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Net Weight Change</div>
        <div class="stat-value tabular-nums">${deltaText}</div>
        <div class="stat-meta">Trainer: ${GymApp.escapeHtml(m.trainer_name || 'None')}</div>
      </div>
    `;
  }

  function applyWeightChartTheme() {
    if (!weightChart) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';

    weightChart.options.plugins.legend.labels.color = textColor;
    weightChart.options.scales.x.ticks.color = textColor;
    weightChart.options.scales.y.ticks.color = textColor;
    weightChart.options.scales.y.grid.color = gridColor;
    weightChart.update('none');
  }

  async function renderWeightChart(logs) {
    const Chart = await GymApp.loadChartJs();
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    const labels = logs.map((l) => l.logged_date);
    const weights = logs.map((l) => l.weight_kg);

    if (weightChart) {
      weightChart.data.labels = labels;
      weightChart.data.datasets[0].data = weights;
      weightChart.options.plugins.legend.labels.color = textColor;
      weightChart.options.scales.x.ticks.color = textColor;
      weightChart.options.scales.y.ticks.color = textColor;
      weightChart.options.scales.y.grid.color = gridColor;
      weightChart.update();
      return;
    }

    const ctx = document.getElementById('weightProgressChart').getContext('2d');
    weightChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Weight (kg)',
            data: weights,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37,99,235,0.12)',
            borderWidth: 3,
            tension: 0.3,
            fill: true,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointHitRadius: 12,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        resizeDelay: 100,
        interaction: { mode: 'nearest', intersect: false, axis: 'x' },
        animation: { duration: 650, easing: 'easeOutQuart' },
        transitions: { active: { animation: { duration: 120 } } },
        plugins: {
          legend: { labels: { color: textColor } },
          tooltip: {
            mode: 'nearest',
            intersect: false,
            backgroundColor: '#1f242b',
            titleColor: '#ffffff',
            bodyColor: '#ffffff',
            borderColor: 'rgba(255,255,255,0.14)',
            borderWidth: 1,
            cornerRadius: 8,
            padding: 10,
            callbacks: {
              title: (items) => items[0]?.label || '',
              label: (context) => `Weight: ${context.formattedValue} kg`,
            },
          },
        },
        scales: {
          x: { ticks: { color: textColor, maxRotation: 0, minRotation: 0 }, grid: { display: false } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } },
        },
      },
    });
  }

  function renderDiet(diet) {
    document.getElementById('dietGoalNote').textContent = diet.goal_note;
    document.getElementById('macroSummary').innerHTML = `
      <div class="stat-card"><div class="stat-label">Daily Calories</div><div class="stat-value tabular-nums">${diet.calories} kcal</div></div>
      <div class="stat-card"><div class="stat-label">Protein Target</div><div class="stat-value tabular-nums">${diet.protein_g} g</div></div>
      <div class="stat-card"><div class="stat-label">Carbohydrates</div><div class="stat-value tabular-nums">${diet.carbs_g} g</div></div>
      <div class="stat-card"><div class="stat-label">Healthy Fats</div><div class="stat-value tabular-nums">${diet.fat_g} g</div></div>
    `;
    document.getElementById('dietMealsGrid').innerHTML = (diet.meals || [])
      .map(
        (meal) => `
        <div class="meal-item">
          <div class="meal-slot">${GymApp.escapeHtml(meal.slot)} · ~${meal.calories} kcal</div>
          <div class="meal-title">${GymApp.escapeHtml(meal.title)}</div>
          <div class="meal-desc">${GymApp.escapeHtml(meal.items)}</div>
        </div>`
      )
      .join('');
  }

  function renderPayments(payments) {
    const body = document.getElementById('memberPaymentsBody');
    if (!payments.length) {
      body.innerHTML = `<tr><td colspan="5" style="color:var(--text-muted);">No payments recorded for this member yet.</td></tr>`;
      return;
    }
    body.innerHTML = payments
      .map(
        (p) => `
        <tr>
          <td class="tabular-nums">${GymApp.escapeHtml(p.payment_date)}</td>
          <td>${GymApp.escapeHtml(p.method)}</td>
          <td class="text-right tabular-nums">${GymApp.formatMoney(p.amount)}</td>
          <td><span class="fee-badge static ${p.status.toLowerCase()}">${GymApp.escapeHtml(p.status)}</span></td>
          <td>${GymApp.escapeHtml(p.notes || '')}</td>
        </tr>`
      )
      .join('');
  }

  document.getElementById('logWeightForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await GymApp.apiFetch(`/api/members/${memberId}/weights`, {
        method: 'POST',
        body: JSON.stringify({
          weight_kg: Number(document.getElementById('newWeightKg').value),
          logged_date: document.getElementById('newWeightDate').value,
          notes: document.getElementById('newWeightNotes').value.trim(),
        }),
      });
      GymApp.showToast('Weight log saved.');
      document.getElementById('newWeightNotes').value = '';
      loadMemberDetail();
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  });

  window.addEventListener('themechange', applyWeightChartTheme);

  loadMemberDetail();
});
