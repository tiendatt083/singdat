import type { Config } from 'tailwindcss';
import { singdatTailwindPreset } from '@singdat/shared/tailwind-preset';

const config: Config = {
  presets: [singdatTailwindPreset as unknown as Config],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
};

export default config;
