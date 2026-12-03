import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '..', 'Lucide Icon Scraper.user.js'), 'utf8');

const ICON_PATH = 'M20 6 9 17l-5-5';

function iconPageHtml(name) {
    return `<!doctype html><html><head><title>${name} icon details – Lucide</title></head><body>
        <nav><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg></nav>
        <main><h1>${name}</h1>
            <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24">
                <path d="${ICON_PATH}"/>
            </svg>
            <a href="https://studio.lucide.dev/edit?value=${Buffer.from(`<path d="${ICON_PATH}" />`).toString('base64')}&name=${name}">Edit in studio</a>
        </main></body></html>`;
}

function studioOnlyPageHtml(name, innerMarkup) {
    return `<!doctype html><html><head><title>${name} icon details – Lucide</title></head><body>
        <main><h1>${name}</h1>
            <a href="https://studio.lucide.dev/edit?value=${Buffer.from(innerMarkup).toString('base64')}&name=${name}">Edit in studio</a>
        </main></body></html>`;
}

function listingHtml(names) {
    return `<!doctype html><html><body>${names.map(name => `<a href="/icons/${name}">${name}</a>`).join('')}</body></html>`;
}

function iconFixture({ url = 'https://lucide.dev/icons/', useGM = true, icons = ['check', 'heart'] } = {}) {
    const stored = new Map();
    const downloads = [];
    const fetchLog = [];

    const dom = new JSDOM(`<!doctype html><html><head><title>Icons – Lucide</title></head><body></body></html>`, {
        url,
        runScripts: 'outside-only',
        pretendToBeVisual: true,
        beforeParse(window) {
            window.__LUCIDE_TEST_MODE__ = true;
            window.console.log = () => {};
            window.console.warn = () => {};
            window.console.error = () => {};
            if (useGM) {
                window.GM_getValue = (key, fallback) => stored.has(key) ? stored.get(key) : fallback;
                window.GM_setValue = (key, value) => stored.set(key, value);
                window.GM_deleteValue = (key) => stored.delete(key);
            }
            window.URL.createObjectURL = () => 'blob:lucide-test';
            window.URL.revokeObjectURL = () => {};
            window.HTMLAnchorElement.prototype.click = function () {
                if (this.download) downloads.push(this.download);
            };
            window.fetch = (input) => {
                const target = String(input);
                fetchLog.push(target);
                if (/\/icons\/?$/.test(target) || target === '/icons/') {
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        statusText: 'OK',
                        text: () => Promise.resolve(listingHtml(icons))
                    });
                }
                const match = /^\/icons\/([a-z0-9-]+)\/?$/.exec(target);
                if (match) {
                    const name = match[1];
                    if (name === 'broken') {
                        return Promise.resolve({
                            ok: false,
                            status: 500,
                            statusText: 'Server Error',
                            text: () => Promise.resolve('')
                        });
                    }
                    if (name === 'star') {
                        return Promise.resolve({
                            ok: true,
                            status: 200,
                            statusText: 'OK',
                            text: () => Promise.resolve(studioOnlyPageHtml('star', '<path d="M12 2l3 7h7l-5.5 4.5 1.5 7.5L12 17l-6.5 4 1.5-7.5L2 9h7z"/>'))
                        });
                    }
                    return Promise.resolve({
                        ok: true,
                        status: 200,
                        statusText: 'OK',
                        text: () => Promise.resolve(iconPageHtml(name))
                    });
                }
                return Promise.resolve({
                    ok: false,
                    status: 404,
                    statusText: 'Not Found',
                    text: () => Promise.resolve('')
                });
            };
        }
    });
    dom.window.eval(source);
    const api = dom.window.__lucideIconScraper;
    assert.ok(api, 'userscript exposes the __lucideIconScraper API');
    return { dom, window: dom.window, document: dom.window.document, api, stored, get downloads() { return downloads.slice(); }, get fetchLog() { return fetchLog.slice(); } };
}

async function withFixture(options, fn) {
    const fixture = iconFixture(options);
    try { await fn(fixture); }
    finally { fixture.dom.window.close(); }
}

async function wait(ms = 30) { return new Promise(resolve => setTimeout(resolve, ms)); }

test('harvests icon names from the live listing DOM, skipping categories and deduplicating', async () => {
    await withFixture({ icons: ['check', 'heart', 'search'] }, async ({ api, document, window }) => {
        // Simulate the loaded listing page before the scraper clears the document.
        document.body.innerHTML = [
            '<a href="/icons/check">check</a>',
            '<a href="/icons/heart">heart</a>',
            '<a href="/icons/categories">categories</a>',
            '<a href="/icons/check">check (duplicate)</a>',
            '<a href="/icons/search">search</a>',
            '<a href="/icons/settings">settings</a>',
            '<a href="/icons/download">download</a>'
        ].join('');

        await api.start();
        await api.whenDone(3000);

        assert.deepEqual(Array.from(api.state.names), ['check', 'heart', 'search', 'settings', 'download']);
        assert.ok(!api.state.names.includes('categories'), 'category links are excluded');
        assert.deepEqual(Object.keys(api.dictionary).sort(), ['check', 'download', 'heart', 'search', 'settings']);
        assert.match(api.dictionary.check, /<svg[\s\S]*viewBox="0 0 24 24"[\s\S]*<path d="M20 6 9 17l-5-5"/);
    });
});

