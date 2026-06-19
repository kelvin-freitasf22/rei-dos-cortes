import { NextRequest, NextResponse } from 'next/server'
import { getVideoMeta } from '@/lib/ytdlp'

export async function POST(req: NextRequest) {
  const { url } = await req.json()
  if (!url) return NextResponse.json({ error: 'URL obrigatória' }, { status: 400 })
  try {
    const meta = await getVideoMeta(url)
    return NextResponse.json(meta)
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
