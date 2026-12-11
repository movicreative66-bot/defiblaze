import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { localePath } from "@/lib/site";
import { DEFAULT_TOKEN_ID } from "@/tokens";

// /es/ and /en/ have no content of their own: forward to the default token page.
export default async function LocaleIndex({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const target = localePath(locale, DEFAULT_TOKEN_ID);
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <meta httpEquiv="refresh" content={`0; url=${target}`} />
      <meta name="robots" content="noindex" />
      <a className="text-muted underline" href={target}>
        {target}
      </a>
    </main>
  );
}
