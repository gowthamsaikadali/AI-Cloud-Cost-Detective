import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, connectWebSocket, AnalysisResult } from '../api/client'
import ProgressTracker from '../components/ProgressTracker'

const PROGRESS_STEPS = [
  { key: 'fetching', label: 'Fetching resource groups...' },
  { key: 'scanning', label: 'Scanning resources...' },
  { key: 'analyzing', label: 'Analyzing costs with Gemini AI...' },
  { key: 'storing', label: 'Storing results...' },
  { key: 'done', label: 'Analysis complete' },
]

function matchStep(status: string): number {
  const s = status.toLowerCase()
  if (s.includes('fetching')) return 0
  if (s.includes('scanning')) return 1
  if (s.includes('analyzing') || s.includes('gemini')) return 2
  if (s.includes('storing')) return 3
  if (s.includes('complete') || s === 'done') return 4
  return -1
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [groups, setGroups] = useState<{ name: string; location: string }[]>([])
  const [selectedRG, setSelectedRG] = useState('')
  const [loadingGroups, setLoadingGroups] = useState(true)
  const [groupsError, setGroupsError] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [currentStep, setCurrentStep] = useState(-1)
  const [analysisError, setAnalysisError] = useState('')
  const wsRef = useRef<WebSocket | null>(null)
  const analysisIdRef = useRef<string | null>(null)

  useEffect(() => {
    api.getResourceGroups()
      .then((d) => {
        setGroups(d.resource_groups)
        if (d.resource_groups.length > 0) setSelectedRG(d.resource_groups[0].name)
      })
      .catch((e) => setGroupsError(e.message))
      .finally(() => setLoadingGroups(false))
  }, [])

  async function runAnalysis() {
    if (!selectedRG) return
    setAnalyzing(true)
    setCurrentStep(0)
    setAnalysisError('')

    // Generate a temp analysis ID to connect WS before POST
    const tempId = crypto.randomUUID()
    analysisIdRef.current = tempId

    // Connect WebSocket first
    const ws = connectWebSocket(
      tempId,
      (msg) => {
        const step = matchStep(msg.status)
        if (step >= 0) setCurrentStep(step)
        if (msg.status === 'done') {
          ws.close()
        }
      },
      () => {},
    )
    wsRef.current = ws

    try {
      // Small delay so WS can establish
      await new Promise((r) => setTimeout(r, 300))
      const result: AnalysisResult = await api.analyze(selectedRG)
      setCurrentStep(4)
      await new Promise((r) => setTimeout(r, 800))
      navigate(`/report/${result.analysis_id || result.id}`, { state: { result } })
    } catch (err: any) {
      setAnalysisError(err.message)
      setAnalyzing(false)
      setCurrentStep(-1)
    }
  }

  const steps = PROGRESS_STEPS.map((s, i) => ({
    label: s.label,
    done: currentStep > i,
    active: currentStep === i,
  }))

  return (
    <div className="max-w-3xl mx-auto px-6 py-12">
      {/* Page header */}
      <div className="mb-10">
        <h1 className="text-2xl font-semibold text-gray-100">Azure Cost Analysis</h1>
        <p className="text-gray-500 text-sm mt-1">
          Select a resource group and run an AI-powered cost audit
        </p>
      </div>

      {/* Selection card */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 mb-6">
        <label className="block text-xs font-mono text-gray-400 mb-3">
          AZURE RESOURCE GROUP
        </label>

        {loadingGroups ? (
          <div className="h-10 bg-gray-800 rounded-lg animate-pulse" />
        ) : groupsError ? (
          <div className="text-red-400 text-sm font-mono bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-3">
            <p className="font-medium">Azure CLI Error</p>
            <p className="text-red-300/80 mt-1">{groupsError}</p>
            <p className="text-gray-500 mt-2 text-xs">
              Make sure Azure CLI is installed and you're logged in with <code className="text-gray-400">az login</code>
            </p>
          </div>
        ) : (
          <select
            value={selectedRG}
            onChange={(e) => setSelectedRG(e.target.value)}
            disabled={analyzing}
            className="w-full bg-gray-950 border border-gray-700 rounded-lg px-4 py-2.5 text-sm text-gray-100 focus:outline-none focus:border-brand-500 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {groups.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name} — {g.location}
              </option>
            ))}
          </select>
        )}

        {groups.length > 0 && (
          <p className="text-xs text-gray-600 mt-2 font-mono">
            {groups.length} resource group{groups.length !== 1 ? 's' : ''} found in your subscription
          </p>
        )}
      </div>

      {/* Run button */}
      <button
        onClick={runAnalysis}
        disabled={analyzing || !selectedRG || loadingGroups}
        className="w-full bg-brand-500 hover:bg-brand-400 disabled:opacity-40 disabled:cursor-not-allowed text-gray-950 font-semibold py-3 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
      >
        {analyzing ? (
          <>
            <span className="inline-block w-4 h-4 border-2 border-gray-950 border-t-transparent rounded-full animate-spin" />
            Running analysis...
          </>
        ) : (
          '⚡ Run Cost Analysis'
        )}
      </button>

      {/* Progress */}
      {analyzing && (
        <div className="mt-6 bg-gray-900 border border-gray-800 rounded-xl p-6">
          <p className="text-xs font-mono text-gray-500 mb-5">PROGRESS</p>
          <ProgressTracker steps={steps} />
        </div>
      )}

      {/* Error */}
      {analysisError && (
        <div className="mt-4 text-red-400 text-sm font-mono bg-red-400/10 border border-red-400/20 rounded-xl px-5 py-4">
          <p className="font-medium">Analysis failed</p>
          <p className="text-red-300/80 mt-1">{analysisError}</p>
        </div>
      )}

      {/* Info box */}
      {!analyzing && !analysisError && groups.length > 0 && (
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Over-provisioned', icon: '📦' },
            { label: 'Unused resources', icon: '🔇' },
            { label: 'Misconfigurations', icon: '⚙️' },
            { label: 'Storage waste', icon: '🗄️' },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-gray-900/60 border border-gray-800 rounded-lg p-3 text-center"
            >
              <div className="text-lg mb-1">{item.icon}</div>
              <div className="text-xs text-gray-500">{item.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
