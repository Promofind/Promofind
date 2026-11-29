/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pearl: { DEFAULT: '#F2F1EE', 50: '#FAF9F7', 100: '#F2F1EE', 200: '#E7E5E1', 300: '#D6D3CD', 400: '#A8A49C' },
        ink: { DEFAULT: '#1B1B1A', soft: '#4A4945', muted: '#6E6C66' },
        sage: '#5E6B5A',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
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
