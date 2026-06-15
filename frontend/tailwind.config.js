/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#edfff4',
          100: '#d5ffe8',
          200: '#aeffd2',
          300: '#70ffae',
          400: '#2bfa83',
          500: '#00e563',
          600: '#00bc4e',
          700: '#009440',
          800: '#007535',
          900: '#005f2c',
        },
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', 'ui-monospace', 'monospace'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
