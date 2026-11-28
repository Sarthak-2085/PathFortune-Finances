/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#edf6f3',
          100: '#deeee9',
          200: '#bad9cf',
          300: '#91bfb0',
          400: '#73aa9a',
          500: '#548f80',
          600: '#377365',
          700: '#2d6258',
          800: '#24534b',
          900: '#1b423c',
          950: '#12352f',
        },
        navy: {
          800: '#1e293b',
          900: '#0f172a', // Primary Text Navy
          950: '#020617',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
