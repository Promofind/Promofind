/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pearl: { DEFAULT: '#ADADAD', 50: '#F2F2F2', 100: '#ADADAD', 200: '#CFCFCF', 300: '#B8B8B8', 400: '#7A7A7A' },
        ink: { DEFAULT: '#161616', soft: '#2B2B2B', muted: '#3D3D3D' },
        sage: '#5E6B5A',
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
      boxShadow: { soft: '0 1px 1px rgba(29,29,31,0.04), 0 10px 30px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.7)' },
      keyframes: { rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise .5s ease-out both' },
    },
  },
  plugins: [],
};
