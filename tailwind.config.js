/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Outfit', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#111113', soft: '#2a2a2e' },
        brand: { DEFAULT: '#1f5eff', hover: '#164be0', soft: '#e6edff', mist: '#eef2f8' },
        accent: { DEFAULT: '#3b82f6', soft: '#e8f0ff' },
        apricot: { DEFAULT: '#ff9f5a', soft: '#ffe9d9' },
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.5rem',
        '3xl': '2rem',
        '4xl': '2.5rem',
      },
      boxShadow: {
        glass: '0 1px 0 rgba(255,255,255,.7) inset, 0 20px 50px -24px rgba(76, 60, 120, .28)',
        float: '0 18px 40px -18px rgba(30, 20, 60, .35)',
      },
      backdropBlur: {
        xs: '6px',
      },
    },
  },
  plugins: [],
};
