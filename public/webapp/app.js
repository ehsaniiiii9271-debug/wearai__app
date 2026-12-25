/* ==========================================================================
   WearAI Web — a faithful web port of the WearAI Android app.
   --------------------------------------------------------------------------
   Why this file exists: the Android app is the reference product. iPhone and
   iPad users cannot install the APK, so the same screens, the same Firestore
   documents and the same Vercel endpoints are driven from here. Route names
   mirror the Compose NavGraph ("onboarding", "login", "home", "ai_try_on",
   "tryon_step1", "tryon_step2", "processing", "result", "paywall",
   "seller_dashboard", "scanner", "signature_wall", "wall", "settings") so the
   two codebases can be read side by side.

   Shared with the APK: Firebase project fitai-503ad, Firestore collections
   sellers/{uid}, users/{uid}, referral_codes/{code}, wall_signatures/{uid},
   the /api/* routes, and the public /r?pk= referral link.
   ========================================================================== */
(function () {
  'use strict';

  /* ======================================================================== */
  /* 1. Config — the Kotlin constants these values come from are named below  */
  /* ======================================================================== */

  const FC = window.WEARAI_FIREBASE_CONFIG || {};
  // Admin status is not a client-side constant any more: it is asked of
  // /api/whoami and cached on S.isAdmin. The old arrays lived in a public
  // config file, so anyone could read the owner's address out of the page.
  const FEEDBACK_EMAIL = window.WEARAI_FEEDBACK_EMAIL || 'we.wearai@gmail.com';
  const APK_FALLBACK = window.WEARAI_APK_FALLBACK || '/wearAi.v.1.3.apk';

  const API = '';                                          // same origin as this Vercel domain
  const REFERRAL_LINK_BASE = location.origin + '/r?pk=';    // AppConfig.REFERRAL_LINK_BASE
  const FREE_USES_DEFAULT = 3;                             // UserProfile.freeUsesRemaining
  const FREE_TEST_START = 3;                               // prefs "seller_free_test_remaining"
  const FREE_TRIAL_MAX_CLOTHING = 5;                       // FreeTrialPolicy
  const MAX_CLOTHING = 5;                                  // AITryOnScreen maxClothingPhotos
  const CODE_BATCH = 100;                                  // generate-code.js BATCH_SIZE
  // The $5 Test Pack grants only 5 credits. A 30-credit floor used to block
  // those 5 codes from ever being minted. /api/generate-code already caps the
  // batch at min(requested, credits, 100), so any positive balance works.
  const CODE_MIN_CREDITS = 1;

  // Low-credit alert line: ~2% of what the seller bought, never below 5.
  // $30 pack -> 5 credits, $1,000,000 -> 20,000 credits.
  function lowCreditThreshold(total) {
    return Math.max(5, Math.round((Number(total) || 0) * 0.02));
  }

  // HomeScreen.homeBusinessPlans / homeBulkPlans
  const BUSINESS_PLANS = [
    { id: 'pack_1', title: 'Pack 1: 20 Codes', price: '$20', amount: '20' },
    { id: 'pack_2', title: 'Pack 2: 40 Codes', price: '$40', amount: '40' },
    { id: 'pack_3', title: 'Pack 3: 70 Codes', price: '$70', amount: '70' },
    { id: 'pack_4', title: 'Pack 4: 120 Codes', price: '$120', amount: '120' }
  ];
  // Slider tab. Each tier is a price range; codes are one per dollar, the same
  // ratio every existing pack already uses ($300 -> 300 codes).
  const SLIDER_TIERS = [
    { id: 'slider_tier_1', min: 5000, max: 50000, step: 500 },
    { id: 'slider_tier_2', min: 70000, max: 300000, step: 1000 },
    { id: 'slider_tier_3', min: 500000, max: 5000000, step: 10000 }
  ];

  // Shown by the Contact us button on the Slider tab, and the same address the
  // Settings screen already lists.
  const CONTACT_EMAIL = 'we.wearai@gmail.com';

  const BULK_PLANS = [
    { id: 'bulk_300', title: '300 Codes', price: '$300', amount: '300' },
    { id: 'bulk_500', title: '500 Codes', price: '$500', amount: '500' },
    { id: 'bulk_700', title: '700 Codes', price: '$700', amount: '700' },
    { id: 'bulk_1000', title: '1,000 Codes', price: '$1,000', amount: '1000' },
    { id: 'bulk_1500', title: '1,500 Codes', price: '$1,500', amount: '1500' },
    { id: 'bulk_3000', title: '3,000 Codes', price: '$3,000', amount: '3000' }
  ];
  // The old "Free Trial" card is now a paid Test Pack: $5 buys 5 real referral
  // codes AND keeps the whole buyer/seller preview that the free card used to
  // unlock. Same pack id must exist in /api and /api/admin-add-test-credits.
  const TEST_PACK = { id: 'test_5', price: 5, codes: 5 };

  // PaywallScreen.businessPlans (titles come from strings.xml pack_*_title)
  const PAYWALL_PLANS = [
    { id: 'pack_1', title: 'Pack 1: 10 Codes', price: '$20' },
    { id: 'pack_2', title: 'Pack 2: 25 Codes', price: '$40' },
    { id: 'pack_3', title: 'Pack 3: 50 Codes', price: '$70' },
    { id: 'pack_4', title: 'Pack 4: 120 Codes', price: '$120' }
  ];


  // AdminHelper.getExpectedCreditsForPack
  const PACK_CREDITS = {
    test_5: 5,
    pack_1: 20, pack_2: 40, pack_3: 70, pack_4: 120,
    bulk_300: 500, bulk_500: 1000, bulk_700: 1600,
    bulk_1000: 3000, bulk_1500: 5000, bulk_3000: 15000
  };

  const PLATFORMS = ['Instagram', 'YouTube', 'TikTok', 'Telegram', 'WhatsApp', 'Twitter / X', 'Facebook', 'Snapchat', 'Website'];

  // SettingsScreen.languageOptions
  const LANGUAGES = [
    { name: 'System Default', code: 'system' },
    { name: 'English', code: 'en' },
    { name: 'Español', code: 'es' },
    { name: 'Français', code: 'fr' },
    { name: 'Deutsch', code: 'de' },
    { name: 'العربية', code: 'ar' },
    { name: 'Türkçe', code: 'tr' }
  ];

  /* ------------------------------------------------------------------------ */
  /* i18n                                                                      */
  /* ------------------------------------------------------------------------ */
  // t(key, english) returns a translation when one exists and the English
  // literal otherwise. That fallback is the whole safety property: a screen
  // that has not been translated yet cannot break, it just reads in English.
  // Nothing here can throw for a missing key, so translations can be added one
  // screen at a time without touching the screens that already work.

  const RTL_LANGS = ['ar', 'fa', 'he', 'ur'];

  const TRANSLATIONS = {
    // English is the source: the literals in the code already are English.
    en: {},

    es: {
      'tryon.termsShort': 'Acepto: las fotos se envían a servidores de IA',
      'tryon.termsFull': 'WearAI no se responsabiliza de las fotos que subes o recibes. Para crear la imagen, tus fotos se envían a servidores de IA de terceros (AvalAI, OpenAI, Google Gemini, WaveSpeed). WearAI no las almacena en sus propios servidores y no tiene acceso a las copias procesadas allí.',
      'tryon.termsAccept': 'Acepto los términos',
      'tryon.termsNeed': 'Primero acepta los términos.',
      'settings.title': 'Ajustes',
      'settings.darkMode': 'Modo oscuro',
      'settings.darkModeDesc': 'Cambiar entre tema claro y oscuro',
      'settings.language': 'Idioma de la app',
      'settings.languageDesc': 'Selecciona tu idioma preferido',
      'settings.apk': 'Descargar la app de Android',
      'settings.apkDesc': 'Obtén el APK nativo de WearAI para Android.',
      'settings.contact': 'Contáctanos',
      'settings.update': 'Buscar actualizaciones',
      'settings.updateDesc': 'Comprueba si hay una versión más reciente',
      'settings.logout': 'CERRAR SESIÓN',
      'settings.langSet': 'Idioma cambiado a'
    },

    fr: {
      'tryon.termsShort': 'J\'accepte : les photos sont envoyées à des serveurs d\'IA',
      'tryon.termsFull': 'WearAI décline toute responsabilité concernant les photos que vous téléversez ou recevez. Pour créer l\'image, vos photos sont envoyées à des serveurs d\'IA tiers (AvalAI, OpenAI, Google Gemini, WaveSpeed). WearAI ne les stocke pas sur ses propres serveurs et n\'a pas accès aux copies traitées.',
      'tryon.termsAccept': 'J\'accepte les conditions',
      'tryon.termsNeed': 'Veuillez d\'abord accepter les conditions.',
      'settings.title': 'Réglages',
      'settings.darkMode': 'Mode sombre',
      'settings.darkModeDesc': 'Basculer entre thème clair et sombre',
      'settings.language': "Langue de l'application",
      'settings.languageDesc': 'Choisissez votre langue préférée',
      'settings.apk': "Télécharger l'application Android",
      'settings.apkDesc': "Obtenez l'APK natif WearAI pour Android.",
      'settings.contact': 'Contactez-nous',
      'settings.update': 'Rechercher une mise à jour',
      'settings.updateDesc': 'Vérifiez si une version plus récente est disponible',
      'settings.logout': 'SE DÉCONNECTER',
      'settings.langSet': 'Langue définie sur'
    },

    de: {
      'tryon.termsShort': 'Ich stimme zu: Fotos werden an KI-Server gesendet',
      'tryon.termsFull': 'WearAI übernimmt keine Verantwortung für die Fotos, die du hochlädst oder erhältst. Zur Erstellung des Bildes werden deine Fotos an KI-Server von Drittanbietern (AvalAI, OpenAI, Google Gemini, WaveSpeed) gesendet. WearAI speichert sie nicht auf eigenen Servern und hat keinen Zugriff auf die dort verarbeiteten Kopien.',
      'tryon.termsAccept': 'Ich akzeptiere die Bedingungen',
      'tryon.termsNeed': 'Bitte akzeptiere zuerst die Bedingungen.',
      'settings.title': 'Einstellungen',
      'settings.darkMode': 'Dunkelmodus',
      'settings.darkModeDesc': 'Zwischen hellem und dunklem Design wechseln',
      'settings.language': 'App-Sprache',
      'settings.languageDesc': 'Wähle deine bevorzugte Sprache',
      'settings.apk': 'Android-App herunterladen',
      'settings.apkDesc': 'Hol dir die native WearAI-APK für Android.',
      'settings.contact': 'Kontakt',
      'settings.update': 'Nach Updates suchen',
      'settings.updateDesc': 'Prüfe, ob eine neuere Version verfügbar ist',
      'settings.logout': 'ABMELDEN',
      'settings.langSet': 'Sprache gesetzt auf'
    },

    ar: {
      'tryon.termsShort': 'أوافق: تُرسل الصور إلى خوادم الذكاء الاصطناعي',
      'tryon.termsFull': 'WearAI غير مسؤولة عن الصور التي ترفعها أو تستلمها. لإنشاء الصورة، تُرسل صورك إلى خوادم ذكاء اصطناعي تابعة لجهات خارجية (AvalAI وOpenAI وGoogle Gemini وWaveSpeed). لا تحتفظ WearAI بها على خوادمها ولا تستطيع الوصول إلى النسخ المعالجة هناك.',
      'tryon.termsAccept': 'أوافق على الشروط',
      'tryon.termsNeed': 'يرجى الموافقة على الشروط أولاً.',
      'settings.title': 'الإعدادات',
      'settings.darkMode': 'الوضع الداكن',
      'settings.darkModeDesc': 'التبديل بين المظهر الفاتح والداكن',
      'settings.language': 'لغة التطبيق',
      'settings.languageDesc': 'اختر لغتك المفضلة',
      'settings.apk': 'تنزيل تطبيق أندرويد',
      'settings.apkDesc': 'احصل على تطبيق WearAI الأصلي لأجهزة أندرويد.',
      'settings.contact': 'تواصل معنا',
      'settings.update': 'التحقق من التحديثات',
      'settings.updateDesc': 'تحقق من توفر إصدار أحدث',
      'settings.logout': 'تسجيل الخروج',
      'settings.langSet': 'تم تغيير اللغة إلى'
    },

    tr: {
      'tryon.termsShort': 'Kabul ediyorum: fotoğraflar yapay zekâ sunucularına gönderilir',
      'tryon.termsFull': 'WearAI, yüklediğiniz veya aldığınız fotoğraflardan sorumlu değildir. Görseli oluşturmak için fotoğraflarınız üçüncü taraf yapay zekâ sunucularına (AvalAI, OpenAI, Google Gemini, WaveSpeed) gönderilir. WearAI bunları kendi sunucularında saklamaz ve orada işlenen kopyalara erişemez.',
      'tryon.termsAccept': 'Şartları kabul ediyorum',
      'tryon.termsNeed': 'Lütfen önce şartları kabul edin.',
      'settings.title': 'Ayarlar',
      'settings.darkMode': 'Karanlık Mod',
      'settings.darkModeDesc': 'Açık ve koyu tema arasında geçiş yap',
      'settings.language': 'Uygulama Dili',
      'settings.languageDesc': 'Tercih ettiğin dili seç',
      'settings.apk': 'Android Uygulamasını İndir',
      'settings.apkDesc': "Android telefonlar için yerel WearAI APK'sını edin.",
      'settings.contact': 'Bize Ulaşın',
      'settings.update': 'Güncellemeyi Kontrol Et',
      'settings.updateDesc': 'Daha yeni bir sürüm olup olmadığını kontrol et',
      'settings.logout': 'ÇIKIŞ YAP',
      'settings.langSet': 'Dil şu şekilde ayarlandı:'
    }
  };

  function activeLang() {
    const saved = S.lang || 'system';
    if (saved !== 'system') return saved;
    const browser = String(navigator.language || 'en').slice(0, 2).toLowerCase();
    return LANGUAGES.some((l) => l.code === browser) ? browser : 'en';
  }

  // Never throws, never returns undefined: an unknown key falls back to the
  // English literal the caller passed in.
  function t(key, english) {
    const dict = TRANSLATIONS[activeLang()];
    const value = dict && dict[key];
    return typeof value === 'string' && value ? value : english;
  }

  // Arabic reads right to left; the layout has to follow or the text runs off.
  function applyLanguage() {
    const lang = activeLang();
    const rtl = RTL_LANGS.includes(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }

  // SignatureCaptureScreen tiers (Config.kt payment URLs)
  const TIERS = [
    { id: 'standard', price: '$30', url: 'https://nowpayments.io/payment/?iid=4400834463&paymentId=5383912855',
      title: 'Standard Frame - $30', desc: 'Classic white FISKBO frame on the wall' },
    { id: 'vip', price: '$1,000', url: 'https://nowpayments.io/payment/?iid=5259617341&paymentId=4587169000',
      title: 'Icon Gold Frame - $1,000', desc: 'Gold inlay + Golden nail hanging + Larger 1.2x scale' },
    { id: 'super_vip', price: '$10,000', url: 'https://nowpayments.io/payment/?iid=4337637050&paymentId=4925333166',
      title: 'Royal Billboard - $10,000', desc: 'Gigantic scale + Double gold border + Clickable website redirection + Pulse heartbeat animation' }
  ];

  // CardScannerScreen reference objects and their real-world aspect ratios
  const SCAN_MODES = [
    { key: 'battery_aa', label: 'AA Battery', ratio: 50.5 / 14.5, frame: 0.70 },
    { key: 'ruler_30cm', label: '30cm Ruler', ratio: 300 / 30, frame: 0.90 },
    { key: 'a4_paper', label: 'A4 Paper', ratio: 210 / 297, frame: 0.60 }
  ];

  /* ======================================================================== */
  /* 2. Storage — mirrors the app's SharedPreferences ("app_prefs")           */
  /* ======================================================================== */

  const store = {
    get(k, fallback) {
      try { const v = localStorage.getItem('wearai_' + k); return v === null ? fallback : v; }
      catch (e) { return fallback; }
    },
    set(k, v) { try { localStorage.setItem('wearai_' + k, v); } catch (e) { /* private mode */ } },
    del(k) { try { localStorage.removeItem('wearai_' + k); } catch (e) {} },
    bool(k, fallback) { const v = this.get(k, null); return v === null ? fallback : v === '1'; },
    setBool(k, v) { this.set(k, v ? '1' : '0'); },
    int(k, fallback) { const v = parseInt(this.get(k, ''), 10); return Number.isFinite(v) ? v : fallback; }
  };

  /* ======================================================================== */
  /* 3. DOM helpers                                                           */
  /* ======================================================================== */

  // Resolved in boot(). The Firebase SDK and this bundle are loaded as
  // beforeInteractive scripts, which Next injects into <head>, so the body and
  // its mount points do not exist yet when this file is evaluated.
  let appEl = null;
  let toastEl = null;
  let modalEl = null;
  let bannerEl = null;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // Every interpolated value goes through this. Firestore content (page IDs,
  // signatures) is user supplied, so it must never be treated as markup.
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function toast(message, kind) {
    if (!message) return;
    const node = document.createElement('div');
    node.className = 'toast' + (kind ? ' ' + kind : '');
    node.textContent = message;
    toastEl.appendChild(node);
    setTimeout(() => {
      node.style.transition = 'opacity .25s, transform .25s';
      node.style.opacity = '0';
      node.style.transform = 'translateY(8px)';
      setTimeout(() => node.remove(), 260);
    }, 2800);
  }

  function setScreen(html) {
    appEl.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function loadingScreen(label) {
    setScreen(
      '<div class="screen"><div class="screen-body center-col" style="min-height:70vh">' +
      '<div class="pulse" style="width:40px;height:40px;border-width:4px"></div>' +
      '<p class="body-2" style="margin-top:16px">' + esc(label || 'Loading...') + '</p>' +
      '</div></div>'
    );
  }

  function openModal(html, opts) {
    const full = !!(opts && opts.full);
    const extra = (opts && opts.className) ? ' ' + opts.className : '';
    modalEl.innerHTML = '<div class="modal-backdrop' + (full ? ' full' : '') + '">' +
      '<div class="modal' + (full ? ' full' : '') + extra + '">' + html + '</div></div>';
    const backdrop = $('.modal-backdrop', modalEl);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
    return $('.modal', modalEl);
  }
  function closeModal() { modalEl.innerHTML = ''; }

  function alertBox(title, body, okLabel) {
    return new Promise((resolve) => {
      const m = openModal(
        '<h3>' + esc(title) + '</h3><p class="body-2" style="white-space:pre-line">' + esc(body) + '</p>' +
        '<div class="actions"><button class="btn full" id="m-ok">' + esc(okLabel || 'OK') + '</button></div>'
      );
      $('#m-ok', m).onclick = () => { closeModal(); resolve(); };
    });
  }

  function confirmBox(title, body, confirmLabel) {
    return new Promise((resolve) => {
      const m = openModal(
        '<h3>' + esc(title) + '</h3><p class="body-2" style="white-space:pre-line">' + esc(body) + '</p>' +
        '<div class="actions"><button class="btn outline" id="m-no">Cancel</button>' +
        '<button class="btn" id="m-yes">' + esc(confirmLabel || 'OK') + '</button></div>'
      );
      $('#m-no', m).onclick = () => { closeModal(); resolve(false); };
      $('#m-yes', m).onclick = () => { closeModal(); resolve(true); };
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      // iOS Safari refuses the async clipboard outside a user gesture; the
      // textarea trick is the documented fallback.
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (e2) { return false; }
    }
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read that file.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('That file is not a readable image.'));
      img.src = src;
    });
  }

  // The Android app sends Base64 JPEG at quality 80 (uriToBase64). Same here,
  // plus a max edge so a 12 MP phone photo stays under Vercel's body limit.
  async function toJpegBase64(dataUrl, maxEdge) {
    const img = await loadImage(dataUrl);
    const limit = maxEdge || 1400;
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (Math.max(w, h) > limit) {
      const scale = limit / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.8).split('base64,')[1];
  }

  function pickFile(accept, capture) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept || 'image/*';
      if (capture) input.capture = capture;
      input.style.display = 'none';
      document.body.appendChild(input);
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        input.remove();
        resolve(file || null);
      });
      input.click();
    });
  }

  // capture="environment" only means anything to a phone. Every desktop browser
  // ignores it and opens the file dialog, which is why "Take a Photo" looked
  // like a second gallery button. There we open the webcam ourselves.
  function isMobileBrowser() {
    return /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(navigator.userAgent);
  }

  function captureFromWebcam() {
    return new Promise((resolve) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        resolve(null);
        return;
      }

      let stream = null;
      let settled = false;
      const m = openModal(
        '<h3 style="color:#fff;margin:0">Take a Photo</h3>' +
        '<p class="body-3" style="color:rgba(255,255,255,.7);margin:6px 0 12px">Frame yourself, then tap Capture.</p>' +
        '<div style="border-radius:12px;overflow:hidden;background:#000;min-height:200px">' +
        '<video id="wc-video" autoplay playsinline muted style="width:100%;display:block;max-height:52vh;object-fit:cover;background:#000"></video>' +
        '</div>' +
        '<div class="actions"><button class="btn outline plain" id="wc-cancel">Cancel</button>' +
        '<button class="btn" id="wc-shot" disabled>Capture</button></div>'
      );
      m.style.background = '#000';

      const video = $('#wc-video', m);
      const shot = $('#wc-shot', m);

      const stopStream = () => {
        if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
      };
      const finish = (value) => {
        if (settled) return;
        settled = true;
        stopStream();
        closeModal();
        resolve(value);
      };

      $('#wc-cancel', m).onclick = () => finish(null);
      // The backdrop click closes the modal on its own, so stop the camera here
      // too -- otherwise the webcam light stays on after a dismissed dialog.
      const backdrop = $('.modal-backdrop', modalEl);
      if (backdrop) backdrop.addEventListener('click', stopStream);

      shot.onclick = () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 720;
        canvas.height = video.videoHeight || 960;
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.9));
      };

      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
        .then((s) => {
          if (settled) { s.getTracks().forEach((t) => t.stop()); return; }
          stream = s;
          video.srcObject = s;
          shot.disabled = false;
        })
        .catch(() => finish(null)); // no camera, or the user said no
    });
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename || 'wearai.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // navigator.share is the only route to the iOS share sheet from Safari; the
  // download is the honest fallback when it is unavailable.
  async function shareDataUrl(dataUrl, filename) {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], filename || 'wearai.jpg', { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'WearAI look' });
        return true;
      }
    } catch (e) { /* cancelled or unsupported */ }
    downloadDataUrl(dataUrl, filename);
    return false;
  }

  /* ======================================================================== */
  /* 4. State                                                                 */
  /* ======================================================================== */

  const S = {
    route: 'onboarding',
    params: {},
    user: null,
    userProfile: null,
    sellerProfile: null,
    photo: null,
    clothes: [],
    result: null,
    savedLooks: [],
    codes: [],
    wallSigs: [],
    referralMessage: null,
    busy: false,
    // The app's signature look is gold on deep black; the site opens the same
    // way. Anyone who prefers light keeps their saved choice.
    darkTheme: store.bool('dark_theme', true),
    lang: store.get('app_language', 'system'),
    hasUsedReferralCode: store.bool('has_used_referral_code', false),
    sellerPageId: store.get('seller_page_id', ''),
    freeTestRemaining: store.int('seller_free_test_remaining', FREE_TEST_START),
    // Measured from the garment photo, in centimetres. Null until the buyer or
    // seller runs the measurement; the server compares it with the body.
    garmentMeasurements: null,
    // The try-on terms. Kept in localStorage: accepting once is enough, but
    // Generate stays locked until it has been accepted.
    termsAccepted: store.bool('terms_accepted', false),
    termsOpen: false,
    consents: null,
    // Slider tab: the value picked on each tier, and whatever was typed into
    // the custom box. Codes are 1 per dollar.
    sliderValues: [5000, 70000, 500000],
    customPrice: '',
    isSellerTestMode: false,
    isSellerPreview: false,
    pendingPack: null,
    pendingFreeTrial: false,
    pendingAdminCredits: null,
    payment: { state: 'idle' },
    feedbackOpen: false,
    businessInfoOpen: true,
    homeTab: 0,
    homeSubTab: 0,
    businessPlan: 0,
    bulkPlan: 0,
    paywallTab: 0,
    paywallPlan: 0,
    dashboardTab: 0,
    tutorialTab: 0,
    platform: 'Instagram',
    isAdmin: false
  };

  const isAdmin = () => {
    if (!S.user) return false;
    return S.isAdmin === true;
  };

  // Ask the server once per sign-in. Firestore holds the allowlist.
  const refreshAdmin = async () => {
    if (!S.user) { S.isAdmin = false; return; }
    try {
      // This called getIdToken(), which does not exist -- the function is
      // idToken(). The ReferenceError was swallowed by the catch below, so
      // S.isAdmin was set to false on every sign-in and admin detection never
      // worked: the owner was charged, and their preview renders were spent.
      const token = await idToken();
      if (!token) { S.isAdmin = false; return; }
      const res = await getJSON('/api/whoami', { Authorization: 'Bearer ' + token });
      S.isAdmin = res && res.isAdmin === true;
    } catch (e) {
      S.isAdmin = false;
    }
  };
  // AdminHelper.canAccessFeatures
  const canAccessFeatures = () => isAdmin() || S.hasUsedReferralCode;

  /* ======================================================================== */
  /* 5. Firebase                                                              */
  /* ======================================================================== */

  let fbAuth = null, fbDb = null, fbStorage = null;

  function initFirebase() {
    try {
      if (!FC.apiKey || !FC.projectId) return false;
      if (!window.firebase || !window.firebase.apps) return false;
      if (!window.firebase.apps.length) window.firebase.initializeApp(FC);
      fbAuth = window.firebase.auth();
      fbDb = window.firebase.firestore();
      fbStorage = window.firebase.storage ? window.firebase.storage() : null;
      return true;
    } catch (e) {
      console.error('Firebase init failed', e);
      return false;
    }
  }

  async function idToken() {
    if (!S.user) return null;
    try { return await S.user.getIdToken(false); } catch (e) { return null; }
  }

  async function fetchUserProfile(uid) {
    if (!fbDb || !uid) return null;
    try {
      const doc = await fbDb.collection('users').doc(uid).get();
      return doc.exists ? doc.data() : null;
    } catch (e) { return null; }
  }

  async function fetchSellerProfile(uid, email) {
    const local = {
      uid: uid,
      email: email || '',
      credits: store.int('credits_' + uid, 0),
      socialPlatform: store.get('seller_platform_' + uid, 'Instagram'),
      socialHandle: store.get('seller_handle_' + uid, ''),
      instagramPageId: store.get('seller_handle_' + uid, ''),
      publicKey: store.get('seller_public_key_' + uid, '')
    };
    if (!fbDb || !uid) return local;
    try {
      const doc = await fbDb.collection('sellers').doc(uid).get();
      if (!doc.exists) return local;
      const d = doc.data() || {};
      return {
        uid: d.uid || uid,
        email: d.email || email || '',
        credits: Number(d.credits || 0),
        totalCredits: Number(d.totalCredits || 0),
        socialPlatform: d.socialPlatform || 'Instagram',
        socialHandle: d.socialHandle || d.instagramPageId || '',
        instagramPageId: d.instagramPageId || d.socialHandle || '',
        // Server-authoritative; only overwritten when the document really has one.
        publicKey: d.public_key || local.publicKey || ''
      };
    } catch (e) { return local; }
  }

  function cacheSellerProfile(p) {
    store.set('credits_' + p.uid, String(p.credits || 0));
    store.set('seller_platform_' + p.uid, p.socialPlatform || 'Instagram');
    store.set('seller_handle_' + p.uid, p.socialHandle || '');
    if (p.publicKey) store.set('seller_public_key_' + p.uid, p.publicKey);
  }

  async function saveSellerSocial(platform, handle) {
    if (!fbDb || !S.user) return;
    try {
      await fbDb.collection('sellers').doc(S.user.uid).set({
        uid: S.user.uid,
        email: S.user.email || '',
        socialPlatform: platform,
        socialHandle: handle,
        instagramPageId: handle
      }, { merge: true });
    } catch (e) { /* rules may deny; the local copy still holds the value */ }
  }

  // SellerProvisioning.ensurePublicKey — minted once, never rotated, so a link
  // the seller already published keeps working.
  async function ensurePublicKey(orderId) {
    if (!S.user) return null;
    const existing = (S.sellerProfile && S.sellerProfile.publicKey) || store.get('seller_public_key_' + S.user.uid, '');
    if (existing) return existing;
    const token = await idToken();
    if (!token) return null;
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const candidate = 'pk_live_' + Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    try {
      const res = await postJSON('/api/seller-provision',
        { public_key: candidate, order_id: orderId || null },
        { Authorization: 'Bearer ' + token });
      if (res && res.success && res.publicKey) {
        store.set('seller_public_key_' + S.user.uid, res.publicKey);
        if (S.sellerProfile) S.sellerProfile.publicKey = res.publicKey;
        return res.publicKey;
      }
    } catch (e) { /* provisioning is retried on the next dashboard load */ }
    return null;
  }

  async function loadSellerProfile() {
    if (!S.user) return null;
    S.sellerProfile = await fetchSellerProfile(S.user.uid, S.user.email || '');
    cacheSellerProfile(S.sellerProfile);
    // A seller only receives a key at checkout, so anyone topped up another way
    // would otherwise stare at an empty link card forever.
    if (!S.sellerProfile.publicKey && S.sellerProfile.credits > 0) {
      const key = await ensurePublicKey(null);
      if (key) S.sellerProfile.publicKey = key;
    }
    return S.sellerProfile;
  }

  /* ======================================================================== */
  /* 6. Backend API (same origin)                                             */
  /* ======================================================================== */

  async function postJSON(path, body, headers) {
    const res = await fetch(API + path, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}),
      body: JSON.stringify(body || {})
    });
    const text = await res.text();
    try { return JSON.parse(text); } catch (e) {
      if (!res.ok) throw new Error('Request failed (' + res.status + ')');
      return { success: false, error: text || 'Unexpected server response.' };
    }
  }

  async function getJSON(path, headers) {
    const res = await fetch(API + path, { headers: headers || {} });
    const text = await res.text();
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  /* ======================================================================== */
  /* 7. Saved looks — the APK uses Room; IndexedDB is the browser equivalent  */
  /* ======================================================================== */

  const IDB_NAME = 'wearai_web';
  const IDB_STORE = 'saved_looks';
  const MAX_LOOKS = 30;

  function idb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function looksAll() {
    try {
      const db = await idb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.ts - a.ts));
        req.onerror = () => resolve([]);
      });
    } catch (e) { return []; }
  }

  async function looksAdd(dataUrl) {
    try {
      const db = await idb();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).add({ image: dataUrl, ts: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
      // Keep the newest 30; older ones are dropped so the store never grows
      // without bound.
      const all = await looksAll();
      if (all.length > MAX_LOOKS) {
        const extra = all.slice(MAX_LOOKS).map((l) => l.id).filter((id) => id != null);
        if (extra.length) {
          await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE);
            extra.forEach((id) => store.delete(id));
            tx.oncomplete = resolve;
            tx.onerror = resolve;
          });
        }
      }
      return true;
    } catch (e) { return false; }
  }

  async function looksDelete(id) {
    try {
      const db = await idb();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
      return true;
    } catch (e) { return false; }
  }

  /* ======================================================================== */
  /* 8. Shared business logic                                                 */
  /* ======================================================================== */

  function applyTheme() {
    document.documentElement.dataset.theme = S.darkTheme ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', S.darkTheme ? '#0D0D0F' : '#FAF8F3');
  }

  // TryOnViewModel.redeemReferralCode
  async function redeemReferralCode(code, forcedUid) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) { S.referralMessage = 'Enter code'; return; }
    const uid = forcedUid || (S.user && S.user.uid) || null;
    if (!uid) { S.referralMessage = 'Sign in first, then enter your code.'; return; }
    try {
      const res = await postJSON('/api/redeem-code', { code: clean, buyerUid: uid });
      if (res && res.success) {
        S.referralMessage = 'Referral code applied successfully! Enjoy your pro photo generations.';
        S.hasUsedReferralCode = true;
        store.setBool('has_used_referral_code', true);
      } else {
        S.referralMessage = (res && res.error) || 'Failed to apply code.';
      }
    } catch (e) {
      S.referralMessage = e.message || 'Failed to apply code.';
    }
  }

  // TryOnViewModel.generateReferralCodes — the server builds the batch and
  // deducts the credits atomically, so the balance is re-read, never written.
  async function generateReferralCodes() {
    if (!S.user) return;
    const credits = (S.sellerProfile && Number(S.sellerProfile.credits)) || 0;
    if (!S.sellerProfile || credits < CODE_MIN_CREDITS) {
      S.referralMessage = 'Get the Test Pack to generate your referral codes.';
      paintSeller();
      return;
    }
    const token = await idToken();
    if (!token) { S.referralMessage = 'Could not verify seller account.'; paintSeller(); return; }
    // Spend the exact balance, capped at the server's 100-code batch ceiling.
    // A 5-credit Test Pack therefore mints exactly 5 real codes.
    const batch = Math.min(credits, CODE_BATCH);
    S.busy = true;
    paintSeller();
    try {
      const res = await postJSON('/api/generate-code', { count: batch }, { Authorization: 'Bearer ' + token });
      if (res && res.success && Array.isArray(res.codes)) {
        S.referralMessage = res.codes.length + ' referral codes generated.';
        S.sellerProfile = await fetchSellerProfile(S.user.uid, S.user.email || '');
        cacheSellerProfile(S.sellerProfile);
        await loadCodes();
      } else {
        S.referralMessage = (res && res.error) || 'Could not generate code. Check your connection and try again.';
      }
    } catch (e) {
      S.referralMessage = e.message || 'Could not generate code. Check your connection and try again.';
    }
    S.busy = false;
    paintSeller();
  }

  async function loadCodes() {
    if (!S.user) return;
    const token = await idToken();
    if (!token) return;
    try {
      const res = await getJSON('/api/list-codes?uid=' + encodeURIComponent(S.user.uid), { Authorization: 'Bearer ' + token });
      S.codes = (res && res.success && Array.isArray(res.codes)) ? res.codes : [];
    } catch (e) { S.codes = []; }
  }

  // SellerLinkCard reads the pool state from the same /r endpoint buyers hit.
  async function linkStatus(publicKey) {
    if (!publicKey) return null;
    try {
      const res = await getJSON('/r?pk=' + encodeURIComponent(publicKey) + '&format=json');
      if (res && res.success) return res;
    } catch (e) { /* the link still works; just hide the counter */ }
    return null;
  }

  // TryOnViewModel.generateTryOn — paywall gate, then the real backend call.
  /**
   * The guidance the try-on model gets, identical to the Android client.
   * Without it the model shortens trousers, redraws the pose, and resizes a
   * garment to fit instead of showing it tight on a larger body.
   */
  function tryOnPrompt(measurements) {
    const parts = [
      // The old wording demanded "full-length sleeves and full-length trousers",
      // which stopped trousers turning into shorts but also turned every
      // t-shirt long-sleeved and every pair of shorts into jeans. Match the
      // garment photo in both directions instead.
      'Dress the person in the garments shown in the garment photos: same colour, print, ' +
        'fabric, design, sleeve length and hem length. A short-sleeve top stays short-sleeved ' +
        'and a long-sleeve top stays long-sleeved; shorts stay shorts and stop above the knee; ' +
        'full-length trousers reach the ankles. Never lengthen, shorten, crop or change the ' +
        'design of any garment.',
      'The FIT (how tight or loose the garment sits) must follow the body measurements given ' +
        'below — ignore how tight or loose the garment looks on the model in the garment photo. ' +
        'A slim body must make the garment look loose; a fuller body must make it look tight.',
      "Keep the person's face, hair, body position, pose, hands, background and " +
        'camera angle exactly as in the original photo. Only the clothing changes.'
    ];

    const keys = Object.keys(measurements || {});
    if (keys.length) {
      const fit = keys.map((k) => k + ' ' + Math.round(measurements[k]) + ' cm').join(', ');
      parts.push('Fit the garment to these body measurements: ' + fit + '.');
      if ((measurements.chest || 0) >= 110 || (measurements.waist || 0) >= 95) {
        parts.push('The body is larger than the garment. Render the garment TIGHT on it: ' +
          'fabric stretched across the chest and stomach, buttons straining and pulling ' +
          'open at the front, seams taut, the belly pressing visibly through the fabric. ' +
          'Do not enlarge the garment to make it fit.');
      }
    }
    return parts.join(' ');
  }

  // A paid API call sits behind this button. The server may wait up to 30s in
  // its 429 backoff ladder, so the screen looks frozen long enough that people
  // tap twice. One tap must mean exactly one image and exactly one credit.
  let tryOnInFlight = false;

  // The terms version the server records against. Bump it when the text changes
  // so an old acceptance stays attached to the wording the user actually read.
  const TERMS_VERSION = '2026-12-14';

  // Writes the acceptance to Firestore through /api/consent. Never blocks the
  // try-on: if the request fails the tick still stands locally and the next
  // generate retries.
  async function recordConsent() {
    try {
      const token = await idToken();
      if (!token) return false;
      const res = await postJSON('/api/consent', { accepted: true, version: TERMS_VERSION },
        { Authorization: 'Bearer ' + token });
      return !!(res && res.success);
    } catch (e) {
      return false;
    }
  }

  async function generateTryOn(measurements) {
    if (tryOnInFlight) return;
    if (!S.photo) { toast('Please upload your full body photo!', 'err'); return; }
    if (!S.clothes.length) { toast('Please add at least one clothing photo!', 'err'); return; }

    // An admin is not a preview user. They get unlimited renders and must not
    // burn the three preview renders, which is what happened every time they
    // walked the buyer flow to test it.
    const isBusinessFreeTrial = !isAdmin() && S.isSellerTestMode && S.freeTestRemaining > 0;
    if (isBusinessFreeTrial && S.clothes.length > FREE_TRIAL_MAX_CLOTHING) { navigate('paywall'); return; }
    if (!isBusinessFreeTrial && !canAccessFeatures() && S.freeTestRemaining <= 0) { navigate('paywall'); return; }

    // Make sure the acceptance is on the server before the photo leaves. The
    // tick is remembered locally, so a returning user may have skipped it.
    if (S.termsAccepted && !S.consentRecorded) S.consentRecorded = await recordConsent();

    tryOnInFlight = true;
    navigate('processing');
    try {
      // Only the photos and the fit prompt cross the wire. Model, size,
      // quality, count and format are server constants, and the server owns
      // the credit balance -- the browser never writes freeUsesRemaining now.
      const body = {
        userPhotoBase64: await toJpegBase64(S.photo),
        clothingPhotosBase64: await Promise.all(S.clothes.map((c) => toJpegBase64(c))),
        // Numbers, not sentences. The server compares the body against the
        // measured garment and decides how tight the result has to look.
        prompt: tryOnPrompt({}),
        bodyMeasurements: measurements || {},
        // The garment categories the buyer is trying on (from the QR tags, or
        // their own pick). The server re-checks every required field of these
        // categories before it spends anything.
        garmentCategories: buyerRequiredCats().map((c) => ({
          category: c.category,
          subtype: c.subtype || buyerSubtypeOf(c.category)
        }))
      };
      const token = await idToken();
      const res = await postJSON('/api/tryon', body, token ? { Authorization: 'Bearer ' + token } : {});

      if (res && res.code === 'NO_CREDITS') {
        syncQuotaFromServer(0);
        // For now nothing is offered after the 10 free try-ons -- no paywall,
        // no packs. Just tell the buyer the free images are used up.
        await alertBox('Free images used up', 'You have used your 10 free try-ons.');
        return;
      }
      if (res && res.code === 'AUTH_REQUIRED') {
        await alertBox('Session expired', 'Please sign in again to continue.');
        navigate('login');
        return;
      }
      if (!res || !res.success || !res.imageBase64) {
        throw new Error((res && res.error) || 'AI failed to generate preview. Try again.');
      }

      // AvalAI returns WebP; honour the declared MIME instead of assuming JPEG.
      let dataUrl = 'data:' + (res.imageMime || 'image/jpeg') + ';base64,' + res.imageBase64;
      if (S.sellerPageId) dataUrl = await watermark(dataUrl, S.sellerPageId);
      S.result = dataUrl;
      // Every generated look lands in the history on its own, up to 30. Relying
      // on the Save button left gaps: three generations, two looks.
      await looksAdd(dataUrl);
      S.savedLooks = await looksAll();
      if (isBusinessFreeTrial) consumeFreeTest();
      // The credit was deducted on the server AFTER the image was generated.
      // Mirror the authoritative balance locally instead of guessing it here.
      syncQuotaFromServer(res.freeUsesRemaining);
      navigate('result');
    } catch (e) {
      await alertBox('Generation failed', (e && e.message) || 'AI failed to generate preview. Try again.');
      navigate('ai_try_on');
    } finally {
      tryOnInFlight = false;
    }
  }

  // TryOnViewModel.consumeSellerFreeTest
  function consumeFreeTest() {
    S.freeTestRemaining = Math.max(0, S.freeTestRemaining - 1);
    store.set('seller_free_test_remaining', String(S.freeTestRemaining));
    if (S.freeTestRemaining <= 0) S.isSellerTestMode = false;
  }

  // Used to be consumeFreeUse(): the browser read its own balance and wrote
  // `freeUsesRemaining - 1` back to Firestore. A user could simply skip that
  // line, and with /api/tryon now deducting server-side it would double-charge
  // everyone. The route is the only writer; this only mirrors its answer.
  function syncQuotaFromServer(remaining) {
    if (typeof remaining !== 'number' || !Number.isFinite(remaining)) return;
    S.userProfile = Object.assign({}, S.userProfile || {}, { freeUsesRemaining: remaining });
  }

  // TryOnViewModel.applyWatermark — "WearAI" + "@pageId" bottom-right.
  async function watermark(dataUrl, pageId) {
    try {
      const img = await loadImage(dataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const scale = canvas.width / 1080;
      const pad = Math.max(16, canvas.width * 0.03);
      ctx.shadowColor = 'rgba(0,0,0,.9)';
      ctx.shadowBlur = 10 * scale;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'right';
      ctx.font = 'bold ' + (52 * scale) + 'px sans-serif';
      ctx.fillText('WearAI', canvas.width - pad, canvas.height - pad - 50 * scale);
      ctx.font = (40 * scale) + 'px sans-serif';
      ctx.fillText('@' + pageId, canvas.width - pad, canvas.height - pad);
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch (e) { return dataUrl; }
  }

  /* ---------- Payment (PaymentViewModel) ---------- */
  let payPoll = null;
  function stopPoll() { if (payPoll) { clearInterval(payPoll); payPoll = null; } }

  function resetPayment() {
    stopPoll();
    S.payment = { state: 'idle' };
    render();
  }

  async function createPayment(amount, packId) {
    stopPoll();
    if (!S.user) { navigate('login'); return; }

    // Admin path: the server grants the credits, exactly like the Android app.
    // This used to write sellers/{uid}.credits straight from the browser, which
    // the Firestore rules forbid -- `credits` must equal the stored value on any
    // client update -- so it failed with permission-denied every time.
    if (isAdmin()) {
      S.payment = { state: 'creating' };
      render();
      try {
        const token = await idToken();
        const res = await postJSON('/api/admin-add-test-credits', { pack_id: packId, amount },
          token ? { Authorization: 'Bearer ' + token } : {});
        if (!res || !res.success) throw new Error((res && res.error) || 'Could not add admin credits.');
        if (S.sellerProfile && typeof res.credits === 'number') S.sellerProfile.credits = res.credits;
        await ensurePublicKey(null);
        S.payment = { state: 'success' };
      } catch (e) {
        S.payment = { state: 'error', message: e.message || 'Could not add admin credits.' };
      }
      render();
      return;
    }

    S.payment = { state: 'creating' };
    render();
    try {
      const orderId = 'ORD_' + Date.now();
      const res = await postJSON('/api', {
        price_amount: amount,
        price_currency: 'usd',
        pay_currency: 'usdttrc20',
        order_id: orderId,
        uid: S.user.uid,
        pack_id: packId
      });
      const payUrl = res && (res.payment_url || res.invoice_url);
      if (payUrl) window.open(payUrl, '_blank', 'noopener');
      const address = res && (res.pay_address || payUrl);
      if (!address) {
        S.payment = { state: 'error', message: (res && res.error) || 'Payment info not received' };
        render();
        return;
      }
      S.payment = {
        state: 'waiting',
        orderId: orderId,
        packId: packId,
        address: address,
        amount: res.pay_amount || 0,
        currency: res.pay_currency || 'usdttrc20',
        priceAmount: amount
      };
      render();
      startPaymentPolling(orderId);
    } catch (e) {
      S.payment = { state: 'error', message: e.message || 'Network error' };
      render();
    }
  }

  function startPaymentPolling(orderId) {
    stopPoll();
    let attempts = 0;
    payPoll = setInterval(async () => {
      attempts += 1;
      if (attempts > 120) {
        stopPoll();
        S.payment = { state: 'error', message: 'Payment timeout. Contact support if you paid.' };
        render();
        return;
      }
      try {
        const res = await getJSON('/api/check-payment?order_id=' + encodeURIComponent(orderId));
        if (res && res.paid) {
          stopPoll();
          await ensurePublicKey(orderId);
          S.isSellerTestMode = false;
          S.isSellerPreview = false;
          // Bring the granted credits into the UI immediately; the Test Pack's
          // 5 credits must be visible (and spendable) without a manual reload.
          if (S.user) {
            S.sellerProfile = await fetchSellerProfile(S.user.uid, S.user.email || '');
            cacheSellerProfile(S.sellerProfile);
          }
          S.payment = { state: 'success' };
          render();
        }
      } catch (e) { /* keep polling */ }
    }, 5000);
  }

  function startSellerFreeTest() {
    S.isSellerTestMode = true;
    S.isSellerPreview = true;
    S.pendingFreeTrial = false;
  }

  /* ======================================================================== */
  /* 9. Shared markup                                                         */
  /* ======================================================================== */

  function topbar(opts) {
    const o = opts || {};
    return '<div class="topbar' + (o.plain ? ' plain' : '') + '">' +
      (o.left || '<div class="topbar-side"></div>') +
      '<h1 class="topbar-title' + (o.small ? ' sm' : '') + '">' + esc(o.title || 'wearAi') + '</h1>' +
      (o.right || '<div class="topbar-side"></div>') + '</div>';
  }

  function backBtn(route) {
    return '<div class="topbar-side"><button class="icon-btn ghost" data-go="' + esc(route || 'home') + '" aria-label="Back">&#8592;</button></div>';
  }

  function apkBanner() {
    if (store.bool('apk_banner_dismissed', false)) return '';
    return '<div class="apk-banner">' +
      '<span class="android">&#129302;</span>' +
      '<div class="txt"><strong>WearAI for Android</strong>' +
      '<span>Get the native Android app &mdash; the full experience on your phone.</span></div>' +
      '<a class="get" href="#" id="apk-get">Download Android App</a>' +
      '<button class="close" id="apk-close" aria-label="Dismiss">&#10005;</button></div>';
  }

  function bindApkBanner() {
    if (!bannerEl || !bannerEl.innerHTML) return;
    const get = $('#apk-get', bannerEl);
    if (get) get.onclick = (e) => { e.preventDefault(); downloadApk(); };
    const close = $('#apk-close', bannerEl);
    if (close) close.onclick = () => { store.setBool('apk_banner_dismissed', true); bannerEl.innerHTML = ''; };
  }

  // version.json is the same document UpdateManager polls, so the APK URL can
  // move without shipping a new build of either client.
  async function downloadApk() {
    let url = APK_FALLBACK;
    try {
      const v = await getJSON('/version.json');
      if (v && v.apkUrl) url = v.apkUrl;
    } catch (e) { /* fall through to the bundled APK */ }
    window.location.href = url;
  }

  function planHtml(plan, selected, attr) {
    return '<div class="plan" data-selected="' + selected + '" ' + attr + '>' +
      '<div class="grow"><div class="body-2 bold">' + esc(plan.title) + '</div>' +
      '<div class="plan-price">' + esc(plan.price) + '</div></div>' +
      '<div class="radio"></div></div>';
  }

  function formatCoin(c) {
    const v = String(c || '').toLowerCase();
    if (v === 'usdttrc20' || v === 'usdttrx' || v === 'trc20') return 'USDT (TRC20)';
    if (v === 'usdterc20' || v === 'erc20') return 'USDT (ERC20)';
    if (v === 'eth') return 'ETH';
    if (v === 'trx') return 'TRX';
    return String(c || '').toUpperCase();
  }
  function formatAmount(v) {
    const n = Number(v || 0);
    return n === Math.trunc(n) ? String(Math.trunc(n)) : String(n);
  }

  function payWaitingHtml(flow) {
    const coin = formatCoin(flow.currency);
    const amount = formatAmount(flow.amount);
    return '<div class="pay-panel">' +
      '<p class="title-md" style="margin:0">&#8987; Awaiting Payment</p>' +
      '<p class="body-3" style="margin:10px 0">Please send exactly ' + amount + ' ' + coin + ' to the address below:</p>' +
      '<div class="mono">' + esc(flow.address) + '</div>' +
      '<div class="mono">Exact amount: ' + amount + ' ' + coin + '</div>' +
      '<div class="row gap-sm"><button class="btn sm flat grow" data-pay="copy-address">&#128203; Copy Address</button>' +
      '<button class="btn sm outline grow" data-pay="copy-amount">&#128203; Copy Amount</button></div>' +
      '<button class="btn outline full sm" data-pay="open-wallet" style="margin-top:8px;text-transform:none;letter-spacing:0">&#128279; Open Wallet (' + esc(coin.split(' ')[0]) + ')</button>' +
      '<p class="tiny error" style="margin:10px 0">&#9888; In your wallet, select the USDT token on the TRON (TRC20) network. Do not change the amount, or the payment won\'t be confirmed.</p>' +
      '<div class="pulse" style="margin-top:6px"></div>' +
      '<p class="tiny muted" style="margin:8px 0 4px">Checking automatically every 5 seconds...</p>' +
      '<button class="text-btn plain" data-pay="cancel">Cancel</button></div>';
  }

  function bindPayButtons(root) {
    $$('[data-pay]', root || appEl).forEach((b) => {
      b.onclick = async () => {
        const action = b.dataset.pay;
        if (action === 'cancel') { resetPayment(); return; }
        if (action === 'copy-address') { if (await copyText(S.payment.address)) toast('Address copied!', 'ok'); return; }
        if (action === 'copy-amount') { if (await copyText(String(S.payment.amount))) toast('Amount copied! Paste it in your wallet.', 'ok'); return; }
        if (action === 'open-wallet') {
          await copyText(S.payment.address);
          window.location.href = 'tron:' + S.payment.address;
          toast('Wallet opened. Address copied — paste it in the USDT (TRC20) send screen.', 'ok');
        }
      };
    });
  }

  /* ======================================================================== */
  /* 10. Views                                                                */
  /* ======================================================================== */

  const Views = {};

  /* ------------------------------------------------------------------ Onboarding */
  Views.onboarding = function () {
    setScreen(
      '<div class="screen"><div class="screen-body narrow center-col" style="min-height:82vh">' +
      '<div class="emblem"><div class="emblem-inner">&#10024;</div></div>' +
      '<h1 class="display upper" style="margin-top:40px;letter-spacing:1.5px">Welcome to wearAi</h1>' +
      '<p class="body-2" style="margin-top:14px;max-width:320px">Try on clothes virtually using the power of AI.</p>' +
      '<button class="btn full" id="ob-start" style="margin-top:48px">Get Started</button>' +
      '<button class="btn outline plain full" id="ob-apk" style="margin-top:12px;text-transform:none;letter-spacing:0">Download the Android App</button>' +
      '</div></div>'
    );
    // OnboardingScreen.onNavigateToAuth goes straight to home in the APK.
    $('#ob-start').onclick = () => navigate('home');
    $('#ob-apk').onclick = downloadApk;
  };

  /* ------------------------------------------------------------------ Login / Signup */
  Views.login = function () {
    const state = { mode: 'login', showPassword: false, error: null, busy: false };
    const pendingToken = store.get('pending_buyer_token', '');
    const body = { height: '', chest: '', waist: '', hip: '', consent: false };

    function paint() {
      setScreen(
        '<div class="screen">' + topbar({ plain: true, small: true, title: '' }) +
        '<div class="screen-body narrow">' +
        '<p class="eyebrow">Login / Signup</p>' +
        '<h1 class="headline center" style="margin-top:12px">Unlock Your Style</h1>' +
        '<p class="body-2 center" style="margin-top:8px">Log in or sign up to test WearAI and explore virtual style customization.</p>' +
        '<div class="tabs" style="margin:28px 0 24px">' +
        '<button class="tab" data-mode="login" aria-selected="' + (state.mode === 'login') + '">Log In</button>' +
        '<button class="tab" data-mode="signup" aria-selected="' + (state.mode === 'signup') + '">Sign Up</button>' +
        '</div>' +
        (state.error ? '<p class="error body-2 center" style="margin-bottom:16px;white-space:pre-line">' + esc(state.error) + '</p>' : '') +
        (state.mode === 'signup'
          ? '<div class="field"><div class="input-wrap"><span class="lead">&#128100;</span>' +
            '<input class="input with-icon" id="lg-name" placeholder="Full Name" autocomplete="name"></div></div>'
          : '') +
        '<div class="field"><div class="input-wrap"><span class="lead">&#9993;</span>' +
        '<input class="input with-icon" id="lg-email" type="email" inputmode="email" placeholder="Email" autocomplete="email"></div></div>' +
        '<div class="field"><div class="input-wrap"><span class="lead">&#128274;</span>' +
        '<input class="input with-icon" id="lg-pass" type="' + (state.showPassword ? 'text' : 'password') + '" placeholder="Password" autocomplete="current-password">' +
        '<button class="trail" id="lg-eye" aria-label="Toggle password">' + (state.showPassword ? '&#128065;' : '&#128584;') + '</button></div></div>' +
        (state.mode === 'signup' && pendingToken
          ? '<p class="title-md" style="margin:8px 0">Body measurements (cm)</p>' +
            '<div class="row" style="margin-bottom:8px"><input class="input plain" id="lg-height" placeholder="Height" inputmode="decimal">' +
            '<input class="input plain" id="lg-chest" placeholder="Chest" inputmode="decimal"></div>' +
            '<div class="row" style="margin-bottom:12px"><input class="input plain" id="lg-waist" placeholder="Waist" inputmode="decimal">' +
            '<input class="input plain" id="lg-hip" placeholder="Hip" inputmode="decimal"></div>' +
            '<label class="row body-3" style="align-items:flex-start;margin-bottom:8px"><input type="checkbox" id="lg-consent">' +
            '<span>Allow the seller to email me when my size arrives</span></label>'
          : '') +
        '<button class="btn full" id="lg-submit" style="margin-top:32px"' + (state.busy ? ' disabled' : '') + '>' +
        (state.busy ? 'Working...' : (state.mode === 'login' ? 'Log In' : 'Sign Up')) + '</button>' +
        '<div class="center" style="margin-top:12px"><button class="text-btn" id="lg-toggle">' +
        (state.mode === 'login' ? "Don't have an account? Sign Up" : 'Already have an account? Log In') + '</button></div>' +
        '<div class="or">OR</div>' +
        '<button class="btn outline plain full" id="lg-google" style="text-transform:none;letter-spacing:0">Sign in with Google</button>' +
        '<div class="center" style="margin-top:16px"><button class="text-btn plain" data-go="home">CANCEL</button></div>' +
        '</div></div>'
      );

      $$('.tab', appEl).forEach((t) => {
        t.onclick = () => { state.mode = t.dataset.mode; state.error = null; paint(); };
      });
      $('#lg-eye').onclick = () => { state.showPassword = !state.showPassword; paint(); };
      $('#lg-toggle').onclick = () => { state.mode = state.mode === 'login' ? 'signup' : 'login'; state.error = null; paint(); };
      $('#lg-google').onclick = async () => {
        try {
          const provider = new window.firebase.auth.GoogleAuthProvider();
          await fbAuth.signInWithPopup(provider);
          await afterLogin('', {});
        } catch (e) {
          state.error = (e && e.message) || 'Google Sign-In failed.';
          paint();
        }
      };
      $('#lg-submit').onclick = async () => {
        const email = ($('#lg-email') || {}).value || '';
        const pass = ($('#lg-pass') || {}).value || '';
        const nameEl = $('#lg-name');
        const name = nameEl ? nameEl.value : '';
        if (!email.trim() || !pass || (state.mode === 'signup' && !name.trim())) {
          state.error = 'Please fill in every field.';
          paint();
          return;
        }
        if (pendingToken) {
          body.height = ($('#lg-height') || {}).value || '';
          body.chest = ($('#lg-chest') || {}).value || '';
          body.waist = ($('#lg-waist') || {}).value || '';
          body.hip = ($('#lg-hip') || {}).value || '';
          const c = $('#lg-consent');
          body.consent = !!(c && c.checked);
        }
        state.busy = true;
        state.error = null;
        paint();
        try {
          if (state.mode === 'login') {
            await fbAuth.signInWithEmailAndPassword(email.trim(), pass);
          } else {
            await fbAuth.createUserWithEmailAndPassword(email.trim().toLowerCase(), pass);
            if (S.user && name.trim()) {
              try { await S.user.updateProfile({ displayName: name.trim() }); } catch (e) {}
            }
            // AuthRepository.signUpWithEmail also seeds users/{uid}.
            if (fbDb && S.user) {
              try {
                await fbDb.collection('users').doc(S.user.uid).set({
                  uid: S.user.uid, name: name.trim(), email: email.trim().toLowerCase(),
                  phoneNumber: '', freeUsesRemaining: FREE_USES_DEFAULT, isSubscribed: false
                }, { merge: true });
              } catch (e) { /* Auth succeeded; a denied write must not block sign-in */ }
            }
          }
          await afterLogin(pendingToken, body);
        } catch (e) {
          state.busy = false;
          state.error = friendlyAuthError(e);
          paint();
        }
      };
    }

    paint();
  };

  function friendlyAuthError(e) {
    const code = (e && e.code) || '';
    if (code.indexOf('user-not-found') !== -1) return 'No account found with that email. Use Sign Up first.';
    if (code.indexOf('wrong-password') !== -1 || code.indexOf('invalid-credential') !== -1) return 'Incorrect email or password.';
    if (code.indexOf('email-already-in-use') !== -1) return 'This email is already registered. Please use the Log In tab with your password.';
    if (code.indexOf('weak-password') !== -1) return 'That password is too weak. Use at least 6 characters.';
    if (code.indexOf('invalid-email') !== -1) return 'That email address is not valid.';
    if (code.indexOf('network') !== -1) return 'Network error. Check your connection and try again.';
    return (e && e.message) || 'Something went wrong. Please try again.';
  }

  // NavGraph's signup onLoginSuccess chain: pending admin credits, then a
  // pending app preview, then a pending pack purchase, then a referral code.
  async function afterLogin(pendingToken, body) {
    S.userProfile = await fetchUserProfile(S.user.uid);
    if (pendingToken && body && (body.height || body.chest || body.waist || body.hip)) {
      const measurements = {};
      ['height', 'chest', 'waist', 'hip'].forEach((k) => {
        const n = parseFloat(body[k]);
        if (Number.isFinite(n) && n >= 20 && n <= 300) measurements[k] = n;
      });
      if (Object.keys(measurements).length) {
        try {
          await postJSON('/api/register', {
            email: (S.user.email || '').toLowerCase(),
            password: '',
            token: pendingToken,
            body_measurements: measurements,
            consent_email: !!body.consent
          });
        } catch (e) { /* registration is best effort; the code still redeems */ }
      }
      store.del('pending_buyer_token');
    }
    if (S.pendingFreeTrial) { startSellerFreeTest(); navigate('ai_try_on'); return; }
    if (S.pendingAdminCredits) {
      const pack = S.pendingAdminCredits;
      S.pendingAdminCredits = null;
      navigate('seller_dashboard');
      createPayment(String(PACK_CREDITS[pack] || 20), pack);
      return;
    }
    if (S.pendingPack) {
      const p = S.pendingPack;
      S.pendingPack = null;
      navigate('home');
      createPayment(p.amount, p.packId);
      return;
    }
    const pendingCode = store.get('pending_referral_code', '');
    if (pendingCode) {
      store.del('pending_referral_code');
      await redeemReferralCode(pendingCode, S.user.uid);
    }
    navigate('home');
  }

  /* ------------------------------------------------------------------ Home */
  Views.home = async function () {
    if (S.params.code) store.set('pending_referral_code', S.params.code);
    S.savedLooks = await looksAll();
    if (S.user) {
      S.userProfile = S.userProfile || await fetchUserProfile(S.user.uid);
      if (!S.sellerProfile) await loadSellerProfile();
    }
    // A code that arrived by link or from the app is redeemed on landing, the
    // same way HomeScreen consumes "pending_referral_code" on first composition.
    const pendingCode = store.get('pending_referral_code', '');
    if (pendingCode && S.user) {
      store.del('pending_referral_code');
      await redeemReferralCode(pendingCode, S.user.uid);
    }
    paintHome();
  };

  /* ======================================================================== */
  /* Home — How it works: two tabs (seller / buyer), each step with screenshots */
  /* ======================================================================== */

  const TUTORIAL = {
    seller: [
      {
        title: 'Choose your package',
        images: [{ src: 'seller-1-package.png', alt: 'Pricing slider with three tiers and a custom amount' }],
        text: 'Open For Business and pick a tab: Business packs, VIP packs, or the Slider. On the Slider, drag a tier or type any custom amount — codes are one per dollar. Every customer needs one code to try on, so buy as many codes as you have customers.'
      },
      {
        title: 'Put your referral link on your site',
        images: [{ src: 'seller-2-link.png', alt: 'Seller dashboard with the referral link at the top' }],
        text: 'At the top of your dashboard is your personal referral link. Copy it and place it on your website or your page. When a customer clicks it, they sign up with their email and password, receive a code, and join your customer list automatically — their email and body measurements are saved under your brand.'
      },
      {
        title: 'Add your Instagram page ID or website',
        images: [{ src: 'seller-3-social.png', alt: 'Platform dropdown: Instagram, YouTube, TikTok, Telegram, WhatsApp, Twitter / X, Facebook, Snapchat, Website' }],
        text: 'Enter your Instagram page ID or your website in the dashboard and save it. It is printed on every photo your buyer receives — so when they share the photo, your page ID goes with it. Free exposure, and more customers coming straight to you.'
      },
      {
        title: 'Add a size tag to your photos',
        images: [
          { src: 'seller-4-tag.png', alt: 'Model size tag form: garment and measurements' },
          { src: 'seller-4-photo.png', alt: 'Tagged photo with the barcode in the corner' }
        ],
        text: 'Upload a garment photo, enter the model\'s measurements, and tap ADD TAG TO PHOTO. The app prints a small barcode in the corner. Save the photo and post it on your page or website. When a buyer uploads that photo — or a screenshot of it — the app reads the barcode and knows the exact garment size, with no ruler needed.'
      },
      {
        title: 'Or measure with the camera',
        images: [],
        text: 'Prefer no barcode? Tap SCAN SIZE and take a photo with a reference next to the garment: a ruler of any length, an AA battery, an A4 sheet, or a button. The app works out the scale and measures the garment for you.'
      }
    ],
    buyer: [
      {
        title: "Open your seller's link and sign up",
        images: [{ src: 'buyer-1-signup.png', alt: 'Sign up page opened from the seller link' }],
        text: "On the seller's website or page, open their link. Sign up — or log in — with your email and password, or continue with Google."
      },
      {
        title: 'Get your code and enter it in the app',
        images: [{ src: 'buyer-2-code.png', alt: 'Your referral code page' }],
        text: 'Your unique referral code appears right away. Copy it, open WearAI, accept the terms, and paste the code in the Buyer tab.'
      },
      {
        title: 'Upload your photo, garments and measurements',
        images: [{ src: 'buyer-3-tryon.png', alt: 'Try-on screen: full-body photo, garments, optional measurements' }],
        text: 'Upload a clear, full-body photo of yourself, then add up to three garments. For a more precise fit, enter your measurements — waist, chest, arm, thigh and calf (optional). Tap Generate Try-On.'
      },
      {
        title: 'See your preview — save and share',
        images: [{ src: 'buyer-4-result.jpg', alt: 'Try-on result preview' }],
        text: "In seconds you see the outfit on your own body. Save your look or share it with friends — the photo carries the seller's page ID."
      }
    ]
  };

  function tutorialStepsHtml(tab) {
    const steps = tab === 1 ? TUTORIAL.buyer : TUTORIAL.seller;
    return steps.map((st, i) =>
      '<div class="tut-step">' +
      '<div class="tut-head"><span class="tut-num">' + (i + 1) + '</span><span class="title-md">' + esc(st.title) + '</span></div>' +
      (st.images && st.images.length
        ? '<div class="tut-shots' + (st.images.length > 1 ? ' two' : '') + '">' + st.images.map((im) =>
            '<img src="/webapp/tutorial/' + im.src + '" alt="' + esc(im.alt) + '" loading="lazy">').join('') + '</div>'
        : '') +
      '<p class="body-3" style="margin:10px 0 0">' + esc(st.text) + '</p>' +
      '</div>'
    ).join('');
  }

  function paintHome() {
    const credits = (S.sellerProfile && S.sellerProfile.credits) || 0;
    const plans = S.homeSubTab === 0 ? BUSINESS_PLANS : BULK_PLANS;
    const planIndex = S.homeSubTab === 0 ? S.businessPlan : S.bulkPlan;
    const selectedPlan = plans[planIndex];
    const expectedCredits = PACK_CREDITS[selectedPlan.id] || 0;
    const remaining = S.freeTestRemaining;
    // While a payment is being created/awaited, a second click would open a
    // second NOWPayments order for the same pack.
    const packBusy = !!S.payment && ['creating', 'waiting', 'success'].includes(S.payment.state);

    setScreen(
      '<div class="screen">' +
      topbar({
        plain: true,
        left: '<div class="topbar-side"><button class="icon-btn" id="hm-theme" aria-label="Toggle dark mode">' +
          (S.darkTheme ? '&#9728;' : '&#9789;') + '</button></div>',
        right: '<div class="topbar-side"><button class="icon-btn" data-go="settings" aria-label="Settings">&#9881;</button></div>'
      }) +
      '<div class="screen-body wide">' +

      '<div class="card info-blue" style="margin-top:4px">' +
      '<div class="title-md info">An exclusive preview of WearAI</div>' +
      '<p class="body-3" style="margin:6px 0 0">You\'re experiencing our first partner release. Your feedback directly shapes the final experience.</p>' +
      '</div>' +

      '<div class="card tight" style="margin-top:10px">' +
      '<button class="accordion-head text-btn" id="hm-feedback">' +
      '<span>' + (S.feedbackOpen ? '&#9650;' : '&#9660;') + '</span><span>Share your feedback</span></button>' +
      '<div id="hm-feedback-body" style="display:' + (S.feedbackOpen ? 'block' : 'none') + ';margin-top:10px">' +
      '<textarea class="textarea" id="hm-feedback-text" placeholder="Tell us what you think..."></textarea>' +
      '<button class="btn full sm" id="hm-feedback-send" style="margin-top:10px">Send Feedback</button>' +
      '</div></div>' +

      '<div class="card" style="margin-top:12px">' +
      '<div class="tabs plain">' +
      '<button class="tab" data-htab="0" aria-selected="' + (S.homeTab === 0) + '">Buyer</button>' +
      '<button class="tab" data-htab="1" aria-selected="' + (S.homeTab === 1) + '">For Business</button>' +
      '</div>' +
      '<div style="margin-top:16px">' + (S.homeTab === 0 ? buyerTabHtml() : businessTabHtml(credits, selectedPlan, expectedCredits)) + '</div>' +
      '</div>' +

      // Sellers only, same as the app: the buyer tab is "enter your seller's
      // code" and nothing else. No paid test pack here -- the 3 free preview
      // renders are the trial, and a seller should not have to pay to see it.
      (S.homeTab === 1
        ? '<div class="card info-green" style="margin-top:12px">' +
          '<p class="center bold success" style="margin:0">Free preview &mdash; ' + (isAdmin() ? 'unlimited (admin)' : remaining + ' renders left') + '</p>' +
          '<p class="body-3 center" style="margin:4px 0 12px">Try the complete buyer flow and the seller dashboard. Each preview render is a real image, so use them on the photos you actually want to show.</p>' +
          '<button class="btn outline full" id="hm-trial-buyer" style="text-transform:none;letter-spacing:0"' + (remaining <= 0 && !isAdmin() ? ' disabled' : '') + '>&#129489; Preview Buyer Flow (' + (isAdmin() ? 'unlimited' : remaining + ' renders left') + ')</button>' +
          '<button class="btn outline full" id="hm-trial-biz" style="margin-top:8px;text-transform:none;letter-spacing:0;color:var(--success);border-color:var(--success)">&#127978; Preview Seller Dashboard</button>' +
          '</div>'
        : '') +

      '<div class="section-head" style="margin-top:24px">' +
      '<div class="t"><span>&#128337;</span><span>YOUR HISTORY</span></div>' +
      (S.savedLooks.length ? '<span class="badge-pill">' + S.savedLooks.length + ' looks</span>' : '') +
      '</div>' +
      (S.savedLooks.length === 0
        ? '<div class="empty-state"><div class="box">&#128337;</div>' +
          '<p class="title-md">No looks saved yet</p>' +
          '<p class="body-2" style="margin-top:4px">Create a new outfit and save it to build your exclusive luxury wardrobe log here.</p></div>'
        : '<div class="looks-grid">' + S.savedLooks.slice(0, MAX_LOOKS).map((look) =>
          '<div class="look sm"><img src="' + look.image + '" alt="Saved look" data-zoom="' + look.id + '">' +
          '<div class="actions"><button data-share="' + look.id + '" aria-label="Share look">&#128228;</button>' +
          '<button class="del" data-del="' + look.id + '" aria-label="Delete look">&#128465;</button></div></div>').join('') + '</div>') +

      /* The English Android download option, as requested. */
      '<button class="card apk-row" id="hm-apk" style="margin-top:24px">' +
      '<span style="font-size:26px">&#129302;</span>' +
      '<span class="grow"><span class="title-md" style="display:block">Download the Android App</span>' +
      '<span class="body-3">On Android? Get the native WearAI app (APK).</span></span>' +
      '<span class="gold">&#8681;</span></button>' +

      '<div class="card" id="hm-tutorial" style="margin-top:24px">' +
      '<div class="section-head" style="margin:0 0 12px"><div class="t"><span>&#128214;</span><span>HOW IT WORKS</span></div></div>' +
      '<div class="tabs plain">' +
      '<button class="tab" data-ttab="0" aria-selected="' + (S.tutorialTab !== 1) + '">For Sellers</button>' +
      '<button class="tab" data-ttab="1" aria-selected="' + (S.tutorialTab === 1) + '">For Buyers</button>' +
      '</div>' +
      '<div class="tut-list">' + tutorialStepsHtml(S.tutorialTab) + '</div>' +
      '</div>' +

      '<div style="height:40px"></div>' +
      '</div></div>'
    );

    $('#hm-theme').onclick = () => {
      S.darkTheme = !S.darkTheme;
      store.setBool('dark_theme', S.darkTheme);
      applyTheme();
      paintHome();
    };
    $('#hm-apk').onclick = downloadApk;
    $$('[data-ttab]', appEl).forEach((t) => {
      t.onclick = () => { S.tutorialTab = parseInt(t.dataset.ttab, 10); paintHome(); };
    });

    $('#hm-feedback').onclick = () => {
      const text = ($('#hm-feedback-text') || {}).value || '';
      S.feedbackOpen = !S.feedbackOpen;
      paintHome();
      if (S.feedbackOpen) { const t = $('#hm-feedback-text'); if (t) { t.value = text; t.focus(); } }
    };
    const send = $('#hm-feedback-send');
    if (send) send.onclick = () => {
      const text = ($('#hm-feedback-text') || {}).value || '';
      if (!text.trim()) return;
      window.location.href = 'mailto:' + FEEDBACK_EMAIL +
        '?subject=' + encodeURIComponent('WearAI Feedback') +
        '&body=' + encodeURIComponent(text.trim());
    };

    $$('[data-htab]', appEl).forEach((t) => {
      t.onclick = () => { S.homeTab = parseInt(t.dataset.htab, 10); paintHome(); };
    });
    const hmTerms = $('#hm-terms');
    if (hmTerms) hmTerms.onchange = () => {
      S.termsAccepted = hmTerms.checked;
      store.setBool('terms_accepted', S.termsAccepted);
      if (S.termsAccepted) recordConsent().then((ok) => { S.consentRecorded = ok; });
      paintHome();
    };
    const hmTermsToggle = $('#hm-terms-toggle');
    if (hmTermsToggle) hmTermsToggle.onclick = () => {
      S.termsOpen = !S.termsOpen;
      paintHome();
    };
    const redeem = $('#hm-redeem');
    if (redeem) redeem.onclick = async () => {
      const code = ($('#hm-code') || {}).value || '';
      if (!code.trim()) return;
      if (!S.termsAccepted) {
        toast(t('tryon.termsNeed', 'Please accept the Terms first.'), 'err');
        return;
      }
      if (!S.consentRecorded) S.consentRecorded = await recordConsent();
      await redeemReferralCode(code, S.user ? S.user.uid : null);
      paintHome();
    };
    const goTry = $('#hm-goto-tryon');
    if (goTry) goTry.onclick = () => navigate('ai_try_on');
    $$('[data-subtab]', appEl).forEach((t) => {
      t.onclick = () => { S.homeSubTab = parseInt(t.dataset.subtab, 10); paintHome(); };
    });
    $$('[data-bplan]', appEl).forEach((t) => {
      t.onclick = () => { S.businessPlan = parseInt(t.dataset.bplan, 10); paintHome(); };
    });
    $$('[data-vplan]', appEl).forEach((t) => {
      t.onclick = () => { S.bulkPlan = parseInt(t.dataset.vplan, 10); paintHome(); };
    });

    // Slider tab. The value is written straight into the labels as the thumb
    // moves -- repainting the whole home screen on every input event would make
    // dragging stutter.
    $$('[data-slider]', appEl).forEach((el) => {
      el.oninput = () => {
        const i = parseInt(el.dataset.slider, 10);
        const value = Number(el.value) || 0;
        S.sliderValues[i] = value;
        const price = $('[data-slider-price="' + i + '"]', appEl);
        const codes = $('[data-slider-codes="' + i + '"]', appEl);
        const buy = $('[data-slider-buy="' + i + '"]', appEl);
        if (price) price.textContent = '$' + value.toLocaleString('en-US');
        if (codes) codes.textContent = value.toLocaleString('en-US') + ' Codes';
        if (buy) buy.textContent = 'BUY \u00b7 $' + value.toLocaleString('en-US');
      };
    });
    $$('[data-slider-buy]', appEl).forEach((b) => {
      b.onclick = () => {
        const i = parseInt(b.dataset.sliderBuy, 10);
        const tier = SLIDER_TIERS[i];
        if (!tier) return;
        startSliderPayment(S.sliderValues[i] || tier.min, tier.id);
      };
    });
    const customInput = $('#hm-custom-price');
    // Digits only: type="number" still lets letters through in Firefox and some
    // Android keyboards (inputmode is a hint, not a filter), so strip anything
    // that is not 0-9 as it is typed or pasted.
    const digitsOnly = (v) => String(v == null ? '' : v).replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
    if (customInput) {
      customInput.value = digitsOnly(customInput.value);
      customInput.oninput = () => {
        const clean = digitsOnly(customInput.value);
        if (clean !== customInput.value) customInput.value = clean;
        S.customPrice = clean;
      };
    }
    const customBuy = $('#hm-custom-buy');
    if (customBuy) customBuy.onclick = () => {
      const amount = parseInt(digitsOnly(customInput ? customInput.value : ''), 10);
      if (!Number.isFinite(amount) || amount <= 0) { toast('Enter an amount first.', 'err'); return; }
      startSliderPayment(amount, 'custom');
    };
    const contact = $('#hm-contact');
    if (contact) contact.onclick = () => {
      if (!CONTACT_EMAIL) { toast('Contact address is being set up. Please check back shortly.'); return; }
      window.location.href = 'mailto:' + CONTACT_EMAIL;
    };
    const howto = $('#hm-howto');
    if (howto) howto.onclick = () => { S.businessInfoOpen = !S.businessInfoOpen; paintHome(); };

    const buy = $('#hm-buy');
    if (buy) buy.onclick = () => {
      if (!S.user || S.user.isAnonymous) {
        S.pendingPack = { packId: selectedPlan.id, amount: selectedPlan.amount };
        navigate('login');
        return;
      }
      createPayment(selectedPlan.amount, selectedPlan.id);
    };
    const adminGet = $('#hm-admin-credits');
    if (adminGet) adminGet.onclick = async () => {
      if (!S.user || S.user.isAnonymous) { S.pendingAdminCredits = selectedPlan.id; navigate('login'); return; }
      await adminAddCredits(selectedPlan.id);
    };
    const dash = $('#hm-pay-dashboard');
    if (dash) dash.onclick = () => { resetPayment(); navigate('seller_dashboard'); };
    const okPay = $('#hm-pay-ok');
    if (okPay) okPay.onclick = resetPayment;
    const retryPay = $('#hm-pay-retry');
    if (retryPay) retryPay.onclick = resetPayment;
    bindPayButtons();

    // Paid Test Pack: real NOWPayments checkout -> 5 credits -> 5 real codes.
    // Not logged in yet? afterLogin() resumes the purchase via pendingPack.
    const testPack = $('#hm-test-pack');
    if (testPack) testPack.onclick = () => {
      if (!S.user || S.user.isAnonymous) {
        S.pendingPack = { packId: TEST_PACK.id, amount: String(TEST_PACK.price) };
        navigate('login');
        return;
      }
      if (S.payment && ['creating', 'waiting', 'success'].includes(S.payment.state)) return;
      createPayment(String(TEST_PACK.price), TEST_PACK.id);
    };
    const trialBuyer = $('#hm-trial-buyer');
    if (trialBuyer) trialBuyer.onclick = () => {
      if (!S.user || S.user.isAnonymous) { S.pendingFreeTrial = true; navigate('login'); return; }
      if (isAdmin() || S.freeTestRemaining > 0) { startSellerFreeTest(); navigate('ai_try_on'); }
      else { S.paywallTab = 1; toast('Your 3 preview renders are used up. Buy a package to keep creating.'); navigate('paywall'); }
    };
    const trialBiz = $('#hm-trial-biz');
    if (trialBiz) trialBiz.onclick = () => {
      if (!S.user || S.user.isAnonymous) { S.pendingFreeTrial = true; navigate('login'); return; }
      startSellerFreeTest();
      navigate('seller_dashboard');
    };

    $$('[data-share]', appEl).forEach((b) => {
      b.onclick = () => {
        const look = S.savedLooks.find((l) => String(l.id) === b.dataset.share);
        if (look) shareDataUrl(look.image, 'wearai-look.jpg');
      };
    });
    $$('[data-del]', appEl).forEach((b) => {
      b.onclick = async () => {
        if (!await confirmBox('Delete this look?', 'It will be removed from your history on this device.', 'Delete')) return;
        await looksDelete(Number(b.dataset.del));
        S.savedLooks = await looksAll();
        paintHome();
      };
    });
    $$('[data-zoom]', appEl).forEach((img) => {
      img.onclick = () => {
        const look = S.savedLooks.find((l) => String(l.id) === img.dataset.zoom);
        if (!look) return;
        // A lightbox, not the full-screen modal: the whole photo must fit on
        // screen, and a tap anywhere (or the X) closes it again.
        const m = openModal(
          '<img src="' + look.image + '" class="zoom-img" alt="Saved look">' +
          '<button class="zoom-close" aria-label="Close">&#10005;</button>',
          { className: 'zoom' }
        );
        $('.zoom-close', m).onclick = closeModal;
        $('.zoom-img', m).onclick = closeModal;
      };
    });

    bindApkBanner();
  }

  function buyerTabHtml() {
    return '<div style="border-radius:12px;background:var(--surface-variant);padding:16px">' +
      '<p class="body-2 bold" style="margin:0">Get the referral code from your seller and enter it in this box.</p>' +
      '<p class="body-3" style="margin:8px 0 0">After entering the referral code and logging in, for better app performance, please read the guide for each section.</p>' +
      '</div><div style="height:16px"></div>' +
      (S.hasUsedReferralCode
        ? '<div style="border-radius:16px;background:rgba(34,197,94,.1);padding:16px;text-align:center">' +
          '<p class="body-2 bold success" style="margin:0">&#9989; Referral code applied! You can now use AI Try-On.</p>' +
          '<button class="btn full sm" id="hm-goto-tryon" style="margin-top:8px;text-transform:none;letter-spacing:0">Go to AI Try-On</button></div>'
        : '<div style="border-radius:16px;background:var(--surface-variant);padding:16px;text-align:center">' +
          '<p class="body-2 bold" style="margin:0 0 8px">Have a referral code?</p>' +
          '<div class="row gap-sm"><input class="input plain" id="hm-code" placeholder="Enter Code" style="text-transform:uppercase" value="' + esc(S.params.code || '') + '">' +
          '<button class="btn sm flat" id="hm-redeem">Redeem</button></div>' +
          // The terms are accepted here, before a code can be redeemed: the
          // photos leave the device for a third-party AI server, so the person
          // sending them should have agreed before they get access.
          '<div class="row" style="gap:10px;align-items:flex-start;margin-top:14px;text-align:left">' +
          '<input type="checkbox" id="hm-terms"' + (S.termsAccepted ? ' checked' : '') +
          ' style="width:20px;height:20px;margin-top:2px;flex:0 0 auto;accent-color:var(--primary)">' +
          '<div class="grow">' +
          '<div class="row between" style="gap:8px">' +
          '<span class="body-3" id="hm-terms-short">' +
          esc(t('tryon.termsShort', 'I agree: photos are sent to AI servers')) + '</span>' +
          '<button class="icon-btn ghost" id="hm-terms-toggle" aria-label="Terms" aria-expanded="' + (S.termsOpen ? 'true' : 'false') + '"' +
          ' style="padding:0 4px;flex:0 0 auto">' + (S.termsOpen ? '&#9650;' : '&#9660;') + '</button>' +
          '</div>' +
          '<p class="tiny muted" id="hm-terms-full" style="display:' + (S.termsOpen ? 'block' : 'none') + ';margin:8px 0 0">' +
          esc(t('tryon.termsFull', 'WearAI takes no responsibility for the photos you upload or receive. ' +
            'To create the try-on image your photos are sent to third-party AI servers (AvalAI, OpenAI, ' +
            'Google Gemini, WaveSpeed). WearAI does not store them on its own servers and has no access ' +
            'to the copies processed there.')) + '</p>' +
          '</div></div>' +
          (S.referralMessage
            ? '<p class="tiny ' + (/success/i.test(S.referralMessage) ? 'success' : 'error') + '" style="margin:8px 0 0">' + esc(S.referralMessage) + '</p>'
            : '') +
          '</div>');
  }

  function businessTabHtml(credits, selectedPlan, expectedCredits) {
    const flow = S.payment;
    return '' +
      '<div class="pill-switch">' +
      '<button data-subtab="0" aria-selected="' + (S.homeSubTab === 0) + '">Business</button>' +
      '<button data-subtab="1" aria-selected="' + (S.homeSubTab === 1) + '">&#128081; VIP</button>' +
      '<button data-subtab="2" aria-selected="' + (S.homeSubTab === 2) + '">&#127899; Slider</button>' +
      '</div>' +
      '<div style="height:12px"></div>' +
      '<div class="card gold-frame">' +
      '<button class="row between" id="hm-howto" style="width:100%">' +
      '<span class="row" style="gap:10px"><span style="color:#FFC107">&#8505;</span>' +
      '<span class="title-md" style="color:#FFC107">What happens after you pay?</span></span>' +
      '<span style="color:#FFC107">' + (S.businessInfoOpen ? '&#9650;' : '&#9660;') + '</span></button>' +
      (S.businessInfoOpen
        ? '<div class="stack" style="margin-top:16px;gap:16px">' +
          stepHtml('1. Get Your Seller Link &amp; Codes', 'After payment, you get a unique public key (pk_live_...) and 500/1000/etc unique codes like WEAR-ABC123. You also get a smart download link: app.wearai.com/r?pk=YOUR_KEY') +
          stepHtml('2. Put Link on Your Website', 'Add this link to your website: \'Find My Size with WearAI\'. When your buyer clicks it, they download the app and automatically go under YOUR customer subset. Their email and body measurements are saved under your brand.') +
          stepHtml('3. Smart Size-Match Email Marketing (NEW!)', 'Later, when you add a new garment, just take a photo with WearAI camera. App detects its size (e.g., Chest 96cm). We automatically find all your previous buyers whose body measurements match this garment and send them an email: \'New drop in your size is here!\' - You get more sales without ads.') +
          '<p class="tiny" style="color:#FFE082">Buyers must register with email to redeem code. Their data stays under your store. GDPR compliant with consent checkbox.</p>' +
          '</div>'
        : '') +
      '</div>' +
      '<div style="height:12px"></div>' +
      (S.homeSubTab === 0
        ? BUSINESS_PLANS.map((p, i) => planHtml(p, S.businessPlan === i, 'data-bplan="' + i + '"')).join('')
        : S.homeSubTab === 1
          ? BULK_PLANS.map((p, i) => planHtml(p, S.bulkPlan === i, 'data-vplan="' + i + '"')).join('')
          : sliderTabHtml()) +
      '<div style="height:8px"></div>' +
      (flow.state === 'creating'
        ? '<div class="center" style="padding:12px 0"><div class="pulse"></div><p class="body-3" style="margin-top:8px">Creating payment...</p></div>'
        : flow.state === 'waiting'
          ? payWaitingHtml(flow)
          : flow.state === 'success'
            ? '<div class="pay-panel"><p style="font-size:44px;margin:0">&#9989;</p>' +
              '<p class="title-md" style="margin:6px 0">&#9989; Payment Confirmed!</p>' +
              '<p class="body-3" style="margin:0">Credits added to your account.</p>' +
              '<div class="row gap-sm" style="margin-top:12px;justify-content:center">' +
              '<button class="btn outline sm" id="hm-pay-dashboard" style="text-transform:none;letter-spacing:0">Seller Dashboard</button>' +
              '<button class="text-btn" id="hm-pay-ok">OK</button></div></div>'
            : flow.state === 'error'
              ? '<div class="center"><p class="error body-3">' + esc(flow.message) + '</p>' +
                '<button class="btn sm flat" id="hm-pay-retry" style="margin-top:8px;text-transform:none;letter-spacing:0">Try Again</button></div>'
              : S.homeSubTab === 2
                // The slider tab carries a BUY on every tier and on the custom
                // box. A shared BUY here would silently buy whichever Business
                // or VIP plan happened to be selected.
                ? ''
                : isAdmin()
                ? '<div class="card info-blue flat" style="border-radius:12px">' +
                  '<p class="bold info" style="margin:0">&#128081; Admin Preview - Test without payment</p>' +
                  '<p class="body-3" style="margin:4px 0">Pack: ' + esc(selectedPlan.title) + '</p>' +
                  '<p class="bold success" style="margin:0;font-size:15px">Reality: gives you ' + expectedCredits + ' codes</p>' +
                  '<p class="tiny" style="margin:2px 0 10px">Tap below to add ' + expectedCredits + ' credits to your dashboard</p>' +
                  '<button class="btn blue full sm" id="hm-admin-credits" style="text-transform:none;letter-spacing:0">Get ' + expectedCredits + ' codes (no payment)</button>' +
                  '</div>'
                : '<button class="btn full" id="hm-buy"' + (S.busy ? ' disabled' : '') + ' style="text-transform:none;letter-spacing:0">' +
                  (S.user ? 'BUY' : 'Log in to buy') + '</button>');
  }

  // The Slider tab: three price bands plus a free amount. Codes are one per
  // dollar, so the number under each slider is the same as the price.
  // Every colour comes from a theme variable, so it follows dark and light.
  function sliderTabHtml() {
    const money = (n) => '$' + Number(n).toLocaleString('en-US');

    const tierHtml = (t, i) => {
      const value = Number(S.sliderValues[i]) || t.min;
      return '<div class="card" style="margin-bottom:12px">' +
        '<div class="row between" style="align-items:baseline">' +
        '<span class="title-md" data-slider-price="' + i + '">' + money(value) + '</span>' +
        '<span class="plan-price" data-slider-codes="' + i + '">' + value.toLocaleString('en-US') + ' Codes</span>' +
        '</div>' +
        '<input type="range" data-slider="' + i + '" min="' + t.min + '" max="' + t.max + '" step="' + t.step + '"' +
        ' value="' + value + '" aria-label="Price from ' + money(t.min) + ' to ' + money(t.max) + '"' +
        ' style="width:100%;margin:16px 0 6px;accent-color:var(--primary)">' +
        '<div class="row between tiny muted" style="margin-bottom:12px">' +
        '<span>' + money(t.min) + '</span><span>' + money(t.max) + '</span></div>' +
        '<button class="btn full sm" data-slider-buy="' + i + '" style="text-transform:none;letter-spacing:0">' +
        'BUY &middot; ' + money(value) + '</button>' +
        '</div>';
    };

    return SLIDER_TIERS.map(tierHtml).join('') +
      '<div class="card" style="margin-bottom:12px">' +
      '<p class="title-md" style="margin:0 0 4px">Custom amount</p>' +
      '<p class="body-3" style="margin:0 0 12px">Enter any amount in USD. Codes are one per dollar.</p>' +
      '<input type="text" id="hm-custom-price" class="textarea" inputmode="numeric" pattern="[0-9]*"' +
      ' autocomplete="off" maxlength="9" placeholder="e.g. 12000" value="' + esc(String(S.customPrice || '')) + '" style="padding:12px">' +
      '<button class="btn full" id="hm-custom-buy" style="margin-top:10px;text-transform:none;letter-spacing:0">BUY</button>' +
      '</div>' +
      '<button class="text-btn" id="hm-contact" style="margin:6px auto 0;display:block">Contact us</button>';
  }

  // The sliders and the custom box take the same path as a pack; only the
  // amount and the pack id differ, so nothing about the existing flow changes.
  function startSliderPayment(amount, packId) {
    if (!S.user || S.user.isAnonymous) {
      S.pendingPack = { packId, amount: String(amount) };
      navigate('login');
      return;
    }
    createPayment(String(amount), packId);
  }

  function stepHtml(title, desc) {
    return '<div class="step-row"><span class="ico">&#128273;</span><div><div class="tt">' + title + '</div>' +
      '<div class="dd">' + desc + '</div></div></div>';
  }

  async function adminAddCredits(packId) {
    // Same reason as createPayment: the client may not raise its own credits.
    // /api/admin-add-test-credits checks admins/{uid} server-side.
    try {
      const token = await idToken();
      const res = await postJSON('/api/admin-add-test-credits', { pack_id: packId },
        token ? { Authorization: 'Bearer ' + token } : {});
      if (!res || !res.success) throw new Error((res && res.error) || 'rejected');
      if (S.sellerProfile && typeof res.credits === 'number') S.sellerProfile.credits = res.credits;
      await ensurePublicKey(null);
      toast((PACK_CREDITS[packId] || 0) + ' credits added - go to dashboard', 'ok');
      navigate('seller_dashboard');
    } catch (e) {
      toast('Could not add credits. Please try again.', 'err');
    }
  }

  /* ------------------------------------------------------------------ AI Try-On */
  function photoSlotHtml() {
    if (!S.photo) {
      return '<div class="picker" id="photo-picker"><div><div class="icon-box">&#128100;</div>' +
        '<p class="title-md" style="margin:0">Select Model Photo</p>' +
        '<p class="body-3" style="margin:4px 0 0">JPG or PNG &bull; Clear lighting is best</p>' +
        '<p class="tap-hint">TAP TO UPLOAD</p></div></div>' +
        '<div class="row gap-sm" style="margin-top:16px">' +
        '<button class="btn sm flat grow" data-photo="gallery" style="text-transform:none;letter-spacing:0">&#128247; Choose from Gallery</button>' +
        '<button class="btn sm grow" data-photo="camera" style="text-transform:none;letter-spacing:0">&#128248; Take a Photo</button></div>' +
        '<p class="tiny muted center" style="margin:10px 0 0">For more accurate results, hold an AA battery or a 30 cm ruler in your photo.</p>' +
        '<button class="btn outline full sm" data-photo="help" style="margin-top:10px;text-transform:none;letter-spacing:0">&#10067; Important</button>';
    }
    return '<div class="picker has-photo"><img src="' + S.photo + '" alt="Your photo"><span class="badge">Uploaded</span>' +
      '<button class="icon-btn" data-photo="remove" style="position:absolute;top:8px;left:8px;background:var(--error);color:#fff" aria-label="Remove">&#10005;</button></div>';
  }

  function clothesSlotHtml(maxClothes) {
    return (S.clothes.length
      ? '<div class="thumbs">' + S.clothes.map((c, i) =>
        '<div class="thumb"><img src="' + c + '" alt="Clothing"><button class="x" data-cloth-del="' + i + '" aria-label="Remove">&#10005;</button></div>').join('') + '</div>' +
        '<div style="height:12px"></div>'
      : '') +
      (S.clothes.length < maxClothes
        ? '<button class="btn full sm" data-cloth-add="1" style="text-transform:none;letter-spacing:0">&#10133; Add Clothing Photo</button>'
        : '<p class="body-3 center gold">Maximum ' + maxClothes + ' clothing photos added</p>');
  }

  /* ------------------------------------------------------------------------ */
  /* Buyer body measurements: per-category tabs, every field required          */
  /* ------------------------------------------------------------------------ */

  // The buyer's own measurements, by garment category (spec: a buyer trying on
  // shoes is never asked for a chest). Every field shown is required before
  // Generate unlocks, and the server re-checks the same list.
  const BUYER_CAT_ORDER = ['outerwear', 'top', 'bottom', 'dress', 'suit', 'shoes', 'accessory'];
  const BUYER_CAT_LABELS = {
    outerwear: 'Coat / jacket', top: 'Top / shirt', bottom: 'Trousers / skirt', dress: 'Dress',
    suit: 'Suit', shoes: 'Shoes', accessory: 'Accessory'
  };
  const BUYER_SUBTYPES = {
    bottom: [['trousers', 'Trousers'], ['skirt', 'Skirt']],
    accessory: [['hat', 'Hat / Cap'], ['belt', 'Belt'], ['bag', 'Bag'], ['scarf', 'Scarf'],
      ['necklace', 'Necklace'], ['bracelet', 'Bracelet / Watch'], ['other', 'Other']]
  };
  const BUYER_CATEGORY_FIELDS = {
    outerwear: ['height', 'chest', 'waist', 'hip', 'shoulder', 'arm', 'sleeve', 'neck'],
    top: ['height', 'chest', 'waist', 'shoulder', 'arm', 'sleeve', 'neck'],
    bottom: {
      trousers: ['height', 'waist', 'hip', 'thigh', 'inseam', 'outseam'],
      skirt: ['height', 'waist', 'hip', 'skirtLength']
    },
    dress: ['height', 'chest', 'waist', 'hip', 'shoulder', 'torsoLength', 'sleeve'],
    suit: ['height', 'chest', 'waist', 'hip', 'shoulder', 'arm', 'sleeve', 'thigh', 'inseam', 'neck'],
    shoes: ['footLength', 'footWidth'],
    accessory: {
      hat: ['head'], belt: ['waist'], bag: [], scarf: ['neck', 'scarfLength'],
      necklace: ['neck'], bracelet: ['wrist'], other: []
    }
  };
  const BUYER_FIELD_LABELS = {
    height: 'Height', chest: 'Chest circumference', waist: 'Waist circumference', hip: 'Hip circumference',
    shoulder: 'Shoulder width', arm: 'Upper arm circumference', sleeve: 'Sleeve length',
    thigh: 'Thigh circumference', inseam: 'Inside leg', outseam: 'Outseam',
    skirtLength: 'Skirt length', torsoLength: 'Bodice length',
    footLength: 'Foot length', footWidth: 'Foot width',
    head: 'Head circumference', wrist: 'Wrist circumference', neck: 'Neck circumference',
    scarfLength: 'Scarf length'
  };

  function buyerSubtypeOf(category) {
    const list = BUYER_SUBTYPES[category];
    if (!list) return '';
    const cur = S.buyerSubtype && S.buyerSubtype[category];
    return (cur && list.some((o) => o[0] === cur)) ? cur : list[0][0];
  }

  function buyerFieldsFor(category, subtype) {
    const spec = BUYER_CATEGORY_FIELDS[category];
    if (!spec) return [];
    if (Array.isArray(spec)) return spec;
    return spec[subtype || buyerSubtypeOf(category)] || [];
  }

  function buyerMeasureKey() {
    return 'buyer_measurements_' + ((S.user && S.user.uid) || 'anon');
  }
  function loadBuyerMeasurements() {
    if (S.buyerMeasurements && Object.keys(S.buyerMeasurements).length) return;
    try {
      const raw = store.get(buyerMeasureKey(), '{}');
      const parsed = JSON.parse(raw || '{}');
      S.buyerMeasurements = (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) { S.buyerMeasurements = {}; }
  }
  function persistBuyerMeasurements() {
    try { store.set(buyerMeasureKey(), JSON.stringify(S.buyerMeasurements || {})); } catch (e) {}
  }

  // Categories detected from the QR tags on the uploaded garment photos.
  function buyerDetectedCats() {
    const out = [];
    (S.clothes || []).forEach((_, i) => {
      const entry = S.garmentTags && S.garmentTags[i];
      const t = entry && entry.tag;
      if (!t || !t.category || !BUYER_CAT_ORDER.includes(t.category)) return;
      const subtype = t.subtype || '';
      const key = t.category + '|' + subtype;
      if (!out.some((c) => c.key === key)) out.push({ key, category: t.category, subtype });
    });
    return out;
  }

  // What the buyer must fill in: every detected garment category, or -- when no
  // tag could be read -- the category they picked on the tabs themselves.
  function buyerRequiredCats() {
    const detected = buyerDetectedCats();
    if (detected.length) return detected;
    const cat = BUYER_CAT_ORDER.includes(S.buyerTab) ? S.buyerTab : 'outerwear';
    return [{ key: cat + '|' + buyerSubtypeOf(cat), category: cat, subtype: buyerSubtypeOf(cat) }];
  }

  function buyerMissingMeasurements() {
    const missing = [];
    buyerRequiredCats().forEach((c) => {
      buyerFieldsFor(c.category, c.subtype || buyerSubtypeOf(c.category)).forEach((f) => {
        const v = Number(S.buyerMeasurements && S.buyerMeasurements[f]);
        if (!(v > 0)) missing.push({ field: f, category: c.category, label: BUYER_FIELD_LABELS[f] || f });
      });
    });
    return missing;
  }

  function buyerMeasurementsCardHtml() {
    loadBuyerMeasurements();
    const detected = buyerDetectedCats();
    const manual = !detected.length;
    const tabCats = manual ? BUYER_CAT_ORDER : detected.map((d) => d.category);
    if (!tabCats.includes(S.buyerTab)) S.buyerTab = tabCats[0];
    const active = S.buyerTab;
    const sub = buyerSubtypeOf(active);
    const fields = buyerFieldsFor(active, sub);
    const missing = buyerMissingMeasurements();
    const subList = BUYER_SUBTYPES[active];
    const hasInputs = fields.length > 0;

    return '<div style="margin-top:12px">' +
      (manual
        ? '<p class="body-3 muted" style="margin:0 0 8px">No size tag was found on your garment photo. Pick the garment type, then enter your measurements for it.</p>'
        : '<p class="body-3" style="margin:0 0 8px">Detected from your garment: <strong>' +
          detected.map((d) => esc(BUYER_CAT_LABELS[d.category] || d.category)).join(', ') + '</strong></p>') +
      '<div class="tabs" style="margin:0 0 12px;flex-wrap:wrap;gap:4px">' +
      tabCats.map((cat) =>
        '<button class="tab" data-btab="' + cat + '" aria-selected="' + (cat === active) + '">' +
        esc(BUYER_CAT_LABELS[cat] || cat) + '</button>').join('') +
      '</div>' +
      (subList
        ? '<select class="select full" id="bm-subtype" style="margin-bottom:12px">' +
          subList.map((o) => '<option value="' + o[0] + '"' + (o[0] === sub ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
          '</select>'
        : '') +
      (hasInputs
        ? fields.map((f) => {
            const v = S.buyerMeasurements && S.buyerMeasurements[f];
            return '<div class="row between" style="align-items:center;margin-bottom:10px">' +
              '<span class="body-2" style="flex:1">' + esc(BUYER_FIELD_LABELS[f] || f) + ' (cm)</span>' +
              '<input class="input plain" id="bm-' + f + '" data-bm="' + f + '" inputmode="decimal" placeholder="cm"' +
              ' value="' + (v ? esc(String(v)) : '') + '" style="width:104px;text-align:center">' +
              '</div>';
          }).join('')
        : '<p class="body-3 muted" style="margin:0">No body measurements are needed for this item.</p>') +
      '<p class="body-3 center" id="bm-status" style="margin:6px 0 0">' +
      (missing.length
        ? 'Required: ' + esc(missing.map((m) => m.label).join(', '))
        : (hasInputs ? 'All required measurements are filled in.' : '')) +
      '</p>' +
      '</div>';
  }

  function refreshBuyerGate() {
    const btn = $('#at-generate');
    const status = $('#bm-status');
    const missing = buyerMissingMeasurements();
    if (btn) btn.disabled = !(S.photo && S.clothes.length && !missing.length);
    if (status) {
      if (!missing.length) {
        status.className = 'body-3 center success';
        status.textContent = 'All required measurements are filled in.';
      } else {
        status.className = 'body-3 center error';
        status.textContent = 'Required: ' + missing.map((m) => m.label).join(', ');
      }
    }
  }

  function bindBuyerMeasurements() {
    $$('[data-btab]', appEl).forEach((t) => {
      t.onclick = () => { S.buyerTab = t.dataset.btab; Views.ai_try_on(); };
    });
    const subSel = $('#bm-subtype');
    if (subSel) subSel.onchange = () => {
      S.buyerSubtype = S.buyerSubtype || {};
      S.buyerSubtype[S.buyerTab] = subSel.value;
      Views.ai_try_on();
    };
    $$('[data-bm]', appEl).forEach((inp) => {
      inp.oninput = () => {
        const f = inp.dataset.bm;
        const v = parseFloat(inp.value);
        S.buyerMeasurements = S.buyerMeasurements || {};
        if (Number.isFinite(v) && v > 0) S.buyerMeasurements[f] = v; else delete S.buyerMeasurements[f];
        persistBuyerMeasurements();
        refreshBuyerGate();
      };
    });
  }

  // Reads a WearAI QR tag off each clothing photo (server-side, the key never
  // reaches the browser) so the measurement tabs match the garments.
  async function detectGarmentTags() {
    const list = S.clothes || [];
    S.garmentTags = S.garmentTags || [];
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const entry = S.garmentTags[i];
      if (entry && entry.src === list[i]) continue;
      let tag = null;
      try {
        const token = await idToken();
        const res = await postJSON('/api/garment-tag-read', { image: list[i] }, token ? { Authorization: 'Bearer ' + token } : {});
        tag = (res && res.tag) || null;
      } catch (e) { tag = null; }
      S.garmentTags[i] = { src: list[i], tag };
      changed = true;
    }
    if (S.garmentTags.length > list.length) { S.garmentTags = S.garmentTags.slice(0, list.length); changed = true; }
    if (changed && S.route === 'ai_try_on') Views.ai_try_on();
  }

  function bindPhotoSlot(onChange) {
    $$('[data-photo]', appEl).forEach((b) => {
      b.onclick = async () => {
        const action = b.dataset.photo;
        if (action === 'remove') { S.photo = null; onChange(); return; }
        if (action === 'help') {
          alertBox('Important',
            'Please hold an AA battery (exactly 50.5 mm) or a 30 cm ruler (exactly 300 mm) in your hand, so that it is neither in front of nor behind your body, but aligned with your body. This allows AI to detect your body size based on the exact object size, which makes the clothing fit more realistically on you.');
          return;
        }
        // A phone gets the native camera through capture="environment". A
        // desktop browser ignores that attribute, so it gets the webcam here,
        // and the file picker only if there is no camera or it is refused.
        if (action === 'camera') {
          if (isMobileBrowser()) {
            const file = await pickFile('image/*', 'environment');
            if (!file) return;
            S.photo = await readFileAsDataURL(file);
          } else {
            const shot = await captureFromWebcam();
            if (shot) {
              S.photo = shot;
            } else {
              const file = await pickFile('image/*');
              if (!file) return;
              S.photo = await readFileAsDataURL(file);
            }
          }
          onChange();
          return;
        }
        const file = await pickFile('image/*');
        if (!file) return;
        S.photo = await readFileAsDataURL(file);
        onChange();
      };
    });
  }

  function bindClothesSlot(maxClothes, onChange) {
    const add = $('[data-cloth-add]', appEl);
    if (add) add.onclick = async () => {
      const file = await pickFile('image/*');
      if (!file) return;
      openImagePreview(await readFileAsDataURL(file), maxClothes, onChange);
    };
    $$('[data-cloth-del]', appEl).forEach((b) => {
      b.onclick = () => { S.clothes.splice(Number(b.dataset.clothDel), 1); onChange(); };
    });
  }

  // ImagePreviewDialog — "add as-is" or "select a specific item" (lasso cropper).
  function openImagePreview(dataUrl, maxClothes, onChange) {
    const m = openModal(
      '<h3 style="color:#fff;margin:0">Clothing Photo</h3>' +
      '<p class="body-3" style="color:rgba(255,255,255,.7)">Add as-is or select a specific item</p>' +
      '<div style="margin:16px 0;border-radius:12px;overflow:hidden;background:#232329;display:grid;place-items:center;min-height:220px">' +
      '<img src="' + dataUrl + '" style="max-width:100%;max-height:42vh;display:block">' +
      '</div>' +
      '<div class="actions"><button class="btn outline plain" id="ip-cancel">Cancel</button>' +
      '<button class="btn outline plain" id="ip-select">Select</button>' +
      '<button class="btn" id="ip-ok">Ok</button></div>'
    );
    m.style.background = '#000';
    m.style.color = '#fff';
    $('#ip-cancel', m).onclick = closeModal;
    $('#ip-ok', m).onclick = () => {
      if (S.clothes.length < maxClothes) S.clothes.push(dataUrl);
      closeModal();
      onChange();
    };
    $('#ip-select', m).onclick = () => { closeModal(); openLasso(dataUrl, maxClothes, onChange); };
  }

  // LassoSelectionDialog: freehand loops, then the pixels inside them are kept
  // and the rest becomes transparent (Android does the same with a DST_IN mask).
  function openLasso(dataUrl, maxClothes, onChange) {
    const m = openModal(
      '<div class="row between" style="align-items:flex-start">' +
      '<div><h3 style="margin:0">Select Item</h3>' +
      '<p class="body-3">Draw around items &mdash; draw multiple times for multiple items</p></div>' +
      '<button class="icon-btn ghost" id="ls-close" style="color:#fff" aria-label="Close">&#10005;</button></div>' +
      '<div class="lasso-stage" id="ls-stage" style="margin-top:12px">' +
      '<img id="ls-img" src="' + dataUrl + '" alt="Select area">' +
      '<canvas id="ls-canvas"></canvas></div>' +
      '<div class="row gap-sm" style="margin-top:12px">' +
      '<button class="btn outline plain grow" id="ls-clear">Clear All</button>' +
      '<button class="btn outline plain grow" id="ls-cancel">Cancel</button>' +
      '<button class="btn grow" id="ls-confirm">Confirm</button></div>',
      { full: true }
    );

    const stage = $('#ls-stage', m);
    const img = $('#ls-img', m);
    const canvas = $('#ls-canvas', m);
    const ctx = canvas.getContext('2d');
    const paths = [];
    let current = null;

    function redraw() {
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      const draw = (pts, color, width) => {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      };
      paths.forEach((p) => draw(p, '#6366F1', 3));
      if (current) draw(current, '#FF9800', 2);
    }

    // The canvas is positioned exactly over the rendered <img>, so the pointer
    // coordinates map 1:1 onto the displayed picture.
    function resize() {
      const ir = img.getBoundingClientRect();
      const sr = stage.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = ir.width * dpr;
      canvas.height = ir.height * dpr;
      canvas.style.left = (ir.left - sr.left) + 'px';
      canvas.style.top = (ir.top - sr.top) + 'px';
      canvas.style.width = ir.width + 'px';
      canvas.style.height = ir.height + 'px';
      redraw();
    }

    function point(e) {
      const r = canvas.getBoundingClientRect();
      const src = e.touches ? e.touches[0] : e;
      return { x: src.clientX - r.left, y: src.clientY - r.top };
    }
    const start = (e) => { e.preventDefault(); current = [point(e)]; redraw(); };
    const move = (e) => { if (!current) return; e.preventDefault(); current.push(point(e)); redraw(); };
    const end = (e) => {
      if (!current) return;
      if (e) e.preventDefault();
      if (current.length > 3) paths.push(current);
      current = null;
      redraw();
    };

    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end, { passive: false });
    window.addEventListener('resize', resize);
    setTimeout(resize, 60);

    function teardown() { window.removeEventListener('resize', resize); closeModal(); }
    $('#ls-close', m).onclick = () => { teardown(); onChange(); };
    $('#ls-cancel', m).onclick = () => { teardown(); onChange(); };
    $('#ls-clear', m).onclick = () => { paths.length = 0; current = null; redraw(); };
    $('#ls-confirm', m).onclick = async () => {
      if (!paths.length) { toast('Draw around at least one item first.'); return; }
      const rect = canvas.getBoundingClientRect();
      const cropped = await cropToLasso(img, paths, rect.width, rect.height);
      teardown();
      if (cropped && S.clothes.length < maxClothes) S.clothes.push(cropped);
      onChange();
    };
  }

  async function cropToLasso(img, paths, viewW, viewH) {
    const source = await loadImage(img.src);
    const scaleX = source.naturalWidth / viewW;
    const scaleY = source.naturalHeight / viewH;

    const mask = document.createElement('canvas');
    mask.width = source.naturalWidth;
    mask.height = source.naturalHeight;
    const mctx = mask.getContext('2d');
    mctx.fillStyle = '#fff';
    let minX = mask.width, maxX = 0, minY = mask.height, maxY = 0;
    paths.forEach((pts) => {
      mctx.beginPath();
      pts.forEach((p, i) => {
        const x = p.x * scaleX;
        const y = p.y * scaleY;
        if (i === 0) mctx.moveTo(x, y); else mctx.lineTo(x, y);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      });
      mctx.closePath();
      mctx.fill();
    });
    if (maxX <= minX || maxY <= minY) return null;

    const out = document.createElement('canvas');
    out.width = source.naturalWidth;
    out.height = source.naturalHeight;
    const octx = out.getContext('2d');
    octx.drawImage(source, 0, 0);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(mask, 0, 0);
    octx.globalCompositeOperation = 'source-over';

    const w = Math.max(1, Math.round(maxX - minX));
    const h = Math.max(1, Math.round(maxY - minY));
    const crop = document.createElement('canvas');
    crop.width = w;
    crop.height = h;
    crop.getContext('2d').drawImage(out, Math.round(minX), Math.round(minY), w, h, 0, 0, w, h);
    return crop.toDataURL('image/png');
  }

  async function saveBuyerMeasurements(measurements) {
    if (!S.user) return;
    const token = await idToken();
    if (!token) return;
    try {
      await postJSON('/api/buyer-measurements', { body_measurements: measurements }, { Authorization: 'Bearer ' + token });
    } catch (e) { /* measurements are optional; never block a render */ }
  }

  Views.ai_try_on = function () {
    const maxClothes = S.isSellerTestMode ? FREE_TRIAL_MAX_CLOTHING : MAX_CLOTHING;
    setScreen(
      '<div class="screen">' +
      topbar({ left: backBtn('home'), small: true, title: 'AI Try-On' }) +
      '<div class="screen-body narrow">' +
      '<h1 class="center gold" style="font-size:28px">&#128087; AI Virtual Try-On</h1>' +
      '<p class="body-3 center" style="margin-top:8px">Upload your photos and let AI do the magic!</p>' +

      '<div class="card" style="margin-top:28px">' +
      '<p class="title-md center">1&#65039;&#8419; Your Full Body Photo</p>' +
      '<p class="body-3 center" style="margin:8px 0 16px">Upload a clear full-body photo of yourself</p>' +
      photoSlotHtml() +
      '</div>' +

      '<div class="card" style="margin-top:20px">' +
      '<p class="title-md center">2&#65039;&#8419; Clothing Photos (up to ' + maxClothes + ')</p>' +
      '<p class="body-3 center" style="margin:4px 0 16px">' +
      (S.isSellerTestMode ? 'Preview mode allows up to 5 clothing photos. Get the Test Pack for the full experience.' : 'Add multiple items: shirt, hat, pants...') +
      '</p>' +
      clothesSlotHtml(maxClothes) +
      '</div>' +

      // Per-category body measurements. The tabs follow the QR tags on the
      // garment photos (or the buyer's own pick when no tag was found), and
      // every field of the required categories must be filled before Generate.
      '<div class="card" style="margin-top:20px">' +
      '<div class="row between"><p class="title-md" style="margin:0">Body Measurements</p>' +
      '<button class="icon-btn ghost" id="at-measure-help" aria-label="Help">&#10067;</button></div>' +
      buyerMeasurementsCardHtml() +
      '</div>' +

      '<div style="height:24px"></div>' +
      '<button class="btn full" id="at-generate"' + (S.photo && S.clothes.length && !buyerMissingMeasurements().length ? '' : ' disabled') + '>&#127912; Generate Try-On</button>' +
      (S.result ? '<div class="card" style="margin-top:24px;padding:0;overflow:hidden"><img src="' + S.result + '" style="width:100%;display:block" alt="Result"></div>' : '') +
      '<p class="tiny muted center" style="margin:16px 0 0">&#128161; Tip: For best results, use clear, well-lit photos</p>' +
      '</div></div>'
    );

    const repaint = () => Views.ai_try_on();
    bindPhotoSlot(repaint);
    bindClothesSlot(maxClothes, () => { Views.ai_try_on(); detectGarmentTags(); });
    bindBuyerMeasurements();
    $('#at-measure-help').onclick = () => alertBox('Important',
      'These are your own body measurements, typed in. They are not detected from the photo -- ' +
      'the AI only uses the numbers you enter here. Every field of the garment type you are ' +
      'trying on is required: that is what lets the result show a garment as genuinely too tight ' +
      'or too loose.');

    $('#at-generate').onclick = async () => {
      const missing = buyerMissingMeasurements();
      if (missing.length) { toast('Please fill in the required measurements first.', 'err'); return; }
      const measurements = Object.assign({}, S.buyerMeasurements || {});
      persistBuyerMeasurements();
      if (Object.keys(measurements).length) await saveBuyerMeasurements(measurements);
      await generateTryOn(measurements);
    };
    if (S.clothes && S.clothes.length) detectGarmentTags();
  };

  /* ------------------------------------------------------------------ Try-on steps */
  Views.tryon_step1 = function () {
    setScreen(
      '<div class="screen">' + topbar({ plain: true, left: backBtn('home'), small: true, title: 'Your Photo' }) +
      '<div class="screen-body narrow">' +
      '<p class="body-2 center">Upload a portrait of yourself. Avoid loose-fitting clothes or complex patterns for the best styling results.</p>' +
      '<div style="margin-top:24px">' + photoSlotHtml() + '</div>' +
      '<div class="card" style="margin-top:20px">' +
      '<div class="row between"><p class="title-md" style="margin:0">Body Measurements</p>' +
      '<button class="icon-btn ghost" id="s1-help" aria-label="Help">&#10067;</button></div>' +
      buyerMeasurementsCardHtml() +
      '</div>' +
      '<div style="height:24px"></div>' +
      '<button class="btn full" id="s1-next"' + (S.photo ? '' : ' disabled') + '>NEXT</button>' +
      '</div></div>'
    );
    bindPhotoSlot(() => Views.tryon_step1());
    bindBuyerMeasurements();
    $('#s1-help').onclick = () => alertBox('Important',
      'AI uses the AA battery (50.5 mm) or 30 cm ruler (300 mm) size to detect your body measurements. However, in the photo you upload, some parts may be covered by your current clothing, and AI may not be able to detect the size. Filling these required fields helps you choose more accurately.');
    $('#s1-next').onclick = async () => {
      const measurements = Object.assign({}, S.buyerMeasurements || {});
      persistBuyerMeasurements();
      if (Object.keys(measurements).length) await saveBuyerMeasurements(measurements);
      navigate(S.clothes.length ? 'processing' : 'tryon_step2');
    };
  };

  Views.tryon_step2 = function () {
    setScreen(
      '<div class="screen">' + topbar({ plain: true, left: backBtn('tryon_step1'), small: true, title: 'Select Clothing' }) +
      '<div class="screen-body narrow">' +
      '<p class="body-2 center">Choose the clothing items you want to try on. You can select up to 5 items.</p>' +
      '<div style="margin-top:16px">' + clothesSlotHtml(MAX_CLOTHING) + '</div>' +
      '<div style="height:24px"></div>' +
      '<button class="btn full" id="s2-generate"' + (S.clothes.length ? '' : ' disabled') + '>GENERATE PREVIEW</button>' +
      '</div></div>'
    );
    bindClothesSlot(MAX_CLOTHING, () => Views.tryon_step2());
    $('#s2-generate').onclick = () => generateTryOn();
  };

  Views.processing = function () {
    setScreen(
      '<div class="screen">' + topbar({ plain: true, small: true, title: 'Generating...' }) +
      '<div class="screen-body narrow center-col" style="min-height:70vh">' +
      '<div class="pulse" style="width:72px;height:72px;border-width:6px"></div>' +
      '<p class="title-md" style="margin-top:24px">AI is weaving the fabric...</p>' +
      '<p class="body-3" style="margin-top:8px;max-width:320px">Please wait while AI creates your virtual try-on preview. This usually takes 15-25 seconds.</p>' +
      '</div></div>'
    );
  };

  Views.result = function () {
    setScreen(
      '<div class="screen">' + topbar({ plain: true, left: backBtn('home'), small: true, title: 'Your Preview' }) +
      '<div class="screen-body narrow">' +
      (S.result
        ? '<div class="card flush"><img src="' + S.result + '" style="width:100%;display:block" alt="Generated preview"></div>'
        : '<div class="pulse" style="width:40px;height:40px;margin:80px auto"></div>') +
      '<div class="row gap-sm" style="margin-top:16px">' +
      '<button class="btn outline plain grow" id="rs-share" style="text-transform:none;letter-spacing:0">&#128228; Share</button>' +
      '<button class="btn grow" id="rs-save" style="text-transform:none;letter-spacing:0">&#128190; Save</button></div>' +
      '<button class="btn full" id="rs-another" style="margin-top:12px">TRY ANOTHER</button>' +
      '</div></div>'
    );
    $('#rs-share').onclick = () => { if (S.result) shareDataUrl(S.result, 'wearai-look.jpg'); };
    $('#rs-save').onclick = async () => {
      if (!S.result) return;
      // Already saved automatically on generation; only save if it is missing
      // (for example a result restored from an older session).
      if (S.savedLooks.some((l) => l.image === S.result)) {
        toast('Already in your history', 'ok');
        return;
      }
      if (await looksAdd(S.result)) {
        S.savedLooks = await looksAll();
        toast('Saved to your history!', 'ok');
      } else {
        toast('Could not save to history.', 'err');
      }
    };
    $('#rs-another').onclick = () => {
      S.photo = null;
      S.clothes = [];
      S.result = null;
      navigate('home');
    };
  };

  /* ------------------------------------------------------------------ Paywall */
  Views.paywall = function () {
    const isBuyer = S.paywallTab === 0;
    const plan = PAYWALL_PLANS[S.paywallPlan];
    const flow = S.payment || { state: 'idle' };

    const paymentPanel =
      flow.state === 'creating'
        ? '<div class="center"><div class="pulse"></div><p class="body-3" style="margin-top:8px">Creating payment...</p></div>'
        : flow.state === 'waiting'
          ? payWaitingHtml(flow)
          : flow.state === 'success'
            ? '<div class="pay-panel"><p style="font-size:48px;margin:0">&#9989;</p>' +
              '<p class="title-md" style="margin:8px 0">&#9989; Payment Confirmed!</p>' +
              '<p class="body-3" style="margin:0">Credits added to your account.</p>' +
              '<button class="btn full sm" id="pw-pay-dashboard" style="margin-top:16px;text-transform:none;letter-spacing:0">Go to Seller Dashboard</button>' +
              '<button class="text-btn plain" id="pw-pay-ok">Close</button></div>'
            : flow.state === 'error'
              ? '<div class="center"><p class="error body-3">' + esc(flow.message) + '</p>' +
                '<button class="btn sm flat" id="pw-pay-retry" style="margin-top:8px;text-transform:none;letter-spacing:0">Try Again</button></div>'
              : S.user
                ? '<button class="btn full" id="pw-buy">' + (isBuyer ? 'BUY &middot; $7' : 'BUY') + '</button>'
                : '<button class="btn full" id="pw-login">LOG IN TO BUY</button>' +
                  '<p class="tiny error center" style="margin-top:8px">You must be logged in to proceed with payment.</p>';

    const redeemCard =
      '<div class="card flat" style="background:var(--surface-variant)">' +
      '<p class="title-md center" style="margin:0 0 8px">Have a referral code?</p>' +
      '<div class="row gap-sm"><input class="input plain grow" id="pw-code" placeholder="Enter Code" style="text-transform:uppercase">' +
      '<button class="btn sm flat" id="pw-redeem">Redeem</button></div>' +
      (S.referralMessage ? '<p class="tiny ' + (/success/i.test(S.referralMessage) ? 'success' : 'error') + ' center" style="margin:8px 0 0">' + esc(S.referralMessage) + '</p>' : '') +
      '</div>';

    const buyerBody =
      '<div style="width:64px;height:64px;border-radius:18px;margin:0 auto;background:rgba(212,175,55,.15);display:grid;place-items:center;font-size:30px;color:var(--primary)">&#11088;</div>' +
      '<h1 class="headline center" style="margin-top:16px">You\'ve used your 10 free try-ons</h1>' +
      '<p class="body-2 center" style="margin-top:12px">There is nothing to buy right now &mdash; check back soon.</p>' +
      '<div style="height:16px"></div>' + redeemCard;

    const businessBody =
      '<div class="stack">' + ['Generate Premium Codes for customers', 'Bulk try-on generation APIs (Coming Soon)', 'Dedicated Account Manager', 'Custom branding integration'].map((f) =>
        '<div class="feature"><span class="tick">&#10003;</span><span>' + esc(f) + '</span></div>').join('') + '</div>' +
      '<p class="title-md gold" style="margin:24px 0 12px;letter-spacing:1px">Business Photo Plans</p>' +
      '<div class="stack">' + PAYWALL_PLANS.map((p, i) =>
        '<div class="plan" data-selected="' + (S.paywallPlan === i) + '" data-pplan="' + i + '">' +
        '<div class="grow"><div class="body-2 bold">' + esc(p.title) + '</div>' +
        '<div style="font-size:20px;font-weight:800">' + esc(p.price) + '</div></div><div class="radio"></div></div>').join('') + '</div>' +
      '<div style="height:24px"></div>' + paymentPanel;

    setScreen(
      '<div class="screen">' + topbar({ plain: true, left: backBtn('home'), small: true, title: '' }) +
      '<div class="screen-body narrow">' +
      (isBuyer
        ? buyerBody
        : '<div style="width:64px;height:64px;border-radius:18px;margin:0 auto;background:rgba(212,175,55,.15);display:grid;place-items:center;font-size:30px;color:var(--primary)">&#11088;</div>' +
          '<p class="eyebrow" style="margin-top:16px">WEARAI PREMIUM</p>' +
          '<h1 class="headline center" style="margin-top:8px">Unlock Your Complete Fashion Studio</h1>' +
          '<p class="body-2 center" style="margin-top:12px">Gain unrestricted styling capabilities, premium fits, and limitless virtual styling.</p>' +
          '<div style="height:24px"></div>' + businessBody) +
      '<button class="text-btn plain full" id="pw-close" style="margin-top:16px">NOT NOW, BACK TO APP</button>' +
      '</div></div>'
    );

    $$('[data-ptab]', appEl).forEach((t) => {
      t.onclick = () => { S.paywallTab = parseInt(t.dataset.ptab, 10); Views.paywall(); };
    });
    $$('[data-pplan]', appEl).forEach((t) => {
      t.onclick = () => { S.paywallPlan = parseInt(t.dataset.pplan, 10); Views.paywall(); };
    });
    $('#pw-close').onclick = () => navigate('home');
    const redeem = $('#pw-redeem');
    if (redeem) redeem.onclick = async () => {
      const code = ($('#pw-code') || {}).value || '';
      if (!code.trim()) return;
      await redeemReferralCode(code, S.user ? S.user.uid : null);
      Views.paywall();
    };
    const buy = $('#pw-buy');
    if (buy) buy.onclick = () => createPayment(plan.price.replace('$', ''), plan.id);
    const login = $('#pw-login');
    if (login) login.onclick = () => {
      S.pendingPack = { packId: plan.id, amount: plan.price.replace('$', '') };
      navigate('login');
    };
    const ok = $('#pw-pay-ok'); if (ok) ok.onclick = resetPayment;
    const retry = $('#pw-pay-retry'); if (retry) retry.onclick = resetPayment;
    const dash = $('#pw-pay-dashboard'); if (dash) dash.onclick = () => { resetPayment(); navigate('seller_dashboard'); };
    const create = $('#pw-pay-create'); if (create) create.onclick = () => { resetPayment(); navigate('ai_try_on'); };
    bindPayButtons();
  };

  /* ------------------------------------------------------------------ Seller dashboard */
  /* ======================================================================== */
  /* 10b. Model size tag                                                      */
  /* ======================================================================== */

  // Mirrors lib/garment-tag.js. The payload stores indices into these lists, so
  // the order is part of the format: append, never reorder.
  const TAG_CATEGORIES = [
    ['outerwear', 'Coat / jacket'], ['top', 'Top / shirt'], ['bottom', 'Trousers / skirt'],
    ['dress', 'Dress'], ['suit', 'Suit'], ['shoes', 'Shoes'], ['accessory', 'Accessory']
  ];
  const TAG_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'one-size'];

  // Mirrors lib/garment-tag.js. Every measurement the tag can carry, with the
  // label the seller sees. Values are whole centimetres (shoe size is the EU
  // number). Only the fields of the chosen category/subtype are ever shown.
  const TAG_FIELD_LABELS = {
    height: 'Model height', chest: 'Chest', waist: 'Waist', hip: 'Hip', shoulder: 'Shoulder width',
    sleeve: 'Sleeve length', inseam: 'Inside leg', thigh: 'Thigh', neck: 'Neck',
    arm: 'Upper arm circumference', outseam: 'Outseam', skirtLength: 'Skirt length',
    footLength: 'Foot length', footWidth: 'Foot width', shoeSize: 'Shoe size (EU)',
    head: 'Head circumference', wrist: 'Wrist circumference',
    bagWidth: 'Bag width', bagHeight: 'Bag height', bagDepth: 'Bag depth',
    scarfLength: 'Length', scarfWidth: 'Width', torsoLength: 'Bodice length'
  };

  // Sub-choices for the two categories that need them (same order as the lib).
  const TAG_SUBTYPES = {
    bottom: [['trousers', 'Trousers'], ['skirt', 'Skirt']],
    accessory: [['hat', 'Hat / Cap'], ['belt', 'Belt'], ['bag', 'Bag'], ['scarf', 'Scarf'],
      ['necklace', 'Necklace'], ['bracelet', 'Bracelet / Watch'], ['other', 'Other']]
  };

  const TAG_CATEGORY_FIELDS = {
    outerwear: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'arm', 'neck'],
    top: ['height', 'chest', 'waist', 'shoulder', 'sleeve', 'arm', 'neck'],
    bottom: {
      trousers: ['height', 'waist', 'hip', 'thigh', 'inseam', 'outseam'],
      skirt: ['height', 'waist', 'hip', 'skirtLength']
    },
    dress: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'neck'],
    suit: ['height', 'chest', 'waist', 'hip', 'shoulder', 'sleeve', 'thigh', 'inseam', 'neck'],
    shoes: ['footLength', 'footWidth', 'shoeSize'],
    accessory: {
      hat: ['head'], belt: ['waist'], bag: ['bagWidth', 'bagHeight', 'bagDepth'],
      scarf: ['scarfLength', 'scarfWidth'], necklace: ['neck'], bracelet: ['wrist'],
      other: ['scarfLength', 'scarfWidth']
    }
  };

  function tagSubtypeOf(category) {
    const list = TAG_SUBTYPES[category];
    if (!list) return '';
    return (S.gtSubtype && list.some((o) => o[0] === S.gtSubtype)) ? S.gtSubtype : list[0][0];
  }

  function tagFieldsFor(category, subtype) {
    const spec = TAG_CATEGORY_FIELDS[category];
    if (!spec) return [];
    if (Array.isArray(spec)) return spec;
    return spec[subtype] || spec[Object.keys(spec)[0]] || [];
  }

  function tagFieldHtml(fields) {
    return fields.map((name) =>
      '<div class="row between" style="align-items:center;margin-bottom:10px">' +
      '<span class="body-2" style="flex:1">' + esc(TAG_FIELD_LABELS[name] || name) + '</span>' +
      '<input class="input plain" id="gt-' + name + '" inputmode="decimal" placeholder="' +
      (name === 'shoeSize' ? 'EU' : 'cm') + '"' +
      ' style="width:104px;text-align:center">' +
      '</div>').join('');
  }

  function readTagFields(fields) {
    const out = {};
    (fields || []).forEach((name) => {
      const el = $('#gt-' + name);
      const raw = ((el && el.value) || '').trim();
      if (!raw) return; // blank means "not measured", not zero
      const n = parseFloat(raw);
      if (Number.isFinite(n) && n > 0) out[name] = n;
    });
    return out;
  }

  /**
   * The seller's half of the garment tag: upload the photo they are about to
   * post, type the model's measurements, and get the photo back with the code
   * printed in the corner. The buyer's app reads that code off a screenshot, so
   * the try-on finally knows what size the garment is instead of guessing.
   */
  Views.garment_tag = function () {
    if (!S.user) { navigate('login'); return; }

    setScreen(
      '<div class="screen">' + topbar({ left: backBtn('seller_dashboard'), small: true, title: 'Model Size Tag' }) +
      '<div class="screen-body wide">' +
      '<p class="body-2">Upload the photo you are about to post, then enter the measurements of the model wearing the garment. We print them into the corner of the picture as a code that only WearAI can read &mdash; so when a buyer screenshots your post, the try-on knows what size it really is.</p>' +

      '<div class="card" style="margin-top:14px">' +
      '<p class="body-2 bold" style="margin:0 0 10px">1. Photo</p>' +
      '<div id="gt-preview" class="center"></div>' +
      '<button class="btn full sm outline" id="gt-pick" style="margin-top:10px;text-transform:none;letter-spacing:0"></button>' +
      '</div>' +

      '<div class="card" style="margin-top:12px">' +
      '<p class="body-2 bold" style="margin:0 0 10px">2. The garment</p>' +
      '<div class="row gap-sm">' +
      '<select class="select grow" id="gt-category">' +
      TAG_CATEGORIES.map((c) => '<option value="' + c[0] + '"' + (S.gtCategory === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>').join('') +
      '</select>' +
      '<select class="select" id="gt-size" style="max-width:132px">' +
      TAG_SIZES.map((s) => '<option' + (S.gtSize === s ? ' selected' : '') + '>' + s + '</option>').join('') +
      '</select>' +
      '</div>' +
      '<select class="select full" id="gt-subtype" style="margin-top:10px;display:none"></select>' +
      '</div>' +

      '<div class="card" style="margin-top:12px">' +
      '<p class="body-2 bold" style="margin:0 0 4px">3. The model</p>' +
      '<p class="body-3 muted" style="margin:0 0 12px">Only the measurements for the garment type you chose. Anything you leave blank is simply not recorded.</p>' +
      '<div id="gt-fields"></div>' +
      '</div>' +

      '<button class="btn full" id="gt-create" style="margin-top:16px">ADD TAG TO PHOTO</button>' +
      '<p class="body-3 center" id="gt-status" style="margin:10px 0 0;min-height:18px"></p>' +
      '<div id="gt-result"></div>' +
      '<div style="height:40px"></div>' +
      '</div></div>'
    );

    // Per-category field sets. Values are kept per category+subtype so switching
    // the category never carries a chest into a shoes tag (or back).
    S.gtValues = S.gtValues || {};
    S.gtCategory = S.gtCategory || 'outerwear';
    const gtCatSel = $('#gt-category');
    const gtSubSel = $('#gt-subtype');
    const gtFieldsBox = $('#gt-fields');
    const gtKey = () => S.gtCategory + '|' + tagSubtypeOf(S.gtCategory);

    const gtSnapshot = () => {
      if (!gtFieldsBox) return;
      const f = tagFieldsFor(S.gtCategory, tagSubtypeOf(S.gtCategory));
      S.gtValues[gtKey()] = readTagFields(f);
    };
    const gtPaintFields = () => {
      const sub = tagSubtypeOf(S.gtCategory);
      const fields = tagFieldsFor(S.gtCategory, sub);
      gtFieldsBox.innerHTML = tagFieldHtml(fields);
      const vals = S.gtValues[gtKey()] || {};
      fields.forEach((name) => { const el = $('#gt-' + name); if (el && vals[name] !== undefined) el.value = vals[name]; });
      const subList = TAG_SUBTYPES[S.gtCategory];
      if (subList) {
        gtSubSel.style.display = '';
        gtSubSel.innerHTML = subList.map((o) => '<option value="' + o[0] + '"' + (o[0] === sub ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('');
      } else {
        gtSubSel.style.display = 'none';
        gtSubSel.innerHTML = '';
      }
    };
    gtCatSel.onchange = () => {
      gtSnapshot();
      S.gtCategory = gtCatSel.value;
      S.gtSubtype = tagSubtypeOf(S.gtCategory);
      gtPaintFields();
    };
    gtSubSel.onchange = () => {
      gtSnapshot();
      S.gtSubtype = gtSubSel.value;
      gtPaintFields();
    };
    gtPaintFields();

    const paintPhoto = () => {
      $('#gt-preview').innerHTML = S.gtPhoto
        ? '<img src="' + S.gtPhoto + '" alt="Selected photo" style="max-width:100%;border-radius:12px">'
        : '<p class="body-3 muted" style="margin:0">No photo yet. You can still create the code on its own and place it yourself.</p>';
      $('#gt-pick').innerHTML = S.gtPhoto ? '&#128247; CHANGE PHOTO' : '&#128247; CHOOSE PHOTO';
    };
    paintPhoto();
    if (S.gtTagged) paintTagResult();

    $('#gt-pick').onclick = async () => {
      const file = await pickFile('image/*');
      if (!file) return;
      S.gtPhoto = await readFileAsDataURL(file);
      S.gtTagged = null;
      $('#gt-result').innerHTML = '';
      paintPhoto();
    };

    $('#gt-create').onclick = async () => {
      const status = $('#gt-status');
      S.gtCategory = $('#gt-category').value;
      S.gtSubtype = tagSubtypeOf(S.gtCategory);
      S.gtSize = $('#gt-size').value;
      const tagFields = tagFieldsFor(S.gtCategory, S.gtSubtype);
      const measurements = readTagFields(tagFields);
      S.gtValues[gtKey()] = measurements;

      if (!Object.keys(measurements).length) {
        status.className = 'body-3 center error';
        status.textContent = 'Enter at least one measurement, otherwise the tag carries nothing useful.';
        return;
      }

      const btn = $('#gt-create');
      btn.disabled = true;
      status.className = 'body-3 center muted';
      status.textContent = 'Creating the tag...';
      try {
        const token = await idToken();
        if (!token) throw new Error('Your session expired. Sign in again.');
        const image = S.gtPhoto ? await toJpegBase64(S.gtPhoto, 1080) : null;
        const res = await fetch('/api/garment-tag', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({
            image: image ? 'data:image/jpeg;base64,' + image : undefined,
            tag: Object.assign({ category: S.gtCategory, subtype: S.gtSubtype || undefined, size: S.gtSize }, measurements)
          })
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Could not create the tag.');
        }
        const description = decodeURIComponent(res.headers.get('X-WearAI-Tag') || '');
        S.gtTagged = await readFileAsDataURL(await res.blob());
        S.gtDescription = description;
        paintTagResult();
        status.className = 'body-3 center success';
        status.textContent = 'Tag added.';
      } catch (e) {
        status.className = 'body-3 center error';
        status.textContent = e.message || 'Something went wrong.';
      } finally {
        btn.disabled = false;
      }
    };
  };

  function paintTagResult() {
    const box = $('#gt-result');
    if (!box || !S.gtTagged) return;
    box.innerHTML = '<p class="body-2 bold" style="margin:18px 0 8px">Your tagged photo</p>' +
      '<div class="center"><img src="' + S.gtTagged + '" alt="Photo carrying the size tag" style="max-width:100%;border-radius:12px"></div>' +
      (S.gtDescription ? '<p class="body-3 muted center" style="margin:8px 0 0">Carries: ' + esc(S.gtDescription) + '</p>' : '') +
      '<button class="btn full sm" id="gt-download" style="margin-top:12px">DOWNLOAD PHOTO</button>' +
      '<button class="btn full sm outline" id="gt-share" style="margin-top:8px;text-transform:none;letter-spacing:0">SHARE</button>' +
      '<button class="btn full sm outline" id="gt-badge" style="margin-top:8px;text-transform:none;letter-spacing:0">JUST THE CODE (to place it yourself)</button>';
    $('#gt-download').onclick = () => downloadDataUrl(S.gtTagged, 'wearai-tagged.png');
    $('#gt-share').onclick = () => shareDataUrl(S.gtTagged, 'wearai-tagged.png');
    $('#gt-badge').onclick = downloadTagBadge;
  }

  // Sellers who compose in Canva or Photoshop want the badge on its own.
  async function downloadTagBadge() {
    try {
      const token = await idToken();
      if (!token) throw new Error('Your session expired. Sign in again.');
      const res = await fetch('/api/garment-tag?badge=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          tag: Object.assign({ category: S.gtCategory, subtype: S.gtSubtype || undefined, size: S.gtSize }, S.gtValues[gtKey()] || {})
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not create the code.');
      }
      downloadDataUrl(await readFileAsDataURL(await res.blob()), 'wearai-tag.png');
    } catch (e) {
      toast(e.message || 'Could not create the code.', 'err');
    }
  }

  Views.seller_dashboard = async function () {
    if (!S.user) { navigate('login'); return; }
    loadingScreen('Loading dashboard...');
    await loadSellerProfile();
    await loadCodes();
    paintSeller();
  };

  // Admin only: who accepted the try-on terms, with the full address and the
  // exact time the server recorded it. Split into sellers (bought a package)
  // and buyers (came through a referral link); the server tags each row.
  function consentsHtml() {
    const items = S.consents;
    if (!items) return '<div class="card"><p class="body-3" style="margin:0">Loading acceptances...</p></div>';
    if (!items.length) return '<div class="card"><p class="body-3" style="margin:0">No acceptances recorded yet.</p></div>';

    const row = (i) => {
      const when = i.acceptedAt ? new Date(i.acceptedAt).toLocaleString('en-GB', { calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
      return '<div class="row between" style="padding:9px 0;border-bottom:1px solid rgba(128,128,128,.18)">' +
        '<span class="body-3" style="overflow:hidden;text-overflow:ellipsis">' + esc(i.email || i.uid) + '</span>' +
        '<span class="tiny muted" style="white-space:nowrap;margin-left:10px">' + esc(when) + '</span>' +
        '</div>';
    };

    const group = (title, list) =>
      '<div class="card" style="margin-top:12px"><p class="title-md" style="margin:0 0 8px">' + esc(title) + ' (' + list.length + ')</p>' +
      (list.length ? list.map(row).join('') : '<p class="body-3" style="margin:0">None yet.</p>') +
      '</div>';

    const sellers = items.filter((i) => i.role === 'seller');
    const buyers = items.filter((i) => i.role === 'buyer');
    const other = items.filter((i) => i.role !== 'seller' && i.role !== 'buyer');

    return group('Sellers', sellers) + group('Buyers', buyers) +
      (other.length ? group('Other', other) : '');
  }

  async function loadConsents() {
    try {
      const token = await idToken();
      const res = await getJSON('/api/admin-consents', token ? { Authorization: 'Bearer ' + token } : {});
      S.consents = (res && res.items) || [];
    } catch (e) {
      S.consents = [];
    }
  }

  function paintSeller() {
    const credits = (S.sellerProfile && S.sellerProfile.credits) || 0;
    const canGenerate = credits >= CODE_MIN_CREDITS;
    const batchSize = Math.min(credits, CODE_BATCH);

    setScreen(
      '<div class="screen">' + topbar({ left: backBtn('home'), small: true, title: 'Seller Dashboard' }) +
      '<div class="screen-body wide">' +
      '<div class="row between"><p class="bold" style="font-size:18px;margin:0">Available Credits: ' + credits + '</p>' +
      '<button class="text-btn" id="sd-refresh">Refresh Sync</button></div>' +
      (credits <= lowCreditThreshold((S.sellerProfile && S.sellerProfile.totalCredits) || credits)
        ? '<p class="body-3 bold" style="margin:8px 0 0;color:var(--gold)">&#9888;&#65039; Low credits &mdash; top up so your link never runs out.</p>'
        : '') +
      '<div style="height:12px"></div>' +
      '<div class="card" id="sd-link-card"><p class="body-3 center">Loading your referral link...</p></div>' +
      '<div class="tabs" style="margin:12px 0 0">' +
      '<button class="tab" data-dtab="0" aria-selected="' + (S.dashboardTab === 2 && isAdmin() ? false : true) + '">Overview</button>' +
      (isAdmin() ? '<button class="tab" data-dtab="2" aria-selected="' + (S.dashboardTab === 2) + '">Terms</button>' : '') +
      '</div>' +
      (S.dashboardTab === 2 && isAdmin()
        ? consentsHtml()
        : overviewHtml(credits, canGenerate, batchSize)) +
      '<div style="height:40px"></div>' +
      '</div></div>'
    );

    $$('[data-dtab]', appEl).forEach((t) => {
      t.onclick = async () => {
        S.dashboardTab = parseInt(t.dataset.dtab, 10);
        if (S.dashboardTab === 2) await loadConsents();
        paintSeller();
      };
    });
    $('#sd-refresh').onclick = async () => {
      await loadSellerProfile();
      await loadCodes();
      paintSeller();
      toast('Synced', 'ok');
    };
    renderLinkCard();

    const platform = $('#sd-platform');
    if (platform) platform.onchange = () => { S.platform = platform.value; };
    const saveId = $('#sd-save-id');
    if (saveId) saveId.onclick = async () => {
      const handle = (($('#sd-page-id') || {}).value || '').trim();
      S.sellerPageId = handle;
      store.set('seller_page_id', handle);
      await saveSellerSocial(S.platform, handle);
      toast('Saved: ' + S.platform + ' @' + handle, 'ok');
    };
    const info = $('#sd-page-info');
    if (info) info.onclick = () => alertBox('Why enter your Page ID?',
      'The buyer also takes a photo holding an AA battery (50.5 mm) or a 30 cm ruler (300 mm) and uploads it. They see the seller\'s clothing on their own body. The AI detects the buyer\'s body measurements based on the battery/ruler size, and based on the clothing size, puts the clothing on the buyer. So the buyer can see the real size of the clothing on their body.');
    const gen = $('#sd-generate');
    if (gen) gen.onclick = generateReferralCodes;
    const scan = $('#sd-scan');
    if (scan) scan.onclick = () => navigate('scanner', { campaign: false });
    const tagBtn = $('#sd-tag');
    if (tagBtn) tagBtn.onclick = () => navigate('garment_tag');
    $$('[data-copy-code]', appEl).forEach((b) => {
      b.onclick = async () => { if (await copyText(b.dataset.copyCode)) toast('Code Copied!', 'ok'); };
    });
    $$('[data-codes-tab]', appEl).forEach((b) => {
      b.onclick = () => {
        codesTab = parseInt(b.dataset.codesTab, 10) || 0;
        paintSeller();
        // The page keeps its scroll offset across the re-render, so switching
        // from a long Available list to a short Used one landed past the end of
        // the new list and showed nothing. Same bug as the Android LazyColumn.
        window.scrollTo(0, 0);
      };
    });
    bindCustomersTab();
  }

  function renderLinkCard() {
    const card = $('#sd-link-card');
    if (!card) return;
    const publicKey = (S.sellerProfile && S.sellerProfile.publicKey) || '';
    const credits = (S.sellerProfile && S.sellerProfile.credits) || 0;

    if (!publicKey) {
      // Two situations look identical here, so say which one it is: a seller
      // with no credits genuinely has nothing yet, while one holding credits is
      // mid-provisioning and just needs a retry.
      card.innerHTML = '<p class="title-md center" style="margin:0">Your Referral Link</p>' +
        '<p class="body-3 bold center error">' +
        (credits > 0 ? 'Preparing your link...' : 'Buy a pack to get your referral link') + '</p>' +
        (credits > 0 ? '<div class="center"><button class="text-btn" id="sd-link-retry">Refresh</button></div>' : '');
      const retry = $('#sd-link-retry');
      if (retry) retry.onclick = async () => {
        await ensurePublicKey(null);
        await loadSellerProfile();
        paintSeller();
      };
      return;
    }

    const link = REFERRAL_LINK_BASE + publicKey;
    card.innerHTML = '<p class="title-md center" style="margin:0">Your Referral Link</p>' +
      '<div class="link-box" style="margin-top:8px">' + esc(link) + '</div>' +
      '<div class="row gap-sm" style="margin-top:8px">' +
      '<button class="btn sm grow" id="sd-copy-link" style="text-transform:none;letter-spacing:0">&#128203; Copy Link</button>' +
      '<button class="btn sm outline grow" id="sd-share-link" style="text-transform:none;letter-spacing:0">&#128228; Share</button></div>' +
      '<p class="body-3 center" id="sd-link-status" style="margin:6px 0 0"></p>';

    $('#sd-copy-link').onclick = async () => { if (await copyText(link)) toast('Link copied!', 'ok'); };
    $('#sd-share-link').onclick = async () => {
      if (navigator.share) {
        try { await navigator.share({ title: 'Share your WearAI referral link', text: link }); return; } catch (e) {}
      }
      if (await copyText(link)) toast('Link copied!', 'ok');
    };

    linkStatus(publicKey).then((status) => {
      const el = $('#sd-link-status');
      if (!el || !status) return;
      const open = status.openCodes || 0;
      const size = status.batchSize || 10;
      el.innerHTML = open > 0
        ? '<span class="success bold">' + open + ' of ' + size + ' codes ready</span>'
        : '<span class="error bold">Your link is refilling. It tops itself back up to ' + size + ' codes.</span>';
    });
  }

  function overviewHtml(credits, canGenerate, batchSize) {
    return '<div style="margin-top:16px">' +
      '<div class="row gap-sm">' +
      '<select class="select" id="sd-platform" style="max-width:150px;min-height:52px">' +
      PLATFORMS.map((p) => '<option' + (p === S.platform ? ' selected' : '') + '>' + esc(p) + '</option>').join('') +
      '</select>' +
      '<input class="input plain grow" id="sd-page-id" placeholder="Your Page ID (printed on photos)" value="' + esc(S.sellerPageId) + '">' +
      '<button class="icon-btn ghost" id="sd-page-info" aria-label="Info">&#8505;</button>' +
      '</div>' +
      '<button class="btn full sm" id="sd-save-id" style="margin-top:12px;text-transform:none;letter-spacing:0">Save ID - Displayed at bottom of photo</button>' +
      '<button class="btn full sm" id="sd-generate" style="margin-top:16px;background:var(--secondary);color:var(--on-gold)"' + (canGenerate && !S.busy ? '' : ' disabled') + '>' +
      (S.busy ? 'GENERATING ' + batchSize + ' CODES&hellip;'
        : 'GENERATE ' + batchSize + ' CODES (' + batchSize + ' CREDITS)') + '</button>' +
      (!canGenerate
        ? '<p class="body-3 bold error" style="margin-top:6px">' +
          (S.isSellerTestMode ? 'Preview mode: get the Test Pack to generate real codes.' : 'Get the Test Pack to generate your referral codes.') + '</p>'
        : '<p class="body-3 muted" style="margin-top:6px">Auto-refill: when 10 codes are left, 100 more are minted from your credits automatically.</p>') +
      '<button class="btn outline full sm" id="sd-scan" style="margin-top:12px;text-transform:none;letter-spacing:0">&#128247; SCAN SIZE</button>' +
      '<button class="btn outline full sm" id="sd-tag" style="margin-top:10px;text-transform:none;letter-spacing:0">&#127991; ADD MODEL SIZE TO PHOTO</button>' +
      (S.referralMessage
        ? '<p class="body-3 bold" style="margin-top:10px;color:' + (/generated|success/i.test(S.referralMessage) ? 'var(--success)' : 'var(--error)') + '">' + esc(S.referralMessage) + '</p>'
        : '') +
      codesSections() +
      '</div>';
  }

  // Codes are split by whether they have been redeemed. A seller handing codes
  // out needs the unused ones first and without scrolling past hundreds of dead
  // entries; the used list is history, so it comes second and has no copy button.
  function codesSections() {
    const all = S.codes || [];
    const active = all.filter((c) => c.isUsed !== true);
    const used = all.filter((c) => c.isUsed === true);

    const row = (c) =>
      '<div class="code-row"><div><div class="code">' + esc(c.code) + '</div>' +
      '<div class="tiny ' + (c.isUsed ? 'error' : 'success') + '">Status: ' + (c.isUsed ? 'USED' : 'ACTIVE') + '</div>' +
      '<div class="tiny muted">Created: ' + esc(formatDate(c.createdAt)) + '</div></div>' +
      (c.isUsed ? '' : '<button class="copy" data-copy-code="' + esc(c.code) + '" aria-label="Copy code">&#128203;</button>') +
      '</div>';

    if (!all.length) {
      return '<p class="bold" style="margin:16px 0 8px">Generated Codes (0)</p>' +
        '<p class="body-3 muted">No codes generated yet.</p>';
    }

    // Two tabs rather than one long list. In a left-to-right UI the leftmost tab
    // is read first, so the codes the seller still has to hand out go there; the
    // history sits on the right. Mirrors the Android dashboard.
    const tabBtn = (idx, label, active) =>
      '<button data-codes-tab="' + idx + '" style="flex:1;background:none;border:0;border-bottom:2px solid ' +
      (active ? 'var(--secondary)' : 'transparent') + ';color:' + (active ? 'var(--secondary)' : 'inherit') +
      ';font-weight:700;font-size:13px;padding:8px 4px;cursor:pointer">' + label + '</button>';

    const list = (items, empty) => items.length
      ? '<div class="stack sm">' + items.map(row).join('') + '</div>'
      : '<p class="body-3 muted">' + empty + '</p>';

    return '<div class="row" style="margin:0 0 8px">' +
      tabBtn(0, 'Available (' + active.length + ')', codesTab === 0) +
      tabBtn(1, 'Used (' + used.length + ')', codesTab === 1) +
      '</div>' +
      (codesTab === 0
        ? list(active, 'No unused codes left. Generate a new batch.')
        : list(used, 'None of your codes have been used yet.'));
  }

  function formatDate(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '—';
    // Pinned to en-GB: the browser locale would render the Jalali calendar in Persian.
    return new Date(n).toLocaleDateString('en-GB', { calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: 'short', day: '2-digit' });
  }


  // SellerDashboardScreen.MyCustomersCampaignTab — smart size-match campaigns.
  let campaignPhoto = null;
  let codesTab = 0;

  function customersHtml() {
    return '<div class="stack" style="margin-top:20px">' +
      '<p class="title-lg" style="margin:0">Smart Size-Match Campaigns</p>' +
      '<p class="body-2" style="margin:0">Upload a garment photo with an AA battery or 30 cm ruler visible. Your customers will see it with the garment measurements.</p>' +
      '<div class="card dark-panel">' +
      '<p class="body-2 bold" id="sd-customer-count" style="margin:0 0 4px">Loading your customers...</p>' +
      '<p class="body-3" style="margin:0">Everyone who signs in through your referral link is added here automatically.</p>' +
      '<div id="sd-cam-photo" style="margin-top:10px"></div>' +
      '<p class="body-2 bold" style="margin:12px 0 6px">Measurement reference</p>' +
      '<label class="row body-2"><input type="radio" name="sd-ref" value="battery_aa" checked> AA battery (50.5 mm)</label>' +
      '<label class="row body-2" style="margin-top:6px"><input type="radio" name="sd-ref" value="ruler_30cm"> 30 cm ruler</label>' +
      '<textarea class="textarea" id="sd-promo" placeholder="Write a short message about this garment" style="margin-top:10px"></textarea>' +
      '<button class="btn full sm" id="sd-send-campaign" style="margin-top:10px;background:#FFC107;color:#1E1E1E;text-transform:none;letter-spacing:0">Analyze &amp; Send Campaign</button>' +
      '<p class="body-3" id="sd-campaign-status" style="margin:10px 0 0"></p>' +
      '</div></div>';
  }

  async function loadCustomerCount() {
    const el = $('#sd-customer-count');
    if (!el) return 0;
    try {
      const token = await idToken();
      if (!token) { el.textContent = 'Sign in as a seller to see your customers.'; return 0; }
      const data = await getJSON('/api/customers', { Authorization: 'Bearer ' + token });
      const count = (data && data.count) || 0;
      el.textContent = count === 1 ? '1 customer' : count + ' customers';
      return count;
    } catch (e) {
      el.textContent = 'Could not load your customers.';
      return 0;
    }
  }

  function bindCustomersTab() {
    const slot = $('#sd-cam-photo');
    if (!slot) return;
    loadCustomerCount();

    const pickBtn = document.createElement('button');
    pickBtn.className = 'btn outline full sm';
    pickBtn.style.marginTop = '10px';
    pickBtn.style.textTransform = 'none';
    pickBtn.style.letterSpacing = '0';
    pickBtn.textContent = campaignPhoto ? 'Choose Another Photo' : '\uD83D\uDCF7 Upload Garment Photo';
    pickBtn.onclick = async () => {
      const file = await pickFile('image/*');
      if (!file) return;
      campaignPhoto = await readFileAsDataURL(file);
      slot.innerHTML = '';
      paintSeller();
    };
    if (campaignPhoto) {
      slot.innerHTML = '<img src="' + campaignPhoto + '" style="width:100%;border-radius:10px;max-height:190px;object-fit:cover">';
    }
    slot.appendChild(pickBtn);

    const btn = $('#sd-send-campaign');
    if (!btn) return;
    btn.onclick = async () => {
      const status = $('#sd-campaign-status');
      if (!campaignPhoto) { status.textContent = 'Upload a garment photo first.'; return; }
      const promo = (($('#sd-promo') || {}).value || '').trim();
      if (!promo) { status.textContent = 'Enter promotion text before sending.'; return; }
      const refEl = document.querySelector('input[name="sd-ref"]:checked');
      const ref = (refEl && refEl.value) || 'battery_aa';
      const token = await idToken();
      if (!token) { status.textContent = 'Sign in as a seller to send campaigns.'; return; }

      btn.disabled = true;
      try {
        status.textContent = 'Analyzing garment measurements...';
        const measureRes = await postJSON('/api/measure', { imageBase64: campaignPhoto, referenceType: ref, mode: 'garment' }, { Authorization: 'Bearer ' + token });
        if (!measureRes || !measureRes.success) throw new Error((measureRes && measureRes.error) || 'Could not measure the garment.');
        const m = measureRes.result.measurements;
        if (!(m.chest > 0)) throw new Error('Could not measure this garment reliably. Try a clearer photo.');

        status.textContent = 'Uploading garment photo...';
        const photoUrl = await uploadSellerPhoto(campaignPhoto);
        if (!photoUrl) throw new Error('Could not upload the garment photo.');

        status.textContent = 'Preparing your audience...';
        const match = await postJSON('/api/match-customers',
          { garment_size: { chest: m.chest, waist: m.waist }, photo_url: photoUrl },
          { Authorization: 'Bearer ' + token });
        if (!match || !match.success || !match.garmentId) throw new Error((match && match.error) || 'Could not find matching customers.');
        if (!match.matchCount) { status.textContent = 'You have no customers yet. Share your referral link first — everyone who signs in through it is added here.'; btn.disabled = false; return; }

        status.textContent = 'Sending email campaign...';
        const sent = await postJSON('/api/send-campaign',
          { garment_id: match.garmentId, promo_text: promo },
          { Authorization: 'Bearer ' + token });
        if (!sent || !sent.success) throw new Error((sent && sent.error) || 'Could not send email campaign.');
        status.textContent = 'Campaign sent to ' + (sent.sentCount || match.matchCount) + ' customers.';
        btn.textContent = 'Campaign Sent';
      } catch (e) {
        status.textContent = e.message || 'Could not send email campaign.';
        btn.disabled = false;
      }
    };
  }

  // ImageStorageRepository.uploadSellerProductPhoto
  async function uploadSellerPhoto(dataUrl) {
    if (!fbStorage || !S.user) return null;
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const ref = fbStorage.ref('seller_products/' + S.user.uid + '/' + id + '.jpg');
      await ref.put(blob, { contentType: 'image/jpeg' });
      return await ref.getDownloadURL();
    } catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ Size scanner */
  Views.scanner = function () {
    const campaign = !!(S.params && S.params.campaign);
    let modeIndex = 0;
    let stream = null;

    function mode() { return SCAN_MODES[modeIndex]; }

    function drawFrame() {
      const canvas = $('#sc-frame');
      if (!canvas) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const boxW = w * mode().frame;
      const boxH = boxW / mode().ratio;
      const x = (w - boxW) / 2;
      const y = (h - boxH) / 2;

      // A4 gets the extra-thick outer border the Android canvas draws.
      if (modeIndex === 2) {
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 16;
        ctx.strokeRect(x - 8, y - 8, boxW + 16, boxH + 16);
      }
      ctx.strokeStyle = '#00E676';
      ctx.lineWidth = 6;
      ctx.strokeRect(x, y, boxW, boxH);

      ctx.strokeStyle = 'rgba(0,230,118,.45)';
      ctx.lineWidth = 2;
      const cols = 5;
      const rows = modeIndex === 2 ? 7 : 5;
      for (let i = 1; i < cols; i++) {
        const gx = x + (boxW * i) / cols;
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + boxH); ctx.stroke();
      }
      for (let j = 1; j < rows; j++) {
        const gy = y + (boxH * j) / rows;
        ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + boxW, gy); ctx.stroke();
      }
    }

    async function startCamera() {
      const live = $('#sc-live');
      if (!live) return;
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;
        live.innerHTML = '';
        live.appendChild(video);
      } catch (e) {
        // Desktop browsers, and Safari without a permission grant, have no live
        // camera. The file input with capture="environment" still opens the
        // native camera on iOS, so the shutter keeps working either way.
        live.innerHTML = '<div style="position:absolute;inset:0;display:grid;place-items:center;color:#B8B3A7;text-align:center;padding:24px">' +
          '<div><p class="body-2" style="color:#B8B3A7">Live camera is not available in this browser.</p>' +
          '<p class="body-3" style="color:#6B6B70">Use the shutter button to take or choose a photo instead.</p></div></div>';
      }
    }

    function stopCamera() {
      if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    }

    function paint() {
      setScreen(
        '<div class="scanner">' +
        '<div id="sc-live" style="position:absolute;inset:0"></div>' +
        '<canvas class="frame-layer" id="sc-frame"></canvas>' +
        '<div class="scan-top">' +
        '<button class="icon-btn ghost" id="sc-back" style="color:#fff" aria-label="Back">&#8592;</button>' +
        '<span style="font-size:20px;font-weight:800">Size Scanner</span></div>' +
        (modeIndex === 2
          ? '<p style="position:absolute;top:64px;left:0;right:0;text-align:center;color:#FFEB3B;font-size:14px;font-weight:800">Position A4 paper within the frame</p>'
          : '') +
        '<div class="scan-modes">' +
        SCAN_MODES.map((m, i) => '<button data-mode="' + i + '" aria-pressed="' + (modeIndex === i) + '">' + esc(m.label) + '</button>').join('') +
        '</div>' +
        '<div class="scan-actions">' +
        '<button class="shutter" id="sc-shoot" aria-label="Capture">&#128247;</button>' +
        '<button class="round-ghost" id="sc-help" aria-label="Help">&#10067;</button>' +
        '</div></div>'
      );
      drawFrame();

      $('#sc-back').onclick = () => { stopCamera(); navigate('seller_dashboard'); };
      $$('[data-mode]', appEl).forEach((b) => {
        b.onclick = () => {
          modeIndex = parseInt(b.dataset.mode, 10);
          stopCamera();
          paint();
          startCamera();
        };
      });
      $('#sc-help').onclick = () => {
        const m = openModal(
          '<h3>' + (campaign ? 'Garment measurement guide' : 'How to scan your size') + '</h3>' +
          '<p class="body-2">' + (campaign
            ? 'Lay the garment flat and place the AA battery or 30 cm ruler beside it, fully visible in the camera frame. The estimate is most useful when the garment is not folded.'
            : 'Hold a standard AA battery OR a 30 cm ruler in your hand (or place it on your chest). Put it inside the green frame so the whole object is visible and well lit. Then take the photo.') + '</p>' +
          (!campaign
            ? '<p class="body-3" style="margin-top:12px">The app needs a real-world size reference to measure the clothing and your body. You can use either:\n\n' +
              '\uD83D\uDD0B AA battery — exactly 50.5 mm long and 14.5 mm wide (same in every country).\n\n' +
              '\uD83D\uDCCF 30 cm ruler — exactly 300 mm long.\n\n' +
              'Both are standard everywhere, unlike bank cards. The AI uses the exact size (50.5 mm or 300 mm) to calculate accurate measurements.</p>'
            : '') +
          '<div class="actions"><button class="btn full" id="sc-help-ok">OK</button></div>'
        );
        $('#sc-help-ok', m).onclick = closeModal;
      };
      $('#sc-shoot').onclick = async () => {
        const shoot = $('#sc-shoot');
        shoot.disabled = true;
        let dataUrl = null;
        try {
          const video = $('#sc-live video');
          if (video && video.videoWidth) {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d').drawImage(video, 0, 0);
            dataUrl = canvas.toDataURL('image/jpeg', 0.9);
          } else {
            const file = await pickFile('image/*', 'environment');
            if (file) dataUrl = await readFileAsDataURL(file);
          }
        } finally {
          shoot.disabled = false;
        }
        if (!dataUrl) return;
        await analyzeCapture(dataUrl, mode().key, campaign);
      };
    }

    paint();
    startCamera();
    window.addEventListener('resize', drawFrame);
  };

  async function analyzeCapture(dataUrl, referenceType, campaign) {
    const m = openModal(
      '<h3>' + (campaign ? 'Garment Measurements' : 'Body Measurements') + '</h3>' +
      '<div class="center" style="padding:20px 0"><div class="pulse" style="width:34px;height:34px"></div>' +
      '<p class="body-3" style="margin-top:12px">Analyzing with AI&hellip;</p></div>' +
      '<div class="actions"><button class="btn outline full" id="an-close">Cancel</button></div>'
    );
    $('#an-close', m).onclick = closeModal;

    try {
      const measureToken = await idToken();
      const res = await postJSON('/api/measure', {
        imageBase64: await toJpegBase64(dataUrl, 1200),
        referenceType: referenceType,
        mode: campaign ? 'garment' : 'body'
      }, measureToken ? { Authorization: 'Bearer ' + measureToken } : {});
      if (!res || !res.success) throw new Error((res && res.error) || 'Analysis failed.');
      const r = res.result;
      const mm = r.measurements;
      const rows = [];
      if (!campaign) {
        rows.push(['Height', Math.round(mm.height) + ' cm']);
        rows.push(['Shoulder', Math.round(mm.shoulder) + ' cm']);
      }
      rows.push(['Chest', Math.round(mm.chest) + ' cm']);
      rows.push(['Waist', Math.round(mm.waist) + ' cm']);
      if (!campaign) {
        rows.push(['Hip', Math.round(mm.hip) + ' cm']);
        rows.push(['Leg', Math.round(mm.leg) + ' cm']);
      }
      m.innerHTML =
        '<h3>' + (campaign ? 'Garment Measurements' : 'Body Measurements') + '</h3>' +
        '<div class="stack sm">' + rows.map((row) =>
          '<div class="row between"><span class="strong">' + row[0] + '</span>' +
          '<span class="bold" style="color:var(--scanner)">' + row[1] + '</span></div>').join('') + '</div>' +
        '<p class="body-3" style="margin-top:10px">Confidence: ' + esc(r.confidence) + '</p>' +
        (r.note ? '<p class="body-3">' + esc(r.note) + '</p>' : '') +
        '<div class="actions"><button class="btn full" id="an-ok">OK</button></div>';
      $('#an-ok', m).onclick = closeModal;
      toast('Saved & Analyzed \u2714', 'ok');
    } catch (e) {
      m.innerHTML = '<h3 class="error">\u26A0\uFE0F Analysis Failed</h3>' +
        '<p class="body-2">' + esc(e.message) + '</p>' +
        '<div class="actions"><button class="btn full" id="an-retry">Try Again</button></div>';
      $('#an-retry', m).onclick = closeModal;
    }
  }

  /* ------------------------------------------------------------------ Signature wall */
  Views.signature_wall = function () {
    const state = { tier: 'standard', pageId: '', storeUrl: '', instagramUrl: '', productImage: null, busy: false };
    let pad = null;

    function paint() {
      const needsProduct = state.tier === 'vip' || state.tier === 'super_vip';
      const needsLinks = state.tier === 'super_vip';
      setScreen(
        '<div class="screen">' + topbar({ left: backBtn('home'), small: true, title: 'wearAi Hall of Fame' }) +
        '<div class="screen-body narrow">' +
        '<p class="eyebrow">Vector Signature Canvas - Infinite Quality</p>' +
        '<p class="body-2 bold" style="margin:16px 0 12px">Select Frame Tier</p>' +
        '<div class="stack">' + TIERS.map((t) =>
          '<button class="tier" data-tier="' + t.id + '" data-selected="' + (state.tier === t.id) + '">' +
          '<span class="grow"><span class="body-2 bold" style="display:block">' + esc(t.title) + '</span>' +
          '<span class="body-3">' + esc(t.desc) + '</span></span>' +
          '<span class="price">' + esc(t.price) + '</span></button>').join('') + '</div>' +

        '<p class="body-3 bold" style="margin:20px 0 6px">ID Page</p>' +
        '<input class="input plain" id="sg-page" placeholder="e.g. @nike_official" value="' + esc(state.pageId) + '">' +

        (needsLinks
          ? '<p class="body-3 bold" style="margin:16px 0 6px">Website URL (Optional)</p>' +
            '<input class="input plain" id="sg-store" placeholder="https://nike.com" value="' + esc(state.storeUrl) + '">' +
            '<p class="body-3 bold" style="margin:16px 0 6px">Instagram Link (Optional)</p>' +
            '<input class="input plain" id="sg-ig" placeholder="https://instagram.com/nike_official" value="' + esc(state.instagramUrl) + '">'
          : '') +

        (needsProduct
          ? '<div class="card tight" style="margin-top:20px">' +
            '<p class="body-2 bold" style="margin:0">Select Brand/Shoe Photo</p>' +
            '<p class="body-3" style="margin:4px 0 12px">wearAi AI automatically removes the photo background to show only the product. Uploading inappropriate or offensive content is prohibited.</p>' +
            '<div class="center">' + (state.productImage
              ? '<img src="' + state.productImage + '" style="max-width:120px;border-radius:8px" alt="Product">' +
                '<p class="body-3 success bold" style="margin-top:8px">Image successfully cropped!</p>' +
                '<button class="text-btn error" id="sg-prod-change">Change Photo</button>'
              : '<button class="btn dark sm" id="sg-prod-add">&#128247; Upload Product Image</button>') + '</div></div>'
          : '') +

        '<div class="row between" style="margin:24px 0 8px">' +
        '<span class="body-2 bold">Draw your signature below</span>' +
        '<button class="text-btn error" id="sg-clear">Clear Canvas</button></div>' +
        '<div class="sig-pad"><canvas id="sg-canvas"></canvas>' +
        '<div class="hint" id="sg-hint">&#128395;<br>Sign with your finger here</div></div>' +

        '<button class="btn full" id="sg-submit" style="margin-top:28px"' + (state.busy ? ' disabled' : '') + '>&#11088; Pay &amp; Submit</button>' +
        '<div style="height:32px"></div>' +
        '</div></div>'
      );

      $$('[data-tier]', appEl).forEach((b) => {
        b.onclick = () => { state.tier = b.dataset.tier; paint(); };
      });
      const page = $('#sg-page');
      page.oninput = () => { state.pageId = page.value; };
      const storeEl = $('#sg-store');
      if (storeEl) storeEl.oninput = () => { state.storeUrl = storeEl.value; };
      const ig = $('#sg-ig');
      if (ig) ig.oninput = () => { state.instagramUrl = ig.value; };

      const prod = $('#sg-prod-add') || $('#sg-prod-change');
      if (prod) prod.onclick = async () => {
        const file = await pickFile('image/*');
        if (!file) return;
        state.productImage = await removeWhiteBackground(await readFileAsDataURL(file));
        paint();
      };

      pad = initSignaturePad();
      $('#sg-clear').onclick = () => pad.clear();
      $('#sg-submit').onclick = () => submitSignature(state, pad);
    }

    paint();

    async function submitSignature(st, padApi) {
      if (!S.user) { toast('Please sign in first'); return; }
      if (!st.pageId.trim()) { toast('Please enter your ID Page'); return; }
      if (!padApi || !padApi.strokes.length) { toast('Please draw your signature first'); return; }

      const tier = TIERS.find((t) => t.id === st.tier);
      window.open(tier.url, '_blank', 'noopener');

      const ok = await confirmBox(
        'Signature Queued',
        'Thank you! Your signature has been queued and is in \'Waiting for confirmation\' status.\n\nFor test purposes, your infinite quality vector signature has been instantly approved and placed on the Wall!',
        'OK, View Wall'
      );
      if (!ok) return;

      st.busy = true;
      try {
        const serialized = padApi.strokes.map((s) => s.map((p) => ({ x: p.x, y: p.y })));
        await fbDb.collection('wall_signatures').doc(S.user.uid).set({
          sellerId: S.user.uid,
          pageId: st.pageId,
          tier: st.tier,
          storeUrl: st.tier === 'super_vip' ? st.storeUrl.trim() : '',
          instagramUrl: st.tier === 'super_vip' ? st.instagramUrl.trim() : '',
          productImageBase64: (st.tier === 'vip' || st.tier === 'super_vip') ? st.productImage : null,
          strokes: serialized,
          color: 0xFF111111 | 0,
          thickness: 4,
          createdAt: window.firebase.firestore.FieldValue.serverTimestamp()
        });
        toast('Signature uploaded successfully!', 'ok');
        navigate('wall');
      } catch (e) {
        toast('Error saving signature: ' + (e.message || 'unknown'), 'err');
        st.busy = false;
        paint();
      }
    }
  };

  function initSignaturePad() {
    const canvas = $('#sg-canvas');
    const hint = $('#sg-hint');
    const ctx = canvas.getContext('2d');
    const strokes = [];
    let current = null;
    let dpr = window.devicePixelRatio || 1;

    function redraw() {
      dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const render = (pts) => {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1], p1 = pts[i];
          ctx.quadraticCurveTo(p0.x * w, p0.y * h, ((p0.x + p1.x) / 2) * w, ((p0.y + p1.y) / 2) * h);
        }
        ctx.lineTo(pts[pts.length - 1].x * w, pts[pts.length - 1].y * h);
        ctx.stroke();
      };
      strokes.forEach(render);
      if (current) render(current);
      if (hint) hint.style.display = strokes.length ? 'none' : 'grid';
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      redraw();
    }

    function norm(e) {
      const r = canvas.getBoundingClientRect();
      const src = e.touches ? e.touches[0] : e;
      return {
        x: Math.min(1, Math.max(0, (src.clientX - r.left) / r.width)),
        y: Math.min(1, Math.max(0, (src.clientY - r.top) / r.height))
      };
    }

    canvas.addEventListener('mousedown', (e) => { e.preventDefault(); current = [norm(e)]; redraw(); });
    canvas.addEventListener('mousemove', (e) => { if (!current) return; e.preventDefault(); current.push(norm(e)); redraw(); });
    window.addEventListener('mouseup', () => { if (current && current.length > 1) strokes.push(current); current = null; redraw(); });
    canvas.addEventListener('touchstart', (e) => { e.preventDefault(); current = [norm(e)]; redraw(); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { if (!current) return; e.preventDefault(); current.push(norm(e)); redraw(); }, { passive: false });
    canvas.addEventListener('touchend', (e) => { e.preventDefault(); if (current && current.length > 1) strokes.push(current); current = null; redraw(); }, { passive: false });
    window.addEventListener('resize', resize);
    setTimeout(resize, 60);

    return {
      strokes: strokes,
      clear: () => { strokes.length = 0; current = null; redraw(); }
    };
  }

  // SignatureCaptureScreen.removeWhiteBackground — near-white becomes transparent.
  async function removeWhiteBackground(dataUrl) {
    try {
      const img = await loadImage(dataUrl);
      const max = 250;
      let w = img.naturalWidth, h = img.naturalHeight;
      if (Math.max(w, h) > max) {
        const s = max / Math.max(w, h);
        w = Math.round(w * s);
        h = Math.round(h * s);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > 215 && px[i + 1] > 215 && px[i + 2] > 215) px[i + 3] = 0;
      }
      ctx.putImageData(data, 0, 0);
      return canvas.toDataURL('image/png');
    } catch (e) { return dataUrl; }
  }

  /* ------------------------------------------------------------------ Founders wall */
  Views.wall = async function () {
    if (!isAdmin()) { navigate('home'); return; }
    loadingScreen('Loading the wall...');
    try {
      const snap = await fbDb.collection('wall_signatures').orderBy('createdAt', 'desc').get();
      S.wallSigs = snap.docs.map((d) => {
        const data = d.data() || {};
        return {
          sellerId: data.sellerId || '',
          pageId: data.pageId || '',
          tier: data.tier || 'standard',
          storeUrl: data.storeUrl || '',
          instagramUrl: data.instagramUrl || '',
          strokes: parseStrokes(data.strokes),
          color: Number(data.color || 0xFF111111),
          thickness: Number(data.thickness || 4)
        };
      });
    } catch (e) {
      S.wallSigs = [];
      toast('Could not load the wall.', 'err');
    }
    paintWall();
  };

  function parseStrokes(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.map((stroke) => (Array.isArray(stroke) ? stroke.map((p) => ({
      x: Number(p && p.x) || 0,
      y: Number(p && p.y) || 0
    })) : [])).filter((s) => s.length);
  }

  function paintWall() {
    const order = { standard: 1, vip: 2, super_vip: 3 };
    // Billboards draw last so they sit on top of the smaller frames.
    const sigs = S.wallSigs.slice().sort((a, b) => (order[a.tier] || 4) - (order[b.tier] || 4));
    const columns = 8, colWidth = 280, rowHeight = 240, startX = 200, startY = 220;

    let frames = '';
    sigs.forEach((sig, index) => {
      const col = index % columns, row = Math.floor(index / columns);
      const rot = ((index * 7) % 11) - 5;
      const jx = ((index * 13) % 40) - 20;
      const jy = ((index * 17) % 30) - 15;
      const size = sig.tier === 'super_vip' ? { w: 320, h: 220 } : sig.tier === 'vip' ? { w: 192, h: 132 } : { w: 160, h: 110 };
      const border = sig.tier === 'super_vip' ? 12 : sig.tier === 'vip' ? 8 : 6;
      const inner = sig.tier === 'super_vip' ? 3.1 : sig.tier === 'vip' ? 2 : 1;
      const isGold = sig.tier === 'vip' || sig.tier === 'super_vip';
      const innerColor = isGold ? 'var(--gold)' : '#E2E2E1';

      frames += '<div class="frame' + (sig.tier === 'super_vip' ? ' pulse' : '') + '" data-sig="' + index + '" ' +
        'style="--rot:' + rot + 'deg;left:' + (startX + col * colWidth + jx) + 'px;top:' + (startY + row * rowHeight + jy) + 'px;' +
        'width:' + size.w + 'px;height:' + size.h + 'px;transform:rotate(' + rot + 'deg);' +
        'background:#fff;border-radius:8px;border:' + border + 'px solid #fff;box-shadow:0 ' + (isGold ? 16 : 4) + 'px ' + (isGold ? 30 : 12) + 'px rgba(0,0,0,.35)">' +
        (isGold ? '<span class="nail"></span>' : '') +
        '<div class="mat" style="margin:' + border + 'px;border:' + inner + 'px solid ' + innerColor + '">' +
        '<canvas data-sigcanvas="' + index + '" width="' + size.w + '" height="' + size.h + '"></canvas>' +
        '<div class="sig-text" data-sigtext="' + index + '" style="display:none;font-size:' + (sig.tier === 'super_vip' ? 32 : 22) + 'px"></div>' +
        '</div>' +
        '<span class="label' + (isGold ? ' gold' : '') + '" style="font-size:' + (sig.tier === 'super_vip' ? 11 : 9) + 'px">' + esc(sig.pageId || '@anonymous') + '</span>' +
        (isGold ? '<span class="tier-badge">' + (sig.tier === 'super_vip' ? '\uD83D\uDC8E BILLBOARD' : '\uD83D\uDC51 ICON') + '</span>' : '') +
        '</div>';
    });

    const totalSlots = Math.max(12, sigs.length + 6);
    for (let index = sigs.length; index < totalSlots; index++) {
      const col = index % columns, row = Math.floor(index / columns);
      const rot = ((index * 5) % 9) - 4;
      const jx = ((index * 11) % 30) - 15;
      const jy = ((index * 19) % 24) - 12;
      frames += '<div class="frame empty" style="left:' + (startX + col * colWidth + jx) + 'px;top:' + (startY + row * rowHeight + jy) + 'px;' +
        'width:160px;height:110px;transform:rotate(' + rot + 'deg)">' +
        '<div class="ph" style="position:absolute;inset:0;display:grid;place-items:center">Your Brand Here</div></div>';
    }

    setScreen(
      '<div class="wall" id="wall-root">' +
      topbar({
        plain: true,
        left: '<div class="topbar-side"><button class="icon-btn ghost" id="wl-back" style="color:#fff" aria-label="Back">&#8592;</button></div>',
        right: '<div class="topbar-side"><button class="icon-btn ghost" id="wl-sign" style="color:#fff" aria-label="Sign">&#10133;</button></div>',
        title: 'wearAi Founders Wall'
      }) +
      '<div class="wall-canvas" id="wall-canvas">' +
      '<div class="wall-plaque" style="left:1320px;top:80px">' +
      '<div><div class="t">wearAi Founders Wall</div><div class="s">Infinite Quality Vector Signatures</div></div></div>' +
      frames +
      '</div></div>'
    );
    const bar = $('.topbar', appEl);
    bar.style.position = 'absolute';
    bar.style.background = 'transparent';
    bar.style.left = '0';
    bar.style.right = '0';

    // Draw the vector signatures, with the cursive fallback for older records.
    sigs.forEach((sig, index) => {
      const canvas = $('[data-sigcanvas="' + index + '"]', appEl);
      const fallback = $('[data-sigtext="' + index + '"]', appEl);
      if (!canvas) return;
      if (!sig.strokes.length) {
        if (fallback) {
          fallback.style.display = 'block';
          fallback.textContent = String(sig.pageId || '').replace(/^@/, '').replace(/[_.]/g, ' ')
            .split(' ').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }
        return;
      }
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = Math.max(2, sig.thickness);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      sig.strokes.forEach((pts) => {
        if (pts.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(pts[0].x * w, pts[0].y * h);
        for (let i = 1; i < pts.length; i++) {
          const p0 = pts[i - 1], p1 = pts[i];
          ctx.quadraticCurveTo(p0.x * w, p0.y * h, ((p0.x + p1.x) / 2) * w, ((p0.y + p1.y) / 2) * h);
        }
        ctx.lineTo(pts[pts.length - 1].x * w, pts[pts.length - 1].y * h);
        ctx.stroke();
      });
    });

    $('#wl-back').onclick = () => navigate('home');
    $('#wl-sign').onclick = () => navigate('signature_wall');
    $$('[data-sig]', appEl).forEach((el) => {
      el.onclick = () => {
        const sig = sigs[Number(el.dataset.sig)];
        if (!sig) return;
        const m = openModal(
          '<h3>Choose Redirection Target</h3>' +
          '<p class="body-2">Select one of the options below to connect with ' + esc(sig.pageId) + ':</p>' +
          '<div class="stack sm" style="margin-top:16px">' +
          '<button class="btn full" id="wl-ig" style="background:#E1306C;color:#fff;text-transform:none;letter-spacing:0">Instagram Page</button>' +
          (sig.storeUrl ? '<button class="btn full blue" id="wl-web" style="text-transform:none;letter-spacing:0">Official Website</button>' : '') +
          '</div><div class="actions"><button class="btn outline full" id="wl-close">Close</button></div>'
        );
        $('#wl-ig', m).onclick = () => {
          const url = sig.instagramUrl || ('https://instagram.com/' + String(sig.pageId || '').replace(/^@/, ''));
          window.open(url, '_blank', 'noopener');
          closeModal();
        };
        const web = $('#wl-web', m);
        if (web) web.onclick = () => { window.open(sig.storeUrl, '_blank', 'noopener'); closeModal(); };
        $('#wl-close', m).onclick = closeModal;
      };
    });

    // Pan + pinch zoom across the 3000x3000 virtual wall.
    const canvas = $('#wall-canvas');
    const root = $('#wall-root');
    let scale = 1, tx = 0, ty = 0, dragging = false, lastX = 0, lastY = 0, pinch = 0;
    function apply() { canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')'; }

    root.addEventListener('mousedown', (e) => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      tx += e.clientX - lastX; ty += e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      apply();
    });
    window.addEventListener('mouseup', () => { dragging = false; });
    root.addEventListener('wheel', (e) => {
      e.preventDefault();
      scale = Math.min(4, Math.max(0.4, scale * (e.deltaY < 0 ? 1.1 : 0.9)));
      apply();
    }, { passive: false });
    root.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      } else if (e.touches.length === 1) {
        dragging = true; lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
      }
    }, { passive: true });
    root.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        scale = Math.min(4, Math.max(0.4, scale * (d / pinch)));
        pinch = d;
        apply();
      } else if (e.touches.length === 1 && dragging) {
        tx += e.touches[0].clientX - lastX; ty += e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
        apply();
      }
    }, { passive: true });
    root.addEventListener('touchend', () => { dragging = false; pinch = 0; });
  }

  /* ------------------------------------------------------------------ Settings */
  Views.settings = function () {
    setScreen(
      '<div class="screen">' + topbar({ plain: true, left: backBtn('home'), small: true, title: t('settings.title', 'Settings') }) +
      '<div class="screen-body narrow">' +

      '<div class="card"><div class="row between">' +
      '<div class="row"><span class="gold" style="font-size:20px">' + (S.darkTheme ? '&#9790;' : '&#9728;') + '</span>' +
      '<div style="margin-left:16px"><div class="body-2 bold">' + t('settings.darkMode', 'Dark Mode') + '</div>' +
      '<div class="body-3">' + t('settings.darkModeDesc', 'Switch between light and dark theme') + '</div></div></div>' +
      '<input type="checkbox" id="st-dark"' + (S.darkTheme ? ' checked' : '') + ' style="width:44px;height:26px">' +
      '</div></div>' +

      '<div class="card"><div class="row"><span class="gold" style="font-size:20px">&#127760;</span>' +
      '<div style="margin-left:16px"><div class="body-2 bold">' + t('settings.language', 'App Language') + '</div>' +
      '<div class="body-3">' + t('settings.languageDesc', 'Select your preferred language') + '</div></div></div>' +
      '<select class="select" id="st-lang" style="margin-top:16px">' +
      LANGUAGES.map((l) => '<option value="' + l.code + '"' + (S.lang === l.code ? ' selected' : '') + '>' + esc(l.name) + '</option>').join('') +
      '</select></div>' +

      '<button class="card apk-row" id="st-apk">' +
      '<span style="font-size:24px">&#129302;</span>' +
      '<span class="grow"><span class="body-2 bold" style="display:block">' + t('settings.apk', 'Download the Android App') + '</span>' +
      '<span class="body-3">' + t('settings.apkDesc', 'Get the native WearAI APK for Android phones.') + '</span></span>' +
      '<span class="muted">&#8250;</span></button>' +

      '<button class="card apk-row" id="st-contact">' +
      '<span style="font-size:24px">&#9993;</span>' +
      '<span class="grow"><span class="body-2 bold" style="display:block">' + t('settings.contact', 'Contact Us') + '</span>' +
      '<span class="body-3">' + esc(FEEDBACK_EMAIL) + '</span></span>' +
      '<span class="muted">&#8250;</span></button>' +

      '<button class="card apk-row" id="st-update">' +
      '<span style="font-size:24px">&#128260;</span>' +
      '<span class="grow"><span class="body-2 bold" style="display:block">' + t('settings.update', 'Check for Update') + '</span>' +
      '<span class="body-3">' + t('settings.updateDesc', 'Check if a newer version is available') + '</span></span>' +
      '<span class="muted">&#8250;</span></button>' +

      '<button class="card apk-row" id="st-logout" style="justify-content:center">' +
      '<span style="color:var(--error);font-size:20px">&#128682;</span>' +
      '<span class="body-2 bold" style="color:var(--error)">' + t('settings.logout', 'LOG OUT') + '</span></button>' +

      '<div style="height:32px"></div></div></div>'
    );

    $('#st-dark').onchange = (e) => {
      S.darkTheme = e.target.checked;
      store.setBool('dark_theme', S.darkTheme);
      applyTheme();
      Views.settings();
    };
    $('#st-lang').onchange = (e) => {
      S.lang = e.target.value;
      store.set('app_language', S.lang);
      const name = (LANGUAGES.find((l) => l.code === S.lang) || {}).name || S.lang;
      // Repaint, or the screen keeps the old language until the next visit --
      // which is exactly what made the selector look broken.
      applyLanguage();
      Views.settings();
      toast(t('settings.langSet', 'Language set to') + ' ' + name, 'ok');
    };
    $('#st-apk').onclick = downloadApk;
    $('#st-contact').onclick = () => {
      window.location.href = 'mailto:' + FEEDBACK_EMAIL + '?subject=' + encodeURIComponent('WearAI Feedback');
    };
    $('#st-update').onclick = async () => {
      try {
        const v = await getJSON('/version.json');
        if (v && v.apkUrl) {
          await alertBox('Update Available (v' + v.latestVersion + ')',
            (v.message || 'A new version is available.') +
            '\n\nYou are on the web app, which is always current. Download the latest Android APK for the native build.',
            'Get the APK');
          window.location.href = v.apkUrl;
        } else {
          toast('You are on the latest version', 'ok');
        }
      } catch (e) {
        toast('Could not check for updates.', 'err');
      }
    };
    $('#st-logout').onclick = async () => {
      if (!await confirmBox('Log out?', 'You will need to sign in again to use AI Try-On.', 'Log Out')) return;
      try { await fbAuth.signOut(); } catch (e) {}
      S.user = null;
      S.userProfile = null;
      S.sellerProfile = null;
      S.result = null;
      navigate('onboarding');
    };
  };

  /* ======================================================================== */
  /* 11. Router + boot                                                        */
  /* ======================================================================== */

  function navigate(route, params) {
    S.params = params || {};
    S.route = route;
    stopPoll();
    render();
  }

  function render() {
    const view = Views[S.route] || Views.home;
    try {
      const result = view();
      if (result && typeof result.catch === 'function') {
        result.catch((e) => {
          console.error(e);
          toast(e.message || 'Something went wrong.', 'err');
          setScreen('<div class="screen"><div class="screen-body center-col" style="min-height:70vh">' +
            '<p class="title-md">Something went wrong</p>' +
            '<p class="body-2" style="margin-top:8px">' + esc(e.message || '') + '</p>' +
            '<button class="btn" style="margin-top:20px" onclick="location.reload()">Reload</button></div></div>');
        });
      }
    } catch (e) {
      console.error(e);
      toast(e.message || 'Something went wrong.', 'err');
    }
  }

  // Any element carrying data-go is a navigation trigger.
  document.addEventListener('click', (e) => {
    const target = e.target.closest ? e.target.closest('[data-go]') : null;
    if (target) { e.preventDefault(); navigate(target.dataset.go); }
  });

  function boot() {
    appEl = document.getElementById('app');
    // Not the SPA shell (for example Next's own 404): nothing to boot.
    if (!appEl) return;
    toastEl = document.getElementById('toast');
    modalEl = document.getElementById('modal-root');
    bannerEl = document.getElementById('apk-banner-root');

    applyTheme();
    applyLanguage(); // sets lang and, for Arabic, dir="rtl"
    bannerEl.innerHTML = apkBanner();
    bindApkBanner();

    const params = new URLSearchParams(location.search);
    const code = (params.get('code') || params.get('c') || '').trim().toUpperCase();
    const pendingToken = (params.get('t') || params.get('token') || '').trim();
    if (code) store.set('pending_referral_code', code);
    if (pendingToken) store.set('pending_buyer_token', pendingToken);

    if (!initFirebase()) {
      setScreen(
        '<div class="screen"><div class="screen-body narrow center-col" style="min-height:80vh">' +
        '<h1 class="headline">Configuration required</h1>' +
        '<p class="body-2" style="margin-top:12px">The Firebase web config is missing. Add a Web app in the Firebase console, paste its keys into <code>public/webapp/firebase-config.js</code>, and add this domain under Authentication &rarr; Settings &rarr; Authorized domains.</p>' +
        '</div></div>'
      );
      return;
    }

    // onAuthStateChanged is the single source of truth, exactly like
    // AuthRepository.isUserSignedIn() driving startDestination in MainActivity.
    let booted = false;
    fbAuth.onAuthStateChanged(async (user) => {
      S.user = user;
      if (user) {
        S.userProfile = await fetchUserProfile(user.uid);
        await refreshAdmin();
      } else {
        S.isAdmin = false;
      }
      if (booted) return;
      booted = true;

      if (code) { navigate('home', { code: code }); return; }
      if (store.get('pending_buyer_token', '')) { navigate('login'); return; }
      if (store.bool('has_seen_onboarding', false)) navigate(user ? 'home' : 'onboarding');
      else { store.setBool('has_seen_onboarding', true); navigate('onboarding'); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
