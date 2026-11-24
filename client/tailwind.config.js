/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F6F2',
        border: '#E5E3DC',
        teal: {
          900: '#12292E',
          deep: '#12292E',
        },
        accent: {
          DEFAULT: '#E8873A',
          hover: '#D37227',
          light: '#FDF4EC',
        },
        status: {
          approved: '#10B981',
          approvedBg: '#ECFDF5',
          approvedBorder: '#A7F3D0',
          pending: '#F59E0B',
          pendingBg: '#FFFBEB',
          pendingBorder: '#FDE68A',
          denied: '#EF4444',
          deniedBg: '#FEF2F2',
          deniedBorder: '#FECACA',
          exited: '#64748B',
          exitedBg: '#F8FAFC',
          exitedBorder: '#CBD5E1',
        },
      },
      borderRadius: {
        xl: '12px',
        card: '12px',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        card: '0 1px 4px 0 rgba(18, 41, 46, 0.04)',
        dropdown: '0 4px 12px 0 rgba(18, 41, 46, 0.08)',
      },
    },
  },
  plugins: [],
};
