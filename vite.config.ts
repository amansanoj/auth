import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Fumadocs 17 imports vendored icons by path. Resolve those modules to
// the corresponding Phosphor exports, as Brand and Asset Studio do.
const docsIcons: Record<string, string> = {
  airplay: "AirplayIcon",
  "arrow-left": "ArrowLeftIcon",
  "arrow-right": "ArrowRightIcon",
  "arrow-up-right": "ArrowUpRightIcon",
  check: "CheckIcon",
  "chevron-down": "CaretDownIcon",
  "chevron-left": "CaretLeftIcon",
  "chevron-right": "CaretRightIcon",
  "chevrons-up-down": "CaretUpDownIcon",
  "circle-check": "CheckCircleIcon",
  "circle-exclamation-point": "WarningCircleIcon",
  "circle-x": "XCircleIcon",
  clipboard: "ClipboardTextIcon",
  "copy-check": "CheckIcon",
  copy: "CopyIcon",
  ellipsis: "DotsThreeIcon",
  "external-link": "ArrowSquareOutIcon",
  file: "FileIcon",
  "folder-open": "FolderOpenIcon",
  folder: "FolderIcon",
  "git-fork": "GitForkIcon",
  hash: "HashIcon",
  house: "HouseIcon",
  info: "InfoIcon",
  languages: "TranslateIcon",
  lightbulb: "LightbulbIcon",
  link: "LinkIcon",
  "message-circle": "ChatCircleIcon",
  monitor: "MonitorIcon",
  moon: "MoonIcon",
  "panel-left": "SidebarSimpleIcon",
  search: "MagnifyingGlassIcon",
  "square-pen": "PencilSimpleIcon",
  star: "StarIcon",
  "sun-moon": "SunHorizonIcon",
  sun: "SunIcon",
  "text-align-start": "TextAlignLeftIcon",
  "triangle-exclamation-point": "WarningIcon",
  x: "XIcon",
  "zoom-in": "MagnifyingGlassPlusIcon",
  "zoom-out": "MagnifyingGlassMinusIcon",
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "docs-phosphor",
      enforce: "pre",
      resolveId(source, importer) {
        if (!importer?.includes("/fumadocs-ui/")) return;
        const name = source.match(/vendor\/lucide-react\/dist\/esm\/icons\/([a-z-]+)\.js$/)?.[1];
        if (name && docsIcons[name]) return `\0docs-icon:${name}`;
      },
      load(id) {
        if (!id.startsWith("\0docs-icon:")) return;
        const icon = docsIcons[id.slice("\0docs-icon:".length)];
        return `export { ${icon} as default } from "@phosphor-icons/react";`;
      },
    },
  ],
  optimizeDeps: { exclude: ["fumadocs-ui"] },
  ssr: {
    noExternal: [/^fumadocs-ui/, /^fumadocs-core/, /^@base-ui\/react/, /^@phosphor-icons\/react/],
  },
  build: {
    // Keep the Markdown parser cacheable independently of public page edits.
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (/\/node_modules\/(?:micromark|mdast-util|remark-|rehype-|react-markdown)/.test(id)) {
            return "markdown";
          }
        },
      },
    },
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/.well-known": "http://127.0.0.1:8787",
      "/oauth2": "http://127.0.0.1:8787",
      "/health": "http://127.0.0.1:8787",
    },
  },
});
