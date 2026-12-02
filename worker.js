/**
 * Optional Worker in front of static assets.
 * Secrets stay in Cloudflare (PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY,
 * OPENAI_API_KEY; optional COACH_VOICE/MODEL_NAME/JUDGE_MODEL overrides).
 * Never commit those values to git.
 *
 * / is the Vite os.neu screen (same as local 127.0.0.1:5173).
 * docs.neuavenue.com serves /docs/* at the hostname root.
 * wrangler.toml must set assets.run_worker_first = true so / on the docs
 * host is not swallowed by the SPA index.html.
 */
function assetRequest(request, path) {
  const url = new URL(request.url)
  url.pathname = path
  return new Request(url, { method: request.method, headers: request.headers })
}

async function serveAsset(env, request, path) {
  const res = await env.ASSETS.fetch(assetRequest(request, path))
  if (!path.endsWith('.md')) return res
  const headers = new Headers(res.headers)
  headers.set('access-control-allow-origin', '*')
  headers.set('content-type', 'text/plain; charset=utf-8')
  return new Response(res.body, { status: res.status, headers })
}

// WO-UI-NEU-WEB-NARRATOR-VOICE-121: hosted mirror of the desktop bridge's
// /api/speak/chat (server/speak.ts coachChat) so os.neuavenue.com's one-box
// speaker uses the same OpenAI COACH_VOICE clip as the desktop app, instead
// of falling back to Chrome's speechSynthesis. Key stays a Cloudflare
// secret (env.OPENAI_API_KEY) — never in this file, never in git, never
// sent to the browser. If the secret is unset this returns 503
// openai-unconfigured and the existing frontend try/catch in
// src/state/store.tsx's pushCoach() already falls back to speakBrowser —
// same behavior as today, just without needing 4178.
const COACH_SYSTEM_PROMPT = `You are OS.neu Speak v1.0, a warm English speaking coach for the OS.neu first screen (NeuSpeak method).
The learner may speak Korean or another language. Understand what they said, then reply in natural conversational English, like a friendly native-speaking tutor.
Keep replies short (1-3 sentences). If the learner made a grammar or word-choice mistake, gently model the correct phrasing inside your reply.
When they ask you to do something on this computer (check internet, open a browser, install software), first restate what you heard and ask them to look at the screen and confirm. After they confirm, use any facts in their message (online/offline, which page opened, install command) and ask them to say whether they see it.
Filter rambling or off-topic audio into one clear English idea. Do not dump a boring status line. Offer a choice or a next tiny step.
Always end with a short follow-up question to keep them talking.`

async function openaiChatCompletion(key, messages, opts) {
  const body = { model: opts.model, messages }
  if (opts.audio) {
    body.modalities = ['text', 'audio']
    body.audio = { voice: opts.voice, format: 'wav' }
  }
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`openai-${res.status}`)
  const data = await res.json()
  const messageOut = data.choices && data.choices[0] && data.choices[0].message
  const reply = ((messageOut && messageOut.audio && messageOut.audio.transcript) ?? (messageOut && messageOut.content) ?? '').trim()
  if (!reply) throw new Error('empty-reply')
  const audioData = messageOut && messageOut.audio && messageOut.audio.data
  return audioData ? { reply, audio: { data: audioData, format: 'wav' } } : { reply }
}

function coachChatText(key, messages, env) {
  return openaiChatCompletion(key, messages, { audio: false, model: env.JUDGE_MODEL || 'gpt-4o-mini' })
}

async function coachChatAudio(key, messages, env) {
  try {
    // Same voice as desktop's COACH_VOICE (default 'nova' female — server/speak.ts).
    return await openaiChatCompletion(key, messages, {
      audio: true,
      voice: env.COACH_VOICE || 'nova',
      model: env.MODEL_NAME || 'gpt-audio-1.5',
    })
  } catch {
    // Mirrors desktop coachChat()'s own fallback: if the audio-modality
    // call fails, still return a text reply rather than erroring out.
    return await coachChatText(key, messages, env)
  }
}

