/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pearl: { DEFAULT: '#2C2C2E', 50: '#F2F2F2', 100: '#2C2C2E', 200: '#D6D6D6', 300: '#BDBDBD', 400: '#7A7A7A' },
        ink: { DEFAULT: 'rgb(var(--ink) / <alpha-value>)', soft: 'rgb(var(--ink-soft) / <alpha-value>)', muted: 'rgb(var(--ink-muted) / <alpha-value>)' },
        onink: 'rgb(var(--on-ink) / <alpha-value>)',
        sage: '#5E6B5A',
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '20px' },
      boxShadow: { soft: '0 1px 1px rgba(29,29,31,0.04), 0 10px 30px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.7)' },
      keyframes: { rise: { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'none' } }, marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } }, slowzoom: { '0%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)' } }, enter: { '0%': { clipPath: 'inset(0 0 100% 0)' }, '100%': { clipPath: 'inset(0 0 0 0)' } } },
      animation: { rise: 'rise .5s ease-out both', marquee: 'marquee 28s linear infinite', slowzoom: 'slowzoom 2.4s ease-out both', enter: 'enter .7s cubic-bezier(.7,0,.2,1) both' },
    },
  },
  plugins: [],
};
