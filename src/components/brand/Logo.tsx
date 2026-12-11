/**
 * DefiBlaze logo: geometric flame isotype + wordmark ("Defi" in text color, "Blaze" in the blaze gradient).
 * The same flame is used for the favicon (src/app/icon.svg).
 */
export function FlameMark({ size = 24, idSuffix = "mark" }: { size?: number; idSuffix?: string }) {
  const gid = `db-flame-${idSuffix}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FF3D00" />
          <stop offset="0.55" stopColor="#FF8A00" />
          <stop offset="1" stopColor="#FFC400" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gid})`}
        d="M16 2c1.6 4.6 8 8.4 8 16.3C24 23.6 20.4 28 16 28s-8-4.4-8-9.7c0-4 2-6.6 4-8.4 0 2.6 1 4.4 2.6 5.1C14.2 10.4 14.8 5.6 16 2Z"
      />
      <path
        fill="#0A0A0C"
        d="M16.2 15.6c1.1 2.4 3.8 3.6 3.8 6.6a4 4 0 0 1-8 0c0-1.9 1.3-3.1 2.5-3.8.2 1.1.8 1.8 1.6 2.1-.4-1.7-.3-3.4.1-4.9Z"
      />
    </svg>
  );
}

export function Logo({ idSuffix = "logo", className = "" }: { idSuffix?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <FlameMark size={26} idSuffix={idSuffix} />
      <span className="text-[17px] font-semibold tracking-tight">
        <span className="text-text">Defi</span>
        <span className="text-blaze">Blaze</span>
      </span>
    </span>
  );
}
