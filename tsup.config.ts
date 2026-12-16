import { defineConfig } from 'tsup';

const external = [
  'react',
  'react-dom',
  'react/jsx-runtime',
  'vite',
  '@vitejs/plugin-react',
  'playwright',
  'ffmpeg-static',
  'commander',
  'picocolors',
  'unpdf',
  'node:sqlite',
];

export default defineConfig([
  {
    entry: {
      'core/index': 'src/core/index.ts',
      'player/index': 'src/player/index.ts',
      'studio/index': 'src/studio/index.ts',
      'renderer/index': 'src/renderer/index.ts',
      'themes/index': 'src/themes/index.ts',
      'themes/stick/index': 'src/themes/stick/index.tsx',
      'themes/conversation/index': 'src/themes/conversation/index.tsx',
      'themes/text-image/index': 'src/themes/text-image/index.tsx',
      'themes/charts/index': 'src/themes/charts/index.tsx',
    },
    format: ['esm'],
    dts: true,
    sourcemap: true,
    clean: true,
    splitting: true,
    external,
  },
  {
    entry: {
      'cli/index': 'src/cli/index.ts',
    },
    format: ['esm'],
    dts: true,
    sourcemap: true,
    clean: false,
    splitting: false,
    external,
    banner: {
      js: '#!/usr/bin/env node',
    },
  },
]);
