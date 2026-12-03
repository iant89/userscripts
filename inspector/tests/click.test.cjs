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

// The inspector opens at x 18-738, y 70-590 in a 1000x700 viewport. The click
// target sits clear of the inspector at the right edge of the viewport.
const html = `<!doctype html><html><head><link rel="icon" href="data:,"><style>
  body { margin: 0; height: 3200px }
  #action { position: absolute; left: 800px; top: 200px; width: 160px; height: 60px }
  #far-away { position: absolute; left: 850px; top: 2600px; width: 100px; height: 40px; background: #ddd }
  #gone { display: none }
</style></head><body>
  <button id="action">Click me</button>
  <div id="far-away"></div>
  <div id="gone"></div>
  <script>
    window.clickLog = [];
    const log = (el, type) => el.addEventListener(type, () => window.clickLog.push(el.id + ':' + type));
    const action = document.getElementById('action');
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => log(action, type));
    action.addEventListener('click', () => { window.actionClicks = (window.actionClicks || 0) + 1; });
    const far = document.getElementById('far-away');
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(type => log(far, type));
    far.addEventListener('click', () => { window.farClicks = (window.farClicks || 0) + 1; });
  </script>
</body></html>`;

async function fixture(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.fulfill({ status: 200, contentType: 'text/html', body: html }));
  await page.goto('https://click.test/');
  await page.evaluate(source => (0, eval)(source), script);
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  return { page, inspector: page.locator('#web-inspector-host-v1') };
}

async function select(inspector, id) {
  await inspector.locator('#element-filter').fill(`id=${id}`);
  await inspector.locator('#element-filter').press('Enter');
  assert.equal(await inspector.locator('#selected-label').textContent(), `${id === 'action' ? 'button' : 'div'}#${id}`);
}

const statusText = inspector => inspector.locator('#status-text').textContent();

test('the click button sits next to the pick button in the detail actions', async t => {
  const { inspector } = await fixture(t);
  const actions = await inspector.locator('.detail-actions button').all();
  assert.equal(await actions[0].getAttribute('data-action'), 'pick');
  assert.equal(await actions[1].getAttribute('data-action'), 'click-element');
  assert.equal(await actions[2].getAttribute('data-action'), 'locate-element');
  assert.ok(await inspector.locator('[data-action="click-element"]').isVisible());
});

test('clicking the selected element fires a full pointer and mouse sequence', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'action');
  await inspector.locator('[data-action="click-element"]').click();
  await page.waitForFunction(() => {
    const host = document.querySelector('#web-inspector-host-v1');
    return host.shadowRoot.querySelector('#status-text').textContent.startsWith('Clicked');
  }, null, { timeout: 5000 });
  assert.equal(await statusText(inspector), 'Clicked button#action at 880,230');
  const clickLog = await page.evaluate(() => window.clickLog);
  assert.deepEqual(clickLog, [
    'action:pointerdown', 'action:mousedown', 'action:pointerup', 'action:mouseup', 'action:click'
  ]);
  assert.equal(await page.evaluate(() => window.actionClicks), 1);
});

test('clicking an element out of view scrolls it into view first', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'far-away');
  await inspector.locator('[data-action="click-element"]').click();
  await page.waitForFunction(() => {
    const host = document.querySelector('#web-inspector-host-v1');
    return host.shadowRoot.querySelector('#status-text').textContent.includes('Clicked');
  }, null, { timeout: 5000 });
  assert.ok(await page.evaluate(() => scrollY) > 1500, 'the page scrolled to the element');
  assert.match(await statusText(inspector), /^Clicked div#far-away \(scrolled into view first\) at \d+,\d+$/);
  assert.equal(await page.evaluate(() => window.farClicks), 1);
});

test('clicking with no element selected asks for one', async t => {
  const { inspector } = await fixture(t);
  await inspector.locator('[data-action="click-element"]').click();
  assert.equal(await statusText(inspector), 'Select an element first');
});

test('a not-rendered element cannot be clicked', async t => {
  const { page, inspector } = await fixture(t);
  await select(inspector, 'gone');
  await inspector.locator('[data-action="click-element"]').click();
  assert.equal(await statusText(inspector), 'div#gone is not rendered (for example display: none), so it cannot be clicked');
  assert.deepEqual(await page.evaluate(() => window.clickLog), []);
});
