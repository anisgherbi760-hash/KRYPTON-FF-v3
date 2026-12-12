import { GoogleGenAI } from '@google/genai';

function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export async function aiStylizeAvatar(params: {
  imageBuffer: Buffer;
  mimeType: string;
  style: '3d_cartoon' | 'anime' | 'gaming';
}): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return { ok: false, error: 'GEMINI_API_KEY_UNAVAILABLE' };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  let stylePrompt =
    'Transform this human portrait into a high quality 3D cartoon video game character with Pixar and Overwatch 3D animation style. Crisp features, clean cinematic lighting, vibrant colors matching a tactical gamer aesthetic, retaining the facial identity. Output square aspect ratio image.';
  if (params.style === 'anime') {
    stylePrompt =
      'Transform this human portrait into a Japanese anime esports gamer character with sharp cel-shaded anime art, clean lineart, vivid anime eyes, cyberpunk gaming palette, retaining facial identity. Output square aspect ratio image.';
  } else if (params.style === 'gaming') {
    stylePrompt =
      'Transform this human portrait into a futuristic cyberpunk esports gaming avatar, glowing neon visor/headset accents, sleek carbon fiber armor, dark tactical background, high detail gamer icon. Output square aspect ratio image.';
  }

  try {
    const base64Data = params.imageBuffer.toString('base64');
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: params.mimeType,
            },
          },
          {
            text: stylePrompt,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: '1:1',
        },
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.inlineData?.data) {
        const outMime = part.inlineData.mimeType ?? 'image/png';
        return {
          ok: true,
          dataUrl: `data:${outMime};base64,${part.inlineData.data}`,
        };
      }
    }
    return { ok: false, error: 'NO_IMAGE_RETURNED' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}
