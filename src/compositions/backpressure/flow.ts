export const PAINTER_Y = 400
export const CHUTE_TOP = 470
export const CHUTE_BOTTOM = 980
export const ENCODER_Y = 1120
export const FILE_Y = 1390
export const CARD_STEP = 74
export const CAPACITY = Math.floor((CHUTE_BOTTOM - CHUTE_TOP) / CARD_STEP)

const FALL_SPEED = 1000
const SERVICE = 1.1
const TRAVEL = (CHUTE_BOTTOM - CARD_STEP / 2 - CHUTE_TOP) / FALL_SPEED
const INTO = 0.3
const OUT = 0.35

export interface Card {
  readonly emitted: number
  readonly accepted: number
  readonly done: number
}

const serve = (emitted: ReadonlyArray<number>): Array<Card> => {
  const cards: Array<Card> = []
  for (const at of emitted) {
    const free = cards.at(-1)?.done ?? -Infinity
    const accepted = Math.max(at + TRAVEL, free)
    cards.push({ emitted: at, accepted, done: accepted + SERVICE })
  }
  return cards
}

export const flooding = (first: number, quick: number, stop: number): Array<Card> => {
  const times = [first]
  for (let at = quick; at <= stop; at += 0.34) times.push(at)
  return serve(times)
}

export const throttled = (start: number, end: number): Array<Card> => {
  const cards: Array<Card> = []
  let at = start
  while (at < end) {
    const free = cards.at(-1)?.done ?? -Infinity
    const accepted = Math.max(at + TRAVEL, free)
    cards.push({ emitted: at, accepted, done: accepted + SERVICE })
    at = accepted
  }
  return cards
}

export interface Placed {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly rotate: number
  readonly opacity: number
}

export const waiting = (cards: ReadonlyArray<Card>, t: number): number =>
  cards.filter((card) => card.emitted <= t && card.accepted > t).length

const smooth = (p: number): number => p * p * (3 - 2 * p)

export const place = (cards: ReadonlyArray<Card>, index: number, t: number): Placed | undefined => {
  const card = cards[index]!
  if (t < card.emitted || t > card.done + OUT) return undefined
  if (t >= card.done) {
    const p = smooth((t - card.done) / OUT)
    return { x: 540, y: ENCODER_Y + (FILE_Y - ENCODER_Y) * p, scale: 0.7 * (1 - p), rotate: 0, opacity: 1 - p }
  }
  if (t >= card.accepted) {
    const p = Math.min(1, (t - card.accepted) / INTO)
    const y = CHUTE_BOTTOM - CARD_STEP / 2 + (ENCODER_Y - CHUTE_BOTTOM + CARD_STEP / 2) * smooth(p)
    return { x: 540, y, scale: 1 - 0.3 * smooth(p), rotate: 0, opacity: 1 }
  }
  let slot = 0
  for (let j = 0; j < index; j++) if (cards[j]!.accepted > t && cards[j]!.emitted <= t) slot++
  const falling = CHUTE_TOP + FALL_SPEED * (t - card.emitted)
  if (slot < CAPACITY) {
    const target = CHUTE_BOTTOM - CARD_STEP / 2 - slot * CARD_STEP
    return { x: 540, y: Math.min(falling, target), scale: 1, rotate: 0, opacity: 1 }
  }
  const over = slot - CAPACITY + 1
  const side = over % 2 === 0 ? 1 : -1
  const target = CHUTE_TOP - over * CARD_STEP * 0.42
  return {
    x: 540 + side * (28 + over * 16),
    y: Math.max(Math.min(falling, target), CHUTE_TOP - 300),
    scale: 1,
    rotate: side * (0.12 + over * 0.03),
    opacity: 1
  }
}
