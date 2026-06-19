import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Pricing for claude-sonnet-4-6 (per million tokens)
const PRICE_INPUT = 3.0
const PRICE_OUTPUT = 15.0

export interface ViralCut {
  title: string
  startTime: number
  endTime: number
  viralScore: number
  hook: string
  category: 'humor' | 'surpreendente' | 'emocional' | 'polêmico' | 'relatable'
  caption: string
}

export interface AnalyzeResult {
  cuts: ViralCut[]
  usage: { inputTokens: number; outputTokens: number; costUsd: number }
}

export type DurationFilter = '15-30' | '30-60' | '60+'

function durationRule(filter: DurationFilter) {
  if (filter === '15-30') return 'Cada corte deve ter entre 15 e 30 segundos.'
  if (filter === '30-60') return 'Cada corte deve ter entre 30 e 60 segundos.'
  return 'Cada corte deve ter mais de 60 segundos (1 minuto ou mais).'
}

export async function analyzeViralPotential(
  transcript: string,
  videoDuration: number,
  maxCuts: number = 5,
  durationFilter: DurationFilter = '30-60'
): Promise<AnalyzeResult> {
  const prompt = `Você é um especialista em criação de conteúdo viral para TikTok, Reels e Shorts.

Abaixo está a transcrição de um vídeo de comédia/entretenimento com timestamps.
Sua tarefa: identificar os ${maxCuts} melhores momentos para cortes virais.

TRANSCRIÇÃO:
${transcript.slice(0, 12000)}

REGRAS PARA SELECIONAR MOMENTOS VIRAIS:
- Priorize: revelações surpresa, reações engraçadas, momentos constrangedores, falas marcantes
- Cada corte deve ter sentido sozinho (sem contexto extra)
- ${durationRule(durationFilter)}
- Prefira momentos com risadas da plateia ([risadas])
- Garanta que start e end estejam dentro de 0 e ${videoDuration}
- viralScore deve ser um número decimal com uma casa (ex: 8.7, 9.4, 7.2) entre 1.0 e 10.0

QUALIDADE VISUAL E EDIÇÃO (muito importante para viralizar):
- Prefira momentos onde o apresentador/personagem fala diretamente para a câmera — isso favorece o enquadramento centralizado no corte 9:16
- Evite momentos de transição, cortes de câmera rápidos, ou quando há muitos personagens no mesmo frame
- Prefira cenas com uma única pessoa falando (melhor composição no formato vertical)
- O início do corte deve começar ANTES da fala principal, com 1-2 segundos de respiro
- O fim do corte deve terminar APÓS a última fala, nunca cortando uma palavra no meio
- Escolha momentos com falas completas e bem articuladas — a legenda automática fica melhor quando o áudio é claro

Responda APENAS com JSON válido, sem markdown, exatamente neste formato:
{
  "cuts": [
    {
      "title": "nome curto do momento (máx 6 palavras)",
      "startTime": 123.5,
      "endTime": 178.0,
      "viralScore": 9.4,
      "hook": "frase de 1 linha explicando por que é viral",
      "category": "humor",
      "caption": "legenda sugerida para o post no TikTok (máx 150 chars com emojis)"
    }
  ]
}`

  const msg = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2000,
    messages: [{ role: 'user', content: prompt }],
  })

  const inputTokens = msg.usage.input_tokens
  const outputTokens = msg.usage.output_tokens
  const costUsd = (inputTokens / 1_000_000) * PRICE_INPUT + (outputTokens / 1_000_000) * PRICE_OUTPUT

  const text = msg.content[0].type === 'text' ? msg.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Claude não retornou JSON válido')
  const parsed = JSON.parse(jsonMatch[0])
  return { cuts: parsed.cuts as ViralCut[], usage: { inputTokens, outputTokens, costUsd } }
}