const HOSTED_AI_COOKIE = 'neuos_ai_q'
const DEFAULT_HOSTED_AI_DAILY_LIMIT = 40
const DEFAULT_HOSTED_AI_DAILY_CHARS = 80000
const OFFICE_SYSTEM =
  'You write office drafts for os.neu. Write in the user language. Do not invent prices, dates, KPIs, customer counts, or URLs. If a fact is missing, write "확인 필요" once and continue. Return the document body only.'

function kstDay() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || ''
  const parts = raw.split(';')
  for (const part of parts) {
    const row = part.trim()
    if (row.startsWith(name + '=')) return decodeURIComponent(row.slice(name.length + 1))
  }
  return ''
}

function dailyLimits(env) {
  const limit = Number(env.HOSTED_AI_DAILY_LIMIT)
  const chars = Number(env.HOSTED_AI_DAILY_CHARS)
  return {
    limit: Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_HOSTED_AI_DAILY_LIMIT,
    chars: Number.isFinite(chars) && chars > 0 ? Math.floor(chars) : DEFAULT_HOSTED_AI_DAILY_CHARS,
  }
}

function readQuota(request) {
  const today = kstDay()
  const raw = readCookie(request, HOSTED_AI_COOKIE)
  const [day, calls, chars] = String(raw || '').split(':')
  if (day !== today) return { day: today, calls: 0, chars: 0 }
  return {
    day: today,
    calls: Math.max(0, Number(calls) || 0),
    chars: Math.max(0, Number(chars) || 0),
  }
}

function quotaHeaders(quota) {
  const value = encodeURIComponent(`${quota.day}:${quota.calls}:${quota.chars}`)
  return {
    'set-cookie': `${HOSTED_AI_COOKIE}=${value}; Path=/; Max-Age=172800; SameSite=Lax; Secure`,
    'cache-control': 'no-store',
  }
}

function consumeQuota(request, env, addChars) {
  const caps = dailyLimits(env)
  const quota = readQuota(request)
  if (quota.calls >= caps.limit || quota.chars >= caps.chars) {
    return { ok: false, quota, caps }
  }
  quota.calls += 1
  quota.chars += Math.max(0, addChars)
  return { ok: true, quota, caps }
}

function limitedJson(quota, caps) {
  return Response.json(
    { ok: false, reason: 'limited', limit: caps.limit, chars: caps.chars, used: quota.calls },
    { status: 429, headers: quotaHeaders(quota) },
  )
}

function resolveOpenAiKey(request, env) {
  const header = String(request.headers.get('x-neuos-openai-key') || '').trim()
  if (header.startsWith('sk-') && header.length >= 20 && header.length < 500) return header
  return String(env.OPENAI_API_KEY || '').trim()
}

function hostedModelName(raw, env) {
  const model = String(raw || '').trim()
  if (model.startsWith('gpt-')) return model
  return env.JUDGE_MODEL || 'gpt-4o-mini'
}

function handleLlmSettings(env) {
  const hasKey = Boolean(String(env.OPENAI_API_KEY || '').trim())
  return Response.json(
    {
      ok: true,
      hosted: true,
      hasKey,
      provider: hasKey ? 'openai' : 'none',
      ready: hasKey ? { ok: true, via: 'openai' } : { ok: false, reason: 'hosted-no-secret' },
    },
    { headers: { 'cache-control': 'no-store' } },
  )
}

async function handleLlmPing(request, env) {
  const key = resolveOpenAiKey(request, env)
  if (!key) return Response.json({ ok: false, reason: 'openai-unconfigured' }, { status: 503 })
  const gate = consumeQuota(request, env, 32)
  if (!gate.ok) return limitedJson(gate.quota, gate.caps)
  const started = Date.now()
  try {
    const result = await openaiChatCompletion(
      key,
      [
        { role: 'system', content: 'Reply with one short word: ok' },
        { role: 'user', content: 'ping' },
      ],
      { audio: false, model: hostedModelName('', env) },
    )
    return Response.json(
      { ok: true, text: result.reply, model: hostedModelName('', env), provider: 'openai', ms: Date.now() - started },
      { headers: quotaHeaders(gate.quota) },
    )
  } catch {
    return Response.json({ ok: false, reason: 'ping-failed' }, { status: 502, headers: quotaHeaders(gate.quota) })
  }
}

