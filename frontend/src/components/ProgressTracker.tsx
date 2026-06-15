interface Step {
  label: string
  done: boolean
  active: boolean
}

interface Props {
  steps: Step[]
}

export default function ProgressTracker({ steps }: Props) {
  return (
    <div className="space-y-3">
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-3">
          {/* Icon */}
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs flex-shrink-0 transition-all duration-300 ${
              step.done
                ? 'bg-brand-500 text-gray-950'
                : step.active
                ? 'border-2 border-brand-400 bg-brand-400/10'
                : 'border border-gray-700 bg-gray-900'
            }`}
          >
            {step.done ? (
              '✓'
            ) : step.active ? (
              <span className="inline-block w-2 h-2 rounded-full bg-brand-400 animate-pulse" />
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-gray-600" />
            )}
          </div>

          {/* Label */}
          <span
            className={`text-sm font-mono transition-colors duration-300 ${
              step.done
                ? 'text-brand-400'
                : step.active
                ? 'text-gray-100'
                : 'text-gray-600'
            }`}
          >
            {step.label}
          </span>
        </div>
      ))}
    </div>
  )
}
