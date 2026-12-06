# Color Wars Cast: economics

## 1. What one viewer costs

Where the numbers come from: Langfuse project `color-wars-cast`, broadcast traces `a5887d163ac5c62280aa497dfbf7f…` (Charon) and `177d77a955ec287823c96772af15…` (Puck).
Game: `r01-s04` (red `Bot 6` vs blue `Bot 2`). Voice: `Charon`. Persona: `Vasu`.

| Number                                 | Value   | Where I found it                                                                     |
| -------------------------------------- | ------- | ------------------------------------------------------------------------------------ |
| Lines in the broadcast                 | 19      | Langfuse: generations in the trace                                                   |
| Cost per line (average)                | $0.0096 | Langfuse: trace cost $0.182 / 19 lines                                               |
| Cost per game (one 2-minute broadcast) | $0.182  | Langfuse: the trace's total cost                                                     |
| Latency (update to first audio, avg)   | 756 ms  | The `[ai_calls]` log, average of the 19 lines (Langfuse shows the same, e.g. 612 ms) |
| Audio seconds per game                 | 147 s   | Langfuse usage breakdown: 3,670 output audio tokens / 25 tokens per second           |
| Cost per viewer-hour                   | $4.46   | $0.182 per game x (3,600 s / 147 s) = $0.182 x 24.5 games                            |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
Audio in costs the most: 37,216 tokens, $0.112, 61% of the game. The model hears its own past audio again on every line, so each line costs more than the one before (about $0.009 early, $0.015 late). Audio out is next at 24% ($0.044), then text in at 11% ($0.019) and thinking at 4% ($0.007).

## 2. Two voices or two personas

I compared: two voices, Charon and Puck, with the same persona (Vasu), on the same game (`r01-s04`).

|                           | Option A: Charon                                       | Option B: Puck            |
| ------------------------- | ------------------------------------------------------ | ------------------------- |
| Cost per game             | $0.182                                                 | $0.184                    |
| Cost per line             | $0.0096                                                | $0.0097                   |
| Audio seconds per game    | 147 s                                                  | 149 s                     |
| Latency (average)         | 756 ms                                                 | 736 ms                    |
| Which sounded better, why | Slightly better: it sounded like how I am in real life | Slightly less than Charon |

Which is cheaper? Which is better? Is the better one worth its cost?
Charon was $0.002 cheaper, about 1%, so the two voices cost the same. Puck was 20 ms faster to the first sound, a gap too small to matter. I picked Charon because it sounded more like me, and it costs no more, so it is worth it.

## 3. My price

Model (pick one): per viewer, paid per game.

|                                       | Value          |
| ------------------------------------- | -------------- |
| Price                                 | $0.99 per game |
| Cost to serve that unit               | $0.182         |
| Gross margin = (price - cost) / price | 81.6%          |

How I worked out the cost of one unit:
One unit is one game watched to the end by one viewer. My Langfuse trace for game `r01-s04` cost $0.182, so the cost to serve is $0.182. Margin = ($0.99 - $0.182) / $0.99 = $0.808 / $0.99 = 81.6%.

Why a customer would pay this price:
A silent replay of a game is hard to follow. For $0.99, Vasu tells the viewer what matters as it happens, so they do not have to study the board. It is less than a dollar, and they pay only for the games they watch.

How I present the price: pay per game, with the price shown next to each game. The sentences a viewer sees on the pricing page:
"Pay only for the games you watch. Each game, called live by Vasu, is $0.99."

## 4. One residual risk

Heavy viewers cost more. The cost of a line grows through the game (about $0.009 early, $0.015 late), because the model hears its own past audio again. A longer game or a chattier persona costs more than the $0.182 I measured, and I measured only one game. A game would have to cost 5.4 times more, about $0.99, before I lose money on it. To be safe, I would measure more games, including the longest ones, and raise the price if the average cost goes up.
