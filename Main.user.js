// ==UserScript==
// @name         ChatGPT Export Button - Footer Only (Direct Export + Delete Old Messages)
// @description  Show a local Export button inside the sticky bottom footer section. Works directly, with delete old messages option.
// @match        https://chatgpt.com/*
// @match        https://chat.openai.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const PROXY_CLASS = 'export-footer-proxy';
  const STYLE_ID = 'export-footer-proxy-style';
  const FOOTER_FLAG = 'data-export-footer';
  const HIDE_FLAG = 'data-export-hidden';
  const RESIZE_DELAY = 300;

  let resizeTimer = null;
  let footerEl = null;

  function log(...args){ console.log('[ExportFooter]', ...args); }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      [${FOOTER_FLAG}="1"] .${PROXY_CLASS} {
        display: block !important;
        width: 90% !important;
        box-sizing: border-box !important;
        height: 40px !important;
        margin: 8px auto 0 auto !important;
        border-radius: 10px !important;
        font-size: 15px !important;
        color: var(--text-primary, #eee) !important;
        background: var(--button-secondary-bg, #222) !important;
        border: 1px solid var(--border-default, rgba(255,255,255,0.12)) !important;
        cursor: pointer;
        text-align: center !important;
        transition: background 0.2s, transform 0.2s;
      }

      [${FOOTER_FLAG}="1"] .${PROXY_CLASS}:hover {
        background: var(--button-secondary-hover-bg, #333) !important;
        transform: scale(1.05);
      }

      [${FOOTER_FLAG}="1"][${HIDE_FLAG}="1"] .${PROXY_CLASS} {
        display: none !important;
      }
    `;
    document.head.appendChild(style);
  }

  function findFooter() {
    let el = document.querySelector('.chatgpt-export-footer-sanitize') ||
             document.querySelector('.sticky.bottom-0.chatgpt-export-no-marker') ||
             document.querySelector('.sticky.bottom-0.z-30');
    if (el) return el;

    // fallback heuristic
    const candidates = Array.from(document.querySelectorAll('div,section,footer')).filter(node => {
      const cs = getComputedStyle(node);
      const sticky = cs.position === 'sticky' || (node.className || '').includes('sticky');
      const bottomish = (node.className || '').includes('bottom-0') || cs.bottom !== 'auto';
      const visible = node.offsetParent !== null;
      return sticky && bottomish && visible && node.offsetWidth > 300 && node.offsetHeight >= 24;
    });
    candidates.sort((a,b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom);
    return candidates[0] || null;
  }

  function ensureProxy(container) {
    let proxy = container.querySelector('.' + PROXY_CLASS);
    if (!proxy) {
      proxy = document.createElement('button');
      proxy.type = 'button';
      proxy.className = PROXY_CLASS;
      proxy.textContent = 'Export';
      proxy.addEventListener('click', () => {
        const messages = Array.from(document.querySelectorAll('div[data-message-author-role]'));
        if (!messages.length) return alert('No conversation found.');

        const seen = new Set();
        const result = [];

        messages.forEach(msg => {
          const role = msg.dataset.messageAuthorRole === 'assistant' ? 'ChatGPT' : 'User';
          const text = msg.innerText.trim();
          if (!text || seen.has(text)) return;
          seen.add(text);
          result.push(`${new Date().toLocaleString()}\n${role}:\n${text}`);
        });

        const content = result.join('\n\n────────────────────────────\n\n');

        // create overlay
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(0,0,0,0.55)';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.zIndex = '999999';

        const container = document.createElement('div');
        container.style.background = '#fff';
        container.style.color = '#000';
        container.style.width = 'min(90%,800px)';
        container.style.height = '80%';
        container.style.borderRadius = '16px';
        container.style.padding = '24px';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.boxShadow = '0 10px 40px rgba(0,0,0,0.3)';

        const textarea = document.createElement('textarea');
        textarea.readOnly = true;
        textarea.value = content;
        textarea.style.flex = '1';
        textarea.style.width = '100%';
        textarea.style.resize = 'none';
        textarea.style.border = '1px solid #ccc';
        textarea.style.borderRadius = '8px';
        textarea.style.padding = '12px';
        textarea.style.fontSize = '14px';
        textarea.style.fontFamily = 'monospace';
        textarea.style.whiteSpace = 'pre-wrap';
        textarea.style.background = '#f9f9f9';
        textarea.style.color = '#000';
        textarea.style.overflowY = 'auto';

        const buttonContainer = document.createElement('div');
        buttonContainer.style.display = 'flex';
        buttonContainer.style.justifyContent = 'flex-end';
        buttonContainer.style.gap = '10px';
        buttonContainer.style.marginTop = '14px';

        const createButton = (text, bgColor, action) => {
          const btn = document.createElement('button');
          btn.textContent = text;
          btn.style.padding = '6px 14px';
          btn.style.font = '500 14px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
          btn.style.borderRadius = '6px';
          btn.style.cursor = 'pointer';
          btn.style.border = '1px solid rgba(0,0,0,0.1)';
          btn.style.background = bgColor;
          btn.style.color = '#fff';
          btn.addEventListener('click', action);
          return btn;
        };

        const copyBtn = createButton('Copy', '#10A37F', () => {
          navigator.clipboard.writeText(content);
          alert('Conversation copied!');
        });

        const downloadBtn = createButton('Download', '#007BFF', () => {
          const blob = new Blob([content], { type: 'text/plain' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.download = `ChatGPT_Conversation_${new Date().toISOString().replace(/[:T]/g,'-').split('.')[0]}.txt`;
          a.href = url;
          a.click();
          URL.revokeObjectURL(url);
        });

        const deleteOldBtn = createButton('Delete Old Messages', '#E03E2D', () => {
          if (messages.length <= 2) return alert('No old messages to delete.');
          messages.slice(0, -2).forEach(msg => msg.remove());
          alert(`Deleted ${messages.length - 2} old messages.`);
        });

        const closeBtn = createButton('Close', '#888', () => overlay.remove());

        buttonContainer.append(copyBtn, downloadBtn, deleteOldBtn, closeBtn);
        container.appendChild(textarea);
        container.appendChild(buttonContainer);
        overlay.appendChild(container);
        document.body.appendChild(overlay);
      });
      container.appendChild(proxy);
      log('Proxy inserted into footer.');
    }
  }

  function apply() {
    ensureStyles();
    const found = findFooter();
    if (!found) return false;
    if (footerEl !== found) footerEl = found;
    footerEl.setAttribute(FOOTER_FLAG, '1');
    ensureProxy(footerEl);
    return true;
  }

  function hideDuringResize() {
    if (!footerEl) return;
    footerEl.setAttribute(HIDE_FLAG, '1');
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      apply();
      footerEl.removeAttribute(HIDE_FLAG);
      resizeTimer = null;
    }, RESIZE_DELAY);
  }

  function init() {
    apply();
    const obs = new MutationObserver(() => apply());
    obs.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('resize', hideDuringResize, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
