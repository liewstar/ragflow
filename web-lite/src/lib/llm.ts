import { LiteLLMModel } from "@/types/domain";

export function buildLlmUuid(model: LiteLLMModel): string {
  return `${model.llm_name}@${model.fid}`;
}

export function getRealModelName(llmName: string): string {
  return llmName.split("__").at(0) ?? llmName;
}

export function modelSupports(model: LiteLLMModel, modelType: string): boolean {
  return model.model_type.split(",").some((item) => item.trim() === modelType);
}
