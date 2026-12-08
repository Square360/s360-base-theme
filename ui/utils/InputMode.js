/**
 * @file
 * Keeps a data attribute on elements in sync with how the user is interacting:
 * 'keyboard' or 'mouse' (touch counts as mouse).
 *
 * The attribute stays on the calling element. Only one set of document
 * listeners exists no matter how many elements are tracked, and they are
 * removed when the last element is untracked.
 */

const KEYBOARD_KEYS = [
  'Tab',
  'Enter',
  ' ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
];

const tracked = new Map();
let mode = null;

const setMode = (nextMode) => {
  if (nextMode === mode) return;

  mode = nextMode;
  tracked.forEach((attribute, element) => element.setAttribute(attribute, mode));
};

const handleKeydown = (evt) => {
  if (KEYBOARD_KEYS.includes(evt.key)) setMode('keyboard');
};

const handleMouse = () => setMode('mouse');

/**
 * Starts keeping an element's input mode attribute up to date.
 *
 * @param {HTMLElement} element - The element that carries the attribute.
 * @param {string} [attribute='data-input'] - The attribute to set.
 * @returns {Function} Call it to stop tracking the element.
 */
export const trackInputMode = (element, attribute = 'data-input') => {
  if (!tracked.size) {
    document.addEventListener('keydown', handleKeydown);
    // pointerdown covers touch, which has no hover. It fires before focus
    // moves, so focusout handlers already see the mouse/touch mode.
    document.addEventListener('pointerdown', handleMouse);
    document.addEventListener('mouseover', handleMouse);
  }

  tracked.set(element, attribute);

  if (mode) element.setAttribute(attribute, mode);

  return () => {
    tracked.delete(element);

    if (!tracked.size) {
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('pointerdown', handleMouse);
      document.removeEventListener('mouseover', handleMouse);
    }
  };
};
