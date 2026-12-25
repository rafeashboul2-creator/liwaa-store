/* Shared Core Modules for Liwaa Store & Standalone Admin App (v2.0.0) */
(function (global) {
  'use strict';

  /* =========================================================================
     LAYER 4: SECURITY, URL SANITIZATION & REDACTED DIAGNOSTICS (SecurityModule)
     ========================================================================= */
  const SecurityModule = (() => {
    const DIAG_KEY = 'liwaa_diag_ring_v1';
    const BOOT_KEY = 'liwaa_boot_crash_count';
    const MAX_LOGS = 50;

    function sanitizeUrl(url, allowImageData = false) {
      if (!url || typeof url !== 'string') return '';
      const trimmed = url.trim();
      if (allowImageData && /^data:image\/(webp|jpeg|jpg|png|gif);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) return trimmed;
      try {
        const parsed = new URL(trimmed, window.location.origin);
        if (['https:', 'http:', 'tel:', 'mailto:'].includes(parsed.protocol)) return trimmed;
      } catch (_) {
        if (/^tel:[\d+\-\s()]+$/.test(trimmed)) return trimmed;
      }
      return '';
    }

    function redactSensitive(input) {
      let s = String(input || '');
      s = s.replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]{20,}/g, '[IMAGE_DATA]');
      s = s.replace(/\b(9627\d{8}|07\d{8})\b/g, '[PHONE]');
      s = s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]');
      s = s.replace(/(pin|token|password|key)["'\s:=]+[^\s,"'}]+/gi, '$1=[REDACTED]');
      return s.slice(0, 240);
    }

    function getLogs() {
      try {
        const raw = localStorage.getItem(DIAG_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) { return []; }
    }

    function logEvent(moduleName, message, level = 'error') {
      try {
        const logs = getLogs();
        logs.push({ t: new Date().toISOString().slice(11, 19), lvl: level, mod: String(moduleName || 'app'), msg: redactSensitive(message) });
        while (logs.length > MAX_LOGS) logs.shift();
        localStorage.setItem(DIAG_KEY, JSON.stringify(logs));
      } catch (_) {}
    }

    function clearLogs() { try { localStorage.removeItem(DIAG_KEY); } catch (_) {} }
    function formatLogsText() {
      const logs = getLogs();
      return logs.length === 0 ? 'لا توجد أخطاء مسجلة.' : logs.map(e => `[${e.t}] [${e.lvl.toUpperCase()}] (${e.mod}) ${e.msg}`).join('\n');
    }

    function markBootStart() {
      try { const c = Number(localStorage.getItem(BOOT_KEY) || 0) + 1; localStorage.setItem(BOOT_KEY, String(c)); return c; } catch (_) { return 1; }
    }
    function markBootSuccess() { try { localStorage.setItem(BOOT_KEY, '0'); } catch (_) {} }

    function showRecoveryCard(reason) {
      const overlay = document.getElementById('recoveryOverlay');
      const msg = document.getElementById('recoveryMessage');
      if (msg && reason) msg.textContent = reason;
      if (overlay) overlay.style.display = 'flex';
    }

    function installGlobalErrorGuards() {
      window.addEventListener('error', (evt) => logEvent('runtime', evt.message || 'Uncaught error', 'error'));
      window.addEventListener('unhandledrejection', (evt) => {
        const reason = evt.reason && evt.reason.message ? evt.reason.message : String(evt.reason || 'Promise rejected');
        logEvent('promise', reason, 'error');
      });
    }

    return { sanitizeUrl, redactSensitive, getLogs, logEvent, clearLogs, formatLogsText, markBootStart, markBootSuccess, showRecoveryCard, installGlobalErrorGuards };
  })();

  /* =========================================================================
     LAYER 1: SCHEMA, DEFAULTS, MIGRATIONS & NORMALIZATION (SchemaModule)
     ========================================================================= */
  const SchemaModule = (() => {
    const APP_ID = 'liwaa-store';
    const APP_VERSION = '2.2.0';
    const SCHEMA_VERSION = 1;
    const PAGE_SIZE = 24;

    const UI_ICONS = {
      moon: `<svg class="ui-ico" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
      sun: `<svg class="ui-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
      wa: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
      phone: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
      share: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
      cart: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`,
      edit: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
      trash: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
      expand: `<svg class="ui-ico" viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
      zap: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
      clock: `<svg class="ui-ico ui-ico-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
      check: `<svg class="ui-ico" style="width:12px;height:12px;stroke-width:2.6;" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>`,
      inbox: `<svg class="ui-ico ui-ico-lg" viewBox="0 0 24 24"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`
    };

    const SVG_LIBRARY = {
      ac: `<svg viewBox="0 0 48 48"><rect x="4" y="8" width="40" height="16" rx="3"/><line x1="8" y1="13" x2="28" y2="13"/><rect class="acc-cool-fill" x="33" y="11.5" width="6.5" height="3.5" rx="1"/><line x1="7" y1="19.5" x2="41" y2="19.5"/><path d="M9 24l2-4.5M39 24l-2-4.5"/><path class="acc-cool" d="M14 29c-2 3 2 5 0 8.5M24 29c-2 3 2 5 0 8.5M34 29c-2 3 2 5 0 8.5"/></svg>`,
      fans: `<svg viewBox="0 0 48 48"><circle cx="24" cy="18" r="12.5"/><path d="M24 15.4c-2.5-3-2-7.5 1-8.5 2.6-.9 4.2 1.8 2.6 5.2"/><path d="M26.2 19.3c3.5.7 6.8 3.6 5.5 6.4-1.1 2.4-4.3 2.1-6.5-1.1"/><path d="M21.8 19.3c-3.5.7-6.8 3.6-5.5 6.4 1.1 2.4 4.3 2.1 6.5-1.1"/><circle class="acc-cool-fill" cx="24" cy="18" r="2.8"/><line x1="24" y1="30.5" x2="24" y2="41"/><rect class="acc-cool" x="21.5" y="33.5" width="5" height="4" rx="1"/><path d="M14 43c2.5-2.5 17.5-2.5 20 0z"/></svg>`,
      dispenser: `<svg viewBox="0 0 48 48"><path d="M18 4h12v3l2.5 2.5V16h-17V9.5L18 7V4z"/><path class="acc-cool" d="M15.8 12c2.5-1.2 5.5 1.2 8.2 0s5.7 1.2 8.2 0"/><rect x="13" y="16" width="22" height="28" rx="2.5"/><rect x="16.5" y="19.5" width="15" height="10" rx="1.5"/><path class="acc-cool" d="M20.5 19.5v4"/><path class="acc-heat" d="M27.5 19.5v4"/><line x1="16.5" y1="27" x2="31.5" y2="27"/><rect x="16.5" y="32.5" width="15" height="8.5" rx="1.2"/><line x1="19.5" y1="35" x2="19.5" y2="38.5"/></svg>`,
      tv: `<svg viewBox="0 0 48 48"><rect x="4" y="9" width="40" height="24.5" rx="2.5"/><rect x="7" y="12" width="34" height="18.5" rx="1"/><line x1="24" y1="33.5" x2="24" y2="39"/><path d="M14 39h20"/><path class="acc-cool" d="M11 16l4-2.5"/><circle class="acc-dot-heat" cx="24" cy="32" r="0.9"/></svg>`,
      washers: `<svg viewBox="0 0 48 48"><rect x="8" y="5" width="32" height="38" rx="3"/><line x1="8" y1="13" x2="40" y2="13"/><rect x="11" y="7.5" width="8.5" height="3.2" rx="1"/><circle class="acc-cool-fill" cx="25" cy="9" r="2"/><circle cx="31.5" cy="9" r="1"/><circle cx="35.5" cy="9" r="1"/><circle cx="24" cy="27.5" r="10"/><circle class="acc-soft-cool" cx="24" cy="27.5" r="6.3"/><path class="acc-cool" d="M18.2 28.5c2-1.8 4 1.8 6 0s3.8 1.8 5.6 0"/><line x1="33.5" y1="25" x2="33.5" y2="30"/></svg>`,
      dishwasher: `<svg viewBox="0 0 48 48"><rect x="8" y="5" width="32" height="38" rx="3"/><line x1="8" y1="13.5" x2="40" y2="13.5"/><rect x="12" y="8" width="9" height="3" rx="1"/><circle cx="27" cy="9.5" r="1.2"/><circle cx="31.5" cy="9.5" r="1.2"/><circle class="acc-dot-cool" cx="36" cy="9.5" r="1.2"/><line x1="19" y1="17.5" x2="29" y2="17.5"/><line x1="13" y1="34" x2="35" y2="34"/><path d="M16 34v-8a4 4 0 0 1 4-4"/><path d="M21 34v-8a4 4 0 0 1 4-4"/><path d="M26 34v-8a4 4 0 0 1 4-4"/><path d="M31 34v-7a3.5 3.5 0 0 1 3-3.5"/><path class="acc-cool" d="M16 38.5h16M24 38.5v-4.5"/></svg>`,
      fridges: `<svg viewBox="0 0 48 48"><rect x="10" y="4" width="28" height="38.5" rx="3"/><line x1="10" y1="18" x2="38" y2="18"/><line class="acc-cool" x1="15" y1="8.5" x2="15" y2="14.5"/><line class="acc-cool" x1="15" y1="22" x2="15" y2="31"/><rect class="acc-cool-fill" x="26" y="23" width="7" height="9" rx="1.5"/><line x1="15" y1="42.5" x2="15" y2="44.5"/><line x1="33" y1="42.5" x2="33" y2="44.5"/></svg>`,
      oven: `<svg viewBox="0 0 48 48"><rect x="7" y="6" width="34" height="36" rx="3"/><line x1="7" y1="14.5" x2="41" y2="14.5"/><circle cx="13" cy="10.2" r="1.6"/><circle class="acc-heat" cx="20" cy="10.2" r="1.6"/><circle class="acc-heat" cx="28" cy="10.2" r="1.6"/><circle cx="35" cy="10.2" r="1.6"/><line x1="15" y1="18.5" x2="33" y2="18.5"/><rect class="acc-soft-heat" x="12" y="21.5" width="24" height="15.5" rx="2"/><line class="acc-heat" x1="15" y1="30" x2="33" y2="30"/><line x1="12" y1="42" x2="12" y2="44"/><line x1="36" y1="42" x2="36" y2="44"/></svg>`,
      microwave: `<svg viewBox="0 0 48 48"><rect x="4" y="10" width="40" height="26" rx="3"/><rect x="8" y="14" width="22.5" height="18" rx="2"/><line x1="12" y1="28.5" x2="26.5" y2="28.5"/><path class="acc-heat-fill" d="M15 28.5a4.5 4.5 0 0 1 9 0"/><rect x="33.5" y="14" width="7" height="4.5" rx="1"/><circle cx="35.5" cy="22.5" r="1"/><circle cx="39" cy="22.5" r="1"/><circle cx="35.5" cy="26" r="1"/><circle cx="39" cy="26" r="1"/><rect class="acc-heat-fill" x="34" y="29.5" width="6" height="2.5" rx="0.8"/><line x1="9" y1="36" x2="9" y2="38.5"/><line x1="39" y1="36" x2="39" y2="38.5"/></svg>`,
      shaver: `<svg viewBox="0 0 48 48"><rect x="13" y="6" width="22" height="7" rx="2.5"/><line x1="17" y1="6" x2="17" y2="13"/><line x1="21.5" y1="6" x2="21.5" y2="13"/><line x1="26.5" y1="6" x2="26.5" y2="13"/><line x1="31" y1="6" x2="31" y2="13"/><path d="M16 13h16l-1.5 25a4.5 4.5 0 0 1-4.5 4h-4a4.5 4.5 0 0 1-4.5-4L16 13z"/><circle class="acc-energy-fill" cx="24" cy="22" r="2.2"/><line class="acc-energy" x1="24" y1="28" x2="24" y2="34"/></svg>`,
      blender: `<svg viewBox="0 0 48 48"><path d="M15 8h18l-2.5 20h-13L15 8z"/><path d="M18 8V5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2V8"/><path d="M32.2 12h4.3a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-5.3"/><line class="acc-cool" x1="20" y1="14" x2="24" y2="14"/><line class="acc-cool" x1="20" y1="19" x2="23" y2="19"/><line class="acc-cool" x1="20" y1="24" x2="24" y2="24"/><path d="M14.5 28h19l2 12a2.5 2.5 0 0 1-2.5 2.5H15a2.5 2.5 0 0 1-2.5-2.5l2-12z"/><circle class="acc-heat-fill" cx="24" cy="35.5" r="2.8"/></svg>`,
      airfryer: `<svg viewBox="0 0 48 48"><path d="M13 11a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v27a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V11z"/><rect class="acc-heat-fill" x="18" y="9.5" width="12" height="5" rx="2"/><line x1="13" y1="23" x2="35" y2="23"/><rect x="17" y="26.5" width="14" height="11.5" rx="2.5"/><line class="acc-heat" x1="21" y1="30" x2="27" y2="30"/><line class="acc-heat" x1="24" y1="30" x2="24" y2="35"/><line x1="18" y1="42" x2="18" y2="44"/><line x1="30" y1="42" x2="30" y2="44"/></svg>`,
      vacuum: `<svg viewBox="0 0 48 48"><path d="M21 35v-3c0-6.5 5-11 11.5-11h3c4 0 7.5 3.2 7.5 7.5V35H21z"/><circle cx="36" cy="35" r="5"/><circle class="acc-dot-heat" cx="36" cy="35" r="1.8"/><circle cx="24.5" cy="37" r="2.5"/><path d="M25 23C23 12 16 8 12.5 14L10 35"/><path class="acc-cool" d="M12 16.5l-4.5-1.5"/><path class="acc-soft-cool" d="M4.5 40h13l-2-5H6.5l-2 5z"/></svg>`,
      iron: `<svg viewBox="0 0 48 48"><path d="M7 33h34l-3.5-11.5a4 4 0 0 0-3.8-2.8H19L7 33z"/><path d="M19 18.7V13a2.5 2.5 0 0 1 2.5-2.5H36"/><line class="acc-cool" x1="7" y1="36.5" x2="41" y2="36.5"/><circle class="acc-heat-fill" cx="29" cy="26" r="2.2"/><line x1="15" y1="27" x2="21" y2="27"/></svg>`,
      heater: `<svg viewBox="0 0 48 48"><rect x="9" y="7" width="30" height="32" rx="3"/><rect class="acc-soft-heat" x="13" y="12" width="22" height="19" rx="2"/><line class="acc-heat" x1="18.5" y1="12" x2="18.5" y2="31"/><line class="acc-heat" x1="24" y1="12" x2="24" y2="31"/><line class="acc-heat" x1="29.5" y1="12" x2="29.5" y2="31"/><circle cx="17" cy="35" r="1.4"/><circle class="acc-dot-heat" cx="24" cy="35" r="1.4"/><circle cx="31" cy="35" r="1.4"/><path d="M13 39l-2 4M35 39l2 4"/></svg>`,
      hairdryer: `<svg viewBox="0 0 48 48"><path d="M11 12l20-3a8.5 8.5 0 0 1 0 17l-20-3V12z"/><path d="M7 13.5l4-1.5v11l-4-1.5v-8z"/><path d="M24 25.2l-3 15.8a2.5 2.5 0 0 0 2.5 3h3a2.5 2.5 0 0 0 2.4-2l2.6-16"/><circle class="acc-heat-fill" cx="31" cy="17.5" r="3"/><line class="acc-heat" x1="26" y1="32" x2="26.8" y2="36"/></svg>`,
      coffeemaker: `<svg viewBox="0 0 48 48"><path d="M10 6h28v8H10z"/><path d="M13 14v27h22V14"/><line x1="8" y1="41" x2="40" y2="41"/><path class="acc-soft-heat" d="M18 24h11l-1.5 13h-8L18 24z"/><path d="M28.8 26.5h3a2 2 0 0 1 0 4h-3.4"/><line class="acc-heat" x1="23.5" y1="14" x2="23.5" y2="19"/><circle class="acc-dot-heat" cx="32" cy="10" r="1.4"/></svg>`,
      speaker: `<svg viewBox="0 0 48 48"><rect x="11" y="5" width="26" height="38" rx="3.5"/><circle cx="24" cy="14.5" r="4"/><circle class="acc-dot-energy" cx="24" cy="14.5" r="1.3"/><circle cx="24" cy="30.5" r="7.5"/><circle class="acc-cool-fill" cx="24" cy="30.5" r="3"/></svg>`,
      grill: `<svg viewBox="0 0 48 48"><rect x="6" y="23" width="36" height="13" rx="3"/><path d="M10 23v-8a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v8"/><line class="acc-heat" x1="15" y1="16" x2="33" y2="16"/><line x1="12" y1="29.5" x2="26" y2="29.5"/><circle class="acc-heat-fill" cx="34" cy="29.5" r="2.2"/><line x1="12" y1="36" x2="12" y2="40"/><line x1="36" y1="36" x2="36" y2="40"/></svg>`,
      kettle: `<svg viewBox="0 0 48 48"><path d="M13 15h19l-2 23H15l-2-23z"/><path d="M13 15l-5-2 4 7"/><path d="M31.5 18h4.5a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-5.2"/><path d="M15 15v-3a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3"/><line class="acc-heat" x1="11" y1="41" x2="34" y2="41"/><line class="acc-cool" x1="21" y1="21" x2="21" y2="33"/></svg>`,
      juicer: `<svg viewBox="0 0 48 48"><rect x="13" y="23" width="22" height="18" rx="3"/><path d="M15 14h18v9H15z"/><path d="M20 6h8v8h-8z"/><path class="acc-energy" d="M13 27H7v4"/><circle class="acc-energy-fill" cx="24" cy="32" r="3"/><line x1="24" y1="14" x2="24" y2="23"/></svg>`,
      foodprocessor: `<svg viewBox="0 0 48 48"><rect x="11" y="28" width="26" height="13" rx="3"/><path d="M14 11h20l-1.5 17h-17L14 11z"/><path d="M19 6h6v5h-6z"/><line class="acc-cool" x1="24" y1="15" x2="24" y2="25"/><path class="acc-cool" d="M19 22h10"/><circle cx="19" cy="34.5" r="2"/><circle class="acc-heat-fill" cx="29" cy="34.5" r="2"/></svg>`,
      standmixer: `<svg viewBox="0 0 48 48"><path d="M9 11h23a6 6 0 0 1 6 6v4H13a4 4 0 0 1-4-4v-6z"/><path d="M33 21v17"/><rect x="7" y="38" width="34" height="4.5" rx="2"/><path d="M11 26h17l-2 12H13l-2-12z"/><path class="acc-energy" d="M19.5 21v8M17 29h5"/><circle class="acc-heat-fill" cx="29" cy="16" r="2"/></svg>`,
      grinder: `<svg viewBox="0 0 48 48"><rect x="14" y="21" width="20" height="20" rx="3.5"/><path d="M16 10a8 8 0 0 1 16 0v11H16V10z"/><path class="acc-energy" d="M20 17l8-4M20 13l8 4"/><circle class="acc-heat-fill" cx="24" cy="31" r="3"/><line x1="16" y1="25" x2="32" y2="25"/></svg>`,
      pressurecooker: `<svg viewBox="0 0 48 48"><rect x="10" y="16" width="28" height="24" rx="5"/><path d="M6 21h4M38 21h4"/><path d="M13 16c0-4 5-6 11-6s11 2 11 6"/><path class="acc-heat" d="M21 6h6v4h-6z"/><rect class="acc-heat-fill" x="17" y="24" width="14" height="7" rx="2"/><circle cx="20" cy="35" r="1.2"/><circle cx="24" cy="35" r="1.2"/><circle cx="28" cy="35" r="1.2"/></svg>`,
      twintub: `<svg viewBox="0 0 48 48"><rect x="5" y="8" width="38" height="32" rx="3"/><line x1="5" y1="15.5" x2="43" y2="15.5"/><line x1="26" y1="15.5" x2="26" y2="40"/><circle cx="12" cy="11.8" r="1.5"/><circle cx="20" cy="11.8" r="1.5"/><circle class="acc-dot-cool" cx="34.5" cy="11.8" r="1.5"/><rect class="acc-soft-cool" x="9" y="20" width="13" height="14" rx="2.5"/><circle cx="34.5" cy="27" r="5"/><circle class="acc-cool-fill" cx="34.5" cy="27" r="2"/></svg>`,
      gasstove: `<svg viewBox="0 0 48 48"><rect x="5" y="10" width="38" height="28" rx="3"/><circle cx="15" cy="19" r="4.5"/><circle class="acc-heat-fill" cx="15" cy="19" r="1.6"/><circle cx="33" cy="19" r="4.5"/><circle class="acc-heat-fill" cx="33" cy="19" r="1.6"/><circle cx="15" cy="30" r="3.5"/><circle cx="33" cy="30" r="3.5"/><circle class="acc-heat-fill" cx="24" cy="24.5" r="2.2"/></svg>`,
      waterfilter: `<svg viewBox="0 0 48 48"><rect x="9" y="8" width="19" height="4.8" rx="2.2"/><rect x="6" y="15.5" width="25" height="4" rx="1.5"/><rect x="7" y="19.5" width="6.5" height="21" rx="2.5"/><rect class="acc-soft-cool" x="15.2" y="19.5" width="6.5" height="21" rx="2.5"/><rect x="23.5" y="19.5" width="6.5" height="21" rx="2.5"/><path d="M36 40.5V14.5a4.5 4.5 0 0 1 8 0V18"/><line x1="33" y1="34" x2="39" y2="34"/><path class="acc-cool-fill" d="M43 22.5c0 2-1.8 3.2-1.8 3.2s-1.8-1.2-1.8-3.2a1.8 1.8 0 0 1 3.6 0z"/></svg>`,
      electricgeyser: `<svg viewBox="0 0 48 48"><rect x="13" y="5" width="22" height="31" rx="9"/><circle class="acc-soft-heat" cx="24" cy="24" r="4.5"/><line class="acc-heat" x1="24" y1="24" x2="26.5" y2="21.5"/><line class="acc-heat" x1="19" y1="36" x2="19" y2="43"/><line class="acc-cool" x1="29" y1="36" x2="29" y2="43"/><line x1="17" y1="14" x2="31" y2="14"/></svg>`,
      gasgeyser: `<svg viewBox="0 0 48 48"><rect x="11" y="6" width="26" height="32" rx="3"/><path class="acc-heat-fill" d="M24 14.5c-3 3.5-4.5 6-4.5 8.5a4.5 4.5 0 0 0 9 0c0-2.5-1.5-5-4.5-8.5z"/><circle cx="17" cy="33" r="1.8"/><circle cx="31" cy="33" r="1.8"/><line x1="18" y1="38" x2="18" y2="43"/><line x1="24" y1="38" x2="24" y2="43"/><line x1="30" y1="38" x2="30" y2="43"/></svg>`,
      builtinoven: `<svg viewBox="0 0 48 48"><rect x="5" y="7" width="38" height="34" rx="2.5"/><line x1="5" y1="15.5" x2="43" y2="15.5"/><circle cx="12" cy="11.2" r="1.8"/><rect class="acc-heat-fill" x="19" y="9.5" width="10" height="3.5" rx="1"/><circle cx="36" cy="11.2" r="1.8"/><line x1="13" y1="19.5" x2="35" y2="19.5"/><rect class="acc-soft-heat" x="10" y="22.5" width="28" height="14.5" rx="2"/><line class="acc-heat" x1="14" y1="30" x2="34" y2="30"/></svg>`,
      bugzapper: `<svg viewBox="0 0 48 48"><rect x="11" y="10" width="26" height="31" rx="4"/><path d="M18 10V7a6 6 0 0 1 12 0v3"/><line x1="17" y1="15" x2="17" y2="35"/><line x1="24" y1="15" x2="24" y2="35"/><line x1="31" y1="15" x2="31" y2="35"/><line x1="11" y1="35" x2="37" y2="35"/><path class="acc-energy" d="M25.5 21l-3.5 5h4l-3.5 5"/></svg>`,
      bulb: `<svg viewBox="0 0 48 48"><path d="M17.5 32.5c0-2.5-1.2-4.2-2.8-6a12 12 0 1 1 18.6 0c-1.6 1.8-2.8 3.5-2.8 6H17.5z"/><line x1="18.5" y1="36.5" x2="29.5" y2="36.5"/><line x1="20" y1="40.5" x2="28" y2="40.5"/><path class="acc-energy" d="M21 25l3-4 3 4M24 21v11.5"/><circle class="acc-energy-fill" cx="24" cy="18.5" r="2.6"/></svg>`,
      socket: `<svg viewBox="0 0 48 48"><rect x="7" y="7" width="34" height="34" rx="5"/><circle cx="24" cy="24" r="11"/><circle class="acc-energy-fill" cx="19.5" cy="24" r="2.2"/><circle class="acc-energy-fill" cx="28.5" cy="24" r="2.2"/><line x1="24" y1="15" x2="24" y2="18.5"/><line x1="24" y1="29.5" x2="24" y2="33"/></svg>`,
      wiring: `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="6"/><path class="acc-energy" d="M24 38h16M35 38l4-3M35 38l4 3"/><line x1="24" y1="10" x2="24" y2="18"/><line x1="10" y1="24" x2="18" y2="24"/><line x1="30" y1="24" x2="38" y2="24"/></svg>`,
      charger: `<svg viewBox="0 0 48 48"><rect x="12" y="15" width="24" height="21" rx="3.5"/><line x1="19" y1="7" x2="19" y2="15"/><line x1="29" y1="7" x2="29" y2="15"/><path class="acc-energy" d="M25.5 20l-4 6h5l-4 6"/><path d="M24 36v6"/></svg>`,
      receiver: `<svg viewBox="0 0 48 48"><rect x="5" y="27" width="38" height="12" rx="2.5"/><rect x="10" y="31" width="11" height="4" rx="1"/><circle class="acc-dot-heat" cx="28" cy="33" r="1.4"/><circle cx="33" cy="33" r="1.4"/><circle cx="38" cy="33" r="1.4"/><line x1="10" y1="39" x2="10" y2="41.5"/><line x1="38" y1="39" x2="38" y2="41.5"/><path d="M18 19a11 11 0 0 1 16-10L18 19z"/><line x1="26" y1="14" x2="32" y2="19"/><path class="acc-cool" d="M35 10c2 1.5 3.5 3.5 4 6"/></svg>`,
      flashlight: `<svg viewBox="0 0 48 48"><path d="M13 8h22l-4 10v21a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3V18L13 8z"/><line x1="17" y1="18" x2="31" y2="18"/><rect class="acc-energy-fill" x="21.5" y="23" width="5" height="8" rx="2.5"/><line class="acc-energy" x1="24" y1="3" x2="24" y2="5.5"/><line class="acc-energy" x1="15" y1="4.5" x2="16.5" y2="6.5"/><line class="acc-energy" x1="33" y1="4.5" x2="31.5" y2="6.5"/></svg>`,
      battery: `<svg viewBox="0 0 48 48"><rect x="7" y="13" width="30" height="22" rx="3.5"/><path d="M37 19h4a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 41 29h-4"/><line class="acc-energy" x1="14" y1="24" x2="22" y2="24"/><line class="acc-energy" x1="18" y1="20" x2="18" y2="28"/><line class="acc-cool" x1="27" y1="24" x2="32" y2="24"/></svg>`,
      remote: `<svg viewBox="0 0 48 48"><rect x="14" y="5" width="20" height="38" rx="5"/><circle class="acc-dot-heat" cx="24" cy="12" r="2.2"/><circle cx="24" cy="21" r="4"/><circle cx="19" cy="30" r="1.4"/><circle cx="24" cy="30" r="1.4"/><circle cx="29" cy="30" r="1.4"/><circle cx="19" cy="35.5" r="1.4"/><circle cx="24" cy="35.5" r="1.4"/><circle cx="29" cy="35.5" r="1.4"/></svg>`,
      powerstrip: `<svg viewBox="0 0 48 48"><rect x="6" y="15" width="36" height="16" rx="3.5"/><circle class="acc-energy-fill" cx="14.5" cy="23" r="3"/><circle class="acc-energy-fill" cx="24" cy="23" r="3"/><circle class="acc-energy-fill" cx="33.5" cy="23" r="3"/><circle class="acc-dot-heat" cx="9.2" cy="18.5" r="1"/><path d="M6 23H3M42 23h3"/><line x1="14.5" y1="31" x2="14.5" y2="37"/><path d="M14.5 37c0 3 4 4 9.5 4h10"/></svg>`,
      breaker: `<svg viewBox="0 0 48 48"><rect x="10" y="5" width="28" height="38" rx="3"/><rect class="acc-heat-fill" x="16" y="16" width="16" height="16" rx="2"/><line class="acc-heat" x1="16" y1="24" x2="32" y2="24"/><circle cx="24" cy="10.5" r="2"/><circle cx="24" cy="37.5" r="2"/></svg>`,
      exhaust: `<svg viewBox="0 0 48 48"><rect x="6" y="6" width="36" height="36" rx="3.5"/><circle cx="24" cy="24" r="12.5"/><path class="acc-cool" d="M24 12v9M24 27v9M12 24h9M27 24h9"/><circle class="acc-cool-fill" cx="24" cy="24" r="3"/><circle cx="11" cy="11" r="1"/><circle cx="37" cy="11" r="1"/><circle cx="11" cy="37" r="1"/><circle cx="37" cy="37" r="1"/></svg>`,
      ledsolar: `<svg viewBox="0 0 48 48"><rect x="6" y="8" width="36" height="20" rx="2.5"/><line x1="15" y1="8" x2="15" y2="28"/><line x1="24" y1="8" x2="24" y2="28"/><line x1="33" y1="8" x2="33" y2="28"/><line x1="6" y1="18" x2="42" y2="18"/><path class="acc-energy" d="M14 34l-3 6M24 34v7M34 34l3 6"/></svg>`,
      mount: `<svg viewBox="0 0 48 48"><rect x="6" y="8" width="36" height="21" rx="2.5"/><line x1="15" y1="29" x2="15" y2="39"/><line x1="33" y1="29" x2="33" y2="39"/><line x1="10" y1="39" x2="38" y2="39"/><line class="acc-cool" x1="15" y1="18.5" x2="33" y2="18.5"/><circle class="acc-energy-fill" cx="15" cy="18.5" r="2.2"/><circle class="acc-energy-fill" cx="33" cy="18.5" r="2.2"/></svg>`,
      waterpump: `<svg viewBox="0 0 48 48"><circle cx="18" cy="26" r="11"/><circle class="acc-cool-fill" cx="18" cy="26" r="4"/><path class="acc-cool" d="M18 15V7h7"/><rect x="29" y="20" width="13" height="12" rx="2"/><line x1="33" y1="20" x2="33" y2="32"/><line x1="37.5" y1="20" x2="37.5" y2="32"/><line x1="10" y1="39" x2="40" y2="39"/></svg>`,
      dryer: `<svg viewBox="0 0 48 48"><rect x="8" y="5" width="32" height="38" rx="3"/><line x1="8" y1="13" x2="40" y2="13"/><circle class="acc-heat-fill" cx="24" cy="9" r="2"/><line x1="12" y1="9" x2="18" y2="9"/><circle cx="24" cy="27.5" r="10"/><path class="acc-heat" d="M19 25c2-2 4-2 5 0s3 2 5 0"/><path class="acc-heat" d="M19 30c2-2 4-2 5 0s3 2 5 0"/></svg>`,
      steamer: `<svg viewBox="0 0 48 48"><path d="M16 7h16l-2.5 8h-11L16 7z"/><line x1="24" y1="15" x2="24" y2="34"/><rect x="14" y="34" width="20" height="8" rx="3"/><path class="acc-cool" d="M12 10l-4-2M12 14l-4 1M36 10l4-2M36 14l4 1"/></svg>`,
      straightener: `<svg viewBox="0 0 48 48"><path d="M14 7l7 28M34 7l-7 28"/><rect x="19" y="35" width="10" height="5" rx="2"/><line x1="24" y1="40" x2="24" y2="44"/><line class="acc-heat" x1="16" y1="15" x2="20" y2="14"/><line class="acc-heat" x1="32" y1="15" x2="28" y2="14"/></svg>`,
      tools: `<svg viewBox="0 0 48 48"><path d="M30.5 11.5a8 8 0 0 0-10.8 10.8L9 33l6 6 10.7-10.7a8 8 0 0 0 10.8-10.8l-4.5 4.5-4.5-4.5 4.5-4.5z"/><circle class="acc-energy-fill" cx="14.5" cy="33.5" r="1.8"/><line class="acc-energy" x1="18" y1="30" x2="22" y2="26"/></svg>`,
      spareparts: `<svg viewBox="0 0 48 48"><circle class="acc-energy-fill" cx="24" cy="24" r="6.5"/><path d="M24 7v4M24 37v4M7 24h4M37 24h4M12 12l3 3M33 33l3 3M36 12l-3 3M15 33l-3 3"/><circle cx="24" cy="24" r="13"/></svg>`,
      bidet: `<svg viewBox="0 0 48 48"><path d="M13 9h12l4 10H17L13 9z"/><path d="M23 19v14a7 7 0 0 1-7 7h-5"/><path class="acc-cool" d="M29 11l8-2M30 15l8 1M29 19l6 3"/></svg>`,
      aircompressor: `<svg viewBox="0 0 48 48"><rect x="6" y="17" width="28" height="19" rx="4"/><circle class="acc-soft-cool" cx="20" cy="26.5" r="5.5"/><line class="acc-heat" x1="20" y1="26.5" x2="23" y2="23.5"/><path d="M13 17v-5h14v5"/><path d="M34 22h8v12"/><line x1="11" y1="36" x2="11" y2="40"/><line x1="29" y1="36" x2="29" y2="40"/></svg>`,
      gasheater: `<svg viewBox="0 0 48 48"><rect x="10" y="6" width="28" height="33" rx="3.5"/><rect x="15" y="12" width="18" height="17" rx="2"/><path class="acc-heat-fill" d="M24 16c-2.5 3-3.5 5-3.5 7a3.5 3.5 0 0 0 7 0c0-2-1-4-3.5-7z"/><circle cx="19" cy="34" r="1.5"/><circle cx="29" cy="34" r="1.5"/><line x1="15" y1="39" x2="15" y2="43"/><line x1="33" y1="39" x2="33" y2="43"/></svg>`,
      filterparts: `<svg viewBox="0 0 48 48"><rect x="14" y="6" width="20" height="36" rx="5"/><line x1="14" y1="14" x2="34" y2="14"/><line x1="14" y1="34" x2="34" y2="34"/><line class="acc-cool" x1="20" y1="14" x2="20" y2="34"/><line class="acc-cool" x1="24" y1="14" x2="24" y2="34"/><line class="acc-cool" x1="28" y1="14" x2="28" y2="34"/></svg>`,
      scale: `<svg viewBox="0 0 48 48"><rect x="7" y="7" width="34" height="34" rx="5"/><path class="acc-soft-cool" d="M15 22a9 9 0 0 1 18 0z"/><line class="acc-heat" x1="24" y1="22" x2="28" y2="16"/><line x1="15" y1="31" x2="33" y2="31"/></svg>`,
      carpetwasher: `<svg viewBox="0 0 48 48"><path d="M28 6h8M32 6v14"/><rect class="acc-soft-cool" x="23" y="16" width="11" height="16" rx="3"/><path class="acc-cool" d="M23 24c2-1.2 4 1.2 5.5 0s3.5 1.2 5.5 0"/><path d="M9 38h28l-3-6H14l-5 6z"/><circle cx="14" cy="39" r="2.5"/><circle cx="34" cy="39" r="3"/><line x1="23" y1="29" x2="18" y2="32"/></svg>`
    };


    const ICON_LABELS = {
      ac: 'مكيفات', fans: 'مراوح', dispenser: 'مبردات ماء', tv: 'شاشات تلفاز',
      washers: 'غسالات أوتوماتيك', twintub: 'غسالات حوضين', dryer: 'نشافات ملابس',
      fridges: 'ثلاجات ومجمدات', dishwasher: 'جلايات أطباق', gasstove: 'طباخات غاز',
      oven: 'أفران عادية', builtinoven: 'أفران بلت-إن', microwave: 'مايكرويف',
      airfryer: 'قلايات هوائية', blender: 'خلاطات', foodprocessor: 'محضرات طعام',
      standmixer: 'عجانات', juicer: 'عصارات', grinder: 'مطاحن وبهارات',
      coffeemaker: 'صانعات القهوة', grill: 'شوايات وتوستر', kettle: 'غلايات كهربائية',
      pressurecooker: 'طناجر ضغط', vacuum: 'مكانس كهربائية', carpetwasher: 'هوفر وغسيل سجاد',
      iron: 'كوايات', steamer: 'مكواة بخار', heater: 'صوبات كهرباء وكاز',
      gasheater: 'صوبات غاز', shaver: 'ماكينات حلاقة', hairdryer: 'مجففات شعر',
      straightener: 'سيراميك شعر', speaker: 'سماعات وصوتيات', waterfilter: 'فلاتر ماء',
      filterparts: 'شمعات فلاتر ماء', electricgeyser: 'سخانات كهرباء', gasgeyser: 'سخانات غاز',
      bugzapper: 'صائدات حشرات', bulb: 'لمبات وإضاءة', ledsolar: 'إنارة وطاقة شمسية',
      socket: 'أفياش ومقابس', powerstrip: 'وصلات وأباريز', wiring: 'أسلاك وتمديدات',
      breaker: 'قواطع كهرباء', exhaust: 'شفاطات وهوايات', mount: 'قواعد وحوامل',
      waterpump: 'مضخات مياه', charger: 'شواحن ومحولات', receiver: 'ستلايت ورسيفر',
      flashlight: 'كشافات وأبيال', battery: 'بطاريات', remote: 'ريموت كنترول',
      tools: 'عدد كهربائية', spareparts: 'قطع غيار',
      bidet: 'شطافات صحية', aircompressor: 'نفاخات سيارات', scale: 'ميازين'
    };

    const CATEGORY_GROUPS = [
      { id: 'all', label: 'الكل', keys: null },
      { id: 'major', label: 'الأجهزة الكبيرة', keys: ['tv','fridges','washers','twintub','dryer','dishwasher','gasstove','oven','builtinoven','dispenser'] },
      { id: 'climate', label: 'التدفئة والتبريد', keys: ['heater','gasheater','electricgeyser','gasgeyser','ac','fans','waterfilter','filterparts','waterpump'] },
      { id: 'kitchen', label: 'المطبخ والطبخ', keys: ['airfryer','microwave','blender','foodprocessor','standmixer','coffeemaker','kettle','grill','pressurecooker','juicer','grinder'] },
      { id: 'care', label: 'التنظيف والعناية', keys: ['vacuum','carpetwasher','iron','steamer','shaver','hairdryer','straightener','scale','bidet'] },
      { id: 'electrical', label: 'الكهرباء والإضاءة', keys: ['bulb','ledsolar','socket','powerstrip','wiring','breaker','exhaust','flashlight','battery','bugzapper'] },
      { id: 'accessories', label: 'إلكترونيات وقطع غيار', keys: ['receiver','speaker','remote','charger','mount','tools','spareparts','aircompressor'] }
    ];

    const ORDER_STATUS_MAP = { 'new':'new','جديد':'new','delivering':'delivering','قيد التوصيل':'delivering','delivered':'delivered','تم التسليم':'delivered','cancelled':'cancelled','ملغي':'cancelled' };
    const ORDER_STATUS_LABELS = { new: 'جديد', delivering: 'قيد التوصيل', delivered: 'تم التسليم', cancelled: 'ملغي' };

    function generateId(prefix = '') {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return prefix ? `${prefix}_${crypto.randomUUID()}` : crypto.randomUUID();
      return `${prefix ? prefix + '_' : ''}${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    function generateOrderCode() {
      const d = new Date();
      return `LD-${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    }
    function normalizeDigits(input) {
      if (input === null || input === undefined) return '';
      const map = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','٫':'.','،':'.' };
      return String(input).replace(/[٠-٩٫،]/g, ch => map[ch] || ch).trim();
    }
    function jodToFils(val) {
      const cleaned = normalizeDigits(val);
      if (cleaned === '') return NaN;
      const num = Number(cleaned);
      if (!Number.isFinite(num) || num < 0) return NaN;
      return Math.round(num * 1000);
    }
    function filsToJodString(fils) {
      const jod = (Number(fils) || 0) / 1000;
      return Number.isInteger(jod) ? String(jod) : jod.toFixed(2).replace(/\.?0+$/, '');
    }
    function normalizeArabicSearch(text) {
      if (!text) return '';
      return normalizeDigits(text).toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
    }
    function escapeHTML(str) {
      if (str === null || str === undefined) return '';
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function safeJsonParse(raw) {
      return JSON.parse(raw, (key, value) => (key === '__proto__' || key === 'constructor' || key === 'prototype') ? undefined : value);
    }
    const nowISO = () => new Date().toISOString();

    function createDefaults() {
      const ts = nowISO();
      return {
        settings: {
          id: 'main', storeName: 'محلات لواء الدين للأجهزة الكهربائية',
          promoText: 'توصيل مجاني داخل المحافظة عند الشراء بقيمة 50 دينار وأكثر | محلات لواء الدين للأجهزة الكهربائية والمنزلية',
          waNumber: '962787295521', phoneNumber: '0787295521', storeHours: 'يومياً من 9:00 صباحاً حتى 10:00 مساءً', updatedAt: ts
        },
        banners: [
          { id: 'b1', title: 'مية باردة... بضغطة واحدة!', subtitle: 'أحدث مبردات الماء والأجهزة المنزلية بأسعار منافسة وكفالة حقيقية', gradient: 'linear-gradient(135deg, #1b2865, #2b3b8c)', categoryId: 'dispenser', sortOrder: 0, createdAt: ts, updatedAt: ts, deletedAt: null },
          { id: 'b2', title: 'عروض الصيف على المكيفات!', subtitle: 'انفرتر موفر طاقة بأسعار الاستيراد المباشر', gradient: 'linear-gradient(135deg, #0f172a, #1e293b)', categoryId: 'ac', sortOrder: 1, createdAt: ts, updatedAt: ts, deletedAt: null }
        ],
        categories: [
          ['ac','المكيفات'],['fans','مراوح'],['dispenser','مبردات ماء'],['tv','شاشات تلفاز'],
          ['washers','غسالات'],['fridges','ثلاجات ومجمدات'],['dishwasher','جلايات أطباق'],['microwave','مايكرويف'],
          ['shaver','ماكينات حلاقة'],['blender','خلاطات'],['airfryer','قلايات هوائية'],['vacuum','مكانس كهربائية'],
          ['iron','كوايات'],['heater','صوبات ومدافئ'],['hairdryer','مجففات شعر / سشوار'],['coffeemaker','صانعات القهوة'],
          ['speaker','مكبرات صوت وسماعات'],['grill','شوايات وتوستر'],['kettle','غلايات وكسارولات'],['juicer','عصارات'],
          ['foodprocessor','محضرات طعام'],['standmixer','عجانات'],['grinder','مطاحن وبهارات'],['pressurecooker','طناجر ضغط كهربائية'],
          ['twintub','غسالات حوضين'],['gasstove','طباخات غاز وكهرباء'],['waterfilter','فلاتر ومطهرات ماء'],
          ['electricgeyser','سخانات كهرباء / قيزار'],['gasgeyser','سخانات غاز'],['builtinoven','أفران بلت-إن'],
          ['bugzapper','صائدات حشرات وقوارص'],['bulb','لمبات وإضاءة'],['socket','أفياش ومقابس'],['wiring','أسلاك وتمديدات'],
          ['charger','شواحن ومحولات'],['receiver','أجهزة ستلايت ورسيفر'],['flashlight','كشافات وأبيال'],
          ['battery','بطاريات'],['remote','أجهزة ريموت كنترول']
        ].map(([id, name], idx) => ({ id, name, iconKey: id, sortOrder: idx, createdAt: ts, updatedAt: ts, deletedAt: null })),
        products: [
          { id: 'prod_seed_1', categoryId: 'ac', name: 'مكيف ميلنج 1.5 طن انفرتر', brand: 'Melling', priceFils: 395000, oldPriceFils: 420000, shortSpecs: 'موفر طاقة توزيع 4 اتجاهات', fullSpecs: 'توزيع هواء أوتوماتيكي بـ 4 اتجاهات\nغاز راديتر صديق للبيئة R410a\nشاشة رقمية مخفية لعرض درجة الحرارة\nكفالة خطية 5 سنوات على الكومبريسور', stockStatus: 'available', energyLabel: 'A+++ Inverter', imageUrl: null, createdAt: ts, updatedAt: ts, deletedAt: null },
          { id: 'prod_seed_2', categoryId: 'ac', name: 'مكيف سامكس 1.5 طن A++ واي فاي', brand: 'SAMIX', priceFils: 425000, oldPriceFils: 540000, shortSpecs: 'انفرتر موفر طاقة - كفالة 5 سنوات', fullSpecs: 'نظام واي فاي للتحكم من الهاتف عن بعد\nتوفير طاقة فائق انفرتر A++\nكفالة 5 سنوات شاملة القطع والكومبريسور', stockStatus: 'available', energyLabel: 'A++ Inverter', imageUrl: null, createdAt: ts, updatedAt: ts, deletedAt: null }
        ],
        orders: []
      };
    }

    function normalizeSettings(raw) {
      const def = createDefaults().settings;
      if (!raw || typeof raw !== 'object') return def;
      return {
        id: 'main', storeName: String(raw.storeName || raw.storeNameAr || def.storeName).trim(),
        promoText: String(raw.promoText ?? raw.promoAr ?? def.promoText).trim(),
        waNumber: normalizeDigits(raw.waNumber || def.waNumber).replace(/[^\d]/g, '') || def.waNumber,
        phoneNumber: normalizeDigits(raw.phoneNumber || def.phoneNumber),
        storeHours: String(raw.storeHours || def.storeHours).trim(), updatedAt: raw.updatedAt || nowISO()
      };
    }
    function normalizeCategory(raw, idx = 0) {
      if (!raw || typeof raw !== 'object') return null;
      const name = String(raw.name || raw.nameAr || '').trim(); if (!name) return null;
      return { id: String(raw.id || generateId('cat')), name, iconKey: SVG_LIBRARY[raw.iconKey] ? raw.iconKey : 'oven', sortOrder: Number.isInteger(raw.sortOrder) ? raw.sortOrder : idx, createdAt: raw.createdAt || raw.updatedAt || nowISO(), updatedAt: raw.updatedAt || nowISO(), deletedAt: raw.deletedAt || null };
    }
    function normalizeProduct(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const name = String(raw.name || raw.nameAr || '').trim(); if (!name) return null;
      let priceFils = Number.isInteger(raw.priceFils) ? raw.priceFils : jodToFils(raw.price);
      if (!Number.isFinite(priceFils) || priceFils < 0) priceFils = 0;
      let oldPriceFils = null;
      if (Number.isInteger(raw.oldPriceFils)) oldPriceFils = raw.oldPriceFils > priceFils ? raw.oldPriceFils : null;
      else if (raw.oldPrice !== undefined && raw.oldPrice !== null && raw.oldPrice !== '') {
        const parsedOld = jodToFils(raw.oldPrice);
        oldPriceFils = (Number.isFinite(parsedOld) && parsedOld > priceFils) ? parsedOld : null;
      }
      const rawImg = raw.imageUrl || raw.img || (Array.isArray(raw.images) ? raw.images[0] : null) || null;
      return {
        id: String(raw.id ?? generateId('prod')), categoryId: String(raw.categoryId || raw.catId || 'ac'),
        name, brand: String(raw.brand || 'عام').trim(), priceFils, oldPriceFils,
        shortSpecs: String(raw.shortSpecs || raw.specsAr || 'كفالة حقيقية').trim(),
        fullSpecs: String(raw.fullSpecs || raw.fullSpecsAr || raw.shortSpecs || raw.specsAr || '').trim(),
        stockStatus: (raw.stockStatus || raw.stock) === 'out' ? 'out' : 'available',
        energyLabel: String(raw.energyLabel ?? raw.energy ?? '').trim(),
        offerLabel: String(raw.offerLabel || '').trim(),
        imageUrl: rawImg ? (SecurityModule.sanitizeUrl(rawImg, true) || null) : null,
        createdAt: raw.createdAt || raw.updatedAt || nowISO(), updatedAt: raw.updatedAt || nowISO(), deletedAt: raw.deletedAt || null
      };
    }
    function normalizeBanner(raw, idx = 0) {
      if (!raw || typeof raw !== 'object') return null;
      const title = String(raw.title || raw.titleAr || '').trim(); if (!title) return null;
      const safeGrad = /^linear-gradient\([a-zA-Z0-9#,\s%.-]+\)$/.test(String(raw.gradient || '')) ? raw.gradient : 'linear-gradient(135deg, #1b2865, #2b3b8c)';
      return { id: String(raw.id || generateId('ban')), title, subtitle: String(raw.subtitle ?? raw.subAr ?? '').trim(), gradient: safeGrad, categoryId: raw.categoryId || raw.catId || null, sortOrder: Number.isInteger(raw.sortOrder) ? raw.sortOrder : idx, createdAt: raw.createdAt || raw.updatedAt || nowISO(), updatedAt: raw.updatedAt || nowISO(), deletedAt: raw.deletedAt || null };
    }
    function normalizeOrder(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const items = Array.isArray(raw.items) ? raw.items.map(it => {
        const qty = Math.max(1, parseInt(it.quantity ?? it.qty ?? 1, 10) || 1);
        const unitPriceFilsSnapshot = Number.isInteger(it.unitPriceFilsSnapshot) ? it.unitPriceFilsSnapshot : (jodToFils(it.price) || 0);
        return {
          productId: String(it.productId ?? it.id ?? ''), productNameSnapshot: String(it.productNameSnapshot || it.name || 'جهاز').trim(),
          brandSnapshot: String(it.brandSnapshot || it.brand || '').trim(), unitPriceFilsSnapshot, quantity: qty,
          lineTotalFils: Number.isInteger(it.lineTotalFils) ? it.lineTotalFils : unitPriceFilsSnapshot * qty
        };
      }) : [];
      const computedTotal = items.reduce((sum, it) => sum + it.lineTotalFils, 0);
      const totalFils = Number.isInteger(raw.totalFils) ? raw.totalFils : (Number.isInteger(raw.total_fils) ? raw.total_fils : (computedTotal || jodToFils(raw.total) || 0));
      return {
        id: String(raw.id || generateId('ord')),
        orderCode: String(raw.orderCode || raw.order_code || raw.id || generateOrderCode()).replace(/^#/, ''),
        customerName: String(raw.customerName || raw.customer_name || raw.customer?.name || 'غير محدد').trim(),
        customerAddress: String(raw.customerAddress || raw.customer_address || raw.customer?.address || 'غير محدد').trim(),
        customerPhone: String(raw.customerPhone || raw.customer_phone || raw.customer?.phone || 'غير محدد').trim(),
        status: ORDER_STATUS_MAP[raw.status] || 'new', totalFils, items,
        createdAt: raw.createdAt || raw.created_at || raw.updatedAt || nowISO(),
        updatedAt: raw.updatedAt || raw.updated_at || nowISO(),
        deletedAt: raw.deletedAt || raw.deleted_at || null
      };
    }
    function migrateCollection(key, rawValue) {
      if (key === 'liwaa_settings') return normalizeSettings(rawValue);
      if (!Array.isArray(rawValue)) return null;
      if (key === 'liwaa_categories') return rawValue.map(normalizeCategory).filter(Boolean);
      if (key === 'liwaa_products') return rawValue.map(normalizeProduct).filter(Boolean);
      if (key === 'liwaa_banners') return rawValue.map(normalizeBanner).filter(Boolean);
      if (key === 'liwaa_orders') return rawValue.map(normalizeOrder).filter(Boolean);
      return rawValue;
    }

    return {
      APP_ID, APP_VERSION, SCHEMA_VERSION, PAGE_SIZE, UI_ICONS, SVG_LIBRARY, ICON_LABELS, CATEGORY_GROUPS, ORDER_STATUS_LABELS,
      generateId, generateOrderCode, normalizeDigits, jodToFils, filsToJodString,
      normalizeArabicSearch, escapeHTML, safeJsonParse, nowISO,
      createDefaults, normalizeSettings, normalizeCategory, normalizeProduct, normalizeBanner, normalizeOrder, migrateCollection
    };
  })();

  /* =========================================================================
     LAYER 2: REPOSITORY + SUPABASE AUTH + RLS (store_kv & store_orders)
     ========================================================================= */
  const RepositoryModule = (() => {
    const SUPABASE_URL = 'https://tdwyarezmhubgbkvgnfx.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_BVgktCDOgi8h6NWViN4p9g_rzD3HZ7j';
    const supabaseClient = (typeof supabase !== 'undefined') ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

    const IDB_NAME = 'LiwaaStoreDB_v2';
    const IDB_VERSION = 1;
    const CATALOG_KEYS = ['liwaa_settings', 'liwaa_banners', 'liwaa_categories', 'liwaa_products'];
    const PRODUCT_IMAGES_BUCKET = 'product-images';
    const LOCAL_PREF_KEYS = { THEME: 'liwaa_local_theme', CART: 'liwaa_local_cart', SEEDED: 'liwaa_local_seeded_v1' };

    let dbPromise = null;
    let isSyncing = false;
    let currentSession = null;
    let recentAnonCatalogSyncAt = 0;

    async function requestPersistence() {
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_) {}
    }

    // Supabase Auth helpers for RLS
    async function refreshSession() {
      if (!supabaseClient) return null;
      try {
        const { data } = await supabaseClient.auth.getSession();
        currentSession = data ? data.session : null;
        return currentSession;
      } catch (_) { return null; }
    }

    function isAdminAuthenticated() { return Boolean(currentSession && currentSession.user); }
    function getAdminEmail() { return currentSession?.user?.email || ''; }

    async function signInAdmin(email, password) {
      if (!supabaseClient) return { ok: false, error: 'تعذر تحميل مكتبة Supabase.' };
      if (!navigator.onLine) return { ok: false, error: 'تسجيل الدخول يتطلب اتصالاً بالإنترنت.' };
      try {
        const { data, error } = await withTimeout(supabaseClient.auth.signInWithPassword({ email: email.trim(), password }), 12000);
        if (error) return { ok: false, error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' };
        currentSession = data.session;
        return { ok: true, user: data.user };
      } catch (err) {
        SecurityModule.logEvent('auth', err.message);
        return { ok: false, error: 'تعذر الاتصال بخادم تسجيل الدخول.' };
      }
    }

    async function signOutAdmin() {
      currentSession = null;
      if (!supabaseClient) return;
      try { await supabaseClient.auth.signOut(); } catch (_) {}
    }

    function openIDB() {
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onerror = () => reject(new Error('تعذر فتح IndexedDB'));
        req.onsuccess = (e) => resolve(e.target.result);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('store_kv')) db.createObjectStore('store_kv');
          if (!db.objectStoreNames.contains('sync_queue')) db.createObjectStore('sync_queue', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        };
      });
      return dbPromise;
    }

    async function idbGet(storeName, key) {
      try {
        const db = await openIDB();
        return await new Promise((resolve) => {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        });
      } catch (err) { SecurityModule.logEvent('idb', err.message); return null; }
    }

    async function idbPut(storeName, value, key) {
      try {
        const db = await openIDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readwrite');
          const store = tx.objectStore(storeName);
          const req = key !== undefined ? store.put(value, key) : store.put(value);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
        return true;
      } catch (err) { SecurityModule.logEvent('idb', err.message); return false; }
    }

    async function idbDelete(storeName, key) {
      try {
        const db = await openIDB();
        await new Promise((resolve) => {
          const tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch (_) {}
    }

    async function idbGetAll(storeName) {
      try {
        const db = await openIDB();
        return await new Promise((resolve) => {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        });
      } catch (_) { return []; }
    }

    async function clearLocalIDB() {
      try {
        if (dbPromise) { const db = await dbPromise; db.close(); dbPromise = null; }
        await new Promise((resolve) => {
          const req = indexedDB.deleteDatabase(IDB_NAME);
          req.onsuccess = () => resolve(); req.onerror = () => resolve(); req.onblocked = () => resolve();
        });
      } catch (_) {}
    }

    function getLocalPref(key, fallback = null) {
      try { const raw = localStorage.getItem(key); return raw === null ? fallback : SchemaModule.safeJsonParse(raw); }
      catch (_) { return fallback; }
    }
    function setLocalPref(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (_) { return false; }
    }

    async function withTimeout(promise, ms = 12000) {
      let timer;
      const t = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Cloud timeout')), ms); });
      try { return await Promise.race([promise, t]); }
      finally { clearTimeout(timer); }
    }

    async function cloudFetchKV(key) {
      if (!supabaseClient || !navigator.onLine) return { ok: false, data: null };
      try {
        const res = await withTimeout(supabaseClient.from('store_kv').select('value').eq('key', key).maybeSingle());
        if (res.error) { SecurityModule.logEvent('supabase', `fetch ${key}: ${res.error.message}`); return { ok: false, data: null }; }
        return { ok: true, data: res.data ? res.data.value : null };
      } catch (err) { SecurityModule.logEvent('supabase', `fetch ${key}: ${err.message}`); return { ok: false, data: null }; }
    }

    async function cloudFetchCatalogKV(keys = CATALOG_KEYS) {
      if (!supabaseClient || !navigator.onLine || !Array.isArray(keys) || keys.length === 0) return { ok: false, map: null };
      try {
        const res = await withTimeout(
          supabaseClient.from('store_kv').select('key, value').in('key', keys),
          15000
        );
        if (res.error) { SecurityModule.logEvent('supabase', `fetch batch: ${res.error.message}`); return { ok: false, map: null }; }
        const map = new Map();
        (res.data || []).forEach(row => { if (row && row.key) map.set(row.key, row.value); });
        return { ok: true, map };
      } catch (err) { SecurityModule.logEvent('supabase', `fetch batch: ${err.message}`); return { ok: false, map: null }; }
    }

    async function cloudUpsertKV(key, value) {
      if (!supabaseClient || !navigator.onLine || !isAdminAuthenticated()) return false;
      try {
        const res = await withTimeout(supabaseClient.from('store_kv').upsert({ key, value }));
        if (res.error) { SecurityModule.logEvent('supabase', `upsert ${key}: ${res.error.message}`); return false; }
        return true;
      } catch (err) { SecurityModule.logEvent('supabase', `upsert ${key}: ${err.message}`); return false; }
    }

    // Protected Orders Table (public INSERT only, admin SELECT/UPDATE)
    function toOrderRow(o) {
      return {
        id: o.id, order_code: o.orderCode, customer_name: o.customerName, customer_address: o.customerAddress,
        customer_phone: o.customerPhone, status: o.status, total_fils: o.totalFils, items: o.items,
        created_at: o.createdAt, updated_at: o.updatedAt, deleted_at: o.deletedAt || null
      };
    }

    async function insertPublicOrder(orderObj) {
      if (!supabaseClient || !navigator.onLine) return false;
      try {
        const res = await withTimeout(supabaseClient.from('store_orders').insert(toOrderRow(orderObj)));
        if (res.error) { SecurityModule.logEvent('orders', `insert: ${res.error.message}`); return false; }
        return true;
      } catch (err) { SecurityModule.logEvent('orders', `insert: ${err.message}`); return false; }
    }

    async function adminFetchOrders() {
      if (!supabaseClient || !navigator.onLine || !isAdminAuthenticated()) return { ok: false, data: null };
      try {
        const res = await withTimeout(supabaseClient.from('store_orders').select('*').order('created_at', { ascending: false }).limit(300));
        if (res.error) { SecurityModule.logEvent('orders', `select: ${res.error.message}`); return { ok: false, data: null }; }
        return { ok: true, data: (res.data || []).map(SchemaModule.normalizeOrder).filter(Boolean) };
      } catch (err) { SecurityModule.logEvent('orders', `select: ${err.message}`); return { ok: false, data: null }; }
    }

    async function adminUpsertOrders(ordersArr) {
      if (!supabaseClient || !navigator.onLine || !isAdminAuthenticated() || !Array.isArray(ordersArr) || ordersArr.length === 0) return false;
      try {
        const res = await withTimeout(supabaseClient.from('store_orders').upsert(ordersArr.map(toOrderRow)));
        if (res.error) { SecurityModule.logEvent('orders', `upsert: ${res.error.message}`); return false; }
        return true;
      } catch (err) { SecurityModule.logEvent('orders', `upsert: ${err.message}`); return false; }
    }

    async function adminHardDeleteOrders(orderIds) {
      if (!supabaseClient || !navigator.onLine || !isAdminAuthenticated() || !Array.isArray(orderIds) || orderIds.length === 0) return false;
      try {
        const res = await withTimeout(supabaseClient.from('store_orders').delete().in('id', orderIds));
        if (res.error) { SecurityModule.logEvent('orders', `hardDelete: ${res.error.message}`); return false; }
        return true;
      } catch (err) { SecurityModule.logEvent('orders', `hardDelete: ${err.message}`); return false; }
    }

    function areShallowRecordsEqual(a, b) {
      if (a === b) return true;
      if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      if (keysA.length !== keysB.length) return false;
      for (let i = 0; i < keysA.length; i++) {
        const k = keysA[i];
        if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
        const va = a[k], vb = b[k];
        if (va === vb) continue;
        if (Array.isArray(va) && Array.isArray(vb)) {
          if (va.length !== vb.length) return false;
          if (JSON.stringify(va) !== JSON.stringify(vb)) return false;
          continue;
        }
        return false;
      }
      return true;
    }

    function areCollectionsEqual(key, a, b) {
      if (a === b) return true;
      if (!a || !b) return false;
      if (key === 'liwaa_settings') return areShallowRecordsEqual(a, b);
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      const bMap = new Map();
      for (let i = 0; i < b.length; i++) {
        const item = b[i];
        if (item && item.id) bMap.set(String(item.id), item);
      }
      if (bMap.size !== a.length) return false;
      for (let i = 0; i < a.length; i++) {
        const itemA = a[i];
        if (!itemA || !itemA.id) return false;
        const itemB = bMap.get(String(itemA.id));
        if (!itemB || !areShallowRecordsEqual(itemA, itemB)) return false;
      }
      return true;
    }

    function mergeRecords(key, localVal, remoteVal) {
      if (key === 'liwaa_settings') {
        if (!localVal) return remoteVal;
        if (!remoteVal) return localVal;
        return new Date(localVal.updatedAt || 0).getTime() >= new Date(remoteVal.updatedAt || 0).getTime() ? localVal : remoteVal;
      }
      const map = new Map();
      (Array.isArray(remoteVal) ? remoteVal : []).forEach(item => { if (item && item.id) map.set(String(item.id), item); });
      (Array.isArray(localVal) ? localVal : []).forEach(localItem => {
        if (!localItem || !localItem.id) return;
        const id = String(localItem.id);
        const remoteItem = map.get(id);
        if (!remoteItem || new Date(localItem.updatedAt || 0).getTime() >= new Date(remoteItem.updatedAt || 0).getTime()) map.set(id, localItem);
      });
      return Array.from(map.values());
    }

    function analyzeAndMerge(key, localVal, remoteVal, isQueued = false) {
      if (key === 'liwaa_settings') {
        if (!localVal && !remoteVal) return { merged: null, localChanged: false, remoteNeedsPush: false };
        if (!localVal) return { merged: remoteVal, localChanged: true, remoteNeedsPush: false };
        if (!remoteVal) return { merged: localVal, localChanged: false, remoteNeedsPush: true };
        const localTs = new Date(localVal.updatedAt || 0).getTime();
        const remoteTs = new Date(remoteVal.updatedAt || 0).getTime();
        if (localTs > remoteTs) return { merged: localVal, localChanged: false, remoteNeedsPush: true };
        if (remoteTs > localTs) return { merged: remoteVal, localChanged: true, remoteNeedsPush: false };
        const same = areShallowRecordsEqual(localVal, remoteVal);
        if (!same && isQueued) return { merged: localVal, localChanged: false, remoteNeedsPush: true };
        return { merged: remoteVal, localChanged: !same, remoteNeedsPush: false };
      }

      const localArr = Array.isArray(localVal) ? localVal : null;
      const remoteArr = Array.isArray(remoteVal) ? remoteVal : null;
      if (!localArr && !remoteArr) return { merged: null, localChanged: false, remoteNeedsPush: false };
      if (!localArr) return { merged: remoteArr, localChanged: true, remoteNeedsPush: false };
      if (!remoteArr) return { merged: localArr, localChanged: false, remoteNeedsPush: true };

      const remoteMap = new Map();
      const mergedMap = new Map();
      for (let i = 0; i < remoteArr.length; i++) {
        const r = remoteArr[i];
        if (!r || !r.id) continue;
        const id = String(r.id);
        remoteMap.set(id, r);
        mergedMap.set(id, r);
      }

      const localIds = new Set();
      let localChanged = false;
      let remoteNeedsPush = false;

      for (let i = 0; i < localArr.length; i++) {
        const l = localArr[i];
        if (!l || !l.id) continue;
        const id = String(l.id);
        localIds.add(id);
        const r = remoteMap.get(id);
        if (!r) {
          mergedMap.set(id, l);
          remoteNeedsPush = true;
          continue;
        }
        const localTs = new Date(l.updatedAt || 0).getTime();
        const remoteTs = new Date(r.updatedAt || 0).getTime();
        if (localTs > remoteTs) {
          mergedMap.set(id, l);
          remoteNeedsPush = true;
        } else if (remoteTs > localTs) {
          localChanged = true;
        } else if (!areShallowRecordsEqual(l, r)) {
          if (isQueued) {
            mergedMap.set(id, l);
            remoteNeedsPush = true;
          } else {
            localChanged = true;
          }
        }
      }

      if (!localChanged) {
        for (const id of remoteMap.keys()) {
          if (!localIds.has(id)) { localChanged = true; break; }
        }
      }

      return { merged: Array.from(mergedMap.values()), localChanged, remoteNeedsPush };
    }

    async function saveCollection(key, value) {
      const localSaved = await idbPut('store_kv', value, key);
      if (!localSaved) return { localOk: false, cloudOk: false };
      let cloudOk = false;
      if (key === 'liwaa_orders') {
        cloudOk = await adminUpsertOrders(value);
      } else {
        cloudOk = await cloudUpsertKV(key, value);
      }
      if (!cloudOk && isAdminAuthenticated()) await idbPut('sync_queue', { key, queuedAt: SchemaModule.nowISO() });
      else if (cloudOk) await idbDelete('sync_queue', key);
      return { localOk: true, cloudOk };
    }

    async function getCollection(key) {
      const local = await idbGet('store_kv', key);
      if (local !== null) return SchemaModule.migrateCollection(key, local);
      if (key === 'liwaa_orders') {
        const remoteOrd = await adminFetchOrders();
        if (remoteOrd.ok && remoteOrd.data) {
          await idbPut('store_kv', remoteOrd.data, key);
          return remoteOrd.data;
        }
        return [];
      }
      const remote = await cloudFetchKV(key);
      if (remote.ok && remote.data !== null) {
        const migrated = SchemaModule.migrateCollection(key, remote.data);
        await idbPut('store_kv', migrated, key);
        return migrated;
      }
      return null;
    }

    async function getBootstrapCollections(includeOrders = false) {
      const localReads = await Promise.all([
        ...CATALOG_KEYS.map(k => idbGet('store_kv', k)),
        includeOrders ? idbGet('store_kv', 'liwaa_orders') : Promise.resolve(null)
      ]);
      const result = { settings: null, banners: null, categories: null, products: null, orders: [] };
      const KEY_TO_SLICE = {
        liwaa_settings: 'settings',
        liwaa_banners: 'banners',
        liwaa_categories: 'categories',
        liwaa_products: 'products'
      };
      const missingCatalogKeys = [];
      CATALOG_KEYS.forEach((key, idx) => {
        const raw = localReads[idx];
        if (raw !== null) result[KEY_TO_SLICE[key]] = SchemaModule.migrateCollection(key, raw);
        else missingCatalogKeys.push(key);
      });

      const localOrdersRaw = localReads[CATALOG_KEYS.length];
      const needRemoteOrders = includeOrders && localOrdersRaw === null;
      if (includeOrders && localOrdersRaw !== null) {
        result.orders = SchemaModule.migrateCollection('liwaa_orders', localOrdersRaw);
      }

      if (missingCatalogKeys.length > 0 || needRemoteOrders) {
        const [batchRes, ordRes] = await Promise.all([
          missingCatalogKeys.length > 0 ? cloudFetchCatalogKV(missingCatalogKeys) : Promise.resolve({ ok: false, map: null }),
          needRemoteOrders ? adminFetchOrders() : Promise.resolve({ ok: false, data: null })
        ]);
        if (batchRes.ok && batchRes.map) {
          const writes = [];
          for (const key of missingCatalogKeys) {
            if (!batchRes.map.has(key)) continue;
            const rawVal = batchRes.map.get(key);
            if (rawVal === null || rawVal === undefined) continue;
            const migrated = SchemaModule.migrateCollection(key, rawVal);
            result[KEY_TO_SLICE[key]] = migrated;
            writes.push(idbPut('store_kv', migrated, key));
          }
          if (writes.length > 0) await Promise.all(writes);
          if (!includeOrders && missingCatalogKeys.length === CATALOG_KEYS.length) {
            recentAnonCatalogSyncAt = Date.now();
          }
        }
        if (ordRes.ok && ordRes.data) {
          result.orders = ordRes.data;
          await idbPut('store_kv', ordRes.data, 'liwaa_orders');
        }
      }
      return result;
    }

    async function syncAll(onStatus, opts = {}) {
      if (isSyncing) return { synced: false, snapshots: null, changedSlices: [] };
      if (!supabaseClient || !navigator.onLine) {
        recentAnonCatalogSyncAt = 0;
        if (onStatus) onStatus('offline', 'غير متصل');
        return { synced: false, snapshots: null, changedSlices: [] };
      }
      isSyncing = true;
      if (onStatus) onStatus('syncing', 'مزامنة...');
      try {
        await refreshSession();
        const adminLoggedIn = isAdminAuthenticated();
        const force = Boolean(opts && opts.force);

        if (!force && !adminLoggedIn && recentAnonCatalogSyncAt && (Date.now() - recentAnonCatalogSyncAt < 4000)) {
          if (onStatus) onStatus('online', 'متصل');
          return { synced: true, snapshots: null, changedSlices: [] };
        }

        const KEY_TO_SLICE = {
          liwaa_settings: 'settings',
          liwaa_banners: 'banners',
          liwaa_categories: 'categories',
          liwaa_products: 'products'
        };

        // Fetch local caches, sync queue, batch catalog (1 single query), and admin orders in parallel
        const [queued, localCatalogRaws, localOrdersRaw, batchRes, remoteOrdRes] = await Promise.all([
          idbGetAll('sync_queue'),
          Promise.all(CATALOG_KEYS.map(k => idbGet('store_kv', k))),
          adminLoggedIn ? idbGet('store_kv', 'liwaa_orders') : Promise.resolve(null),
          cloudFetchCatalogKV(CATALOG_KEYS),
          adminLoggedIn ? adminFetchOrders() : Promise.resolve({ ok: false, data: null })
        ]);
        const queuedKeys = new Set(queued.map(q => q.key));
        const snapshots = {};
        const changedSlices = [];

        // 1) Sync public catalog from single batch response
        if (batchRes.ok && batchRes.map) {
          for (let i = 0; i < CATALOG_KEYS.length; i++) {
            const key = CATALOG_KEYS[i];
            const slice = KEY_TO_SLICE[key];
            const rawLocal = localCatalogRaws[i];
            const localVal = rawLocal !== null ? SchemaModule.migrateCollection(key, rawLocal) : null;
            const hasRemote = batchRes.map.has(key);
            const rawRemote = hasRemote ? batchRes.map.get(key) : null;
            const remoteVal = rawRemote !== null ? SchemaModule.migrateCollection(key, rawRemote) : null;

            if (!adminLoggedIn) {
              // Customer: cloud is authoritative for catalog
              if (remoteVal !== null) {
                snapshots[slice] = remoteVal;
                if (!areCollectionsEqual(key, localVal, remoteVal)) {
                  await idbPut('store_kv', remoteVal, key);
                  changedSlices.push(slice);
                }
              }
            } else {
              const isQueued = queuedKeys.has(key);
              const { merged, localChanged, remoteNeedsPush } = analyzeAndMerge(key, localVal, remoteVal, isQueued);
              if (merged !== null) {
                snapshots[slice] = merged;
                if (localChanged || localVal === null) {
                  await idbPut('store_kv', merged, key);
                  if (localChanged) changedSlices.push(slice);
                }
                if (isQueued || remoteNeedsPush) {
                  const ok = await cloudUpsertKV(key, merged);
                  if (ok) await idbDelete('sync_queue', key);
                }
              }
            }
          }
          if (!adminLoggedIn) recentAnonCatalogSyncAt = Date.now();
        } else if (!adminLoggedIn) {
          if (onStatus) onStatus('error', 'خطأ مزامنة');
          return { synced: false, snapshots: null, changedSlices: [] };
        }

        // 2) Sync protected orders ONLY when admin is authenticated
        if (adminLoggedIn && remoteOrdRes.ok) {
          const localOrders = localOrdersRaw !== null ? SchemaModule.migrateCollection('liwaa_orders', localOrdersRaw) : [];
          const isOrdQueued = queuedKeys.has('liwaa_orders');
          const { merged, localChanged, remoteNeedsPush } = analyzeAndMerge('liwaa_orders', localOrders, remoteOrdRes.data, isOrdQueued);
          if (merged !== null) {
            snapshots.orders = merged;
            if (localChanged || localOrdersRaw === null) {
              await idbPut('store_kv', merged, 'liwaa_orders');
              if (localChanged) changedSlices.push('orders');
            }
            if (isOrdQueued || remoteNeedsPush) {
              const ok = await adminUpsertOrders(merged);
              if (ok) await idbDelete('sync_queue', 'liwaa_orders');
            }
          }
        }

        await idbPut('meta', SchemaModule.SCHEMA_VERSION, 'schemaVersion');
        if (onStatus) onStatus('online', 'متصل');
        return { synced: true, snapshots, changedSlices };
      } catch (err) {
        SecurityModule.logEvent('sync', err.message);
        if (onStatus) onStatus('error', 'خطأ مزامنة');
        return { synced: false, snapshots: null, changedSlices: [] };
      } finally { isSyncing = false; }
    }

    function renderImageToCanvas(file, maxDim = 1080) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
        reader.onload = (evt) => {
          const img = new Image();
          img.onerror = () => reject(new Error('ملف صورة غير صالح'));
          img.onload = () => {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
              else { width = Math.round((width * maxDim) / height); height = maxDim; }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas);
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async function compressImage(file, maxDim = 850, quality = 0.78) {
      const canvas = await renderImageToCanvas(file, maxDim);
      let out = canvas.toDataURL('image/webp', quality);
      if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', quality);
      return out;
    }

    async function compressImageToBlob(file, maxDim = 1080, quality = 0.82) {
      const canvas = await renderImageToCanvas(file, maxDim);
      const toBlob = (mime) => new Promise((res) => canvas.toBlob((b) => res(b), mime, quality));
      let blob = await toBlob('image/webp');
      let mimeType = 'image/webp', ext = 'webp';
      if (!blob || blob.type !== 'image/webp') {
        blob = await toBlob('image/jpeg');
        mimeType = 'image/jpeg'; ext = 'jpg';
      }
      if (!blob) throw new Error('تعذر ضغط الصورة');
      return { blob, mimeType, ext, sizeKB: Math.max(1, Math.round(blob.size / 1024)) };
    }

    function isDataImageUrl(url) {
      return typeof url === 'string' && /^data:image\/(?:webp|jpeg|jpg|png|gif);base64,/i.test(url.trim());
    }

    function dataUrlToBlob(dataUrl) {
      if (!isDataImageUrl(dataUrl)) throw new Error('صيغة الصورة المضمّنة غير صالحة');
      const trimmed = dataUrl.trim();
      const commaIdx = trimmed.indexOf(',');
      const header = trimmed.slice(0, commaIdx);
      const b64 = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
      const mimeMatch = header.match(/^data:(image\/[a-z0-9.+-]+);base64$/i);
      let mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/webp';
      if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
      const extMap = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' };
      const ext = extMap[mimeType] || 'webp';
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: mimeType });
      return { blob, mimeType, ext, sizeKB: Math.max(1, Math.round(blob.size / 1024)) };
    }

    async function uploadDataUrlImage(dataUrl) {
      if (!navigator.onLine) return { ok: false, error: 'لا يوجد اتصال بالإنترنت' };
      if (!supabaseClient || !isAdminAuthenticated()) return { ok: false, error: 'يتطلب تسجيل دخول الإدارة' };
      try {
        const { blob, mimeType, ext, sizeKB } = dataUrlToBlob(dataUrl);
        const filePath = `prod_mig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await withTimeout(
          supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET).upload(filePath, blob, {
            contentType: mimeType,
            cacheControl: '31536000',
            upsert: false
          }),
          15000
        );
        if (error) throw error;
        const { data } = supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(filePath);
        if (data && data.publicUrl) return { ok: true, url: data.publicUrl, sizeKB };
        return { ok: false, error: 'تعذر الحصول على رابط الصورة السحابية' };
      } catch (err) {
        SecurityModule.logEvent('storage-migrate', err.message || 'Migration upload failed', 'warn');
        return { ok: false, error: err.message || 'فشل رفع الصورة للسحابة' };
      }
    }

    function getBase64ImageStats(products) {
      const list = Array.isArray(products) ? products : [];
      let activeCount = 0, archivedCount = 0, totalChars = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p || !isDataImageUrl(p.imageUrl)) continue;
        if (p.deletedAt) archivedCount++;
        else activeCount++;
        totalChars += p.imageUrl.length;
      }
      return {
        activeCount,
        archivedCount,
        totalCount: activeCount + archivedCount,
        totalKB: Math.round(totalChars / 1024)
      };
    }

    async function uploadProductImage(file) {
      const { blob, mimeType, ext, sizeKB } = await compressImageToBlob(file, 1080, 0.82);
      let fallbackReason = !navigator.onLine ? 'offline' : (!isAdminAuthenticated() ? 'auth' : 'upload_failed');
      if (navigator.onLine && supabaseClient && isAdminAuthenticated()) {
        try {
          const filePath = `prod_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const { error } = await withTimeout(
            supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET).upload(filePath, blob, {
              contentType: mimeType,
              cacheControl: '31536000',
              upsert: false
            }),
            15000
          );
          if (error) throw error;
          const { data } = supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(filePath);
          if (data && data.publicUrl) {
            return { url: data.publicUrl, storage: 'cloud', sizeKB };
          }
        } catch (err) {
          fallbackReason = err.message || 'upload_failed';
          SecurityModule.logEvent('storage', fallbackReason, 'warn');
        }
      }
      const fallbackDataUrl = await compressImage(file, 850, 0.78);
      const fallbackKB = Math.max(1, Math.round((fallbackDataUrl.length * 0.75) / 1024));
      return { url: fallbackDataUrl, storage: 'local', sizeKB: fallbackKB, reason: fallbackReason };
    }

    function extractStoragePathFromPublicUrl(url) {
      if (typeof url !== 'string' || !url.startsWith('https://')) return null;
      try {
        const parsed = new URL(url);
        const expectedHost = new URL(SUPABASE_URL).hostname;
        if (parsed.hostname !== expectedHost) return null;
        const prefix = `/storage/v1/object/public/${PRODUCT_IMAGES_BUCKET}/`;
        if (!parsed.pathname.startsWith(prefix)) return null;
        const rawPath = decodeURIComponent(parsed.pathname.slice(prefix.length)).trim();
        if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/')) return null;
        return rawPath;
      } catch (_) {
        return null;
      }
    }

    async function deleteProductImageByUrl(url) {
      const filePath = extractStoragePathFromPublicUrl(url);
      if (!filePath || !navigator.onLine || !supabaseClient || !isAdminAuthenticated()) return false;
      try {
        const { error } = await withTimeout(
          supabaseClient.storage.from(PRODUCT_IMAGES_BUCKET).remove([filePath]),
          10000
        );
        if (error) {
          SecurityModule.logEvent('storage-clean', error.message || 'Image remove failed', 'warn');
          return false;
        }
        return true;
      } catch (err) {
        SecurityModule.logEvent('storage-clean', err.message || 'Image remove failed', 'warn');
        return false;
      }
    }

    async function getStorageEstimate() {
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          const pending = (await idbGetAll('sync_queue')).length;
          return `التخزين المحلي: ${((est.usage || 0) / 1048576).toFixed(2)} MB من ${((est.quota || 0) / 1048576).toFixed(0)} MB • بانتظار المزامنة: ${pending}`;
        }
      } catch (_) {}
      return 'التخزين المحلي مفعل (IndexedDB)';
    }

    function buildBackupEnvelope(domainState) {
      return {
        appId: SchemaModule.APP_ID, appVersion: SchemaModule.APP_VERSION, schemaVersion: SchemaModule.SCHEMA_VERSION,
        exportedAt: SchemaModule.nowISO(),
        counts: { categories: domainState.categories.length, products: domainState.products.length, banners: domainState.banners.length, orders: domainState.orders.length },
        data: { settings: domainState.settings, categories: domainState.categories, products: domainState.products, banners: domainState.banners, orders: domainState.orders }
      };
    }

    function parseAndValidateBackup(rawText) {
      const parsed = SchemaModule.safeJsonParse(rawText);
      if (!parsed || typeof parsed !== 'object') throw new Error('ملف JSON غير صالح');
      const payload = parsed.data && parsed.appId === SchemaModule.APP_ID ? parsed.data : parsed;
      if (!Array.isArray(payload.products) && !Array.isArray(payload.categories)) throw new Error('الملف لا يحتوي على بيانات متجر صالحة');
      return {
        settings: payload.settings ? SchemaModule.migrateCollection('liwaa_settings', payload.settings) : null,
        categories: payload.categories ? SchemaModule.migrateCollection('liwaa_categories', payload.categories) : [],
        products: payload.products ? SchemaModule.migrateCollection('liwaa_products', payload.products) : [],
        banners: payload.banners ? SchemaModule.migrateCollection('liwaa_banners', payload.banners) : [],
        orders: payload.orders ? SchemaModule.migrateCollection('liwaa_orders', payload.orders) : []
      };
    }

    return {
      LOCAL_PREF_KEYS, requestPersistence, refreshSession, isAdminAuthenticated, getAdminEmail,
      signInAdmin, signOutAdmin, getLocalPref, setLocalPref, clearLocalIDB,
      getCollection, getBootstrapCollections, saveCollection, insertPublicOrder, adminHardDeleteOrders,
      syncAll, mergeRecords, areCollectionsEqual, compressImage, uploadProductImage,
      isDataImageUrl, uploadDataUrlImage, getBase64ImageStats,
      extractStoragePathFromPublicUrl, deleteProductImageByUrl,
      getStorageEstimate, buildBackupEnvelope, parseAndValidateBackup
    };
  })();

  /* =========================================================================
     LAYER 3: PURE DOMAIN LOGIC + CENTRAL STORE + PUB/SUB + UNDO
     ========================================================================= */
  const DomainLogic = (() => {
    function calculateDiscountPercent(priceFils, oldPriceFils) {
      if (!Number.isInteger(oldPriceFils) || oldPriceFils <= priceFils || oldPriceFils <= 0) return 0;
      return Math.round(((oldPriceFils - priceFils) / oldPriceFils) * 100);
    }

    function computeCartSummary(cartItems, activeProducts) {
      const productMap = new Map(activeProducts.map(p => [p.id, p]));
      const lines = [];
      let totalFils = 0, itemCount = 0, hasUnavailableItems = false;
      for (const ci of cartItems) {
        const p = productMap.get(ci.productId);
        if (!p) continue;
        const qty = Math.max(1, parseInt(ci.quantity, 10) || 1);
        const isAvailable = p.stockStatus !== 'out';
        const lineTotalFils = isAvailable ? p.priceFils * qty : 0;
        if (!isAvailable) hasUnavailableItems = true;
        totalFils += lineTotalFils;
        itemCount += qty;
        lines.push({ productId: p.id, product: p, quantity: qty, isAvailable, unitPriceFils: p.priceFils, lineTotalFils });
      }
      return { lines, validLines: lines.filter(l => l.isAvailable), totalFils, itemCount, hasUnavailableItems };
    }

    function filterAndSortProducts(activeProducts, { categoryId, searchQuery, sortBy }) {
      const normQ = SchemaModule.normalizeArabicSearch(searchQuery || '');
      let list = activeProducts;
      if (normQ) {
        list = list.filter(p =>
          SchemaModule.normalizeArabicSearch(p.name).includes(normQ) ||
          SchemaModule.normalizeArabicSearch(p.brand).includes(normQ) ||
          SchemaModule.normalizeArabicSearch(p.shortSpecs).includes(normQ) ||
          SchemaModule.normalizeArabicSearch(p.fullSpecs).includes(normQ)
        );
      } else if (categoryId) {
        list = list.filter(p => p.categoryId === categoryId);
      }
      const hasOffer = (p) =>
        (Number.isInteger(p.oldPriceFils) && p.oldPriceFils > p.priceFils) ||
        Boolean(p.offerLabel && String(p.offerLabel).trim() !== '');
      const getPriorityRank = (p) => {
        if (p.stockStatus === 'out') return 2;
        return hasOffer(p) ? 0 : 1;
      };
      const sorted = [...list];
      sorted.sort((a, b) => {
        const aOut = a.stockStatus === 'out' ? 1 : 0;
        const bOut = b.stockStatus === 'out' ? 1 : 0;
        if (aOut !== bOut) return aOut - bOut;

        if (sortBy === 'low') return a.priceFils - b.priceFils;
        if (sortBy === 'high') return b.priceFils - a.priceFils;

        const rankDiff = getPriorityRank(a) - getPriorityRank(b);
        if (rankDiff !== 0) return rankDiff;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
      return sorted;
    }

    function validateProductInput(input) {
      const name = String(input.name || '').trim();
      if (name.length < 2) return { ok: false, field: 'name', error: 'يرجى إدخال اسم الجهاز (حرفين على الأقل).' };
      const priceFils = SchemaModule.jodToFils(input.priceInput);
      if (!Number.isFinite(priceFils) || priceFils < 0) return { ok: false, field: 'price', error: 'يرجى إدخال سعر نهائي صحيح.' };
      const rawOld = String(input.oldPriceInput || '').trim();
      let oldPriceFils = null;
      if (rawOld !== '') {
        oldPriceFils = SchemaModule.jodToFils(rawOld);
        if (!Number.isFinite(oldPriceFils) || oldPriceFils <= priceFils) {
          return { ok: false, field: 'price', error: 'السعر الأصلي (قبل الخصم) يجب أن يكون أكبر من السعر النهائي، أو اتركه فارغاً.' };
        }
      }
      const shortSpecs = String(input.shortSpecs || '').trim() || 'كفالة حقيقية';
      return {
        ok: true,
        data: {
          name, categoryId: String(input.categoryId || 'ac'), brand: String(input.brand || '').trim() || 'عام',
          stockStatus: input.stockStatus === 'out' ? 'out' : 'available', energyLabel: String(input.energyLabel || '').trim(), offerLabel: String(input.offerLabel || '').trim().slice(0, 60),
          priceFils, oldPriceFils, shortSpecs, fullSpecs: String(input.fullSpecs || '').trim() || shortSpecs,
          imageUrl: input.imageUrl ? (SecurityModule.sanitizeUrl(input.imageUrl, true) || null) : null
        }
      };
    }

    function validateCategoryInput(input) {
      const name = String(input.name || '').trim();
      if (name.length < 2) return { ok: false, error: 'يرجى إدخال اسم قسم صحيح (حرفين على الأقل).' };
      return { ok: true, data: { name, iconKey: SchemaModule.SVG_LIBRARY[input.iconKey] ? input.iconKey : 'oven' } };
    }

    function validateBannerInput(input) {
      const title = String(input.title || '').trim();
      if (title.length < 2) return { ok: false, error: 'يرجى إدخال عنوان البنر.' };
      return { ok: true, data: { title, subtitle: String(input.subtitle || '').trim(), categoryId: input.categoryId || null, gradient: String(input.gradient || 'linear-gradient(135deg, #1b2865, #2b3b8c)') } };
    }

    function buildWhatsAppOrderMessage(order, storeName) {
      let msg = `طلب جديد (#${order.orderCode}) من ${storeName}:\n\n`;
      msg += `الاسم: ${order.customerName}\nالعنوان: ${order.customerAddress}\nالهاتف: ${order.customerPhone}\n------------------------------\n`;
      order.items.forEach((it, i) => { msg += `${i + 1}. ${it.productNameSnapshot} (${it.brandSnapshot}) - العدد: ${it.quantity} - السعر: ${SchemaModule.filsToJodString(it.lineTotalFils)} د.أ\n`; });
      msg += `------------------------------\nالمجموع الكلي: ${SchemaModule.filsToJodString(order.totalFils)} دينار أردني`;
      return msg;
    }

    function detectCategoryIconKey(rawName) {
      const val = SchemaModule.normalizeArabicSearch(rawName);
      const rules = [
        [['قطع غيار','غيار','صيان'],'spareparts'],
        [['شمع','قطع فلتر'],'filterparts'],
        [['شطاف','صحي'],'bidet'],
        [['نفاخ','منفاخ','كمبرسر','سيار'],'aircompressor'],
        [['بربيش','اوكارينا','صوبه غاز','صوبات غاز','مدفاه غاز'],'gasheater'],
        [['ميزان','ميازين'],'scale'],
        [['هوفر','غسيل سجاد','سجاد'],'carpetwasher'],
        [['وصل','اباريز','ابريز','مشترك'],'powerstrip'],
        [['قاطع','قواطع','لوح','توزيع'],'breaker'],
        [['شفاط','هواي','شفط'],'exhaust'],
        [['سبوت','ليد','led','شمسي','طاقة شمسية','خارجي'],'ledsolar'],
        [['قاعد','حامل','حوامل','قواعد'],'mount'],
        [['ماتور','موتور','مواتير','مضخ'],'waterpump'],
        [['نشاف'],'dryer'],
        [['بخار عمودي','مكواه بخار'],'steamer'],
        [['فير','سيراميك','مملس'],'straightener'],
        [['دريل','مفك','عده','ادوات','فاحص','تيب'],'tools'],
        [['جلاي','اطباق','صحون'],'dishwasher'],[['سشوار','مجفف شعر'],'hairdryer'],[['شواي','توست'],'grill'],
        [['ابريق','غلاي'],'kettle'],[['عصار'],'juicer'],[['مقلا','قلاي','هوائي'],'airfryer'],
        [['قهو','اسبريسو'],'coffeemaker'],[['خلاط'],'blender'],[['محضر','طعام'],'foodprocessor'],
        [['عجان'],'standmixer'],[['مطحن','مطاحن','بهار'],'grinder'],[['شاش','تلفز','تلفاز'],'tv'],
        [['ضغط','طنجر','طناجر'],'pressurecooker'],[['حوضين','حوض'],'twintub'],[['غسال'],'washers'],
        [['غطس','بلت'],'builtinoven'],[['عيون','طباخ'],'gasstove'],[['فرن','افران'],'oven'],
        [['كولر','مبرد'],'dispenser'],[['فلتر','فلاتر'],'waterfilter'],[['مايكرو','ميكرو'],'microwave'],
        [['مكنس','شاطه'],'vacuum'],[['قيزار غاز','سخان غاز'],'gasgeyser'],[['قيزار','سخان'],'electricgeyser'],
        [['قارص','حشرات','صائد'],'bugzapper'],[['لمب','اضاء'],'bulb'],[['فيش','افياش','مقبس','مفتاح'],'socket'],
        [['سلك','اسلاك','تمديد','كابل'],'wiring'],[['شاحن','شواحن'],'charger'],[['رسيفر','ريسيفر','ستلايت'],'receiver'],
        [['بييل','ابيال','كشاف'],'flashlight'],[['بطاري'],'battery'],[['ريموت'],'remote'],
        [['حلاق','تنعيم'],'shaver'],[['مروح'],'fans'],[['مكيف','سبليت'],'ac'],
        [['ثلاج','فريزر','مجمد'],'fridges'],[['كواي','مكوا'],'iron'],[['صوب','مدف'],'heater'],[['سماع','مكبر'],'speaker']
      ];
      for (const [keywords, key] of rules) { if (keywords.some(k => val.includes(k))) return key; }
      return 'oven';
    }

    function filterAdminProducts(activeProducts, { searchQuery, categoryId }) {
      let list = activeProducts;
      if (categoryId) list = list.filter(p => p.categoryId === categoryId);
      const normQ = SchemaModule.normalizeArabicSearch(searchQuery || '');
      if (normQ) {
        list = list.filter(p =>
          SchemaModule.normalizeArabicSearch(p.name).includes(normQ) ||
          SchemaModule.normalizeArabicSearch(p.brand).includes(normQ) ||
          SchemaModule.normalizeArabicSearch(p.shortSpecs).includes(normQ)
        );
      }
      return list;
    }

    
    const ICON_FALLBACK_FAMILY = {
      gasheater: 'heater',
      carpetwasher: 'vacuum',
      dryer: 'washers',
      steamer: 'iron',
      straightener: 'hairdryer',
      filterparts: 'waterfilter',
      powerstrip: 'socket',
      ledsolar: 'bulb'
    };

    function detectProductCategory(rawProductName, activeCategories) {
      const normName = SchemaModule.normalizeArabicSearch(rawProductName || '');
      if (normName.length < 2 || !Array.isArray(activeCategories) || activeCategories.length === 0) return null;

      // 1) Direct match against user's actual category names (best for custom categories like قطع غيار صوبات)
      let bestDirect = null;
      let bestScore = 0;
      for (const cat of activeCategories) {
        const normCat = SchemaModule.normalizeArabicSearch(cat.name);
        if (!normCat) continue;
        if (normName.includes(normCat) && normCat.length > bestScore) {
          bestDirect = cat;
          bestScore = normCat.length;
        }
      }
      if (bestDirect) return { categoryId: bestDirect.id, categoryName: bestDirect.name };

      // 2) Match via 57-icon Arabic keyword engine (ignore generic default 'oven' unless explicitly typed)
      const detectedIcon = detectCategoryIconKey(normName);
      if (detectedIcon === 'oven' && !normName.includes('فرن') && !normName.includes('افران')) return null;

      const exactCat = activeCategories.find(c => c.iconKey === detectedIcon);
      if (exactCat) return { categoryId: exactCat.id, categoryName: exactCat.name };

      const fallbackIcon = ICON_FALLBACK_FAMILY[detectedIcon];
      if (fallbackIcon) {
        const fbCat = activeCategories.find(c => c.iconKey === fallbackIcon);
        if (fbCat) return { categoryId: fbCat.id, categoryName: fbCat.name };
      }
      return null;
    }

    
    function filterOrders(ordersList, searchQuery) {
      const normQ = SchemaModule.normalizeArabicSearch(searchQuery || '');
      if (!normQ) return ordersList;
      return ordersList.filter(o => {
        if (SchemaModule.normalizeArabicSearch(o.customerName).includes(normQ)) return true;
        if (SchemaModule.normalizeArabicSearch(o.customerPhone).includes(normQ)) return true;
        if (SchemaModule.normalizeArabicSearch(o.customerAddress).includes(normQ)) return true;
        if (SchemaModule.normalizeArabicSearch(o.orderCode).includes(normQ)) return true;
        if (Array.isArray(o.items) && o.items.some(it => SchemaModule.normalizeArabicSearch(it.productNameSnapshot).includes(normQ))) return true;
        return false;
      });
    }

    
    function normalizeCategoryKey(name) {
      let s = SchemaModule.normalizeArabicSearch(name || '');
      if (s.startsWith('ال') && s.length > 3) s = s.slice(2);
      return s;
    }

    function findMatchingCategory(rawName, activeCategories, excludeId = null) {
      const key = normalizeCategoryKey(rawName);
      if (!key) return null;
      return activeCategories.find(c => c.id !== excludeId && normalizeCategoryKey(c.name) === key) || null;
    }

    function findDuplicateCategoryIds(activeCategories) {
      const groups = new Map();
      for (const c of activeCategories) {
        const k = normalizeCategoryKey(c.name);
        if (!k) continue;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(c.id);
      }
      const dupIds = new Set();
      for (const ids of groups.values()) {
        if (ids.length > 1) ids.forEach(id => dupIds.add(id));
      }
      return dupIds;
    }

    
    function reorderCategoryIds(activeCats, fromId, toId) {
      const ids = activeCats.map(c => c.id);
      const fromIdx = ids.indexOf(fromId);
      const toIdx = ids.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return ids;
      const next = [...ids];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    }

    function moveCategoryIdByStep(activeCats, catId, step) {
      const ids = activeCats.map(c => c.id);
      const idx = ids.indexOf(catId);
      if (idx === -1) return ids;
      const next = [...ids];
      if (step === 'top') {
        if (idx === 0) return ids;
        const [moved] = next.splice(idx, 1);
        next.unshift(moved);
        return next;
      }
      if (step === 'prev' && idx > 0) {
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        return next;
      }
      if (step === 'next' && idx < next.length - 1) {
        [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
        return next;
      }
      return ids;
    }

    function parseQuickProductText(rawText, activeCategories) {
      const cleanedRaw = String(rawText || '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
        .trim();
      if (!cleanedRaw) return { ok: false, error: 'النص فارغ — انسخ بيانات الجهاز أولاً ثم جرّب مرة أخرى.' };

      const ENERGY_OPTIONS = ['A+++ Inverter', 'A++ Inverter', 'A+ Inverter', 'A++', 'A+', 'A'];
      const normalizeEnergy = (val) => {
        const s = String(val || '').trim();
        if (!s) return '';
        const norm = SchemaModule.normalizeDigits(s)
          .replace(/[\(\)\[\]—–\-_]+/g, ' ')
          .replace(/انفيرتر|إنفرتر|انفرتر|إنفيرتر/gi, 'inverter')
          .replace(/\s+/g, ' ')
          .trim();
        if (/بدون|لا يوجد|لايوجد|none|null/i.test(norm)) return '';
        const hasInv = /inverter/i.test(norm);
        if (/a\+\+\+/i.test(norm)) return 'A+++ Inverter';
        if (/a\+\+/i.test(norm)) return hasInv ? 'A++ Inverter' : 'A++';
        if (/a\+/i.test(norm)) return hasInv ? 'A+ Inverter' : 'A+';
        if (/\ba\b/i.test(norm)) return 'A';
        return ENERGY_OPTIONS.find(opt => opt.toLowerCase() === norm.toLowerCase()) || '';
      };

      const extractPrice = (val) => {
        const s = String(val || '').trim();
        if (!s) return '';
        const ascii = s.replace(/[٠-٩]/g, ch => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(ch)]).replace(/٫/g, '.');
        const stripped = ascii.replace(/(?:د\.?\s*[أا]|دينار(?:\s+أردني|\s+اردني)?|jod|jd)/gi, ' ').trim();
        const numMatch = stripped.match(/\d{1,3}(?:,\d{3})+(?:\.\d{1,3})?|\d+(?:[.,،]\d{1,3})?/);
        if (!numMatch) return '';
        let token = numMatch[0];
        if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(token)) token = token.replace(/,/g, '');
        else token = token.replace(/[,،]/g, '.');
        const fils = SchemaModule.jodToFils(token);
        if (!Number.isFinite(fils) || fils < 0) return '';
        return SchemaModule.filsToJodString(fils);
      };

      const normalizeStock = (val) => {
        const n = SchemaModule.normalizeArabicSearch(val || '');
        if (!n) return '';
        if (n.includes('غير متوفر') || n.includes('نفد') || n.includes('نفذ') || n === 'out' || n.includes('out of stock')) return 'out';
        if (n.includes('متوفر') || n === 'available' || n.includes('in stock')) return 'available';
        return '';
      };

      const cleanLineValue = (val) => String(val || '')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/^\s*\*{1,2}|\*{1,2}\s*$/g, '')
        .replace(/^["'«»“”`]+|["'«»“”`]+$/g, '')
        .trim();

      const cleanSpecBullet = (line) => String(line || '')
        .replace(/^\s*(?:[-–—•●▪▫▸►*✓✔✅🔹🔸]|(?:\d{1,2}[.)]))\s+/u, '')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .trim();

      const resolveCategory = (rawCat, productName) => {
        const cats = Array.isArray(activeCategories) ? activeCategories : [];
        if (rawCat) {
          const byId = cats.find(c => c.id === rawCat);
          if (byId) return { categoryId: byId.id, categoryName: byId.name, explicit: true };
          const exact = findMatchingCategory(rawCat, cats);
          if (exact) return { categoryId: exact.id, categoryName: exact.name, explicit: true };
          const detectedFromCat = detectProductCategory(rawCat, cats);
          if (detectedFromCat) return { ...detectedFromCat, explicit: true };
        }
        if (productName) {
          const detected = detectProductCategory(productName, cats);
          if (detected) return { ...detected, explicit: false };
        }
        return null;
      };

      const buildResult = (rawFields) => {
        const data = {};
        const name = cleanLineValue(rawFields.name || '');
        if (name) data.name = name;
        const brand = cleanLineValue(rawFields.brand || '');
        if (brand) data.brand = brand;
        const shortSpecs = cleanLineValue(rawFields.shortSpecs || '');
        if (shortSpecs) data.shortSpecs = shortSpecs;
        const fullSpecs = String(rawFields.fullSpecs || '')
          .split('\n')
          .map(l => cleanSpecBullet(l))
          .filter(Boolean)
          .join('\n');
        if (fullSpecs) data.fullSpecs = fullSpecs;
        const price = extractPrice(rawFields.price);
        if (price !== '') data.price = price;
        const oldPrice = extractPrice(rawFields.oldPrice);
        if (oldPrice !== '' && oldPrice !== '0') data.oldPrice = oldPrice;
        const energyLabel = normalizeEnergy(rawFields.energyLabel);
        if (energyLabel) data.energyLabel = energyLabel;
        const stockStatus = normalizeStock(rawFields.stockStatus);
        if (stockStatus) data.stockStatus = stockStatus;
        const offerLabel = cleanLineValue(rawFields.offerLabel || '').slice(0, 60);
        if (offerLabel && !/^(?:بدون|لا يوجد|لايوجد|none|null|-|—)$/i.test(offerLabel)) data.offerLabel = offerLabel;
        const catMatch = resolveCategory(cleanLineValue(rawFields.category || ''), data.name || '');
        if (catMatch) {
          data.categoryId = catMatch.categoryId;
          data.categoryName = catMatch.categoryName;
          data.categoryExplicit = catMatch.explicit;
        }
        const filledFields = Object.keys(data).filter(k => !['categoryId', 'categoryName', 'categoryExplicit'].includes(k));
        if (filledFields.length === 0) {
          return { ok: false, error: 'لم يتم التعرف على بيانات جهاز في النص المنسوخ — تأكد من نسخ عناوين الجهاز (اسم الجهاز، الماركة، المواصفات).' };
        }
        return { ok: true, data, filledFields };
      };

      // 1) JSON format (raw or inside markdown code fence)
      const jsonCandidate = cleanedRaw
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      if (jsonCandidate.startsWith('{') && jsonCandidate.endsWith('}')) {
        try {
          const obj = SchemaModule.safeJsonParse(jsonCandidate);
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            const normMap = new Map(Object.entries(obj).map(([k, v]) => [SchemaModule.normalizeArabicSearch(k), v]));
            const pick = (...keys) => {
              for (const k of keys) {
                if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') return obj[k];
              }
              for (const k of keys) {
                const v = normMap.get(SchemaModule.normalizeArabicSearch(k));
                if (v !== undefined && v !== null && String(v).trim() !== '') return v;
              }
              return '';
            };
            const rawFull = pick('fullSpecs', 'full_specs', 'المواصفات الكاملة', 'المواصفات الكاملة (كل نقطة بسطر)');
            return buildResult({
              name: pick('name', 'productName', 'title', 'اسم الجهاز', 'الاسم', 'اسم المنتج'),
              brand: pick('brand', 'company', 'الماركة', 'الماركة / الشركة', 'الشركة'),
              category: pick('categoryId', 'category', 'القسم', 'التصنيف'),
              stockStatus: pick('stockStatus', 'stock', 'التوفر', 'حالة التوفر', 'حالة التوفر بالمحل'),
              energyLabel: pick('energyLabel', 'energy', 'شارة كفاءة الطاقة', 'كفاءة الطاقة', 'شارة الطاقة'),
              oldPrice: pick('oldPrice', 'old_price', 'السعر الأصلي', 'السعر الأصلي (قبل الخصم)', 'السعر قبل الخصم'),
              price: pick('price', 'finalPrice', 'السعر', 'السعر النهائي', 'السعر النهائي (د.أ)'),
              offerLabel: pick('offerLabel', 'offer', 'مدة العرض', 'نص مدة العرض'),
              shortSpecs: pick('shortSpecs', 'short_specs', 'المواصفات المختصرة', 'المواصفات المختصرة (على الكرت)'),
              fullSpecs: Array.isArray(rawFull) ? rawFull.join('\n') : rawFull
            });
          }
        } catch (_) { /* Fall through to labelled text parser */ }
      }

      // 2) Labelled text parser (supports both current multi-block Gemini chat and unified single-block format)
      const LABEL_MAP = new Map([
        ['اسم الجهاز', 'name'], ['اسم المنتج', 'name'], ['الاسم', 'name'], ['name', 'name'], ['product name', 'name'],
        ['الماركه / الشركه', 'brand'], ['الماركه/الشركه', 'brand'], ['الماركه', 'brand'], ['الشركه', 'brand'], ['الشركه المصنعه', 'brand'], ['ماركه', 'brand'], ['العلامه التجاريه', 'brand'], ['brand', 'brand'],
        ['القسم', 'category'], ['التصنيف', 'category'], ['الفئه', 'category'], ['قسم', 'category'], ['category', 'category'],
        ['حاله التوفر بالمحل', 'stockStatus'], ['حاله التوفر', 'stockStatus'], ['التوفر', 'stockStatus'], ['stock', 'stockStatus'],
        ['شاره كفاءه الطاقه', 'energyLabel'], ['كفاءه الطاقه', 'energyLabel'], ['شاره الطاقه', 'energyLabel'], ['energy label', 'energyLabel'], ['energy', 'energyLabel'],
        ['السعر الاصلي', 'oldPrice'], ['السعر قبل الخصم', 'oldPrice'], ['قبل الخصم', 'oldPrice'], ['السعر القديم', 'oldPrice'], ['السعر السابق', 'oldPrice'], ['old price', 'oldPrice'], ['oldprice', 'oldPrice'],
        ['السعر النهائي', 'price'], ['السعر بعد الخصم', 'price'], ['السعر الحالي', 'price'], ['السعر', 'price'], ['price', 'price'],
        ['نص مده العرض', 'offerLabel'], ['مده العرض', 'offerLabel'], ['شاره العرض', 'offerLabel'], ['offer label', 'offerLabel'], ['offer', 'offerLabel'],
        ['المواصفات المختصره', 'shortSpecs'], ['مواصفات مختصره', 'shortSpecs'], ['مختصر المواصفات', 'shortSpecs'], ['الوصف المختصر', 'shortSpecs'], ['short specs', 'shortSpecs'], ['shortspecs', 'shortSpecs'],
        ['المواصفات الكامله', 'fullSpecs'], ['مواصفات كامله', 'fullSpecs'], ['المواصفات التفصيليه', 'fullSpecs'], ['المواصفات', 'fullSpecs'], ['full specs', 'fullSpecs'], ['fullspecs', 'fullSpecs']
      ]);

      const matchLabel = (rawLabel) => {
        const stripped = String(rawLabel || '')
          .replace(/^[\s#*_\-•▪▸►>📌🏷️✅⚡📦🔥💡✨\d.)]+/u, '')
          .replace(/[\s*_:`：]+$/g, '')
          .trim();
        if (!stripped || stripped.length > 70) return null;
        const exactNorm = SchemaModule.normalizeArabicSearch(stripped);
        if (LABEL_MAP.has(exactNorm)) return LABEL_MAP.get(exactNorm);
        const noParens = SchemaModule.normalizeArabicSearch(stripped.replace(/\([^)]*\)/g, ' '));
        if (LABEL_MAP.has(noParens)) return LABEL_MAP.get(noParens);
        return null;
      };

      const isNoiseLine = (line) => {
        const t = line.trim();
        if (!t) return true;
        if (/^`{3,}\s*[a-zA-Z0-9_-]*\s*$/.test(t)) return true;
        const low = t.toLowerCase();
        return ['text', 'txt', 'plaintext', 'plain text', 'copy', 'copy code', 'نسخ', 'نسخ الرمز', 'نسخ النص'].includes(low);
      };

      const isDividerLine = (line) => /^[-=_*—–]{3,}$/.test(line.trim());

      const buffers = {
        name: [], brand: [], category: [], stockStatus: [],
        energyLabel: [], oldPrice: [], price: [], offerLabel: [],
        shortSpecs: [], fullSpecs: []
      };
      let currentField = null;

      const lines = cleanedRaw.split('\n');
      for (const rawLine of lines) {
        if (isDividerLine(rawLine)) {
          if (currentField === 'fullSpecs' && buffers.fullSpecs.length > 0) currentField = null;
          continue;
        }
        if (isNoiseLine(rawLine)) continue;

        const trimmed = rawLine.trim();
        let matchedField = null;
        let inlineVal = '';
        const colonIdx = trimmed.search(/[:：]/);
        if (colonIdx > 0) {
          const leftPart = trimmed.slice(0, colonIdx);
          const maybeField = matchLabel(leftPart);
          if (maybeField) {
            matchedField = maybeField;
            inlineVal = trimmed.slice(colonIdx + 1).replace(/^\s*\*{1,2}\s*/, '').trim();
          }
        }

        if (!matchedField) {
          const maybeHeader = matchLabel(trimmed);
          if (maybeHeader) matchedField = maybeHeader;
        }

        if (matchedField) {
          if (matchedField === 'name' && buffers.name.length > 0) break;
          currentField = matchedField;
          if (inlineVal) buffers[currentField].push(inlineVal);
          continue;
        }

        if (currentField) {
          buffers[currentField].push(trimmed);
        }
      }

      return buildResult({
        name: buffers.name.join(' '),
        brand: buffers.brand.join(' '),
        category: buffers.category.join(' '),
        stockStatus: buffers.stockStatus.join(' '),
        energyLabel: buffers.energyLabel.join(' '),
        oldPrice: buffers.oldPrice.join(' '),
        price: buffers.price.join(' '),
        offerLabel: buffers.offerLabel.join(' '),
        shortSpecs: buffers.shortSpecs.join(' '),
        fullSpecs: buffers.fullSpecs.join('\n')
      });
    }

    return { calculateDiscountPercent, computeCartSummary, filterAndSortProducts, filterAdminProducts, filterOrders, detectProductCategory, findMatchingCategory, findDuplicateCategoryIds, reorderCategoryIds, moveCategoryIdByStep, validateProductInput, validateCategoryInput, validateBannerInput, buildWhatsAppOrderMessage, detectCategoryIconKey, parseQuickProductText };
  })();

  const Store = (() => {
    const storeState = {
      domain: { settings: SchemaModule.createDefaults().settings, banners: [], categories: [], products: [], orders: [] },
      local: { cart: [], isDarkMode: false },
      ui: { currentCatId: null, searchQuery: '', sortBy: 'newest', visibleProductsCount: SchemaModule.PAGE_SIZE, syncStatus: 'idle', syncLabel: 'متصل' }
    };

    const listeners = new Map();
    const inFlightLocks = new Set();
    let undoSlot = null;
    let memoFilterCache = { ref: null, catId: null, q: null, sort: null, result: [] };

    const cloneSlice = (val) => (typeof structuredClone === 'function' ? structuredClone(val) : JSON.parse(JSON.stringify(val)));
    function subscribe(topic, fn) {
      if (!listeners.has(topic)) listeners.set(topic, new Set());
      listeners.get(topic).add(fn);
      return () => listeners.get(topic).delete(fn);
    }
    function emit(topic, payload) {
      const set = listeners.get(topic);
      if (set) set.forEach(fn => { try { fn(payload); } catch (e) { SecurityModule.logEvent('pubsub', e.message); } });
    }

    const selectors = {
      getSettings: () => storeState.domain.settings,
      getRawDomain: () => storeState.domain,
      getUI: () => storeState.ui,
      isDarkMode: () => storeState.local.isDarkMode,
      getActiveCategories: () => storeState.domain.categories.filter(c => !c.deletedAt).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      getActiveProducts: () => storeState.domain.products.filter(p => !p.deletedAt),
      getActiveBanners: () => storeState.domain.banners.filter(b => !b.deletedAt).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      getActiveOrders: () => storeState.domain.orders.filter(o => !o.deletedAt).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
      getArchivedOrders: () => storeState.domain.orders.filter(o => Boolean(o.deletedAt)).sort((a, b) => new Date(b.deletedAt) - new Date(a.deletedAt)),
      getFilteredProducts: () => {
        const { currentCatId, searchQuery, sortBy } = storeState.ui;
        if (memoFilterCache.ref === storeState.domain.products && memoFilterCache.catId === currentCatId && memoFilterCache.q === searchQuery && memoFilterCache.sort === sortBy) return memoFilterCache.result;
        const result = DomainLogic.filterAndSortProducts(selectors.getActiveProducts(), { categoryId: currentCatId, searchQuery, sortBy });
        memoFilterCache = { ref: storeState.domain.products, catId: currentCatId, q: searchQuery, sort: sortBy, result };
        return result;
      },
      getCartSummary: () => DomainLogic.computeCartSummary(storeState.local.cart, selectors.getActiveProducts()),
      getProductCountByCategory: (catId) => storeState.domain.products.filter(p => !p.deletedAt && p.categoryId === catId).length
    };

    async function runOptimistic(lockKey, sliceKey, repoKey, mutateFn, successToast, undoLabel = null) {
      if (inFlightLocks.has(lockKey)) return { ok: false, reason: 'locked' };
      inFlightLocks.add(lockKey);
      const prevSnapshot = cloneSlice(storeState.domain[sliceKey]);
      try {
        const nextValue = mutateFn(cloneSlice(storeState.domain[sliceKey]));
        storeState.domain[sliceKey] = nextValue;
        emit('domain:changed', { slice: sliceKey });
        emit('cart:changed');
        if (undoLabel) { undoSlot = { sliceKey, repoKey, previousSnapshot: prevSnapshot, label: undoLabel }; emit('toast:show', { message: successToast, canUndo: true }); }
        else if (successToast) { undoSlot = null; emit('toast:show', { message: successToast, canUndo: false }); }
        const res = await RepositoryModule.saveCollection(repoKey, nextValue);
        if (!res.localOk) {
          storeState.domain[sliceKey] = prevSnapshot;
          undoSlot = null;
          emit('domain:changed', { slice: sliceKey });
          emit('toast:show', { message: 'تعذر حفظ التعديل محلياً — تم التراجع تلقائياً', isError: true });
          return { ok: false, cloudOk: false };
        }
        return { ok: true, cloudOk: Boolean(res.cloudOk) };
      } finally { inFlightLocks.delete(lockKey); }
    }

    const actions = {
      async bootstrap() {
        await RepositoryModule.refreshSession();
        const defaults = SchemaModule.createDefaults();
        const isSeeded = RepositoryModule.getLocalPref(RepositoryModule.LOCAL_PREF_KEYS.SEEDED, false);
        const loaded = await RepositoryModule.getBootstrapCollections(RepositoryModule.isAdminAuthenticated());
        storeState.domain.settings = loaded.settings || defaults.settings;
        storeState.domain.banners = loaded.banners || (isSeeded ? [] : defaults.banners);
        storeState.domain.categories = (loaded.categories && loaded.categories.length > 0) ? loaded.categories : (isSeeded ? [] : defaults.categories);
        storeState.domain.products = loaded.products || (isSeeded ? [] : defaults.products);
        storeState.domain.orders = loaded.orders || [];
        if (!isSeeded) {
          RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.SEEDED, true);
        }
        const savedCart = RepositoryModule.getLocalPref(RepositoryModule.LOCAL_PREF_KEYS.CART, []);
        storeState.local.cart = Array.isArray(savedCart) ? savedCart : [];
        storeState.local.isDarkMode = RepositoryModule.getLocalPref(RepositoryModule.LOCAL_PREF_KEYS.THEME, 'light') === 'dark';
        emit('domain:changed', { slice: 'all' });
        emit('cart:changed');
        emit('ui:changed');
      },
      async syncWithCloud(opts = {}) {
        if (inFlightLocks.has('sync')) return false;
        inFlightLocks.add('sync');
        try {
          const res = await RepositoryModule.syncAll((status, label) => {
            storeState.ui.syncStatus = status; storeState.ui.syncLabel = label;
            emit('sync:changed', { status, label });
          }, opts);
          if (res.synced && res.snapshots) {
            const SLICE_TO_KEY = {
              settings: 'liwaa_settings',
              banners: 'liwaa_banners',
              categories: 'liwaa_categories',
              products: 'liwaa_products',
              orders: 'liwaa_orders'
            };
            const changed = [];
            Object.keys(SLICE_TO_KEY).forEach((slice) => {
              if (!Object.prototype.hasOwnProperty.call(res.snapshots, slice)) return;
              const nextVal = res.snapshots[slice];
              if (nextVal === null || nextVal === undefined) return;
              const currVal = storeState.domain[slice];
              const isDifferent = !RepositoryModule.areCollectionsEqual(SLICE_TO_KEY[slice], currVal, nextVal);
              if (isDifferent) {
                storeState.domain[slice] = nextVal;
                changed.push(slice);
              }
            });
            if (changed.length === 1) {
              emit('domain:changed', { slice: changed[0] });
            } else if (changed.length > 1) {
              emit('domain:changed', { slice: 'all', slices: changed });
            }
            if (changed.includes('products')) emit('cart:changed');
          }
          return res.synced;
        } finally { inFlightLocks.delete('sync'); }
      },
      setSyncOffline() { storeState.ui.syncStatus = 'offline'; storeState.ui.syncLabel = 'غير متصل'; emit('sync:changed', { status: 'offline', label: 'غير متصل' }); },
      toggleDarkMode() {
        storeState.local.isDarkMode = !storeState.local.isDarkMode;
        RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.THEME, storeState.local.isDarkMode ? 'dark' : 'light');
        emit('ui:changed');
      },
      setCategoryView(catId, pushHistory = true) {
        if (catId && pushHistory && storeState.ui.currentCatId !== catId) { try { history.pushState({ view: 'category', catId }, ''); } catch (_) {} }
        storeState.ui.currentCatId = catId; storeState.ui.searchQuery = ''; storeState.ui.visibleProductsCount = SchemaModule.PAGE_SIZE;
        emit('ui:changed');
      },
      setSearchQuery(query) { storeState.ui.searchQuery = String(query || '').trim(); storeState.ui.visibleProductsCount = SchemaModule.PAGE_SIZE; emit('ui:changed'); },
      setSortBy(sortBy) { storeState.ui.sortBy = sortBy; emit('ui:changed'); },
      loadMoreProducts() { storeState.ui.visibleProductsCount += SchemaModule.PAGE_SIZE; emit('ui:changed'); },
      addToCart(productId) {
        const p = selectors.getActiveProducts().find(item => item.id === productId);
        if (!p || p.stockStatus === 'out') return false;
        const next = cloneSlice(storeState.local.cart);
        const existing = next.find(i => i.productId === productId);
        if (existing) existing.quantity += 1; else next.push({ productId, quantity: 1 });
        storeState.local.cart = next;
        RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.CART, next);
        emit('cart:changed');
        emit('toast:show', { message: 'تمت إضافة الجهاز إلى السلة', canUndo: false });
        return true;
      },
      changeCartQty(productId, delta) {
        const next = cloneSlice(storeState.local.cart);
        const idx = next.findIndex(i => i.productId === productId);
        if (idx === -1) return;
        next[idx].quantity += delta;
        if (next[idx].quantity <= 0) next.splice(idx, 1);
        storeState.local.cart = next;
        RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.CART, next);
        emit('cart:changed');
      },
      pruneCart() {
        const activeIds = new Set(selectors.getActiveProducts().map(p => p.id));
        const pruned = storeState.local.cart.filter(ci => activeIds.has(ci.productId));
        if (pruned.length !== storeState.local.cart.length) {
          storeState.local.cart = pruned;
          RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.CART, pruned);
          emit('cart:changed');
        }
      },
      async submitWhatsAppOrder({ customerName, customerAddress, customerPhone }) {
        if (inFlightLocks.has('submitOrder')) return { ok: false, reason: 'locked' };
        const summary = selectors.getCartSummary();
        if (summary.validLines.length === 0) { emit('toast:show', { message: 'لا توجد أجهزة متوفرة في السلة للإرسال', isError: true }); return { ok: false }; }
        inFlightLocks.add('submitOrder');
        try {
          const ts = SchemaModule.nowISO();
          const orderObj = {
            id: SchemaModule.generateId('ord'), orderCode: SchemaModule.generateOrderCode(),
            customerName: String(customerName || '').trim() || 'غير محدد',
            customerAddress: String(customerAddress || '').trim() || 'غير محدد',
            customerPhone: SchemaModule.normalizeDigits(customerPhone || '') || 'غير محدد',
            status: 'new', totalFils: summary.totalFils,
            items: summary.validLines.map(l => ({ productId: l.productId, productNameSnapshot: l.product.name, brandSnapshot: l.product.brand, unitPriceFilsSnapshot: l.unitPriceFils, quantity: l.quantity, lineTotalFils: l.lineTotalFils })),
            createdAt: ts, updatedAt: ts, deletedAt: null
          };
          // Public INSERT into protected store_orders table (works for anon customers under RLS!)
          RepositoryModule.insertPublicOrder(orderObj);
          if (RepositoryModule.isAdminAuthenticated()) {
            storeState.domain.orders = [orderObj, ...storeState.domain.orders];
            emit('domain:changed', { slice: 'orders' });
          }
          storeState.local.cart = [];
          RepositoryModule.setLocalPref(RepositoryModule.LOCAL_PREF_KEYS.CART, []);
          emit('cart:changed');
          const waUrl = SecurityModule.sanitizeUrl(`https://wa.me/${storeState.domain.settings.waNumber}?text=${encodeURIComponent(DomainLogic.buildWhatsAppOrderMessage(orderObj, storeState.domain.settings.storeName))}`);
          return { ok: true, order: orderObj, waUrl };
        } finally { setTimeout(() => inFlightLocks.delete('submitOrder'), 1000); }
      },
      async saveProduct(input, editingProductId = null) {
        const check = DomainLogic.validateProductInput(input);
        if (!check.ok) return { ok: false, field: check.field, error: check.error };
        const prevProd = editingProductId ? storeState.domain.products.find(p => p && p.id === editingProductId) : null;
        const prevImageUrl = prevProd ? prevProd.imageUrl : null;
        const ts = SchemaModule.nowISO();
        const res = await runOptimistic('saveProduct', 'products', 'liwaa_products',
          (list) => editingProductId
            ? list.map(p => p.id === editingProductId ? { ...p, ...check.data, updatedAt: ts } : p)
            : [{ id: SchemaModule.generateId('prod'), ...check.data, createdAt: ts, updatedAt: ts, deletedAt: null }, ...list],
          editingProductId ? 'تم تعديل الجهاز بنجاح' : 'تمت إضافة الجهاز بنجاح');
        if (res.ok && res.cloudOk && editingProductId && prevImageUrl && prevImageUrl !== check.data.imageUrl) {
          const stillUsed = storeState.domain.products.some(p => p && p.imageUrl === prevImageUrl);
          if (!stillUsed) {
            RepositoryModule.deleteProductImageByUrl(prevImageUrl);
          }
        }
        return res;
      },
      async archiveProduct(productId) {
        const ts = SchemaModule.nowISO();
        return runOptimistic(`archiveProd_${productId}`, 'products', 'liwaa_products',
          (list) => list.map(p => p.id === productId ? { ...p, deletedAt: ts, updatedAt: ts } : p),
          'تمت أرشفة الجهاز', 'أرشفة الجهاز');
      },
      async saveCategory(input, editingCategoryId = null) {
        const check = DomainLogic.validateCategoryInput(input);
        if (!check.ok) return { ok: false, error: check.error };
        const dup = DomainLogic.findMatchingCategory(check.data.name, selectors.getActiveCategories(), editingCategoryId);
        if (dup) return { ok: false, error: `يوجد قسم بنفس الاسم بالفعل: "${dup.name}"` };
        const ts = SchemaModule.nowISO();
        return runOptimistic('saveCategory', 'categories', 'liwaa_categories',
          (list) => editingCategoryId
            ? list.map(c => c.id === editingCategoryId ? { ...c, ...check.data, updatedAt: ts } : c)
            : [...list, { id: SchemaModule.generateId('cat'), ...check.data, sortOrder: list.length, createdAt: ts, updatedAt: ts, deletedAt: null }],
          editingCategoryId ? 'تم تعديل القسم بنجاح' : 'تمت إضافة القسم بنجاح');
      },
      async reorderCategories(orderedActiveIds) {
        if (!Array.isArray(orderedActiveIds) || orderedActiveIds.length === 0) return { ok: false };
        const orderMap = new Map(orderedActiveIds.map((id, idx) => [id, idx]));
        const ts = SchemaModule.nowISO();
        return runOptimistic(
          'reorderCategories', 'categories', 'liwaa_categories',
          (list) => list.map(c => orderMap.has(c.id) ? { ...c, sortOrder: orderMap.get(c.id), updatedAt: ts } : c),
          'تم تحديث ترتيب الأقسام وحفظه للمتجر'
        );
      },
      async archiveCategory(catId) {
        const count = selectors.getProductCountByCategory(catId);
        if (count > 0) return { ok: false, error: `لا يمكن حذف هذا القسم لأنه يحتوي على ${count} جهاز نشط.` };
        const ts = SchemaModule.nowISO();
        const res = await runOptimistic(`archiveCat_${catId}`, 'categories', 'liwaa_categories',
          (list) => list.map(c => c.id === catId ? { ...c, deletedAt: ts, updatedAt: ts } : c),
          'تمت أرشفة القسم', 'أرشفة القسم');
        if (res.ok && storeState.domain.banners.some(b => b.categoryId === catId)) {
          storeState.domain.banners = storeState.domain.banners.map(b => b.categoryId === catId ? { ...b, categoryId: null, updatedAt: ts } : b);
          await RepositoryModule.saveCollection('liwaa_banners', storeState.domain.banners);
          emit('domain:changed', { slice: 'banners' });
        }
        return res;
      },
      async addBanner(input) {
        const check = DomainLogic.validateBannerInput(input);
        if (!check.ok) return { ok: false, error: check.error };
        const ts = SchemaModule.nowISO();
        return runOptimistic('addBanner', 'banners', 'liwaa_banners',
          (list) => [...list, { id: SchemaModule.generateId('ban'), ...check.data, sortOrder: list.length, createdAt: ts, updatedAt: ts, deletedAt: null }],
          'تمت إضافة البنر بنجاح');
      },
      async updateBanner(bannerId, input) {
        const check = DomainLogic.validateBannerInput(input);
        if (!check.ok) return { ok: false, error: check.error };
        const ts = SchemaModule.nowISO();
        return runOptimistic(`updBan_${bannerId}`, 'banners', 'liwaa_banners',
          (list) => list.map(b => b.id === bannerId ? { ...b, ...check.data, updatedAt: ts } : b),
          'تم تحديث البنر بنجاح');
      },
      async archiveBanner(bannerId) {
        const ts = SchemaModule.nowISO();
        return runOptimistic(`archiveBan_${bannerId}`, 'banners', 'liwaa_banners',
          (list) => list.map(b => b.id === bannerId ? { ...b, deletedAt: ts, updatedAt: ts } : b),
          'تم حذف البنر', 'حذف البنر');
      },
      async updateOrderStatus(orderId, newStatus) {
        if (!SchemaModule.ORDER_STATUS_LABELS[newStatus]) return { ok: false };
        const ts = SchemaModule.nowISO();
        return runOptimistic(`ordStatus_${orderId}`, 'orders', 'liwaa_orders',
          (list) => list.map(o => o.id === orderId ? { ...o, status: newStatus, updatedAt: ts } : o),
          'تم تحديث حالة الطلب');
      },
      async archiveOrder(orderId) {
        const ts = SchemaModule.nowISO();
        return runOptimistic(`archiveOrd_${orderId}`, 'orders', 'liwaa_orders',
          (list) => list.map(o => o.id === orderId ? { ...o, deletedAt: ts, updatedAt: ts } : o),
          'تمت أرشفة الطلب', 'أرشفة الطلب');
      },
      async restoreOrder(orderId) {
        const ts = SchemaModule.nowISO();
        return runOptimistic(`restoreOrd_${orderId}`, 'orders', 'liwaa_orders',
          (list) => list.map(o => o.id === orderId ? { ...o, deletedAt: null, updatedAt: ts } : o),
          'تمت استعادة الطلب إلى القائمة النشطة');
      },
      async permanentlyDeleteOrder(orderId) {
        if (inFlightLocks.has(`hardDel_${orderId}`)) return { ok: false };
        inFlightLocks.add(`hardDel_${orderId}`);
        try {
          const cloudOk = await RepositoryModule.adminHardDeleteOrders([orderId]);
          if (!cloudOk && navigator.onLine) {
            emit('toast:show', { message: 'تعذر الحذف النهائي من السحابة — تأكد من تسجيل الدخول والاتصال', isError: true });
            return { ok: false };
          }
          storeState.domain.orders = storeState.domain.orders.filter(o => o.id !== orderId);
          await RepositoryModule.saveCollection('liwaa_orders', storeState.domain.orders);
          emit('domain:changed', { slice: 'orders' });
          emit('toast:show', { message: 'تم حذف الطلب نهائياً', canUndo: false });
          return { ok: true };
        } finally { inFlightLocks.delete(`hardDel_${orderId}`); }
      },
      async purgeAllArchivedOrders() {
        if (inFlightLocks.has('purgeArchived')) return { ok: false };
        const archivedIds = storeState.domain.orders.filter(o => Boolean(o.deletedAt)).map(o => o.id);
        if (archivedIds.length === 0) return { ok: false };
        inFlightLocks.add('purgeArchived');
        try {
          const cloudOk = await RepositoryModule.adminHardDeleteOrders(archivedIds);
          if (!cloudOk && navigator.onLine) {
            emit('toast:show', { message: 'تعذر حذف المؤرشف من السحابة — تأكد من تسجيل الدخول والاتصال', isError: true });
            return { ok: false };
          }
          const idSet = new Set(archivedIds);
          storeState.domain.orders = storeState.domain.orders.filter(o => !idSet.has(o.id));
          await RepositoryModule.saveCollection('liwaa_orders', storeState.domain.orders);
          emit('domain:changed', { slice: 'orders' });
          emit('toast:show', { message: `تم حذف ${archivedIds.length} طلب مؤرشف نهائياً`, canUndo: false });
          return { ok: true };
        } finally { inFlightLocks.delete('purgeArchived'); }
      },
      async archiveAllOrders() {
        const ts = SchemaModule.nowISO();
        return runOptimistic('archiveAllOrders', 'orders', 'liwaa_orders',
          (list) => list.map(o => !o.deletedAt ? { ...o, deletedAt: ts, updatedAt: ts } : o),
          'تمت أرشفة جميع الطلبات', 'أرشفة جميع الطلبات');
      },
      async updateSettings(patch, toastMsg) {
        const ts = SchemaModule.nowISO();
        return runOptimistic('updateSettings', 'settings', 'liwaa_settings',
          (curr) => ({
            ...curr, ...patch,
            waNumber: patch.waNumber ? SchemaModule.normalizeDigits(patch.waNumber).replace(/[^\d]/g, '') || curr.waNumber : curr.waNumber,
            phoneNumber: patch.phoneNumber ? SchemaModule.normalizeDigits(patch.phoneNumber).trim() || curr.phoneNumber : curr.phoneNumber,
            updatedAt: ts
          }),
          toastMsg || 'تم حفظ الإعدادات');
      },
      async importBackupMerge(incoming) {
        if (inFlightLocks.has('importBackup')) return false;
        inFlightLocks.add('importBackup');
        try {
          if (incoming.settings) { storeState.domain.settings = RepositoryModule.mergeRecords('liwaa_settings', storeState.domain.settings, incoming.settings); await RepositoryModule.saveCollection('liwaa_settings', storeState.domain.settings); }
          for (const [slice, key] of [['categories','liwaa_categories'],['products','liwaa_products'],['banners','liwaa_banners'],['orders','liwaa_orders']]) {
            if (incoming[slice] && incoming[slice].length) { storeState.domain[slice] = RepositoryModule.mergeRecords(key, storeState.domain[slice], incoming[slice]); await RepositoryModule.saveCollection(key, storeState.domain[slice]); }
          }
          emit('domain:changed', { slice: 'all' }); emit('cart:changed');
          emit('toast:show', { message: 'تم دمج النسخة الاحتياطية بنجاح', canUndo: false });
          return true;
        } finally { inFlightLocks.delete('importBackup'); }
      },
      async triggerUndo() {
        if (!undoSlot || inFlightLocks.has('undo')) return false;
        inFlightLocks.add('undo');
        const slot = undoSlot; undoSlot = null;
        try {
          storeState.domain[slot.sliceKey] = slot.previousSnapshot;
          emit('domain:changed', { slice: slot.sliceKey }); emit('cart:changed');
          await RepositoryModule.saveCollection(slot.repoKey, slot.previousSnapshot);
          emit('toast:show', { message: `تم التراجع عن: ${slot.label}`, canUndo: false });
          return true;
        } finally { inFlightLocks.delete('undo'); }
      },
      clearAdminOrdersFromMemory() {
        storeState.domain.orders = [];
        emit('domain:changed', { slice: 'orders' });
      },
      async migrateLegacyBase64Images(onProgress) {
        if (inFlightLocks.has('migrateImages')) return { ok: false, reason: 'locked', error: 'عملية الترحيل قيد التنفيذ حالياً' };
        if (!navigator.onLine) return { ok: false, error: 'يتطلب الترحيل اتصالاً بالإنترنت.' };
        if (!RepositoryModule.isAdminAuthenticated()) return { ok: false, error: 'يرجى تسجيل الدخول بحساب الإدارة أولاً.' };
        inFlightLocks.add('migrateImages');
        try {
          const nextProducts = cloneSlice(storeState.domain.products);
          const activeTargets = [];
          let cleanedArchived = 0;
          let savedChars = 0;
          const cleanupTs = SchemaModule.nowISO();

          for (let i = 0; i < nextProducts.length; i++) {
            const p = nextProducts[i];
            if (!p || !RepositoryModule.isDataImageUrl(p.imageUrl)) continue;
            if (p.deletedAt) {
              savedChars += p.imageUrl.length;
              p.imageUrl = null;
              p.updatedAt = cleanupTs;
              cleanedArchived++;
            } else {
              activeTargets.push(p);
            }
          }

          const total = activeTargets.length;
          if (total === 0 && cleanedArchived === 0) {
            return { ok: true, migrated: 0, cleanedArchived: 0, failed: 0, savedToCloud: true, remaining: 0, savedKB: 0 };
          }

          let migrated = 0;
          let failed = 0;
          for (let idx = 0; idx < total; idx++) {
            const prod = activeTargets[idx];
            if (onProgress) {
              onProgress({ done: idx, total, migrated, cleanedArchived, failed, currentName: prod.name || '' });
            }
            const up = await RepositoryModule.uploadDataUrlImage(prod.imageUrl);
            if (up.ok && up.url) {
              savedChars += Math.max(0, prod.imageUrl.length - up.url.length);
              prod.imageUrl = up.url;
              prod.updatedAt = SchemaModule.nowISO();
              migrated++;
            } else {
              failed++;
            }
            if (onProgress) {
              onProgress({ done: idx + 1, total, migrated, cleanedArchived, failed, currentName: prod.name || '' });
            }
          }

          let savedToCloud = true;
          if (migrated > 0 || cleanedArchived > 0) {
            storeState.domain.products = nextProducts;
            emit('domain:changed', { slice: 'products' });
            const saveRes = await RepositoryModule.saveCollection('liwaa_products', nextProducts);
            savedToCloud = Boolean(saveRes && saveRes.cloudOk);
          }

          const remaining = RepositoryModule.getBase64ImageStats(storeState.domain.products).totalCount;
          return {
            ok: failed === 0 && savedToCloud,
            migrated,
            cleanedArchived,
            failed,
            savedToCloud,
            remaining,
            savedKB: Math.round(savedChars / 1024)
          };
        } finally {
          inFlightLocks.delete('migrateImages');
        }
      }
    };

    return { subscribe, selectors, actions };
  })();

  global.LiwaaCore = { SecurityModule, SchemaModule, RepositoryModule, DomainLogic, Store };
})(window);
