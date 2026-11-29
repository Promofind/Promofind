/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pearl: { DEFAULT: '#D9D7D2', 50: '#F4F3F1', 100: '#D9D7D2', 200: '#CAC7C1', 300: '#B5B1AA', 400: '#8E8A83' },
        ink: { DEFAULT: '#1B1B1A', soft: '#4A4945', muted: '#6E6C66' },
        sage: '#5E6B5A',
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
      boxShadow: { soft: '0 1px 2px rgba(27,27,26,0.04), 0 8px 24px rgba(27,27,26,0.05)' },
      keyframes: { rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise .5s ease-out both' },
    },
  },
  plugins: [],
};
