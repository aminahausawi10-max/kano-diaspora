// assets/js/app.js - PWA registration, install prompt, gated registration, and portal unlock

// 1. Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// 2. Mandatory PWA Installation Gate & Standalone Detection
let deferredPrompt = null;
const installGateView = document.getElementById('installGateView');
const btnInstallGate = document.getElementById('btnInstallGate');
const iosInstallHint = document.getElementById('iosInstallHint');
const installStatusMsg = document.getElementById('installStatusMsg');

const authGateView = document.getElementById('authGateView');
const portalView = document.getElementById('portalView');
const portalRegNumber = document.getElementById('portalRegNumber');
const navRegBadge = document.getElementById('navRegBadge');
const btnSwitchAccount = document.getElementById('btnSwitchAccount');
const btnRefreshStatus = document.getElementById('btnRefreshStatus');
const statusResult = document.getElementById('statusResult');

function isAppInstalled() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function initAppGate() {
  if (!isAppInstalled()) {
    // Not installed: force Mandatory PWA Installation Screen
    installGateView.style.display = 'flex';
    authGateView.style.display = 'none';
    portalView.style.display = 'none';

    if (isIOS()) {
      iosInstallHint.style.display = 'block';
      btnInstallGate.style.display = 'none';
    }
    return;
  }

  // Installed: check if user already has a saved session
  installGateView.style.display = 'none';
  const savedReg = localStorage.getItem('kano_reg_number');
  if (savedReg) {
    openPortal(savedReg);
  } else {
    authGateView.style.display = 'block';
    portalView.style.display = 'none';
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installStatusMsg.textContent = 'Ready to install on your device.';
});

btnInstallGate.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (choice.outcome === 'accepted') {
      installStatusMsg.textContent = 'Installing app... Opening Kano Diaspora Office.';
    }
  } else if (isIOS()) {
    iosInstallHint.style.display = 'block';
  } else {
    installStatusMsg.textContent = 'Use your browser menu (⋮ or ⊕) and select "Install App" or "Add to Home Screen".';
  }
});

window.addEventListener('appinstalled', () => {
  installGateView.style.display = 'none';
  authGateView.style.display = 'block';
});

initAppGate();

function showPortalPage(pageId) {
  document.querySelectorAll('.portal-page').forEach((sec) => {
    sec.style.display = sec.id === pageId ? 'block' : 'none';
  });
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    if (btn.dataset.page === pageId) {
      btn.classList.add('clay-btn-primary', 'active');
    } else {
      btn.classList.remove('clay-btn-primary', 'active');
    }
  });
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    showPortalPage(btn.dataset.page);
  });
});

function openPortal(regNumber) {
  localStorage.setItem('kano_reg_number', regNumber);
  authGateView.style.display = 'none';
  portalView.style.display = 'block';
  portalRegNumber.textContent = regNumber;
  navRegBadge.textContent = regNumber;
  showPortalPage('page-status');
  loadMemberStatus(regNumber);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

btnSwitchAccount.addEventListener('click', () => {
  localStorage.removeItem('kano_reg_number');
  portalView.style.display = 'none';
  authGateView.style.display = 'block';
});

// 4. Already Registered? Quick Unlock
const unlockForm = document.getElementById('unlockForm');
const unlockError = document.getElementById('unlockError');

unlockForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  unlockError.style.display = 'none';
  const full_name = document.getElementById('unlockNameInput').value.trim();
  const password = document.getElementById('unlockPassInput').value;
  if (!full_name || !password) return;

  try {
    const res = await fetch('api/login.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name, password }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Invalid Full Name or Password.');
    }
    openPortal(data.member.reg_number);
  } catch (err) {
    unlockError.textContent = err.message;
    unlockError.style.display = 'block';
  }
});

// 5. Camera & Gallery Media Capture
let capturedPhotoBlob = null;
let capturedVideoBlob = null;
let photoStream = null;
let videoStream = null;
let mediaRecorder = null;
let recordedChunks = [];

const photoInput = document.getElementById('photoInput');
const photoPreview = document.getElementById('photoPreview');
const btnOpenPhotoCam = document.getElementById('btnOpenPhotoCam');
const photoCamContainer = document.getElementById('photoCamContainer');
const photoVideo = document.getElementById('photoVideo');
const btnCapturePhoto = document.getElementById('btnCapturePhoto');

const videoInput = document.getElementById('videoInput');
const videoPreview = document.getElementById('videoPreview');
const btnOpenVideoCam = document.getElementById('btnOpenVideoCam');
const videoCamContainer = document.getElementById('videoCamContainer');
const videoLive = document.getElementById('videoLive');
const btnStartRec = document.getElementById('btnStartRec');
const btnStopRec = document.getElementById('btnStopRec');

photoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  capturedPhotoBlob = null;
  photoPreview.src = URL.createObjectURL(file);
  photoPreview.style.display = 'block';
});

btnOpenPhotoCam.addEventListener('click', async () => {
  try {
    photoStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    photoVideo.srcObject = photoStream;
    photoCamContainer.style.display = 'block';
  } catch (err) {
    alert('Could not access camera. Please allow camera permission or select from gallery.');
  }
});

btnCapturePhoto.addEventListener('click', () => {
  const canvas = document.createElement('canvas');
  canvas.width = photoVideo.videoWidth || 640;
  canvas.height = photoVideo.videoHeight || 480;
  canvas.getContext('2d').drawImage(photoVideo, 0, 0, canvas.width, canvas.height);

  canvas.toBlob((blob) => {
    capturedPhotoBlob = blob;
    photoPreview.src = URL.createObjectURL(blob);
    photoPreview.style.display = 'block';
    photoInput.value = '';
    if (photoStream) {
      photoStream.getTracks().forEach(t => t.stop());
      photoStream = null;
    }
    photoCamContainer.style.display = 'none';
  }, 'image/jpeg', 0.9);
});

videoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  capturedVideoBlob = null;
  videoPreview.src = URL.createObjectURL(file);
  videoPreview.style.display = 'block';
});

btnOpenVideoCam.addEventListener('click', async () => {
  try {
    videoStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    videoLive.srcObject = videoStream;
    videoCamContainer.style.display = 'block';
  } catch (err) {
    alert('Could not access camera/microphone. Please allow permissions or upload from gallery.');
  }
});

btnStartRec.addEventListener('click', () => {
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(videoStream);
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    capturedVideoBlob = new Blob(recordedChunks, { type: 'video/webm' });
    videoPreview.src = URL.createObjectURL(capturedVideoBlob);
    videoPreview.style.display = 'block';
    videoInput.value = '';
    if (videoStream) {
      videoStream.getTracks().forEach(t => t.stop());
      videoStream = null;
    }
    videoCamContainer.style.display = 'none';
  };
  mediaRecorder.start();
  btnStartRec.style.display = 'none';
  btnStopRec.style.display = 'inline-flex';
});

btnStopRec.addEventListener('click', () => {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  btnStartRec.style.display = 'inline-flex';
  btnStopRec.style.display = 'none';
});

// 6. Registration Form Submit -> Unlocks Portal
const regForm = document.getElementById('registrationForm');
const submitBtn = document.getElementById('submitBtn');
const regErrorBox = document.getElementById('regErrorBox');

regForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  regErrorBox.style.display = 'none';

  const formData = new FormData(regForm);
  if (capturedPhotoBlob) {
    formData.set('photo', capturedPhotoBlob, 'camera_photo.jpg');
  }
  if (capturedVideoBlob) {
    formData.set('video', capturedVideoBlob, 'camera_video.webm');
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting...';

  try {
    const res = await fetch('api/register.php', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Registration failed.');
    }

    regForm.reset();
    photoPreview.style.display = 'none';
    videoPreview.style.display = 'none';
    capturedPhotoBlob = null;
    capturedVideoBlob = null;

    openPortal(data.reg_number);
  } catch (err) {
    regErrorBox.textContent = err.message;
    regErrorBox.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Register & Open Portal';
  }
});

// 7. Load Status & Diaspora ID Card inside Portal
async function loadMemberStatus(regNo) {
  statusResult.innerHTML = '<p style="color:var(--text-muted);">Loading your status...</p>';
  try {
    const res = await fetch(`api/status.php?reg_number=${encodeURIComponent(regNo)}`);
    const data = await res.json();

    if (!res.ok || !data.success) {
      statusResult.innerHTML = `<div style="padding:14px; border-radius:14px; background:#fee2e2; color:#991b1b; font-weight:600;">${data.message}</div>`;
      return;
    }

    const m = data.member;
    const badgeClass = m.status === 'Approved' ? 'badge-approved' : (m.status === 'Rejected' ? 'badge-rejected' : 'badge-pending');

    let html = `
      <div class="clay-card-sm" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <div style="font-size:0.85rem; color:var(--text-muted);">Registration Number</div>
            <div style="font-weight:800; font-family:monospace; font-size:1.1rem;">${m.reg_number}</div>
          </div>
          <span class="badge ${badgeClass}">${m.status}</span>
        </div>
        <p style="margin-top:10px;"><strong>Full Name:</strong> ${m.full_name}</p>
        <p style="font-size:0.88rem; color:var(--text-muted);">Registered on: ${m.created_at}</p>
        ${m.admin_notes ? `<p style="margin-top:6px; font-size:0.88rem;"><strong>Officer Note:</strong> ${m.admin_notes}</p>` : ''}
      </div>
    `;

    if (m.status === 'Approved') {
      html += `
        <div id="printableIdCard" class="id-card">
          <div class="id-card-header">
            <div>
              <div style="font-size:0.7rem; text-transform:uppercase; letter-spacing:1px; color:var(--gold-light); font-weight:700;">Kano State Government</div>
              <div style="font-size:0.95rem; font-weight:800;">DIASPORA IDENTIFICATION CARD</div>
            </div>
            <div style="font-weight:800; font-size:1.1rem; color:var(--gold-light);">KD</div>
          </div>
          <div class="id-card-body">
            <img src="${m.photo_path}" alt="Member Photo" class="id-card-photo" />
            <div class="id-card-details">
              <div class="id-card-reg">${m.reg_number}</div>
              <p style="font-size:1.05rem; font-weight:800; margin:4px 0;">${m.full_name}</p>
              <p><strong>Host:</strong> ${m.host_address}</p>
              <p><strong>Phone:</strong> ${m.foreign_phone}</p>
              <p style="font-size:0.72rem; opacity:0.85; margin-top:6px;">Office of the Special Adviser on Diaspora Affairs &bull; Kanodiaspora.gov.ng</p>
            </div>
          </div>
        </div>
        <div style="text-align:center; margin-top:12px;">
          <button type="button" class="clay-btn clay-btn-gold" onclick="window.print()">Print / Save ID Card</button>
        </div>
      `;
    }

    statusResult.innerHTML = html;
  } catch (err) {
    statusResult.innerHTML = `<div style="padding:14px; border-radius:14px; background:#fee2e2; color:#991b1b;">Error connecting to server.</div>`;
  }
}

btnRefreshStatus.addEventListener('click', () => {
  const regNo = localStorage.getItem('kano_reg_number');
  if (regNo) loadMemberStatus(regNo);
});
