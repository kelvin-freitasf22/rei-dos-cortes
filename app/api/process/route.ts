import { NextRequest, NextResponse } from 'next/server'
import os from 'os'
import path from 'path'
import fs from 'fs'
import { downloadVideo, downloadVtt } from '@/lib/ytdlp'
import { parseVtt, extractSegment, toSrt } from '@/lib/vtt-parser'
import { cutAndConvert, burnSubtitles } from '@/lib/ffmpeg'
import { createJob, updateStep, finishJob } from '@/lib/jobs'
import type { ViralCut } from '@/lib/claude'

// Output dir: local folder if provided, otherwise /tmp/viral-output
function resolveOutputDir(jobId: string, outputFolder?: string): { dir: string; isLocal: boolean } {
  if (outputFolder && outputFolder.trim() && !isCloudEnv()) {
    return { dir: outputFolder.trim(), isLocal: true }
  }
  return { dir: path.join(os.tmpdir(), 'viral-output', jobId), isLocal: false }
}

function isCloudEnv() {
  return process.env.RAILWAY_ENVIRONMENT || process.env.VERCEL || process.env.RENDER
}

export async function POST(req: NextRequest) {
  const { url, videoId, cuts, outputFolder } = await req.json() as {
    url: string
    videoId: string
    cuts: ViralCut[]
    outputFolder?: string
  }

  const jobId = `job_${Date.now()}`
  const stepLabels = [
    'Baixando vídeo',
    ...cuts.map((c, i) => `Corte ${i + 1}: ${c.title}`),
  ]
  createJob(jobId, stepLabels)

  ;(async () => {
    const tmpDir = path.join(os.tmpdir(), 'viral-cuts', jobId)
    fs.mkdirSync(tmpDir, { recursive: true })

    const { dir: outDir, isLocal } = resolveOutputDir(jobId, outputFolder)
    fs.mkdirSync(outDir, { recursive: true })

    const outputs: string[] = []
    const downloadKeys: string[] = [] // relative paths for /api/download

    try {
      updateStep(jobId, 0, { status: 'running', detail: 'Baixando...' })
      const videoPath = await downloadVideo(url, tmpDir, videoId, pct =>
        updateStep(jobId, 0, { detail: `${pct.toFixed(0)}%` })
      )
      updateStep(jobId, 0, { status: 'done', detail: '100%' })

      const vttPath = await downloadVtt(url, tmpDir, videoId)
      const vttContent = fs.readFileSync(vttPath, 'utf8')
      const allEntries = parseVtt(vttContent)

      for (let i = 0; i < cuts.length; i++) {
        const cut = cuts[i]
        const stepIdx = i + 1
        updateStep(jobId, stepIdx, { status: 'running', detail: 'Cortando...' })

        const safeName = cut.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()
        const cutPath = path.join(tmpDir, `cut_${i}_${safeName}.mp4`)
        const filename = `tiktok_${i + 1}_${safeName}.mp4`
        const finalPath = path.join(outDir, filename)

        await cutAndConvert(videoPath, cut.startTime, cut.endTime, cutPath)
        updateStep(jobId, stepIdx, { detail: 'Queimando legendas...' })

        const segEntries = extractSegment(allEntries, cut.startTime, cut.endTime)
        const srt = toSrt(segEntries)
        await burnSubtitles(cutPath, srt, finalPath)
        fs.unlinkSync(cutPath)

        outputs.push(isLocal ? finalPath : `/api/download?job=${jobId}&file=${filename}`)
        downloadKeys.push(`${jobId}/${filename}`)
        updateStep(jobId, stepIdx, { status: 'done', detail: isLocal ? finalPath : filename })
      }

      // Cleanup source video from tmp
      try { fs.unlinkSync(videoPath) } catch {}

      finishJob(jobId, outputs, undefined, isLocal ? undefined : downloadKeys)
    } catch (e: unknown) {
      finishJob(jobId, outputs, String(e))
    }
  })()

  return NextResponse.json({ jobId })
}
