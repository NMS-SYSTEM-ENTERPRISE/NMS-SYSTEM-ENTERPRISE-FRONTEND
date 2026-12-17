// Shared ECharts build: register only the chart types and components this app uses, so the
// bundle carries ~350 KB instead of the whole ~1 MB library. Every chart imports echarts from
// here (import * as echarts from '@/lib/echarts') instead of from 'echarts', and keeps using
// echarts.init / echarts.graphic / echarts.getInstanceByDom / echarts.connect as before.
//
// If a new chart type or option block is added and the chart renders blank, register its module
// here: chart types from 'echarts/charts', option blocks (tooltip, grid, visualMap, ...) from
// 'echarts/components'. The inventory below is kept in step with what the code uses.
import * as echarts from 'echarts/core';
import {
  LineChart, BarChart, PieChart, GaugeChart, CustomChart,
  ScatterChart, EffectScatterChart, SankeyChart, HeatmapChart, GraphChart,
} from 'echarts/charts';
import {
  GridComponent, TooltipComponent, LegendComponent, LegendScrollComponent,
  VisualMapComponent, DataZoomComponent, DataZoomInsideComponent, DataZoomSliderComponent,
  GraphicComponent, MarkLineComponent, MarkPointComponent, MarkAreaComponent,
  TitleComponent, AxisPointerComponent, ToolboxComponent, DatasetComponent, TransformComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { LabelLayout, UniversalTransition } from 'echarts/features';

echarts.use([
  LineChart, BarChart, PieChart, GaugeChart, CustomChart,
  ScatterChart, EffectScatterChart, SankeyChart, HeatmapChart, GraphChart,
  GridComponent, TooltipComponent, LegendComponent, LegendScrollComponent,
  VisualMapComponent, DataZoomComponent, DataZoomInsideComponent, DataZoomSliderComponent,
  GraphicComponent, MarkLineComponent, MarkPointComponent, MarkAreaComponent,
  TitleComponent, AxisPointerComponent, ToolboxComponent, DatasetComponent, TransformComponent,
  CanvasRenderer, LabelLayout, UniversalTransition,
]);

export * from 'echarts/core';
export { echarts };
export default echarts;
