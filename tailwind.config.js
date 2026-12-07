/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        aura: {
          cream: '#F8F2ED',
          'warm-white': '#FFFBF7',
          blush: '#E9D8D1',
          sand: '#D5C0B1',
          taupe: '#A58F82',
          burgundy: '#551923',
          'burgundy-deep': '#351116',
          'burgundy-hover': '#702633',
          charcoal: '#292323',
          muted: '#766B66',
          border: '#E6DAD3',
          gold: '#9E7730',
          'gold-soft': '#F5ECD8',
          success: '#356B4B',
          warning: '#9A641C',
          error: '#A12D35',
          info: '#49677A',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(41, 35, 35, 0.04), 0 4px 14px rgba(53, 17, 22, 0.04)',
        drawer: '0 12px 32px rgba(53, 17, 22, 0.14)',
      },
    },
  },
  plugins: [],
};
