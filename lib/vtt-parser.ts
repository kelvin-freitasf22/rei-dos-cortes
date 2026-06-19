export interface VttEntry {
  start: number
  end: number
  text: string
}

function toSeconds(ts: string): number {
  const parts = ts.replace(',', '.').split(':')
  if (parts.length === 3) return +parts[0] * 3600 + +parts[1] * 60 + +parts[2]
  if (parts.length === 2) return +parts[0] * 60 + +parts[1]
  return 0
}

export function parseVtt(content: string): VttEntry[] {
  const lines = content.split('\n')
  const entries: VttEntry[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trim()
    const match = line.match(/(\d{2}:\d{2}:\d{2}[.,]\d+)\s+-->\s+(\d{2}:\d{2}:\d{2}[.,]\d+)/)
    if (match) {
      const start = toSeconds(match[1])
      const end = toSeconds(match[2])
      i++
      const textLines: string[] = []
      while (i < lines.length && lines[i].trim() !== '') {
        let txt = lines[i].trim()
        txt = txt.replace(/<[^>]+>/g, '')
        txt = txt.replace(/&gt;&gt;/g, '▶')
        txt = txt.replace(/&nbsp;/g, ' ')
        txt = txt.replace(/\[.*?\]/g, '')
        txt = txt.trim()
        if (txt) textLines.push(txt)
        i++
      }
      if (textLines.length > 0) {
        const text = textLines[textLines.length - 1]
        if (text.length > 1) entries.push({ start, end, text })
      }
    } else {
      i++
    }
  }

  // Deduplicate consecutive same text
  const clean: VttEntry[] = []
  let prev = ''
  for (const e of entries) {
    if (e.text !== prev) { clean.push(e); prev = e.text }
  }
  return clean
}

export function extractSegment(entries: VttEntry[], startSec: number, endSec: number): VttEntry[] {
  return entries
    .filter(e => e.start >= startSec && e.end <= endSec)
    .map(e => ({ ...e, start: e.start - startSec, end: e.end - startSec }))
}

export function toSrtTime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  const ms = Math.round((sec - Math.floor(sec)) * 1000)
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(ms).padStart(3,'0')}`
}

export function toSrt(entries: VttEntry[]): string {
  return entries.map((e, i) =>
    `${i + 1}\n${toSrtTime(e.start)} --> ${toSrtTime(e.end)}\n${e.text}\n`
  ).join('\n')
}

export function vttToTranscript(entries: VttEntry[]): string {
  return entries.map(e => `[${toSrtTime(e.start)}] ${e.text}`).join('\n')
}
