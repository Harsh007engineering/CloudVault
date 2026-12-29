import { KeyRound, ScanEye, LogOut } from 'lucide-react';
const steps = [
  [
    KeyRound,
    'Start with a username',
    'Choose a separate password. Save your five single-use recovery codes somewhere private.',
  ],
  [
    ScanEye,
    'Preview in the browser',
    'Read notes, inspect code and check a report without leaving a copy in Downloads.',
  ],
  [
    LogOut,
    'Leave the PC ready',
    'Sign out, remove saved copies, clear the clipboard and close the browser before you go.',
  ],
];
const questions = [
  [
    'How do I reset my password?',
    'Enter your username and one unused recovery code. Generate a new set in Security Center before you run out. If you lose every code, contact your administrator.',
  ],
  [
    'Who can access my files?',
    'Your vault requires a signed-in session. People with a valid share link and its optional password can download that file. Administrators can reset credentials. CloudVault does not provide end-to-end encryption.',
  ],
  [
    'How much can I store?',
    'The default is 500 MiB per account and 25 MiB per file. Your administrator can change these limits. Trash still counts toward your quota for 30 days.',
  ],
  [
    'Does signing out remove every trace?',
    'Sign-out ends your session and requests browser cleanup. Downloads, clipboard history, saved passwords, print jobs and workstation monitoring are outside the app’s control.',
  ],
  [
    'Can I use my own device or take my files with me?',
    'Open the vault on your phone or laptop. Export a ZIP from Security Center on a trusted device before closing your account. Your network must allow the app and its storage endpoint.',
  ],
];
export default function LabGuide() {
  return (
    <div className="lab-guide">
      <h2>Before the next student sits down</h2>
      <div className="grid md:grid-cols-3 gap-4">
        {steps.map(([Icon, title, body]) => (
          <article className="cv-panel" key={title}>
            <Icon className="mb-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-semibold mb-2">{title}</h3>
            <p className="cv-muted text-sm leading-6">{body}</p>
          </article>
        ))}
      </div>
      <section id="faq" className="max-w-3xl mx-auto py-12">
        <h2>Common questions</h2>
        {questions.map(([q, a]) => (
          <details key={q} className="border-b dark:border-slate-700 py-4">
            <summary className="font-medium cursor-pointer">{q}</summary>
            <p className="mt-3 leading-6 text-sm cv-muted">{a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
