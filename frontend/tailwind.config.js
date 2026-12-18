/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF7F2',
        warmwhite: '#FFFFFF',
        beige: '#F2EAE1',
        nude: '#E6D8CA',
        dustyrose: {
          50: '#FBF5F6',
          100: '#F5E6E8',
          400: '#C88E94',
          500: '#B97D84',
          600: '#9F646B',
        },
        champagne: {
          100: '#F7EFE0',
          400: '#D4BA87',
          500: '#C6A972',
          600: '#A88A52',
        },
        espresso: '#2E2725',
        taupe: '#726561',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 6px 24px -8px rgba(46, 39, 37, 0.08)',
      },
    },
  },
  plugins: [],
};
