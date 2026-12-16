import type {
  AiModelOption,
  AiProviderCallInput,
  AiProviderCallResult,
  AiProviderId,
  ProviderStatus,
} from './types.js';

interface ProviderMeta {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  envVar: string;
  defaultBaseUrl?: string;
}

export const AI_PROVIDER_META: Record<AiProviderId, ProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    envVar: 'GEMINI_API_KEY',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI / Compatible',
    defaultModel: 'gpt-4o-mini',
    envVar: 'OPENAI_API_KEY',
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic Claude',
    defaultModel: 'claude-3-5-sonnet-latest',
    envVar: 'ANTHROPIC_API_KEY',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local)',
    defaultModel: 'qwen2.5-coder:7b',
    envVar: 'OLLAMA_BASE_URL',
    defaultBaseUrl: 'http://127.0.0.1:11434',
  },
};

export function getProviderStatuses(
  env: Record<string, string | undefined> = process.env,
): { providers: ProviderStatus[]; defaultProvider: AiProviderId } {
  const providers: ProviderStatus[] = [
    {
      ...AI_PROVIDER_META.gemini,
      configured: Boolean(env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim()),
    },
    {
      ...AI_PROVIDER_META.openai,
      configured: Boolean(env.OPENAI_API_KEY?.trim()),
    },
    {
      ...AI_PROVIDER_META.anthropic,
      configured: Boolean(env.ANTHROPIC_API_KEY?.trim()),
    },
    {
      ...AI_PROVIDER_META.ollama,
      configured: true,
    },
  ];

  const firstKeyed = providers.find((p) => p.id !== 'ollama' && p.configured);
  const defaultProvider: AiProviderId = firstKeyed ? firstKeyed.id : 'gemini';

  return { providers, defaultProvider };
}

async function readErrorText(res: Response): Promise<string> {
  try {
    const txt = await res.text();
    return txt.slice(0, 600);
  } catch {
    return `${res.status} ${res.statusText}`;
  }
}

async function callGemini({
  model,
  apiKey,
  temperature,
  systemPrompt,
  messages,
}: {
  model: string;
  apiKey: string;
  temperature?: number | null;
  systemPrompt: string;
  messages: AiProviderCallInput['messages'];
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const contents = messages.map((m) => {
    const parts: Array<Record<string, unknown>> = [{ text: m.content }];
    for (const img of m.images ?? []) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.dataBase64,
        },
      });
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const generationConfig: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (typeof temperature === 'number' && Number.isFinite(temperature)) {
    generationConfig.temperature = temperature;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig,
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API error (${res.status}): ${await readErrorText(res)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}

async function callOpenAi({
  model,
  apiKey,
  baseUrl,
  temperature,
  systemPrompt,
  messages,
}: {
  model: string;
  apiKey: string;
  baseUrl: string;
  temperature?: number | null;
  systemPrompt: string;
  messages: AiProviderCallInput['messages'];
}): Promise<string> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => {
        if (!m.images || m.images.length === 0) {
          return { role: m.role, content: m.content };
        }
        return {
          role: m.role,
          content: [
            { type: 'text', text: m.content },
            ...m.images.map((img) => ({
              type: 'image_url',
              image_url: {
                url: `data:${img.mimeType};base64,${img.dataBase64}`,
              },
            })),
          ],
        };
      }),
    ],
  };
  if (typeof temperature === 'number' && Number.isFinite(temperature)) {
    payload.temperature = temperature;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API error (${res.status}): ${await readErrorText(res)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) {
    throw new Error('OpenAI returned an empty response.');
  }
  return text;
}

