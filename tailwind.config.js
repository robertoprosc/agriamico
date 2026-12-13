/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#163816',
        'primary-container': '#2D4F2B',
        'on-primary': '#FFFFFF',
        'on-primary-container': '#D3FCCA',
        secondary: '#A23E18',
        'secondary-container': '#FFDBCF',
        'on-secondary': '#FFFFFF',
        'on-secondary-container': '#5C1900',
        accent: '#C85A32',
        success: '#2D6A3E',
        warning: '#B45309',
        error: '#BA1A1A',
        'error-container': '#FFDAD6',
        'on-error-container': '#93000A',
        surface: '#FAF9F4',
        'surface-lowest': '#FFFFFF',
        'surface-low': '#F5F4EF',
        'surface-container': '#EFEEE9',
        'surface-high': '#E9E8E3',
        'surface-highest': '#E3E3DE',
        'surface-variant': '#DEE4D9',
        ink: '#1B1C19',
        muted: '#424840',
        outline: '#73796F',
        'outline-variant': '#C2C8BD',
        hairline: 'rgba(22, 56, 22, 0.12)',
        'hairline-strong': 'rgba(22, 56, 22, 0.22)',
        'inverse-surface': '#30312E',
        'inverse-ink': '#F2F1EC'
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