import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef4ff", 100: "#dce7fd", 200: "#c0d4fb", 300: "#94b8f8",
          400: "#6193f2", 500: "#3d6eeb", 600: "#2750df", 700: "#1f3dc4",
          800: "#20339e", 900: "#1f2f7d",
        },
      },
      fontFamily: {
        sans: ["Cairo", "Segoe UI", "Tahoma", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
