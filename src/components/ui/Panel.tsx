import type { ReactNode } from "react";

/** Titled card used by every chart section. Works in Server and Client Components. */
export function Panel({
  id,
  title,
  subtitle,
  actions,
  children,
  className = "",
  blaze = false,
}: {
  id: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  blaze?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`panel ${blaze ? "panel-blaze" : ""} scroll-mt-32 p-4 sm:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-[15px] font-semibold tracking-tight text-text">
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
