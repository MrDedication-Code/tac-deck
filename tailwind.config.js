/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Chakra Petch"', 'Inter', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        slatebg: '#0a0f16',
        panel: '#101722',
        panel2: '#0d131c',
        borderhud: '#1d2c3e',
        cyanHud: '#00e5ff',
        amberHud: '#ffb300',
        crimsonHud: '#ff3d57',
      },
    },
  },
  plugins: [],
};
