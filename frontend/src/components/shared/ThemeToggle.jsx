import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'

export default function ThemeToggle({ compact = false }) {
  const { darkMode, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={compact
        ? 'inline-flex h-10 w-10 items-center justify-center rounded-full border border-surface-border bg-surface-card text-slate-700 dark:text-slate-200 transition hover:border-brand-500/40 hover:bg-surface-hover dark:hover:bg-white/10'
        : 'inline-flex items-center gap-3 rounded-full border border-surface-border bg-surface-card px-3 py-2 text-sm text-slate-700 dark:text-slate-200 transition hover:border-brand-500/40 hover:bg-surface-hover dark:hover:bg-white/10 min-w-[170px]'}
      aria-label="Toggle theme"
      title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
    >
      <span className="flex items-center gap-2 font-medium">
        {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        {!compact && <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>}
      </span>

      {!compact && (
        <span className="inline-flex h-5 w-10 items-center rounded-full bg-slate-200 dark:bg-slate-700 p-0.5 transition-colors">
          <span
            className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${darkMode ? 'translate-x-5' : 'translate-x-0'}`}
          />
        </span>
      )}
    </button>
  )
}