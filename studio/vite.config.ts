import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// @ts-expect-error untyped workspace plugin
import bundleAudioWorkletPlugin from 'vite-plugin-bundle-audioworklet';

export default defineConfig({
  plugins: [react(), tailwindcss(), bundleAudioWorkletPlugin()],
  server: { allowedHosts: true },
});
