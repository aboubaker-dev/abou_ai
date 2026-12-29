/** Spots a request for a picture and fetches it from the server. */
const VERB = '(?:create|generate|make|draw|imagine|g[eé]n[eè]re|cr[eé]e|dessine|fais|sawb|sawab|saweb|sayb|rsem|rsm|dir|dirli|صاوب|صايب|ارسم|رسم|دير|ديرلي|انشئ|أنشئ|ولد|ولّد)';
const NOUN = '(?:images?|pics?|img|wallpaper|pictures?|photos?|drawing|dessin|tsw[ie]ra|taswira|tsawer|tsawr|صورة|صوره|تصويرة|تصويره|رسمة|رسمه)';
const LEAD = '(?:(?:please|pls|plz|can you|could you|svp|stp|3afak|afak|عفاك|bghit(?:ek)?|بغيتك)\\s+)*';
const WANT = new RegExp(`^\\s*${LEAD}(?:t)?${VERB}(?:\\s+[^\\s]+){0,3}?\\s+(?:l[ie]?\\s*)?${NOUN}(?=$|[\\s:,.!?])`, 'iu');

// "Draw me a cat" asks for a picture without naming one.
const DRAW = new RegExp(`^\\s*${LEAD}(?:draw me|dessine[- ]moi|rsem li[ya]+|rsm li[ya]+|ارسم ليا?|رسم ليا)\\s+\\S`, 'iu');

export const isImageRequest = (text: string) => text.length <= 2000 && (WANT.test(text) || DRAW.test(text));

export async function* createImage(prompt: string, signal: AbortSignal): AsyncGenerator<string, void, void> {
  const res = await fetch('/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }), signal });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.url) throw new Error(data?.error?.message ?? 'The picture could not be made. Is the server up to date?');
  yield `![${prompt.replace(/[\[\]\n]+/g, ' ').slice(0, 120)}](${data.url})`;
}

export const IMAGE_MARK = '<<<IMAGE>>>';

/** The model decides when a message asks for a picture: it then answers with the marker and a description. */
export async function* orImage(stream: AsyncIterable<string>, signal: AbortSignal): AsyncGenerator<string, void, void> {
  let held = '';
  let plain = false;
  for await (const piece of stream) {
    if (plain) { yield piece; continue; }
    held += piece;
    const start = held.trimStart();
    // Hold back only while the answer could still be the marker.
    if (!start.startsWith(IMAGE_MARK) && !IMAGE_MARK.startsWith(start)) { plain = true; yield held; }
  }
  if (plain) return;
  const start = held.trimStart();
  if (!start.startsWith(IMAGE_MARK)) { if (held) yield held; return; }
  const prompt = start.slice(IMAGE_MARK.length).split('<<<META')[0].trim();
  if (!prompt) throw new Error('The picture was not described. Press Regenerate.');
  yield* createImage(prompt.slice(0, 2000), signal);
}
