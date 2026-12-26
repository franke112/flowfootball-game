import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const at = (p) => resolve(root, p);

execFileSync("npm", ["run", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, FF_BASE: process.env.FF_BASE ?? "/flowfootball-game/play/" },
});

rmSync(at("_site"), { recursive: true, force: true });
cpSync(at("site"), at("_site"), { recursive: true });
cpSync(at("apps/web/public/fonts"), at("_site/fonts"), { recursive: true });
cpSync(at("apps/web/dist"), at("_site/play"), { recursive: true });
