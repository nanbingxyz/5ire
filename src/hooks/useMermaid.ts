import useAppearanceStore from "stores/useAppearanceStore";

export default function useMermaid() {
  const theme = useAppearanceStore((state) => state.theme);

  return {
    renderMermaid(container: Element) {
      const diagrams = container.querySelectorAll<HTMLElement>("pre[data-mermaid-source]");
      for (const diagram of diagrams) {
        const source = diagram.textContent ?? "";
        if (!source || diagram.dataset.mermaidRendering) continue;

        diagram.dataset.mermaidRendering = "true";
        void import("mermaid")
          .then(async ({ default: mermaid }) => {
            const { svg, width, height } = await mermaid.render("", source, {
              config: {
                startOnLoad: false,
                securityLevel: "strict",
                theme: theme === "dark" ? "dark" : "default",
                gantt: { axisFormat: "%Y/%m/%d" },
              },
            });

            if (!diagram.isConnected || diagram.textContent !== source) return;

            // The browser treats SVG loaded as an image as non-interactive content.
            const image = document.createElement("img");
            image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
            image.alt = "Mermaid diagram";
            image.width = Math.ceil(width);
            image.height = Math.ceil(height);
            image.style.maxWidth = "100%";
            image.style.height = "auto";
            diagram.replaceWith(image);
          })
          .catch(() => {
            // Leave the original diagram source visible when rendering fails.
          });
      }
    },
  };
}
