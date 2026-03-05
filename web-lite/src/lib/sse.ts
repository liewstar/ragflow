import { EventSourceParserStream } from "eventsource-parser/stream";

export interface SsePacket<T = unknown> {
  code: number;
  message: string;
  data: T;
}

export async function readSseStream<T>(
  response: Response,
  onPacket: (packet: SsePacket<T>) => void,
): Promise<void> {
  const reader = response.body
    ?.pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
    .getReader();

  if (!reader) {
    return;
  }

  while (true) {
    let chunk: ReadableStreamReadResult<{ event?: string; data?: string }>;
    try {
      chunk = await reader.read();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      throw error;
    }

    if (chunk.done) {
      break;
    }

    if (!chunk.value?.data) {
      continue;
    }

    let parsed: SsePacket<T>;
    try {
      parsed = JSON.parse(chunk.value.data) as SsePacket<T>;
    } catch {
      // Ignore non-JSON packet fragments.
      continue;
    }

    onPacket(parsed);
  }
}
