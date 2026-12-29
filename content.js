// Content script for X (Twitter) that masks:
//   1) Names/IDs in the account switcher menu (always on, no toggle)
//   2) Author names/IDs in the timeline (can be toggled on/off)
//
// Approach:
//   X's class names (css-xxxx, r-xxxx) change between builds, so we never
//   rely on them. Instead we use only structural features:
//     - data-testid attributes (relatively stable)
//     - "leaf spans" (spans without child elements) inside div[dir="ltr"]

(function () {
  'use strict';

  // ============================================================
  // Shared utilities
  // ============================================================

  function maskText(original) {
    const trimmed = original.trim();
    if (trimmed.startsWith('@')) {
      return '@' + '•'.repeat(8);
    }
    return '•'.repeat(Math.min(Math.max(trimmed.length, 4), 8));
  }

  // Avoids masking symbol-only text (separators such as "·").
  // Text is only a target if it contains at least one letter or digit.
  function hasLetterOrDigit(text) {
    return /[\p{L}\p{N}]/u.test(text);
  }

  // ============================================================
  // 1) Account switcher menu (always masked)
  // ============================================================

  const MASK_TESTIDS = [
    'UserCell',                        // each row in the account switcher menu
    'SideNav_AccountSwitcher_Button',  // current account button in the left sidebar
    'AccountSwitcher_Switch_Button'    // buttons for the other accounts
  ];
  const LOGOUT_TESTID = 'AccountSwitcher_Logout_Button';

  const MASK_SELECTOR = MASK_TESTIDS.map((id) => `[data-testid="${id}"]`).join(',');
  const LOGOUT_SELECTOR = `[data-testid="${LOGOUT_TESTID}"]`;

  // Word used in place of "@handle" inside the logout label, per UI language
  // (detected from <html lang="...">; unknown languages fall back to "Account").
  const ACCOUNT_WORD_BY_LANG = {
    ja: 'アカウント', en: 'account', de: 'Account', fr: 'compte', es: 'cuenta',
    it: 'account', pt: 'conta', ko: '계정', zh: '账号', ru: 'аккаунт',
    nl: 'account', tr: 'hesap', ar: 'الحساب', id: 'akun', th: 'บัญชี',
    vi: 'tài khoản', pl: 'konto'
  };

  function getAccountWord() {
    const lang = (document.documentElement.lang || 'en').toLowerCase().split('-')[0];
    return ACCOUNT_WORD_BY_LANG[lang] || 'Account';
  }

  function maskSwitcherSpan(span) {
    if (span.dataset.xhideMasked === '1') return;
    if (span.children.length > 0) return;
    const original = span.textContent;
    if (!original || !original.trim()) return;
    if (!span.closest('div[dir="ltr"]')) return;

    span.textContent = maskText(original);
    span.dataset.xhideMasked = '1';
  }

  // The logout button embeds the ID inside a sentence (e.g. "@handle abmelden"
  // or "Log out @handle"), so only the "@handle" part is replaced rather than
  // the whole text.
  function maskLogoutSpan(span) {
    if (span.dataset.xhideMasked === '1') return;
    if (span.children.length > 0) return;
    const original = span.textContent;
    if (!original) return;

    const handlePattern = /@\w+/;
    if (!handlePattern.test(original)) return;

    span.textContent = original.replace(handlePattern, getAccountWord());
    span.dataset.xhideMasked = '1';
  }

  // UserCell is a shared component also used in search suggestions, "who to
  // follow" widgets, etc. Rows inside the account switcher menu (both the
  // current account and the other accounts) have a role="group" ancestor,
  // which the other places do not, so we use that to target only the menu.
  function isAccountSwitcherUserCell(container) {
    if (container.getAttribute('data-testid') !== 'UserCell') return true;
    return !!container.closest('[role="group"]');
  }

  function processSwitcherContainer(container) {
    if (!isAccountSwitcherUserCell(container)) return;
    container.querySelectorAll('span').forEach(maskSwitcherSpan);
  }

  function processLogoutContainer(container) {
    container.querySelectorAll('span').forEach(maskLogoutSpan);
  }

  // ---- New layout: the account button at the bottom of the left rail
  // ("name @handle" + "..." button) has no data-testid. Find a text node that is
  // exactly "@handle" inside the rail, climb to the smallest container that holds
  // both name and handle, and mask all text inside it.

  const HANDLE_TEXT = /^@\w{1,15}$/;

  // React often splits "@handle" into several text nodes ("@" + "handle", with a
  // comment node between), so we match on an element's combined textContent
  // instead of a single text node.
  function leafHandleElements(box) {
    return Array.from(box.querySelectorAll('*')).filter(
      (el) => el.children.length === 0 && HANDLE_TEXT.test((el.textContent || '').trim())
    );
  }

  // Masks a block that holds a name and a handle: the handle element becomes a
  // single "@••••••••" (extra text nodes emptied, nodes are kept so React doesn't
  // break), every other text becomes dots, and avatar alt text with the handle is
  // masked as well.
  function maskAccountBlock(box) {
    const handleEls = leafHandleElements(box);
    handleEls.forEach((el) => {
      const nodes = textNodesOf(el);
      nodes.forEach((n, i) => { n.nodeValue = i === 0 ? '@' + '•'.repeat(8) : ''; });
    });
    textNodesOf(box).forEach((n) => {
      if (!n.nodeValue.trim()) return;
      if (handleEls.some((el) => el.contains(n))) return;
      n.nodeValue = maskText(n.nodeValue);
    });
    box.querySelectorAll('img[alt]').forEach((img) => {
      if (img.alt.startsWith('@')) img.alt = '@' + '•'.repeat(8);
    });
  }

  // New layout: the account button at the bottom of the left rail is a
  // <button aria-haspopup="menu"> (name + "@handle" + "..." icon, avatar).
  function processRailAccount() {
    document.querySelectorAll('[aria-haspopup="menu"]').forEach((btn) => {
      if (leafHandleElements(btn).length > 0) maskAccountBlock(btn);
    });
  }

  let railScheduled = false;
  function scheduleRailAccount() {
    if (railScheduled) return;
    railScheduled = true;
    requestAnimationFrame(() => {
      railScheduled = false;
      processRailAccount();
    });
  }

  function scanSwitcher(root) {
    const base = root || document;
    base.querySelectorAll(MASK_SELECTOR).forEach(processSwitcherContainer);
    base.querySelectorAll(LOGOUT_SELECTOR).forEach(processLogoutContainer);
  }

  // ============================================================
  // 2) Author names/IDs in the timeline (toggleable)
  // ============================================================

  const TIMELINE_NAME_SELECTOR = '[data-testid="tweet"] [data-testid="User-Name"]';

  let timelineMaskEnabled = true; // default until storage has been read

  function maskTimelineSpan(span) {
    if (span.dataset.xhideTlMasked === '1') return;
    if (span.children.length > 0) return;
    const original = span.textContent;
    if (!original) return;
    const trimmed = original.trim();
    if (!trimmed || !hasLetterOrDigit(trimmed)) return; // skip separators like "·"

    span.dataset.xhideTlOriginal = original; // kept so the toggle can restore it
    span.textContent = maskText(original);
    span.dataset.xhideTlMasked = '1';
  }

  function unmaskTimelineSpan(span) {
    if (span.dataset.xhideTlMasked !== '1') return;
    if (span.dataset.xhideTlOriginal !== undefined) {
      span.textContent = span.dataset.xhideTlOriginal;
    }
    delete span.dataset.xhideTlMasked;
    delete span.dataset.xhideTlOriginal;
  }

  function processTimelineContainer(container) {
    container.querySelectorAll('span').forEach((span) => {
      if (timelineMaskEnabled) {
        maskTimelineSpan(span);
      } else {
        unmaskTimelineSpan(span);
      }
    });
  }

  function scanTimeline(root) {
    (root || document).querySelectorAll(TIMELINE_NAME_SELECTOR).forEach(processTimelineContainer);
    (root || document).querySelectorAll(NOTIFICATION_SELECTOR).forEach(processNotificationContainer);
    (root || document).querySelectorAll(AUTHOR_SELECTOR).forEach(processAuthorContainer);
    processNotificationsPageLinks(root || document.documentElement);
  }

  // ---- Notifications page: "X and Y liked your post" etc. ----
  // The names there are links to profiles (href="/username"). We mask the text
  // of those links, so it works regardless of the UI language.

  const NOTIFICATION_SELECTOR = '[data-testid="notification"]';
  const PROFILE_LINK_PATTERN = /^\/[A-Za-z0-9_]{1,15}$/;
  // Single-segment paths that look like a profile but are site pages
  // (e.g. the logout row in the account menu is <a href="/logout">).
  const NON_PROFILE_PATHS = new Set([
    'home', 'explore', 'notifications', 'messages', 'settings', 'search', 'compose',
    'login', 'logout', 'signup', 'i', 'tos', 'privacy', 'jobs', 'premium', 'lists',
    'bookmarks', 'communities', 'topics', 'grok', 'chat', 'following', 'followers'
  ]);

  function isProfileHref(href) {
    const m = /^\/([A-Za-z0-9_]{1,15})$/.exec(href || '');
    return !!m && !NON_PROFILE_PATHS.has(m[1].toLowerCase());
  }
  const notifOriginals = new WeakMap(); // text node -> original text

  function textNodesOf(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  function maskProfileLink(link) {
    if (link.dataset.xhideNotifMasked === '1') return;
    let masked = false;
    textNodesOf(link).forEach((node) => {
      const text = node.nodeValue;
      if (!text || !text.trim()) return;
      notifOriginals.set(node, text);
      node.nodeValue = maskText(text);
      masked = true;
    });
    if (masked) link.dataset.xhideNotifMasked = '1';
  }

  function unmaskProfileLink(link) {
    if (link.dataset.xhideNotifMasked !== '1') return;
    textNodesOf(link).forEach((node) => {
      if (notifOriginals.has(node)) node.nodeValue = notifOriginals.get(node);
    });
    delete link.dataset.xhideNotifMasked;
  }

  function processNotificationContainer(container) {
    container.querySelectorAll('a[href]').forEach((link) => {
      if (!isProfileHref(link.getAttribute('href'))) return;
      if (timelineMaskEnabled) {
        maskProfileLink(link);
      } else {
        unmaskProfileLink(link);
      }
    });
  }

  // ---- New layout (A/B test): no data-testid, author block is
  // <div id="..._r_4_-author"> containing profile links (name and @handle).
  // The middle of the id is generated, but the "-author" suffix is stable.

  const AUTHOR_SELECTOR = '[id$="-author"]';

  function processAuthorContainer(container) {
    container.querySelectorAll('a[href]').forEach((link) => {
      if (!isProfileHref(link.getAttribute('href'))) return;
      if (timelineMaskEnabled) {
        maskProfileLink(link);
      } else {
        unmaskProfileLink(link);
      }
    });
  }

  // ---- New layout, notifications page: rows like "<name> gefällt dein Post"
  // have no data-testid. On /notifications, mask the name text of profile links
  // in the main column. Links starting with "@" (e.g. "Antwort an @user"),
  // navigation and side columns are left alone.

  function isNotificationsPage() {
    return /^\/notifications(\/|$)/.test(location.pathname);
  }

  function processNotificationsPageLinks(root) {
    if (!isNotificationsPage()) return;
    const links = [];
    if (root.matches && root.matches('a[href]')) links.push(root);
    if (root.querySelectorAll) links.push(...root.querySelectorAll('a[href]'));
    links.forEach((link) => {
      if (!isProfileHref(link.getAttribute('href'))) return;
      if (link.closest('nav, aside, header, [role="navigation"], [role="complementary"]')) return;
      const text = link.textContent.trim();
      if (!text || text.startsWith('@')) return;
      if (timelineMaskEnabled) {
        maskProfileLink(link);
      } else {
        unmaskProfileLink(link);
      }
    });
  }

  // ---- New layout: the logout row in the account menu is <a href="/logout">
  // with text like "Log out @handle" / "@handle abmelden". Replace only the
  // "@handle" part with a generic word, keeping the rest of the sentence.

  function processLogoutLinks(root) {
    const links = [];
    if (root.matches && root.matches('a[href^="/logout"]')) links.push(root);
    if (root.querySelectorAll) links.push(...root.querySelectorAll('a[href^="/logout"]'));
    links.forEach((link) => {
      textNodesOf(link).forEach((node) => {
        if (/@\w+/.test(node.nodeValue || '')) {
          node.nodeValue = node.nodeValue.replace(/@\w+/, getAccountWord());
        }
      });
    });
  }

  // ---- New layout: account switcher menu rows.
  // Each account is <div role="menuitemradio"> with the name in div[dir="auto"]
  // and the handle in span[dir="ltr"]. menuitemradio is also used by other
  // menus, so only rows that contain a text node that is exactly "@handle"
  // are masked. Always on (like the rest of the switcher), no toggle.

  const MENU_ROW_SELECTOR = '[role="menuitemradio"]';

  function processAccountMenuRows(root) {
    const rows = [];
    if (root.matches && root.matches(MENU_ROW_SELECTOR)) rows.push(root);
    if (root.querySelectorAll) rows.push(...root.querySelectorAll(MENU_ROW_SELECTOR));
    rows.forEach((row) => {
      if (leafHandleElements(row).length > 0) maskAccountBlock(row);
    });
  }

  function unmaskAllTimeline() {
    document.querySelectorAll('span[data-xhide-tl-masked="1"]').forEach(unmaskTimelineSpan);
    document.querySelectorAll('a[data-xhide-notif-masked="1"]').forEach(unmaskProfileLink);
  }

  // ============================================================
  // Settings (timeline toggle)
  // ============================================================

  function applyTimelineSetting(enabled) {
    timelineMaskEnabled = enabled;
    if (enabled) {
      scanTimeline(document);
    } else {
      unmaskAllTimeline();
    }
  }

  if (chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get({ maskTimeline: true }, (items) => {
      timelineMaskEnabled = items.maskTimeline;
      scanTimeline(document);
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.maskTimeline) return;
      applyTimelineSetting(changes.maskTimeline.newValue);
    });
  }

  // ============================================================
  // Run
  // ============================================================

  function scanAll(root) {
    scanSwitcher(root);
    scanTimeline(root);
    processRailAccount();
    processLogoutLinks(root || document.documentElement);
    processAccountMenuRows(root || document.documentElement);
  }

  scanAll();

  const observer = new MutationObserver((mutations) => {
    scheduleRailAccount();
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return;

        processNotificationsPageLinks(node);
        processLogoutLinks(node);
        processAccountMenuRows(node);

        if (node.matches) {
          if (node.matches(MASK_SELECTOR)) processSwitcherContainer(node);
          if (node.matches(LOGOUT_SELECTOR)) processLogoutContainer(node);
          if (node.matches(TIMELINE_NAME_SELECTOR)) processTimelineContainer(node);
          if (node.matches(NOTIFICATION_SELECTOR)) processNotificationContainer(node);
          if (node.matches(AUTHOR_SELECTOR)) processAuthorContainer(node);
        }
        if (node.querySelectorAll) {
          node.querySelectorAll(MASK_SELECTOR).forEach(processSwitcherContainer);
          node.querySelectorAll(LOGOUT_SELECTOR).forEach(processLogoutContainer);
          node.querySelectorAll(TIMELINE_NAME_SELECTOR).forEach(processTimelineContainer);
          node.querySelectorAll(NOTIFICATION_SELECTOR).forEach(processNotificationContainer);
          node.querySelectorAll(AUTHOR_SELECTOR).forEach(processAuthorContainer);
        }
      });
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });
})();