async function callAnthropic({
  model,
  apiKey,
  temperature,
  systemPrompt,
  messages,
}: {
  model: string;
  apiKey: string;
  temperature?: number | null;
  systemPrompt: string;
  messages: AiProviderCallInput['messages'];
}): Promise<string> {
  const payload: Record<string, unknown> = {
    model,
    max_tokens: 4096,
    system: systemPrompt,
    messages: messages.map((m) => {
      if (!m.images || m.images.length === 0) {
        return { role: m.role, content: m.content };
      }
      return {
        role: m.role,
        content: [
          ...m.images.map((img) => ({
            type: 'image',
            source: {
              type: 'base64',
              media_type: img.mimeType,
              data: img.dataBase64,
            },
          })),
          { type: 'text', text: m.content },
        ],
      };
    }),
  };
  if (typeof temperature === 'number' && Number.isFinite(temperature)) {
    payload.temperature = temperature;
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Anthropic API error (${res.status}): ${await readErrorText(res)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = data.content?.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('') ?? '';
  if (!text) {
    throw new Error('Anthropic returned an empty response.');
  }
  return text;
}

async function callOllama({
  model,
  baseUrl,
  temperature,
  systemPrompt,
  messages,
}: {
  model: string;
  baseUrl: string;
  temperature?: number | null;
  systemPrompt: string;
  messages: AiProviderCallInput['messages'];
}): Promise<string> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/api/chat`;
  const payload: Record<string, unknown> = {
    model,
    stream: false,
    format: 'json',
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => {
        if (!m.images || m.images.length === 0) {
          return { role: m.role, content: m.content };
        }
        return {
          role: m.role,
          content: m.content,
          images: m.images.map((img) => img.dataBase64),
        };
      }),
    ],
  };
  if (typeof temperature === 'number' && Number.isFinite(temperature)) {
    payload.options = { temperature };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Ollama API error (${res.status}): ${await readErrorText(res)}`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  const text = data.message?.content ?? '';
  if (!text) {
    throw new Error('Ollama returned an empty response.');
  }
  return text;
}

/**
 * Calls the selected AI provider using native `fetch` with env-var or user-supplied credentials.
 */
export async function callAiProvider({
  provider,
  model: explicitModel,
  apiKey: explicitApiKey,
  baseUrl: explicitBaseUrl,
  temperature,
  systemPrompt,
  messages,
  env = process.env,
}: AiProviderCallInput): Promise<AiProviderCallResult> {
  const meta = AI_PROVIDER_META[provider];
  if (!meta) {
    throw new Error(`Unsupported AI provider "${String(provider)}".`);
  }

  const model = explicitModel?.trim() || meta.defaultModel;

  if (provider === 'gemini') {
    const apiKey = explicitApiKey?.trim() || env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Missing Gemini API key. Add it in Studio AI Settings or set GEMINI_API_KEY in your environment.',
      );
    }
    const text = await callGemini({ model, apiKey, temperature, systemPrompt, messages });
    return { text, provider, model };
  }

  if (provider === 'openai') {
    const apiKey = explicitApiKey?.trim() || env.OPENAI_API_KEY?.trim();
    const baseUrl = explicitBaseUrl?.trim() || env.OPENAI_BASE_URL?.trim() || meta.defaultBaseUrl!;
    if (!apiKey) {
      throw new Error(
        'Missing OpenAI API key. Add it in Studio AI Settings or set OPENAI_API_KEY in your environment.',
      );
    }
    const text = await callOpenAi({ model, apiKey, baseUrl, temperature, systemPrompt, messages });
    return { text, provider, model };
  }

  if (provider === 'anthropic') {
    const apiKey = explicitApiKey?.trim() || env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        'Missing Anthropic API key. Add it in Studio AI Settings or set ANTHROPIC_API_KEY in your environment.',
      );
    }
    const text = await callAnthropic({ model, apiKey, temperature, systemPrompt, messages });
    return { text, provider, model };
  }

  const baseUrl = explicitBaseUrl?.trim() || env.OLLAMA_BASE_URL?.trim() || meta.defaultBaseUrl!;
  const text = await callOllama({ model, baseUrl, temperature, systemPrompt, messages });
  return { text, provider, model };
}

const OPENAI_NON_CHAT_RE =
  /(embedding|whisper|tts|dall-e|moderation|realtime|transcribe|sora|babbage|davinci|audio)/i;

/**
 * Fetches available models for a given provider using the supplied or env credentials.
 */
export async function listAiModels({
  provider,
  apiKey: explicitApiKey,
  baseUrl: explicitBaseUrl,
  env = process.env,
}: {
  provider: AiProviderId;
  apiKey?: string;
  baseUrl?: string;
  env?: Record<string, string | undefined>;
}): Promise<AiModelOption[]> {
  const meta = AI_PROVIDER_META[provider];
  if (!meta) {
    throw new Error(`Unsupported AI provider "${String(provider)}".`);
  }

  if (provider === 'gemini') {
    const apiKey = explicitApiKey?.trim() || env.GEMINI_API_KEY?.trim() || env.GOOGLE_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('Missing Gemini API key.');
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
    );
    if (!res.ok) {
      throw new Error(`Gemini models API error (${res.status}): ${await readErrorText(res)}`);
    }
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const models = (data.models ?? [])
      .filter(
        (m) =>
          m.name &&
          (!m.supportedGenerationMethods ||
            m.supportedGenerationMethods.includes('generateContent')),
      )
      .map((m) => {
        const id = m.name!.replace(/^models\//, '');
        return {
          id,
          label: m.displayName?.trim() || id,
        };
      });
    return models.sort((a, b) => a.id.localeCompare(b.id));
  }

  if (provider === 'openai') {
    const apiKey = explicitApiKey?.trim() || env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('Missing OpenAI API key.');
    }
    const baseUrl = explicitBaseUrl?.trim() || env.OPENAI_BASE_URL?.trim() || meta.defaultBaseUrl!;
    const endpoint = `${baseUrl.replace(/\/+$/, '')}/models`;
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`OpenAI models API error (${res.status}): ${await readErrorText(res)}`);
    }
    const data = (await res.json()) as {
      data?: Array<{ id?: string; created?: number }>;
    };
    const isOfficialOpenAi = /^https:\/\/api\.openai\.com\b/i.test(baseUrl);
    const items = (data.data ?? [])
      .filter((m) => m.id && (!isOfficialOpenAi || !OPENAI_NON_CHAT_RE.test(m.id)))
      .sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id!.localeCompare(b.id!))
      .map((m) => ({ id: m.id!, label: m.id! }));
    return items;
  }

  if (provider === 'anthropic') {
    const apiKey = explicitApiKey?.trim() || env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('Missing Anthropic API key.');
    }
    const res = await fetch('https://api.anthropic.com/v1/models', {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
    });
    if (!res.ok) {
      throw new Error(`Anthropic models API error (${res.status}): ${await readErrorText(res)}`);
    }
    const data = (await res.json()) as {
      data?: Array<{ id?: string; display_name?: string }>;
    };
    return (data.data ?? [])
      .filter((m) => m.id)
      .map((m) => ({
        id: m.id!,
        label: m.display_name?.trim() || m.id!,
      }));
  }

  const baseUrl = explicitBaseUrl?.trim() || env.OLLAMA_BASE_URL?.trim() || meta.defaultBaseUrl!;
  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/tags`);
  if (!res.ok) {
    throw new Error(`Ollama tags API error (${res.status}): ${await readErrorText(res)}`);
  }
  const data = (await res.json()) as { models?: Array<{ name?: string }> };
  return (data.models ?? [])
    .filter((m) => m.name)
    .map((m) => ({ id: m.name!, label: m.name! }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
