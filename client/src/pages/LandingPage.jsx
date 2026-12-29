import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Cloud, ShieldCheck } from 'lucide-react';
import ThemeToggle from '../components/common/ThemeToggle';
import { useTheme } from '../context/useTheme';
import { useAuth } from '../context/AuthContext';
import LabGuide from '../landing/LabGuide';
import Demo from '../landing/Demo';
import api from '../services/api';
export default function LandingPage() {
  const { isXP } = useTheme();
  const { isAuthenticated } = useAuth();
  const [status, set] = useState('Checking availability…');
  useEffect(() => {
    api
      .get('/health')
      .then(() => set('Service online'))
      .catch(() => set('Service unavailable'));
  }, []);
  return (
    <div className="welcome min-h-dvh">
      <div className="max-w-7xl mx-auto px-3 sm:px-8">
        <header className="flex items-center justify-between gap-2 flex-wrap py-5">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <span className="bg-blue-700 text-white p-2 rounded-xl">
              <Cloud size={22} />
            </span>
            CloudVault
          </Link>
          <nav className="cv-tools">
            <a href="#faq" className="text-sm hidden sm:block mr-3">
              FAQ
            </a>
            <ThemeToggle compact />
            {!isAuthenticated && (
              <Link className="cv-btn" to="/login">
                Sign in
              </Link>
            )}
          </nav>
        </header>
        <main className={isXP ? 'xp-window p-3' : 'pb-8'}>
          {isXP && (
            <h2 className="xp-titlebar xp-titlebar-text">
              Welcome to CloudVault • Windows XP Professional
            </h2>
          )}
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-14 items-center py-10 sm:py-16 lg:py-24">
            <section className="min-w-0">
              <p className="inline-flex gap-2 items-center font-semibold text-sm text-blue-800 dark:text-blue-300 mb-5">
                <ShieldCheck size={18} /> Built for shared lab computers
              </p>
              <h1 className="font-extrabold tracking-[-0.055em] text-[clamp(2.3rem,5.3vw,4.6rem)] leading-[1.05]">
                Your coursework.
                <br />
                <span className="text-blue-700 dark:text-blue-400">Any lab PC.</span>
              </h1>
              <p className="cv-muted max-w-lg leading-relaxed my-6 sm:text-lg">
                Open your notes, run through assignments and share a report without signing in to your
                personal email.
              </p>
              <div className="cv-tools">
                <Link to={isAuthenticated ? '/dashboard' : '/signup'} className="cv-btn primary">
                  {isAuthenticated ? 'Open my vault' : 'Create my vault'} <ArrowRight size={16} />
                </Link>
                <a href="#demo" className="cv-btn">
                  Try the demo
                </a>
              </div>
              <p className="text-xs cv-muted mt-4">Username and password only · Five recovery codes</p>
            </section>
            <Demo />
          </div>
          <LabGuide />
        </main>
        <footer className="cv-tools justify-between py-6 text-xs">
          <strong>CloudVault</strong>
          <span>{status}</span>
        </footer>
      </div>
    </div>
  );
}
