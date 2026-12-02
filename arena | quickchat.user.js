// ==UserScript==
// @name         Arena · Quick Chat
// @namespace    https://arena.ai/
// @version      1.7.0
// @description  Replaces the disabled "Model" button with a Quick Chat button that sends predefined messages. Closes the source Mode dropdown on open (and vice versa). Hides "No Changes" / diff badges. Disabled while the agent is responding.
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

    label: 'Quick Chat',
    streamingHint: 'Waiting for the agent to finish…',

    diffButton: 'button[aria-label^="Open diff with"]',
    noChangesText: 'No Changes',
    noChangesClassHints: ['h-[26px]', 'shrink-0'],

    phrases: [
      { 
        label: 'Next Step', 
        text: 'Continue, with the next unfinished step.',
        prompt: '',
      },
      { 
        label: 'Next Phase', 
        text: 'Continue and begin with the next phase.',
        prompt: '',
      },
      {
        label: 'What is the Next Step?',
        text: 'Read the design specification, roadmap, and the repository commits to determine the next logical step, that is not complete or has a issue/bug that makes it not function as intended, and needs fixed asap.',
        prompt: '',
      },
      {
        label: 'Optimize Feature',
        text: 'Check to see if the feature/code you are currently working on could be optimized, or improved',
        prompt: '',
      },
    ],
  };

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
    'git-branch-plus': `
      <path d="M6 3v12"/>
      <path d="M18 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
      <path d="M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
      <path d="M15 6a9 9 0 0 0-9 9"/>
      <path d="M18 15v6"/>
      <path d="M21 18h-6"/>
    `,
    'git-branch-minus': `
      <path d="M6 3v12"/>
      <path d="M18 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
      <path d="M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
      <path d="M15 6a9 9 0 0 0-9 9"/>
      <path d="M21 18h-6"/>
    `,
    'git-fork': `
      <circle cx="12" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <circle cx="18" cy="6" r="3"/>
      <path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/>
      <path d="M12 12v3"/>
    `,
    'git-merge': `
      <circle cx="18" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <path d="M6 21V9a9 9 0 0 0 9 9"/>
    `,
    'git-merge-conflict': `
      <path d="M12 6h4a2 2 0 0 1 2 2v7"/>
      <path d="M16 3l3 3-3 3"/>
      <path d="M8 18h4a2 2 0 0 0 2-2V9"/>
      <path d="M8 21l-3-3 3-3"/>
    `,
    'git-pull-request': `
      <circle cx="18" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <path d="M13 6h3a2 2 0 0 1 2 2v7"/>
      <line x1="6" x2="6" y1="9" y2="21"/>
    `,
    'git-pull-request-arrow': `
      <circle cx="5" cy="6" r="3"/>
      <path d="M5 9v12"/>
      <path d="m15 9-3-3 3-3"/>
      <path d="M12 6h5a2 2 0 0 1 2 2v7"/>
      <path d="M19 22v-3"/>
    `,
    'git-pull-request-closed': `
      <circle cx="6" cy="6" r="3"/>
      <path d="M6 9v12"/>
      <path d="m21 3-6 6"/>
      <path d="m21 9-6-6"/>
      <path d="M18 11.5V15"/>
      <circle cx="18" cy="18" r="3"/>
    `,
    'git-pull-request-create': `
      <circle cx="6" cy="6" r="3"/>
      <path d="M6 9v12"/>
      <path d="M13 6h3a2 2 0 0 1 2 2v3"/>
      <path d="M18 15v6"/>
      <path d="M21 18h-6"/>
    `,
    'git-pull-request-draft': `
      <circle cx="18" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <path d="M18 6V5"/>
      <path d="M18 11v-1"/>
      <path d="M6 9v12"/>
    `,
    'git-commit': `
      <circle cx="12" cy="12" r="3"/>
      <line x1="3" x2="9" y1="12" y2="12"/>
      <line x1="15" x2="21" y1="12" y2="12"/>
    `,
    'git-commit-vertical': `
      <circle cx="12" cy="12" r="3"/>
      <line x1="12" x2="12" y1="3" y2="9"/>
      <line x1="12" x2="12" y1="15" y2="21"/>
    `,
    'git-graph': `
      <circle cx="5" cy="6" r="3"/>
      <path d="M5 9v6"/>
      <circle cx="5" cy="18" r="3"/>
      <path d="M12 3v18"/>
      <circle cx="19" cy="6" r="3"/>
      <path d="M16 15.7A9 9 0 0 0 19 9"/>
    `,
    'git-compare': `
      <circle cx="18" cy="18" r="3"/>
      <circle cx="6" cy="6" r="3"/>
      <path d="M13 6h3a2 2 0 0 1 2 2v7"/>
      <path d="M11 18H8a2 2 0 0 1-2-2V9"/>
    `,
    'git-compare-arrows': `
      <circle cx="5" cy="6" r="3"/>
      <path d="M12 6h5a2 2 0 0 1 2 2v7"/>
      <path d="m15 9-3-3 3-3"/>
      <circle cx="19" cy="18" r="3"/>
      <path d="M12 18H7a2 2 0 0 1-2-2V9"/>
      <path d="m9 15 3 3-3 3"/>
    `,
    'folder-git': `
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
      <circle cx="12" cy="13" r="2"/>
      <path d="M14 13h3"/>
      <path d="M7 13h3"/>
    `,
    'folder-git-2': `
      <path d="M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v3"/>
      <circle cx="13" cy="12" r="2"/>
      <path d="M18 19c-2.8 0-5-2.2-5-5v8"/>
      <circle cx="20" cy="19" r="2"/>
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
    'file-code': `
      <path d="M10 12.5 8 15l2 2.5"/>
      <path d="m14 12.5 2 2.5-2 2.5"/>
      <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/>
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

  const HIDDEN_CLASS = 'arena-quickchat-hide';
  const DISABLED_CLASSES = ['opacity-50', 'cursor-not-allowed', 'pointer-events-none'];
  const log = (...a) => console.log('[QuickChat]', ...a);

  /* ─────────────────────────── state ──────────────────────────── */
  let quickBtn = null;
  let popover = null;
  let chatIconSVG = null;

  let sourceObserver = null;
  let watchedSource = null;
  let openingQuickChat = false;   // guards the synthetic Escape during open

  /* ─────────────── hide "no changes" / diff badges ────────────── */
  function hideOccluders() {
    document.querySelectorAll('span').forEach((el) => {
      if (el.childElementCount !== 0) return;
      if (el.textContent.trim() !== CONFIG.noChangesText) return;
      if (!CONFIG.noChangesClassHints.every((c) => el.classList.contains(c))) return;
      if (!el.classList.contains(HIDDEN_CLASS)) {
        el.classList.add(HIDDEN_CLASS);
        log('hid "No Changes" badge');
      }
    });
    document.querySelectorAll(CONFIG.diffButton).forEach((el) => {
      if (!el.classList.contains(HIDDEN_CLASS)) {
        el.classList.add(HIDDEN_CLASS);
        log('hid diff button:', el.getAttribute('aria-label'));
      }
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
      if (popover && popover.style.display !== 'none') hidePopover();
    } else if (quickBtn.getAttribute('data-streaming') === '1') {
      quickBtn.removeAttribute('aria-disabled');
      quickBtn.removeAttribute('data-streaming');
      quickBtn.classList.remove(...DISABLED_CLASSES);
      quickBtn.removeAttribute('title');
    }
  }

  /* ─────────────────── mutual exclusion ───────────────────────── *
   * If the source Mode dropdown is open, close it (via Escape so   *
   * Radix's own close lifecycle runs) before we show Quick Chat.   *
   * ─────────────────────────────────────────────────────────────── */
  function closeSourceIfOpen() {
    const src = document.querySelector(CONFIG.sourceButton);
    if (!src) return;
    if (src.getAttribute('aria-expanded') !== 'true' &&
        src.getAttribute('data-state') !== 'open') return;

    openingQuickChat = true;
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', code: 'Escape', keyCode: 27, which: 27,
      bubbles: true, cancelable: true,
    }));
    openingQuickChat = false;
    log('closed source dropdown');
  }

  // Watch the source button so we also close Quick Chat if the user
  // opens the source via keyboard or the app does so programmatically.
  function watchSource() {
    const src = document.querySelector(CONFIG.sourceButton);
    if (!src) return;
    if (src === watchedSource && sourceObserver) return;

    if (sourceObserver) sourceObserver.disconnect();
    watchedSource = src;
    sourceObserver = new MutationObserver(() => {
      const open =
        src.getAttribute('aria-expanded') === 'true' ||
        src.getAttribute('data-state') === 'open';
      if (open && popover && popover.style.display !== 'none') {
        hidePopover();
        log('closed quickchat (source opened)');
      }
    });
    sourceObserver.observe(src, {
      attributes: true,
      attributeFilter: ['aria-expanded', 'data-state'],
    });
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

  /* ─────────────────────── global styles ──────────────────────── */
  const styleEl = document.createElement('style');
  styleEl.textContent = `.${HIDDEN_CLASS}{display:none!important}`;
  document.head.appendChild(styleEl);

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

  /* ─────────────────────── popover clone ──────────────────────── */
  function buildPopover(source) {
    const id = source.getAttribute('aria-controls');
    const panel = id && document.getElementById(id);
    if (!panel) return null;

    const wrapper = panel.closest('[data-radix-popper-content-wrapper]') || panel.parentElement;
    const clone = wrapper.cloneNode(true);

    clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    clone.querySelectorAll('[aria-labelledby]').forEach((el) => el.removeAttribute('aria-labelledby'));
    clone.querySelectorAll('[data-radix-collection-item]').forEach((el) => el.removeAttribute('data-radix-collection-item'));
    clone.removeAttribute('data-mode-selector');

    Object.assign(clone.style, {
      position: 'fixed', left: '0px', top: '0px',
      transform: 'none', display: 'none', zIndex: '9999',
    });

    const innerPanel = clone.querySelector('[role="listbox"]');
    if (innerPanel) {
      innerPanel.setAttribute('data-side', 'bottom');
      innerPanel.setAttribute('data-state', 'closed');
      innerPanel.removeAttribute('data-mode-selector');
    }

    const viewport = clone.querySelector('[data-radix-select-viewport]');
    if (viewport) {
      Object.assign(viewport.style, {
        height: 'auto', minWidth: '0', flex: '0 0 auto', overflow: 'hidden',
      });
    }

    const templateItem = viewport?.querySelector('[role="option"]');
    if (!templateItem) return null;

    if (!chatIconSVG) {
      const iconEl = templateItem.querySelector('svg');
      if (iconEl) { chatIconSVG = iconEl.cloneNode(true); log('captured chat icon'); }
    }

    const group = viewport.querySelector('[role="group"]') || viewport;
    group.querySelectorAll('[role="option"]').forEach((o) => o.remove());

    CONFIG.phrases.forEach((phrase) => {
      const row = templateItem.cloneNode(true);
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      row.setAttribute('data-state', 'unchecked');

      const subtitle = phrase.desc ?? phrase.text ?? '';

      const title = row.querySelector('p.body-base') || row.querySelector('.flex-col > p:first-child');
      if (title) title.textContent = phrase.label;

      const desc = row.querySelector('p.body-sm') || row.querySelector('.flex-col > p:nth-child(2)');
      if (desc) {
        if (subtitle) {
          desc.textContent = subtitle;
          desc.style.fontSize = '11px';        // ← add these
          desc.style.lineHeight = '1.35';
        } else desc.remove();
      }

      const iconSlot = row.querySelector('svg');
      if (iconSlot) iconSlot.replaceWith(makeIcon(phrase.icon));
      else if (phrase.icon) row.querySelector('.flex')?.appendChild(makeIcon(phrase.icon));

      row.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isStreaming()) return;
        hidePopover();
        sendMessage(phrase.prompt?.trim() || phrase.text?.trim() || phrase.label?.trim());
      });

      group.appendChild(row);
    });

    return clone;
  }

  /* ───────────────────── quick chat trigger ───────────────────── */
  function buildQuickButton(source) {
    const btn = source.cloneNode(true);
    btn.setAttribute('aria-label', CONFIG.label);
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('data-state', 'closed');
    btn.removeAttribute('aria-controls');

    const span = btn.querySelector('span');
    if (chatIconSVG) {
      const icon = chatIconSVG.cloneNode(true);
      icon.setAttribute('class', 'size-4 flex-none');
      if (span) span.replaceChildren(icon);
      else btn.insertBefore(icon, btn.firstChild);
    } else if (span) {
      const labelEl = span.querySelector('p') || span;
      labelEl.textContent = CONFIG.label;
    }
    return btn;
  }

  function refreshButtonIcon() {
    if (!quickBtn || !chatIconSVG || !quickBtn.isConnected) return;
    const span = quickBtn.querySelector('span');
    if (!span || span.querySelector('svg')) return;
    const icon = chatIconSVG.cloneNode(true);
    icon.setAttribute('class', 'size-4 flex-none');
    span.replaceChildren(icon);
    log('button icon applied');
  }

  /* ────────────────────────── popover ─────────────────────────── */
  function positionPopover() {
    if (!popover || !quickBtn) return;
    if (popover.style.display === 'none') return;

    const btn = quickBtn.getBoundingClientRect();
    const pr  = popover.getBoundingClientRect();

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 6;

    let left = btn.left;
    if (left + pr.width > vw - margin) left = vw - pr.width - margin;
    if (left < margin) left = margin;

    let top = btn.bottom + gap;
    if (top + pr.height > vh - margin) {
      const above = btn.top - pr.height - gap;
      if (above >= margin) top = above;
      else top = Math.max(margin, vh - pr.height - margin);
    }

    popover.style.position = 'fixed';
    popover.style.top  = `${top}px`;
    popover.style.left = `${left}px`;
  }

  function showPopover() {
    if (!popover || isStreaming()) return;
    closeSourceIfOpen();               // ← exclusivity: close source first
    popover.style.display = '';
    positionPopover();
    popover.querySelector('[role="listbox"]')?.setAttribute('data-state', 'open');
    quickBtn?.setAttribute('aria-expanded', 'true');
    quickBtn?.setAttribute('data-state', 'open');
  }

  function hidePopover() {
    if (!popover) return;
    popover.style.display = 'none';
    popover.querySelector('[role="listbox"]')?.setAttribute('data-state', 'closed');
    quickBtn?.setAttribute('aria-expanded', 'false');
    quickBtn?.setAttribute('data-state', 'closed');
  }

  /* ────────────────────────── mount ───────────────────────────── */
  function findDisabledButton() {
    return [...document.querySelectorAll(CONFIG.disabledButton)]
      .find((b) => b.textContent.trim().startsWith(CONFIG.disabledTextHint));
  }

  function tryClonePopover(source) {
    const p = buildPopover(source);
    if (!p) return false;
    popover = p;
    popover.id = 'quickchat-popover';
    document.body.appendChild(popover);
    return true;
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
        if (!popover || popover.style.display === 'none') showPopover();
        else hidePopover();
      });
    }
    if (!quickBtn.isConnected || !disabled.parentElement.contains(quickBtn)) {
      disabled.parentElement.insertBefore(quickBtn, disabled.nextSibling);
    }

    refreshButtonIcon();
    watchSource();

    if (popover && !popover.isConnected) popover = null;

    if (!popover) {
      if (!isStreaming()) {
        if (!tryClonePopover(source)) {
          source.click();
          setTimeout(() => {
            if (isStreaming()) return;
            tryClonePopover(source);
            source.click();
            refreshButtonIcon();
            applyStreamingState();
          }, 120);
        }
      }
    } else if (!popover.isConnected) {
      document.body.appendChild(popover);
    }

    applyStreamingState();
  }

  /* ───────────────────── global listeners ─────────────────────── */
  document.addEventListener('click', (e) => {
    if (!popover || popover.style.display === 'none') return;
    if (!popover.contains(e.target) && !quickBtn?.contains(e.target)) hidePopover();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !openingQuickChat) hidePopover();
  });
  window.addEventListener('scroll', positionPopover, true);
  window.addEventListener('resize', positionPopover);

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