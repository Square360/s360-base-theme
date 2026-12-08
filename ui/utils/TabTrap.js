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
   * @param {string|HTMLElement} container - Selector or element to trap focus within.
   */
  constructor(container) {
    this.container = typeof container === 'string'
      ? document.querySelector(container)
      : container;
    this.enabled = false;
    this.handleKeydown = this.handleKeydown.bind(this);
  }

  enable() {
    if (!this.container || this.enabled) return;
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
    return [...this.container.querySelectorAll(FOCUSABLE_SELECTORS.join(','))]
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
    const inside = this.container.contains(active);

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
