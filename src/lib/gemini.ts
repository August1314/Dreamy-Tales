import { GoogleGenAI, Modality, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY as string });

export interface StoryInteraction {
  id: string;
  label: string;
  type: 'animation' | 'sound' | 'fact';
  content: string;
  x: number;
  y: number;
}

export interface StoryPage {
  pageNumber: number;
  text: string;
  imagePrompt: string;
}

export interface GeneratedStory {
  title: string;
  description: string;
  pages: StoryPage[];
}

export const generateStory = async (theme: string, ageRange: string, customElements?: Record<string, string>): Promise<GeneratedStory> => {
  const customContext = customElements ? Object.entries(customElements).map(([k, v]) => `${k} is ${v}`).join(", ") : "";
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Write a children's story (age ${ageRange}) about ${theme}. Keep it engaging, educational, and safe. ${customContext}
      Provide the story in JSON format with a title, a short description, and exactly 5 pages. 
      Each page should have the text and a descriptive prompt for an AI image generator.
      
      CRITICAL: Ensure strict visual consistency across the entire story. Choose a specific art style (e.g., 'warm storybook illustration', 'vintage paper textures', 'Ghibli-inspired watercolors') and maintain consistent character designs (hair color, clothing, key traits) throughout all 5 image prompts. Each prompt should explicitly mention these consistent elements to ensure the AI generator maintains continuity.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            pages: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pageNumber: { type: Type.INTEGER },
                  text: { type: Type.STRING },
                  imagePrompt: { type: Type.STRING }
                },
                required: ["pageNumber", "text", "imagePrompt"]
              }
            }
          },
          required: ["title", "description", "pages"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error: any) {
    if (error?.message?.includes('429') || error?.message?.toLowerCase().includes('quota')) {
      throw new Error("QUOTA_EXCEEDED");
    }
    throw error;
  }
};

export const generateImage = async (prompt: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            text: prompt,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: "4:3"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("Failed to generate image");
  } catch (error: any) {
    if (error?.message?.includes('429') || error?.message?.toLowerCase().includes('quota')) {
      throw new Error("QUOTA_EXCEEDED");
    }
    throw error;
  }
};

export const generateSpeechAsBlob = async (text: string): Promise<{ blob: Blob, mimeType: string }> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: `Read this storybook page with a warm, expressive voice for children: ${text}` }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' }, 
          },
        },
      },
    });

    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    const base64Audio = part?.inlineData?.data;
    let mimeType = part?.inlineData?.mimeType || 'audio/wav';
    
    if (!base64Audio) throw new Error("Failed to generate speech");
    
    const binaryString = atob(base64Audio.replace(/\s/g, ''));
    const dataSize = binaryString.length;
    
    const isAlreadyWav = binaryString.startsWith('RIFF');
    
    if (!isAlreadyWav && (mimeType.includes('pcm') || mimeType.includes('l16'))) {
      const header = new ArrayBuffer(44);
      const view = new DataView(header);
      
      const writeString = (offset: number, string: string) => {
        for (let i = 0; i < string.length; i++) {
          view.setUint8(offset + i, string.charCodeAt(i));
        }
      };

      writeString(0, 'RIFF');
      view.setUint32(4, 36 + dataSize, true);
      writeString(8, 'WAVE');
      writeString(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); // Linear PCM
      view.setUint16(22, 1, true); // Mono
      view.setUint32(24, 24000, true); // Sample Rate
      view.setUint32(28, 48000, true); // Byte Rate
      view.setUint16(32, 2, true); // Block Align
      view.setUint16(34, 16, true); // Bits per sample
      writeString(36, 'data');
      view.setUint32(40, dataSize, true);

      const wavData = new Uint8Array(44 + dataSize);
      wavData.set(new Uint8Array(header), 0);
      for (let i = 0; i < dataSize; i++) {
        wavData[i + 44] = binaryString.charCodeAt(i);
      }
      return { blob: new Blob([wavData], { type: 'audio/wav' }), mimeType: 'audio/wav' };
    }

    const bytes = new Uint8Array(dataSize);
    for (let i = 0; i < dataSize; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: isAlreadyWav ? 'audio/wav' : mimeType }), mimeType: isAlreadyWav ? 'audio/wav' : mimeType };
  } catch (error: any) {
    if (error?.message?.includes('429') || error?.message?.toLowerCase().includes('quota')) {
      throw new Error("QUOTA_EXCEEDED");
    }
    throw error;
  }
};

export const generateSpeech = async (text: string): Promise<string> => {
  const { blob } = await generateSpeechAsBlob(text);
  return URL.createObjectURL(blob);
};
