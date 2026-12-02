// ==UserScript==
// @name         Arena.ai Toolkit (Zoom Guard + Scroll + Quick Chat)
// @namespace    https://arena.ai/
// @version      1.5
// @description  Zoom reset, auto scroll-to-bottom, quick-chat button replacing Model selector, mode-aware
// @match        https://arena.ai/*
// @match        https://*.arena.ai/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  /* ============================================================
   *  1. Zoom guard (always active, all modes)
   * ============================================================ */

  const ZOOM_THRESHOLD     = 1.01;
  const ZOOM_DEBOUNCE_MS   = 250;
  const RESTORE_CEILING_MS = 400;

  const viewportMeta = document.querySelector('meta[name="viewport"]');
  const PRISTINE_VIEWPORT = viewportMeta
    ? (viewportMeta.getAttribute('content') || 'width=device-width, initial-scale=1')
    : 'width=device-width, initial-scale=1';

  function isPageZoomed() {
    return !!window.visualViewport && window.visualViewport.scale > ZOOM_THRESHOLD;
  }

  function resetZoomWorkaround() {
    const viewport = document.querySelector('meta[name="viewport"]');
    if (!viewport) return;
    const base = PRISTINE_VIEWPORT
      .split(',')
      .map(s => s.trim())
      .filter(s => s && !/^(?:maximum|minimum|initial)-scale\s*=|^user-scalable\s*=/i.test(s))
      .join(', ');
    viewport.setAttribute('content', `${base}, maximum-scale=1`);
    void document.documentElement.offsetHeight;
    const start = Date.now();
    (function restore() {
      const done = !isPageZoomed() || Date.now() - start > RESTORE_CEILING_MS;
      if (!done) return requestAnimationFrame(restore);
      if (viewport.isConnected) viewport.setAttribute('content', PRISTINE_VIEWPORT);
    })();
  }

  let zoomTimer = null;
  function onViewportResize() {
    if (!isPageZoomed()) return;
    if (document.activeElement?.matches('input, textarea, [contenteditable]')) return;
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => { if (isPageZoomed()) resetZoomWorkaround(); }, ZOOM_DEBOUNCE_MS);
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportResize, { passive: true });
    if (isPageZoomed()) onViewportResize();
  }

  /* ============================================================
   *  2. Shared helpers
   * ============================================================ */

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    if (typeof el.checkVisibility === 'function') {
      if (!el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })) return false;
    } else {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  const CODING_SESSION_SELECTOR = '[aria-label="Coding session repository and branch"]';
  function isCodingSessionActive() {
    return isVisible(document.querySelector(CODING_SESSION_SELECTOR));
  }

  function isChatMode() {
    const modeBtn = document.querySelector('button[aria-label="Mode"]');
    if (!modeBtn) return false;
    const p = modeBtn.querySelector('span > p, p');
    return !!p && p.textContent.trim().toLowerCase() === 'chat';
  }

  /* ============================================================
   *  3. Auto scroll-to-bottom (Agent mode only)
   * ============================================================ */

  const SCROLL_BTN_SELECTOR   = 'button[aria-label="Scroll to bottom"]';
  const CLICK_COOLDOWN_MS     = 10_000;
  const SCROLL_SUPPRESSION_MS = 30_000;
  const TOUCH_WINDOW_MS       = 2_000;

  let lastClickAt         = 0;
  let lastUserScrollAt    = 0;
  let lastTouchActivityAt = 0;

  function markTouch() { lastTouchActivityAt = Date.now(); }
  ['touchstart', 'touchmove', 'touchend'].forEach(ev =>
    window.addEventListener(ev, markTouch, { passive: true, capture: true }));

  window.addEventListener('scroll', () => {
    if (Date.now() - lastTouchActivityAt < TOUCH_WINDOW_MS) {
      lastUserScrollAt = Date.now();
    }
  }, { passive: true, capture: true });

  function maybeClickScrollToBottom() {
    if (isChatMode()) return;
    if (isCodingSessionActive()) return;
    const now = Date.now();
    if (now - lastClickAt < CLICK_COOLDOWN_MS) return;
    if (now - lastUserScrollAt < SCROLL_SUPPRESSION_MS) return;

    // React only mounts the wrapper when the button should be shown, so
    // presence in the DOM is the visibility signal — no isVisible/isOccluded.
    const btn = document.querySelector(SCROLL_BTN_SELECTOR);
    if (!btn || btn.disabled) return;

    btn.click();
    lastClickAt = Date.now();
  }

  setInterval(() => { if (!document.hidden) maybeClickScrollToBottom(); }, 1000);

  // Fire the click the instant the button is mounted, instead of waiting up
  // to 1s for the next poll. Still subject to the 30s suppression window.
  new MutationObserver(mutations => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches?.(SCROLL_BTN_SELECTOR) ||
            node.querySelector?.(SCROLL_BTN_SELECTOR)) {
          maybeClickScrollToBottom();
          return;
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* ============================================================
   *  4. Quick-chat button replacing Model selector (Agent mode only)
   * ============================================================ */

  const QUICK_CHAT_ITEMS = [
    { label: 'Next Step', text: 'Continue, with the next unfinished step.' },
    { label: 'Next Phase', text: 'Continue and begin with the next phase.' },
    { label: 'What is the Next Step?', text: 'Read the design specification, roadmap, and the repository commits to determine the next logical step, that is not complete or has a issue/bug that makes it not function as intended, and needs fixed asap.' },
    { label: 'Optimize Feature', text: 'Check to see if the feature/code you are currently working on could be optimized, or improved' },
  ];

  const QUICKCHAT_BTN_CLASS = 'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ring-offset-2 focus-visible:ring-offset-surface-primary disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 active:bg-interactive-cta-active rounded-[4px] font-normal touch-hitbox text-interactive-active hover:bg-surface-raised border bg-transparent size-8 border-transparent';

  const QUICKCHAT_BTN_SVG = '<svg width="1.5em" height="1.5em" viewBox="0 0 24 24" stroke-width="1.5" fill="none" xmlns="http://www.w3.org/2000/svg" color="currentColor" class="size-4" aria-hidden="true"><path d="M3 12L21 12M21 12L12.5 3.5M21 12L12.5 20.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

  function createQuickChatButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = QUICKCHAT_BTN_CLASS;
    btn.setAttribute('aria-label', 'Quick chat');
    btn.setAttribute('data-quickchat-replacement', '');
    btn.innerHTML = QUICKCHAT_BTN_SVG;
    btn.addEventListener('click', handleQuickChatClick);
    return btn;
  }

  function handleQuickChatClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (isChatMode() || isCodingSessionActive()) return;
    if (document.querySelector('[data-quickchat-menu]')) {
      closeQuickChatMenu();
      return;
    }
    openQuickChatMenu(e.currentTarget);
  }

  function openQuickChatMenu(anchorBtn) {
    closeQuickChatMenu();
    const rect = anchorBtn.getBoundingClientRect();

    const menuWidth = Math.min(300, window.innerWidth - 16);
    const left      = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
    const bottom    = Math.max(8, window.innerHeight - rect.top + 8);
    const maxHeight = Math.max(120, rect.top - 16);

    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('data-quickchat-menu', '');
    Object.assign(menu.style, {
      position: 'fixed',
      bottom: `${bottom}px`,
      left: `${left}px`,
      width: `${menuWidth}px`,
      maxHeight: `${maxHeight}px`,
      overflowY: 'auto',
      zIndex: '2147483647',
      background: 'var(--color-surface-primary, #ffffff)',
      border: '1px solid rgba(0,0,0,0.12)',
      borderRadius: '10px',
      boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
      padding: '4px',
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      fontFamily: '-apple-system, system-ui, sans-serif',
    });

    QUICK_CHAT_ITEMS.forEach(item => {
      const menuItem = document.createElement('button');
      menuItem.type = 'button';
      menuItem.setAttribute('role', 'menuitem');
      menuItem.textContent = item.label;
      Object.assign(menuItem.style, {
        display: 'block',
        width: '100%',
        textAlign: 'left',
        padding: '10px 12px',
        background: 'transparent',
        border: 'none',
        borderRadius: '6px',
        fontSize: '14px',
        color: 'inherit',
        cursor: 'pointer',
        lineHeight: '1.35',
        whiteSpace: 'normal',
      });
      menuItem.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        closeQuickChatMenu();
        sendQuickChatMessage(item.text);
      });
      menu.appendChild(menuItem);
    });

    document.body.appendChild(menu);

    setTimeout(() => {
      document.addEventListener('pointerdown', handleOutside, true);
      document.addEventListener('keydown', handleEsc, true);
    }, 0);

    function handleOutside(ev) {
      if (!menu.contains(ev.target) && ev.target !== anchorBtn) closeQuickChatMenu();
    }
    function handleEsc(ev) {
      if (ev.key === 'Escape') closeQuickChatMenu();
    }
    menu._cleanup = () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleEsc, true);
    };
  }

  function closeQuickChatMenu() {
    const menu = document.querySelector('[data-quickchat-menu]');
    if (menu) {
      if (menu._cleanup) menu._cleanup();
      menu.remove();
    }
  }

  function findComposer() {
    const candidates = document.querySelectorAll(
      'textarea:not([disabled]), [contenteditable="true"], [role="textbox"]'
    );
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
    return candidates[0] || null;
  }

  function sendQuickChatMessage(text) {
    const composer = findComposer();
    if (!composer) {
      console.warn('[quickchat] composer not found');
      return;
    }
    composer.focus();

    if (composer.tagName === 'TEXTAREA' || composer.tagName === 'INPUT') {
      const proto = composer.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
      setter.call(composer, text);
      composer.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: text }));
      composer.dispatchEvent(new InputEvent('input',       { bubbles: true, inputType: 'insertText', data: text }));
    } else {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(composer);
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand('insertText', false, text);
      if (!ok) {
        composer.textContent = text;
        composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      }
    }

    setTimeout(() => {
      const sendBtn = document.querySelector(
        'button[data-perf-target="send"]:not([disabled]):not([data-quickchat-replacement]), ' +
        'button[aria-label="Send message"]:not([disabled]):not([data-quickchat-replacement])'
      );
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
      } else {
        composer.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true,
        }));
      }
    }, 100);
  }

  // A Model button is any tooltip-trigger that isn't the Mode button and has a
  // direct-child truncated span. Text content is intentionally ignored so the
  // match survives the label changing from "Model" to a selected model's name.
  function isModelButton(btn) {
    if (!btn || btn.tagName !== 'BUTTON') return false;
    if (btn.getAttribute('data-slot') !== 'tooltip-trigger') return false;
    if (btn.getAttribute('aria-label') === 'Mode') return false;
    return !!btn.querySelector(':scope > span.truncate');
  }

  function processModelButtons() {
    const shouldDeactivate = isChatMode() || isCodingSessionActive();

    // 1. Drop replacements if we're deactivating or the anchor is gone
    document.querySelectorAll('[data-quickchat-replacement]').forEach(rep => {
      if (shouldDeactivate || !rep._anchor || !rep._anchor.isConnected) rep.remove();
    });

    // 2. Restore original Model buttons if deactivating
    if (shouldDeactivate) {
      document.querySelectorAll('button[data-quickchat-hidden]').forEach(btn => {
        btn.removeAttribute('data-quickchat-hidden');
        btn.style.removeProperty('display');
      });
      return;
    }

    // 3. Agent mode: ensure replacements exist for hidden buttons
    document.querySelectorAll('button[data-quickchat-hidden]').forEach(btn => {
      if (!btn.isConnected) return;
      const next = btn.nextElementSibling;
      if (next && next.hasAttribute('data-quickchat-replacement')) return;
      const replacement = createQuickChatButton();
      replacement._anchor = btn;
      btn.parentNode?.insertBefore(replacement, btn.nextSibling);
    });

    // 4. Hide any new Model buttons and inject replacement
    document.querySelectorAll('button[data-slot="tooltip-trigger"]').forEach(btn => {
      if (!isModelButton(btn)) return;
      if (btn.hasAttribute('data-quickchat-hidden')) return;
      const r = btn.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      btn.setAttribute('data-quickchat-hidden', '');
      btn.style.setProperty('display', 'none', 'important');
      const replacement = createQuickChatButton();
      replacement._anchor = btn;
      btn.parentNode?.insertBefore(replacement, btn.nextSibling);
    });
  }

  let scheduled = false;
  function scheduleProcessModelButtons() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      processModelButtons();
    });
  }

  new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.type === 'characterData') {
        const parent = m.target.parentElement;
        if (parent?.closest?.('button[aria-label="Mode"]')) {
          scheduleProcessModelButtons();
          return;
        }
      } else {
        scheduleProcessModelButtons();
        return;
      }
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  scheduleProcessModelButtons();
})();