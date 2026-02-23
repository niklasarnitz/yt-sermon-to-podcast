import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import { z } from "zod";
import type { SermonTimestamps } from "../types.ts";

const SermonTimestampsSchema = z.object({
  startSeconds: z.number(),
  endSeconds: z.number(),
  preacherName: z.string().optional(),
  sermonTitle: z.string().optional(),
});

const PROMPT = `Du bist ein Experte für evangelische Gottesdienste. Analysiere das folgende Transkript eines Gottesdienst-Livestreams.

Finde den Beginn und das Ende der **Predigt** (nicht Lesung, nicht Gebet, nicht Lied; schaue aber, dass, wenn die Predigt mit der Lesung des Predigttextes oder dem Kanzelgruß beginnt, die noch dabei sind).

Die Predigt beginnt typischerweise nach einer Schriftlesung mit Worten wie "Liebe Gemeinde" und endet oft mit "Amen" oder einem Segen vor dem nächsten Lied.

Gib die Timestamps in Sekunden an. Wenn du einen Predigernamen oder ein Predigtthema erkennen kannst, gib diese ebenfalls an.

WICHTIG: Gib eher etwas mehr Kontext am Anfang und Ende (ein paar Sekunden Puffer), damit nichts abgeschnitten wird.

Transkript:
`;

export async function extractSermonTimestamps(
  transcriptText: string,
): Promise<SermonTimestamps> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY nicht gesetzt. Bitte in .env definieren.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          startSeconds: { type: SchemaType.NUMBER },
          endSeconds: { type: SchemaType.NUMBER },
          preacherName: { type: SchemaType.STRING },
          sermonTitle: { type: SchemaType.STRING },
        },
        required: ["startSeconds", "endSeconds"],
      },
    },
  });

  const result = await model.generateContent(PROMPT + transcriptText);
  const text = result.response.text();
  const parsed = JSON.parse(text);

  return SermonTimestampsSchema.parse(parsed);
}
