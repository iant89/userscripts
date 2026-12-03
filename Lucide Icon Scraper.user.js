/*
 * Lucide Icon Scraper
 * Version: 1.0.0
 * Author: iant89
 * License: AGPL-3.0
 *
 * Scrapes https://lucide.dev/icons/ for every icon, downloads each icon's SVG
 * markup, builds an exportable dictionary, and persists a manifest of which
 * icon pages were parsed to browser storage. Runs as a userscript or by
 * pasting this file into the console on any lucide.dev page.
 */

// ==UserScript==
// @name         Lucide Icon Scraper
// @namespace    https://github.com/iant89/userscripts
// @version      1.0.0
// @description  Scrape every icon on lucide.dev/icons/, download its SVG, and build an exportable dictionary with a progress bar, status log, and a browser-storage manifest of parsed files.
// @author       iant89
// @license      AGPL-3.0
// @match        https://lucide.dev/icons/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const VERSION = '1.0.0';

    // ---------------------------------------------------------------- storage

    const KEYS = Object.freeze({
        settings: 'lucideIcons.settings',
        state: 'lucideIcons.state',
        manifest: 'lucideIcons.manifest',
        dictionary: 'lucideIcons.dictionary'
    });

    const hasGM = typeof GM_getValue === 'function' && typeof GM_setValue === 'function';

    function storageGet(key, fallback) {
        try {
            if (hasGM) {
                const raw = GM_getValue(key, undefined);
                if (raw === undefined || raw === null) return fallback;
                return raw;
            }
        } catch (_) { /* fall through to localStorage */ }
        try {
            const raw = localStorage.getItem(key);
            if (raw === null) return fallback;
            return JSON.parse(raw);
        } catch (_) {
            return fallback;
        }
    }

    function storageSet(key, value) {
        try {
            if (hasGM) {
                GM_setValue(key, value);
                return 'GM';
            }
        } catch (_) { /* fall through to localStorage */ }
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return 'localStorage';
        } catch (_) {
            return 'error';
        }
    }

    function storageRemove(key) {
        try {
            if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
        } catch (_) { /* ignore */ }
        try {
            localStorage.removeItem(key);
        } catch (_) { /* ignore */ }
    }

    // ---------------------------------------------------------------- settings / state

    const DEFAULT_SETTINGS = Object.freeze({
        concurrency: 6,
        persistDictionary: true,
        autoResume: true,
        retryFailures: true,
        fetchTimeoutMs: 15000
    });

    const settings = Object.assign({}, DEFAULT_SETTINGS, storageGet(KEYS.settings, {}));

    const dictionary = {}; // icon name -> full <svg> markup (the exportable dictionary)
    const manifest = {
        runId: null,
        source: 'https://lucide.dev/icons/',
        startedAt: null,
        updatedAt: null,
        finishedAt: null,
        status: 'idle',
        total: 0,
        icons: {} // name -> { status, url, bytes, paths, attempts, reason?, updatedAt }
    };

    const state = {
        runId: null,
        status: 'idle', // idle | running | paused | done | cancelled | error
        cancelled: false,
        paused: false,
        names: [],
        pending: [],
        startedAt: 0,
        elapsedMs: 0,
        dictLimitHit: false,
        doneResolvers: []
    };

    // ---------------------------------------------------------------- http

    function httpGet(url, timeoutMs) {
        const timeout = timeoutMs || settings.fetchTimeoutMs || 15000;
        if (typeof fetch === 'function') {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeout);
            return fetch(url, {
                cache: 'no-store',
                credentials: 'same-origin',
                signal: controller.signal
            }).then(response => {
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status} ${response.statusText || ''}`.trim());
                }
                return response.text();
            }).finally(() => clearTimeout(timer));
        }
        if (typeof GM_xmlhttpRequest === 'function') {
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'GET',
                    url,
                    timeout,
                    onload: response => {
                        if (response.status >= 200 && response.status < 300) {
                            resolve(response.responseText);
                        } else {
                            reject(new Error(`HTTP ${response.status}`));
                        }
                    },
                    onerror: () => reject(new Error('network error')),
                    ontimeout: () => reject(new Error('request timeout'))
                });
            });
        }
        return Promise.reject(new Error('no fetch or GM_xmlhttpRequest available'));
    }

    // ---------------------------------------------------------------- listing harvest

    const SLUG_RE = /^(?:https?:\/\/[^/]+)?\/icons\/([a-z0-9][a-z0-9-]*)\/?(?:[?#].*)?$/;

    function slugFromHref(href) {
        if (!href) return null;
        const match = SLUG_RE.exec(href.trim());
        if (!match) return null;
        const slug = match[1];
        return slug === 'categories' ? null : slug;
    }

    function collectNamesFromDoc(doc, sink) {
        for (const anchor of doc.querySelectorAll('a[href*="/icons/"]')) {
            const slug = slugFromHref(anchor.getAttribute('href'));
            if (slug) sink.add(slug);
        }
    }

    async function collectIconNames() {
        const names = new Set();
        // Prefer the live listing DOM when we are already on the icons page.
        if (location.pathname === '/icons/' || location.pathname === '/icons') {
            collectNamesFromDoc(document, names);
        }
        if (names.size < 5) {
            // Otherwise (or as a fallback) fetch the listing page and parse it.
            const html = await httpGet('/icons/');
            const doc = new DOMParser().parseFromString(html, 'text/html');
            collectNamesFromDoc(doc, names);
        }
        if (names.size === 0) {
            throw new Error('no icon links found on https://lucide.dev/icons/ — the page layout may have changed');
        }
        return [...names];
    }

    // ---------------------------------------------------------------- svg extraction

    const PATH_ELEMENTS = 'path, circle, rect, polyline, polygon, ellipse, line';

    function wrapSvg(inner) {
        return '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            + inner + '</svg>';
    }

    function extractIconSvg(doc) {
        // 1. Prefer an inline lucide SVG (24x24 viewBox) inside the main content.
        const candidates = Array.from(doc.querySelectorAll('svg[viewBox="0 0 24 24"]'));
        let best = null;
        for (const svg of candidates) {
            if (!svg.querySelector(PATH_ELEMENTS)) continue;
            if (!best && svg.closest('main, article, #VPContent, .vp-doc, [class*="content"], [class*="prose"]')) {
                best = svg;
            }
        }
        if (!best) {
            for (const svg of candidates) {
                if (svg.querySelector(PATH_ELEMENTS)) { best = svg; break; }
            }
        }
        if (best) {
            return best.outerHTML.replace(/\s+/g, ' ').trim();
        }
        // 2. Fallback: the "Edit in studio" link embeds the icon markup as base64.
        for (const anchor of doc.querySelectorAll('a[href*="studio.lucide.dev/edit"]')) {
            const href = anchor.getAttribute('href') || '';
            const match = /[?&]value=([^&]+)/.exec(href);
            if (!match) continue;
            try {
                const encoded = decodeURIComponent(match[1].replace(/\+/g, ' '));
                const markup = atob(encoded);
                if (/<(path|circle|rect|polyline|ellipse|line|polygon|g)\b/i.test(markup)) {
                    return wrapSvg(markup.replace(/\s+/g, ' ').trim());
                }
            } catch (_) { /* try next link */ }
        }
        throw new Error('no SVG found on icon page');
    }

    function extractPathData(svgMarkup) {
        const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
        const out = [];
        for (const el of doc.querySelectorAll('[d]')) {
            const d = el.getAttribute('d');
            if (d && d.trim()) out.push(d.trim());
        }
        return out;
    }

    // ---------------------------------------------------------------- logging

    const logLines = [];
    const MAX_LOG_LINES = 300;

    function log(message, level = 'info') {
        const stamp = new Date().toLocaleTimeString();
        const line = { stamp, level, message };
        logLines.push(line);
        if (logLines.length > MAX_LOG_LINES) logLines.splice(0, logLines.length - MAX_LOG_LINES);
        renderLog();
        const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
        try { consoleFn(`[lucide-icon-scraper] ${stamp} ${message}`); } catch (_) { /* ignore */ }
    }

    function renderLog() {
        if (!elLog) return;
        const suffix = logLines.length >= MAX_LOG_LINES ? '\n…(earlier lines truncated)…\n' : '';
        elLog.textContent = suffix + logLines.map(({ stamp, level, message }) => {
            const prefix = level === 'error' ? '✖' : level === 'warn' ? '⚠' : level === 'success' ? '✔' : '·';
            return `${stamp} ${prefix} ${message}`;
        }).join('\n');
        elLog.scrollTop = elLog.scrollHeight;
    }

    // ---------------------------------------------------------------- ui

    const CSS = `
        :root { color-scheme: dark; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #0f1115; }
        #li-root { position: fixed; inset: 0; z-index: 2147483647; font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; color: #e6e9ef; }
        #li-panel { position: absolute; top: 16px; right: 16px; width: 460px; max-width: calc(100vw - 32px); max-height: calc(100vh - 32px); display: flex; flex-direction: column; background: #161a22; border: 1px solid #2a3140; border-radius: 10px; box-shadow: 0 12px 40px rgba(0,0,0,.55); overflow: hidden; }
        #li-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: #1c212b; border-bottom: 1px solid #2a3140; }
        #li-title { font-weight: 700; letter-spacing: .3px; }
        #li-ver { color: #8b94a7; font-weight: 400; }
        .li-dot { width: 9px; height: 9px; border-radius: 50%; background: #8b94a7; box-shadow: 0 0 8px currentColor; flex: none; }
        .li-dot.running { background: #f0b429; }
        .li-dot.paused { background: #8b94a7; }
        .li-dot.done { background: #3fb950; }
        .li-dot.error, .li-dot.cancelled { background: #f85149; }
        #li-toggle { margin-left: auto; background: none; border: 0; color: #8b94a7; font-size: 16px; cursor: pointer; padding: 0 4px; }
        #li-body { padding: 12px 14px; overflow: auto; display: flex; flex-direction: column; gap: 10px; }
        #li-panel.collapsed #li-body { display: none; }
        .li-bar-row { display: flex; align-items: center; gap: 10px; }
        .li-bar { flex: 1; height: 10px; border-radius: 6px; background: #232936; overflow: hidden; }
        #li-bar-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #f0b429, #3fb950); transition: width .2s ease; }
        #li-bar-text { min-width: 96px; text-align: right; color: #8b94a7; }
        .li-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
        .li-stat { background: #1c212b; border: 1px solid #232936; border-radius: 6px; padding: 6px 8px; }
        .li-stat span { display: block; color: #8b94a7; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; }
        .li-stat b { font-size: 14px; }
        .li-controls { display: flex; flex-wrap: wrap; gap: 6px; }
        .li-controls button { flex: 1 1 auto; background: #232936; border: 1px solid #303949; color: #e6e9ef; border-radius: 6px; padding: 6px 8px; font: inherit; cursor: pointer; }
        .li-controls button:hover:not(:disabled) { background: #2c3442; }
        .li-controls button:disabled { opacity: .4; cursor: not-allowed; }
        .li-controls button.primary { background: #235778; border-color: #2c6a8f; }
        .li-settings { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; background: #1c212b; border: 1px solid #232936; border-radius: 6px; padding: 6px 8px; }
        .li-settings label { display: flex; align-items: center; gap: 5px; color: #8b94a7; cursor: pointer; }
        #li-log { margin: 0; background: #11151c; border: 1px solid #232936; border-radius: 6px; padding: 8px; height: 150px; overflow: auto; white-space: pre-wrap; word-break: break-word; font-size: 12px; color: #c9d1d9; }
        .li-failures { margin: 0; max-height: 120px; overflow: auto; }
        .li-failures li { color: #f85149; word-break: break-all; }
        #li-error { color: #f85149; }
    `;

    let elRoot, elPanel, elDot, elToggle, elBar, elBarText, elStats, elLog, elFailures;

    function el(id) { return document.getElementById(id); }

    function mountUI() {
        if (elRoot && elRoot.isConnected) return;
        elRoot = null;
        const html = document.documentElement;
        html.innerHTML = '';
        const head = document.createElement('head');
        head.innerHTML = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lucide Icon Scraper</title><style>${CSS}</style>`;
        const body = document.createElement('body');
        body.innerHTML = `
            <div id="li-root">
                <div id="li-panel">
                    <div id="li-head">
                        <span class="li-dot" id="li-dot"></span>
                        <span id="li-title">Lucide Icon Scraper</span>
                        <span id="li-ver">v${VERSION}</span>
                        <button id="li-toggle" type="button" title="Collapse / expand">−</button>
                    </div>
                    <div id="li-body">
                        <div class="li-bar-row">
                            <div class="li-bar"><div id="li-bar-fill"></div></div>
                            <span id="li-bar-text">— / — (0%)</span>
                        </div>
                        <div class="li-stats">
                            <div class="li-stat"><span>Total</span><b id="li-stat-total">0</b></div>
                            <div class="li-stat"><span>Parsed</span><b id="li-stat-parsed">0</b></div>
                            <div class="li-stat"><span>Failed</span><b id="li-stat-failed">0</b></div>
                            <div class="li-stat"><span>Pending</span><b id="li-stat-pending">0</b></div>
                            <div class="li-stat"><span>Elapsed</span><b id="li-stat-elapsed">0s</b></div>
                            <div class="li-stat"><span>Rate</span><b id="li-stat-rate">0/s</b></div>
                            <div class="li-stat"><span>ETA</span><b id="li-stat-eta">—</b></div>
                            <div class="li-stat"><span>Storage</span><b id="li-stat-storage">—</b></div>
                        </div>
                        <div class="li-controls">
                            <button id="li-btn-start" type="button" class="primary">Start</button>
                            <button id="li-btn-pause" type="button" disabled>Pause</button>
                            <button id="li-btn-cancel" type="button" disabled>Cancel</button>
                            <button id="li-btn-retry" type="button" disabled>Retry failures</button>
                            <button id="li-btn-export-json" type="button" disabled>Export JSON</button>
                            <button id="li-btn-export-js" type="button" disabled>Export JS</button>
                            <button id="li-btn-copy" type="button" disabled>Copy JSON</button>
                            <button id="li-btn-restart" type="button">Restart</button>
                            <button id="li-btn-clear" type="button">Clear storage</button>
                        </div>
                        <div class="li-settings">
                            <label>Concurrency
                                <select id="li-concurrency">
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                    <option value="6" selected>6</option>
                                    <option value="8">8</option>
                                    <option value="12">12</option>
                                </select>
                            </label>
                            <label><input type="checkbox" id="li-persist" checked> Persist dictionary</label>
                            <label><input type="checkbox" id="li-resume" checked> Auto-resume</label>
                            <label><input type="checkbox" id="li-retry" checked> Retry failures</label>
                        </div>
                        <pre id="li-log"></pre>
                        <details id="li-failures-box">
                            <summary id="li-failures-summary">Failures (0)</summary>
                            <ul class="li-failures" id="li-failures"></ul>
                        </details>
                        <div id="li-error"></div>
                    </div>
                </div>
            </div>`;
        html.append(head, body);

        elRoot = el('li-root');
        elPanel = el('li-panel');
        elDot = el('li-dot');
        elToggle = el('li-toggle');
        elBar = el('li-bar-fill');
        elBarText = el('li-bar-text');
        elLog = el('li-log');
        elFailures = el('li-failures');

        elToggle.addEventListener('click', () => {
            elPanel.classList.toggle('collapsed');
            elToggle.textContent = elPanel.classList.contains('collapsed') ? '+' : '−';
        });

        el('li-btn-start').addEventListener('click', () => start());
        el('li-btn-pause').addEventListener('click', () => togglePause());
        el('li-btn-cancel').addEventListener('click', () => cancel());
        el('li-btn-retry').addEventListener('click', () => retryFailures());
        el('li-btn-restart').addEventListener('click', () => restart());
        el('li-btn-clear').addEventListener('click', () => clearStorage());
        el('li-btn-export-json').addEventListener('click', () => exportJSON());
        el('li-btn-export-js').addEventListener('click', () => exportJS());
        el('li-btn-copy').addEventListener('click', () => copyJSON());

        el('li-concurrency').addEventListener('change', event => {
            settings.concurrency = Math.max(1, parseInt(event.target.value, 10) || 6);
            persistSettings();
        });
        el('li-persist').addEventListener('change', event => {
            settings.persistDictionary = event.target.checked;
            persistSettings();
            if (settings.persistDictionary) persistDictionary();
        });
        el('li-resume').addEventListener('change', event => {
            settings.autoResume = event.target.checked;
            persistSettings();
        });
        el('li-retry').addEventListener('change', event => {
            settings.retryFailures = event.target.checked;
            persistSettings();
        });

        el('li-concurrency').value = String(settings.concurrency);
        el('li-persist').checked = !!settings.persistDictionary;
        el('li-resume').checked = !!settings.autoResume;
        el('li-retry').checked = !!settings.retryFailures;
    }

    function renderStats() {
        const total = manifest.total;
        const done = manifest.total - Object.values(manifest.icons).filter(entry => entry.status !== 'parsed').length;
        const parsed = Object.values(manifest.icons).filter(entry => entry.status === 'parsed').length;
        const failed = Object.values(manifest.icons).filter(entry => entry.status === 'failed').length;
        const pct = total ? Math.round((done / total) * 100) : 0;

        elBar.style.width = `${pct}%`;
        elBarText.textContent = `${done} / ${total} (${pct}%)`;
        setStat('li-stat-total', total);
        setStat('li-stat-parsed', parsed);
        setStat('li-stat-failed', failed);
        setStat('li-stat-pending', Math.max(0, total - done));
        setStat('li-stat-elapsed', `${Math.round(elapsedMs() / 1000)}s`);

        const elapsedSec = elapsedMs() / 1000;
        const rate = elapsedSec > 0 ? done / elapsedSec : 0;
        setStat('li-stat-rate', `${rate.toFixed(1)}/s`);
        const remaining = rate > 0 ? Math.max(0, state.pending.length) / rate : 0;
        setStat('li-stat-eta', remaining > 0 ? `${Math.round(remaining)}s` : '—');

        const manifestBytes = JSON.stringify(manifest).length;
        const dictBytes = JSON.stringify(dictionary).length;
        setStat('li-stat-storage', `${(manifestBytes + dictBytes) / 1024} KiB`);

        const failures = Object.entries(manifest.icons).filter(([, entry]) => entry.status === 'failed');
        el('li-failures-summary').textContent = `Failures (${failures.length})`;
        elFailures.innerHTML = failures.slice(0, 50).map(([name, entry]) => `<li>${name} — ${escapeHtml(entry.reason || 'unknown')}</li>`).join('');

        // Button state machine.
        const running = state.status === 'running';
        el('li-btn-start').disabled = running || state.status === 'paused';
        el('li-btn-pause').disabled = !(running || state.status === 'paused');
        el('li-btn-cancel').disabled = !running;
        el('li-btn-retry').disabled = failed === 0 || running;
        const exportReady = (state.status === 'done' || state.status === 'cancelled') && parsed > 0;
        el('li-btn-export-json').disabled = !exportReady;
        el('li-btn-export-js').disabled = !exportReady;
        el('li-btn-copy').disabled = !exportReady;

        elDot.className = 'li-dot ' + (state.status || 'idle');
    }

    function setStat(id, value) {
        const node = el(id);
        if (node) node.textContent = value;
    }

    function escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function elapsedMs() {
        return state.startedAt ? Date.now() - state.startedAt : 0;
    }

    let renderQueued = false;
    function scheduleRender() {
        if (renderQueued) return;
        renderQueued = true;
        requestAnimationFrame(() => {
            renderQueued = false;
            renderStats();
        });
    }

    // ---------------------------------------------------------------- persistence

    function persistSettings() {
        storageSet(KEYS.settings, settings);
    }

    function persistManifest() {
        manifest.updatedAt = new Date().toISOString();
        manifest.total = state.names.length;
        const result = storageSet(KEYS.manifest, manifest);
        if (result === 'error') log('Failed to persist manifest (storage full?)', 'warn');
    }

    function persistState() {
        storageSet(KEYS.state, {
            runId: state.runId,
            status: state.status,
            names: state.names,
            updatedAt: new Date().toISOString()
        });
    }

    function persistDictionary() {
        if (!settings.persistDictionary) return;
        try {
            const size = JSON.stringify(dictionary).length;
            if (size > DICTIONARY_LIMIT) {
                if (!state.dictLimitHit) {
                    state.dictLimitHit = true;
                    log(`Dictionary (${(size / 1024 / 1024).toFixed(1)} MiB) exceeds the storage limit — kept in memory, use Export`, 'warn');
                }
                return;
            }
            storageSet(KEYS.dictionary, dictionary);
        } catch (_) {
            log('Failed to persist dictionary', 'warn');
        }
    }

    function loadPersisted() {
        const savedManifest = storageGet(KEYS.manifest, null);
        if (savedManifest && savedManifest.icons) {
            Object.assign(manifest, savedManifest);
        }
        const savedDict = storageGet(KEYS.dictionary, null);
        if (savedDict && typeof savedDict === 'object') {
            Object.assign(dictionary, savedDict);
        }
        const savedState = storageGet(KEYS.state, null);
        if (savedState) {
            state.runId = savedState.runId;
            state.status = savedState.status;
        }
    }

    // ---------------------------------------------------------------- scraping

    const DICTIONARY_LIMIT = 4.5 * 1024 * 1024;
    let persistCounter = 0;

    function maybePersist(force = false) {
        persistCounter += 1;
        if (force || persistCounter >= 10) {
            persistCounter = 0;
            persistManifest();
            persistDictionary();
            persistState();
        }
    }

    async function scrapeIcon(name, attempt) {
        const url = `/icons/${name}`;
        const started = Date.now();
        try {
            const html = await httpGet(url);
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const svgMarkup = extractIconSvg(doc);
            dictionary[name] = svgMarkup;
            const paths = extractPathData(svgMarkup);
            manifest.icons[name] = {
                status: 'parsed',
                url: location.origin + url,
                bytes: svgMarkup.length,
                paths: paths.length,
                attempts: attempt,
                updatedAt: new Date().toISOString()
            };
            scheduleRender();
            log(`✔ ${name} — ${svgMarkup.length} bytes, ${paths.length} path(s) in ${Date.now() - started} ms`);
            return true;
        } catch (error) {
            const reason = error && error.message ? error.message : String(error);
            manifest.icons[name] = {
                status: 'failed',
                reason,
                url: location.origin + url,
                attempts: attempt,
                updatedAt: new Date().toISOString()
            };
            scheduleRender();
            log(`✖ ${name} — ${reason}`, 'error');
            return false;
        }
    }

    async function waitIfPaused() {
        while (state.paused && !state.cancelled) {
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    }

    async function pool(items, worker, concurrency) {
        const queue = items.slice();
        const runners = Array.from(
            { length: Math.max(1, Math.min(concurrency, queue.length)) },
            async () => {
                while (queue.length && !state.cancelled) {
                    await waitIfPaused();
                    if (state.cancelled || !queue.length) break;
                    const item = queue.shift();
                    await worker(item);
                }
            }
        );
        await Promise.all(runners);
    }

    async function run(names) {
        state.runId = `run-${Date.now().toString(36)}`;
        state.status = 'running';
        state.cancelled = false;
        state.paused = false;
        state.startedAt = Date.now();
        manifest.runId = state.runId;
        manifest.startedAt = new Date().toISOString();
        manifest.finishedAt = null;

        // Resume support: skip icons that already parsed in a previous run.
        const pending = [];
        let skipped = 0;
        for (const name of names) {
            const entry = manifest.icons[name];
            if (entry && entry.status === 'parsed' && settings.autoResume) {
                skipped += 1;
            } else {
                pending.push(name);
            }
        }
        state.pending = pending.slice();
        manifest.total = names.length;

        log(`Run ${state.runId} — ${names.length} icons found on lucide.dev/icons/` + (skipped ? ` (${skipped} already parsed, ${pending.length} to fetch)` : ''));
        renderStats();
        persistState();

        await pool(pending, name => scrapeIcon(name, 1), settings.concurrency);

        if (!state.cancelled && settings.retryFailures) {
            const failures = Object.keys(manifest.icons).filter(
                name => manifest.icons[name].status === 'failed' && manifest.icons[name].attempts < 2
            );
            if (failures.length) {
                log(`Retrying ${failures.length} failed icon(s)…`, 'warn');
                state.pending = failures.slice();
                await pool(failures, name => scrapeIcon(name, 2), settings.concurrency);
            }
        }

        state.pending = [];
        if (state.cancelled) {
            state.status = 'cancelled';
            log('Run cancelled', 'warn');
        } else {
            state.status = 'done';
        }
        manifest.status = state.status;
        manifest.finishedAt = new Date().toISOString();
        manifest.total = names.length;
        maybePersist(true);

        const parsed = Object.values(manifest.icons).filter(entry => entry.status === 'parsed').length;
        const failed = Object.keys(manifest.icons).length - parsed;
        log(`Run finished: ${parsed} parsed, ${failed} failed, ${manifest.icons ? Object.keys(manifest.icons).length : 0} total in manifest`, state.cancelled ? 'warn' : 'success');
        resolveDone();
        renderStats();
    }

    function resolveDone() {
        const resolvers = state.doneResolvers;
        state.doneResolvers = [];
        for (const resolve of resolvers) resolve(state.status);
    }

    function whenDone(timeoutMs = 0) {
        if (state.status === 'done' || state.status === 'cancelled' || state.status === 'error') {
            return Promise.resolve(state.status);
        }
        return new Promise(resolve => {
            const timer = timeoutMs > 0
                ? setTimeout(() => {
                    resolve(state.status);
                    const idx = state.doneResolvers.indexOf(resolve);
                    if (idx >= 0) state.doneResolvers.splice(idx, 1);
                }, timeoutMs)
                : null;
            const wrapped = status => {
                if (timer) clearTimeout(timer);
                resolve(status);
            };
            state.doneResolvers.push(wrapped);
        });
    }

    // ---------------------------------------------------------------- actions

    async function start() {
        if (state.status === 'running' || state.status === 'paused') return;
        mountUI();
        log(`Starting Lucide Icon Scraper v${VERSION} on ${location.href}`);
        try {
            const names = await collectIconNames();
            state.names = names;
            // The document is cleared once the listing has been parsed, and the
            // workspace UI is mounted on the cleared document.
            clearDocument();
            mountUI();
            await run(names);
        } catch (error) {
            state.status = 'error';
            const message = error && error.message ? error.message : String(error);
            log(`Fatal: ${message}`, 'error');
            if (!elRoot || !elRoot.isConnected) {
                clearDocument();
                mountUI();
            }
            if (el('li-error')) el('li-error').textContent = `Fatal error: ${message}`;
            resolveDone();
            renderStats();
        }
    }

    function togglePause() {
        if (state.status !== 'running' && state.status !== 'paused') return;
        state.paused = !state.paused;
        state.status = state.paused ? 'paused' : 'running';
        log(state.paused ? 'Paused' : 'Resumed', state.paused ? 'warn' : 'info');
        renderStats();
    }

    function cancel() {
        if (state.status !== 'running' && state.status !== 'paused') return;
        state.cancelled = true;
        state.paused = false;
        state.status = 'running'; // the pool will notice `cancelled` and stop
        log('Cancelling run (finishing in-flight requests)…', 'warn');
        renderStats();
    }

    async function retryFailures() {
        if (state.status === 'running' || state.status === 'paused') return;
        const failures = Object.keys(manifest.icons).filter(name => manifest.icons[name].status === 'failed');
        if (!failures.length) return;
        log(`Retrying ${failures.length} failed icon(s)…`, 'warn');
        state.runId = `retry-${Date.now().toString(36)}`;
        state.status = 'running';
        state.cancelled = false;
        state.paused = false;
        state.startedAt = Date.now();
        state.pending = failures.slice();
        await pool(failures, name => scrapeIcon(name, (manifest.icons[name].attempts || 0) + 1), settings.concurrency);
        state.pending = [];
        state.status = 'done';
        manifest.status = 'done';
        manifest.finishedAt = new Date().toISOString();
        maybePersist(true);
        log('Retry round finished', 'success');
        resolveDone();
        renderStats();
    }

    async function restart() {
        state.cancelled = true;
        state.paused = false;
        await new Promise(resolve => setTimeout(resolve, 300));
        state.cancelled = false;
        state.names = [];
        state.pending = [];
        state.status = 'idle';
        manifest.icons = {};
        state.dictLimitHit = false;
        resolveDone();
        log('State reset — starting a fresh run', 'info');
        await start();
    }

    function clearStorage() {
        storageRemove(KEYS.state);
        storageRemove(KEYS.manifest);
        storageRemove(KEYS.dictionary);
        manifest.icons = {};
        Object.keys(dictionary).forEach(key => delete dictionary[key]);
        state.names = [];
        state.pending = [];
        state.status = 'idle';
        manifest.status = 'idle';
        log('Cleared scraper storage (settings kept)', 'warn');
        renderStats();
    }

    // ---------------------------------------------------------------- export

    function buildPayload() {
        const icons = {};
        const paths = {};
        for (const [name, svg] of Object.entries(dictionary)) {
            icons[name] = svg;
            try {
                paths[name] = extractPathData(svg);
            } catch (_) {
                paths[name] = [];
            }
        }
        return {
            name: 'lucide-icons',
            version: VERSION,
            generatedAt: new Date().toISOString(),
            source: manifest.source,
            count: Object.keys(icons).length,
            icons,
            paths
        };
    }

    function download(filename, text, mime) {
        const blob = new Blob([text], { type: mime });
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            const objectUrl = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = objectUrl;
            anchor.download = filename;
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
            return true;
        }
        const anchor = document.createElement('a');
        anchor.href = `data:${mime};charset=utf-8,${encodeURIComponent(text)}`;
        anchor.download = filename;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        return true;
    }

    function exportJSON() {
        const payload = buildPayload();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        download(`lucide-icons-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json');
        log(`Exported ${payload.count} icons as JSON`, 'success');
        return payload;
    }

    function exportJS() {
        const payload = buildPayload();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const body = `// Lucide icons scraped from https://lucide.dev/icons/ by Lucide Icon Scraper v${VERSION}\n// Generated ${payload.generatedAt} — ${payload.count} icons\n\n`
            + `export const lucideIcons = ${JSON.stringify(payload.icons, null, 2)};\n\n`
            + `export const lucideIconPaths = ${JSON.stringify(payload.paths, null, 2)};\n`;
        download(`lucide-icons-${stamp}.mjs`, body, 'text/javascript');
        log(`Exported ${payload.count} icons as an ES module`, 'success');
        return body;
    }

    async function copyJSON() {
        const payload = buildPayload();
        const text = JSON.stringify(payload, null, 2);
        if (navigator.clipboard && navigator.clipboard.writeText) {
            try {
                await navigator.clipboard.writeText(text);
                log('Dictionary JSON copied to clipboard', 'success');
                return true;
            } catch (_) { /* fall through */ }
        }
        log('Clipboard unavailable — use Export JSON instead', 'warn');
        return false;
    }

    // ---------------------------------------------------------------- document clear

    function clearDocument() {
        // Replace the whole document content with the scraper workspace.
        const html = document.documentElement;
        html.innerHTML = '';
        elRoot = null;
        elPanel = elToggle = elDot = elBar = elBarText = elLog = elFailures = null;
        log('Document cleared — workspace UI mounted', 'info');
    }

    // ---------------------------------------------------------------- boot

    function boot() {
        if (window.__lucideIconsScraperInstalled) return;
        window.__lucideIconsScraperInstalled = true;
        loadPersisted();
        mountUI();
        renderStats();
        if (storageGet(KEYS.state, null) && manifest.icons && Object.keys(manifest.icons).length) {
            log(`Loaded persisted manifest: ${Object.keys(manifest.icons).length} icon entries`);
        }
        if (!window.__LUCIDE_TEST_MODE__) {
            start();
        } else {
            log('Test mode — use __lucideIconScraper.start()');
        }
    }

    const api = {
        version: VERSION,
        state,
        settings,
        dictionary,
        manifest,
        start,
        pause: () => { if (state.status === 'running') togglePause(); },
        resume: () => { if (state.status === 'paused') togglePause(); },
        togglePause,
        cancel,
        retryFailures,
        restart,
        clearStorage,
        exportJSON,
        exportJS,
        copyJSON,
        buildPayload,
        whenDone,
        collectIconNames,
        extractIconSvg,
        log
    };

    window.__lucideIconScraper = api;
    window.LucideIconScraper = api;

    boot();
})();