test('fetches the listing page when no icon links exist in the live DOM', async () => {
    await withFixture({ url: 'https://lucide.dev/icons/check', icons: ['check', 'heart'] }, async (fixture) => {
        await fixture.api.start();
        await fixture.api.whenDone(3000);

        assert.ok(fixture.fetchLog.some(target => /\/icons\/?$/.test(target)), 'listing page was fetched');
        assert.deepEqual(Array.from(fixture.api.state.names), ['check', 'heart']);
    });
});

test('downloads svg markup for each icon, updates the progress bar, and persists a parsed-file manifest', async () => {
    await withFixture({ icons: ['check', 'heart'] }, async ({ api, document, stored }) => {
        await api.start();
        await api.whenDone(3000);

        assert.equal(api.state.status, 'done');
        assert.equal(Object.values(api.manifest.icons).filter(entry => entry.status === 'parsed').length, 2);

        const barText = document.getElementById('li-bar-text').textContent;
        assert.match(barText, /2 \/ 2 \(100%\)/);

        // Which files were parsed is persisted to storage.
        const persistedManifest = stored.get('lucideIcons.manifest');
        assert.ok(persistedManifest, 'manifest persisted');
        assert.deepEqual(Object.keys(persistedManifest.icons).sort(), ['check', 'heart']);
        assert.equal(persistedManifest.icons.check.status, 'parsed');
        assert.equal(persistedManifest.icons.check.url, 'https://lucide.dev/icons/check');
        assert.equal(persistedManifest.icons.check.paths, 1);

        // The exportable dictionary is persisted too.
        const persistedDict = stored.get('lucideIcons.dictionary');
        assert.ok(persistedDict.check.includes('M20 6 9 17l-5-5'));

        // Run state is persisted for resume.
        const persistedState = stored.get('lucideIcons.state');
        assert.equal(persistedState.status, 'done');
        assert.equal(persistedState.runId, api.state.runId);
    });
});

test('records failed icons with a reason and retries them once', async () => {
    await withFixture({ icons: ['check', 'heart', 'broken'] }, async ({ api, stored }) => {
        await api.start();
        await api.whenDone(5000);

        assert.equal(api.manifest.icons.broken.status, 'failed');
        assert.match(api.manifest.icons.broken.reason, /HTTP 500/);
        assert.equal(api.manifest.icons.broken.attempts, 2, 'failed icon was retried once');
        assert.equal(api.manifest.icons.check.status, 'parsed');

        const persistedManifest = stored.get('lucideIcons.manifest');
        assert.equal(persistedManifest.icons.broken.status, 'failed');
    });
});

test('falls back to the base64 studio link when the icon page has no inline svg', async () => {
    await withFixture({ icons: ['star'] }, async ({ api }) => {
        await api.start();
        await api.whenDone(3000);

        assert.match(api.dictionary.star, /^<svg[\s\S]*viewBox="0 0 24 24"[\s\S]*M12 2l3 7/);
        assert.match(api.manifest.icons.star.status, /^parsed$/);
    });
});

test('persists to localStorage when no userscript GM storage exists', async () => {
    await withFixture({ useGM: false, icons: ['check', 'heart'] }, async ({ api, window }) => {
        await api.start();
        await api.whenDone(3000);

        const persistedManifest = JSON.parse(window.localStorage.getItem('lucideIcons.manifest'));
        assert.ok(persistedManifest, 'manifest stored in localStorage');
        assert.deepEqual(Object.keys(persistedManifest.icons).sort(), ['check', 'heart']);
        assert.ok(window.localStorage.getItem('lucideIcons.dictionary'));
    });
});

test('export JSON downloads a valid payload and export JS produces an ES module', async () => {
    await withFixture({ icons: ['check', 'heart'] }, async (fixture) => {
        await fixture.api.start();
        await fixture.api.whenDone(3000);

        const payload = fixture.api.exportJSON();
        assert.equal(payload.count, 2);
        assert.deepEqual(Object.keys(payload.icons).sort(), ['check', 'heart']);
        assert.deepEqual(Array.from(payload.paths.check), [ICON_PATH]);
        assert.match(fixture.downloads.at(-1), /^lucide-icons-.*\.json$/);

        const module = fixture.api.exportJS();
        assert.match(module, /export const lucideIcons = \{/);
        assert.match(module, /export const lucideIconPaths = \{/);
        assert.match(fixture.downloads.at(-1), /^lucide-icons-.*\.mjs$/);
    });
});

test('clearing storage resets the dictionary and manifest', async () => {
    await withFixture({ icons: ['check'] }, async ({ api, stored }) => {
        await api.start();
        await api.whenDone(3000);

        api.clearStorage();
        assert.equal(Object.keys(api.dictionary).length, 0);
        assert.deepEqual(Object.keys(api.manifest.icons).length, 0);
        assert.ok(!stored.has('lucideIcons.manifest'));
        assert.ok(!stored.has('lucideIcons.dictionary'));
    });
});
