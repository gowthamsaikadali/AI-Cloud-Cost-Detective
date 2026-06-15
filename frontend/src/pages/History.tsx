import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, AnalysisResult } from '../api/client'

export default function History() {
  const navigate = useNavigate()
  const [history, setHistory] = useState<AnalysisResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getHistory()
      .then((d) => setHistory(d.history))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  function openReport(record: AnalysisResult) {
    navigate(`/report/${record.analysis_id || record.id}`, { state: { result: record } })
  }

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-gray-100">Analysis History</h1>
        <p className="text-gray-500 text-sm mt-1">Past cost audits from this session</p>
      </div>

      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-gray-900 border border-gray-800 rounded-xl animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="text-red-400 text-sm font-mono bg-red-400/10 border border-red-400/20 rounded-xl px-5 py-4">
          {error}
        </div>
      )}

      {!loading && !error && history.length === 0 && (
        <div className="text-center py-20 bg-gray-900 border border-gray-800 rounded-xl">
          <div className="text-4xl mb-3">🔍</div>
          <p className="text-gray-400 font-medium">No analyses yet</p>
          <p className="text-gray-600 text-sm mt-1 mb-4">
            Run your first cost analysis from the dashboard
          </p>
          <button
            onClick={() => navigate('/')}
            className="text-sm text-brand-400 hover:text-brand-300 transition-colors"
          >
            Go to Dashboard →
          </button>
        </div>
      )}

      {!loading && history.length > 0 && (
        <div className="space-y-3">
          {history.map((record) => (
            <button
              key={record.id || record.analysis_id}
              onClick={() => openReport(record)}
              className="w-full text-left bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-xl p-5 transition-colors group"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-sm text-gray-200">{record.resource_group}</span>
                    {record.issues_found > 0 && (
                      <span className="text-xs bg-red-400/10 text-red-400 border border-red-400/20 px-1.5 py-0.5 rounded font-mono">
                        {record.issues_found} issues
                      </span>
                    )}
                    {record.issues_found === 0 && (
                      <span className="text-xs bg-brand-400/10 text-brand-400 border border-brand-400/20 px-1.5 py-0.5 rounded font-mono">
                        clean
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 font-mono">
                    {record.resources_scanned} resources scanned ·{' '}
                    {new Date(record.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-sm text-brand-400 font-mono">{record.estimated_savings}</div>
                  <div className="text-xs text-gray-600 mt-0.5">est. savings</div>
                </div>
              </div>
              <div className="mt-2 text-xs text-gray-600 group-hover:text-brand-400 transition-colors font-mono">
                View report →
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
