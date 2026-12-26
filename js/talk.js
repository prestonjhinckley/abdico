// Optional chat. Runs straight from the phone to Anthropic with your own key; nothing is sent unless you press Send.
export const MODELS = [
  { id: 'claude-haiku-5-5', name: 'Cheapest', note: 'Claude Haiku 5.5, a small fraction of a cent per message' },
  { id: 'claude-opus-5-6', name: 'Most thoughtful', note: 'Claude Opus 5.6, usually a cent or two per message' },
];
const SYSTEM = `You are the companion inside Abdico, a private app one person uses to build steadiness and leave a habit behind. They may tell you what the habit is. If they don't, don't press; call it "the habit".

Write like a calm, perceptive friend texting: two to five short sentences, plain words, no headings or lists. Listen first. Offer one concrete next step when it would help, such as moving rooms, slow breathing, a glass of water or messaging someone. Ask at most one question. Never shame, moralize or lecture, and don't cheerlead. If they have slipped, treat it as information about the hour before, and point them to the next ordinary step.

You are an AI and not a therapist; say so if it matters. Don't diagnose or give medication advice, and don't write sexual content. If they mention wanting to die, self-harm or being in danger, take it seriously, tell them directly that a person should be with them on this now, and give the 988 Suicide & Crisis Lifeline (call or text 988 in the US) or local emergency services.`;

export async function send({ key, model, history, context, onText, signal }) {
  let Anthropic;
  try { Anthropic = (await import('../vendor/anthropic-sdk.mjs')).default; } catch { throw new Error('The chat couldn’t load. Check your connection and try again.'); }
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const params = {
    model, max_tokens: 8000, output_config: { effort: 'low' },
    system: `${SYSTEM}\n\nFrom the app: ${context}`,
    messages: history.map(m => ({ role: m.role, content: m.text })),
  };
  try {
    const stream = model === 'claude-opus-5-6'
      ? client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
      : client.messages.stream(params, { signal });
    stream.on('text', onText);
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw Object.assign(new Error('Claude couldn’t answer that one. Try putting it another way.'), { plain: true });
    return msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
  } catch (e) {
    if (e.plain || signal?.aborted) throw e;
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new Error('That key wasn’t accepted. Check it under You.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Too many messages at once. Wait a minute, then send it again.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('No connection. Your message is still here, so try again when you’re online.');
    if (e instanceof Anthropic.BadRequestError && /credit/i.test(e.message)) throw new Error('Your API account is out of credit. Add some in the Claude Console.');
    throw new Error('Claude had a problem answering. Try again in a moment.');
  }
}
