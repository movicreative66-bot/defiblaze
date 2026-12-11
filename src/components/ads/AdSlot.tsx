import { getTranslations } from "next-intl/server";
import { ADS_ENABLED } from "@/lib/site";
import { AdUnit, type AdPosition } from "./AdUnit";

// Reserved heights so an ad loading in never shifts the layout (SPEC §8).
const RESERVED: Record<AdPosition, string> = {
  top: "min-h-[100px] sm:min-h-[110px]",
  mid: "min-h-[270px] sm:min-h-[110px]",
  footer: "min-h-[100px] sm:min-h-[110px]",
};

/** Ad placeholder. Renders nothing (takes no space) unless NEXT_PUBLIC_ADS_ENABLED=true. */
export async function AdSlot({ position, className = "" }: { position: AdPosition; className?: string }) {
  if (!ADS_ENABLED) return null;
  const t = await getTranslations("ads");
  return (
    <aside aria-label={t("label")} className={`flex flex-col items-center ${className}`}>
      <span className="mb-1 text-[10px] uppercase tracking-wider text-muted/70">{t("label")}</span>
      <div className={`flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-border ${RESERVED[position]}`}>
        <AdUnit position={position} />
      </div>
    </aside>
  );
}
