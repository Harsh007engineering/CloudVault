export function BrandMark({ className = '' }) {
  return (
    <img
      src="/cloudvault.svg?v=2"
      alt=""
      width="64"
      height="64"
      draggable="false"
      className={`cv-mark shrink-0 ${className}`}
    />
  );
}

function Wordmark() {
  return (
    <svg
      viewBox="0 0 171 26"
      fill="currentColor"
      aria-hidden="true"
      className="w-[5.42em] h-auto shrink-0"
    >
      <path d="M21.8 8.7 17.4 10C16.6 7.4 14.7 6 12 6 8 6 5.5 8.9 5.5 13s2.5 7 6.5 7c2.9 0 4.8-1.5 5.5-4.2l4.5 1.3c-1.3 4.6-5.1 7.4-10 7.4C5.2 24.5.5 19.7.5 13S5.2 1.5 12 1.5c4.9 0 8.6 2.7 9.8 7.2Z" />
      <path
        d="M24 1h4.7v23H24zM40 6.4a9.05 9.05 0 1 0 0 18.1 9.05 9.05 0 0 0 0-18.1Zm0 4.1c2.7 0 4.4 2 4.4 4.95S42.7 20.4 40 20.4s-4.4-2-4.4-4.95S37.3 10.5 40 10.5Z"
        fillRule="evenodd"
      />
      <path d="M51.1 6.9h4.7v9.4c0 2.6 1.2 4 3.5 4 2.4 0 3.9-1.6 3.9-4.3V6.9h4.7V24h-4.5v-2.2c-1.3 1.8-3.1 2.7-5.6 2.7-4.2 0-6.7-2.8-6.7-7.3Z" />
      <path
        fillRule="evenodd"
        d="M83.6 1h4.7v23h-4.5v-2.2c-1.3 1.8-3.2 2.7-5.7 2.7-4.7 0-8.1-3.9-8.1-9.05S73.4 6.4 78.1 6.4c2.3 0 4.3.9 5.5 2.5ZM79.3 10.5c-2.7 0-4.55 2-4.55 4.95s1.85 4.95 4.55 4.95 4.5-2.1 4.5-4.95-1.8-4.95-4.5-4.95Z"
      />
      <path d="M89.9 2h5.4l6 16.1L107.2 2h5.3l-8.6 22h-5.4Z" />
      <path
        fillRule="evenodd"
        d="M124.6 6.9h4.5V24h-4.5v-2.2c-1.3 1.8-3.3 2.7-5.7 2.7-4.7 0-8.1-3.9-8.1-9.05s3.4-9.05 8.1-9.05c2.4 0 4.4.9 5.7 2.7ZM120.1 10.5c-2.7 0-4.55 2-4.55 4.95s1.85 4.95 4.55 4.95 4.5-2.1 4.5-4.95-1.8-4.95-4.5-4.95Z"
      />
      <path d="M131.8 6.9h4.7v9.4c0 2.6 1.2 4 3.5 4 2.4 0 3.9-1.6 3.9-4.3V6.9h4.7V24h-4.5v-2.2c-1.3 1.8-3.1 2.7-5.6 2.7-4.2 0-6.7-2.8-6.7-7.3ZM151.5 1h4.7v23h-4.7ZM160.8 2.6h4.7v4.3h4.7v3.9h-4.7v6.8c0 1.8.7 2.5 2.4 2.5h2.3V24c-.8.2-1.9.3-3 .3-4.4 0-6.4-1.9-6.4-6v-7.5h-2.7V6.9h2.7Z" />
    </svg>
  );
}

export default function Brand({ className = '' }) {
  return (
    <span className={`cv-brand inline-flex items-center gap-[0.32em] ${className}`}>
      <BrandMark className="w-[1.9em] h-[1.9em]" />
      <Wordmark />
      <span className="sr-only">CloudVault</span>
    </span>
  );
}
