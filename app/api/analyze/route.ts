import { NextRequest, NextResponse } from 'next/server'
import os from 'os'
import path from 'path'
import fs from 'fs'
import { downloadVtt, getVideoMeta } from '@/lib/ytdlp'
import { parseVtt, vttToTranscript } from '@/lib/vtt-parser'
import { analyzeViralPotential } from '@/lib/claude'

export async function POST(req: NextRequest) {
  const { url, maxCuts = 5, durationFilter = '30-60' } = await req.json()
  if (!url) return NextResponse.json({ error: 'URL obrigatória' }, { status: 400 })

  const tmpDir = path.join(os.tmpdir(), 'viral-cuts')
  fs.mkdirSync(tmpDir, { recursive: true })

  try {
    const meta = await getVideoMeta(url)
    const vttPath = await downloadVtt(url, tmpDir, meta.id)
    const vttContent = fs.readFileSync(vttPath, 'utf8')
    const entries = parseVtt(vttContent)
    const transcript = vttToTranscript(entries)
    const result = await analyzeViralPotential(transcript, meta.duration, maxCuts, durationFilter)
    return NextResponse.json({ meta, cuts: result.cuts, usage: result.usage })
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
