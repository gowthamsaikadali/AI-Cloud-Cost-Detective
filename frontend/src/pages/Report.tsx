import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnalysisResult, Issue } from '../api/client'

const SEVERITY_STYLES: Record<string, string> = {
  high: 'bg-red-400/10 text-red-400 border-red-400/30',
  medium: 'bg-yellow-400/10 text-yellow-400 border-yellow-400/30',
  low: 'bg-brand-400/10 text-brand-400 border-brand-400/30',
}

const ISSUE_TYPE_ICONS: Record<string, string> = {
  'over-provisioned': '📦',
  unused: '🔇',
  misconfigured: '⚙️',
  'storage-waste': '🗄️',
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button
      onClick={copy}
      className="text-xs text-gray-500 hover:text-brand-400 transition-colors px-2 py-0.5 rounded border border-gray-700 hover:border-brand-500"
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

function IssueCard({ issue }: { issue: Issue }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-base">
            {ISSUE_TYPE_ICONS[issue.issue_type] || '⚠️'}
          </span>
          <span className="font-mono text-sm text-gray-200">{issue.resource_name}</span>
          <span className="text-xs text-gray-600">{issue.resource_type}</span>
        </div>
        <span
          className={`text-xs font-mono px-2 py-0.5 rounded-full border flex-shrink-0 ${
            SEVERITY_STYLES[issue.severity] || SEVERITY_STYLES.low
          }`}
        >
          {issue.severity}
        </span>
      </div>

      <p className="text-sm text-gray-400 mb-4">{issue.explanation}</p>

      {issue.fix_command && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-mono text-gray-600">FIX COMMAND</span>
            <CopyButton text={issue.fix_command} />
          </div>
          <pre className="bg-gray-950 border border-gray-800 rounded-lg px-4 py-3 text-xs font-mono text-brand-300 overflow-x-auto whitespace-pre-wrap break-all">
            {issue.fix_command}
          </pre>
        </div>
      )}
    </div>
  )
}

export default function Report() {
  const location = useLocation()
  const navigate = useNavigate()
  const { id } = useParams()

  const result: AnalysisResult | undefined = location.state?.result

  if (!result) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-16 text-center">
        <p className="text-gray-500 mb-4">No report data found.</p>
        <button onClick={() => navigate('/')} className="text-brand-400 text-sm hover:underline">
          ← Back to Dashboard
        </button>
      </div>
    )
  }

  const ar = result.analysis_result
  const severityCounts = {
    high: ar?.issues?.filter((i) => i.severity === 'high').length || 0,
    medium: ar?.issues?.filter((i) => i.severity === 'medium').length || 0,
    low: ar?.issues?.filter((i) => i.severity === 'low').length || 0,
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      {/* Back */}
      <button
        onClick={() => navigate('/')}
        className="text-gray-500 hover:text-gray-300 text-sm mb-6 flex items-center gap-1 transition-colors"
      >
        ← Back to Dashboard
      </button>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-mono text-brand-400 bg-brand-400/10 px-2 py-0.5 rounded">
            REPORT
          </span>
          <span className="text-xs text-gray-600 font-mono">{result.resource_group}</span>
        </div>
        <h1 className="text-2xl font-semibold text-gray-100">Cost Analysis Report</h1>
        <p className="text-gray-500 text-xs mt-1 font-mono">
          {new Date(result.created_at).toLocaleString()}
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
          <div className="text-2xl font-mono font-bold text-gray-100">
            {result.resources_scanned}
          </div>
          <div className="text-xs text-gray-500 mt-1">Resources Scanned</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
          <div className="text-2xl font-mono font-bold text-gray-100">
            {result.issues_found}
          </div>
          <div className="text-xs text-gray-500 mt-1">Issues Found</div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 text-center">
          <div className="text-lg font-mono font-bold text-brand-400 leading-tight mt-1">
            {result.estimated_savings}
          </div>
          <div className="text-xs text-gray-500 mt-1">Est. Monthly Savings</div>
        </div>
      </div>

      {/* Severity breakdown */}
      <div className="flex gap-2 mb-6">
        {[
          { label: 'High', count: severityCounts.high, cls: 'text-red-400 bg-red-400/10 border-red-400/20' },
          { label: 'Medium', count: severityCounts.medium, cls: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20' },
          { label: 'Low', count: severityCounts.low, cls: 'text-brand-400 bg-brand-400/10 border-brand-400/20' },
        ].map((s) => (
          <span key={s.label} className={`text-xs font-mono px-3 py-1 rounded-full border ${s.cls}`}>
            {s.count} {s.label}
          </span>
        ))}
      </div>

      {/* Summary */}
      {ar?.summary && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 mb-6">
          <p className="text-xs font-mono text-gray-500 mb-2">SUMMARY</p>
          <p className="text-sm text-gray-300 leading-relaxed">{ar.summary}</p>
        </div>
      )}

      {/* Issues */}
      {ar?.issues && ar.issues.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-mono text-gray-500 mb-3">ISSUES ({ar.issues.length})</p>
          <div className="space-y-3">
            {ar.issues.map((issue, i) => (
              <IssueCard key={i} issue={issue} />
            ))}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {ar?.recommendations && ar.recommendations.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <p className="text-xs font-mono text-gray-500 mb-3">RECOMMENDATIONS</p>
          <ul className="space-y-2">
            {ar.recommendations.map((rec, i) => (
              <li key={i} className="flex gap-3 text-sm text-gray-400">
                <span className="text-brand-400 flex-shrink-0">→</span>
                {rec}
              </li>
            ))}
          </ul>
        </div>
      )}

      {ar?.issues?.length === 0 && (
        <div className="text-center py-12 bg-gray-900 border border-gray-800 rounded-xl">
          <div className="text-4xl mb-3">✅</div>
          <p className="text-gray-300 font-medium">No issues detected</p>
          <p className="text-gray-500 text-sm mt-1">
            Your resources appear to be well-configured and right-sized.
          </p>
        </div>
      )}
    </div>
  )
}
