import { execFile } from 'child_process'
import { promisify } from 'util'
import path from 'path'
import fs from 'fs'

const execFileAsync = promisify(execFile)

const YTDLP = 'yt-dlp'

export interface VideoMeta {
  id: string
  title: string
  duration: number
  thumbnail: string
  uploader: string
  view_count: number
}

export async function getVideoMeta(url: string): Promise<VideoMeta> {
  const { stdout } = await execFileAsync(YTDLP, [
    url,
    '--dump-json',
    '--no-playlist',
    '--skip-download',
  ])
  const data = JSON.parse(stdout)
  return {
    id: data.id,
    title: data.title,
    duration: data.duration,
    thumbnail: data.thumbnail,
    uploader: data.uploader || data.channel,
    view_count: data.view_count || 0,
  }
}

export async function downloadVtt(url: string, outDir: string, videoId: string): Promise<string> {
  const outTemplate = path.join(outDir, `${videoId}.%(ext)s`)
  await execFileAsync(YTDLP, [
    url,
    '--write-auto-subs',
    '--sub-lang', 'pt',
    '--sub-format', 'vtt',
    '--skip-download',
    '--output', outTemplate,
    '--no-playlist',
  ])
  const vttFile = path.join(outDir, `${videoId}.pt.vtt`)
  if (!fs.existsSync(vttFile)) throw new Error('Legenda VTT não encontrada para este vídeo')
  return vttFile
}

export async function downloadVideo(
  url: string,
  outDir: string,
  videoId: string,
  onProgress?: (pct: number) => void
): Promise<string> {
  const outPath = path.join(outDir, `${videoId}.mp4`)
  if (fs.existsSync(outPath)) return outPath

  await new Promise<void>((resolve, reject) => {
    const child = execFile(YTDLP, [
      url,
      '-f', 'bestvideo[height<=1080]+bestaudio/best[height<=1080]',
      '--merge-output-format', 'mp4',
      '--output', outPath,
      '--no-playlist',
      '--newline',
    ])

    child.stdout?.on('data', (data: string) => {
      const m = data.match(/(\d+\.?\d*)%/)
      if (m && onProgress) onProgress(parseFloat(m[1]))
    })
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`yt-dlp saiu com código ${code}`)))
    child.on('error', reject)
  })

  return outPath
}
