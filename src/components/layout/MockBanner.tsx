import { FlaskConical } from "lucide-react";
import { getTranslations } from "next-intl/server";

/** Shown whenever meta.json says the data is test data (Phase 1). */
export async function MockBanner() {
  const t = await getTranslations("mock");
  return (
    <div role="note" className="border-b border-amber-300/15 bg-amber-300/[0.06]">
      <div className="mx-auto flex max-w-[1280px] items-start gap-2 px-4 py-2 text-[12.5px] text-amber-100/90 sm:items-center sm:px-6">
        <FlaskConical className="mt-0.5 size-4 shrink-0 text-amber-300 sm:mt-0" aria-hidden="true" />
        <p>
          <strong className="font-semibold text-amber-200">{t("badge")}.</strong> {t("banner")}
        </p>
      </div>
    </div>
  );
}
