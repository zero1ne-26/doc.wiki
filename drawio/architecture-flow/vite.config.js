import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

// src/index.html → ./index.html (JS·CSS 전부 인라인된 단일 파일, 오프라인으로 열림)
const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: 'src',
  base: './',
  plugins: [react(), viteSingleFile()],
  build: { outDir: here, emptyOutDir: false },
});
