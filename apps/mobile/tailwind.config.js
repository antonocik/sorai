/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: '#07070a',
        surface: '#0f0f14',
        elevated: '#17171e',
        border: '#23232c',
        foreground: '#f6f5f3',
        muted: '#9b9aa3',
        primary: '#f97316',
        accent: '#ec4899',
        live: '#ef4444',
        success: '#22c55e',
      },
    },
  },
  plugins: [],
};
