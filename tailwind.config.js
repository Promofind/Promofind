/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pearl: { DEFAULT: '#E3E4E8', 50: '#F5F5F7', 100: '#E3E4E8', 200: '#D2D3D9', 300: '#BCBEC6', 400: '#8E9099' },
        ink: { DEFAULT: '#1D1D1F', soft: '#424245', muted: '#6E6E73' },
        sage: '#5E6B5A',
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
      boxShadow: { soft: '0 1px 1px rgba(29,29,31,0.04), 0 10px 30px rgba(60,64,80,0.08), inset 0 1px 0 rgba(255,255,255,0.7)' },
      keyframes: { rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise .5s ease-out both' },
    },
  },
  plugins: [],
};
