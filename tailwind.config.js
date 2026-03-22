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
          primary: '#1a1a1a',    // Dark metallic
          accent: '#e63946',     // Warning red / Performance
          secondary: '#457b9d',  // Professional blue
          highlight: '#a8dadc'   // Light sky chrome
        }
      }
    },
  },
  plugins: [],
}

