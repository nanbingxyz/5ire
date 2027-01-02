import { Bridge } from "@/main/internal/bridge";
import { Container } from "@/main/internal/container";
import { LongMemory } from "@/main/services/longmemory";
import type { LongMemoryIngest, LongMemoryRecallInput } from "@/providers/LongMemory";

export class LongMemoryBridge extends Bridge.define("longmemory", () => {
  const service = Container.inject(LongMemory);

  return {
    ingest: async (entry: LongMemoryIngest) => {
      return service.ingest(entry);
    },
    recall: async (input: LongMemoryRecallInput) => {
      return service.recall(input);
    },
  };
}) {}
