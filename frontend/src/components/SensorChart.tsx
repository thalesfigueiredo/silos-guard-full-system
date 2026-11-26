import { buildTicks } from '../utils/chart';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface ChartPoint {
  ts: number;
  value: number | null;
}

interface BodyProps {
  data: ChartPoint[];
  color: string;
  unit: string;
  fromMs: number;
  toMs: number;
  decimals?: number;
  // Injetados pelo ResponsiveContainer (ou passados direto, em testes).
  width?: number;
  height?: number;
}

function formatTick(ms: number, spanMs: number): string {
  const date = new Date(ms);
  return spanMs > 36 * 3600 * 1000
    ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function ChartBody({ data, color, unit, fromMs, toMs, decimals = 1, width, height }: BodyProps) {
  const span = toMs - fromMs;
  const ticks = buildTicks(fromMs, toMs);

  return (
    <LineChart width={width} height={height} data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
      <CartesianGrid strokeDasharray="3 3" className="chart-grid-lines" />
      <XAxis
        dataKey="ts"
        type="number"
        scale="time"
        domain={[fromMs, toMs]}
        ticks={ticks}
        interval={0}
        tickFormatter={(value) => formatTick(Number(value), span)}
        tick={{ fontSize: 12, fill: 'currentColor' }}
      />
      <YAxis
        width={52}
        domain={['auto', 'auto']}
        tick={{ fontSize: 12, fill: 'currentColor' }}
        tickFormatter={(value) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: decimals })}
      />
      <Tooltip
        labelFormatter={(value) => new Date(Number(value)).toLocaleString('pt-BR')}
        formatter={(value) => [`${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: decimals })} ${unit}`.trim(), '']}
      />
      <Line
        type="monotone"
        dataKey="value"
        stroke={color}
        strokeWidth={2}
        dot={false}
        connectNulls={false}
        isAnimationActive={false}
      />
    </LineChart>
  );
}

interface ChartProps extends Omit<BodyProps, 'width' | 'height'> {
  title: string;
  latest?: string;
  // true até chegar a primeira resposta, para não parecer que não há dados.
  loading?: boolean;
}

export default function SensorChart({ title, latest, loading = false, ...body }: ChartProps) {
  const hasData = body.data.some((point) => point.value !== null);

  return (
    <div className="chart-card">
      <div className="chart-head">
        <h3>{title}</h3>
        {latest && <span className="chart-latest">{latest}</span>}
      </div>

      {loading ? (
        <p className="chart-empty">Carregando…</p>
      ) : hasData ? (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={220}>
            <ChartBody {...body} />
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="chart-empty">Sem dados neste período.</p>
      )}
    </div>
  );
}
