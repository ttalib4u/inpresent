import { defineConfig, minimal2023Preset as preset } from "@vite-pwa/assets-generator/config";

// logo.svg already has a full navy background with the artwork inside the safe area,
// so the phone icons need no extra padding.
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...preset,
    maskable: { ...preset.maskable, padding: 0, resizeOptions: { background: "#243B65" } },
    apple: { ...preset.apple, padding: 0, resizeOptions: { background: "#243B65" } },
  },
  images: ["public/logo.svg"],
});