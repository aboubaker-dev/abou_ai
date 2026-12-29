import { TOPICS } from '../../data/topics';
import type { TopicId } from '../../types';
import { META_MARK } from './prompt';
import type { Provider } from './types';

/** Deterministic demo provider: same question + options always gives the same text. */
const SAMPLES: Record<TopicId, string> = {
  study: `### Example: a Flask route that accepts a form

A **405 Method Not Allowed** usually means the form sends \`POST\` but the route only allows \`GET\`.

1. Add \`methods\` to the route.
2. Read the data only on \`POST\`.
3. Redirect afterwards so a refresh does not resend.

\`\`\`python
from flask import Flask, request, redirect, url_for, render_template

app = Flask(__name__)

@app.route("/products/add", methods=["GET", "POST"])
def add_product():
    if request.method == "POST":
        name = request.form["name"].strip()
        # save the product here
        return redirect(url_for("add_product"))
    return render_template("add.html")
\`\`\`

> [!TIP]
> Run \`flask routes\` to see which methods each URL accepts.`,
  travel: `### Example: a relaxed 3-day outline

| Day | Area | Idea | Getting around |
|---|---|---|---|
| 1 | Seafront | Promenade walk, sunset viewpoint | On foot, short taxi |
| 2 | Old market | Souk in the morning, local lunch | Shared taxi |
| 3 | Nature | Half-day trip outside town | Bus or driver |

**Budget tip:** decide the nightly room price first; the rest is easier to plan.

> [!WARNING]
> Check current prices and timetables with official sources.`,
  career: `### Example: a stronger CV bullet

| Weak | Stronger |
|---|---|
| Worked on a web app | Built a [framework] app that lets [who] do [what] |

For interview answers, use **STAR**:

- **Situation**: one sentence of context
- **Task**: what you had to solve
- **Action**: what *you* did
- **Result**: what changed, with a number only if it is true

> [!TIP]
> Practise aloud and keep each answer under two minutes.`,
  finance: `### Example: position sizing (made-up numbers)

Account **10,000**, risk per trade **1%**, entry **50**, stop **48**.

\`\`\`text
risk amount    = 10,000 × 1% = 100
risk per unit  = 50 − 48     = 2
position size  = 100 ÷ 2     = 50 units
\`\`\`

> [!WARNING]
> A stop-loss does not guarantee the exit price; gaps can make the loss larger. This is education, not financial advice.`,
  custom: `### Example plan

1. **Define the goal** in one sentence.
2. **List what you know** and what is missing.
3. **Take one small step** and check the result.

> [!NOTE]
> Your role, tone and audience settings are sent to the model once you connect a real provider.`,
};

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const stop = () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); };
    const t = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });

export const mockProvider: Provider = async function* (req) {
  const last = [...req.turns].reverse().find((t) => t.role === 'user');
  const question = (last?.text ?? '').trim();
  await wait(450, req.signal);
  if (question.toLowerCase().startsWith('/error')) throw new Error('Simulated network error (demo). Press Retry, or edit the message.');

  const files = last?.attachments?.map((a) => a.name) ?? [];
  const quoted = question.replace(/[\n`*_<>\[\]#|]+/g, ' ').slice(0, 90) || 'your attachment';
  let body = `**Demo mode** — this is a scripted sample, not a real answer to “${quoted}”. Add an API key in Settings for real answers.\n\n${SAMPLES[req.topic]}`;
  if (req.modifier === 'shorter') body = `**Demo, shorter:** ${TOPICS[req.topic].tagline}\n\nStart with one small, concrete example and check the result.`;
  if (req.modifier === 'eli5') body = '**Demo, explained simply:** think of it like a recipe. You follow one step, taste, then do the next step. If something tastes wrong, you know which step caused it.';
  if (req.length === 'concise' && !req.modifier) body = body.split('\n\n').slice(0, 3).join('\n\n');
  if (req.length === 'deep' && !req.modifier) body += '\n\n#### Going further\n\nIn a real deep dive you would get edge cases, trade-offs and a way to verify each claim.';
  if (files.length) body += `\n\nAttached: ${files.join(', ')} (demo mode does not read files).`;

  const meta = {
    sources: [],
    assumptions: ['Demo mode: the text is pre-written and chosen by topic.'],
    confidence: 'low',
    confidenceNote: 'No AI model was called.',
    followups: TOPICS[req.topic].starters.filter((s) => s !== question).slice(0, 3),
  };
  const full = `${body}\n\n${META_MARK}${JSON.stringify(meta)}`;
  for (const piece of full.match(/\S{1,8}\s*|\s+/g) ?? []) {
    await wait(14, req.signal);
    yield piece;
  }
};
