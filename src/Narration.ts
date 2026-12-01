export interface ScriptLine {
  readonly id: string
  readonly text: string
  readonly pause?: number
}

export interface Script {
  readonly voice: string
  readonly rate: number
  readonly speed?: number
  readonly lead: number
  readonly gap: number
  readonly tail: number
  readonly lines: ReadonlyArray<ScriptLine>
}

export interface Word {
  readonly text: string
  readonly start: number
  readonly end: number
}

export interface TimedLine {
  readonly id: string
  readonly text: string
  readonly start: number
  readonly end: number
  readonly words: ReadonlyArray<Word>
}

export interface Narration {
  readonly voice: string
  readonly duration: number
  readonly lines: ReadonlyArray<TimedLine>
}

export interface Heard {
  readonly text: string
  readonly start: number
  readonly end: number
}

export const words = (text: string): Array<string> => text.split(/\s+/).filter((word) => word !== "")

export const normalize = (word: string): string => word.toLowerCase().replace(/[^a-z0-9]/g, "")

const editDistance = (a: string, b: string): number => {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const above = row[j]!
      row[j] = Math.min(above + 1, row[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1))
      diagonal = above
    }
  }
  return row[b.length]!
}

const mismatch = (a: string, b: string): number => {
  const x = normalize(a)
  const y = normalize(b)
  const longest = Math.max(x.length, y.length)
  return longest === 0 ? 0 : editDistance(x, y) / longest
}

const skip = 0.6

const weight = (word: string): number => Math.max(1, normalize(word).length)

const spread = (texts: ReadonlyArray<string>, start: number, end: number): Array<Word> => {
  const total = texts.reduce((sum, text) => sum + weight(text), 0)
  let at = start
  return texts.map((text) => {
    const next = at + ((end - start) * weight(text)) / total
    const word = { text, start: at, end: next }
    at = next
    return word
  })
}

export const estimate = (text: string, start: number, end: number): Array<Word> => spread(words(text), start, end)

export const align = (text: string, heard: ReadonlyArray<Heard>, duration: number): Array<Word> => {
  const said = words(text)
  const spoken = heard.filter((word) => normalize(word.text) !== "")
  if (said.length === 0) return []
  if (spoken.length === 0) return estimate(text, 0, duration)
  const n = said.length
  const m = spoken.length
  const cost = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = 0; i <= n; i++) cost[i]![0] = i * skip
  for (let j = 0; j <= m; j++) cost[0]![j] = j * skip
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      cost[i]![j] = Math.min(
        cost[i - 1]![j - 1]! + mismatch(said[i - 1]!, spoken[j - 1]!.text),
        cost[i - 1]![j]! + skip,
        cost[i]![j - 1]! + skip
      )
    }
  }
  const matched = new Array<Heard | undefined>(n).fill(undefined)
  let i = n
  let j = m
  while (i > 0 && j > 0) {
    if (cost[i]![j] === cost[i - 1]![j - 1]! + mismatch(said[i - 1]!, spoken[j - 1]!.text)) {
      matched[i - 1] = spoken[j - 1]
      i--
      j--
    } else if (cost[i]![j] === cost[i - 1]![j]! + skip) i--
    else j--
  }
  const result: Array<Word> = []
  let index = 0
  while (index < n) {
    const hit = matched[index]
    if (hit !== undefined) {
      result.push({ text: said[index]!, start: hit.start, end: hit.end })
      index++
      continue
    }
    let last = index
    while (last < n && matched[last] === undefined) last++
    const from = result.at(-1)?.end ?? 0
    const to = matched[last]?.start ?? Math.max(from, spoken.at(-1)!.end, duration)
    result.push(...spread(said.slice(index, last), from, Math.max(from, to)))
    index = last
  }
  return result
}

export const layout = (
  script: Script,
  measured: ReadonlyArray<{ readonly duration: number; readonly words: ReadonlyArray<Word> }>
): Narration => {
  let at = script.lead
  const lines = script.lines.map((line, index) => {
    const take = measured[index]!
    const start = at
    at = start + take.duration + (line.pause ?? script.gap)
    return {
      id: line.id,
      text: line.text,
      start,
      end: start + take.duration,
      words: take.words.map((word) => ({ text: word.text, start: start + word.start, end: start + word.end }))
    }
  })
  const last = lines.at(-1)
  return { voice: script.voice, duration: (last?.end ?? script.lead) + script.tail, lines }
}

export const frames = (narration: Narration, fps: number): number => Math.ceil(narration.duration * fps)

export const line = (narration: Narration, id: string): TimedLine => {
  const found = narration.lines.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no narration line "${id}"`)
  return found
}

export const at = (narration: Narration, id: string, word?: string, occurrence = 0): number => {
  const timed = line(narration, id)
  if (word === undefined) return timed.start
  const target = normalize(word)
  const hits = timed.words.filter((candidate) => normalize(candidate.text) === target)
  const hit = hits[occurrence]
  if (hit === undefined) throw new Error(`no word "${word}" in narration line "${id}"`)
  return hit.start
}

export interface Chunk {
  readonly text: string
  readonly start: number
  readonly end: number
}

const leaning = new Set([
  "a", "an", "the", "of", "to", "in", "on", "at", "by", "for", "from", "into", "its", "it", "is", "and", "but",
  "so", "or", "as", "with", "your", "our", "their", "this", "that", "these", "those", "no", "not", "every", "each"
])

export const chunks = (narration: Narration, maxLength = 16): Array<Chunk> => {
  const result: Array<Chunk> = []
  for (const timed of narration.lines) {
    const all = timed.words
    let index = 0
    while (index < all.length) {
      const first = all[index]!
      const second = all[index + 1]
      const joined = second === undefined ? first.text : `${first.text} ${second.text}`
      const joins = second !== undefined && leaning.has(normalize(first.text)) && joined.length <= maxLength
      const last = joins ? second : first
      result.push({ text: (joins ? joined : first.text).replace(/[,;:.!?]+$/, ""), start: first.start, end: last.end })
      index += joins ? 2 : 1
    }
  }
  return result
}

export const chunkAt = (all: ReadonlyArray<Chunk>, time: number, linger = 0.35): Chunk | undefined => {
  for (let index = all.length - 1; index >= 0; index--) {
    const chunk = all[index]!
    if (time < chunk.start) continue
    const next = all[index + 1]
    const until = next === undefined ? chunk.end + linger : Math.min(next.start, chunk.end + linger)
    return time < until ? chunk : undefined
  }
  return undefined
}
