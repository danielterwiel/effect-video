import type { Script } from "../../Narration.ts"

export const script: Script = {
  voice: "kokoro:af_heart",
  rate: 180,
  lead: 0.4,
  gap: 0.3,
  tail: 1.4,
  lines: [
    { id: "painter", text: "Every frame starts at the painter. It draws the scene onto a canvas." },
    { id: "speeds", text: "Painting is quick. Encoding is slow." },
    { id: "pileup", text: "If the painter never waited, frames would pile up in memory." },
    { id: "await", text: "So the loop awaits source dot add. The painter only draws when the encoder has room." },
    { id: "name", text: "That's backpressure." }
  ]
}
