import type { PageSession } from '../cdp/page-session';
import type { PageSnapshot } from './types';

export const capturePageSnapshot = async (page: PageSession): Promise<PageSnapshot> => {
  return page.evaluate<PageSnapshot>(`(() => {
    const now = new Date().toISOString();
    const viewport = {
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1
    };

    const getSelector = (el) => {
      if (!el || !el.tagName) {
        return '';
      }
      if (el.id) {
        return '#' + el.id;
      }
      const parts = [];
      let current = el;
      while (current && current.nodeType === 1 && parts.length < 5) {
        const tag = current.tagName.toLowerCase();
        const parent = current.parentElement;
        if (!parent) {
          parts.unshift(tag);
          break;
        }
        const siblings = Array.from(parent.children).filter((child) => child.tagName === current.tagName);
        const index = siblings.indexOf(current);
        const suffix = siblings.length > 1 ? ':nth-of-type(' + (index + 1) + ')' : '';
        parts.unshift(tag + suffix);
        current = parent;
      }
      return parts.join(' > ');
    };

    const getSelectorDeep = (el) => {
      if (!el || !el.tagName) {
        return '';
      }
      const segments = [];
      let current = el;
      while (current) {
        const selector = getSelector(current);
        if (selector) {
          segments.unshift(selector);
        }
        const root = current.getRootNode();
        if (root && root.host) {
          current = root.host;
          continue;
        }
        const doc = current.ownerDocument;
        const frame = doc && doc !== document && doc.defaultView ? doc.defaultView.frameElement : null;
        if (frame) {
          current = frame;
          continue;
        }
        break;
      }
      return segments.join(' >>> ');
    };

    const queryAllDeep = (selector, root = document) => {
      const results = Array.from(root.querySelectorAll(selector));
      const hosts = Array.from(root.querySelectorAll('*'));
      for (const host of hosts) {
        if (host.shadowRoot) {
          results.push(...queryAllDeep(selector, host.shadowRoot));
        }
        if (host.tagName === 'IFRAME') {
          try {
            if (host.contentDocument) {
              results.push(...queryAllDeep(selector, host.contentDocument));
            }
          } catch (e) {
            // cross-origin, ignore
          }
        }
      }
      return results;
    };

    const textContent = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const readText = (node) => {
      if (!node) {
        return '';
      }
      return textContent(node.textContent || node.innerText || '');
    };

    const getLabel = (el) => {
      if (!el) {
        return '';
      }
      const doc = el.ownerDocument || document;
      if (el.labels && el.labels.length) {
        return readText(el.labels[0]);
      }
      const label = el.closest('label');
      if (label) {
        return readText(label);
      }
      const id = el.getAttribute('id');
      if (id) {
        const linked = doc.querySelector('label[for="' + id + '"]');
        if (linked) {
          return readText(linked);
        }
      }
      return '';
    };

    const getName = (el) => {
      if (!el) {
        return '';
      }
      const doc = el.ownerDocument || document;
      const aria = el.getAttribute('aria-label');
      if (aria) {
        return textContent(aria);
      }
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const target = doc.getElementById(labelledBy);
        if (target) {
          return readText(target);
        }
      }
      const label = getLabel(el);
      if (label) {
        return label;
      }
      const title = el.getAttribute('title');
      if (title) {
        return textContent(title);
      }
      const alt = el.getAttribute('alt');
      if (alt) {
        return textContent(alt);
      }
      const text = readText(el);
      return text;
    };

    const isVisible = (node) => {
      const style = window.getComputedStyle(node);
      if (!style || style.visibility === 'hidden' || style.display === 'none') {
        return false;
      }
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const isDisabled = (node) => {
      if (node.disabled) {
        return true;
      }
      const ariaDisabled = node.getAttribute('aria-disabled');
      return ariaDisabled === 'true';
    };

    const isObscured = (node) => {
      const rect = node.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const doc = node.ownerDocument || document;
      const top = doc.elementFromPoint(x, y);
      return top ? !node.contains(top) && top !== node : false;
    };

    const getContextText = (node) => {
      const container = node.closest('form, section, main, dialog, [role="dialog"]');
      if (!container) {
        return '';
      }
      return readText(container);
    };

    const candidates = queryAllDeep('button, input, select, textarea, a, [role], [tabindex]');

    const interactiveElements = candidates.map((el) => {
      const tagName = el.tagName.toUpperCase();
      const inputType = el.getAttribute('type') || '';
      const fallbackRole = tagName === 'A'
        ? 'link'
        : tagName === 'BUTTON'
          ? 'button'
          : tagName === 'SELECT'
            ? 'combobox'
            : tagName === 'TEXTAREA'
              ? 'textbox'
              : tagName === 'INPUT'
                ? (inputType === 'checkbox'
                  ? 'checkbox'
                  : inputType === 'radio'
                    ? 'radio'
                    : inputType === 'search'
                      ? 'searchbox'
                      : 'textbox')
                : '';
      const role = el.getAttribute('role') || fallbackRole;
      const text = readText(el);
      const name = getName(el);
      const placeholder = el.getAttribute('placeholder') || '';
      const label = getLabel(el);
      const type = inputType;
      const selector = getSelectorDeep(el);
      return {
        tagName,
        role,
        text,
        name,
        label,
        placeholder,
        type,
        selector,
        visible: isVisible(el),
        disabled: isDisabled(el),
        obscured: isObscured(el),
        stable: true,
        context: {
          sectionText: getContextText(el)
        }
      };
    });

    const accessibilityNodes = interactiveElements.map((item) => ({
      selector: item.selector,
      role: item.role || undefined,
      name: item.name || item.text || undefined,
      disabled: item.disabled || undefined,
      focused: document.activeElement ? getSelector(document.activeElement) === item.selector : false
    }));

    const shadowRoots = queryAllDeep('*')
      .filter((el) => el.shadowRoot)
      .map((el) => ({ hostSelector: getSelector(el) }))
      .filter((entry) => entry.hostSelector);

    const scrollables = Array.from(document.querySelectorAll('*'))
      .filter((el) => {
        const style = window.getComputedStyle(el);
        const overflow = style ? style.overflow + style.overflowY + style.overflowX : '';
        const canScroll = el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth;
        return canScroll && /auto|scroll/.test(overflow);
      })
      .map((el) => ({ selector: getSelector(el) }))
      .filter((entry) => entry.selector);

    const active = document.activeElement;
    const activeElement = active ? {
      tagName: active.tagName,
      text: readText(active)
    } : undefined;

    return {
      capturedAt: now,
      url: window.location.href,
      title: document.title,
      viewport,
      activeElement,
      accessibility: {
        nodes: accessibilityNodes
      },
      interactiveElements,
      frames: Array.from(document.querySelectorAll('iframe')).map((frame) => ({
        url: frame.src || '',
        name: frame.name || frame.getAttribute('name') || ''
      })),
      shadowRoots,
      scrollables,
      overlays: Array.from(document.querySelectorAll('[role="dialog"], .modal, .drawer')).map((el) => ({
        selector: getSelector(el),
        text: readText(el)
      })),
      loadingIndicators: Array.from(document.querySelectorAll('[aria-busy="true"], .loading, .spinner, .skeleton'))
        .map((el) => ({
          selector: getSelector(el),
          text: readText(el)
        }))
    };
  })()`);
};
