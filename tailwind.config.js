/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#241417",
        paper: "#faf7f6",
        midnight: "#fffdfc",
        navy: "#7a6b6d",
        maroon: "#a3123f",
        gold: "#c9962e",
        line: "rgba(36,20,23,0.10)",
      },
      fontFamily: {
        display: ["Inter", "system-ui", "-apple-system", "\"Segoe UI\"", "Roboto", "sans-serif"],
        body: ["Inter", "system-ui", "-apple-system", "\"Segoe UI\"", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
