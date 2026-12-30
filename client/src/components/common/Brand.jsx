export function BrandMark({ className = '' }) {
  return (
    <img
      src="/cloudvault.svg"
      alt=""
      width="64"
      height="64"
      draggable="false"
      className={`shrink-0 ${className}`}
    />
  );
}

export default function Brand({ className = '' }) {
  return (
    <span
      className={`cv-brand inline-flex items-center gap-[0.42em] whitespace-nowrap font-bold leading-none tracking-[-0.05em] ${className}`}
    >
      <BrandMark className="w-[1.8em] h-[1.8em]" />
      CloudVault
    </span>
  );
}
