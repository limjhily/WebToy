import { defineConfig } from 'vite';
// base './' : 번들 안에서 상대 경로로 파일을 찾게 합니다.
export default defineConfig({ base: './', build: { outDir: 'dist', target: 'es2019' } });
