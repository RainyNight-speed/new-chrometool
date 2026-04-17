import type { PageSession } from '../cdp/page-session';
import type { ReadyState, ReadinessOptions } from './types';

export const evaluateReadiness = async (
  page: PageSession,
  selector: string,
  options: ReadinessOptions = {}
): Promise<ReadyState> => {
  const stabilityDelayMs = options.stabilityDelayMs ?? 120;
  const includeLoadingCheck = options.includeLoadingCheck ?? true;
  const allowObscured = options.allowObscured ?? false;
  const allowHidden = options.allowHidden ?? false;
  const result = await page.evaluate<{
    exists: boolean;
    visible: boolean;
    disabled: boolean;
    obscured: boolean;
    stable: boolean;
    loadingDetected: boolean;
  }>(`(() => {
    const selector = ${JSON.stringify(selector)};
    const querySelectorDeep = (value) => {
      const parts = String(value).split('>>>').map((part) => part.trim()).filter(Boolean);
      let root = document;
      let el = null;
      const getNextRoot = (node) => {
        if (!node) return null;
        if (node.shadowRoot) return node.shadowRoot;
        if (node.tagName === 'IFRAME') {
          try {
            return node.contentDocument;
          } catch (e) {
            return null;
          }
        }
        return null;
      };
      for (let i = 0; i < parts.length; i += 1) {
        const part = parts[i];
        el = root.querySelector(part);
        if (!el) {
          return null;
        }
        if (i < parts.length - 1) {
          root = getNextRoot(el);
          if (!root) {
            return null;
          }
        }
      }
      return el;
    };
    const delay = ${stabilityDelayMs};
    const el = querySelectorDeep(selector);
    if (!el) {
      return { exists: false, visible: false, disabled: false, obscured: false, stable: false, loadingDetected: false };
    }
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
    const elementFromPointForNode = (node, x, y) => {
      if (node && typeof node.getRootNode === 'function') {
        const root = node.getRootNode();
        if (root && typeof root.elementFromPoint === 'function') {
          return root.elementFromPoint(x, y);
        }
      }
      return document.elementFromPoint(x, y);
    };
    const isObscured = (node) => {
      const rect = node.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const top = elementFromPointForNode(node, x, y);
      if (!top) {
        return false;
      }
      if (top === node || node.contains(top)) {
        return false;
      }
      const root = typeof node.getRootNode === 'function' ? node.getRootNode() : null;
      if (root && root.host && top === root.host) {
        return false;
      }
      if (top.shadowRoot && top.shadowRoot.contains(node)) {
        return false;
      }
      return true;
    };
    const rect = el.getBoundingClientRect();
    const hasLoading = ${includeLoadingCheck} &&
      Array.from(document.querySelectorAll('[aria-busy="true"], .loading, .spinner, .skeleton')).some((node) => {
        if (!isVisible(node)) {
          return false;
        }
        if (node.getAttribute('aria-busy') === 'true') {
          return true;
        }
        if (node.classList.contains('spinner') || node.classList.contains('skeleton')) {
          return true;
        }
        return (node.textContent || '').trim().length > 0;
      });
    return new Promise((resolve) => {
      setTimeout(() => {
        const rect2 = el.getBoundingClientRect();
        const stable = Math.abs(rect.left - rect2.left) < 1 &&
          Math.abs(rect.top - rect2.top) < 1 &&
          Math.abs(rect.width - rect2.width) < 1 &&
          Math.abs(rect.height - rect2.height) < 1;
        resolve({
          exists: true,
          visible: isVisible(el),
          disabled: isDisabled(el),
          obscured: isObscured(el),
          stable,
          loadingDetected: hasLoading
        });
      }, delay);
    });
  })()`);

  const reasons: string[] = [];
  if (!result.exists) {
    reasons.push('missing');
  }
  if (result.exists && !result.visible) {
    if (!allowHidden) {
      reasons.push('not_visible');
    }
  }
  if (result.exists && result.disabled) {
    reasons.push('disabled');
  }
  if (result.exists && result.obscured) {
    if (!allowObscured) {
      reasons.push('obscured');
    }
  }
  if (result.exists && !result.stable) {
    reasons.push('unstable');
  }
  if (result.loadingDetected) {
    reasons.push('loading');
  }
  if (options.includeNetworkCheck && (options.pendingRequests ?? 0) > 0) {
    reasons.push('network_busy');
  }

  return {
    ready: reasons.length === 0,
    reasons,
    details: {
      ...result,
      pendingRequests: options.pendingRequests ?? 0
    }
  };
};
