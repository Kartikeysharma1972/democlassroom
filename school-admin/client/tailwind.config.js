/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Codevidhya blue. 500 is the brand colour the portal and Classroom
        // AI already use; the rest is a tint ramp around it.
        primary: {
          50: '#eff8ff',
          100: '#dbeefe',
          200: '#bfe2fe',
          300: '#93d0fd',
          400: '#60b5fa',
          500: '#1E88FF',
          600: '#0E7CF0',
          700: '#0A63C4',
          800: '#0f4f9e',
          900: '#13437d',
          950: '#0d2a4e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Nunito', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
