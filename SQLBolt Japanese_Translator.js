// ==UserScript==
// @name         SQLBolt partial translator
// @namespace    http://tampermonkey.net/
// @version      0.3
// @match        https://sqlbolt.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(async () => {
  'use strict';

  if (!('Translator' in window)) {
    console.log('Translator API is not available.');
    return;
  }

  let translator;
  try {
    translator = await Translator.create({
      sourceLanguage: 'en',
      targetLanguage: 'ja'
    });
  } catch (err) {
    console.error('Failed to create translator:', err);
    return;
  }

  const STYLE_ID = 'sqlbolt-ja-style';

  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .sqlbolt-ja-translation {
        margin-top: 6px;
        padding: 8px 10px;
        border-left: 3px solid #4a90e2;
        background: #f7fbff;
        color: #222;
        font-size: 0.95em;
        line-height: 1.7;
        white-space: pre-wrap;
      }

      .sqlbolt-ja-translation-inline {
        display: block;
        margin-top: 6px;
      }

      li.active .sqlbolt-ja-translation-inline {
        padding-left: 0.5rem;
      }

      .sqlbolt-ja-token-code {
        font-family: monospace;
        background: rgba(0, 0, 0, 0.06);
        padding: 0.1em 0.35em;
        border-radius: 4px;
      }

      .sqlbolt-ja-token-i {
        font-style: italic;
      }
      body .content .exercise .body .tasks_and_continue .tasks_list {
        height: 32rem;
        overflow-y: scroll;
      }
    `;
    document.head.appendChild(style);
  }

  function isVisible(el) {
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function shouldSkip(el) {
    if (!el) return true;
    if (el.dataset.translated === 'true') return true;
    if (!isVisible(el)) return true;
    if (el.closest('.sqlbolt-ja-translation')) return true;
    if (el.closest('code, pre, textarea, script, style')) return true;

    const text = el.textContent?.trim() ?? '';
    if (!text || text.length < 3) return true;

    return false;
  }

  async function translateText(text) {
    return await translator.translate(text);
  }

  function escapeHtml(str) {
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function insertTokens(el) {
    const clone = el.cloneNode(true);
    const tokens = [];
    let index = 0;

    clone.querySelectorAll('code, i').forEach(node => {
      const token = `__token_${index}__`;
      tokens.push({
        token,
        tagName: node.tagName.toLowerCase(),
        text: node.textContent
      });
      node.replaceWith(document.createTextNode(token));
      index++;
    });

    const text = clone.textContent.replace(/\s+/g, ' ').trim();
    return { text, tokens };
  }

  function restoreTokensToHtml(translatedText, tokens) {
      // console.log(translatedText);
      // console.log(tokens);
    let html = escapeHtml(translatedText);

    for (const item of tokens) {
      let replacement = '';
      if (item.tagName === 'code') {
          console.log(`replace ${item.tagName}`);
        replacement = `<code class="sqlbolt-ja-token-code">${escapeHtml(item.text)}</code>`;
      } else if (item.tagName === 'i') {
          console.log(`replace ${item.tagName}`);
        replacement = `<i class="sqlbolt-ja-token-i">${escapeHtml(item.text)}</i>`;
      } else {
        replacement = escapeHtml(item.text);
      }
      console.log(item.token, replacement);
      html = html.replaceAll(item.token, replacement);
    }

    return html;
  }

  function addTranslationBelowBlock(el, translatedHtml) {
    const box = document.createElement('div');
    box.className = 'sqlbolt-ja-translation';
    box.innerHTML = translatedHtml;
    el.insertAdjacentElement('afterend', box);
  }

  function addTranslationInsideLi(li, translatedHtml) {
    const box = document.createElement('div');
    box.className = 'sqlbolt-ja-translation sqlbolt-ja-translation-inline';
    box.innerHTML = translatedHtml;
    li.appendChild(box);
  }

  async function processElement(el) {
    if (shouldSkip(el)) return;

    const { text: original, tokens } = insertTokens(el);
      // console.log(tokens);
    if (!original) return;

    try {
      const justTranslated = await translateText(original);
      if (!justTranslated || justTranslated === original) return;

      const translatedHtml = restoreTokensToHtml(justTranslated, tokens);

      if (el.tagName === 'LI') {
        addTranslationInsideLi(el, translatedHtml);
      } else {
        addTranslationBelowBlock(el, translatedHtml);
      }

      el.dataset.translated = 'true';
    } catch (err) {
      console.error('translate failed:', err, original);
    }
  }

  async function processPage() {
    const targets = document.querySelectorAll('h1, h2, h3, p, li');
    for (const el of targets) {
      await processElement(el);
    }
  }

  await processPage();
})();