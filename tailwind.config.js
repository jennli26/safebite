/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0f9d58',
          dark: '#0b7c45'
        }
      }
    }
  },
  plugins: []
}
