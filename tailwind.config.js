/** @type {import('tailwindcss').Config} */
const rgb = (name) => `rgb(var(${name}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: rgb('--c-primary'),
        'primary-container': rgb('--c-primary-container'),
        'on-primary': rgb('--c-on-primary'),
        'on-primary-container': rgb('--c-on-primary-container'),
        secondary: rgb('--c-secondary'),
        'secondary-container': rgb('--c-secondary-container'),
        'on-secondary': rgb('--c-on-secondary'),
        'on-secondary-container': rgb('--c-on-secondary-container'),
        accent: rgb('--c-accent'),
        success: rgb('--c-success'),
        warning: rgb('--c-warning'),
        info: rgb('--c-info'),
        error: rgb('--c-error'),
        'error-container': rgb('--c-error-container'),
        'on-error-container': rgb('--c-on-error-container'),
        surface: rgb('--c-surface'),
        'surface-lowest': rgb('--c-surface-lowest'),
        'surface-low': rgb('--c-surface-low'),
        'surface-container': rgb('--c-surface-container'),
        'surface-high': rgb('--c-surface-high'),
        'surface-highest': rgb('--c-surface-highest'),
        'surface-variant': rgb('--c-surface-variant'),
        ink: rgb('--c-ink'),
        muted: rgb('--c-muted'),
        outline: rgb('--c-outline'),
        'outline-variant': rgb('--c-outline-variant'),
        brand: rgb('--c-brand'),
        'on-brand': rgb('--c-on-brand'),
        hairline: 'var(--hairline)',
        'hairline-strong': 'var(--hairline-strong)',
        'inverse-surface': rgb('--c-inverse-surface'),
        'inverse-ink': rgb('--c-inverse-ink')
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        body: ['Overpass', 'system-ui', 'sans-serif'],
        mono: ['"Reddit Mono"', 'ui-monospace', 'monospace']
      },
      borderRadius: {
        sm: '8px',
        DEFAULT: '12px',
        md: '16px',
        lg: '24px',
        full: '9999px'
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        section: '48px',
        'page-margin': '24px'
      },
      boxShadow: {
        soft: '0 8px 24px -4px rgba(22, 56, 22, 0.08)',
        card: '0 1px 2px rgba(22, 56, 22, 0.05), 0 14px 28px -24px rgba(22, 56, 22, 0.45)',
        header: '0 8px 20px -16px rgba(15, 38, 15, 0.75)',
        float: '0 8px 24px -4px rgba(22, 56, 22, 0.16)',
        lift: '0 12px 32px -8px rgba(22, 56, 22, 0.20)'
      },
      transitionDuration: {
        state: '120ms',
        enter: '240ms',
        exit: '160ms'
      }
    }
  },
  plugins: []
}