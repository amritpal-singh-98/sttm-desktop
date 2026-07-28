import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';

/**
 * Keys a focused `<button>` already acts on natively. Letting a shortcut fire as
 * well double-handles them — pressing Space on the focused autoplay button would
 * both click it and hit its Space shortcut, toggling twice and appearing dead.
 *
 * Deliberately NOT every key: a button keeps DOM focus after a mouse click, so
 * suppressing all shortcuts while one is focused would silently disable the
 * arrow-key line navigation until the user happened to click elsewhere.
 */
const BUTTON_ACTIVATION_KEYS = ['Space', 'Enter', 'NumpadEnter'];

export const shouldIgnoreShortcut = (event) => {
  const { target } = event;
  if (!(target instanceof Element)) {
    return false;
  }

  if (target.closest('.disable-kb-shortcuts, [contenteditable="true"], textarea, select')) {
    return true;
  }

  if (target.closest('button') && BUTTON_ACTIVATION_KEYS.includes(event.code)) {
    return true;
  }

  const input = target.closest('input');
  // A range input owns the arrow keys natively, but Space is not one of its
  // controls — so the autoplay shortcut keeps working while the speed slider has
  // focus, which is precisely where the operator's hand already is.
  return input ? input.type !== 'range' || event.code !== 'Space' : false;
};

export const useKeys = (key, shortcutType, cb) => {
  const callbackRef = useRef(cb);

  useEffect(() => {
    callbackRef.current = cb;
  });

  useEffect(() => {
    const handle = (event) => {
      if (shouldIgnoreShortcut(event)) {
        return;
      }

      const defaultException = ['Space', 'ArrowUp', 'ArrowDown'];
      if (defaultException.includes(event.code)) {
        event.preventDefault();
      }

      if (shortcutType === 'single') {
        if (event.code === key) {
          callbackRef.current(event);
        }
      }
      if (shortcutType === 'combination') {
        if (event.code === key && (event.ctrlKey || event.metaKey)) {
          callbackRef.current(event);
        }
      }
    };

    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, [key, shortcutType]);
};

useKeys.propTypes = {
  key: PropTypes.string,
  cb: PropTypes.function,
};
