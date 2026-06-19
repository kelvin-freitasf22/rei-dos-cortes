'use client'

import { useState } from 'react'
import type { ViralCut, DurationFilter } from '@/lib/claude'

interface VideoMeta {
  id: string
  title: string
  duration: number
  thumbnail: string
  uploader: string
  view_count: number
}

interface ApiUsage {
  inputTokens: number
  outputTokens: number
  costUsd: number
}

interface JobStep {
  label: string
  status: 'pending' | 'running' | 'done' | 'error'
  detail?: string
}

interface Job {
  id: string
  status: 'running' | 'done' | 'error'
  steps: JobStep[]
  outputs: string[]
  error?: string
}

const CATEGORY_COLORS: Record<string, string> = {
  humor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  surpreendente: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  emocional: 'bg-pink-500/20 text-pink-300 border-pink-500/30',
  'polêmico': 'bg-red-500/20 text-red-300 border-red-500/30',
  relatable: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
}

const DURATION_OPTIONS: { value: DurationFilter; label: string; desc: string }[] = [
  { value: '15-30', label: '15–30s', desc: 'Shorts rápidos' },
  { value: '30-60', label: '30–60s', desc: 'Ideal TikTok' },
  { value: '60+', label: '+ de 1 min', desc: 'Conteúdo longo' },
]

function fmtTime(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function fmtCost(usd: number) {
  if (usd < 0.001) return '< $0.001'
  return `$${usd.toFixed(4)}`
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 8 ? '#22c55e' : score >= 6 ? '#f59e0b' : '#ef4444'
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all" style={{ width: `${score * 10}%`, background: color }} />
      </div>
      <span className="text-xs font-bold tabular-nums" style={{ color }}>{score.toFixed(1)}</span>
    </div>
  )
}

