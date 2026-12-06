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
        slatebg: '#0d0f12',
        panel: '#14171c',
        panel2: '#1a1e25',
        borderhud: '#262c36',
        cyanHud: '#38bdf8',
        amberHud: '#e5a93c',
        crimsonHud: '#f06060',
      },
    },
  },
  plugins: [],
};
