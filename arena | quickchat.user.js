// ==UserScript==
// @name         Arena · Quick Chat
// @namespace    https://arena.ai/
// @version      2.0.0
// @description  Replaces the disabled "Model" button with a Quick Chat button that opens the prompt picker in the chat region.
// @match        https://arena.ai/agent/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  /* ─────────────────────────── CONFIG ─────────────────────────── */
  const CONFIG = {
    disabledButton: 'button[aria-disabled="true"][data-slot="tooltip-trigger"]',
    disabledTextHint: 'Model',
    sourceButton: 'button[role="combobox"][aria-label="Mode"]',
    input: '.tiptap.ProseMirror[contenteditable="true"]',
    sendButton: 'button[data-perf-target="send"][aria-label="Send message"]',
    stopButton: 'button[data-perf-target="send"][aria-label="Stop generating"]',
    pickerContainer: '.mx-auto.w-full.max-w-3xl',

    label: 'Quick Chat',
    streamingHint: 'Waiting for the agent to finish…',

    diffButton: 'button[aria-label^="Open diff with"]',
    noChangesText: 'No Changes',
    noChangesClassHints: ['h-[26px]', 'shrink-0'],

    // Prompt items. `category` is required for grouping (contiguous runs).
    phrases: [
      { label: 'Next Step',  category: 'Progress',
        text: 'Continue, with the next unfinished step.',
        icon: 'zap' },
      { label: 'Next Phase', category: 'Progress',
        text: 'Continue and begin with the next phase.',
        icon: 'workflow' },
      { label: 'What is the Next Step?', category: 'Planning',
        text: 'Read the design specification, roadmap, and the repository commits to determine the next logical step, that is not complete or has a issue/bug that makes it not function as intended, and needs fixed asap.',
        icon: 'search' },
      { label: 'Optimize Feature', category: 'Refactor',
        text: 'Check to see if the feature/code you are currently working on could be optimized, or improved',
        icon: 'sparkles' },
    ],
  };

  /* ────────────────────── PICKER OPTIONS ──────────────────────── *
   * Mirrors ShowPromptPickerOptions. Override per-call if needed.   *
   * ────────────────────────────────────────────────────────────── */
  const PICKER_OPTIONS = {
    title: CONFIG.label,          // "Quick Chat"
    maxListHeight: 320,           // matches picker default
    groupByCategory: true,
    stickyCategories: false,      // matches picker default
  };

  /* ─────────────────────── PROMPTS ────────────────────────────── *
   * The picker references `PROMPTS` directly. Alias to config.    *
   * ────────────────────────────────────────────────────────────── */
  const PROMPTS = CONFIG.phrases;

  /* ─────────────────────────── ICONS ──────────────────────────── */
  const ICONS = {
    github: `
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/>
      <path d="M9 18c-4.51 2-5-2-7-2"/>
    `,
    'git-branch': `
      <line x1="6" x2="6" y1="3" y2="15"/>
      <circle cx="18" cy="6" r="3"/>
      <circle cx="6" cy="18" r="3"/>
      <path d="M18 9a9 9 0 0 1-9 9"/>
    `,
    'git-pull-request': `
      <circle cx="18" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <path d="M13 6h3a2 2 0 0 1 2 2v7"/>
      <line x1="6" x2="6" y1="9" y2="21"/>
    `,
    workflow: `
      <rect width="8" height="8" x="3" y="3" rx="2"/>
      <path d="M7 11v4a2 2 0 0 0 2 2h4"/>
      <rect width="8" height="8" x="13" y="13" rx="2"/>
    `,
    code: `
      <polyline points="16 18 22 12 16 6"/>
      <polyline points="8 6 2 12 8 18"/>
    `,
    terminal: `
      <polyline points="4 17 10 11 4 5"/>
      <line x1="12" x2="20" y1="19" y2="19"/>
    `,
    sparkles: `
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
    `,
    bug: `
      <path d="m8 2 1.88 1.88"/>
      <path d="M14.12 3.88 16 2"/>
      <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/>
      <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/>
      <path d="M12 20v-9"/>
      <path d="M6.53 9C4.6 8.8 3 7.1 3 5"/>
      <path d="M6 13H2"/>
      <path d="M3 21c0-2.1 1.7-3.9 3.8-4"/>
      <path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/>
      <path d="M22 13h-4"/>
      <path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>
    `,
    'message-square': `
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    `,
    search: `
      <circle cx="11" cy="11" r="8"/>
      <path d="m21 21-4.3-4.3"/>
    `,
    zap: `
      <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>
    `,
  };

  const QUICK_CHAT_ICON = `
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    <path d="M8 10h.01"/>
    <path d="M12 10h.01"/>
    <path d="M16 10h.01"/>
  `;

  const HIDDEN_CLASS = 'arena-quickchat-hide';
  const DISABLED_CLASSES = ['opacity-50', 'cursor-not-allowed', 'pointer-events-none'];
  const log = (...a) => console.log('[QuickChat]', ...a);

  /* ─────────────────────────── state ──────────────────────────── */
  let quickBtn = null;
  let pickerState = null;   // { container, savedChildren, host }

  /* ─────────────── hide "no changes" / diff badges ────────────── */
  function hideOccluders() {
    document.querySelectorAll('span').forEach((el) => {
      if (el.childElementCount !== 0) return;
      if (el.textContent.trim() !== CONFIG.noChangesText) return;
      if (!CONFIG.noChangesClassHints.every((c) => el.classList.contains(c))) return;
      if (!el.classList.contains(HIDDEN_CLASS)) {
        el.classList.add(HIDDEN_CLASS);
      }
    });
    document.querySelectorAll(CONFIG.diffButton).forEach((el) => {
      el.classList.add(HIDDEN_CLASS);
    });
  }

  /* ─────────────────────── streaming detection ────────────────── */
  function isStreaming() {
    return !!document.querySelector(CONFIG.stopButton);
  }

  function applyStreamingState() {
    if (!quickBtn || !quickBtn.isConnected) return;
    const streaming = isStreaming();
    if (streaming) {
      quickBtn.setAttribute('aria-disabled', 'true');
      quickBtn.setAttribute('data-streaming', '1');
      quickBtn.classList.add(...DISABLED_CLASSES);
      quickBtn.title = CONFIG.streamingHint;
      if (pickerState) dismissPicker();
    } else if (quickBtn.getAttribute('data-streaming') === '1') {
      quickBtn.removeAttribute('aria-disabled');
      quickBtn.removeAttribute('data-streaming');
      quickBtn.classList.remove(...DISABLED_CLASSES);
      quickBtn.removeAttribute('title');
    }
  }

  /* ─────────────────────── mutual exclusion ───────────────────── */
  function closeSourceIfOpen() {
    const src = document.querySelector(CONFIG.sourceButton);
    if (!src) return;
    if (src.getAttribute('aria-expanded') !== 'true' &&
        src.getAttribute('data-state') !== 'open') return;
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', code: 'Escape', keyCode: 27, which: 27,
      bubbles: true, cancelable: true,
    }));
  }

  /* ─────────────────── icon factory helpers ───────────────────── */
  function makeIcon(name) {
    if (!name || !ICONS[name]) {
      const span = document.createElement('span');
      span.className = 'size-5 flex-none';
      return span;
    }
    const tpl = document.createElement('template');
    tpl.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg"
           width="1.5em" height="1.5em"
           viewBox="0 0 24 24"
           fill="none" stroke="currentColor"
           stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
           class="text-text-secondary size-5 flex-none"
           aria-hidden="true">${ICONS[name]}</svg>`;
    return tpl.content.firstElementChild;
  }

  /* ─────────────── picker row builders (helpers) ──────────────── *
   * The picker calls buildItem(item, idx) and buildCategoryRow().  *
   * ────────────────────────────────────────────────────────────── */
  function buildItem(item, idx) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', 'false');
    btn.dataset.promptIndex = String(idx);
    btn.className =
      'group flex w-full items-start gap-3 px-3 py-2.5 text-left ' +
      'hover:bg-surface-tertiary focus:bg-surface-tertiary ' +
      'focus-visible:outline-none transition-colors';

    btn.appendChild(makeIcon(item.icon));

    const textCol = document.createElement('div');
    textCol.className = 'flex min-w-0 flex-1 flex-col gap-0.5';

    const label = document.createElement('span');
    label.className = 'text-sm font-medium text-text-primary leading-tight';
    label.textContent = item.label;
    textCol.appendChild(label);

    if (item.text && item.text !== item.label) {
      const desc = document.createElement('span');
      desc.className = 'text-xs text-text-tertiary';
      desc.style.display = '-webkit-box';
      desc.style.webkitLineClamp = '2';
      desc.style.webkitBoxOrient = 'vertical';
      desc.style.overflow = 'hidden';
      desc.textContent = item.text;
      textCol.appendChild(desc);
    }

    btn.appendChild(textCol);
    return btn;
  }

  function buildCategoryRow(category, sticky) {
    const el = document.createElement('div');
    el.className =
      'text-[11px] font-medium uppercase tracking-wide text-text-tertiary ' +
      'bg-surface-primary px-3 pt-2 pb-1';
    if (sticky) {
      el.style.position = 'sticky';
      el.style.top = '0';
      el.style.zIndex = '1';
    }
    el.textContent = category;
    return el;
  }

  /* ─────────────────────── global styles ──────────────────────── */
  const styleEl = document.createElement('style');
  styleEl.textContent = `.${HIDDEN_CLASS}{display:none!important}`;
  document.head.appendChild(styleEl);

  /* ═══════════════════════════════════════════════════════════════ *
   *  showPromptPicker(options)                                    *
   *  Ported from TS. Returns Promise<PromptPickerResult>.         *
   *  { item, dismissedBy: 'selection'|'escape'|'close-button'|     *
   *                       'backdrop' }                            *
   * ═══════════════════════════════════════════════════════════════ */
  function showPromptPicker(options = {}) {
    const {
      mountTo = document.body,
      title = 'Insert prompt',
      maxListHeight = 320,
      groupByCategory = true,
      stickyCategories = false,
    } = options;

    const panel = document.createElement('div');
    panel.tabIndex = -1;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    panel.className =
      'border-border-medium bg-surface-secondary w-full rounded-md border outline-none rounded-t-none shadow-none';

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between px-3 py-2.5';

    const titleEl = document.createElement('span');
    titleEl.className = 'body-sm font-book text-text-primary leading-4';
    titleEl.textContent = title;

    const headerRight = document.createElement('div');
    headerRight.className = 'text-text-muted flex items-center gap-1';

    const kbd = document.createElement('kbd');
    kbd.className = 'mono-caption hidden leading-none sm:inline';
    kbd.textContent = 'Esc';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close prompt picker');
    closeBtn.className =
      'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[4px] text-sm font-normal hover:bg-surface-tertiary hover:text-text-primary size-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-interactive-active';
    closeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.75827 17.2426L12.0009 12M17.2435 6.75736L12.0009 12M12.0009 12L6.75827 6.75736M12.0009 12L17.2435 17.2426"/></svg>`;

    headerRight.append(kbd, closeBtn);
    header.append(titleEl, headerRight);

    const list = document.createElement('div');
    list.setAttribute('role', 'listbox');
    list.style.maxHeight = `${maxListHeight}px`;
    list.className =
      'border-border-faint bg-surface-primary mx-3 mb-3 overflow-y-auto overscroll-contain rounded-md border [scrollbar-width:thin]' +
      (groupByCategory && !stickyCategories ? ' divide-y divide-border-faint' : '') +
      (groupByCategory && stickyCategories ? ' divide-y-0' : '');

    if (groupByCategory) {
      let lastCategory = null;
      PROMPTS.forEach((item, idx) => {
        const category = item.category || 'General';
        if (category !== lastCategory) {
          list.appendChild(buildCategoryRow(category, stickyCategories));
          lastCategory = category;
        }
        list.appendChild(buildItem(item, idx));
      });
    } else {
      PROMPTS.forEach((item, idx) => list.appendChild(buildItem(item, idx)));
    }

    panel.append(header, list);
    mountTo.appendChild(panel);
    panel.focus({ preventScroll: true });

    const buttons = Array.from(list.querySelectorAll('button[data-prompt-index]'));

    return new Promise((resolve) => {
      const cleanup = () => {
        document.removeEventListener('keydown', onKeyDown, true);
        closeBtn.removeEventListener('click', onClose);
        buttons.forEach((b) => b.removeEventListener('click', onSelect));
        panel.removeEventListener('click', onBackdrop);
        panel.remove();
      };

      const finish = (item, dismissedBy) => {
        cleanup();
        resolve({ item, dismissedBy });
      };

      const onSelect = (e) => {
        const btn = e.currentTarget;
        const idx = Number(btn.dataset.promptIndex);
        const item = PROMPTS[idx];
        if (item) finish(item, 'selection');
      };

      const onClose = () => finish(null, 'close-button');

      const onBackdrop = (e) => {
        if (!panel.contains(e.target)) finish(null, 'backdrop');
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(null, 'escape');
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const idx = buttons.indexOf(document.activeElement);
          if (idx !== -1) {
            e.preventDefault();
            const dir = e.key === 'ArrowDown' ? 1 : -1;
            buttons[(idx + dir + buttons.length) % buttons.length].focus();
          }
        }
      };

      buttons.forEach((b) => b.addEventListener('click', onSelect));
      closeBtn.addEventListener('click', onClose);
      document.addEventListener('keydown', onKeyDown, true);
      panel.addEventListener('click', onBackdrop);
    });
  }

  /* ───────────────── picker: open / close / dismiss ───────────── */
  async function openPicker(overrides = {}) {
    if (pickerState) return;

    const container = document.querySelector(CONFIG.pickerContainer);
    if (!container) return log('picker container not found');

    closeSourceIfOpen();

    const savedChildren = [...container.children].map((node) => {
      node.classList.add(HIDDEN_CLASS);
      return node;
    });

    const host = document.createElement('div');
    host.id = 'quickchat-picker-host';
    container.appendChild(host);

    pickerState = { container, savedChildren, host };

    quickBtn?.setAttribute('aria-expanded', 'true');
    quickBtn?.setAttribute('data-state', 'open');

    let result = null;
    try {
      result = await showPromptPicker({
        mountTo: host,
        ...PICKER_OPTIONS,
        ...overrides,
      });
    } finally {
      closePicker();
      if (result && result.item && result.dismissedBy === 'selection') {
        sendMessage(result.item.text ?? result.item.label);
      }
    }
  }

  // Ask the picker to close itself (via its own Escape handler) so its
  // promise resolves cleanly. Do NOT call closePicker() directly from
  // outside openPicker — that leaves the promise hanging.
  function dismissPicker() {
    if (!pickerState) return;
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', code: 'Escape', keyCode: 27, which: 27,
      bubbles: true, cancelable: true,
    }));
  }

  function closePicker() {
    if (!pickerState) return;
    const { container, savedChildren, host } = pickerState;

    if (host.parentElement === container) container.removeChild(host);
    savedChildren.forEach((node) => {
      if (node.isConnected) node.classList.remove(HIDDEN_CLASS);
    });

    pickerState = null;
    quickBtn?.setAttribute('aria-expanded', 'false');
    quickBtn?.setAttribute('data-state', 'closed');
    log('picker closed');
  }

  /* ──────────────── editor write (ProseMirror-safe) ───────────── */
  function setEditorText(editor, text) {
    editor.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(editor);
    sel.removeAllRanges();
    sel.addRange(range);

    const ok = document.execCommand('insertText', false, text);
    if (ok && editor.textContent.includes(text)) return;

    editor.textContent = '';
    const p = document.createElement('p');
    p.setAttribute('dir', 'auto');
    p.textContent = text;
    editor.appendChild(p);

    const r = document.createRange();
    r.selectNodeContents(editor);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);

    editor.dispatchEvent(new InputEvent('beforeinput', {
      bubbles: true, inputType: 'insertText', data: text,
    }));
    editor.dispatchEvent(new InputEvent('input', {
      bubbles: true, inputType: 'insertText', data: text,
    }));
  }

  /* ───────────────────────────── send ─────────────────────────── */
  async function sendMessage(text) {
    if (isStreaming()) return log('agent is responding; send aborted');
    const editor = document.querySelector(CONFIG.input);
    if (!editor) return log('editor not found');

    setEditorText(editor, text);
    await new Promise((r) => setTimeout(r, 80));
    if (isStreaming()) return log('agent started responding; send aborted');

    const btn = document.querySelector(CONFIG.sendButton);
    if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') {
      btn.click();
      return;
    }
    editor.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
      bubbles: true, cancelable: true,
    }));
  }

  /* ───────────────────── quick chat trigger ───────────────────── */
  function buildQuickButton(source) {
    const btn = source.cloneNode(true);
    btn.setAttribute('aria-label', CONFIG.label);
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('data-state', 'closed');
    btn.removeAttribute('aria-controls');

    const span = btn.querySelector('span');
    if (span) {
      const tpl = document.createElement('template');
      tpl.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg"
             width="1.5em" height="1.5em"
             viewBox="0 0 24 24"
             fill="none" stroke="currentColor"
             stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
             class="size-4 flex-none"
             aria-hidden="true">${QUICK_CHAT_ICON}</svg>`;
      span.replaceChildren(tpl.content.firstElementChild);
    }
    return btn;
  }

  /* ────────────────────────── mount ───────────────────────────── */
  function findDisabledButton() {
    return [...document.querySelectorAll(CONFIG.disabledButton)]
      .find((b) => b.textContent.trim().startsWith(CONFIG.disabledTextHint));
  }

  function mount() {
    hideOccluders();

    const source = document.querySelector(CONFIG.sourceButton);
    const disabled = findDisabledButton();
    if (!source || !disabled) return;

    disabled.classList.add(HIDDEN_CLASS);

    if (!quickBtn) {
      quickBtn = buildQuickButton(source);
      quickBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isStreaming()) return;
        if (pickerState) dismissPicker();
        else openPicker();
      });
    }
    if (!quickBtn.isConnected || !disabled.parentElement.contains(quickBtn)) {
      disabled.parentElement.insertBefore(quickBtn, disabled.nextSibling);
    }

    applyStreamingState();
  }

  /* ───────────────────── global listeners ─────────────────────── */
  document.addEventListener('keydown', (e) => {
    // Fallback: picker catches Escape in capture phase, so this usually
    // never fires — but if the picker somehow unmounted first, still
    // clean up UI rather than leaving a ghost host div.
    if (e.key === 'Escape' && pickerState) closePicker();
  });

  new MutationObserver(() => {
    if (pickerState && !pickerState.container.isConnected) {
      pickerState = null;
      log('picker container gone — state cleared');
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* ─────────────────── SPA re-mount loop ──────────────────────── */
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      mount();
      applyStreamingState();
    });
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-label', 'data-perf-target', 'aria-disabled'],
  });

  setInterval(() => { mount(); applyStreamingState(); }, 250);

  mount();
})();