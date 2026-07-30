import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';

/**
 * Keys a focused `<button>` already acts on natively. Letting a shortcut fire as
 * well double-handles them -- pressing Space on the focused autoplay button would
 * both click it and hit its Space shortcut, toggling twice and appearing dead.
 *
 * Deliberately NOT every key: a button keeps DOM focus after a mouse click, so
 * suppressing all shortcuts while one is focused would silently disable
 * arrow-key line navigation until focus moved elsewhere.
 */
const BUTTON_ACTIVATION_KEYS = ['Space', 'Enter', 'NumpadEnter'];

export const shouldIgnoreShortcut = (event) => {
  const { target } = event;
  if (!(target instanceof Element)) {
    return false;
  }

  // Controls that own the whole keyboard while focused, plus the opt-out marker
  // the Announcement editor already carried.
  //
  // A text input is deliberately NOT in this list. The search box is an
  // `<input type="search">`, and the app's shortcuts are expected to reach it
  // while the operator is still typing: Enter opens the first result and the
  // arrows walk the result list. A handler that must not act during text entry
  // says so itself, by checking whether the search box holds focus.
  if (target.closest('.disable-kb-shortcuts, [contenteditable="true"], textarea, select')) {
    return true;
  }

  return target.closest('button') !== null && BUTTON_ACTIVATION_KEYS.includes(event.code);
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
