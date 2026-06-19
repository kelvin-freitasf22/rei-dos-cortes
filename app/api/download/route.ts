import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'
import os from 'os'

export async function GET(req: NextRequest) {
  const job = req.nextUrl.searchParams.get('job')
  const file = req.nextUrl.searchParams.get('file')

  if (!job || !file) return NextResponse.json({ error: 'Parâmetros inválidos' }, { status: 400 })

  // Sanitize to prevent path traversal
  const safeJob = path.basename(job)
  const safeFile = path.basename(file)
  const filePath = path.join(os.tmpdir(), 'viral-output', safeJob, safeFile)

  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: 'Arquivo não encontrado' }, { status: 404 })
  }

  const buffer = fs.readFileSync(filePath)
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Disposition': `attachment; filename="${safeFile}"`,
      'Content-Length': String(buffer.length),
    },
  })
}
