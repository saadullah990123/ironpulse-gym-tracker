/**
 * Members Directory: Search, Filter, Pagination, 1-Click Fee Toggle, Trainer Fee Calc, Cascade Delete
 */
document.addEventListener('DOMContentLoaded', () => {
  let currentPage = 1;
  let trainersCache = [];
  let searchTimer = null;

  const searchInput = document.getElementById('searchInput');
  const feeFilter = document.getElementById('feeStatusFilter');
  const statusFilter = document.getElementById('memberStatusFilter');

  // Read optional URL query filter (e.g. from dashboard Pending Fees link)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('fee_status')) {
    feeFilter.value = urlParams.get('fee_status');
  }

  async function loadTrainers() {
    const data = await GymApp.apiFetch('/api/trainers');
    trainersCache = data.trainers || [];
    const select = document.getElementById('mTrainerId');
    select.innerHTML = `<option value="">-- Choose a trainer --</option>` + trainersCache
      .map((t) => `<option value="${t.id}" data-fee="${t.monthly_fee}">
        ${GymApp.escapeHtml(t.name)} (${GymApp.escapeHtml(t.speciality)}) · +${GymApp.formatMoney(t.monthly_fee)} (${t.assigned_members}/${t.capacity})
      </option>`)
      .join('');
  }

  async function loadMembers(page = 1) {
    currentPage = page;
    const params = new URLSearchParams({
      q: searchInput.value.trim(),
      fee_status: feeFilter.value,
      status: statusFilter.value,
      page: String(page),
      per_page: '10',
    });

    try {
      const data = await GymApp.apiFetch(`/api/members?${params.toString()}`);
      renderTable(data.members || []);
      renderPagination(data.pagination);
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  }

  function feeBadgeClass(status) {
    if (status === 'Verified') return 'verified';
    if (status === 'Paid') return 'paid';
    return 'pending';
  }

  function nextFeeLabel(status) {
    if (status === 'Pending') return 'Click to mark Paid';
    if (status === 'Paid') return 'Click to Verify';
    return 'Verified (click to reset Pending)';
  }

  function renderTable(members) {
    const tbody = document.getElementById('membersTableBody');
    if (!members.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:28px;">No matching members found.</td></tr>`;
      return;
    }

    tbody.innerHTML = members
      .map((m) => {
        const bmiVal = (m.current_weight / Math.pow(m.height_cm / 100, 2)).toFixed(1);
        return `
          <tr>
            <td>
              <a href="/members/${m.id}" style="font-weight:700;color:var(--accent-primary);">${GymApp.escapeHtml(m.name)}</a>
              <div style="font-size:12px;color:var(--text-muted);" class="tabular-nums">${GymApp.escapeHtml(m.phone)} · ${m.age}y ${GymApp.escapeHtml(m.gender)}</div>
            </td>
            <td>
              <div style="text-transform:capitalize;font-weight:500;">${GymApp.escapeHtml(m.goal)}</div>
              <div style="font-size:12px;color:var(--text-muted);" class="tabular-nums">BMI ${bmiVal} · ${m.current_weight} kg</div>
            </td>
            <td>
              ${m.needs_trainer && m.trainer_name
                ? `<div>${GymApp.escapeHtml(m.trainer_name)}</div><div style="font-size:12px;color:var(--text-muted);">+${GymApp.formatMoney(m.trainer_fee)}</div>`
                : `<span style="color:var(--text-muted);">Self-guided</span>`}
            </td>
            <td class="text-right tabular-nums">
              <strong>${GymApp.formatMoney(m.total_fee)}</strong>
              <div style="font-size:11.5px;color:var(--text-muted);">Gym ${GymApp.formatMoney(m.monthly_fee)}</div>
            </td>
            <td>
              <button type="button"
                class="fee-badge ${feeBadgeClass(m.fee_status)}"
                data-action="toggle-fee"
                data-id="${m.id}"
                title="${nextFeeLabel(m.fee_status)}">
                ${GymApp.escapeHtml(m.fee_status)}
              </button>
            </td>
            <td class="text-right tabular-nums">${m.monthly_attendance}</td>
            <td class="text-right" style="white-space:nowrap;">
              <a href="/members/${m.id}" class="btn btn-secondary btn-sm">Body &amp; Diet</a>
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-member='${GymApp.escapeHtml(JSON.stringify(m))}'>Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${m.id}" data-name="${GymApp.escapeHtml(m.name)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderPagination(p) {
    document.getElementById('resultsSummary').textContent = `${p.total} member(s)`;
    const bar = document.getElementById('membersPagination');
    bar.innerHTML = `
      <span>Page ${p.page} of ${p.total_pages}</span>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" ${p.page <= 1 ? 'disabled' : ''} id="prevPageBtn">Previous</button>
        <button type="button" class="btn btn-secondary btn-sm" ${p.page >= p.total_pages ? 'disabled' : ''} id="nextPageBtn">Next</button>
      </div>
    `;
    document.getElementById('prevPageBtn')?.addEventListener('click', () => loadMembers(currentPage - 1));
    document.getElementById('nextPageBtn')?.addEventListener('click', () => loadMembers(currentPage + 1));
  }

  function updateTotalFeePreview() {
    const gymFee = parseFloat(document.getElementById('mMonthlyFee').value || '0');
    const needsTrainer = document.getElementById('mNeedsTrainer').checked;
    const trainerSelect = document.getElementById('mTrainerId');
    let trainerFee = 0;
    if (needsTrainer && trainerSelect.selectedOptions[0]) {
      trainerFee = parseFloat(trainerSelect.selectedOptions[0].getAttribute('data-fee') || '0');
    }
    document.getElementById('mTotalFeePreview').textContent = GymApp.formatMoney(gymFee + trainerFee);
  }

  function openMemberModal(member = null) {
    document.getElementById('memberModalTitle').textContent = member ? 'Edit Member' : 'Add New Member';
    document.getElementById('memberId').value = member ? member.id : '';
    document.getElementById('mName').value = member ? member.name : '';
    document.getElementById('mPhone').value = member ? member.phone : '+92';
    document.getElementById('mAge').value = member ? member.age : 25;
    document.getElementById('mGender').value = member ? member.gender : 'Male';
    document.getElementById('mHeight').value = member ? member.height_cm : 175;
    document.getElementById('mWeight').value = member ? member.current_weight : 75;
    document.getElementById('mGoal').value = member ? member.goal : 'stay fit';
    document.getElementById('mJoinDate').value = member ? member.join_date : new Date().toISOString().slice(0, 10);
    document.getElementById('mMonthlyFee').value = member ? member.monthly_fee : 3000;
    const needs = Boolean(member && member.needs_trainer);
    document.getElementById('mNeedsTrainer').checked = needs;
    document.getElementById('trainerSelectGroup').style.display = needs ? 'flex' : 'none';
    document.getElementById('mTrainerId').value = member && member.trainer_id ? String(member.trainer_id) : '';
    updateTotalFeePreview();
    document.getElementById('memberModal').classList.add('open');
  }

  function closeMemberModal() {
    document.getElementById('memberModal').classList.remove('open');
  }

  document.getElementById('addMemberBtn').addEventListener('click', () => openMemberModal(null));
  document.getElementById('closeMemberModal').addEventListener('click', closeMemberModal);
  document.getElementById('cancelMemberModal').addEventListener('click', closeMemberModal);

  document.getElementById('mNeedsTrainer').addEventListener('change', (e) => {
    document.getElementById('trainerSelectGroup').style.display = e.target.checked ? 'flex' : 'none';
    updateTotalFeePreview();
  });
  document.getElementById('mTrainerId').addEventListener('change', updateTotalFeePreview);
  document.getElementById('mMonthlyFee').addEventListener('input', updateTotalFeePreview);

  document.getElementById('memberForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('memberId').value;
    const payload = {
      name: document.getElementById('mName').value.trim(),
      phone: document.getElementById('mPhone').value.trim(),
      age: Number(document.getElementById('mAge').value),
      gender: document.getElementById('mGender').value,
      height_cm: Number(document.getElementById('mHeight').value),
      weight_kg: Number(document.getElementById('mWeight').value),
      goal: document.getElementById('mGoal').value,
      join_date: document.getElementById('mJoinDate').value,
      monthly_fee: Number(document.getElementById('mMonthlyFee').value),
      needs_trainer: document.getElementById('mNeedsTrainer').checked,
      trainer_id: document.getElementById('mTrainerId').value || null,
    };

    try {
      if (id) {
        await GymApp.apiFetch(`/api/members/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        GymApp.showToast('Member updated.');
      } else {
        await GymApp.apiFetch('/api/members', { method: 'POST', body: JSON.stringify(payload) });
        GymApp.showToast('Member added.');
      }
      closeMemberModal();
      await loadTrainers();
      loadMembers(currentPage);
    } catch (err) {
      GymApp.showToast(err.message, 'error');
    }
  });

  // Table action delegation
  document.getElementById('membersTableBody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');

    if (action === 'toggle-fee') {
      const id = btn.getAttribute('data-id');
      try {
        const res = await GymApp.apiFetch(`/api/members/${id}/fee-status`, {
          method: 'POST',
          body: JSON.stringify({ method: 'Cash' }),
        });
        GymApp.showToast(res.message);
        loadMembers(currentPage);
      } catch (err) {
        GymApp.showToast(err.message, 'error');
      }
    } else if (action === 'edit') {
      const member = JSON.parse(btn.getAttribute('data-member'));
      openMemberModal(member);
    } else if (action === 'delete') {
      const id = btn.getAttribute('data-id');
      const name = btn.getAttribute('data-name');
      const ok = await GymApp.confirmAction({
        title: 'Delete Member',
        message: `Are you sure you want to delete ${name}? All attendance, payment, and weight records will be permanently removed (ON DELETE CASCADE).`,
        confirmLabel: 'Delete Member',
        danger: true,
      });
      if (!ok) return;
      try {
        const res = await GymApp.apiFetch(`/api/members/${id}`, { method: 'DELETE' });
        GymApp.showToast(res.message);
        await loadTrainers();
        loadMembers(currentPage);
      } catch (err) {
        GymApp.showToast(err.message, 'error');
      }
    }
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadMembers(1), 250);
  });
  feeFilter.addEventListener('change', () => loadMembers(1));
  statusFilter.addEventListener('change', () => loadMembers(1));

  loadTrainers().then(() => loadMembers(1));
});
