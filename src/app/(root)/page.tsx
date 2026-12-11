import { Logo } from "@/components/brand/Logo";
import { DEFAULT_TOKEN_ID } from "@/tokens";
import { localePath } from "@/lib/site";

// "/" sends the visitor to /<browser language>/<default token>/ (SPEC §7).
// There is no server, so the choice happens in a tiny inline script; links cover no-JS visitors.
const redirectScript = `(function(){try{var l=((navigator.languages&&navigator.languages[0])||navigator.language||"").toLowerCase();location.replace("/"+(l.indexOf("es")===0?"es":"en")+"/${DEFAULT_TOKEN_ID}/");}catch(e){location.replace("/en/${DEFAULT_TOKEN_ID}/");}})();`;

export default function RootRedirect() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6">
      <script dangerouslySetInnerHTML={{ __html: redirectScript }} />
      <Logo idSuffix="redirect" />
      <nav aria-label="Language / Idioma" className="flex gap-3 text-sm">
        <a className="rounded-lg border border-border px-4 py-2 hover:bg-surface-2" href={localePath("es", DEFAULT_TOKEN_ID)} hrefLang="es">
          Español
        </a>
        <a className="rounded-lg border border-border px-4 py-2 hover:bg-surface-2" href={localePath("en", DEFAULT_TOKEN_ID)} hrefLang="en">
          English
        </a>
      </nav>
    </main>
  );
}