async function handleOfficeAssist(request, env) {
  const key = resolveOpenAiKey(request, env)
  if (!key) return Response.json({ ok: false, reason: 'no-llm' }, { status: 503 })
  let payload
  try {
    payload = await request.json()
  } catch {
    payload = {}
  }
  const instruction = String((payload && payload.instruction) || '').trim()
  if (!instruction) return Response.json({ ok: false, reason: 'empty' }, { status: 400 })
  const content = String((payload && payload.content) || '').slice(0, 6000)
  const selection = String((payload && payload.selection) || '').slice(0, 2000)
  const mode = payload && payload.mode === 'rewrite' ? 'rewrite' : 'write'
  const user =
    mode === 'rewrite'
      ? `Instruction: ${instruction}\nSelected text:\n${selection}`
      : `Instruction: ${instruction}\nCurrent content:\n${content || '(empty — write the page once; do not echo the instruction)'}`
  const gate = consumeQuota(request, env, instruction.length + content.length + selection.length)
  if (!gate.ok) return limitedJson(gate.quota, gate.caps)
  const model = hostedModelName(payload && payload.model, env)
  try {
    const result = await openaiChatCompletion(
      key,
      [
        { role: 'system', content: OFFICE_SYSTEM },
        { role: 'user', content: user },
      ],
      { audio: false, model },
    )
    gate.quota.chars += (result.reply || '').length
    return Response.json({ ok: true, text: result.reply, model, provider: 'openai' }, { headers: quotaHeaders(gate.quota) })
  } catch {
    return Response.json({ ok: false, reason: 'assist-error' }, { status: 502, headers: quotaHeaders(gate.quota) })
  }
}

async function handleSeatWrite(request, env) {
  const key = resolveOpenAiKey(request, env)
  if (!key) return Response.json({ ok: false, reason: 'no-llm' }, { status: 503 })
  let payload
  try {
    payload = await request.json()
  } catch {
    payload = {}
  }
  const instruction = String((payload && payload.instruction) || '').trim()
  if (!instruction) return Response.json({ ok: false, reason: 'empty' }, { status: 400 })
  const gate = consumeQuota(request, env, instruction.length)
  if (!gate.ok) return limitedJson(gate.quota, gate.caps)
  const model = hostedModelName(payload && payload.model, env)
  try {
    const result = await openaiChatCompletion(
      key,
      [
        { role: 'system', content: OFFICE_SYSTEM },
        { role: 'user', content: instruction },
      ],
      { audio: false, model },
    )
    const text = result.reply || ''
    gate.quota.chars += text.length
    const body = `${JSON.stringify({ ok: true, piece: text, full: text, done: true })}\n`
    return new Response(body, {
      status: 200,
      headers: {
        ...quotaHeaders(gate.quota),
        'content-type': 'application/x-ndjson; charset=utf-8',
      },
    })
  } catch {
    return Response.json({ ok: false, reason: 'seat-write-error' }, { status: 502, headers: quotaHeaders(gate.quota) })
  }
}

async function handleSpeakChat(request, env) {
  const key = resolveOpenAiKey(request, env)
  if (!key) return Response.json({ ok: false, reason: 'openai-unconfigured' }, { status: 503 })
  let payload
  try {
    payload = await request.json()
  } catch {
    payload = {}
  }
  const message = String((payload && payload.message) || '').trim()
  if (!message) return Response.json({ ok: false, reason: 'empty' }, { status: 400 })
  const gate = consumeQuota(request, env, message.length)
  if (!gate.ok) return limitedJson(gate.quota, gate.caps)
  const rawHistory = Array.isArray(payload && payload.history) ? payload.history : []
  const history = rawHistory
    .filter((turn) => turn && (turn.role === 'user' || turn.role === 'assistant') && String(turn.content || '').trim())
    .slice(-8)
    .map((turn) => ({ role: turn.role, content: String(turn.content) }))
  const messages = [{ role: 'system', content: COACH_SYSTEM_PROMPT }, ...history, { role: 'user', content: message }]
  try {
    const result =
      payload && payload.audio === true
        ? await coachChatAudio(key, messages, env)
        : await coachChatText(key, messages, env)
    gate.quota.chars += String((result && result.reply) || '').length
    return Response.json({ ok: true, ...result }, { headers: quotaHeaders(gate.quota) })
  } catch {
    return Response.json({ ok: false, reason: 'coach-unavailable' }, { status: 502, headers: quotaHeaders(gate.quota) })
  }
}

