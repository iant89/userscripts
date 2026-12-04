// ==UserScript==
// @name         Arena · Quick Chat
// @namespace    https://arena.ai/
// @version      2.4.4
// @updateURL    https://raw.githubusercontent.com/iant89/userscripts/refs/heads/main/arena%20%7C%20quickchat.user.js
// @downloadURL  https://raw.githubusercontent.com/iant89/userscripts/refs/heads/main/arena%20%7C%20quickchat.user.js
// @description  Replaces the disabled "Model" button with a Quick Chat button that opens the prompt picker, inline $[Field] form, and prompt manager in place of the chat panel.
// @match        https://arena.ai/agent/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant       GM_setValue
// @grant        GM_info
// ==/UserScript==
(function() {
	'use strict';

  
function showUpdateBanner(oldVer, newVer) {
    const inject = () => {
      const host = document.createElement('div');
      // Reset host styles and keep it pinned above page layers
      host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; width: 100%; z-index: 2147483647;';

      const shadow = host.attachShadow({ mode: 'closed' });

      const style = document.createElement('style');
      style.textContent = `
        .banner {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
          box-sizing: border-box;
          background-color: #1e293b;
          color: #f8fafc;
          padding: 10px 16px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 14px;
          line-height: 1.4;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        }
        button {
          all: unset;
          color: #94a3b8;
          font-size: 16px;
          cursor: pointer;
          padding: 0 4px;
          line-height: 1;
        }
        button:hover {
          color: #f8fafc;
        }
      `;

      const banner = document.createElement('div');
      banner.className = 'banner';

      const message = document.createElement('span');
      message.textContent = `${GM_info.script.name} updated from v${oldVer} to v${newVer}.`;

      const closeBtn = document.createElement('button');
      closeBtn.textContent = '✕';
      closeBtn.setAttribute('aria-label', 'Close update notification');
      closeBtn.onclick = () => host.remove();

      banner.append(message, closeBtn);
      shadow.append(style, banner);
      document.documentElement.appendChild(host);
    };

    if (document.documentElement) {
      inject();
    } else {
      window.addEventListener('DOMContentLoaded', inject, { once: true });
    }
  }

  const currentVersion = GM_info.script.version;
  const lastVersion = GM_getValue('last_version', null);

  if (lastVersion && lastVersion !== currentVersion) {
    showUpdateBanner(lastVersion, currentVersion);
  }

  GM_setValue('last_version', currentVersion);
//})();

	['gesturestart', 'gesturechange', 'gestureend'].forEach(type => {
		document.addEventListener(type, e => e.preventDefault(), { passive: false });
	});
	
	
const style = document.createElement('style');
style.textContent = `
  input,
  textarea,
  select {
    font-size: 16px !important;
  }
`;
document.head.appendChild(style);
/*
	
	function resetViewportZoom() {
		if (window.visualViewport && window.visualViewport.scale <= 1) {
			return;
		}
		let meta = document.querySelector('meta[name="viewport"]');
		if (!meta) {
			meta = document.createElement('meta');
			meta.name = 'viewport';
			document.head.appendChild(meta);
		}
		const original =
			meta.getAttribute('content') || 'width=device-width, initial-scale=1';
		const cleaned = original
			.replace(/\bmaximum-scale\s*=\s*[^,]+,?/gi, '')
			.replace(/,\s*$/, '');
		meta.setAttribute('content', `${cleaned}, maximum-scale=1`);
		setTimeout(() => {
			meta.setAttribute('content', original);
		}, 150);
	}

	document.addEventListener('focusout', () => {
		setTimeout(() => {
			const active = document.activeElement;
			if (!active || active === document.body) {
				resetViewportZoom();
			}
		}, 50);
	});
*/
	
	
	document.addEventListener('focusout', (e) => {
  // 1. Only run when leaving a form field
  if (!e.target.matches('input, textarea, select')) return;

  // 2. Skip if focus is moving directly to another form field
  if (e.relatedTarget && e.relatedTarget.matches('input, textarea, select')) return;

  // 3. Only reset if the page is actually zoomed in
  if (!window.visualViewport || window.visualViewport.scale <= 1) return;

  const viewport = document.querySelector('meta[name="viewport"]');
  if (!viewport) return;

  const originalContent = viewport.getAttribute('content') || 'width=device-width, initial-scale=1';
  const cleanContent = originalContent.replace(/,?\s*maximum-scale=[^,]+/gi, '');

  // Temporarily enforce maximum-scale=1 to trigger Safari's zoom reset
  viewport.setAttribute('content', `${cleanContent}, maximum-scale=1`);

  // Restore original viewport settings on the next frame
  requestAnimationFrame(() => {
    viewport.setAttribute('content', originalContent);
  });
});

	const log = (...a) => console.log('[QuickChat]', ...a);

	/* ─────────────────── encoded prompt helpers ─────────────────── */
	const LARGE_PROMPT_THRESHOLD = 500;
	const PROMPTS_STORAGE_KEY = 'arena-quickchat-prompts';

	const ENCODED_PROMPTS = {
		'ROADMAP_RECONCILIATION': 'UGVyZm9ybSBhIFJvYWRtYXAgUmVjb25jaWxpYXRpb24gQXVkaXQgb2YgdGhpcyBwcm9qZWN0LiAgWW91ciBnb2FsIGlzIHRvIGRldGVybWluZSB0aGUgcHJvamVjdOKAmXMgYWN0dWFsIGltcGxlbWVudGF0aW9uIHN0YXRlIGFuZCByZWJ1aWxkIFJPQURNQVAubWQgc28gdGhhdCBpdCBhY2N1cmF0ZWx5IHJlZmxlY3RzIHdoYXQgaGFzIGJlZW4gY29tcGxldGVkLCB3aGF0IHJlbWFpbnMsIHdoYXQgaXMgYmxvY2tlZCwgYW5kIHdoYXQgc2hvdWxkIGhhcHBlbiBuZXh0LiAgMS4gQXVkaXQgdGhlIEV4aXN0aW5nIFByb2plY3QgIFRob3JvdWdobHkgaW5zcGVjdCB0aGUgY29kZWJhc2UsIGRvY3VtZW50YXRpb24sIGNvbmZpZ3VyYXRpb24sIHRlc3RzLCBzY3JpcHRzLCBpc3N1ZXMsIFRPRE9zLCBhbmQgZXhpc3RpbmcgUk9BRE1BUC5tZC4gIERvIG5vdCBhc3N1bWUgdGhhdCBkb2N1bWVudGF0aW9uIG9yIHJvYWRtYXAgaXRlbXMgYXJlIGNvcnJlY3QuIFRyZWF0IHRoZSBjb2RlYmFzZSBhcyB0aGUgcHJpbWFyeSBzb3VyY2Ugb2YgdHJ1dGggYW5kIHZlcmlmeSBjbGFpbXMgYWdhaW5zdCB0aGUgYWN0dWFsIGltcGxlbWVudGF0aW9uLiAgMi4gSWRlbnRpZnkgR2FwcyAgRmluZCBhbmQgZG9jdW1lbnQ6ICAqIE1pc3NpbmcgcmVxdWlyZW1lbnRzICogUGFydGlhbGx5IGltcGxlbWVudGVkIHJlcXVpcmVtZW50cyAqIEltcGxlbWVudGVkIGJ1dCB1bnZlcmlmaWVkIGZ1bmN0aW9uYWxpdHkgKiBNaXNzaW5nIHRlc3RzICogTWlzc2luZyBlcnJvciBoYW5kbGluZyAqIE1pc3NpbmcgZWRnZSBjYXNlcyAqIEZhaWx1cmUgYW5kIHJlY292ZXJ5IHNjZW5hcmlvcyAqIFNlY3VyaXR5IG9yIHJlbGlhYmlsaXR5IGdhcHMgKiBBcmNoaXRlY3R1cmFsIGluY29uc2lzdGVuY2llcyAqIERlYWQgb3Igb2Jzb2xldGUgcm9hZG1hcCBpdGVtcyAqIFJlcXVpcmVtZW50cyB0aGF0IGNvbmZsaWN0IHdpdGggdGhlIGN1cnJlbnQgaW1wbGVtZW50YXRpb24gKiBVbmRvY3VtZW50ZWQgZnVuY3Rpb25hbGl0eSBhbHJlYWR5IHByZXNlbnQgaW4gdGhlIGNvZGViYXNlICAzLiBBdWRpdCBEZXBlbmRlbmNpZXMgYW5kIEJsb2NrZXJzICBJZGVudGlmeTogICogRGVwZW5kZW5jeSBib3R0bGVuZWNrcyAqIFRhc2tzIGJsb2NrZWQgYnkgdW5maW5pc2hlZCBmb3VuZGF0aW9uYWwgd29yayAqIEluY29ycmVjdCBpbXBsZW1lbnRhdGlvbiBvcmRlcmluZyAqIEV4dGVybmFsIGRlcGVuZGVuY2llcyB0aGF0IGNyZWF0ZSByaXNrICogQXJjaGl0ZWN0dXJhbCBwcmVyZXF1aXNpdGVzICogVGFza3MgdGhhdCBzaG91bGQgYmUgY29tcGxldGVkIGJlZm9yZSBvdGhlciByb2FkbWFwIGl0ZW1zICBEZXRlcm1pbmUgdGhlIHByb2plY3TigJlzIGNyaXRpY2FsIHBhdGggd2hlcmUgcG9zc2libGUuICA0LiBBdWRpdCBTY29wZSAgTG9vayBmb3Igc2NvcGUgY3JlZXAgYW5kIGRpc3Rpbmd1aXNoIGJldHdlZW46ICAqIENvcmUgcmVxdWlyZW1lbnRzICogUmVxdWlyZWQgc3VwcG9ydGluZyB3b3JrICogSW1wb3J0YW50IGltcHJvdmVtZW50cyAqIE5pY2UtdG8taGF2ZSBmZWF0dXJlcyAqIEV4cGVyaW1lbnRhbCBpZGVhcyAqIFdvcmsgdGhhdCBzaG91bGQgZXhwbGljaXRseSByZW1haW4gb3V0IG9mIHNjb3BlICBEbyBub3QgYmxpbmRseSBhZGQgZXZlcnkgZGlzY292ZXJlZCBpZGVhIHRvIHRoZSByb2FkbWFwLiAgNS4gVmVyaWZ5IENvbXBsZXRpb24gIEZvciBlYWNoIGV4aXN0aW5nIHJvYWRtYXAgaXRlbSwgZGV0ZXJtaW5lIGl0cyBhY3R1YWwgc3RhdHVzLiAgVXNlIHN0YXR1c2VzIHN1Y2ggYXM6ICAqIFBMQU5ORUQgKiBJTl9QUk9HUkVTUyAqIFBBUlRJQUwgKiBJTVBMRU1FTlRFRCAqIFRFU1RFRCAqIFZFUklGSUVEICogQkxPQ0tFRCAqIE9CU09MRVRFICBEbyBub3QgbWFyayBmdW5jdGlvbmFsaXR5IGFzIGNvbXBsZXRlIG1lcmVseSBiZWNhdXNlIHJlbGF0ZWQgY29kZSBleGlzdHMuIExvb2sgZm9yIGV2aWRlbmNlIHRoYXQgdGhlIGJlaGF2aW9yIGFjdHVhbGx5IHdvcmtzLiAgNi4gUmVjb25jaWxlIHRoZSBSb2FkbWFwICBBZnRlciBjb21wbGV0aW5nIHRoZSBhdWRpdCwgcmVidWlsZCBST0FETUFQLm1kIGZyb20gdGhlIHByb2plY3TigJlzIGFjdHVhbCBzdGF0ZS4gIFRoZSBuZXcgcm9hZG1hcCBzaG91bGQ6ICAqIFJlbW92ZSBvYnNvbGV0ZSB3b3JrICogQ29ycmVjdCBpbmFjY3VyYXRlIGFzc3VtcHRpb25zICogQWRkIGdlbnVpbmVseSBtaXNzaW5nIHJlcXVpcmVtZW50cyAqIEluY2x1ZGUgaW1wb3J0YW50IGVkZ2UtY2FzZSBhbmQgdmVyaWZpY2F0aW9uIHdvcmsgKiBSZXNvbHZlIGRlcGVuZGVuY3kgb3JkZXJpbmcgKiBTZXBhcmF0ZSBmb3VuZGF0aW9uYWwgd29yayBmcm9tIGZlYXR1cmUgd29yayAqIFByaW9yaXRpemUgY3JpdGljYWwgYmxvY2tlcnMgKiBQcmV2ZW50IHVubmVjZXNzYXJ5IHNjb3BlIGV4cGFuc2lvbiAqIENsZWFybHkgZGVmaW5lIHdoYXQg4oCcZG9uZeKAnSBtZWFucyBmb3IgbWFqb3IgbWlsZXN0b25lcyAgT3JnYW5pemUgdGhlIHJvYWRtYXAgaW50byBsb2dpY2FsIHBoYXNlcyBiYXNlZCBvbiBkZXBlbmRlbmNpZXMgYW5kIGltcGxlbWVudGF0aW9uIHByaW9yaXR5IHJhdGhlciB0aGFuIHNpbXBseSBwcmVzZXJ2aW5nIHRoZSBleGlzdGluZyBvcmRlci4gIDcuIERvIE5vdCBIaWRlIFByb2JsZW1zICBJZiB0aGUgcHJvamVjdCBoYXMgYXJjaGl0ZWN0dXJhbCBwcm9ibGVtcywgaW5jb21wbGV0ZSBmZWF0dXJlcywgY29udHJhZGljdG9yeSByZXF1aXJlbWVudHMsIG9yIHNpZ25pZmljYW50IHRlY2huaWNhbCBkZWJ0LCBleHBsaWNpdGx5IHN1cmZhY2UgdGhlbS4gIERvIG5vdCBtb2RpZnkgdGhlIHJvYWRtYXAgc2ltcGx5IHRvIG1ha2UgdGhlIHByb2plY3QgYXBwZWFyIG1vcmUgY29tcGxldGUuICBUaGUgb2JqZWN0aXZlIGlzIGFjY3VyYWN5LCBub3Qgb3B0aW1pc20uICA4LiBGaW5hbCBEZWxpdmVyYWJsZXMgIFByb3ZpZGU6ICAxLiBBIGNvbmNpc2UgUm9hZG1hcCBSZWNvbmNpbGlhdGlvbiBBdWRpdCBzdW1tYXJpemluZyB0aGUgcHJvamVjdOKAmXMgY3VycmVudCBzdGF0ZS4gMi4gQSBsaXN0IG9mIHNpZ25pZmljYW50IGZpbmRpbmdzIGdyb3VwZWQgYnk6ICAgICAqIE1pc3NpbmcgUmVxdWlyZW1lbnRzICAgICAqIEluY29tcGxldGUgV29yayAgICAgKiBVbnZlcmlmaWVkIFdvcmsgICAgICogRWRnZSBDYXNlcyAgICAgKiBEZXBlbmRlbmN5IEJvdHRsZW5lY2tzICAgICAqIFNjb3BlIENyZWVwICAgICAqIFRlY2huaWNhbCBEZWJ0IC8gUmlza3MgMy4gQSBzdW1tYXJ5IG9mIHdoYXQgY2hhbmdlZCBmcm9tIHRoZSBwcmV2aW91cyByb2FkbWFwLiA0LiBBIGNvbXBsZXRlbHkgcmVidWlsdCBST0FETUFQLm1kLiAgVGhlIHJlYnVpbHQgcm9hZG1hcCBtdXN0IGJlIGdyb3VuZGVkIGluIGV2aWRlbmNlIGZyb20gdGhlIGFjdHVhbCBjb2RlYmFzZSBhbmQgc2hvdWxkIHJlcHJlc2VudCB0aGUgbW9zdCByZWFsaXN0aWMgcGF0aCBmcm9tIHRoZSBwcm9qZWN04oCZcyBjdXJyZW50IHN0YXRlIHRvIGEgcHJvZHVjdGlvbi1yZWFkeSBpbXBsZW1lbnRhdGlvbi4=',
	};

	/**
	 * Encode a prompt into UTF-8 Base64.
	 *
	 * @param {string} text
	 * @returns {string}
	 */
	function encodePrompt(text) {
		if (typeof text !== 'string') {
			throw new TypeError('Prompt must be a string.');
		}

		const bytes = new TextEncoder().encode(text);
		let binary = '';
		for (const byte of bytes) {
			binary += String.fromCharCode(byte);
		}
		return btoa(binary);
	}

	/**
	 * Decode a UTF-8 Base64 prompt safely.
	 * Returns an empty string if unset or invalid.
	 *
	 * @param {string} encoded
	 * @returns {string}
	 */
	function decodePrompt(encoded) {
		if (typeof encoded !== 'string' || !encoded.trim()) {
			return '';
		}

		try {
			const binary = atob(encoded);
			const bytes = Uint8Array.from(
				binary,
				character => character.charCodeAt(0)
			);
			return new TextDecoder().decode(bytes);
		} catch (err) {
			log('failed to decode prompt:', err);
			return '';
		}
	}

	/**
	 * Checks whether an encoded prompt key is set before decoding it.
	 *
	 * @param {string} key
	 * @returns {string}
	 */
	function getEncodedPrompt(key) {
		if (
			typeof key !== 'string' ||
			!Object.prototype.hasOwnProperty.call(ENCODED_PROMPTS, key)
		) {
			log(`encoded prompt "${key}" is not set`);
			return '';
		}

		const value = ENCODED_PROMPTS[key];
		if (typeof value !== 'string' || !value.trim()) {
			log(`encoded prompt "${key}" is empty`);
			return '';
		}

		return decodePrompt(value);
	}

	/* ─────────────────── prompt field helpers ───────────────────── */
	const FIELD_REGEX = /\$\[([^\[\]]+)\]/g;

	function getUniqueFields(promptText) {
		const uniqueFields = new Map();
		if (typeof promptText !== 'string') return uniqueFields;

		for (const match of promptText.matchAll(FIELD_REGEX)) {
			const label = match[1].trim();
			const key = label.toLowerCase();
			if (label && !uniqueFields.has(key)) {
				uniqueFields.set(key, label);
			}
		}
		return uniqueFields;
	}

	function fillPrompt(promptText, values) {
		return promptText.replace(FIELD_REGEX, (_, name) =>
			values.get(name.trim().toLowerCase()) ?? ''
		);
	}

	/* ─────────────────────────── CONFIG ─────────────────────────── */
	const CONFIG = {
		disabledButton: 'button[aria-disabled="true"][data-slot="tooltip-trigger"]',
		disabledTextHint: 'Model',
		sourceButton: 'button[role="combobox"][aria-label="Mode"]',
		input: '.tiptap.ProseMirror[contenteditable="true"]',
		sendButton: 'button[data-perf-target="send"][aria-label="Send message"]',
		stopButton: 'button[data-perf-target="send"][aria-label="Stop generating"]',
		// The chat panel to hide + replace with the picker.
		// Selector keys on two very distinctive classes so it survives Tailwind shuffles.
		pickerContainer: 'div[class*="rounded-[14px]"][class*="rounded-t-none"]',
		label: 'Quick Chat',
		streamingHint: 'Waiting for the agent to finish…',
		diffButton: 'button[aria-label^="Open diff with"]',
		noChangesText: 'No Changes',
		noChangesClassHints: ['h-[26px]', 'shrink-0'],
		phrases: [
			{
				category: '',
				icon: 'zap',
				label: 'Continue',
				description: 'Starts work on the next item in this phase.',
				prompt: 'Inspect the current codebase and ROADMAP.md, find the next unchecked item in the current phase, then start implementing it completly.',
			},
			{
				category: 'Debugging & Troubleshooting',
				icon: 'search',
				label: 'Find the root cause',
				description: 'Lists top 3 error causes and checks.',
				prompt: 'What is the root cause of this error? Give me the 3 most likely reasons ranked by probability, plus a quick command or log to confirm each.',
			},
			{
				category: 'Debugging & Troubleshooting',
				icon: 'bug',
				label: 'Minimal fix only',
				description: 'Fixes bugs with the smallest diff.',
				prompt: 'Fix this bug with the smallest possible diff. Do not refactor unrelated code or change the public function signature.',
			},
			{
				category: 'Debugging & Troubleshooting',
				icon: 'git-commit-vertical',
				label: 'Rubber-duck walkthrough',
				description: 'Traces code line by line.',
				prompt: 'Walk through this function line by line with $[sample input] and show me where the state diverges from $[expected output].',
			},
			{
				category: 'Refactoring & Code Review',
				icon: 'git-compare',
				label: 'Spot edge cases',
				description: 'Finds bugs, security flaws, and edge cases.',
				prompt: 'Review this code strictly for bugs, race conditions, security flaws, and edge cases. Skip style nitpicks.',
			},
			{
				category: 'Refactoring & Code Review',
				icon: 'sparkles',
				label: 'Clean up safely',
				description: 'Improves readability without changing behavior.',
				prompt: 'Refactor this for readability without changing its behavior. Keep the exact same inputs and outputs.',
			},
			{
				category: 'Refactoring & Code Review',
				icon: 'zap',
				label: 'Check complexity',
				description: 'Checks time/space complexity and optimizations.',
				prompt: 'What is the time and space complexity of this block, and how can I optimize it for larger inputs?',
			},
			{
				category: 'Testing & Edge Cases',
				icon: 'file-code',
				label: 'Test expected behavior',
				description: 'Generates unit tests and boundary cases.',
				prompt: 'Write unit tests using $[framework] for a function that should $[expected behavior]. Include happy path, null/empty inputs, and boundary cases.',
			},
			{
				category: 'Testing & Edge Cases',
				icon: 'bug',
				label: 'Break my code',
				description: 'Generates 5 malformed inputs to break logic.',
				prompt: 'Give me 5 weird or malformed inputs that would break this logic.',
			},
			{
				category: 'Output & Pacing Control',
				icon: 'code',
				label: 'Stop the fluff',
				description: 'Outputs code only without explanations.',
				prompt: 'Code only. No intro, no explanation, no placeholders.',
			},
			{
				category: 'Output & Pacing Control',
				icon: 'message-square',
				label: 'Clarify before coding',
				description: 'Asks clarifying questions before coding.',
				prompt: 'Before writing any code, ask me 3–5 quick questions to clarify edge cases and constraints.',
			},
			{
				category: 'Output & Pacing Control',
				icon: 'git-compare-arrows',
				label: 'Diff-only updates',
				description: 'Shows only changed lines with context.',
				prompt: 'Show me only the changed lines with 2 lines of context above and below—don\'t reprint the whole file.',
			},
			{
				category: 'Git, CLI & Docs',
				icon: 'git-commit',
				label: 'Conventional commit',
				description: 'Writes a concise conventional commit message.',
				prompt: 'Write a conventional commit message for this diff with a subject under 60 characters and concise bullet points.',
			},
			{
				category: 'Git, CLI & Docs',
				icon: 'terminal',
				label: 'One-liner terminal help',
				description: 'Provides a single CLI command with flag explanations.',
				prompt: 'Give me a single bash/CLI command to $[goal], then briefly explain each flag.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'workflow',
				label: 'Execute next phase',
				description: 'Implements the next unchecked phase in ROADMAP.md.',
				prompt: 'Read ROADMAP.md, find the next unchecked item in the current phase, and implement it completely before moving on.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-merge',
				label: 'Sync roadmap progress',
				description: 'Checks off completed tasks in ROADMAP.md.',
				prompt: 'Review our recent changes against ROADMAP.md and update the checkboxes to mark completed tasks as done.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-fork',
				label: 'Break down phase',
				description: 'Splits a phase into small, actionable tasks.',
				prompt: 'Break down Phase $[X] in ROADMAP.md into small, atomic checklist items with clear acceptance criteria and file paths.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'search',
				label: 'Audit phase completion',
				description: 'Verifies if all phase requirements are met.',
				prompt: 'Audit the codebase against Phase $[X] in ROADMAP.md. List any missing requirements, edge cases, or unverified tasks before we mark the phase complete.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-graph',
				label: 'Phase status summary',
				description: 'Summarizes progress across all roadmap phases.',
				prompt: 'Summarize our current status across all phases in ROADMAP.md, highlighting completed work, blockers, and the immediate next step.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-compare-arrows',
				label: 'Reprioritize phases',
				description: 'Reorders phases based on dependencies and scope.',
				prompt: 'Review ROADMAP.md for dependency bottlenecks or scope creep, and suggest a cleaner phase order without dropping core features.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-pull-request-draft',
				label: 'Draft full roadmap',
				description: 'Creates a phased ROADMAP.md from a project idea.',
				prompt: 'Create a phased ROADMAP.md for $[project/feature]. Organize it into incremental milestones with Markdown checkboxes, clear goals, and a "Definition of Done" for each phase.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-branch-plus',
				label: 'Append new phase',
				description: 'Adds a new phase matching the existing roadmap style.',
				prompt: 'Read ROADMAP.md to match its exact formatting, then append a new Phase $[X] for $[feature/goal] with actionable checklist items and acceptance criteria.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'sparkles',
				label: 'Propose next phases',
				description: 'Suggests future phases based on the current codebase.',
				prompt: 'Inspect the current codebase and ROADMAP.md, then propose 2–3 logical follow-up phases covering missing features, hardening, or performance improvements.',
			},
			{
				category: 'Roadmap & Planning',
				icon: 'git-pull-request-create',
				label: 'Insert prerequisite phase',
				description: 'Adds a setup or refactor phase before an existing one.',
				prompt: 'Insert a new prerequisite phase before Phase $[X] in ROADMAP.md to handle $[prep work/refactor], and renumber all subsequent phases accordingly.',
			},
			{
				category: 'Audits',
				icon: 'LAYOUT_LIST',
				label: 'Roadmap Reconciliation Audit',
				description: 'Audit the codebase against its roadmap and requirements, identify missing or incomplete work, edge cases, unverified tasks, dependency bottlenecks, obsolete requirements, and scope creep, then rebuild ROADMAP.md based on the project’s actual state.',
				prompt: getEncodedPrompt('ROADMAP_RECONCILIATION'),
			},
		],
	};

	/* ────────────────────── PICKER OPTIONS ──────────────────────── */
	const PICKER_OPTIONS = {
		title: CONFIG.label,
		maxListHeight: 320,
		minListHeight: 320,
		groupByCategory: true,
		stickyCategories: true,
	};

	/* ─────────────── prompt persistence (localStorage) ──────────── */
	function cloneDefaultPrompts() {
		return CONFIG.phrases.map((item) => ({
			category: item.category || '',
			icon: item.icon || '',
			label: item.label || '',
			description: item.description || '',
			prompt: item.prompt || '',
		}));
	}

	function serializePromptEntry(item) {
		const text = typeof item.prompt === 'string' ? item.prompt : '';
		const base = {
			category: item.category || '',
			icon: item.icon || '',
			label: item.label || '',
			description: item.description || '',
		};
		if (text.length >= LARGE_PROMPT_THRESHOLD) {
			return { ...base, encodedPrompt: encodePrompt(text) };
		}
		return { ...base, prompt: text };
	}

	function hydratePromptEntry(raw) {
		if (!raw || typeof raw !== 'object') return null;
		const hasEncoded =
			typeof raw.encodedPrompt === 'string' && raw.encodedPrompt.trim().length > 0;
		const prompt = hasEncoded
			? decodePrompt(raw.encodedPrompt)
			: (typeof raw.prompt === 'string' ? raw.prompt : '');
		return {
			category: typeof raw.category === 'string' ? raw.category : '',
			icon: typeof raw.icon === 'string' ? raw.icon : '',
			label: typeof raw.label === 'string' ? raw.label : '',
			description: typeof raw.description === 'string' ? raw.description : '',
			prompt,
		};
	}

	function loadPrompts() {
		try {
			const raw = localStorage.getItem(PROMPTS_STORAGE_KEY);
			if (!raw) return cloneDefaultPrompts();
			const parsed = JSON.parse(raw);
      if (!parsed) return cloneDefaultPrompts();
			if (!Array.isArray(parsed)) return cloneDefaultPrompts();
			const hydrated = parsed.map(hydratePromptEntry).filter(Boolean);
			return hydrated.length > 0 || parsed.length === 0
				? hydrated
				: cloneDefaultPrompts();
		} catch (err) {
      if (err instanceof DOMException && err.name === "SecurityError") {
    log("SecurityError - Running inside Playground?");
        return cloneDefaultPrompts();
      }
			//log('failed to load stored prompts, falling back to defaults:', err);
			//return cloneDefaultPrompts();
      console.error(err.name); 
      console.error(err.message)
  
  const match = err.stack?.match(/:(\d+):\d+/);
  const lineNumber = match ? Number(match[1]) : null;
  log("Line number:", lineNumber); // 3
		}
	}

	function savePrompts(list) {
		try {
			const serialized = list.map(serializePromptEntry);
			localStorage.setItem(PROMPTS_STORAGE_KEY, JSON.stringify(serialized));
		} catch (err) {
			log('failed to save prompts to localStorage:', err);
		}
	}

	/* ─────────────────────── PROMPTS ────────────────────────────── *
	 * Loads stored prompts from localStorage on startup if present.
	 * ────────────────────────────────────────────────────────────── */
	let PROMPTS = loadPrompts();

	/* ─────────────────────────── ICONS ──────────────────────────── */
	// download icons from https://lucide.dev/icons/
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
		LAYOUT_LIST: `
      <rect width="7" height="7" x="3" y="3" rx="1"/>
      <rect width="7" height="7" x="3" y="14" rx="1"/>
      <path d="M14 4h7"/>
      <path d="M14 9h7"/>
      <path d="M14 15h7"/>
      <path d="M14 20h7"/>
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
		APP: `
      <path d="M14 21H4C2.89543 21 2 20.1046 2 19V5C2 3.89543 2.89543 3 4 3H20C21.1046 3 22 3.89543 22 5V15" stroke="currentColor" stroke-linecap="round" />
      <path d="M2 7L22 7" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M5 5.01L5.01 4.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M8 5.01L8.01 4.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M11 5.01L11.01 4.99889" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path fill-rule="evenodd" clip-rule="evenodd" d="M22.0822 18.3651C22.576 18.6689 22.5457 19.4082 22.0371 19.4658L19.4705 19.7568L18.3193 22.0691C18.0911 22.5273 17.386 22.3029 17.2695 21.735L16.0142 15.619C15.9157 15.139 16.3471 14.837 16.7644 15.0937L22.0822 18.3651Z" stroke="currentColor" />
    `,
		IMAGE: `
      <path d="M21 3.6V20.4C21 20.7314 20.7314 21 20.4 21H3.6C3.26863 21 3 20.7314 3 20.4V3.6C3 3.26863 3.26863 3 3.6 3H20.4C20.7314 3 21 3.26863 21 3.6Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M3 16L10 13L21 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M16 10C14.8954 10 14 9.10457 14 8C14 6.89543 14.8954 6 16 6C17.1046 6 18 6.89543 18 8C18 9.10457 17.1046 10 16 10Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" />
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
	const DISABLED_CLASSES = [
		'opacity-50',
		'cursor-not-allowed',
		'pointer-events-none',
	];
	const CATEGORY_STATE_KEY = 'arena-quickchat-category-state';

	/* ─────────────────────────── state ──────────────────────────── */
	let quickBtn = null;
	let pickerState = null; // { container, host }

	/* ─────────────── category collapse state ────────────────────── */
	function loadCategoryState() {
		try {
			const raw = localStorage.getItem(CATEGORY_STATE_KEY);
			if (!raw) return {};
			const parsed = JSON.parse(raw);
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
				return {};
			}
			return parsed;
		} catch {
			return {};
		}
	}

	function saveCategoryState(state) {
		try {
			localStorage.setItem(CATEGORY_STATE_KEY, JSON.stringify(state));
		} catch {
			// Ignore storage failures. The picker still works without persistence.
		}
	}

	function isCategoryExpanded(category, state) {
		// Categories are expanded by default.
		return state[category] !== false;
	}

	function setCategoryExpanded(category, expanded, state) {
		state[category] = expanded;
		saveCategoryState(state);
	}

	/* ─────────────── hide "no changes" / diff badges ────────────── */
	function hideOccluders() {
		document.querySelectorAll('span').forEach((el) => {
			if (el.childElementCount !== 0) return;
			if (el.textContent.trim() !== CONFIG.noChangesText) return;
			if (!CONFIG.noChangesClassHints.every((c) => el.classList.contains(c))) return;
			el.classList.add(HIDDEN_CLASS);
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
		if (
			src.getAttribute('aria-expanded') !== 'true' &&
			src.getAttribute('data-state') !== 'open'
		) {
			return;
		}
		document.dispatchEvent(new KeyboardEvent('keydown', {
			key: 'Escape',
			code: 'Escape',
			keyCode: 27,
			which: 27,
			bubbles: true,
			cancelable: true,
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
           width="1.5em"
           height="1.5em"
           viewBox="0 0 24 24"
           fill="none"
           stroke="currentColor"
           stroke-width="1.5"
           stroke-linecap="round"
           stroke-linejoin="round"
           class="text-text-secondary size-5 flex-none"
           aria-hidden="true">${ICONS[name]}</svg>
    `;
		return tpl.content.firstElementChild;
	}

	function makeChevron() {
		const tpl = document.createElement('template');
		tpl.innerHTML = `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="size-3.5 flex-none transition-transform duration-150"
        aria-hidden="true">
        <path d="m9 18 6-6-6-6"/>
      </svg>
    `;
		return tpl.content.firstElementChild;
	}

	const HEADER_ICON_BTN_CLASS =
		'inline-flex items-center justify-center gap-2 whitespace-nowrap ' +
		'rounded-[4px] text-sm font-normal text-text-muted hover:bg-surface-tertiary ' +
		'hover:text-text-primary size-5 transition-colors ' +
		'focus-visible:outline-none focus-visible:ring-2 ' +
		'focus-visible:ring-interactive-active';

	function makeCloseButton(ariaLabel) {
		const closeBtn = document.createElement('button');
		closeBtn.type = 'button';
		closeBtn.setAttribute('aria-label', ariaLabel);
		closeBtn.className = HEADER_ICON_BTN_CLASS;
		closeBtn.innerHTML = `
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="M6.75827 17.2426L12.0009 12M17.2435 6.75736L12.0009 12M12.0009 12L6.75827 6.75736M12.0009 12L17.2435 17.2426"/>
      </svg>
    `;
		return closeBtn;
	}

	function makeSettingsButton(ariaLabel) {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.setAttribute('aria-label', ariaLabel);
		btn.title = ariaLabel;
		btn.className = HEADER_ICON_BTN_CLASS;
		btn.innerHTML = `
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>
    `;
		return btn;
	}

	function makeBackButton(ariaLabel) {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.setAttribute('aria-label', ariaLabel);
		btn.title = ariaLabel;
		btn.className = HEADER_ICON_BTN_CLASS;
		btn.innerHTML = `
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="m15 18-6-6 6-6"/>
      </svg>
    `;
		return btn;
	}

	/* ─────────────── picker row builders (helpers) ──────────────── */
	function buildItem(item, idx) {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.setAttribute('role', 'option');
		btn.setAttribute('aria-selected', 'false');
		btn.dataset.promptIndex = String(idx);
		btn.className =
			'group flex w-full items-center gap-3 px-3 py-2.5 text-left ' +
			'hover:bg-surface-tertiary focus:bg-surface-tertiary ' +
			'focus-visible:outline-none transition-colors';
		btn.appendChild(makeIcon(item.icon));
		const textCol = document.createElement('div');
		textCol.className = 'flex min-w-0 flex-1 flex-col gap-0.5';
		const label = document.createElement('span');
		label.className = 'text-sm font-medium text-text-primary leading-tight';
		label.textContent = item.label;
		textCol.appendChild(label);
		if (item.description && item.description !== item.label) {
			const desc = document.createElement('span');
			desc.className = 'text-xs text-text-tertiary';
			desc.style.display = '-webkit-box';
			desc.style.webkitLineClamp = '2';
			desc.style.webkitBoxOrient = 'vertical';
			desc.style.overflow = 'hidden';
			desc.textContent = item.description;
			textCol.appendChild(desc);
		}
		btn.appendChild(textCol);
		return btn;
	}

	function buildCategorySection(
		category,
		items,
		sticky,
		categoryState,
		promptIndexMap
	) {
		const section = document.createElement('div');
		section.setAttribute('role', 'group');
		section.setAttribute('aria-label', category);
		const categoryId =
			`arena-quickchat-category-${Math.random().toString(36).slice(2, 10)}`;
		const contentId = `${categoryId}-content`;
		const header = document.createElement('button');
		header.type = 'button';
		header.id = categoryId;
		header.setAttribute('aria-expanded', 'true');
		header.setAttribute('aria-controls', contentId);
		header.className =
			'group flex w-full items-center gap-2 px-3 py-2 text-left ' +
			'text-[11px] font-medium uppercase tracking-wide ' +
			'text-text-tertiary bg-surface-primary ' +
			'hover:bg-surface-tertiary ' +
			'focus-visible:outline-none transition-colors';
		if (sticky) {
			header.style.position = 'sticky';
			header.style.top = '0';
			header.style.zIndex = '1';
		}
		const chevron = makeChevron();
		const label = document.createElement('span');
		label.className = 'min-w-0 flex-1';
		label.textContent = category;
		header.append(chevron, label);
		const content = document.createElement('div');
		content.id = contentId;
		content.setAttribute('role', 'presentation');
		const expanded = isCategoryExpanded(category, categoryState);

		function applyExpandedState(nextExpanded) {
			header.setAttribute('aria-expanded', String(nextExpanded));
			content.hidden = !nextExpanded;
			chevron.style.transform = nextExpanded ?
				'rotate(90deg)' :
				'rotate(0deg)';
		}
		header.addEventListener('click', () => {
			const nextExpanded =
				header.getAttribute('aria-expanded') !== 'true';
			setCategoryExpanded(category, nextExpanded, categoryState);
			applyExpandedState(nextExpanded);
		});
		items.forEach(({ item, idx }) => {
			const btn = buildItem(item, idx);
			promptIndexMap.set(idx, btn);
			content.appendChild(btn);
		});
		section.append(header, content);
		applyExpandedState(expanded);
		return section;
	}

	/* ─────────────────────── global styles ──────────────────────── */
	const styleEl = document.createElement('style');
	styleEl.textContent = `
    .${HIDDEN_CLASS} {
      display: none !important;
    }
  `;
	document.head.appendChild(styleEl);

	/* ═══════════════════════════════════════════════════════════════ *
	 *  showPromptPicker(options) — ported from TS                   *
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
			'border-border-medium bg-surface-secondary w-full rounded-md ' +
			'border outline-none rounded-t-none shadow-none';
		const header = document.createElement('div');
		header.className = 'flex items-center justify-between px-3 py-2.5';
		const headerLeft = document.createElement('div');
		headerLeft.className = 'flex items-center gap-1.5';
		const settingsBtn = makeSettingsButton('Manage prompts');
		const titleEl = document.createElement('span');
		titleEl.className = 'body-sm font-book text-text-primary leading-4';
		titleEl.textContent = title;
		headerLeft.append(settingsBtn, titleEl);
		const headerRight = document.createElement('div');
		headerRight.className = 'text-text-muted flex items-center gap-1';
		const kbd = document.createElement('kbd');
		kbd.className = 'mono-caption hidden leading-none sm:inline';
		kbd.textContent = 'Esc';
		const closeBtn = makeCloseButton('Close prompt picker');
		headerRight.append(kbd, closeBtn);
		header.append(headerLeft, headerRight);
		const list = document.createElement('div');
		list.setAttribute('role', 'listbox');
		list.setAttribute('aria-label', title);
		list.style.maxHeight = `${maxListHeight}px`;
		list.style.minHeight = `${maxListHeight}px`;
		list.className =
			'border-border-faint bg-surface-primary mx-3 mb-3 ' +
			'overflow-y-auto overscroll-contain rounded-md border ' +
			'[scrollbar-width:thin]';
		const categoryState = loadCategoryState();
		const promptIndexMap = new Map();
		if (PROMPTS.length === 0) {
			const empty = document.createElement('div');
			empty.className = 'px-3 py-6 text-center text-xs text-text-tertiary';
			empty.textContent = 'No prompts yet. Click the gear icon to add one.';
			list.appendChild(empty);
		} else if (groupByCategory) {
			const categories = new Map();
			PROMPTS.forEach((item, idx) => {
				const category = item.category || 'General';
				if (!categories.has(category)) {
					categories.set(category, []);
				}
				categories.get(category).push({ item, idx });
			});
			let categoryIndex = 0;
			categories.forEach((items, category) => {
				const section = buildCategorySection(
					category,
					items,
					stickyCategories,
					categoryState,
					promptIndexMap
				);
				if (categoryIndex > 0) {
					section.classList.add('border-t', 'border-border-faint');
				}
				list.appendChild(section);
				categoryIndex += 1;
			});
		} else {
			PROMPTS.forEach((item, idx) => {
				const btn = buildItem(item, idx);
				promptIndexMap.set(idx, btn);
				list.appendChild(btn);
			});
		}
		panel.append(header, list);
		mountTo.replaceChildren(panel);
		panel.focus({ preventScroll: true });
		const buttons = Array.from(
			list.querySelectorAll('button[data-prompt-index]')
		);
		return new Promise((resolve) => {
			const cleanup = () => {
				document.removeEventListener('keydown', onKeyDown, true);
				closeBtn.removeEventListener('click', onClose);
				settingsBtn.removeEventListener('click', onManage);
				buttons.forEach((b) => {
					b.removeEventListener('click', onSelect);
				});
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
				if (item) {
					finish(item, 'selection');
				}
			};
			const onManage = () => {
				finish(null, 'manage');
			};
			const onClose = () => {
				finish(null, 'close-button');
			};
			const onBackdrop = (e) => {
				if (!panel.contains(e.target)) {
					finish(null, 'backdrop');
				}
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
						let nextIndex = idx + dir;
						// Skip collapsed category items.
						while (nextIndex >= 0 && nextIndex < buttons.length) {
							const nextButton = buttons[nextIndex];
							const section = nextButton.closest('[role="group"]');
							if (
								!section ||
								!section.querySelector('[aria-expanded="false"]')
							) {
								break;
							}
							nextIndex += dir;
						}
						if (nextIndex < 0) {
							nextIndex = buttons.length - 1;
						} else if (nextIndex >= buttons.length) {
							nextIndex = 0;
						}
						buttons[nextIndex]?.focus();
					}
				}
			};
			buttons.forEach((b) => {
				b.addEventListener('click', onSelect);
			});
			settingsBtn.addEventListener('click', onManage);
			closeBtn.addEventListener('click', onClose);
			document.addEventListener('keydown', onKeyDown, true);
			panel.addEventListener('click', onBackdrop);
		});
	}

	/* ═══════════════════════════════════════════════════════════════ *
	 *  showPromptManager(options) — add / edit / delete prompts      *
	 * ═══════════════════════════════════════════════════════════════ */
	function showPromptManager({ mountTo, maxListHeight = 320 }) {
		const panel = document.createElement('div');
		panel.tabIndex = -1;
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', 'Manage prompts');
		panel.className =
			'border-border-medium bg-surface-secondary w-full rounded-md ' +
			'border outline-none rounded-t-none shadow-none';

		const header = document.createElement('div');
		header.className = 'flex items-center justify-between px-3 py-2.5';

		const headerLeft = document.createElement('div');
		headerLeft.className = 'flex items-center gap-1.5';
		const backBtn = makeBackButton('Back to prompt picker');
		const titleEl = document.createElement('span');
		titleEl.className = 'body-sm font-book text-text-primary leading-4';
		titleEl.textContent = 'Manage Prompts';
		headerLeft.append(backBtn, titleEl);

		const headerRight = document.createElement('div');
		headerRight.className = 'text-text-muted flex items-center gap-1.5';
		const addBtn = document.createElement('button');
		addBtn.type = 'button';
		addBtn.textContent = '+ New';
		addBtn.className =
			'border-border-medium bg-surface-primary text-text-primary ' +
			'hover:bg-surface-tertiary rounded-[4px] border px-2 py-0.5 ' +
			'text-xs font-medium transition-colors';
		const resetBtn = document.createElement('button');
		resetBtn.type = 'button';
		resetBtn.textContent = 'Reset';
		resetBtn.title = 'Restore default prompts';
		resetBtn.className =
			'border-border-medium text-text-tertiary hover:bg-surface-tertiary ' +
			'hover:text-text-primary rounded-[4px] border px-2 py-0.5 ' +
			'text-xs transition-colors';
		const closeBtn = makeCloseButton('Close prompt manager');
		headerRight.append(addBtn, resetBtn, closeBtn);
		header.append(headerLeft, headerRight);

		const body = document.createElement('div');
		body.style.maxHeight = `${maxListHeight}px`;
		body.style.minHeight = `${maxListHeight}px`;
		body.className =
			'border-border-faint bg-surface-primary mx-3 mb-3 ' +
			'overflow-y-auto overscroll-contain rounded-md border ' +
			'[scrollbar-width:thin]';

		panel.append(header, body);
		mountTo.replaceChildren(panel);

		let mode = 'list'; // 'list' | 'edit'
		let editingIndex = -1; // -1 means creating a new prompt

		const inputClass =
			'bg-surface-secondary border-border-medium text-text-primary ' +
			'placeholder:text-text-muted w-full rounded-md border px-2.5 ' +
			'py-1.5 text-base focus-visible:outline-none focus-visible:ring-2 ' +
			'focus-visible:ring-interactive-active';

		function renderListView() {
			mode = 'list';
			editingIndex = -1;
			titleEl.textContent = 'Manage Prompts';
			backBtn.setAttribute('aria-label', 'Back to prompt picker');
			backBtn.title = 'Back to prompt picker';
			addBtn.hidden = false;
			resetBtn.hidden = false;

			body.replaceChildren();

			if (PROMPTS.length === 0) {
				const empty = document.createElement('div');
				empty.className = 'px-3 py-6 text-center text-xs text-text-tertiary';
				empty.textContent = 'No prompts saved. Click "+ New" to create one.';
				body.appendChild(empty);
				return;
			}

			PROMPTS.forEach((item, idx) => {
				const row = document.createElement('div');
				row.className =
					'flex items-center gap-2.5 px-3 py-2 border-b border-border-faint last:border-b-0';

				row.appendChild(makeIcon(item.icon));

				const info = document.createElement('div');
				info.className = 'flex min-w-0 flex-1 flex-col gap-0.5';

				const labelEl = document.createElement('span');
				labelEl.className = 'truncate text-sm font-medium text-text-primary leading-tight';
				labelEl.textContent = item.label || '(Untitled)';

				const metaEl = document.createElement('span');
				metaEl.className = 'truncate text-[11px] text-text-tertiary';
				const cat = item.category || 'General';
				const encodedTag =
					(item.prompt || '').length >= LARGE_PROMPT_THRESHOLD ? ' · encoded' : '';
				metaEl.textContent = `${cat}${encodedTag}`;

				info.append(labelEl, metaEl);

				const rowActions = document.createElement('div');
				rowActions.className = 'flex flex-none items-center gap-1';

				const editBtn = document.createElement('button');
				editBtn.type = 'button';
				editBtn.textContent = 'Edit';
				editBtn.className =
					'border-border-medium text-text-secondary hover:bg-surface-tertiary ' +
					'hover:text-text-primary rounded-[4px] border px-2 py-0.5 text-xs ' +
					'transition-colors';
				editBtn.addEventListener('click', () => renderEditView(idx));

				const delBtn = document.createElement('button');
				delBtn.type = 'button';
				delBtn.textContent = 'Delete';
				delBtn.className =
					'border-border-medium text-text-tertiary hover:bg-surface-tertiary ' +
					'hover:text-text-primary rounded-[4px] border px-2 py-0.5 text-xs ' +
					'transition-colors';
				delBtn.addEventListener('click', () => {
					PROMPTS.splice(idx, 1);
					savePrompts(PROMPTS);
					renderListView();
				});

				rowActions.append(editBtn, delBtn);
				row.append(info, rowActions);
				body.appendChild(row);
			});
		}

		function renderEditView(idx = -1) {
			mode = 'edit';
			editingIndex = idx;
			const existing = idx >= 0 ? PROMPTS[idx] : null;
			titleEl.textContent = existing ? 'Edit Prompt' : 'New Prompt';
			backBtn.setAttribute('aria-label', 'Back to prompt list');
			backBtn.title = 'Back to prompt list';
			addBtn.hidden = true;
			resetBtn.hidden = true;

			const form = document.createElement('form');
			form.className = 'flex flex-col gap-2.5 p-3';

			// Label
			const labelRow = document.createElement('label');
			labelRow.className = 'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			labelRow.textContent = 'Label';
			const labelInput = document.createElement('input');
			labelInput.type = 'text';
			labelInput.required = true;
			labelInput.placeholder = 'e.g. Review PR';
			labelInput.value = existing?.label || '';
			labelInput.className = inputClass;
			labelInput.style.fontSize = '16px';
			labelRow.appendChild(labelInput);

			// Category + Icon side by side
			const metaRow = document.createElement('div');
			metaRow.className = 'grid grid-cols-2 gap-2';

			const catRow = document.createElement('label');
			catRow.className = 'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			catRow.textContent = 'Category';
			const catListId = 'arena-quickchat-categories-datalist';
			const catInput = document.createElement('input');
			catInput.type = 'text';
			catInput.setAttribute('list', catListId);
			catInput.placeholder = 'General';
			catInput.value = existing?.category || '';
			catInput.className = inputClass;
			catInput.style.fontSize = '16px';
			const datalist = document.createElement('datalist');
			datalist.id = catListId;
			const existingCategories = [
				...new Set(PROMPTS.map((p) => p.category).filter(Boolean)),
			];
			existingCategories.forEach((cat) => {
				const opt = document.createElement('option');
				opt.value = cat;
				datalist.appendChild(opt);
			});
			catRow.append(catInput, datalist);

			const iconRow = document.createElement('label');
			iconRow.className = 'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			iconRow.textContent = 'Icon';
			const iconSelect = document.createElement('select');
			iconSelect.className = inputClass;
			iconSelect.style.fontSize = '16px';
			const noneOpt = document.createElement('option');
			noneOpt.value = '';
			noneOpt.textContent = '(None)';
			iconSelect.appendChild(noneOpt);
			const iconNames = Object.keys(ICONS);
			if (existing?.icon && !ICONS[existing.icon]) {
				iconNames.unshift(existing.icon);
			}
			iconNames.forEach((name) => {
				const opt = document.createElement('option');
				opt.value = name;
				opt.textContent = name;
				iconSelect.appendChild(opt);
			});
			iconSelect.value = existing?.icon || '';
			iconRow.appendChild(iconSelect);

			metaRow.append(catRow, iconRow);

			// Description
			const descRow = document.createElement('label');
			descRow.className = 'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			descRow.textContent = 'Description';
			const descInput = document.createElement('input');
			descInput.type = 'text';
			descInput.placeholder = 'Short subtitle shown in the picker';
			descInput.value = existing?.description || '';
			descInput.className = inputClass;
			descInput.style.fontSize = '16px';
			descRow.appendChild(descInput);

			// Prompt text
			const promptRow = document.createElement('label');
			promptRow.className = 'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			const promptHeader = document.createElement('div');
			promptHeader.className = 'flex items-center justify-between';
			const promptLabelText = document.createElement('span');
			promptLabelText.textContent = 'Prompt (use $[Field] for inputs)';
			const encodeHint = document.createElement('span');
			encodeHint.className = 'text-[11px] font-normal text-text-tertiary';
			promptHeader.append(promptLabelText, encodeHint);

			const promptInput = document.createElement('textarea');
			promptInput.rows = 4;
			promptInput.required = true;
			promptInput.placeholder = 'Write your prompt here...';
			promptInput.value = existing?.prompt || '';
			promptInput.className = inputClass + ' resize-y';
			promptInput.style.fontSize = '16px';

			const updateEncodeHint = () => {
				const len = promptInput.value.length;
				encodeHint.textContent =
					len >= LARGE_PROMPT_THRESHOLD
						? `${len} chars · Base64-encoded`
						: `${len} chars`;
			};
			promptInput.addEventListener('input', updateEncodeHint);
			updateEncodeHint();

			promptRow.append(promptHeader, promptInput);

			// Actions
			const actions = document.createElement('div');
			actions.className = 'flex items-center justify-end gap-2 pt-1';

			const cancelBtn = document.createElement('button');
			cancelBtn.type = 'button';
			cancelBtn.textContent = 'Cancel';
			cancelBtn.className =
				'border-border-medium text-text-secondary hover:bg-surface-tertiary ' +
				'hover:text-text-primary rounded-md border px-3 py-1.5 text-xs ' +
				'font-medium transition-colors';
			cancelBtn.addEventListener('click', renderListView);

			const saveBtn = document.createElement('button');
			saveBtn.type = 'submit';
			saveBtn.textContent = existing ? 'Save Changes' : 'Add Prompt';
			saveBtn.className =
				'bg-surface-tertiary text-text-primary border-border-medium ' +
				'hover:opacity-90 rounded-md border px-3 py-1.5 text-xs ' +
				'font-medium transition-opacity';

			actions.append(cancelBtn, saveBtn);
			form.append(labelRow, metaRow, descRow, promptRow, actions);

			form.addEventListener('keydown', (e) => {
				if (e.key !== 'Escape') {
					e.stopPropagation();
				}
			});

			form.addEventListener('submit', (e) => {
				e.preventDefault();
				const entry = {
					category: catInput.value.trim(),
					icon: iconSelect.value,
					label: labelInput.value.trim(),
					description: descInput.value.trim(),
					prompt: promptInput.value.trim(),
				};
				if (!entry.label || !entry.prompt) return;

				if (editingIndex >= 0 && editingIndex < PROMPTS.length) {
					PROMPTS[editingIndex] = entry;
				} else {
					PROMPTS.push(entry);
				}
				savePrompts(PROMPTS);
				renderListView();
			});

			body.replaceChildren(form);
			labelInput.focus();
		}

		renderListView();
		panel.focus({ preventScroll: true });

		return new Promise((resolve) => {
			const cleanup = () => {
				document.removeEventListener('keydown', onKeyDown, true);
				closeBtn.removeEventListener('click', onClose);
				backBtn.removeEventListener('click', onBack);
				addBtn.removeEventListener('click', onAdd);
				resetBtn.removeEventListener('click', onReset);
				panel.remove();
			};
			const finish = (dismissedBy) => {
				cleanup();
				resolve({ dismissedBy });
			};
			const onClose = () => finish('close-button');
			const onBack = () => {
				if (mode === 'edit') {
					renderListView();
				} else {
					finish('back');
				}
			};
			const onAdd = () => renderEditView(-1);
			const onReset = () => {
				if (!window.confirm('Reset all prompts back to the built-in defaults?')) {
					return;
				}
				PROMPTS = cloneDefaultPrompts();
				try {
					localStorage.removeItem(PROMPTS_STORAGE_KEY);
				} catch {
					// Ignore storage errors.
				}
				renderListView();
			};
			const onKeyDown = (e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					finish('escape');
				}
			};

			closeBtn.addEventListener('click', onClose);
			backBtn.addEventListener('click', onBack);
			addBtn.addEventListener('click', onAdd);
			resetBtn.addEventListener('click', onReset);
			document.addEventListener('keydown', onKeyDown, true);
		});
	}

	/* ═══════════════════════════════════════════════════════════════ *
	 *  showFieldForm(options) — inline $[Field] inputs in same slot  *
	 * ═══════════════════════════════════════════════════════════════ */
	function showFieldForm({ mountTo, item, promptText, uniqueFields }) {
		const panel = document.createElement('div');
		panel.tabIndex = -1;
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', item.label || CONFIG.label);
		panel.className =
			'border-border-medium bg-surface-secondary w-full rounded-md ' +
			'border outline-none rounded-t-none shadow-none';

		const header = document.createElement('div');
		header.className = 'flex items-center justify-between px-3 py-2.5';
		const titleEl = document.createElement('span');
		titleEl.className = 'body-sm font-book text-text-primary leading-4';
		titleEl.textContent = item.label || CONFIG.label;
		const headerRight = document.createElement('div');
		headerRight.className = 'text-text-muted flex items-center gap-1';
		const kbd = document.createElement('kbd');
		kbd.className = 'mono-caption hidden leading-none sm:inline';
		kbd.textContent = 'Esc';
		const closeBtn = makeCloseButton('Close prompt fields');
		headerRight.append(kbd, closeBtn);
		header.append(titleEl, headerRight);

		const form = document.createElement('form');
		form.className =
			'border-border-faint bg-surface-primary mx-3 mb-3 flex flex-col ' +
			'gap-3 rounded-md border p-3';

		const inputs = new Map();
		for (const [key, label] of uniqueFields) {
			const row = document.createElement('label');
			row.className =
				'flex flex-col gap-1 text-xs font-medium text-text-secondary';
			row.textContent = `What is the ${label.toLowerCase()}?`;

			const input = document.createElement('input');
			input.type = 'text';
			input.required = true;
			input.placeholder = label;
			input.className =
				'bg-surface-secondary border-border-medium text-text-primary ' +
				'placeholder:text-text-muted w-full rounded-md border px-2.5 ' +
				'py-1.5 text-base focus-visible:outline-none focus-visible:ring-2 ' +
				'focus-visible:ring-interactive-active';
			input.style.fontSize = '16px'; // prevents iOS Safari auto-zoom on focus

			row.appendChild(input);
			form.appendChild(row);
			inputs.set(key, input);
		}

		const actions = document.createElement('div');
		actions.className = 'flex items-center justify-end gap-2 pt-1';

		const cancelBtn = document.createElement('button');
		cancelBtn.type = 'button';
		cancelBtn.textContent = 'Cancel';
		cancelBtn.className =
			'border-border-medium text-text-secondary hover:bg-surface-tertiary ' +
			'hover:text-text-primary rounded-md border px-3 py-1.5 text-xs ' +
			'font-medium transition-colors focus-visible:outline-none ' +
			'focus-visible:ring-2 focus-visible:ring-interactive-active';

		const sendBtn = document.createElement('button');
		sendBtn.type = 'submit';
		sendBtn.textContent = 'Send';
		sendBtn.className =
			'bg-surface-tertiary text-text-primary border-border-medium ' +
			'hover:opacity-90 rounded-md border px-3 py-1.5 text-xs ' +
			'font-medium transition-opacity focus-visible:outline-none ' +
			'focus-visible:ring-2 focus-visible:ring-interactive-active';

		actions.append(cancelBtn, sendBtn);
		form.appendChild(actions);
		panel.append(header, form);
		mountTo.replaceChildren(panel);
		inputs.values().next().value?.focus();

		return new Promise((resolve) => {
			const cleanup = () => {
				document.removeEventListener('keydown', onKeyDown, true);
				closeBtn.removeEventListener('click', onClose);
				cancelBtn.removeEventListener('click', onCancel);
				form.removeEventListener('submit', onSubmit);
				form.removeEventListener('keydown', onFormKeyDown);
				panel.remove();
			};
			const finish = (prompt, dismissedBy) => {
				cleanup();
				resolve({ prompt, dismissedBy });
			};
			const onClose = () => finish(null, 'close-button');
			const onCancel = () => finish(null, 'cancel-button');
			const onKeyDown = (e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					finish(null, 'escape');
				}
			};
			// Prevent Arena's composer shortcuts from hijacking typing inside inputs.
			const onFormKeyDown = (e) => {
				if (e.key !== 'Escape') {
					e.stopPropagation();
				}
			};
			const onSubmit = (e) => {
				e.preventDefault();
				const values = new Map();
				for (const [key, input] of inputs) {
					values.set(key, input.value.trim());
				}
				finish(fillPrompt(promptText, values), 'submit');
			};

			closeBtn.addEventListener('click', onClose);
			cancelBtn.addEventListener('click', onCancel);
			form.addEventListener('submit', onSubmit);
			form.addEventListener('keydown', onFormKeyDown);
			document.addEventListener('keydown', onKeyDown, true);
		});
	}

	/* ───────────────── picker: open / close / dismiss ───────────── */
	async function openPicker(overrides = {}) {
		if (pickerState) return;
		const container = document.querySelector(CONFIG.pickerContainer);
		if (!container) {
			return log('picker container not found');
		}
		closeSourceIfOpen();
		// Hide the chat panel in place, drop the picker host as its next sibling.
		container.classList.add(HIDDEN_CLASS);
		const host = document.createElement('div');
		host.id = 'quickchat-picker-host';
		container.parentElement.insertBefore(host, container.nextSibling);
		pickerState = { container, host };
		quickBtn?.setAttribute('aria-expanded', 'true');
		quickBtn?.setAttribute('data-state', 'open');

		let finalPrompt = null;
		try {
			while (true) {
				const result = await showPromptPicker({
					mountTo: host,
					...PICKER_OPTIONS,
					...overrides,
				});

				if (result && result.dismissedBy === 'manage') {
					const mgrResult = await showPromptManager({
						mountTo: host,
						maxListHeight: overrides.maxListHeight ?? PICKER_OPTIONS.maxListHeight,
					});
					if (mgrResult && mgrResult.dismissedBy === 'back') {
						continue;
					}
					break;
				}

				if (result && result.item && result.dismissedBy === 'selection') {
					const rawPrompt = result.item.prompt ?? result.item.label;
					const uniqueFields = getUniqueFields(rawPrompt);

					if (uniqueFields.size > 0) {
						// Picker panel is already disposed; reuse the same host slot for fields.
						const formResult = await showFieldForm({
							mountTo: host,
							item: result.item,
							promptText: rawPrompt,
							uniqueFields,
						});
						if (formResult && formResult.dismissedBy === 'submit') {
							finalPrompt = formResult.prompt;
						}
					} else {
						finalPrompt = rawPrompt;
					}
				}
				break;
			}
		} finally {
			closePicker();
			if (finalPrompt && finalPrompt.trim()) {
				sendMessage(finalPrompt);
			}
		}
	}

	function dismissPicker() {
		if (!pickerState) return;
		document.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'Escape',
				code: 'Escape',
				keyCode: 27,
				which: 27,
				bubbles: true,
				cancelable: true,
			})
		);
	}

	function closePicker() {
		if (!pickerState) return;
		const { container, host } = pickerState;
		if (host.parentElement) {
			host.remove();
		}
		if (container.isConnected) {
			container.classList.remove(HIDDEN_CLASS);
		}
		pickerState = null;
		quickBtn?.setAttribute('aria-expanded', 'false');
		quickBtn?.setAttribute('data-state', 'closed');
		resetViewportZoom();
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
		if (ok && editor.textContent.includes(text)) {
			return;
		}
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
		editor.dispatchEvent(
			new InputEvent('beforeinput', {
				bubbles: true,
				inputType: 'insertText',
				data: text,
			})
		);
		editor.dispatchEvent(
			new InputEvent('input', {
				bubbles: true,
				inputType: 'insertText',
				data: text,
			})
		);
	}

	/* ───────────────────────────── send ─────────────────────────── */
	async function sendMessage(text) {
		if (isStreaming()) {
			return log('agent is responding; send aborted');
		}
		const editor = document.querySelector(CONFIG.input);
		if (!editor) {
			return log('editor not found');
		}
		setEditorText(editor, text);
		await new Promise((r) => setTimeout(r, 80));
		if (isStreaming()) {
			return log('agent started responding; send aborted');
		}
		const btn = document.querySelector(CONFIG.sendButton);
		if (
			btn &&
			!btn.disabled &&
			btn.getAttribute('aria-disabled') !== 'true'
		) {
			btn.click();
			return;
		}
		editor.dispatchEvent(
			new KeyboardEvent('keydown', {
				key: 'Enter',
				code: 'Enter',
				keyCode: 13,
				which: 13,
				bubbles: true,
				cancelable: true,
			})
		);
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
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="1.5em"
          height="1.5em"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="size-4 flex-none"
          aria-hidden="true">${QUICK_CHAT_ICON}</svg>
      `;
			span.replaceChildren(tpl.content.firstElementChild);
		}
		return btn;
	}

	/* ────────────────────────── mount ───────────────────────────── */
	function findDisabledButton() {
		return [
			...document.querySelectorAll(CONFIG.disabledButton),
		].find((b) => b.textContent.trim().startsWith(CONFIG.disabledTextHint));
	}

	function mount() {
		hideOccluders();
		const source = document.querySelector(CONFIG.sourceButton);
		const disabled = findDisabledButton();
		if (!source || !disabled) {
			return;
		}
		disabled.classList.add(HIDDEN_CLASS);
		if (!quickBtn) {
			quickBtn = buildQuickButton(source);
			quickBtn.addEventListener('click', (e) => {
				e.stopPropagation();
				if (isStreaming()) {
					return;
				}
				if (pickerState) {
					dismissPicker();
				} else {
					openPicker();
				}
			});
		}
		if (
			!quickBtn.isConnected ||
			!disabled.parentElement.contains(quickBtn)
		) {
			disabled.parentElement.insertBefore(quickBtn, disabled.nextSibling);
		}
		applyStreamingState();
	}

	/* ───────────────────── global listeners ─────────────────────── */
	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && pickerState) {
			closePicker();
		}
	});

	new MutationObserver(() => {
		if (pickerState && !pickerState.container.isConnected) {
			pickerState = null;
			log('picker container gone — state cleared');
		}
	}).observe(document.body, {
		childList: true,
		subtree: true,
	});

	/* ─────────────────── SPA re-mount loop ──────────────────────── */
	let scheduled = false;
	new MutationObserver(() => {
		if (scheduled) {
			return;
		}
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

	setInterval(() => {
		mount();
		applyStreamingState();
	}, 250);

	mount();
})();