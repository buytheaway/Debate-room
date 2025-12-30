import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0e0f14',
        bone: '#f4efe6',
        clay: '#c57b57',
        moss: '#56744e',
        dusk: '#1e2a3a'
      },
      fontFamily: {
        display: ['var(--font-display)'],
        body: ['var(--font-body)']
      },
      boxShadow: {
        soft: '0 20px 45px rgba(13, 12, 34, 0.12)'
      },
      keyframes: {
        floatIn: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        }
      },
      animation: {
        floatIn: 'floatIn 0.6s ease-out'
      }
    }
  },
  plugins: []
};

export default config;
