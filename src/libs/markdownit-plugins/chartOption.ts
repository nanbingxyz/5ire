import JSON5 from "json5";

function restrictChartOption(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(restrictChartOption);
    return;
  }

  if (!value || typeof value !== "object") return;
  const option = value as Record<string, unknown>;

  // ECharts' Data View renders HTML, including text from its options.
  for (const key of ["dataView", "__proto__", "constructor", "prototype"]) {
    delete option[key];
  }
  for (const key of ["link", "sublink"]) {
    if (typeof option[key] !== "string") continue;
    try {
      const url = new URL(option[key]);
      if (url.protocol === "http:" || url.protocol === "https:") continue;
    } catch {
      // Drop malformed and relative URLs.
    }
    delete option[key];
  }

  for (const nested of Object.values(option)) {
    restrictChartOption(nested);
  }

  if (Object.prototype.hasOwnProperty.call(option, "tooltip")) {
    const tooltips = Array.isArray(option.tooltip) ? option.tooltip : [option.tooltip];
    for (const tooltip of tooltips) {
      if (tooltip && typeof tooltip === "object") {
        tooltip.renderMode = "richText";
      }
    }
  }
}

export function parseChartOption(source: string) {
  const option: unknown = JSON5.parse(source);
  if (!option || Array.isArray(option) || typeof option !== "object") {
    throw new Error("Invalid ECharts option format");
  }

  restrictChartOption(option);
  return option as Record<string, unknown>;
}
