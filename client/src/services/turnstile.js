const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
let loading;
export async function challenge() {
  if (!sitekey) return;
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = resolve;
    script.onerror = () => {
      loading = null;
      reject(new Error('Could not load verification. Please retry.'));
    };
    document.head.append(script);
  });
  await loading;
  const dialog = document.createElement('dialog');
  const widget = document.createElement('div');
  dialog.append(widget);
  document.body.append(dialog);
  dialog.showModal();
  let handle;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Verification cancelled or expired. Try again.'));
      dialog.oncancel = fail;
      handle = window.turnstile.render(widget, {
        sitekey,
        size: 'compact',
        callback: resolve,
        'error-callback': fail,
        'expired-callback': fail,
      });
    });
  } finally {
    if (handle) window.turnstile.remove(handle);
    dialog.remove();
  }
}
