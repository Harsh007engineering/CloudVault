import { useEffect, useState, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import Dialog from '../common/Dialog';
import api from '../../services/api';
export default function SessionGuard() {
  const { user, logout, refreshUser } = useAuth();
  const [seconds, warn] = useState(null);
  const deadline = useRef(0);
  const age = user?.sessionMaxAge;
  useEffect(() => {
    if (!age) {
      warn(null);
      return;
    }
    const warning = Math.min(age / 4, 60000);
    let ending = false,
      lastPing = Date.now();
    deadline.current = Date.now() + age;
    function active() {
      if (deadline.current - Date.now() <= warning) return;
      deadline.current = Date.now() + age;
      if (Date.now() - lastPing > Math.min(age / 4, 60000)) {
        lastPing = Date.now();
        api.get('/auth/me').catch((e) => {
          if (e.statusCode === 401 || e.statusCode === 403) refreshUser();
        });
      }
    }
    function tick() {
      const ms = deadline.current - Date.now();
      if (ms <= 0 && !ending) {
        ending = true;
        logout()
          .then(() => location.replace('/login'))
          .catch(() => {
            setTimeout(() => {
              ending = false;
            }, 5000);
            warn(0);
          });
      } else if (ms > 0 && ms <= warning) warn(Math.ceil(ms / 1000));
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    events.forEach((k) => window.addEventListener(k, active));
    const timer = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      events.forEach((k) => window.removeEventListener(k, active));
      document.removeEventListener('visibilitychange', tick);
    };
  }, [age, logout, refreshUser]);
  if (!user || seconds === null) return null;
  return (
    <div data-idle className="fixed inset-0 z-[300] bg-slate-950">
      <Dialog title="Still using this computer?">
        <p role="status">
          {seconds ? 'Signing out in ' + seconds + ' seconds.' : 'Sign-out unavailable. Retrying…'}
        </p>
        {seconds > 0 && (
          <button
            className="cv-btn primary"
            onClick={async () => {
              await refreshUser();
              deadline.current = Date.now() + age;
              warn(null);
            }}
          >
            Stay signed in
          </button>
        )}
      </Dialog>
    </div>
  );
}
