import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte(), tailwindcss()],
  server: {
    // Dedicated preview port: 5173 is Vite's default and collides with
    // other projects' dev servers on the same machine.
    host: true,
    port: 8322,
    strictPort: true,
  },
});
