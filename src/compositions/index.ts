import type * as Composition from "../Composition.ts"
import { Backpressure } from "./backpressure/Backpressure.ts"
import { Bars } from "./Bars.ts"
import { Intro } from "./Intro.ts"
import { Particles } from "./Particles.ts"

const local = Object.values(
  import.meta.glob<{ readonly compositions: ReadonlyArray<Composition.Any> }>("./local/*/index.ts", { eager: true })
).flatMap((module) => module.compositions)

export const compositions: ReadonlyArray<Composition.Any> = [Intro, Bars, Particles, Backpressure, ...local]

export const compositionById = (id: string): Composition.Any | undefined =>
  compositions.find((composition) => composition.id === id)
