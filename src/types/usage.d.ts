export interface IUsage {
  id: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  inputPrice: number | null;
  outputPrice: number | null;
  createdAt: number;
}

export interface IUsageStatistics {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  inputCost: number;
  outputCost: number;
  unpricedInputTokens: number;
  unpricedOutputTokens: number;
}
