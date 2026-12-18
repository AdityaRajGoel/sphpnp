import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";
import typography from "@tailwindcss/typography";

export default {
  darkMode: ["class"],
  // Compiles `hover:` to `@media (hover: hover)`, so a tap on a phone no
  // longer leaves elements stuck in their hover state after the finger
  // lifts. Applies to every hover utility on the site at once.
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      // Stops at 2xl: a 1920px step made pages edge-to-edge on large monitors,
      // putting a stock's name and its price 1,800px apart.
      screens: {
        "2xl": "1536px",
      },
    },
    extend: {
      // IBM Plex throughout: Sans for text and headings, Mono for the prices that
      // tick (ticker, quote headers). One family keeps the site reading as a
      // single instrument rather than a landing page stitched to a terminal.
      fontFamily: {
        sans: ["IBM Plex Sans Variable", "IBM Plex Sans", "IBM Plex Sans Devanagari", "IBM Plex Sans Fallback", "system-ui", "sans-serif"],
        heading: ["IBM Plex Sans Variable", "IBM Plex Sans", "IBM Plex Sans Devanagari", "IBM Plex Sans Fallback", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      // Plex's heaviest weight is 700. `bold` is its SemiBold, as in IBM's own
      // Carbon system: headings and emphasis stay firm without the shouting weight
      // the display font had, and extrabold/black no longer ask for weights the
      // font does not have.
      // The smallest step is 13px: nothing meant to be read goes below it.
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.125rem" }],
      },
      fontWeight: {
        bold: "600",
        extrabold: "700",
        black: "700",
      },
      colors: {
        // Rising prices and positive figures. Its own token so the action colour can differ.
        gain: "hsl(var(--gain))",
        silver: { DEFAULT: "hsl(var(--silver))", light: "hsl(var(--silver-light))" },
        // Ledger ink: the fixed dark of the brand bands, unchanged in dark mode.
        ink: "#14213D",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        brand: {
          navy: "hsl(var(--brand-navy))",
          green: "hsl(var(--brand-green))",
          lightBlue: "hsl(var(--brand-light-blue))",
          gold: "hsl(var(--brand-gold))",
          orange: "hsl(var(--brand-orange))",
          warm: "hsl(var(--brand-warm))",
          copper: "hsl(var(--brand-copper))",
          charcoal: "hsl(var(--brand-charcoal))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      // Luxe: 10px controls, 18px surfaces, 28px hero.
  //, whatever size a component
      // asks for. `full` stays round for dots, avatars and chips.
      borderRadius: {
        sm: "calc(var(--radius) - 4px)",
        DEFAULT: "calc(var(--radius) - 2px)",
        md: "calc(var(--radius) - 2px)",
        lg: "var(--radius)",
        xl: "calc(var(--radius-surface) - 4px)",
        "2xl": "var(--radius-surface)",
        "3xl": "var(--radius-hero)",
        hero: "var(--radius-hero)",
        // Semantic roles: controls use lg/md/sm, surfaces use `surface`,
        // chips and tokens use `pill`. See the shape scale in index.css.
        surface: "var(--radius-surface)",
        pill: "var(--radius-pill)",
      },
      // Tailwind's scale, cast in the navy of the brand instead of pure black
      // (--shadow-tint, index.css). Grey-black shadows on the blue-white page
      // read as dirt; a tinted, two-layer shadow reads as a lifted surface.
      // House rule: nothing at rest casts a shadow. Surfaces are told apart by a tone
      // step; only what truly floats (menus, popovers, dialogs, toasts) uses shadow-float.
      boxShadow: {
        sm: "none",
        DEFAULT: "none",
        md: "none",
        lg: "none",
        xl: "none",
        "2xl": "none",
        "elev-1": "var(--shadow-1)",
        "elev-2": "var(--shadow-2)",
        "elev-3": "var(--shadow-3)",
        float: "0 12px 32px -8px hsl(var(--shadow-tint) / 0.22), 0 2px 6px hsl(var(--shadow-tint) / 0.08)",
      },
      transitionTimingFunction: {
        // `ease-out` / `ease-in-out` are overridden on purpose: the CSS
        // defaults are too soft to read as deliberate.
        "out": "var(--ease-out)",
        "in-out": "var(--ease-in-out)",
        "drawer": "var(--ease-drawer)",
      },
      transitionDuration: {
        press: "var(--duration-press)",
        fast: "var(--duration-fast)",
        base: "var(--duration-base)",
        slow: "var(--duration-slow)",
        ambient: "var(--duration-ambient)",
      },
      keyframes: {
        "ring-pulse": { "0%": { transform: "scale(1)", opacity: "0.7" }, "100%": { transform: "scale(3.2)", opacity: "0" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(20px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "slide-in-left": {
          from: { opacity: "0", transform: "translateX(-30px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
      },
      animation: {
        "ring-pulse": "ring-pulse 2.4s var(--ease-out) infinite",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.6s ease-out forwards",
        "slide-in-left": "slide-in-left 0.5s ease-out forwards",
      },
    },
  },
  plugins: [tailwindcssAnimate, typography],
} satisfies Config;
