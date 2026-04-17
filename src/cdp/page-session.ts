import CDP from 'chrome-remote-interface';
import type CDPTypes from 'chrome-remote-interface';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ConsoleObserver } from './console-observer';
import { NetworkObserver } from './network-observer';

export class PageSession {
  public readonly client: CDPTypes.Client;
  public readonly targetId: string;
  public readonly host: string;
  public readonly port: number;

  constructor(client: CDP.Client, targetId: string, host: string, port: number) {
    this.client = client;
    this.targetId = targetId;
    this.host = host;
    this.port = port;
  }

  public async close(): Promise<void> {
    try {
      await CDP.Close({ id: this.targetId, host: this.host, port: this.port });
    } catch (error) {
      void error;
    }
    await this.client.close();
  }

  public async navigate(url: string): Promise<void> {
    await this.client.Page.navigate({ url });
    await this.client.Page.loadEventFired();
  }

  public async evaluate<T>(expression: string): Promise<T> {
    const transientMarkers = [
      'Execution context was destroyed',
      'Cannot find context with specified id',
      'Target closed',
      'Cannot access a disposed frame'
    ];
    const maxRetries = 2;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const result = await this.client.Runtime.evaluate({
          expression,
          returnByValue: true,
          awaitPromise: true
        });
        if (!result.exceptionDetails) {
          return result.result.value as T;
        }
        const message = result.exceptionDetails.text || 'Evaluation failed';
        if (attempt < maxRetries && transientMarkers.some((marker) => message.includes(marker))) {
          await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
          continue;
        }
        throw new Error(`Evaluation failed: ${message}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (attempt < maxRetries && transientMarkers.some((marker) => message.includes(marker))) {
          await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
          continue;
        }
        throw error;
      }
    }
    throw new Error('Evaluation failed: retry limit reached');
  }

  public async getUrl(): Promise<string> {
    return this.evaluate<string>('window.location.href');
  }

  public async getTitle(): Promise<string> {
    return this.evaluate<string>('document.title');
  }

  public async takeScreenshot(filePath: string): Promise<void> {
    const { data } = await this.client.Page.captureScreenshot({ format: 'png' });
    const buffer = Buffer.from(data, 'base64');
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  public async scrollIntoView(selector: string): Promise<void> {
    await this.evaluate(`(() => {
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
      const el = querySelectorDeep(${JSON.stringify(selector)});
      if (el) {
        el.scrollIntoView({ block: 'center', inline: 'center' });
      }
    })()`);
  }

  public async focus(selector: string): Promise<void> {
    await this.evaluate(`(() => {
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
      const el = querySelectorDeep(${JSON.stringify(selector)});
      if (el && typeof el.focus === 'function') {
        el.focus();
      }
    })()`);
  }

  public async setValue(selector: string, value: string): Promise<void> {
    await this.evaluate(`(() => {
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
      const el = querySelectorDeep(${JSON.stringify(selector)});
      if (!el) return false;
      const value = ${JSON.stringify(value)};
      if ('value' in el) {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    })()`);
  }

  public async selectOption(selector: string, value: string): Promise<boolean> {
    const selected = await this.evaluate<boolean>(`(() => {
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
      const el = querySelectorDeep(${JSON.stringify(selector)});
      if (!el || el.tagName !== 'SELECT') return false;
      const value = ${JSON.stringify(value)};
      const option = Array.from(el.options).find((opt) => opt.value === value || opt.label === value || opt.text === value);
      if (option) {
        option.selected = true;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      return false;
    })()`);
    return selected;
  }

  public async clickOptionByValue(value: string, panelSelectors?: string[]): Promise<string | null> {
    return this.evaluate<string | null>(`(() => {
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
            } catch (error) {
              void error;
            }
          }
        }
        return results;
      };

      const textContent = (node) => (node && typeof node.textContent === 'string'
        ? node.textContent.replace(/\\s+/g, ' ').trim()
        : '');
      const normalize = (value) => String(value || '').replace(/\\s+/g, ' ').trim().toLowerCase();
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
      const isVisible = (el) => {
        if (!el || typeof el.getBoundingClientRect !== 'function') {
          return false;
        }
        const style = window.getComputedStyle(el);
        if (!style || style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const panelSelectors = ${JSON.stringify(panelSelectors ?? [])};
      const panelRoots = panelSelectors.length > 0
        ? panelSelectors.flatMap((selector) => queryAllDeep(selector))
        : [document];
      const value = ${JSON.stringify(value)};
      const normalizedValue = normalize(value);
      const optionSelectors = [
        '[role="option"]',
        '.el-select-dropdown__item',
        '.ant-select-item-option',
        '.option',
        'li'
      ];

      let best = null;
      let bestScore = 0;
      const seen = new Set();
      for (const root of panelRoots) {
        if (!root) {
          continue;
        }
        for (const selector of optionSelectors) {
          const candidates = queryAllDeep(selector, root);
          for (const item of candidates) {
            if (!isVisible(item)) {
              continue;
            }
            const key = getSelectorDeep(item);
            if (!key || seen.has(key)) {
              continue;
            }
            seen.add(key);
            const text = normalize(textContent(item));
            const dataValue = normalize(item.getAttribute('data-value') || item.getAttribute('value'));
            const ariaLabel = normalize(item.getAttribute('aria-label'));
            const exact = text === normalizedValue || dataValue === normalizedValue || ariaLabel === normalizedValue;
            const contains = text.includes(normalizedValue) || dataValue.includes(normalizedValue) || ariaLabel.includes(normalizedValue);
            const score = exact ? 100 : (contains ? 60 : 0);
            if (score <= 0) {
              continue;
            }
            if (!best || score > bestScore) {
              best = item;
              bestScore = score;
            }
          }
        }
      }

      if (!best) {
        return null;
      }
      if (typeof best.scrollIntoView === 'function') {
        best.scrollIntoView({ block: 'center', inline: 'center' });
      }
      if (typeof best.click === 'function') {
        best.click();
      } else {
        best.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      }
      return getSelectorDeep(best);
    })()`);
  }

  public async setFileInputFiles(selector: string, filePaths: string[]): Promise<void> {
    const resolved = await this.client.Runtime.evaluate({
      expression: `(() => {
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
        return querySelectorDeep(${JSON.stringify(selector)});
      })()`,
      returnByValue: false
    });

    if (resolved.exceptionDetails) {
      throw new Error(`Evaluation failed: ${resolved.exceptionDetails.text}`);
    }

    const objectId = resolved.result.objectId;
    if (!objectId) {
      throw new Error('File input not found for selector');
    }

    try {
      let nodeId = 0;
      const requested = await this.client.DOM.requestNode({ objectId });
      nodeId = requested.nodeId ?? 0;
      if (!nodeId) {
        try {
          const described = await this.client.DOM.describeNode({ objectId });
          nodeId = described.node?.nodeId ?? 0;
        } catch {
          nodeId = 0;
        }
      }
      if (!nodeId) {
        const parts = selector
          .split('>>>')
          .map((part) => part.trim())
          .filter(Boolean);
        if (parts.length) {
          const { root } = await this.client.DOM.getDocument({ depth: 0, pierce: true });
          let currentNodeId = root.nodeId;
          for (let index = 0; index < parts.length; index += 1) {
            const { nodeId: matched } = await this.client.DOM.querySelector({
              nodeId: currentNodeId,
              selector: parts[index]!
            });
            if (!matched) {
              currentNodeId = 0;
              break;
            }
            if (index < parts.length - 1) {
              const described = await this.client.DOM.describeNode({ nodeId: matched, pierce: true });
              const nextRoot = described.node?.shadowRoots?.[0]?.nodeId ?? 0;
              if (!nextRoot) {
                currentNodeId = 0;
                break;
              }
              currentNodeId = nextRoot;
            } else {
              currentNodeId = matched;
            }
          }
          nodeId = currentNodeId;
        }
      }
      if (!nodeId) {
        throw new Error('File input not found for selector');
      }
      await this.client.DOM.setFileInputFiles({ nodeId, files: filePaths });
    } finally {
      await this.client.Runtime.releaseObject({ objectId });
    }
  }

  public async press(key: string): Promise<void> {
    const text = key.length === 1 ? key : undefined;
    await this.client.Input.dispatchKeyEvent({
      type: 'keyDown',
      key,
      ...(text ? { text } : {})
    });
    await this.client.Input.dispatchKeyEvent({
      type: 'keyUp',
      key
    });
  }

  public async click(selector: string): Promise<void> {
    const point = await this.evaluate<{ x: number; y: number } | null>(`(() => {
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
       const el = querySelectorDeep(${JSON.stringify(selector)});
       if (!el) return null;
       const rect = el.getBoundingClientRect();
       let offsetX = 0;
       let offsetY = 0;
       let doc = el.ownerDocument;
       while (doc && doc !== document) {
         const frame = doc.defaultView ? doc.defaultView.frameElement : null;
         if (!frame) {
           break;
         }
         const frameRect = frame.getBoundingClientRect();
         offsetX += frameRect.left;
         offsetY += frameRect.top;
         doc = frame.ownerDocument;
       }
       return {
         x: rect.left + rect.width / 2 + offsetX,
         y: rect.top + rect.height / 2 + offsetY
       };
    })()`);
    if (!point) {
      throw new Error('Element not found for click');
    }
    await this.client.Input.dispatchMouseEvent({
      type: 'mousePressed',
      x: point.x,
      y: point.y,
      button: 'left',
      clickCount: 1
    });
    await this.client.Input.dispatchMouseEvent({
      type: 'mouseReleased',
      x: point.x,
      y: point.y,
      button: 'left',
      clickCount: 1
    });
  }

  public createNetworkObserver(): NetworkObserver {
    return new NetworkObserver(this.client);
  }

  public createConsoleObserver(): ConsoleObserver {
    return new ConsoleObserver(this.client);
  }
}
