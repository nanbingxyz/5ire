// Built-in providers that changed their name. Saved settings and chats keep the
// old name, so it is mapped to the current one wherever a provider is looked up.
export const RENAMED_PROVIDERS: Record<string, string> = {
  UberLLM: "MartLLM",
};

export function currentProviderName(name: string): string {
  return RENAMED_PROVIDERS[name] || name;
}

// Gives a saved provider its new name. When a provider with the new name is
// already saved, that one wins and the old entry is dropped, so there is only
// ever one saved entry to read and to write.
export function renameSavedProviders<T extends { name: string }>(saved: T[]): T[] {
  const names = new Set(saved.map((p) => p.name));
  return saved
    .filter((p) => !(RENAMED_PROVIDERS[p.name] && names.has(RENAMED_PROVIDERS[p.name])))
    .map((p) => (RENAMED_PROVIDERS[p.name] ? { ...p, name: RENAMED_PROVIDERS[p.name] } : p));
}
