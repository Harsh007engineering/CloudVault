import { useTheme } from '../../context/useTheme';
export default function Dialog({ title, close, children, wide }) {
  const { isXP } = useTheme();
  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/60 p-2 grid place-items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close?.();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={
          'w-full min-w-0 max-h-[94dvh] overflow-auto shadow-2xl ' +
          (wide ? 'max-w-5xl ' : 'max-w-md ') +
          (isXP ? 'xp-window-dialog' : 'bg-white dark:bg-slate-900 rounded-2xl')
        }
      >
        <header
          className={
            isXP
              ? 'xp-titlebar'
              : 'flex items-center justify-between p-4 gap-3 border-b dark:border-slate-700'
          }
        >
          <h2 className={'truncate ' + (isXP ? 'xp-titlebar-text' : 'font-semibold')}>{title}</h2>
          {close && (
            <button
              aria-label="Close"
              className={isXP ? 'xp-btn-control xp-btn-close' : 'cv-btn'}
              onClick={close}
            >
              ✕
            </button>
          )}
        </header>
        <div className="p-4 space-y-4 text-sm break-words">{children}</div>
      </section>
    </div>
  );
}
