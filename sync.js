/* ============================================================================
   SF-400 Protocol Ledger v6.2 — Firebase RTDB Live Sync Module (sync.js)
   Preserves exact ledgers/${fbKey} path and sanitizeForFirebase() rules.
   ============================================================================ */

window.SF400Sync = (function () {
  function sanitizeForFirebase(val) {
    if (val === undefined) return null;
    if (val === null || typeof val !== 'object') {
      return (typeof val === 'number' && Number.isNaN(val)) ? 0 : val;
    }
    if (Array.isArray(val)) {
      return val.map(v => sanitizeForFirebase(v));
    }
    const out = {};
    Object.keys(val).forEach(k => {
      if (val[k] !== undefined) {
        out[k] = sanitizeForFirebase(val[k]);
      }
    });
    return out;
  }

  function getOrCreateDeviceId() {
    let id = localStorage.getItem('sf400_device_id');
    if (!id) {
      id = 'dev-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('sf400_device_id', id);
    }
    return id;
  }

  function connect(fbUrl, fbKey) {
    if (!fbUrl || !fbKey || !window.firebase) return null;
    const appName = 'sf400-rtdb';
    const existing = window.firebase.apps.find(a => a.name === appName);
    const fbApp = existing || window.firebase.initializeApp({ databaseURL: fbUrl }, appName);
    return fbApp.database().ref(`ledgers/${fbKey}`);
  }

  async function pushSnapshot(dbRef, payload) {
    if (!dbRef) return false;
    const clean = sanitizeForFirebase(payload);
    await dbRef.set(clean);
    return true;
  }

  async function pullSnapshot(dbRef) {
    if (!dbRef) return null;
    const snap = await dbRef.get();
    return snap.val();
  }

  return {
    sanitizeForFirebase,
    getOrCreateDeviceId,
    connect,
    pushSnapshot,
    pullSnapshot
  };
})();
