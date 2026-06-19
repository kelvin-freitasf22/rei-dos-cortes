import { NextRequest } from 'next/server'
import { getJob } from '@/lib/jobs'

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId')
  if (!jobId) return new Response('jobId obrigatório', { status: 400 })

  const encoder = new TextEncoder()
  let closed = false

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        if (closed) return
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
      }

      while (!closed) {
        const job = getJob(jobId)
        if (!job) { send({ error: 'Job não encontrado' }); break }
        send(job)
        if (job.status !== 'running') break
        await new Promise(r => setTimeout(r, 800))
      }
      if (!closed) controller.close()
    },
    cancel() { closed = true },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
