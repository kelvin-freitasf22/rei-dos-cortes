import { execFile } from 'child_process'
import path from 'path'
import fs from 'fs'
import os from 'os'

// Center crop 16:9 → 9:16, scale to 1080×1920
const TIKTOK_FILTER = 'crop=ih*9/16:ih:(iw-ih*9/16)/2:0,scale=1080:1920'

// TikTok-style subtitles: large white bold text, thick black outline, no shadow box, centered low
const SUBTITLE_STYLE = [
  'FontName=Montserrat',        // clean modern font (falls back to Arial)
  'FontSize=28',                // bigger — readable on mobile
  'Bold=1',
  'PrimaryColour=&H00FFFFFF',   // white text
  'OutlineColour=&H00000000',   // black outline
  'Outline=4',                  // thick outline — professional look
  'Shadow=0',                   // no drop shadow (shadow looks amateurish)
  'BackColour=&H60000000',      // semi-transparent black background behind text
  'BorderStyle=4',              // box background (opaque box behind each line)
  'Alignment=2',                // bottom-center
  'MarginV=160',                // higher up from bottom edge
  'MarginL=60',
  'MarginR=60',
  'Spacing=0.5',                // slight letter spacing
].join(',')

function ffmpegRun(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = execFile('ffmpeg', args)
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg saiu com código ${code}`)))
    child.on('error', reject)
  })
}

export async function cutAndConvert(
  inputPath: string,
  startSec: number,
  endSec: number,
  outputPath: string
): Promise<void> {
  const ss = toHMS(startSec)
  const to = toHMS(endSec)
  await ffmpegRun([
    '-y', '-i', inputPath,
    '-ss', ss, '-to', to,
    '-vf', TIKTOK_FILTER,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',  // higher quality
    '-c:a', 'aac', '-b:a', '192k',                        // better audio
    '-movflags', '+faststart',                             // web-optimized
    outputPath,
  ])
}

export async function burnSubtitles(
  inputPath: string,
  srtContent: string,
  outputPath: string
): Promise<void> {
  // Split long lines into short chunks before burning
  const chunkedSrt = chunkSrtLines(srtContent)
  const tmpSrt = path.join(os.tmpdir(), `sub_${Date.now()}.srt`)
  fs.writeFileSync(tmpSrt, chunkedSrt, 'utf8')
  const srtEsc = tmpSrt.replace(/\\/g, '/').replace(/:/g, '\\:')
  try {
    await ffmpegRun([
      '-y', '-i', inputPath,
      '-vf', `subtitles='${srtEsc}':force_style='${SUBTITLE_STYLE}'`,
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
      '-c:a', 'aac', '-b:a', '192k',
      '-movflags', '+faststart',
      outputPath,
    ])
  } finally {
    if (fs.existsSync(tmpSrt)) fs.unlinkSync(tmpSrt)
  }
}

// Break subtitle lines into max ~5 words per line for TikTok readability
function chunkSrtLines(srt: string): string {
  const blocks = srt.trim().split(/\n\n+/)
  let counter = 1
  const result: string[] = []

  for (const block of blocks) {
    const lines = block.trim().split('\n')
    if (lines.length < 3) continue

    // lines[0] = index, lines[1] = timestamp, lines[2..] = text
    const timeLine = lines[1]
    const text = lines.slice(2).join(' ').trim()
    if (!text) continue

    const timeMatch = timeLine.match(/(\d{2}:\d{2}:\d{2},\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2},\d{3})/)
    if (!timeMatch) continue

    const startMs = srtTimeToMs(timeMatch[1])
    const endMs = srtTimeToMs(timeMatch[2])
    const durationMs = endMs - startMs

    const words = text.split(/\s+/).filter(Boolean)
    const MAX_WORDS = 5

    if (words.length <= MAX_WORDS) {
      result.push(`${counter}\n${timeLine}\n${text}`)
      counter++
    } else {
      // Split into chunks of MAX_WORDS, distribute time evenly
      const chunks: string[] = []
      for (let i = 0; i < words.length; i += MAX_WORDS) {
        chunks.push(words.slice(i, i + MAX_WORDS).join(' '))
      }
      const chunkDuration = Math.floor(durationMs / chunks.length)
      chunks.forEach((chunk, idx) => {
        const cStart = startMs + idx * chunkDuration
        const cEnd = idx === chunks.length - 1 ? endMs : cStart + chunkDuration - 50
        result.push(`${counter}\n${msToSrtTime(cStart)} --> ${msToSrtTime(cEnd)}\n${chunk}`)
        counter++
      })
    }
  }

  return result.join('\n\n') + '\n'
}

function srtTimeToMs(t: string): number {
  const [hms, ms] = t.split(',')
  const [h, m, s] = hms.split(':').map(Number)
  return (h * 3600 + m * 60 + s) * 1000 + Number(ms)
}

function msToSrtTime(ms: number): string {
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const mil = ms % 1000
  return `${pad(h)}:${pad(m)}:${pad(s)},${String(mil).padStart(3, '0')}`
}

function pad(n: number) { return String(n).padStart(2, '0') }

function toHMS(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = (sec % 60).toFixed(3)
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(Math.floor(+s)).padStart(2,'0')}.${s.split('.')[1]}`
}
