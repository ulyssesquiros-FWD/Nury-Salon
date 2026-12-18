/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Identidad oficial: NURY'S SALON — BLACK, IVORY & RED BEAUTY
        charcoal: '#101010',
        obsidian: '#080808',
        ivory: '#F5F1EC',
        warmwhite: '#FFFFFF',
        stonegray: '#E8E2DC',
        mutedgray: '#77716D',
        crimson: {
          50: '#FDF2F3',
          100: '#F8E3E5',
          400: '#C43844',
          500: '#A92732',
          600: '#791C26',
        },
        // Tokens semánticos remapeados para uniformidad total en las 14 pantallas
        beige: '#F5F1EC',
        nude: '#E8E2DC',
        espresso: '#101010',
        taupe: '#77716D',
        dustyrose: {
          50: '#FDF2F3',
          100: '#F8E3E5',
          400: '#C43844',
          500: '#A92732',
          600: '#791C26',
        },
        champagne: {
          100: '#F5F1EC',
          400: '#A92732',
          500: '#101010',
          600: '#791C26',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 28px -10px rgba(8, 8, 8, 0.12)',
        brand: '0 12px 32px -12px rgba(169, 39, 50, 0.35)',
      },
    },
  },
  plugins: [],
};