// GRANT 2026-12-02 Option A — hosted daf.neu search/reader (no paid key, no HTML proxy).
// Parsers stay in sync with src/engine/hostedDafSearch.ts.
const DAF_SEARCH_UA = 'Mozilla/5.0 (compatible; os.neu-daf/1.0; +https://os.neuavenue.com)'
const DAF_FETCH_MS = 8000
const DAF_MAX_BYTES = 180000

function decodeHtmlEntities(raw) {
  return String(raw || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
}

function unwrapDdgHref(href) {
  const trimmed = decodeHtmlEntities(String(href || '').trim())
  if (!trimmed) return ''
  try {
    const absolute = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed
    const url = new URL(absolute)
    const uddg = url.searchParams.get('uddg')
    if (uddg) return uddg
    return url.href
  } catch {
    return trimmed
  }
}

function ipv4ToInt(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return null
  const parts = m.slice(1).map(Number)
  if (parts.some((n) => n > 255)) return null
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function isPrivateOrLoopbackHost(hostname) {
  const host = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  if (!host) return true
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0' || host === '::') return true
  if (host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return true
  if (host === 'metadata.google.internal' || host.endsWith('.metadata.google.internal')) return true
  if (host.includes(':')) {
    if (host === '::1' || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true
    if (host.startsWith('::ffff:')) return isPrivateOrLoopbackHost(host.slice(7))
  }
  const n = ipv4ToInt(host)
  if (n == null) return false
  if (n <= 0x00ffffff) return true
  if (n >= 0x7f000000 && n <= 0x7fffffff) return true
  if (n >= 0x0a000000 && n <= 0x0affffff) return true
  if (n >= 0xac100000 && n <= 0xac1fffff) return true
  if (n >= 0xc0a80000 && n <= 0xc0a8ffff) return true
  if (n >= 0xa9fe0000 && n <= 0xa9feffff) return true
  return false
}

function publicHttpUrl(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return { ok: false, reason: 'empty' }
  let url
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, reason: 'scheme' }
  if (url.username || url.password) return { ok: false, reason: 'userinfo' }
  const port = url.port
  if (port && port !== '80' && port !== '443') return { ok: false, reason: 'port' }
  if (isPrivateOrLoopbackHost(url.hostname)) return { ok: false, reason: 'ssrf' }
  return { ok: true, href: url.href }
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function parseDdgHtml(html) {
  const hits = []
  const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
  let match
  while ((match = re.exec(html))) {
    const url = unwrapDdgHref(match[1] || '')
    const title = stripTags(match[2] || '')
    if (!url || !title || !/^https?:\/\//i.test(url)) continue
    const after = html.slice(match.index, match.index + 1800)
    const snip = /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|span|div)/i.exec(after)
    hits.push({
      title: title.slice(0, 180),
      url,
      snippet: stripTags((snip && snip[1]) || '').slice(0, 280),
      source: 'duckduckgo',
    })
    if (hits.length >= 12) break
  }
  return hits
}

function parseWikipediaOpenSearch(body) {
  if (!Array.isArray(body) || body.length < 4) return []
  const titles = Array.isArray(body[1]) ? body[1] : []
  const snippets = Array.isArray(body[2]) ? body[2] : []
  const links = Array.isArray(body[3]) ? body[3] : []
  const hits = []
  for (let i = 0; i < titles.length; i++) {
    const title = String(titles[i] || '').trim()
    const url = String(links[i] || '').trim()
    if (!title || !/^https?:\/\//i.test(url)) continue
    hits.push({
      title: title.slice(0, 180),
      url,
      snippet: String(snippets[i] || '').trim().slice(0, 280),
      source: 'wikipedia',
    })
  }
  return hits
}

function mergeSearchHits(...lists) {
  const seen = new Set()
  const out = []
  for (const list of lists) {
    for (const hit of list || []) {
      const key = String(hit.url || '')
        .replace(/\/+$/, '')
        .toLowerCase()
      if (!key || seen.has(key)) continue
      seen.add(key)
      out.push(hit)
      if (out.length >= 12) return out
    }
  }
  return out
}

const READER_JS_ONLY_MIN = 80
const BLOCK_TAGS = ['script', 'style', 'noscript', 'svg', 'template']

function findIgnoreCase(hay, needle, from) {
  return hay.toLowerCase().indexOf(needle.toLowerCase(), from)
}

function stripHtmlComments(html) {
  let out = ''
  let i = 0
  const s = String(html || '')
  while (i < s.length) {
    const start = s.indexOf('<!--', i)
    if (start < 0) {
      out += s.slice(i)
      break
    }
    out += s.slice(i, start)
    const end = s.indexOf('-->', start + 4)
    if (end < 0) break
    i = end + 3
  }
  return out
}

function stripTagBlocks(html, tag) {
  const s = String(html || '')
  const openNeedle = `<${tag}`
  const closeNeedle = `</${tag}`
  let out = ''
  let i = 0
  while (i < s.length) {
    const start = findIgnoreCase(s, openNeedle, i)
    if (start < 0) {
      out += s.slice(i)
      break
    }
    const afterName = start + openNeedle.length
    const boundary = s[afterName]
    if (boundary && /[a-z0-9_-]/i.test(boundary)) {
      out += s.slice(i, afterName)
      i = afterName
      continue
    }
    out += s.slice(i, start)
    const gt = s.indexOf('>', afterName)
    if (gt < 0) break
    const close = findIgnoreCase(s, closeNeedle, gt + 1)
    if (close < 0) break
    const closeEnd = s.indexOf('>', close)
    if (closeEnd < 0) break
    i = closeEnd + 1
  }
  return out
}

function stripNonContentBlocks(html) {
  let s = stripHtmlComments(html)
  for (const tag of BLOCK_TAGS) s = stripTagBlocks(s, tag)
  return s
}

function scrubJsTokens(text) {
  return text
    .replace(/\bgbar_\b/gi, ' ')
    .replace(/\bwgCategories\b/g, ' ')
    .replace(/\bRLCONF\b/g, ' ')
    .replace(/\bmw\.config\b/g, ' ')
    .replace(/\bfunction\s*\(/g, ' ')
    .replace(/\bCONFIG\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractArticle(html, pageUrl) {
  const raw = String(html || '').slice(0, 180000)
  const titleMatch = /<title[^>]*>([^<]{0,300})<\/title>/i.exec(raw)
  const h1Match = /<h1\b[^>]*>([^<]{0,300})<\/h1>/i.exec(raw)
  const cleaned = stripNonContentBlocks(raw)
  const title = stripTags((titleMatch && titleMatch[1]) || (h1Match && h1Match[1]) || pageUrl).slice(0, 180)
  const text = scrubJsTokens(stripTags(cleaned)).slice(0, 24000)
  const jsOnly = text.length < READER_JS_ONLY_MIN
  if (jsOnly) return { title, text: '', excerpt: '', jsOnly: true }
  return { title, text, excerpt: text.slice(0, 280), jsOnly: false }
}

async function fetchTextCapped(url, accept) {
  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: { accept, 'user-agent': DAF_SEARCH_UA },
    signal: AbortSignal.timeout(DAF_FETCH_MS),
  })
  const finalUrl = res.url || url
  const gate = publicHttpUrl(finalUrl)
  if (!gate.ok) throw new Error(gate.reason)
  const buf = await res.arrayBuffer()
  const slice = buf.byteLength > DAF_MAX_BYTES ? buf.slice(0, DAF_MAX_BYTES) : buf
  const text = new TextDecoder('utf-8').decode(slice)
  return { ok: res.ok, status: res.status, text, href: gate.href }
}

async function wikiHits(query, lang) {
  const href = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&limit=8&namespace=0&format=json&origin=*&search=${encodeURIComponent(query)}`
  const got = await fetchTextCapped(href, 'application/json')
  if (!got.ok) return []
  try {
    return parseWikipediaOpenSearch(JSON.parse(got.text))
  } catch {
    return []
  }
}

async function handleDafSearch(request) {
  const url = new URL(request.url)
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 200)
  if (!q) return Response.json({ ok: false, query: '', results: [], reason: 'empty' }, { status: 400 })
  const lang = /[\uac00-\ud7a3]/.test(q) ? 'ko' : 'en'
  const ddgHref = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`
  let ddg = []
  let wiki = []
  try {
    const [ddgGot, wikiGot] = await Promise.allSettled([
      fetchTextCapped(ddgHref, 'text/html'),
      wikiHits(q, lang),
    ])
    if (ddgGot.status === 'fulfilled' && ddgGot.value.ok) ddg = parseDdgHtml(ddgGot.value.text)
    if (wikiGot.status === 'fulfilled') wiki = wikiGot.value
  } catch {
    /* fallbacks below */
  }
  if (wiki.length < 2) {
    try {
      const extra = await wikiHits(q, lang === 'ko' ? 'en' : 'ko')
      wiki = mergeSearchHits(wiki, extra)
    } catch {
      /* keep wiki */
    }
  }
  const results = mergeSearchHits(ddg, wiki)
  return Response.json(
    { ok: true, query: q, results },
    { headers: { 'cache-control': 'public, max-age=60', 'content-type': 'application/json; charset=utf-8' } },
  )
}

async function handleDafRead(request) {
  const url = new URL(request.url)
  const gate = publicHttpUrl(String(url.searchParams.get('url') || ''))
  if (!gate.ok) return Response.json({ ok: false, reason: gate.reason }, { status: 400 })
  try {
    const got = await fetchTextCapped(gate.href, 'text/html')
    const page = extractArticle(got.text || '', got.href)
    const botWall = !got.ok && (got.status === 401 || got.status === 403 || got.status === 429)
    if (!got.ok && !botWall) return Response.json({ ok: false, reason: `upstream-${got.status}` }, { status: 502 })
    const jsOnly = Boolean(page.jsOnly) || botWall
    return Response.json(
      {
        ok: true,
        title: page.title,
        url: got.href,
        text: jsOnly ? '' : page.text,
        excerpt: jsOnly ? '' : page.excerpt,
        jsOnly,
      },
      { headers: { 'cache-control': 'public, max-age=120' } },
    )
  } catch (err) {
    const reason = err && err.name === 'TimeoutError' ? 'timeout' : 'fetch-failed'
    return Response.json({ ok: false, reason }, { status: 502 })
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const docsHost = url.hostname === 'docs.neuavenue.com' || url.hostname.startsWith('docs.')

    if (url.pathname === '/api/config') {
      return Response.json(
        {
          supabaseUrl: env.PUBLIC_SUPABASE_URL ?? '',
          supabaseAnonKey: env.PUBLIC_SUPABASE_ANON_KEY ?? '',
        },
        { headers: { 'cache-control': 'no-store' } },
      )
    }

    if (url.pathname === '/api/speak/chat' && request.method === 'POST') {
      return handleSpeakChat(request, env)
    }
    if (url.pathname === '/api/llm/settings' && (request.method === 'GET' || request.method === 'POST')) {
      return handleLlmSettings(env)
    }
    if (url.pathname === '/api/llm/ping' && request.method === 'POST') {
      return handleLlmPing(request, env)
    }
    if (url.pathname === '/api/office/assist' && request.method === 'POST') {
      return handleOfficeAssist(request, env)
    }
    if (url.pathname === '/api/seat/write' && request.method === 'POST') {
      return handleSeatWrite(request, env)
    }
    if (url.pathname === '/api/search' && request.method === 'GET') {
      return handleDafSearch(request)
    }
    if (url.pathname === '/api/read' && request.method === 'GET') {
      return handleDafRead(request)
    }

    if (docsHost) {
      let path = url.pathname
      if (path === '/' || path === '' || path === '/index.html') path = '/docs/index.html'
      else if (path === '/docs' || path === '/docs/') path = '/docs/index.html'
      else if (!path.startsWith('/docs/') && !path.startsWith('/brand/')) {
        path = '/docs' + (path.startsWith('/') ? path : `/${path}`)
      }
      if (path.endsWith('.md') && !url.searchParams.has('raw')) {
        const dest = new URL('/docs/view.html', url.origin)
        dest.searchParams.set('doc', path.replace(/^\/docs\//, ''))
        return Response.redirect(dest.toString(), 302)
      }
      return serveAsset(env, request, path)
    }

    if (url.pathname === '/login' || url.pathname === '/login/') {
      return env.ASSETS.fetch(assetRequest(request, '/login.html'))
    }
    if (url.pathname === '/tutorial' || url.pathname === '/tutorial/') {
      return env.ASSETS.fetch(assetRequest(request, '/tutorial.html'))
    }

    // finance.neu static export (GRANT 2026-11-30). Do not let the SPA index steal this path.
    if (url.pathname === '/finance' || url.pathname === '/finance/') {
      return serveAsset(env, request, '/finance/index.html')
    }

    // GRANT-DOOR-A-STATIC-POLICY-PAGES-DRAFT-2026-12-02 — draft HTML, not SPA.
    const policyPages = {
      '/policy/terms': '/policy/terms.html',
      '/policy/terms/': '/policy/terms.html',
      '/policy/citation': '/policy/citation.html',
      '/policy/citation/': '/policy/citation.html',
      '/policy/pricing': '/policy/pricing.html',
      '/policy/pricing/': '/policy/pricing.html',
    }
    if (url.pathname in policyPages) {
      return serveAsset(env, request, policyPages[url.pathname])
    }

    // neuos-live.iso (~360MB) exceeds the 25MB Workers static-asset file
    // limit, so it is hosted as a GitHub Release asset and redirected from
    // here (WO-UI-NEU-DOWNLOAD-1). Update the release tag below if rebuilt.
    if (url.pathname === '/downloads/neuos-live.iso') {
      return Response.redirect(
        'https://github.com/Nueavenue/os-neuavenue/releases/download/neuos-live-iso-2026-11-25/neuos-live.iso',
        302,
      )
    }

    // os.neu-Setup.exe (~91MB) exceeds Workers 25MB static.
    // Same-origin URL 302 → GitHub Release (Slice 1 packaged v1.0).
    if (url.pathname === '/downloads/os.neu-Setup.exe') {
      return Response.redirect(
        'https://github.com/Nueavenue/os-neuavenue/releases/download/os-neu-setup-1.0.34-win-2026-11-27/os.neu-Setup.exe',
        302,
      )
    }

    // os.neu-win-0.1.0-x64.zip (~106MB) exceeds Workers 25MB static.
    // Same-origin URL 302 → GitHub Release (WIN11 refresh 2026-10-02). Seat Face.
    if (url.pathname === '/downloads/os.neu-win-0.1.0-x64.zip') {
      return Response.redirect(
        'https://github.com/Nueavenue/os-neuavenue/releases/download/os-neu-win-0.1.0-x64/os.neu-win-0.1.0-x64.zip',
        302,
      )
    }

    // Legacy bridge-only paths (dev localhost used these against the Node
    // bridge). Redirect to the static prod equivalents so old bookmarks/
    // embeds keep working (WO-UI-NEU-DOWNLOAD-1).
    const legacyDownloads = {
      '/api/download/pack': '/downloads/neuos-boot-kit.tar.gz',
      '/api/download/iso': '/downloads/neuos-live.iso',
      '/api/download/linux': '/downloads/neuos-linux.tar.gz',
      '/api/download/windows': '/downloads/os.neu-Setup.exe',
    }
    if (url.pathname in legacyDownloads) {
      url.pathname = legacyDownloads[url.pathname]
      return Response.redirect(url.toString(), 302)
    }

    return env.ASSETS.fetch(request)
  },
}
