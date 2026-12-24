import type { CSSProperties } from 'react';
import Plotly from 'plotly.js-dist-min';
import createPlotlyComponent from 'react-plotly.js/factory';
import type { Data, Layout, Config } from 'plotly.js';

const Plot = createPlotlyComponent(Plotly);

interface PlotlyChartProps {
  data: Data[];
  layout?: Partial<Layout>;
  config?: Partial<Config>;
  className?: string;
  style?: CSSProperties;
}

export function PlotlyChart({ data, layout, config, className, style }: PlotlyChartProps) {
  const defaultLayout: Partial<Layout> = {
    autosize: true,
    paper_bgcolor: 'transparent',
    plot_bgcolor: 'transparent',
    font: {
      family: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
      color: '#475569',
      size: 11,
    },
    hoverlabel: {
      bgcolor: '#0E1F2F',
      bordercolor: '#0E1F2F',
      font: {
        family: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, sans-serif',
        color: '#FFFFFF',
        size: 11.5,
      },
      align: 'left',
    },
    margin: { t: 18, r: 16, b: 36, l: 48 },
    ...layout,
  };

  const defaultConfig: Partial<Config> = {
    responsive: true,
    displaylogo: false,
    modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
    ...config,
  };

  return (
    <div className={className} style={{ width: '100%', height: '100%', ...style }}>
      <Plot
        data={data}
        layout={defaultLayout}
        config={defaultConfig}
        useResizeHandler
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}
