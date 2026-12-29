import { useEffect } from 'react';
const controls =
  'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]';
export default function DialogFocus() {
  useEffect(() => {
    let active, previous;
    const items = () =>
      [...active.querySelectorAll(controls)].filter((el) => el.getClientRects().length);
    function sync() {
      const next =
        document.querySelector('[data-idle] [role=dialog]') ||
        [...document.querySelectorAll('[role=dialog]')].at(-1);
      if (next === active) return;
      if (!next) {
        previous?.focus();
        previous = null;
      } else if (!active) previous = document.activeElement;
      active = next;
      if (!active) return;
      active.tabIndex = -1;
      if (!active.contains(document.activeElement))
        (
          active.querySelector('input:not([type=checkbox]):not([type=file])') ||
          items()[0] ||
          active
        ).focus();
    }
    function keys(e) {
      if (!active || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        const button = active.querySelector('[data-dismiss],[aria-label="Close"]');
        if (button) {
          e.preventDefault();
          button.click();
        }
      }
      if (e.key !== 'Tab') return;
      const list = items();
      const i = list.indexOf(document.activeElement);
      if (i === -1 || (e.shiftKey ? i === 0 : i === list.length - 1)) {
        e.preventDefault();
        (e.shiftKey ? list.at(-1) : list[0])?.focus();
      }
    }
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    sync();
    document.addEventListener('keydown', keys, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', keys, true);
    };
  }, []);
  return null;
}
