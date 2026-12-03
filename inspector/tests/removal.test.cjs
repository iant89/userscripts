const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const script = fs.readFileSync(path.join(__dirname, '..', 'Web Inspector.user.js'), 'utf8');
let browser;

before(async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
});
after(async () => { await browser?.close(); });

const html = `<!doctype html><html><head><link rel="icon" href="data:,"><style>
  body { margin: 0 }
  #outer { position: absolute; left: 60px; top: 120px; width: 200px; height: 160px; background: #eee }
  #inner { width: 140px; height: 100px; background: #ddd }
  #target { width: 80px; height: 60px; background: #ccc }
  #wrapper { position: absolute; left: 400px; top: 120px; width: 200px; height: 160px; background: #eee }
  #sub { width: 140px; height: 100px; background: #ddd }
  #deep { width: 80px; height: 60px; background: #ccc }
</style></head><body>
  <div id="outer"><div id="inner"><div id="target">target</div></div></div>
  <div id="wrapper"><div id="sub"><div id="deep"></div></div></div>
</body></html>`;

async function fixture(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.goto('https://removal.test/');
  await page.evaluate(source => (0, eval)(source), script);
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  return { page, inspector: page.locator('#web-inspector-host-v1') };
}

async function select(inspector, id) {
  await inspector.locator('#element-filter').fill(`id=${id}`);
  await inspector.locator('#element-filter').press('Enter');
  assert.equal(await inspector.locator('#selected-label').textContent(), `div#${id}`);
}

const strobe = inspector => inspector.locator('.strobebox');
const selection = inspector => inspector.locator('.selectionbox');
const statusText = inspector => inspector.locator('#status-text').textContent();

const styleOf = (inspector, selector, prop) => inspector.evaluate((host, { selector, prop }) => {
  return getComputedStyle(host.shadowRoot.querySelector(selector))[prop];
}, { selector, prop });

test('removing the selected element selects the nearest ancestor and strobes it red', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'target');
  await page.evaluate(() => document.getElementById('target').remove());

  await strobe(inspector).waitFor({ state: 'visible', timeout: 3000 });
  assert.equal(await inspector.locator('#selected-label').textContent(), 'div#inner');
  assert.equal(await statusText(inspector), 'div#target was removed from the page; selected the closest remaining ancestor');
  assert.equal(await styleOf(inspector, '.strobebox', 'borderTopColor'), 'rgb(255, 82, 82)');
  assert.ok(!(await selection(inspector).isVisible()), 'the green outline gives way to the red strobe');

  // The strobe box covers the newly selected ancestor.
  const geometry = await page.evaluate(() => {
    const r = document.getElementById('inner').getBoundingClientRect();
    const b = document.querySelector('#web-inspector-host-v1').shadowRoot.querySelector('.strobebox').getBoundingClientRect();
    return { el: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, box: { left: b.left, top: b.top, right: b.right, bottom: b.bottom } };
  });
  assert.deepEqual([geometry.box.left, geometry.box.top, geometry.box.right, geometry.box.bottom].map(Math.round),
    [geometry.el.left - 4, geometry.el.top - 4, geometry.el.right + 4, geometry.el.bottom + 4].map(Math.round));
});

test('after the strobe ends the normal green selection outline returns', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'target');
  await page.evaluate(() => document.getElementById('target').remove());

  await strobe(inspector).waitFor({ state: 'visible', timeout: 3000 });
  await strobe(inspector).waitFor({ state: 'hidden', timeout: 6000 });
  assert.equal(await inspector.locator('#selected-label').textContent(), 'div#inner');
  assert.ok(await selection(inspector).isVisible(), 'the green outline is back');
  assert.equal(await styleOf(inspector, '.selectionbox', 'borderTopWidth'), '2px');
});

test('removing a whole subtree selects the ancestor above the removed branch', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'deep');
  await page.evaluate(() => document.getElementById('sub').remove());

  await strobe(inspector).waitFor({ state: 'visible', timeout: 3000 });
  assert.equal(await inspector.locator('#selected-label').textContent(), 'div#wrapper');
  assert.equal(await statusText(inspector), 'div#deep was removed from the page; selected the closest remaining ancestor');
});
