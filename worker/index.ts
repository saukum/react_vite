import { MAX_QUESTION_LENGTH, type ConsultError } from '../src/consult-types.ts'
import { consult } from './consultant.ts'

/** Вопрос до 500 символов даже в \uXXXX-экранировании укладывается в несколько КБ. */
const MAX_BODY_CHARS = 8 * 1024

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function fail(error: string, status: number, headers?: HeadersInit): Response {
  return Response.json({ error } satisfies ConsultError, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

/** Простой лимит: с одного IP и со всех адресов вместе. true — запрос можно выполнять. */
async function allowed(request: Request, env: Env): Promise<boolean> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local'
  const [perIp, overall] = await Promise.all([env.RATE_LIMIT_IP.limit({ key: ip }), env.RATE_LIMIT_ALL.limit({ key: 'all' })])
  return perIp.success && overall.success
}

async function handleConsult(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return fail('Метод не поддерживается: нужен POST.', 405)

  const text = await request.text()
  if (text.length > MAX_BODY_CHARS) return fail('Слишком большой запрос.', 413)

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return fail('Тело запроса должно быть JSON.', 400)
  }

  const question = typeof body === 'object' && body !== null ? (body as { question?: unknown }).question : undefined
  if (typeof question !== 'string' || question.trim() === '') return fail('Напишите вопрос.', 400)
  if (Array.from(question).length > MAX_QUESTION_LENGTH) {
    return fail(`Вопрос длиннее ${MAX_QUESTION_LENGTH} символов. Сократите его.`, 400)
  }

  // Лимит проверяем только для запросов, которые дошли бы до модели.
  if (!(await allowed(request, env))) {
    return fail('Слишком много вопросов. Подождите минуту и спросите снова.', 429, { 'Retry-After': '60' })
  }

  try {
    return json(await consult(env.AI, question.trim()))
  } catch (err) {
    console.error('consult failed', err)
    return fail('Консультант сейчас недоступен. Попробуйте позже.', 502)
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/consult') return handleConsult(request, env)
    if (pathname.startsWith('/api/')) return fail('Не найдено.', 404)
    // Остальное отдаёт сайт (статика); сюда эти запросы обычно не доходят.
    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>
