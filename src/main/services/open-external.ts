import { shell } from "electron";

export async function openSafeExternal(value: unknown) {
  if (typeof value !== "string") return;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return;
  }

  if (url.protocol === "https:" || url.protocol === "http:" || url.protocol === "mailto:") {
    await shell.openExternal(url.href);
  }
}
