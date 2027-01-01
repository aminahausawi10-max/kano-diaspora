// assets/js/admin.js - Admin Dashboard logic

const loginView = document.getElementById('loginView');
const dashboardView = document.getElementById('dashboardView');
const btnLogout = document.getElementById('btnLogout');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');

const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const btnSearch = document.getElementById('btnSearch');
const membersTableBody = document.getElementById('membersTableBody');

const memberModal = document.getElementById('memberModal');
const modalBody = document.getElementById('modalBody');
const btnCloseModal = document.getElementById('btnCloseModal');

let currentMembers = [];

async function checkAuth() {
  const res = await fetch('api/admin.php?action=check');
  const data = await res.json();
  if (data.authenticated) {
    loginView.style.display = 'none';
    dashboardView.style.display = 'block';
    btnLogout.style.display = 'inline-flex';
    loadMembers();
  } else {
    loginView.style.display = 'block';
    dashboardView.style.display = 'none';
    btnLogout.style.display = 'none';
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.style.display = 'none';
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  const res = await fetch('api/admin.php?action=login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    loginError.textContent = data.message || 'Login failed.';
    loginError.style.display = 'block';
    return;
  }
  checkAuth();
});

btnLogout.addEventListener('click', async () => {
  await fetch('api/admin.php?action=logout');
  checkAuth();
});

async function loadMembers() {
  const q = encodeURIComponent(searchInput.value.trim());
  const status = encodeURIComponent(statusFilter.value);
  const res = await fetch(`api/admin.php?action=list&q=${q}&status=${status}`);
  if (res.status === 401) {
    checkAuth();
    return;
  }
  const data = await res.json();
  currentMembers = data.members || [];

  document.getElementById('statTotal').textContent = data.stats?.total ?? 0;
  document.getElementById('statPending').textContent = data.stats?.pending ?? 0;
  document.getElementById('statApproved').textContent = data.stats?.approved ?? 0;

  if (currentMembers.length === 0) {
    membersTableBody.innerHTML = '<tr><td colspan="7" style="padding:20px; text-align:center; color:var(--text-muted);">No members found.</td></tr>';
    return;
  }

  membersTableBody.innerHTML = currentMembers.map(m => {
    const badgeClass = m.status === 'Approved' ? 'badge-approved' : (m.status === 'Rejected' ? 'badge-rejected' : 'badge-pending');
    return `
      <tr style="border-bottom:1px solid rgba(100,116,139,0.12);">
        <td style="padding:10px;"><img src="${m.photo_path}" alt="Photo" style="width:44px; height:44px; border-radius:12px; object-fit:cover;" /></td>
        <td style="padding:10px; font-family:monospace; font-weight:700;">${m.reg_number}</td>
        <td style="padding:10px; font-weight:600;">${m.full_name}</td>
        <td style="padding:10px; font-size:0.88rem;">${m.host_address}</td>
        <td style="padding:10px; font-size:0.85rem;">NG: ${m.nigerian_phone}<br/>Host: ${m.foreign_phone}</td>
        <td style="padding:10px;"><span class="badge ${badgeClass}">${m.status}</span></td>
        <td style="padding:10px;">
          <button class="clay-btn clay-btn-primary" style="padding:6px 12px; font-size:0.82rem;" onclick="openMember(${m.id})">Verify / Manage</button>
        </td>
      </tr>
    `;
  }).join('');
}

btnSearch.addEventListener('click', loadMembers);
statusFilter.addEventListener('change', loadMembers);

window.openMember = function (id) {
  const m = currentMembers.find(x => Number(x.id) === Number(id));
  if (!m) return;

  modalBody.innerHTML = `
    <div style="display:flex; gap:18px; flex-wrap:wrap; margin-bottom:16px;">
      <img src="${m.photo_path}" alt="Passport Photo" style="width:120px; height:140px; border-radius:16px; object-fit:cover;" />
      <div style="flex:1; min-width:220px;">
        <div style="font-family:monospace; font-weight:800; color:var(--primary);">${m.reg_number}</div>
        <h4 style="font-size:1.2rem; margin:4px 0;">${m.full_name}</h4>
        <p style="font-size:0.9rem;"><strong>Host Address:</strong> ${m.host_address}</p>
        <p style="font-size:0.9rem;"><strong>Nigeria Address:</strong> ${m.nigeria_address}</p>
        <p style="font-size:0.9rem;"><strong>Nigerian Phone:</strong> ${m.nigerian_phone}</p>
        <p style="font-size:0.9rem;"><strong>Foreign Phone:</strong> ${m.foreign_phone}</p>
      </div>
    </div>

    <div class="clay-card-sm" style="margin-bottom:16px; font-size:0.88rem;">
      <p><strong>1st Host Guarantor:</strong> ${m.host_guarantor_1}</p>
      <p><strong>2nd Host Guarantor:</strong> ${m.host_guarantor_2}</p>
      <p><strong>1st Nigeria Guarantor:</strong> ${m.nigeria_guarantor_1}</p>
      <p><strong>2nd Nigeria Guarantor:</strong> ${m.nigeria_guarantor_2}</p>
    </div>

    ${m.video_path ? `
      <div style="margin-bottom:16px;">
        <strong style="display:block; margin-bottom:6px;">Uploaded Video:</strong>
        <video src="${m.video_path}" controls style="width:100%; max-height:260px; border-radius:16px;"></video>
      </div>
    ` : '<p style="font-size:0.88rem; color:var(--text-muted); margin-bottom:16px;">No video uploaded.</p>'}

    <div class="form-group">
      <label for="adminNotes">Officer Verification Notes</label>
      <input class="clay-input" type="text" id="adminNotes" value="${m.admin_notes || ''}" placeholder="Optional note for applicant" />
    </div>

    <div style="display:flex; gap:10px; flex-wrap:wrap;">
      <button class="clay-btn clay-btn-primary" onclick="updateStatus(${m.id}, 'Approved')">Approve &amp; Issue ID</button>
      <button class="clay-btn clay-btn-gold" onclick="updateStatus(${m.id}, 'Rejected')">Reject</button>
      <button class="clay-btn clay-btn-danger" onclick="deleteMember(${m.id})">Delete Record</button>
    </div>
  `;
  memberModal.classList.add('open');
};

btnCloseModal.addEventListener('click', () => memberModal.classList.remove('open'));

window.updateStatus = async function (id, status) {
  const admin_notes = document.getElementById('adminNotes').value.trim();
  await fetch('api/admin.php?action=update_status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, status, admin_notes }),
  });
  memberModal.classList.remove('open');
  loadMembers();
};

window.deleteMember = async function (id) {
  if (!confirm('Are you sure you want to permanently delete this member record?')) return;
  await fetch('api/admin.php?action=delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  memberModal.classList.remove('open');
  loadMembers();
};

checkAuth();
