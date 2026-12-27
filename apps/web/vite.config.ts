import { readFileSync } from "node:fs";
import { type Plugin, type PluginOption, defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const pwa = (plugin: unknown): PluginOption => plugin as PluginOption;

const GAME = new URL("../../", import.meta.url);

// Where the game will stand on its host. "/" for a site of its own, "/some/folder/" for anything else.
const BASE = process.env.FF_BASE ?? "/";

// The home-screen icons need addresses a phone can read before any script has run.
function appIcons(): Plugin {
  const { assets } = JSON.parse(readFileSync(new URL("assets/MANIFEST.json", GAME), "utf8")) as {
    assets: { id: string; path: string }[];
  };
  const files = ["icon.app", "icon.app-512", "icon.app-192", "icon.app-180"].map((id) => {
    const slot = assets.find((a) => a.id === id);
    if (!slot) throw new Error(`assets/MANIFEST.json has no slot "${id}"`);
    return {
      name: slot.path.split("/").pop() ?? id,
      bytes: () => readFileSync(new URL(slot.path, GAME)),
    };
  });
  return {
    name: "flowfootball-app-icons",
    generateBundle() {
      for (const f of files)
        this.emitFile({ type: "asset", fileName: `icons/${f.name}`, source: f.bytes() });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const f = files.find((x) => req.url === `${BASE}icons/${x.name}`);
        if (!f) return next();
        res.setHeader("content-type", f.name.endsWith(".svg") ? "image/svg+xml" : "image/png");
        res.end(f.bytes());
      });
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    appIcons(),
    pwa(
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: "auto",
        workbox: {
          // Everything is kept for offline play at once, except the players' heads (assets/head/) and
          // the scenes (assets/scene/): each of those is kept the first time it is drawn.
          globPatterns: ["**/*.{js,css,html,webmanifest,woff2,png,svg,wav}"],
          globIgnores: ["assets/head/**", "assets/scene/**"],
          runtimeCaching: [
            {
              urlPattern: ({ url }: { url: URL }) => url.pathname.includes("/assets/head/"),
              handler: "CacheFirst" as const,
              options: {
                cacheName: "ff-heads",
                expiration: { maxEntries: 700, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url }: { url: URL }) => url.pathname.includes("/assets/scene/"),
              handler: "CacheFirst" as const,
              options: {
                cacheName: "ff-scenes",
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
          navigateFallback: "index.html",
          cleanupOutdatedCaches: true,
        },
        manifest: {
          name: "FlowFootball",
          short_name: "FlowFootball",
          description: "Your cards decide the match. Take Elderwick Athletic to the league title.",
          lang: "en",
          start_url: BASE,
          scope: BASE,
          display: "standalone",
          orientation: "portrait",
          theme_color: "#35743f",
          background_color: "#35743f",
          icons: [
            {
              src: `${BASE}icons/app-192.png`,
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: `${BASE}icons/app-512.png`,
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: `${BASE}icons/app-512.png`,
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
      }),
    ),
  ],
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        // The large scenes and the heads get a folder each, so that the cache rules above can tell them apart.
        // The home ground, the first division, the menu and thirty-six heads (one for every skin and hair) stay
        // with the rest: they are there offline from the start.
        assetFileNames: ({ originalFileNames = [] }) => {
          const is = (kind: RegExp, core: RegExp) =>
            originalFileNames.some((f) => kind.test(f) && !core.test(f));
          if (is(/assets\/face\/head\//, /\/prime-[iv]+-[a-z]+-athletic-0\.svg$/))
            return "assets/head/[name]-[hash][extname]";
          if (is(/assets\/(world|ground\/home)\//, /\/(foundation|elderwick)\.svg$/))
            return "assets/scene/[name]-[hash][extname]";
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
  worker: { format: "es" },
});
