import type { Config } from 'tailwindcss';

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: c('canvas'),
        surface: { DEFAULT: c('surface'), 2: c('surface-2') },
        line: { DEFAULT: c('line'), strong: c('line-strong') },
        ink: { DEFAULT: c('ink'), muted: c('ink-muted'), subtle: c('ink-subtle') },
        navy: { DEFAULT: c('navy'), 2: c('navy-2'), 3: c('navy-3') },
        primary: c('primary'),
        violet: c('violet'),
        success: c('success'),
        danger: c('danger'),
        warning: c('warning'),
        ring: c('ring'),
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: { md: '8px', lg: '10px', xl: '12px' },
      boxShadow: {
        card: '0 1px 0 rgb(var(--line) / 0.6), 0 1px 2px rgb(11 18 32 / 0.04)',
        pop: '0 12px 40px -12px rgb(11 18 32 / 0.35), 0 2px 6px rgb(11 18 32 / 0.08)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        pop: { from: { opacity: '0', transform: 'translateY(6px) scale(.985)' }, to: { opacity: '1', transform: 'none' } },
        'slide-in': { from: { opacity: '0', transform: 'translateY(-4px)' }, to: { opacity: '1', transform: 'none' } },
        pulseDot: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      animation: {
        'fade-in': 'fade-in 200ms ease-out',
        pop: 'pop 240ms cubic-bezier(.2,.8,.2,1)',
        'slide-in': 'slide-in 260ms ease-out',
        'pulse-dot': 'pulseDot 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
export default config;