export default function Home() {
  const [url, setUrl] = useState('')
  const [maxCuts, setMaxCuts] = useState(5)
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('30-60')
  const [outputFolder, setOutputFolder] = useState('C:\\Users\\KELVIN\\Desktop\\conteudo tiktok postagens')
  const [meta, setMeta] = useState<VideoMeta | null>(null)
  const [cuts, setCuts] = useState<ViralCut[]>([])
  const [selectedCuts, setSelectedCuts] = useState<Set<number>>(new Set())
  const [phase, setPhase] = useState<'idle' | 'analyzing' | 'ready' | 'processing' | 'done' | 'error'>('idle')
  const [error, setError] = useState('')
  const [job, setJob] = useState<Job | null>(null)
  const [totalCost, setTotalCost] = useState(0)
  const [lastUsage, setLastUsage] = useState<ApiUsage | null>(null)

  async function handleAnalyze() {
    if (!url.trim()) return
    setError(''); setMeta(null); setCuts([]); setSelectedCuts(new Set()); setPhase('analyzing'); setLastUsage(null)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, maxCuts, durationFilter }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setMeta(data.meta)
      setCuts(data.cuts)
      setSelectedCuts(new Set(data.cuts.map((_: ViralCut, i: number) => i)))
      setPhase('ready')
      if (data.usage) {
        setLastUsage(data.usage)
        setTotalCost(prev => prev + data.usage.costUsd)
      }
    } catch (e: unknown) { setError(String(e)); setPhase('error') }
  }

  function updateCut(i: number, field: keyof ViralCut, value: string | number) {
    setCuts(prev => prev.map((c, idx) => idx === i ? { ...c, [field]: value } : c))
  }

  function toggleCut(i: number) {
    setSelectedCuts(prev => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n })
  }

  async function handleProcess() {
    if (!meta) return
    setPhase('processing'); setJob(null)
    const selected = cuts.filter((_, i) => selectedCuts.has(i))
    const res = await fetch('/api/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, videoId: meta.id, cuts: selected, outputFolder }),
    })
    const { jobId } = await res.json()
    const es = new EventSource(`/api/progress?jobId=${jobId}`)
    es.onmessage = e => {
      const data: Job = JSON.parse(e.data)
      setJob(data)
      if (data.status !== 'running') { es.close(); setPhase(data.status === 'done' ? 'done' : 'error') }
    }
    es.onerror = () => { es.close(); setPhase('error') }
  }

  return (
    <div className="min-h-screen bg-[#080810] text-white">
      {/* Header */}
      <header className="border-b border-white/10 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400 via-orange-500 to-pink-600 flex items-center justify-center text-base">👑</div>
          <div>
            <h1 className="text-base font-bold leading-tight">Rei dos Cortes</h1>
            <p className="text-[10px] text-white/35 leading-tight">powered by Claude AI</p>
          </div>
        </div>

        {/* API Cost */}
        <div className="flex items-center gap-3">
          {lastUsage && (
            <div className="text-right hidden sm:block">
              <p className="text-[10px] text-white/40">última análise</p>
              <p className="text-xs text-white/60">{lastUsage.inputTokens.toLocaleString()} → {lastUsage.outputTokens.toLocaleString()} tokens</p>
            </div>
          )}
          <div className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-right">
            <p className="text-[10px] text-white/40 leading-tight">Gasto API</p>
            <p className="text-sm font-bold text-emerald-400 leading-tight tabular-nums">{fmtCost(totalCost)}</p>
          </div>
          {totalCost > 0 && (
            <button onClick={() => setTotalCost(0)} className="text-[10px] text-white/25 hover:text-white/50 transition-colors">zerar</button>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-5">

        {/* URL + Config */}
        <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white/60 uppercase tracking-wider">① Link do YouTube</h2>
          <input
            value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
            placeholder="https://www.youtube.com/watch?v=..."
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-orange-500/60 transition-colors placeholder:text-white/20"
          />

          {/* Duration filter */}
          <div>
            <p className="text-xs text-white/40 mb-2">Duração dos cortes</p>
            <div className="flex gap-2">
              {DURATION_OPTIONS.map(opt => (
                <button key={opt.value} onClick={() => setDurationFilter(opt.value)}
                  className={`flex-1 py-2 rounded-xl border text-xs font-semibold transition-all ${
                    durationFilter === opt.value
                      ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                      : 'bg-white/3 border-white/10 text-white/40 hover:border-white/20 hover:text-white/60'
                  }`}>
                  <div>{opt.label}</div>
                  <div className="text-[10px] font-normal opacity-70">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 flex-wrap items-end">
            <div>
              <label className="text-xs text-white/40 block mb-1.5">Qtd. de cortes</label>
              <select value={maxCuts} onChange={e => setMaxCuts(+e.target.value)}
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-orange-500/60">
                {[3,4,5,6,7,8,10].map(n => <option key={n} value={n} className="bg-[#080810]">{n} cortes</option>)}
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="text-xs text-white/40 block mb-1.5">Pasta de saída</label>
              <input value={outputFolder} onChange={e => setOutputFolder(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm outline-none focus:border-orange-500/60 transition-colors" />
            </div>
            <button onClick={handleAnalyze} disabled={!url || phase === 'analyzing'}
              className="px-6 py-2.5 bg-gradient-to-r from-orange-500 to-pink-600 rounded-xl text-sm font-bold disabled:opacity-40 hover:opacity-90 transition-opacity whitespace-nowrap shadow-lg shadow-orange-500/20">
              {phase === 'analyzing' ? '⏳ Analisando...' : '🔍 Analisar com IA'}
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-300 text-sm">⚠️ {error}</div>
        )}

        {/* Video Meta */}
        {meta && (
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex gap-4 items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={meta.thumbnail} alt="" className="w-28 h-16 object-cover rounded-xl flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm line-clamp-2 leading-snug">{meta.title}</p>
              <p className="text-xs text-white/40 mt-1.5 flex items-center gap-2">
                <span>{meta.uploader}</span>
                <span className="text-white/20">·</span>
                <span>{fmtTime(meta.duration)}</span>
                <span className="text-white/20">·</span>
                <span>{(meta.view_count/1000).toFixed(0)}k views</span>
              </p>
            </div>
          </div>
        )}

        {/* Cuts list */}
        {cuts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white/60 uppercase tracking-wider">② Momentos virais detectados</h2>
              <span className="text-xs text-white/30">{selectedCuts.size} de {cuts.length} selecionados</span>
            </div>

            {cuts.map((cut, i) => (
              <div key={i} onClick={() => toggleCut(i)}
                className={`border rounded-2xl p-4 cursor-pointer transition-all ${
                  selectedCuts.has(i)
                    ? 'border-orange-500/40 bg-orange-500/5'
                    : 'border-white/8 bg-white/[0.02] opacity-40'
                }`}>
                <div className="flex gap-3">
                  <div className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 text-xs font-bold ${
                    selectedCuts.has(i) ? 'bg-orange-500 border-orange-500' : 'border-white/20'
                  }`}>{selectedCuts.has(i) ? '✓' : ''}</div>

                  <div className="flex-1 space-y-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm">{cut.title}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${CATEGORY_COLORS[cut.category] || 'bg-white/10 text-white/60 border-white/20'}`}>
                        {cut.category}
                      </span>
                      <span className="text-xs text-white/25 ml-auto">{(cut.endTime - cut.startTime).toFixed(0)}s</span>
                    </div>

                    <ScoreBar score={cut.viralScore} />
                    <p className="text-xs text-white/50 italic leading-relaxed">{cut.hook}</p>

                    <div className="flex gap-4 flex-wrap" onClick={e => e.stopPropagation()}>
                      {(['startTime','endTime'] as const).map(field => (
                        <label key={field} className="text-xs text-white/35 flex items-center gap-1.5">
                          {field === 'startTime' ? 'Início' : 'Fim'} (s):
                          <input type="number" value={cut[field] as number}
                            onChange={e => updateCut(i, field, +e.target.value)}
                            className="w-16 bg-white/8 border border-white/15 rounded-lg px-2 py-0.5 text-xs text-white ml-1 outline-none focus:border-orange-500/50" />
                          <span className="text-white/25">({fmtTime(cut[field] as number)})</span>
                        </label>
                      ))}
                    </div>

                    <div className="bg-white/5 rounded-xl px-3 py-2.5" onClick={e => e.stopPropagation()}>
                      <p className="text-[10px] text-white/30 mb-1 uppercase tracking-wide">Caption para o post</p>
                      <textarea value={cut.caption} rows={2}
                        onChange={e => updateCut(i, 'caption', e.target.value)}
                        className="w-full bg-transparent text-xs text-white/70 outline-none resize-none leading-relaxed" />
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {phase === 'ready' && (
              <button onClick={handleProcess} disabled={selectedCuts.size === 0}
                className="w-full py-3.5 bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl text-sm font-bold disabled:opacity-40 hover:opacity-90 transition-opacity shadow-lg shadow-green-500/20">
                🎬 Gerar {selectedCuts.size} corte{selectedCuts.size !== 1 ? 's' : ''} com legenda
                <span className="font-normal opacity-70 ml-2">→ {outputFolder.split('\\').pop()}</span>
              </button>
            )}
          </div>
        )}

        {/* Job progress */}
        {job && (
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white/60 uppercase tracking-wider">③ Processando vídeos</h2>
            {job.steps.map((step, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs flex-shrink-0 font-bold ${
                  step.status === 'done' ? 'bg-green-500' :
                  step.status === 'running' ? 'bg-orange-500 animate-pulse' :
                  step.status === 'error' ? 'bg-red-500' : 'bg-white/10'
                }`}>{step.status === 'done' ? '✓' : step.status === 'error' ? '✗' : step.status === 'running' ? '…' : '○'}</div>
                <div>
                  <p className="text-sm">{step.label}</p>
                  {step.detail && <p className="text-xs text-white/35">{step.detail}</p>}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Done */}
        {phase === 'done' && job && (
          <div className="bg-green-500/8 border border-green-500/25 rounded-2xl p-5">
            <p className="font-bold text-green-300 mb-3">✅ {job.outputs.length} vídeo{job.outputs.length !== 1 ? 's' : ''} prontos para upload!</p>
            <ul className="space-y-2">
              {job.outputs.map((f, i) => (
                <li key={i} className="flex items-center gap-3 bg-white/5 rounded-xl px-3 py-2">
                  <span className="text-xs text-white/50 font-mono flex-1 truncate">
                    {f.startsWith('/api/download') ? `tiktok_${i+1}.mp4` : f}
                  </span>
                  {f.startsWith('/api/download') ? (
                    <a href={f} download
                      className="text-xs px-3 py-1 bg-green-600 hover:bg-green-500 rounded-lg font-semibold transition-colors whitespace-nowrap">
                      ⬇ Baixar
                    </a>
                  ) : (
                    <span className="text-xs text-white/25">salvo localmente</span>
                  )}
                </li>
              ))}
            </ul>
            <button onClick={() => { setPhase('ready'); setJob(null) }}
              className="mt-4 text-xs text-white/30 hover:text-white/60 transition-colors underline">Gerar novamente</button>
          </div>
        )}

      </main>
    </div>
  )
}
