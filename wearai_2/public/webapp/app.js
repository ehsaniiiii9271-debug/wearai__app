/* WearAI Web: the Android app's features, rebuilt for iPhone / browser users.
 * Same Firebase project, same Firestore collections and the same /api routes
 * on this Vercel deployment, so accounts, codes and credits are shared with the app.
 */
(function () {
  "use strict";

  // ---------- Config & constants (mirrors the Android app) ----------
  const API = ""; // same origin (wearai-app.vercel.app)
  const MAX_CLOTHING = 5;
  const FREE_TRIAL_MAX_CLOTHING = 3;
  const REFERRAL_LINK_BASE = location.origin + "/r?pk=";
  const ADMIN_EMAILS = (window.WEARAI_ADMIN_EMAILS || []).map((e) => e.toLowerCase());
  const ADMIN_UIDS = window.WEARAI_ADMIN_UIDS || [];
  const FEEDBACK_EMAIL = window.WEARAI_FEEDBACK_EMAIL || "im.wearai@gmail.com";
  const BUSINESS_PLANS = [
    { id: "pack_1", title: "Pack 1: 10 Codes", price: "20" },
    { id: "pack_2", title: "Pack 2: 25 Codes", price: "40" },
    { id: "pack_3", title: "Pack 3: 50 Codes", price: "70" },
    { id: "pack_4", title: "Pack 4: 120 Codes", price: "120" },
    { id: "bulk_300", title: "500 Codes", price: "300" },
    { id: "bulk_500", title: "1,000 Codes", price: "500" },
    { id: "bulk_700", title: "1,600 Codes", price: "700" },
    { id: "bulk_1000", title: "3,000 Codes", price: "1000" },
    { id: "bulk_1500", title: "5,000 Codes", price: "1500" },
    { id: "bulk_3000", title: "15,000 Codes", price: "3000" },
  ];
  const PACK_CREDITS = { pack_1: 20, pack_2: 40, pack_3: 70, pack_4: 120, bulk_300: 500, bulk_500: 1000, bulk_700: 1600, bulk_1000: 3000, bulk_1500: 5000, bulk_3000: 15000 };
  const GUIDE = [
    ["/photo_2026-08-08_22-57-07.jpg", "Enter referral code from seller"],
    ["/photo_2026-08-08_22-57-39.jpg", "Upload your photo & clothing"],
    ["/photo_2026-08-09_02-05-07.jpg", "Draw around clothing to select"],
    ["/photo_2026-08-09_02-05-12.jpg", "Select clothes & Generate"],
    ["/photo_2026-08-09_02-08-49.jpg", "See realistic result"],
  ];

  // ---------- Local prefs (SharedPreferences equivalent) ----------
  const prefs = {
    get(k, d) { try { const v = localStorage.getItem("wearai_" + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem("wearai_" + k, JSON.stringify(v)); } catch (_) {} },
  };

  // ---------- Firebase ----------
  let auth = null, db = null, firebaseOk = false;
  try {
    firebase.initializeApp(window.WEARAI_FIREBASE_CONFIG);
    auth = firebase.auth();
    db = firebase.firestore();
    auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    firebaseOk = true;
  } catch (e) { console.error("Firebase init failed", e); }

  // ---------- App state ----------
  const S = {
    user: null,
    authReady: false,
    profile: null, // users/{uid}
    seller: null,  // sellers/{uid}
    freeUses: 3,
    isSubscribed: false,
    sellerTestMode: false,
    sellerPreview: false,
    sellerFreeTestRemaining: prefs.get("seller_free_test_remaining", 3),
    sellerPageIdForWatermark: null,
    // try-on
    personImg: null,     // dataURL
    clothing: [],        // dataURLs
    measurements: {},
    resultImg: null,     // dataURL
    // payment
    pay: { state: "idle" },
    pending: null, // action after login
    codes: [],
    linkStatus: null,
  };

  const isAdmin = () => {
    const u = S.user; if (!u) return false;
    return ADMIN_UIDS.includes(u.uid) || ADMIN_EMAILS.includes((u.email || "").toLowerCase().trim());
  };
  const canAccessFeatures = () => isAdmin() || prefs.get("has_used_referral_code", false);
  const canTryOn = () => canAccessFeatures() || S.sellerPreview || S.sellerTestMode;

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function toast(msg, ms = 2600) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
  }
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); }
    catch (_) { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
    toast(msg || "Copied!");
  }
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = () => window.navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const go = (r) => { if (location.hash !== "#/" + r) location.hash = "#/" + r; else render(); };
  const back = () => (history.length > 1 ? history.back() : go("home"));

  async function idToken() { return S.user ? S.user.getIdToken(false) : null; }
  async function api(path, { method = "GET", body, authed = false, query } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (authed) { const t = await idToken(); if (t) headers.Authorization = "Bearer " + t; }
    let url = API + path;
    if (query) url += "?" + new URLSearchParams(query).toString();
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await res.json(); } catch (_) {}
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  // Image: read file -> downscaled JPEG dataURL (keeps upload under Vercel's body limit)
  function fileToDataURL(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  }
  async function normalizeImage(src, max = 1280, quality = 0.85, bg = null) {
    const img = await loadImage(src);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const x = c.getContext("2d");
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
    x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  }
  const stripB64 = (d) => (d.includes("base64,") ? d.split("base64,")[1] : d);
  function pickFile({ capture = false } = {}) {
    return new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*";
      if (capture) inp.setAttribute("capture", "environment");
      inp.onchange = async () => { const f = inp.files && inp.files[0]; resolve(f ? await fileToDataURL(f) : null); };
      inp.click();
    });
  }

  // Watermark like the app (WearAI + @pageId bottom-right)
  async function applyWatermark(dataUrl, pageId) {
    if (!pageId) return dataUrl;
    try {
      const img = await loadImage(dataUrl);
      const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const s = c.width / 1080, pad = Math.max(16, c.width * 0.03);
      x.fillStyle = "#fff"; x.shadowColor = "#000"; x.shadowBlur = 10 * s; x.shadowOffsetX = 3 * s; x.shadowOffsetY = 3 * s;
      x.textAlign = "right";
      x.font = `bold ${52 * s}px -apple-system,Arial`; x.fillText("WearAI", c.width - pad, c.height - pad - 50 * s);
      x.font = `${40 * s}px -apple-system,Arial`; x.fillText("@" + pageId, c.width - pad, c.height - pad);
      return c.toDataURL("image/jpeg", 0.9);
    } catch (_) { return dataUrl; }
  }

  // ---------- Saved looks (Room DB equivalent → IndexedDB) ----------
  const DB_NAME = "wearai", STORE = "saved_tryons";
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function saveLook(img) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).add({ img, ts: Date.now() }); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  async function listLooks() { try { const d = await idb(); return await new Promise((res) => { const q = d.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess = () => res((q.result || []).sort((a, b) => b.ts - a.ts)); q.onerror = () => res([]); }); } catch (_) { return []; } }
  async function deleteLook(id) { const d = await idb(); return new Promise((res) => { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).delete(id); t.oncomplete = res; }); }

  // ---------- Firestore profile (UserRepository / SellerRepository) ----------
  async function loadUserProfile() {
    if (!S.user || !db) return;
    const uid = S.user.uid;
    try {
      const ref = db.collection("users").doc(uid);
      const snap = await ref.get();
      if (snap.exists) {
        const p = snap.data(); S.profile = p;
        S.freeUses = typeof p.freeUsesRemaining === "number" ? p.freeUsesRemaining : 3;
        S.isSubscribed = !!p.isSubscribed;
        if (p.seller_id) loadWatermarkSeller(p.seller_id);
      } else {
        const np = { uid, name: S.user.displayName || "", email: S.user.email || "", phoneNumber: S.user.phoneNumber || "", freeUsesRemaining: 3, isSubscribed: false };
        await ref.set(np, { merge: true }); S.profile = np; S.freeUses = 3; S.isSubscribed = false;
      }
    } catch (e) { console.warn("profile load failed", e); }
  }
  async function loadWatermarkSeller(sellerId) {
    try {
      const s = await db.collection("sellers").doc(sellerId).get();
      if (s.exists) { const d = s.data(); S.sellerPageIdForWatermark = d.instagramPageId || d.socialHandle || null; }
    } catch (_) {}
  }
  async function setFreeUses(n) {
    S.freeUses = Math.max(0, n);
    try { await db.collection("users").doc(S.user.uid).set({ freeUsesRemaining: S.freeUses }, { merge: true }); } catch (_) {}
  }
  async function loadSellerProfile() {
    if (!S.user || !db) return;
    try {
      const snap = await db.collection("sellers").doc(S.user.uid).get();
      const d = snap.exists ? snap.data() : {};
      S.seller = {
        credits: Number(d.credits || 0),
        handle: d.instagramPageId || d.socialHandle || "",
        publicKey: d.public_key || d.publicKey || prefs.get("seller_public_key_" + S.user.uid, ""),
      };
      if (!S.seller.publicKey) {
        const key = await ensurePublicKey();
        if (key) S.seller.publicKey = key;
      }
      if (S.seller.publicKey) loadLinkStatus();
    } catch (e) { console.warn("seller load failed", e); S.seller = S.seller || { credits: 0, handle: "", publicKey: "" }; }
  }
  async function ensurePublicKey(orderId) {
    try {
      const candidate = "pk_live_" + (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, "");
      const body = { public_key: candidate }; if (orderId) body.order_id = orderId;
      const r = await api("/api/seller-provision", { method: "POST", body, authed: true });
      if (!r.ok || !r.data.success) return null;
      const key = r.data.publicKey || candidate;
      prefs.set("seller_public_key_" + S.user.uid, key);
      return key;
    } catch (_) { return null; }
  }
  async function loadLinkStatus() {
    try {
      const r = await api("/r", { query: { pk: S.seller.publicKey, format: "json" } });
      if (r.ok) { S.linkStatus = r.data; if (cur === "seller") render(); }
    } catch (_) {}
  }
  async function loadCodes() {
    try {
      const r = await api("/api/list-codes", { authed: true, query: { uid: S.user.uid } });
      S.codes = r.ok && r.data.success ? r.data.codes || [] : [];
    } catch (_) { S.codes = []; }
  }

  // ---------- Referral code (ReferralRepository.redeemCode) ----------
  function guestId() {
    const now = Date.now(); let id = prefs.get("guest_user_id", null), exp = prefs.get("guest_user_id_expires_at", 0);
    if (!id || now >= exp) { id = "guest_" + (crypto.randomUUID ? crypto.randomUUID() : now); prefs.set("guest_user_id", id); prefs.set("guest_user_id_expires_at", now + 864e5); }
    return id;
  }
  async function redeemCode(code) {
    const clean = (code || "").trim().toUpperCase();
    if (!clean) return { ok: false, msg: "Enter code" };
    const uid = (S.user && S.user.uid) || guestId();
    try {
      const r = await api("/api/redeem-code", { method: "POST", body: { code: clean, buyerUid: uid } });
      if (r.ok && r.data.success) {
        prefs.set("has_used_referral_code", true);
        if (typeof r.data.freeUsesRemaining === "number") S.freeUses = r.data.freeUsesRemaining;
        await loadUserProfile();
        return { ok: true, msg: "Referral code applied successfully! Enjoy your pro photo generations." };
      }
      return { ok: false, msg: r.data.error || "Failed to apply code." };
    } catch (e) { return { ok: false, msg: e.message || "Failed to apply code." }; }
  }

  // ---------- Payment (PaymentViewModel) ----------
  let pollTimer = null;
  async function createPayment(plan) {
    if (!S.user) { S.pending = { type: "buy", plan }; toast("You must be logged in to proceed with payment."); return go("login"); }
    clearInterval(pollTimer);
    S.pay = { state: "creating" }; render();
    if (isAdmin()) { // admin: simulated payment + real credits (same as app)
      try {
        await new Promise((r) => setTimeout(r, 1200));
        const ref = db.collection("sellers").doc(S.user.uid);
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          const updated = Number((snap.exists && snap.data().credits) || 0) + (PACK_CREDITS[plan.id] || 20);
          if (snap.exists) tx.update(ref, { credits: updated }); else tx.set(ref, { uid: S.user.uid, email: S.user.email || "", credits: updated });
        });
        await ensurePublicKey();
        S.pay = { state: "success" };
      } catch (e) { S.pay = { state: "error", msg: e.message || "Could not add admin credits." }; }
      return render();
    }
    try {
      const orderId = "ORD_" + Date.now();
      const r = await api("/api", { method: "POST", body: { price_amount: plan.price, price_currency: "usd", pay_currency: "usdttrc20", order_id: orderId, uid: S.user.uid, pack_id: plan.id } });
      const b = r.data || {};
      const payUrl = b.payment_url || b.invoice_url;
      const addr = b.pay_address || payUrl;
      if (!r.ok || !addr) { S.pay = { state: "error", msg: b.error || "Payment info not received" }; return render(); }
      S.pay = { state: "waiting", orderId, addr, payUrl, amount: b.pay_amount || 0, coin: b.pay_currency || "usdttrc20", plan };
      render();
      pollTimer = setInterval(() => checkPayment(orderId), 5000);
    } catch (e) { S.pay = { state: "error", msg: e.message || "Payment failed" }; render(); }
  }
  async function checkPayment(orderId) {
    try {
      const r = await api("/api/check-payment", { query: { order_id: orderId } });
      if (r.ok && r.data.paid) {
        clearInterval(pollTimer);
        await ensurePublicKey(orderId);
        S.sellerTestMode = false; S.sellerPreview = false;
        S.pay = { state: "success" };
        await loadSellerProfile();
        render();
      }
    } catch (_) {}
  }
  const fmtCoin = (c) => { c = (c || "").toLowerCase(); if (["usdttrc20", "usdttrx", "trc20"].includes(c)) return "USDT (TRC20)"; if (["usdterc20", "erc20"].includes(c)) return "USDT (ERC20)"; return c.toUpperCase(); };

  // ---------- Try-on generation (TryOnViewModel.generateTryOn) ----------
  async function generateTryOn() {
    const isBusinessTrial = S.sellerTestMode && S.sellerFreeTestRemaining > 0;
    if (isBusinessTrial && S.clothing.length > FREE_TRIAL_MAX_CLOTHING) return go("paywall");
    if (!isBusinessTrial && !S.isSubscribed && !isAdmin() && S.freeUses <= 0) return go("paywall");

    S.genError = null; go("processing");
    try {
      // optional measurements → /api/buyer-measurements
      const m = Object.fromEntries(Object.entries(S.measurements).filter(([, v]) => v !== "" && !isNaN(Number(v))).map(([k, v]) => [k, Number(v)]));
      if (Object.keys(m).length && S.user) api("/api/buyer-measurements", { method: "POST", authed: true, body: { body_measurements: m } }).catch(() => {});

      const person = stripB64(await normalizeImage(S.personImg, 1280, 0.85));
      const clothes = [];
      for (const c of S.clothing) clothes.push(stripB64(await normalizeImage(c, 1024, 0.85, "#ffffff")));
      const r = await api("/api/generate", { method: "POST", body: { userPhotoBase64: person, clothingPhotosBase64: clothes } });
      if (!r.data.success || !r.data.imageBase64) throw new Error(r.data.error || "AI failed to generate preview. Try again.");

      if (isBusinessTrial) {
        S.sellerFreeTestRemaining = Math.max(0, S.sellerFreeTestRemaining - 1);
        prefs.set("seller_free_test_remaining", S.sellerFreeTestRemaining);
        if (S.sellerFreeTestRemaining <= 0) S.sellerTestMode = false;
      } else if (!S.isSubscribed && !isAdmin() && S.user) {
        await setFreeUses(S.freeUses - 1);
      }
      S.resultImg = await applyWatermark("data:image/jpeg;base64," + r.data.imageBase64, S.sellerPageIdForWatermark);
      if (cur === "processing") go("result");
    } catch (e) {
      S.genError = e.message || "Generation failed.";
      if (cur === "processing") render();
    }
  }

  // ---------- Lasso selection (LassoSelectionDialog) ----------
  function openLasso(src, onDone) {
    const root = $("#modal-root");
    root.innerHTML = `<div class="lasso">
      <div class="tip">Draw around items — draw multiple times for multiple items</div>
      <div class="stage"><canvas id="lc"></canvas></div>
      <div class="bar">
        <button class="btn ghost sm" id="lclear">Clear All</button>
        <button class="btn ghost sm" id="lcancel">Cancel</button>
        <button class="btn sm" id="lok" disabled>Confirm</button>
      </div></div>`;
    loadImage(src).then((img) => {
      const cv = $("#lc"), x = cv.getContext("2d"), stage = $(".lasso .stage");
      const scale = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight, 1);
      cv.width = Math.round(img.naturalWidth * scale); cv.height = Math.round(img.naturalHeight * scale);
      const paths = []; let curPath = null;
      const draw = () => {
        x.clearRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0, cv.width, cv.height);
        x.lineWidth = 3; x.strokeStyle = "#D4AF37"; x.fillStyle = "rgba(212,175,55,.18)";
        [...paths, curPath].filter(Boolean).forEach((p) => { x.beginPath(); p.forEach((pt, i) => (i ? x.lineTo(pt[0], pt[1]) : x.moveTo(pt[0], pt[1]))); if (p !== curPath) { x.closePath(); x.fill(); } x.stroke(); });
        $("#lok").disabled = !paths.length;
      };
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
      cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); curPath = [pos(e)]; draw(); });
      cv.addEventListener("pointermove", (e) => { if (curPath) { curPath.push(pos(e)); draw(); } });
      const end = () => { if (curPath && curPath.length > 3) paths.push(curPath); curPath = null; draw(); };
      cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
      draw();
      $("#lclear").onclick = () => { paths.length = 0; draw(); };
      $("#lcancel").onclick = () => { root.innerHTML = ""; };
      $("#lok").onclick = () => {
        // crop union of all paths at full resolution, transparent outside
        const inv = 1 / scale; let minX = 1e9, minY = 1e9, maxX = 0, maxY = 0;
        paths.forEach((p) => p.forEach(([a, b]) => { minX = Math.min(minX, a); minY = Math.min(minY, b); maxX = Math.max(maxX, a); maxY = Math.max(maxY, b); }));
        minX = Math.max(0, minX * inv); minY = Math.max(0, minY * inv); maxX = Math.min(img.naturalWidth, maxX * inv); maxY = Math.min(img.naturalHeight, maxY * inv);
        const w = Math.max(1, Math.round(maxX - minX)), h = Math.max(1, Math.round(maxY - minY));
        const out = document.createElement("canvas"); out.width = w; out.height = h; const o = out.getContext("2d");
        o.beginPath(); paths.forEach((p) => { p.forEach(([a, b], i) => { const X = a * inv - minX, Y = b * inv - minY; i ? o.lineTo(X, Y) : o.moveTo(X, Y); }); o.closePath(); });
        o.clip(); o.drawImage(img, -minX, -minY);
        root.innerHTML = ""; onDone(out.toDataURL("image/png"));
      };
    });
  }

  function openClothingChoice(src) {
    const root = $("#modal-root");
    root.innerHTML = `<div class="modal"><div class="sheet center">
      <h3 style="margin:4px 0">Clothing Photo</h3>
      <p class="muted">Add as-is or select a specific item</p>
      <img src="${src}" style="max-width:100%;max-height:45vh;border-radius:14px;margin:8px 0">
      <div class="row"><button class="btn ghost sm" id="cc-cancel">Cancel</button><button class="btn ghost sm" id="cc-sel">Select</button><button class="btn sm" id="cc-ok">Ok</button></div>
    </div></div>`;
    $("#cc-cancel").onclick = () => (root.innerHTML = "");
    $("#cc-ok").onclick = () => { root.innerHTML = ""; addClothing(src); };
    $("#cc-sel").onclick = () => openLasso(src, addClothing);
  }
  function addClothing(src) { if (S.clothing.length < maxClothing()) { S.clothing.push(src); render(); } }
  const maxClothing = () => (S.sellerTestMode ? FREE_TRIAL_MAX_CLOTHING : MAX_CLOTHING);

  function sheet(html) {
    const root = $("#modal-root");
    root.innerHTML = `<div class="modal" id="mbg"><div class="sheet">${html}<div class="gap"></div><button class="btn dark" id="mclose">OK</button></div></div>`;
    $("#mclose").onclick = () => (root.innerHTML = "");
    $("#mbg").onclick = (e) => { if (e.target.id === "mbg") root.innerHTML = ""; };
  }

  // ---------- Android download ----------
  let apkUrl = window.WEARAI_APK_FALLBACK || "/WearAI.apk";
  fetch("/version.json", { cache: "no-store" }).then((r) => r.json()).then((v) => { if (v && v.apkUrl) apkUrl = v.apkUrl; }).catch(() => {});
  const androidBtn = (label = "Download the Android App") =>
    `<a class="btn android" href="#" data-apk>🤖 ${label}</a>`;

  // ---------- Views ----------
  function nav(active) {
    const items = [["home", "🏠", "Home"], ["tryon", "👗", "Try-On"], ["seller", "🏪", "Business"], ["settings", "⚙️", "Settings"]];
    return `<nav class="nav"><div class="in">${items.map(([r, i, l]) => `<button data-go="${r}" class="${active === r ? "on" : ""}"><span>${i}</span>${l}</button>`).join("")}</div></nav>`;
  }
  const top = (title) => `<div class="topbar"><button class="iconbtn" data-back>‹</button><h2>${title}</h2><div style="width:42px"></div></div>`;

  const V = {};

  V.onboarding = () => `<div class="screen center" style="display:flex;flex-direction:column;justify-content:center;min-height:100vh">
    <img src="/webapp/logo.jpg" style="width:110px;height:110px;border-radius:30px;margin:0 auto 24px;box-shadow:0 20px 60px rgba(212,175,55,.35)">
    <div class="pill" style="margin:0 auto 14px">✨ AI VIRTUAL TRY-ON</div>
    <h1 style="font-size:34px;margin:0 0 10px">Welcome to wearAi</h1>
    <p class="muted" style="font-size:15px">Try on clothes virtually using the power of AI.</p>
    <div class="gap2"></div>
    <button class="btn" id="ob-start">Get Started</button>
    <div class="gap"></div>${androidBtn("On Android? Download the App")}
  </div>`;

  V.login = () => {
    const mode = V.login.mode || "login";
    return `<div class="screen">${top(mode === "login" ? "LOG IN" : "CREATE ACCOUNT")}
    <div class="center" style="margin:10px 0 20px"><img src="/webapp/logo.jpg" style="width:72px;height:72px;border-radius:20px"></div>
    <div class="tabs"><button data-mode="login" class="${mode === "login" ? "on" : ""}">Log In</button><button data-mode="signup" class="${mode === "signup" ? "on" : ""}">Sign Up</button></div>
    <div class="card">
      ${mode === "signup" ? `<label class="lbl">Full Name</label><input class="input" id="l-name" autocomplete="name">` : ""}
      <label class="lbl">Email Address</label><input class="input" id="l-email" type="email" autocomplete="email" inputmode="email">
      <label class="lbl">Password</label><input class="input" id="l-pass" type="password" autocomplete="${mode === "login" ? "current-password" : "new-password"}">
      <div id="l-msg"></div><div class="gap"></div>
      <button class="btn" id="l-go">${mode === "login" ? "Log In" : "Create Account"}</button>
      ${mode === "login" ? `<div class="gap"></div><button class="btn ghost sm" id="l-reset">Forgot password?</button>` : ""}
    </div>
    <div class="center muted small" style="margin:8px 0">or</div>
    <button class="btn dark" id="l-google"><b style="color:#4285F4">G</b> Continue with Google</button>
  </div>`;
  };

  V.home = () => {
    const name = (S.user && (S.user.displayName || (S.user.email || "").split("@")[0])) || "";
    const access = canAccessFeatures();
    return `<div class="screen">
    <div class="topbar"><div class="brand"><img src="/webapp/logo.jpg"><span>wearAi</span></div>
      ${S.user ? `<button class="iconbtn" data-go="settings">👤</button>` : `<button class="btn sm" style="width:auto" data-go="login">Log In</button>`}</div>

    <div class="hero">
      <div class="pill">👑 ${isAdmin() ? "ADMIN" : "EXCLUSIVE PREVIEW"}</div>
      <h1>Try clothes on<br><em>yourself, instantly.</em></h1>
      <p>${name ? `Hi ${esc(name)} 👋 ` : ""}Upload your photo, pick any clothing, and see a photorealistic result in seconds.</p>
      <div class="gap2"></div>
      <button class="btn" data-action="new-tryon">✨ New Try-On</button>
      ${S.user && !S.isSubscribed ? `<p class="small" style="margin-top:10px;color:var(--gold-l)">${S.freeUses} free try-ons remaining</p>` : ""}
    </div>

    ${!access ? `<div class="card gold">
      <h3>🎟️ Have a referral code?</h3>
      <p class="muted">Get the referral code from your seller and enter it in this box.</p>
      <div class="gap"></div>
      <div class="row"><input class="input" id="h-code" placeholder="Enter Code" style="text-transform:uppercase"><button class="btn" style="flex:0 0 110px" id="h-redeem">Redeem</button></div>
      <div id="h-msg"></div>
      <p class="muted small" style="margin-top:10px">After entering the referral code and logging in, please read the guide for each section.</p>
    </div>` : `<div class="okmsg">✅ Referral code applied! You can now use AI Try-On.</div>`}

    ${!access && !S.sellerTestMode ? `<div class="card">
      <h3>🎁 Free Trial: ${S.sellerFreeTestRemaining} AI renders left</h3>
      <p class="muted">Test the full buyer flow and seller experience without a referral code, then upgrade when you want to keep creating.</p>
      <div class="gap"></div>
      <div class="row"><button class="btn ghost sm" data-action="free-test">🧑 Start Free Test (Buyer)</button><button class="btn ghost sm" data-action="free-test-biz">🏪 Start Free Test (Business)</button></div>
    </div>` : ""}

    <div class="grid2">
      <div class="tile" data-action="ai-tryon"><div class="ic">👗</div><div><b>AI Try-On</b><div class="muted">Up to 5 clothing items</div></div></div>
      <div class="tile" data-action="seller"><div class="ic">🏪</div><div><b>Business</b><div class="muted">Codes, credits & link</div></div></div>
      <div class="tile" data-go="paywall"><div class="ic">💎</div><div><b>Premium</b><div class="muted">Plans & packs</div></div></div>
      <div class="tile" data-action="feedback"><div class="ic">💬</div><div><b>Feedback</b><div class="muted">Shape the final app</div></div></div>
    </div>
    <div class="gap2"></div>

    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="flex:1">Your History</h3><span class="muted small" id="h-count"></span></div>
      <div id="h-history" class="history" style="margin-top:10px"></div></div>

    <h3 style="margin:22px 0 10px">How to use WearAI</h3>
    <div class="steps">${GUIDE.map(([src, t], i) => `<div class="st"><img src="${src}" loading="lazy" alt=""><div><b style="color:var(--gold)">STEP ${i + 1}</b><br>${t}</div></div>`).join("")}</div>

    ${isIOS() && !isStandalone() ? `<div class="card" style="margin-top:16px"><div class="ios-hint"><div class="ic">📲</div><div><b>Install on your iPhone</b><p class="muted" style="margin:4px 0 0">Tap <b>Share</b> ⬆️ in Safari, then <b>Add to Home Screen</b>. WearAI opens full-screen like a real app.</p></div></div></div>` : ""}

    <div class="card" style="margin-top:16px"><h3>🤖 On Android?</h3><p class="muted">Get the native WearAI app for Android phones.</p><div class="gap"></div>${androidBtn("Download for Android (APK)")}</div>
    <footer class="foot">© 2026 WearAI</footer>
  </div>${nav("home")}`;
  };

  V.tryon = () => {
    const max = maxClothing();
    return `<div class="screen">${top("AI TRY-ON")}
    <div class="center"><h2 style="margin:0;color:var(--gold-l)">👗 AI Virtual Try-On</h2><p class="muted">Upload your photos and let AI do the magic!</p></div>
    ${S.sellerTestMode ? `<div class="okmsg">🎁 Free Test (${S.sellerFreeTestRemaining} tries left)</div>` : ""}
    <div class="card"><h3>1️⃣ Your Full Body Photo</h3><p class="muted">Upload a clear full-body photo of yourself</p><div class="gap"></div>
      <div class="upload" id="t-person">${S.personImg ? `<img src="${S.personImg}">` : `<div style="font-size:34px">🧍</div><b>Tap to upload</b><span class="muted small">Gallery or camera</span>`}</div>
      ${S.personImg ? `<div class="gap"></div><div class="row"><button class="btn ghost sm" id="t-person-gal">🖼️ Gallery</button><button class="btn ghost sm" id="t-person-cam">📷 Camera</button></div>` : `<div class="gap"></div><div class="row"><button class="btn ghost sm" id="t-person-gal">🖼️ Choose from Gallery</button><button class="btn ghost sm" id="t-person-cam">📷 Take a Photo</button></div>`}
      <p class="muted small" style="margin-top:10px">For more accurate results, hold an AA battery or a 30 cm ruler in your photo. <a href="#" id="t-camhelp">Why?</a></p>
    </div>
    <div class="card scan-card"><div class="row" style="justify-content:space-between;align-items:center"><div><h3 style="margin:0">📏 Size reference</h3><p class="muted small" style="margin:6px 0 0">Use your camera with an AA battery or 30 cm ruler for a more accurate fit.</p></div><button class="btn ghost sm" id="t-scan">📷 Scan</button></div></div>
    <div class="card"><h3>2️⃣ Clothing Photos (up to ${max})</h3><p class="muted">Add product photos or screenshots. Tap “Select” to draw around just the item you want.</p>
      <div class="thumbs">${S.clothing.map((c, i) => `<div class="thumb"><img src="${c}"><button class="x" data-rm="${i}">✕</button></div>`).join("")}
      ${S.clothing.length < max ? `<div class="thumb add" id="t-add">＋</div>` : ""}</div>
      ${S.clothing.length >= max ? `<p class="small" style="color:var(--gold)">Maximum ${max} clothing photos added</p>` : ""}
    </div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="flex:1">📏 Optional Body Measurements</h3><a href="#" id="t-mhelp" class="small" style="flex:0">Help</a></div>
      <div class="measure">${[["waist", "Waist"], ["arm", "Arm"], ["chest", "Chest"], ["thigh", "Thigh"], ["calf", "Calf"]].map(([k, l]) => `<div><label class="lbl">${l} Circumference (cm)</label><input class="input" inputmode="decimal" data-m="${k}" value="${esc(S.measurements[k] || "")}"></div>`).join("")}</div>
    </div>
    <button class="btn" id="t-gen" ${S.personImg && S.clothing.length ? "" : "disabled"}>🎨 Generate Try-On</button>
    <p class="muted small center">💡 Tip: For best results, use clear, well-lit photos</p>
  </div>${nav("tryon")}`;
  };

  V.processing = () => `<div class="screen"><div class="processing">
    ${S.genError ? `<div style="font-size:48px">😕</div><h2 style="margin:0">Something went wrong</h2><div class="err">${esc(S.genError)}</div>
      <button class="btn" id="p-retry">Try Again</button><button class="btn ghost" data-go="tryon">Back</button>`
      : `<div class="orb"></div><h2 style="margin:0">AI is weaving the fabric...</h2><p class="muted">This usually takes 30–90 seconds. Keep this page open.</p>`}
  </div></div>`;

  V.result = () => `<div class="screen">${top("YOUR PREVIEW")}
    <div class="result">${S.resultImg ? `<img src="${S.resultImg}">` : `<p class="muted">No result yet.</p>`}</div><div class="gap2"></div>
    <div class="row"><button class="btn ghost" id="r-save">💾 Save</button><button class="btn ghost" id="r-share">📤 Share</button></div><div class="gap"></div>
    <button class="btn" id="r-another">✨ Try Another</button>
  </div>${nav("tryon")}`;

  V.paywall = () => {
    const tab = V.paywall.tab || 0, sel = V.paywall.sel || 0, p = S.pay;
    const feats = tab === 0
      ? ["Unlimited AI virtual try-on previews", "Ultra-high resolution output results", "Lightning-fast priority server queueing", "Save unlimited outfits to your style log"]
      : ["Generate Premium Codes for customers", "Bulk try-on generation APIs (Coming Soon)", "Dedicated Account Manager", "Custom branding integration"];
    let payBlock = "";
    if (tab === 1) {
      if (p.state === "creating") payBlock = `<div class="center"><div class="spinner"></div><p class="muted">Creating payment...</p></div>`;
      else if (p.state === "waiting") {
        const coin = fmtCoin(p.coin), amt = String(p.amount);
        payBlock = `<div class="card gold center"><h3>⏳ Awaiting Payment</h3><p class="muted">Please send exactly <b>${esc(amt)} ${coin}</b> to the address below:</p>
          <div class="addr">${esc(p.addr)}</div><div class="gap"></div><div class="addr">Exact amount: ${esc(amt)} ${coin}</div><div class="gap"></div>
          <div class="row"><button class="btn sm" id="pw-caddr">Copy Address</button><button class="btn ghost sm" id="pw-camt">Copy Amount</button></div><div class="gap"></div>
          ${p.payUrl ? `<a class="btn ghost sm" href="${esc(p.payUrl)}" target="_blank" rel="noopener">Open Payment Page ↗</a><div class="gap"></div>` : ""}
          <p class="small" style="color:var(--err)">⚠ In your wallet, select the USDT token on the TRON (TRC20) network. Do not change the amount, or the payment won't be confirmed.</p>
          <div class="spinner"></div><p class="muted small">Checking automatically every 5 seconds...</p>
          <details style="text-align:left" class="muted small"><summary>📋 Open your wallet manually</summary><p>1) Open your wallet app.<br>2) Select USDT on the TRON (TRC20) network.<br>3) Paste the address and the exact amount: ${esc(amt)} ${coin}.</p></details>
          <button class="btn dark sm" id="pw-cancel">Cancel</button></div>`;
      } else if (p.state === "success") payBlock = `<div class="card gold center"><h3>✅ Payment Confirmed!</h3><p class="muted">Credits added to your account.</p><div class="gap"></div><button class="btn" data-action="seller">Go to Seller Dashboard</button><div class="gap"></div><button class="btn dark sm" id="pw-reset">Close</button></div>`;
      else if (p.state === "error") payBlock = `<div class="err">${esc(p.msg)}</div><button class="btn" id="pw-reset">Try Again</button>`;
      else payBlock = `<button class="btn" id="pw-buy">${S.user ? (isAdmin() ? "👑 Admin: Get " + PACK_CREDITS[BUSINESS_PLANS[sel].id] + " credits (no payment)" : "BUY · $" + BUSINESS_PLANS[sel].price) : "LOG IN TO BUY"}</button>`;
    }
    return `<div class="screen">${top("PREMIUM")}
    <div class="center"><div style="font-size:40px">⭐</div><div class="small" style="letter-spacing:2px;font-weight:800;color:var(--gold)">WEARAI PREMIUM</div>
      <h2 style="margin:8px 0">Unlock Your Complete Fashion Studio</h2><p class="muted">Gain unrestricted styling capabilities, premium fits, and limitless virtual styling.</p></div>
    <div class="gap"></div>
    <div class="tabs"><button data-tab="0" class="${tab === 0 ? "on" : ""}">Buyer</button><button data-tab="1" class="${tab === 1 ? "on" : ""}">For Business</button></div>
    <div class="card">${feats.map((f) => `<div class="feat"><i>✓</i>${f}</div>`).join("")}</div>
    ${tab === 0 ? `<div class="card gold"><h3>🎟️ Have a referral code?</h3><p class="muted">Ask the store you shop with for a WearAI code.</p><div class="gap"></div>
      <div class="row"><input class="input" id="pw-code" placeholder="Enter Code" style="text-transform:uppercase"><button class="btn" style="flex:0 0 110px" id="pw-redeem">Redeem</button></div><div id="pw-msg"></div></div>
      <button class="btn ghost" data-go="home">NOT NOW, KEEP FREE ACCESS</button>`
      : `<h3 style="color:var(--gold)">Business Photo Plans</h3>
      <div class="muted small" style="margin:0 0 10px">Starter packs</div>
      ${BUSINESS_PLANS.slice(0, 4).map((pl, i) => `<div class="plan ${sel === i ? "on" : ""}" data-plan="${i}"><div><b>${pl.title}</b><div class="muted small">${PACK_CREDITS[pl.id]} credits</div></div><div class="price">$${pl.price}</div></div>`).join("")}
      <div class="muted small" style="margin:18px 0 10px">High-volume packs</div>
      ${BUSINESS_PLANS.slice(4).map((pl, i) => { const ix = i + 4; return `<div class="plan ${sel === ix ? "on" : ""}" data-plan="${ix}"><div><b>${pl.title}</b><div class="muted small">${PACK_CREDITS[pl.id]} credits</div></div><div class="price">$${pl.price}</div></div>`; }).join("")}
      <div class="gap"></div>${payBlock}`}
  </div>${nav("")}`;
  };

  V.seller = () => {
    const s = S.seller;
    if (!s) return `<div class="screen">${top("SELLER DASHBOARD")}<div class="center" style="margin-top:80px"><div class="spinner"></div></div></div>${nav("seller")}`;
    const link = s.publicKey ? REFERRAL_LINK_BASE + s.publicKey : "";
    const ls = S.linkStatus;
    return `<div class="screen">${top("SELLER DASHBOARD")}
    <div class="card gold"><div class="row" style="justify-content:space-between"><div style="flex:1"><div class="muted small">Available Credits</div><div style="font-size:34px;font-weight:800;color:var(--gold-l)">${s.credits}</div></div>
      <button class="btn ghost sm" style="flex:0 0 auto" id="s-sync">⟳ Refresh Sync</button></div>
      <div class="gap"></div><button class="btn" data-go="paywall" data-biz="1">💎 Buy a Pack</button></div>

    <div class="card"><h3>🔗 YOUR REFERRAL LINK</h3>
      ${link ? `<p class="muted">Put this link on your site. Any buyer who opens it gets one referral code, taken from your available credits.</p>
        <div class="addr" style="font-size:12px">${esc(link)}</div>
        ${ls && ls.success !== false ? `<p class="small" style="color:var(--gold)">${ls.openCodes > 0 ? `${ls.openCodes} of ${ls.batchSize || 10} codes ready on your link` : `Your link is refilling. It tops itself back up to ${ls.batchSize || 10} codes.`}</p>` : ""}
        <div class="row"><button class="btn sm" id="s-copylink">COPY LINK</button><button class="btn ghost sm" id="s-sharelink">SHARE LINK</button></div>`
      : `<p class="muted">${s.credits > 0 ? "Setting up your link. Tap Refresh Sync to try again." : "Your link appears here after you buy a pack."}</p>`}
    </div>

    <div class="card"><h3>🏷️ Your Page ID (printed on photos)</h3><p class="muted">This ID appears at the bottom of all try-on photos generated by your buyers.</p>
      <div class="row"><input class="input" id="s-handle" placeholder="ID: @myshop" value="${esc(s.handle)}"><button class="btn" style="flex:0 0 100px" id="s-savehandle">Save</button></div></div>

    <div class="card"><h3>🎟️ Referral Codes</h3>
      ${S.sellerTestMode ? `<p class="muted">Free test mode: referral codes are disabled. Buy a pack to generate codes.</p>` : ""}
      <button class="btn" id="s-gen" ${S.sellerTestMode ? "disabled" : ""}>GENERATE 30 CODES (30 CREDITS)</button>
      <div id="s-msg"></div><div class="gap"></div>
      <div class="muted small" style="margin-bottom:8px">Generated Codes (${S.codes.length})</div>
      ${S.codes.slice(0, 200).map((c) => `<div class="codeitem"><div><div class="code">${esc(c.code)}</div><div class="muted small">Created: ${c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "-"}</div></div>
        <div class="row" style="flex:0 0 auto;gap:6px"><span class="badge ${c.isUsed ? "used" : "ok"}">${c.isUsed ? "USED" : "ACTIVE"}</span>${c.isUsed ? "" : `<button class="iconbtn" style="width:34px;height:34px" data-copycode="${esc(c.code)}">⧉</button>`}</div></div>`).join("") || `<p class="muted small">No codes yet.</p>`}
    </div>

    <div class="card"><h3>🎁 Free Test (${S.sellerFreeTestRemaining} tries left)</h3><p class="muted">Experience the full flow like your customers: upload your photo, add clothing, use the camera — free.</p><div class="gap"></div>
      <button class="btn ghost" data-action="free-test-biz" ${S.sellerFreeTestRemaining > 0 ? "" : "disabled"}>${S.sellerFreeTestRemaining > 0 ? "Start Free Test" : "Your free test is finished. Buy a pack to continue."}</button></div>
  </div>${nav("seller")}`;
  };

  V.settings = () => `<div class="screen">${top("SETTINGS")}
    ${S.user ? `<div class="card"><div class="muted small">Signed in as</div><b>${esc(S.user.email || S.user.displayName || S.user.uid)}</b>${isAdmin() ? ` <span class="badge ok">ADMIN</span>` : ""}</div>` : `<button class="btn" data-go="login">Log In / Sign Up</button><div class="gap"></div>`}
    <div class="card">
      <div class="list-row"><div><b>Dark Mode</b><div class="muted small">Switch between light and dark theme</div></div><button class="toggle ${document.body.classList.contains("light") ? "" : "on"}" id="st-dark"></button></div>
      <div class="list-row"><div><b>Saved Looks</b><div class="muted small">Stored on this device</div></div><button class="btn ghost sm" style="width:auto" data-go="history">Open</button></div>
      <div class="list-row"><div><b>Contact Us</b><div class="muted small">${FEEDBACK_EMAIL}</div></div><a class="btn ghost sm" style="width:auto" href="mailto:${FEEDBACK_EMAIL}">Email</a></div>
      <div class="list-row"><div><b>Android App</b><div class="muted small">Native app for Android phones</div></div><a class="btn android sm" style="width:auto" href="#" data-apk>Download</a></div>
    </div>
    ${S.user ? `<button class="btn ghost" id="st-logout" style="color:var(--err);border-color:rgba(239,83,80,.5)">LOG OUT</button>` : ""}
    <footer class="foot">WearAI Web · for iPhone, iPad & desktop</footer>
  </div>${nav("settings")}`;

  V.history = () => `<div class="screen">${top("SAVED LOOKS")}<div id="hist-full" class="history"></div></div>${nav("")}`;

  // ---------- Router ----------
  let cur = "";
  const PROTECTED = ["seller"]; // needs login
  function route() { return (location.hash.replace(/^#\/?/, "") || (prefs.get("onboarded", false) ? "home" : "onboarding")).split("?")[0]; }
  function render() {
    cur = route();
    if (!V[cur]) cur = "home";
    if (PROTECTED.includes(cur) && S.authReady && !S.user) { S.pending = { type: "go", to: cur }; return go("login"); }
    if (cur === "tryon" && !canTryOn()) return go("paywall");
    if (cur === "result" && !S.resultImg) return go("home");
    $("#app").innerHTML = V[cur]();
    window.scrollTo(0, 0);
    bind();
  }
  window.addEventListener("hashchange", render);

  async function afterLogin() {
    await loadUserProfile();
    const p = S.pending; S.pending = null;
    if (p && p.type === "buy") { V.paywall.tab = 1; go("paywall"); return createPayment(p.plan); }
    if (p && p.type === "free-test-biz") { startFreeTest(); return go("tryon"); }
    if (p && p.type === "go") return go(p.to);
    if (p && p.type === "tryon") return go("tryon");
    go("home");
  }
  function startFreeTest() { S.sellerTestMode = true; S.sellerPreview = true; }

  // ---------- Bindings ----------
  function bind() {
    document.querySelectorAll("[data-go]").forEach((el) => (el.onclick = (e) => { e.preventDefault(); if (el.dataset.biz) V.paywall.tab = 1; go(el.dataset.go); }));
    document.querySelectorAll("[data-back]").forEach((el) => (el.onclick = back));
    document.querySelectorAll("[data-apk]").forEach((el) => (el.onclick = (e) => {
      e.preventDefault();
      if (isIOS()) {
        sheet(`<h3>🤖 Android app</h3><p class="muted">The APK only installs on Android phones. On iPhone you're already in the right place: this website is the full WearAI app. Tip: <b>Share → Add to Home Screen</b>.</p><div class="gap"></div><button class="btn dark sm" id="apk-copy">Copy Android download link</button>`);
        $("#apk-copy").onclick = () => copy(new URL(apkUrl, location.origin).href, "Link copied!");
        return;
      }
      location.href = apkUrl;
    }));
    document.querySelectorAll("[data-action]").forEach((el) => (el.onclick = (e) => { e.preventDefault(); actions[el.dataset.action](); }));
    const b = binders[cur]; if (b) b();
  }

  const actions = {
    "new-tryon"() {
      if (!S.user) { S.pending = { type: "tryon" }; return go("login"); }
      S.personImg = null; S.clothing = []; S.resultImg = null; S.measurements = {};
      go(canTryOn() ? "tryon" : "paywall");
    },
    "ai-tryon"() { go(canTryOn() ? "tryon" : "paywall"); },
    "free-test"() { startFreeTest(); go("tryon"); },
    "free-test-biz"() {
      if (!S.user) { S.pending = { type: "free-test-biz" }; return go("login"); }
      startFreeTest(); go("tryon");
    },
    seller() { if (!S.user) { S.pending = { type: "go", to: "seller" }; return go("login"); } go("seller"); },
    feedback() {
      sheet(`<h3>Share your feedback</h3><p class="muted">You're experiencing our first partner release. Your feedback directly shapes the final experience.</p><textarea id="fb-t" class="input" style="height:120px;padding:12px" placeholder="Tell us what you think..."></textarea><div class="gap"></div><button class="btn" id="fb-send">Send Feedback</button>`);
      $("#fb-send").onclick = () => { location.href = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("WearAI Web Feedback")}&body=${encodeURIComponent($("#fb-t").value)}`; };
    },
  };

  const binders = {
    onboarding() { $("#ob-start").onclick = () => { prefs.set("onboarded", true); go("home"); }; },

    login() {
      document.querySelectorAll("[data-mode]").forEach((el) => (el.onclick = () => { V.login.mode = el.dataset.mode; render(); }));
      const msg = (t, ok) => ($("#l-msg").innerHTML = `<div class="${ok ? "okmsg" : "err"}">${esc(t)}</div>`);
      $("#l-go").onclick = async () => {
        if (!firebaseOk) return msg("Login is not configured yet.");
        const email = $("#l-email").value.trim().toLowerCase(), pass = $("#l-pass").value;
        if (!email || !pass) return msg("Please enter email and password.");
        $("#l-go").disabled = true;
        try {
          if ((V.login.mode || "login") === "login") await auth.signInWithEmailAndPassword(email, pass);
          else {
            const name = ($("#l-name") && $("#l-name").value.trim()) || "User";
            const cred = await auth.createUserWithEmailAndPassword(email, pass);
            try { await cred.user.updateProfile({ displayName: name }); } catch (_) {}
            try {
              await db.collection("users").doc(cred.user.uid).set({ uid: cred.user.uid, name, email, phoneNumber: "", freeUsesRemaining: 3, isSubscribed: false, createdAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
            } catch (_) {}
          }
        } catch (e) {
          const code = e.code || "";
          msg(code.includes("email-already-in-use") ? "This email is already registered. Please use the Log In tab with your password."
            : code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found") ? "Wrong email or password."
            : code.includes("weak-password") ? "Password should be at least 6 characters." : e.message);
          $("#l-go").disabled = false;
        }
      };
      if ($("#l-reset")) $("#l-reset").onclick = async () => {
        const email = $("#l-email").value.trim(); if (!email) return msg("Enter your email first.");
        try { await auth.sendPasswordResetEmail(email); msg("Password reset email sent.", true); } catch (e) { msg(e.message); }
      };
      $("#l-google").onclick = async () => {
        if (!firebaseOk) return msg("Login is not configured yet.");
        const prov = new firebase.auth.GoogleAuthProvider();
        try { await auth.signInWithPopup(prov); }
        catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") auth.signInWithRedirect(prov); else msg(e.message); }
      };
    },

    async home() {
      const r = $("#h-redeem");
      if (r) r.onclick = async () => {
        r.disabled = true; const res = await redeemCode($("#h-code").value);
        $("#h-msg").innerHTML = `<div class="${res.ok ? "okmsg" : "err"}">${esc(res.msg)}</div>`; r.disabled = false;
        if (res.ok) setTimeout(render, 1200);
      };
      const looks = await listLooks(); const h = $("#h-history"); if (!h) return;
      $("#h-count").textContent = looks.length + " looks";
      h.innerHTML = looks.length ? looks.slice(0, 6).map((l) => `<img src="${l.img}" data-look="${l.id}">`).join("") : `<p class="muted small" style="grid-column:1/-1">No looks saved yet. Create a new outfit and save it to build your exclusive luxury wardrobe log here.</p>`;
      h.querySelectorAll("[data-look]").forEach((el) => (el.onclick = () => openLook(looks.find((l) => String(l.id) === el.dataset.look))));
    },

    tryon() {
      const setPerson = async (cap) => { const d = await pickFile({ capture: cap }); if (d) { S.personImg = d; render(); } };
      $("#t-person").onclick = () => setPerson(false);
      $("#t-person-gal").onclick = () => setPerson(false);
      $("#t-person-cam").onclick = () => setPerson(true);
      const add = $("#t-add"); if (add) add.onclick = async () => { const d = await pickFile(); if (d) openClothingChoice(d); };
      document.querySelectorAll("[data-rm]").forEach((el) => (el.onclick = () => { S.clothing.splice(Number(el.dataset.rm), 1); render(); }));
      document.querySelectorAll("[data-m]").forEach((el) => (el.oninput = () => (S.measurements[el.dataset.m] = el.value)));
      const scan = $("#t-scan"); if (scan) scan.onclick = async () => { const d = await pickFile({ capture: true }); if (d) sheet(`<h3>📏 Size reference captured</h3><img src="${d}" style="width:100%;max-height:260px;object-fit:contain;border-radius:14px;margin:10px 0"><p class="muted">Keep the AA battery (50.5 mm) or 30 cm ruler visible in your full-body photo. The reference helps WearAI estimate your proportions.</p>`); };
      $("#t-camhelp").onclick = (e) => { e.preventDefault(); sheet(`<h3>Why a battery or ruler?</h3><p class="muted">Please hold an AA battery (exactly 50.5 mm) or a 30 cm ruler (exactly 300 mm) in your hand, aligned with your body. This gives the AI a real-world size reference to measure the clothing and your body.</p>`); };
      $("#t-mhelp").onclick = (e) => { e.preventDefault(); sheet(`<h3>Important</h3><p class="muted">AI uses the AA battery (50.5 mm) or 30 cm ruler (300 mm) size to detect your body measurements. Some parts may be covered by your current clothing, so entering measurements here makes size matching more accurate.</p>`); };
      $("#t-gen").onclick = () => {
        if (!S.personImg) return toast("Please upload your full body photo!");
        if (!S.clothing.length) return toast("Please add at least one clothing photo!");
        generateTryOn();
      };
    },

    processing() { const r = $("#p-retry"); if (r) r.onclick = () => { S.genError = null; generateTryOn(); }; },

    result() {
      $("#r-save").onclick = async () => { try { await saveLook(S.resultImg); toast("Saved to your looks ✨"); } catch (_) { toast("Could not save."); } };
      $("#r-share").onclick = () => shareImage(S.resultImg);
      $("#r-another").onclick = () => { S.personImg = null; S.clothing = []; S.resultImg = null; go("home"); };
    },

    paywall() {
      document.querySelectorAll("[data-tab]").forEach((el) => (el.onclick = () => { V.paywall.tab = Number(el.dataset.tab); render(); }));
      document.querySelectorAll("[data-plan]").forEach((el) => (el.onclick = () => { if (S.pay.state === "waiting") return; V.paywall.sel = Number(el.dataset.plan); render(); }));
      const buy = $("#pw-buy"); if (buy) buy.onclick = () => createPayment(BUSINESS_PLANS[V.paywall.sel || 0]);
      const cancel = $("#pw-cancel"); if (cancel) cancel.onclick = () => { clearInterval(pollTimer); S.pay = { state: "idle" }; render(); };
      const reset = $("#pw-reset"); if (reset) reset.onclick = () => { S.pay = { state: "idle" }; render(); };
      const ca = $("#pw-caddr"); if (ca) ca.onclick = () => copy(S.pay.addr, "Address copied!");
      const cm = $("#pw-camt"); if (cm) cm.onclick = () => copy(String(S.pay.amount), "Amount copied! Paste it in your wallet.");
      const rd = $("#pw-redeem");
      if (rd) rd.onclick = async () => {
        rd.disabled = true; const res = await redeemCode($("#pw-code").value);
        $("#pw-msg").innerHTML = `<div class="${res.ok ? "okmsg" : "err"}">${esc(res.msg)}</div>${res.ok ? `<button class="btn" data-action="ai-tryon">Go to AI Try-On</button>` : ""}`;
        rd.disabled = false; bind();
      };
    },

    seller() {
      if (!S.seller) { loadSellerProfile().then(loadCodes).then(() => cur === "seller" && render()); return; }
      $("#s-sync").onclick = async () => { $("#s-sync").disabled = true; await loadSellerProfile(); await loadCodes(); render(); toast("Synced"); };
      const cl = $("#s-copylink"); if (cl) cl.onclick = () => copy(REFERRAL_LINK_BASE + S.seller.publicKey, "Link Copied!");
      const sl = $("#s-sharelink"); if (sl) sl.onclick = () => { const url = REFERRAL_LINK_BASE + S.seller.publicKey; navigator.share ? navigator.share({ title: "Share your WearAI referral link", url }).catch(() => {}) : copy(url, "Link Copied!"); };
      $("#s-savehandle").onclick = async () => {
        const h = $("#s-handle").value.trim().replace(/^@/, "");
        try { await db.collection("sellers").doc(S.user.uid).set({ uid: S.user.uid, email: S.user.email || "", socialPlatform: "instagram", socialHandle: h, instagramPageId: h }, { merge: true }); S.seller.handle = h; toast("Saved"); } catch (e) { toast(e.message); }
      };
      document.querySelectorAll("[data-copycode]").forEach((el) => (el.onclick = () => copy(el.dataset.copycode, "Code Copied!")));
      $("#s-gen").onclick = async () => {
        const m = (t, ok) => ($("#s-msg").innerHTML = `<div class="${ok ? "okmsg" : "err"}">${esc(t)}</div>`);
        if (S.seller.credits <= 0) return m("To receive referral codes, you must buy a pack.");
        if (S.seller.credits < 30) return m("At least 30 credits are required to generate a batch.");
        $("#s-gen").disabled = true; $("#s-gen").textContent = "GENERATING 30 CODES…";
        const r = await api("/api/generate-code", { method: "POST", authed: true, body: { count: 30 } });
        if (r.ok && r.data.success) { await loadSellerProfile(); await loadCodes(); render(); toast((r.data.count || 30) + " referral codes generated."); }
        else { $("#s-gen").disabled = false; $("#s-gen").textContent = "GENERATE 30 CODES (30 CREDITS)"; m(r.data.error || "Failed to generate 30 codes."); }
      };
    },

    settings() {
      $("#st-dark").onclick = () => { const isLight = document.body.classList.toggle("light"); prefs.set("dark_theme", !isLight); render(); };
      const lo = $("#st-logout"); if (lo) lo.onclick = async () => { await auth.signOut(); S.profile = null; S.seller = null; S.codes = []; prefs.set("onboarded", false); go("onboarding"); };
    },

    async history() {
      const looks = await listLooks(); const h = $("#hist-full");
      h.innerHTML = looks.length ? looks.map((l) => `<img src="${l.img}" data-look="${l.id}">`).join("") : `<p class="muted" style="grid-column:1/-1">No looks saved yet.</p>`;
      h.querySelectorAll("[data-look]").forEach((el) => (el.onclick = () => openLook(looks.find((l) => String(l.id) === el.dataset.look))));
    },
  };

  function openLook(look) {
    if (!look) return;
    sheet(`<img src="${look.img}" style="width:100%;border-radius:16px"><div class="gap"></div><div class="row"><button class="btn ghost sm" id="lk-share">📤 Share</button><button class="btn ghost sm" id="lk-del" style="color:var(--err)">🗑 Delete</button></div>`);
    $("#lk-share").onclick = () => shareImage(look.img);
    $("#lk-del").onclick = async () => { await deleteLook(look.id); $("#modal-root").innerHTML = ""; render(); };
  }
  async function shareImage(dataUrl) {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], "wearai-look.jpg", { type: "image/jpeg" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: "My WearAI look" });
    } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = dataUrl; a.download = "wearai-look.jpg"; a.click();
  }

  // ---------- Boot ----------
  if (prefs.get("dark_theme", true) === false) document.body.classList.add("light");
  if (firebaseOk) {
    auth.getRedirectResult().catch(() => {});
    auth.onAuthStateChanged(async (u) => {
      const wasLoggedOut = !S.user;
      S.user = u; S.authReady = true;
      if (u) {
        if (wasLoggedOut && route() === "login") return afterLogin();
        await loadUserProfile();
      }
      render();
    });
  } else { S.authReady = true; }
  render();
})();
