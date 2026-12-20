// 按需注册 ECharts 模块，避免把完整图表库打进构建产物；新增图表类型/组件时在这里补充。
import { graphic, init, registerMap, use } from 'echarts/core'
import { BarChart, EffectScatterChart, LineChart, PieChart } from 'echarts/charts'
import { GeoComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([
  BarChart,
  EffectScatterChart,
  LineChart,
  PieChart,
  GeoComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer
])

const echarts = { graphic, init, registerMap }
export default echarts
