# DefiBlaze

Panel en modo oscuro que sigue la quema de tokens deflacionarios. Empieza con UNI (Uniswap) y está preparado para sumar más tokens.

Datos reales: mercado y protocolo de DefiLlama y CoinMarketCap, y quemas leídas on-chain en Ethereum. Fuentes y método en [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Requisitos

- Node.js 20 o superior (probado con Node 26).

## Comandos

| Comando | Qué hace |
|---|---|
| `npm install` | Instala dependencias. |
| `npm run dev` | Servidor de desarrollo en http://localhost:3000 (abre `/es/uni/`). |
| `npm run build` | Genera el sitio estático en `out/`. |
| `npm run preview` | Sirve `out/` en http://localhost:4173, igual que en producción. |
| `npm run typecheck` | Genera los tipos de rutas y corre TypeScript. |
| `npm run lint` | ESLint. |
| `npm test` | Tests unitarios (métricas de la spec §4 y atribución de quemas). |
| `npm run fetch:market` | Mercado y protocolo → `market.json`, `protocol_daily.json`, `chains_daily.json`, `price_daily.json`. |
| `npm run backfill` | Carga todo el historial de quemas (una sola vez, local). |
| `npm run index:burns` | Agrega las quemas nuevas desde el último bloque procesado. |
| `npm run build:kpis` | Calcula `kpis.json` (tarjetas y proyección). |

Orden para actualizar todo a mano: `fetch:market` → `index:burns` → `build:kpis` → `build`. Si una fuente falla, el script no pisa los datos anteriores y anota el error en `meta.json`.

`npm run build` corre al final `scripts/fix-export-segments.mjs`. Corrige un error de Next.js 16.5 que solo aparece al compilar en Windows: los archivos de prefetch quedan con una ruta que el navegador no encuentra (404). En Linux no cambia nada.

## Variables de entorno

Copiá `.env.example` a `.env.local` y completá los valores. `.env.local` no se sube al repo. En GitHub Actions van como Secrets.

- `ALCHEMY_API_KEY`: obligatoria para el indexador de quemas (plan Free).
- `CMC_API_KEY`: capitalización y supply circulante (plan Basic). Si falta, se usa el dato de DefiLlama.
- `BLOCKSCOUT_API_KEY`: opcional, respaldo del indexador.

## Publicar el sitio (una sola vez)

La actualización y el deploy los hace GitHub Actions ([.github/workflows/update.yml](.github/workflows/update.yml)):

- **Cada 2 horas:** mercado y protocolo, KPIs, build y deploy.
- **Todos los días a las 00:30 UTC:** además, las quemas nuevas (cierra el día anterior).
- **Cuando subís cambios de código a `main`:** build y deploy con los datos que ya están en el repo.
- Si una fuente falla, el sitio se publica igual con el último dato bueno y la ejecución queda en rojo (GitHub te avisa por mail).

Son unos 13 deploys por día (~400 por mes). El plan gratis de Cloudflare Pages permite 500 builds por mes y no publica un límite aparte para Direct Upload.

### 1. Instalar Git

En PowerShell:

```powershell
winget install --id Git.Git -e
```

Cerrá y abrí la terminal. Después configurá tu nombre y mail para los commits:

```powershell
git config --global user.name "Tu nombre"
```

```powershell
git config --global user.email "tu-mail@ejemplo.com"
```

### 2. Crear el repositorio en GitHub

1. Entrá a [github.com/new](https://github.com/new). Nombre: `defiblaze`. **Sin** README, .gitignore ni licencia (ya están en el proyecto).
2. Visibilidad: **Public** es lo recomendado. En repos públicos GitHub Actions es gratis sin límite; en privados el plan Free incluye unos 2.000 minutos por mes y este workflow usa cerca de 1.000. El código no tiene secretos (están en `.env.local`, que no se sube).
3. En la carpeta del proyecto:

```powershell
git init -b main; git add .; git commit -m "DefiBlaze: fases 1 a 3"
```

```powershell
git remote add origin https://github.com/TU-USUARIO/defiblaze.git; git push -u origin main
```

Antes del commit podés revisar con `git status` que **no** aparezca `.env.local`.

### 3. Cloudflare: cuenta, Account ID y token

1. Creá una cuenta gratis en [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
2. **Account ID:** en el panel, menú de la cuenta → *Account home*; también aparece en la URL (`dash.cloudflare.com/<ACCOUNT_ID>/…`).
3. **API token:** *My Profile* → *API Tokens* → *Create Token* → *Create Custom Token*. En *Permissions* elegí **Account · Cloudflare Pages · Edit**. Nada más. Copiá el token (se muestra una sola vez).

No hace falta crear el proyecto de Pages a mano: el primer deploy lo crea con el nombre `defiblaze`. La URL va a ser `https://defiblaze.pages.dev` (si el nombre está tomado, Cloudflare agrega un sufijo; mirala en *Workers & Pages*).

### 4. Cargar secretos y variables en GitHub

En el repo: *Settings* → *Secrets and variables* → *Actions*.

Pestaña **Secrets** → *New repository secret*, uno por uno:

| Nombre | Valor |
|---|---|
| `ALCHEMY_API_KEY` | la misma de tu `.env.local` |
| `CMC_API_KEY` | la misma de tu `.env.local` |
| `CLOUDFLARE_API_TOKEN` | el token del paso 3 |
| `CLOUDFLARE_ACCOUNT_ID` | el Account ID del paso 3 |
| `BLOCKSCOUT_API_KEY` | opcional |

Pestaña **Variables** (opcional, solo si cambia algo) → *New repository variable*:

| Nombre | Valor |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | si no está, se usa `https://defiblaze.online` (el dominio propio); cargala si usás otro |
| `CLOUDFLARE_PAGES_PROJECT` | si querés otro nombre que `defiblaze` |

### 5. Primer deploy

*Actions* → *Update data and deploy* → *Run workflow* (marcá **Also run the burn indexer**). Cuando termine en verde, abrí la URL. Desde ahí se actualiza solo.

Si un día cambiás la URL (dominio propio), actualizá `NEXT_PUBLIC_SITE_URL` y corré el workflow de nuevo.

**Ojo:** en repos públicos, GitHub pausa los workflows programados después de 60 días sin actividad en el repo. Si pasa, entrá a *Actions* y activalo de nuevo.

## Estructura

```
data/<token>/        JSON con los datos de cada token (contratos en src/lib/schemas.ts)
messages/            Textos de la interfaz (es, en)
scripts/             Generación de datos y utilidades de build
src/app/             Rutas (Next.js App Router, export estático)
src/components/      Interfaz: gráficos, tarjetas, layout, anuncios
src/lib/             Métricas, formato, series para gráficos, esquemas
src/tokens/          Configuración de cada token
docs/DATA_SOURCES.md Fuentes de datos y su verificación
```

## Sumar un token

1. Crear `src/tokens/<id>.ts` con su configuración (ver `src/tokens/uni.ts`).
2. Agregarlo a `TOKENS` en `src/tokens/index.ts`.
3. Documentar y verificar sus fuentes en `docs/DATA_SOURCES.md`.
4. Correr `fetch:market -- <id>`, `backfill -- <id>` y `build:kpis -- <id>`.
