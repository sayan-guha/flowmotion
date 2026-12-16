import { DataDashboardTemplate } from 'flowmotion/themes/charts';

export function DataChartsDemo() {
  return (
    <DataDashboardTemplate
      title="Flowmotion Analytics"
      subtitle="Animated KPIs, Bar, Line & Donut Charts"
      stats={[
        { label: 'Videos Rendered', value: 24800, suffix: '+', sublabel: '+38% MoM' },
        { label: 'Render Speedup', value: 4.2, decimals: 1, suffix: 'x', sublabel: 'Parallel tabs' },
        { label: 'Success Rate', value: 99.8, decimals: 1, suffix: '%', sublabel: 'Deterministic frames' },
      ]}
      bars={[
        { label: 'Stick', value: 68 },
        { label: 'Chat', value: 84 },
        { label: 'Text', value: 92 },
        { label: 'Charts', value: 76 },
      ]}
      barTitle="Theme Usage"
      line={[
        { label: 'W1', value: 22 },
        { label: 'W2', value: 45 },
        { label: 'W3', value: 71 },
        { label: 'W4', value: 95 },
      ]}
      lineTitle="Weekly Renders"
    />
  );
}
