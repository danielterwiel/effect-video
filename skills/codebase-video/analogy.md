# The analogy part

An analogy earns a place only when it is **isomorphic** to the code: its parts, its flows and, above all, its failure modes map one-to-one onto the technical story. An analogy that only sounds nice teaches something false, so most videos have none.

## Test the mapping first

Write a table with one row per element of the technical story, before any script line:

| Code | Analogy | Same failure? |
| --- | --- | --- |
| encoder (slow consumer) | spillway gates (fixed outflow) | yes: outflow caps the rate |
| frames (produced fast) | storm inflow | yes: arrives faster than it leaves |
| unbounded queue in memory | lake level rising | yes: grows until something gives |
| process runs out of memory | water overtops the dam | yes: the container fails, not the producer |
| `await source.add` stops the painter | ? | no: a storm cannot be told to stop raining |

It passes when every row has an analogue and every "Same failure?" is yes, including the fix. One "no" fails it: in the example the dam is a good analogy for buffering and load shedding, and a wrong one for backpressure, because rain ignores the dam. Try another (a kitchen pass where the chef stops plating when the pass is full: passes), or drop the analogy.

Drop it also when the viewer would need the analogy explained.

## Append it

The analogy part comes after the technical part, as its own section of 15–30 s:

1. A bridge line: "If that sounds familiar, it's because a kitchen works the same way."
2. A new world, built the same way, in the same visual grammar. Replay the technical beats in the analogy, in the same order and with the same colors (the failing part red, the fix lime), so the viewer can match them.
3. Close on one line that names both: "The pass is the queue. The chef waiting is backpressure."

Keep the technical part complete without it: a viewer who stops before the analogy has the whole idea.
