import type * as Composition from "../Composition.ts"
import { Backpressure } from "./backpressure/Backpressure.ts"
import { Bars } from "./Bars.ts"
import { Intro } from "./Intro.ts"
import { Particles } from "./Particles.ts"

export const compositions: ReadonlyArray<Composition.Any> = [Intro, Bars, Particles, Backpressure]

export const compositionById = (id: string): Composition.Any | undefined =>
  compositions.find((composition) => composition.id === id)
