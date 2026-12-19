/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f4f1ff',
          100: '#e7e0ff',
          200: '#d2c6ff',
          500: '#6c4cf7',
          600: '#5b3bf5',
          700: '#4a2bdb',
          800: '#3b22b0',
        },
        title: '#7a05e6',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      keyframes: {
        pop: { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(217,119,6,.5)' },
          '100%': { boxShadow: '0 0 0 14px rgba(217,119,6,0)' },
        },
      },
      animation: { pop: 'pop .25s ease-out', 'pulse-ring': 'pulse-ring 1.6s infinite' },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)',
        lift: '0 10px 30px -10px rgba(91,59,245,.35)',
      },
    },
  },
  plugins: [],
};
