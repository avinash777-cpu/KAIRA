/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: { relative: true, files: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"] },
  theme: {
  	extend: {
  		colors: {
  			bg: 'var(--color-bg)',
  			surface: 'var(--color-surface)',
  			ink: {
  				DEFAULT: 'var(--color-ink)',
  				dim: 'var(--color-ink-dim)',
  				faint: 'var(--color-ink-faint)'
  			},
  			hairline: 'var(--color-hairline)',
  			accent: {
  				blue: 'var(--color-accent-blue)',
  				violet: 'var(--color-accent-violet)',
  				mint: 'var(--color-accent-mint)',
  				amber: 'var(--color-accent-amber)',
  				red: 'var(--color-accent-red)',
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			text: 'var(--color-ink)',
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			borderNeon: 'var(--color-hairline-strong)',
  			accentBlue: 'var(--color-glow-blue)',
  			accentViolet: 'var(--color-accent-violet)',
  			accentTeal: 'var(--color-accent-mint)',
  			accentAmber: 'var(--color-glow-amber)',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			destructive: 'hsl(var(--destructive))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		fontFamily: {
  			mono: [
  				'JetBrains Mono"',
  				'ui-monospace',
  				'monospace'
  			],
  			sans: [
  				'Inter"',
  				'ui-sans-serif',
  				'system-ui',
  				'sans-serif'
  			]
  		},
  		fontSize: {
  			label: [
  				'var(--text-label)',
  				{
  					lineHeight: '1.3'
  				}
  			],
  			body: [
  				'var(--text-body)',
  				{
  					lineHeight: '1.5'
  				}
  			],
  			title: [
  				'var(--text-title)',
  				{
  					lineHeight: '1.35'
  				}
  			],
  			display: [
  				'var(--text-display)',
  				{
  					lineHeight: '1.1'
  				}
  			]
  		},
  		borderRadius: {
  			sm: 'calc(var(--radius) - 4px)',
  			panel: 'var(--radius-panel)',
  			lg: 'var(--radius)',
  			pill: 'var(--radius-pill)',
  			md: 'calc(var(--radius) - 2px)'
  		},
  		boxShadow: {
  			glass: '0 18px 48px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.4)',
  			'glass-soft': '0 8px 28px rgba(0, 0, 0, 0.45)'
  		},
  		transitionTimingFunction: {
  			out: 'var(--ease-out)',
  			spring: 'var(--ease-spring)'
  		},
  		backdropBlur: {
  			xs: '2px',
  			glass: 'var(--glass-blur)'
  		},
  		animation: {
  			'pulse-slow': 'pulse 4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
  			'orbit': 'orbit 20s linear infinite',
  			'orbit-slow': 'orbit 30s linear infinite',
  			'orbit-rev': 'orbit 25s linear infinite reverse',
  			'glow': 'glow 3s ease-in-out alternate infinite',
  			'float': 'float 6s ease-in-out infinite',
  			'waveform': 'waveform 0.15s steps(4) infinite',
  			'core-pulse': 'corePulse 1.6s ease-in-out infinite',
  			'shimmer': 'shimmer 1.6s linear infinite',
  			'rise': 'rise var(--dur-3) var(--ease-out) both',
  			'ripple': 'ripple var(--dur-3) var(--ease-out) forwards',
  			'breathe': 'breathe 3.2s ease-in-out infinite'
  		},
  		keyframes: {
  			orbit: {
  				'0%': {
  					transform: 'rotate(0deg)'
  				},
  				'100%': {
  					transform: 'rotate(360deg)'
  				}
  			},
  			glow: {
  				'0%': {
  					opacity: '0.4',
  					boxShadow: '0 0 20px rgba(107, 237, 255, 0.4)'
  				},
  				'100%': {
  					opacity: '0.9',
  					boxShadow: '0 0 40px rgba(107, 237, 255, 0.9)'
  				}
  			},
  			float: {
  				'0%, 100%': {
  					transform: 'translateY(0)'
  				},
  				'50%': {
  					transform: 'translateY(-12px)'
  				}
  			},
  			waveform: {
  				'0%': {
  					height: '4px'
  				},
  				'50%': {
  					height: '10px'
  				},
  				'100%': {
  					height: '4px'
  				}
  			},
  			corePulse: {
  				'0%, 100%': {
  					opacity: '0.5',
  					transform: 'scale(0.9)'
  				},
  				'50%': {
  					opacity: '1',
  					transform: 'scale(1.25)'
  				}
  			},
  			shimmer: {
  				'0%': {
  					backgroundPosition: '200% 0'
  				},
  				'100%': {
  					backgroundPosition: '-200% 0'
  				}
  			}
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
};
