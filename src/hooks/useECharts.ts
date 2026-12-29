// @ts-expect-error
import * as echarts from "echarts";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import useAppearanceStore from "stores/useAppearanceStore";
import { parseChartOption } from "../libs/markdownit-plugins/chartOption";

export default function useECharts() {
  const { t } = useTranslation();
  const theme = useAppearanceStore((state) => state.theme);
  const charts = useRef(new Map<HTMLDivElement, () => void>());

  const disposeECharts = () => {
    for (const cleanup of charts.current.values()) {
      cleanup();
    }
    charts.current.clear();
  };

  const initECharts = (container: Element) => {
    if (!(container instanceof HTMLDivElement) || charts.current.has(container)) return;
    const encodedConfig = container.getAttribute("data-echarts-config");
    if (!encodedConfig) return;
    try {
      const config = decodeURIComponent(encodedConfig);
      const option = parseChartOption(config);
      const chart = echarts.init(container, theme);
      chart.setOption(option);
      const resizeHandler = () => chart.resize();
      window.addEventListener("resize", resizeHandler);
      charts.current.set(container, () => {
        window.removeEventListener("resize", resizeHandler);
        chart.dispose();
      });
    } catch {
      echarts.getInstanceByDom(container)?.dispose();
      const errorMessage = document.createElement("div");
      errorMessage.className = "text-gray-400";
      errorMessage.textContent = t("Message.Error.EChartsRenderFailed");
      container.replaceChildren(errorMessage);
    }
  };

  return {
    disposeECharts,
    initECharts,
  };
}
