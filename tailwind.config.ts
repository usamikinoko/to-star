import type { Config } from "tailwindcss";

const lightPalette = {
  background: "#f0f0f0",
  foreground: "#1f1f1f",
  card: {
    DEFAULT: "#fefefe",
    foreground: "#1f1f1f",
  },
  popover: {
    DEFAULT: "#fefefe",
    foreground: "#1f1f1f",
  },
  primary: {
    DEFAULT: "#808080",
    foreground: "#ffffff",
  },
  secondary: {
    DEFAULT: "#ebebeb",
    foreground: "#1f1f1f",
  },
  muted: {
    DEFAULT: "#f5f5f5",
    foreground: "#737373",
  },
  accent: {
    DEFAULT: "#ededed",
    foreground: "#1f1f1f",
  },
  destructive: {
    DEFAULT: "#dc4c4c",
    foreground: "#ffffff",
  },
  border: "#e3e3e3",
  input: "#dddddd",
  ring: "#808080",
} as const;

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        light: lightPalette,
        background: lightPalette.background,
        foreground: lightPalette.foreground,
        card: lightPalette.card,
        popover: lightPalette.popover,
        primary: lightPalette.primary,
        secondary: lightPalette.secondary,
        muted: lightPalette.muted,
        accent: lightPalette.accent,
        destructive: lightPalette.destructive,
        border: lightPalette.border,
        input: lightPalette.input,
        ring: lightPalette.ring,
      },
      fontFamily: {
        sans: ["Inter", "PingFang SC", "Microsoft YaHei", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
        floating: "0 4px 10px -4px rgb(0 0 0 / 0.12), 0 1px 2px 0 rgb(0 0 0 / 0.05)",
        prompt: "0 2px 8px -2px rgb(0 0 0 / 0.08), 0 1px 2px 0 rgb(0 0 0 / 0.04)",
      },
      borderRadius: {
        DEFAULT: "4px",
        sm: "4px",
        md: "4px",
        lg: "4px",
        xl: "6px",
        "2xl": "8px",
      },
    },
  },
  plugins: [],
};

export default config;
