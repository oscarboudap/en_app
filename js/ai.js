export const DEFAULT_CLAUDE_MODEL = 'claude-haiku-5-5';

/** Send a browser-side request to Anthropic Messages using the user's key. */
export async function anthropicMessages(prompt, options = {}) {
  const {
    apiKey,
    model = DEFAULT_CLAUDE_MODEL,
    timeoutMs = 30000,
    maxTokens = 1200
  } = options;
  if (!apiKey) throw new Error('Introduce o guarda una clave de Anthropic.');
  if (!navigator.onLine) throw new Error('Sin conexión: la API de Anthropic requiere internet.');
  if (typeof AbortController === 'undefined') throw new Error('Este navegador no permite limitar el tiempo de la solicitud.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] }),
        signal: controller.signal
      });
    } catch (error) {
      if (controller.signal.aborted || error.name === 'AbortError') {
        throw new Error('La solicitud a Anthropic superó el tiempo límite.');
      }
      throw new Error('No se pudo conectar con Anthropic: ' + error.message);
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      throw new Error('Anthropic devolvió una respuesta que no es JSON válido.');
    }
    if (!response.ok) {
      const detail = payload && payload.error && payload.error.message;
      throw new Error('Error de Anthropic (' + response.status + '): ' + (detail || 'solicitud rechazada'));
    }
    if (!payload || !Array.isArray(payload.content)) {
      throw new Error('Anthropic devolvió una respuesta con un formato inesperado.');
    }
    const text = payload.content
      .filter(block => block && block.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join('');
    if (!text.trim()) throw new Error('Anthropic no devolvió texto en la respuesta.');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}
