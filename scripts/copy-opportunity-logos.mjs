// Copies the self-hosted token logos of the opportunities indicator (data/opportunities/logos,
// kept by the data robot) into public/opp-logos before `next build`. public/opp-logos is generated.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const from = path.join(process.cwd(), "data", "opportunities", "logos");
const to = path.join(process.cwd(), "public", "opp-logos");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
if (existsSync(from)) cpSync(from, to, { recursive: true });
console.log("[copy-opportunity-logos] done");
