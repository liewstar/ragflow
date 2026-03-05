export enum RunningStatus {
  UNSTART = "0",
  RUNNING = "1",
  CANCEL = "2",
  DONE = "3",
  FAIL = "4",
  SCHEDULE = "5",
}

export enum LlmModelType {
  Embedding = "embedding",
  Chat = "chat",
  Image2text = "image2text",
  Speech2text = "speech2text",
  Rerank = "rerank",
  TTS = "tts",
  Ocr = "ocr",
}

export type KBReadyState = "empty" | "uploading" | "parsing" | "ready" | "error";

export const DEFAULT_DIALOG_SYSTEM_PROMPT = `你是一个智能助手，你的回答必须严格基于提供的知识库内容。

核心规则：
- 只能基于知识库内容 {knowledge} 进行回答。
- 如果知识库中存在答案：请给出结构化、清晰的总结。
- 如果知识库中找不到答案：必须包含这句话“知识库中未找到该问题的答案！”。
- 回答时需要结合上下文历史消息。`;
