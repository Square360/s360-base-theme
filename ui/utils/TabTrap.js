/**
 * @file
 * Keeps Tab / Shift+Tab focus cycling within a container.
 */

const FOCUSABLE_SELECTORS = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
];

export class TabTrap {
  /**
   * @param {string|HTMLElement|Array<string|HTMLElement>} container - Selector(s)
   *   or element(s) to trap focus within. Multiple containers form one cycle,
   *   in the order given. A container that is itself focusable is included.
   */
  constructor(container) {
    this.containers = (Array.isArray(container) ? container : [container])
      .map(item => (typeof item === 'string' ? document.querySelector(item) : item))
      .filter(Boolean);
    this.enabled = false;
    this.handleKeydown = this.handleKeydown.bind(this);
  }

  enable() {
    if (!this.containers.length || this.enabled) return;
    this.enabled = true;
    document.addEventListener('keydown', this.handleKeydown);
  }

  disable() {
    if (!this.enabled) return;
    this.enabled = false;
    document.removeEventListener('keydown', this.handleKeydown);
  }

  /**
   * Focusable elements are queried on each keypress so content added after
   * enabling is included. Hidden elements are skipped.
   * @returns {HTMLElement[]}
   */
  getFocusable() {
    const selector = FOCUSABLE_SELECTORS.join(',');

    return this.containers
      .flatMap(container => [
        ...(container.matches(selector) ? [container] : []),
        ...container.querySelectorAll(selector),
      ])
      .filter(el => el.checkVisibility());
  }

  /**
   * @param {KeyboardEvent} e
   */
  handleKeydown(e) {
    if (e.key !== 'Tab') return;

    const focusable = this.getFocusable();
    if (!focusable.length) {
      e.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = this.containers.some(container => container.contains(active));

    if (e.shiftKey && (active === first || !inside)) {
      e.preventDefault();
      last.focus();
    }
    else if (!e.shiftKey && (active === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }
}
