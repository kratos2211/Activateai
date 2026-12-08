import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F2F5F6",
        ink: "#10262B",
        muted: "#5C6E73",
        line: "#DAE2E5",
        brand: { DEFAULT: "#0B7A75", dark: "#085E5A", soft: "#E2F1EF" },
        leak: { DEFAULT: "#D9482B", soft: "#FCEBE6" },
        gold: { DEFAULT: "#B7791F", soft: "#FBF1DC" },
      },
      fontFamily: { sans: ['"Schibsted Grotesk"', "ui-sans-serif", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
