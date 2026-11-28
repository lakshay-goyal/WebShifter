/** Dependency-free, accessible inline SVG charts: role="img" with <title>/<desc>, plus a data table in <details>. */
import { useId } from "react";

export type ChartSeries = { label: string; values: number[]; color: string };
const WIDTH = 720;
const HEIGHT = 200;
const PAD = { top: 12, right: 12, bottom: 28, left: 44 };

const shortDay = (day: string) => day.slice(5);
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2));

function niceMax(max: number) {
  if (max <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(max));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * exp >= max) return step * exp;
  return 10 * exp;
}

function ChartData({ title, days, series }: { title: string; days: string[]; series: ChartSeries[] }) {
  return (
    <details>
      <summary className="ag-hint">Show data for {title}</summary>
      <div className="ag-scroll">
        <table className="ag-table">
          <caption className="ag-hint">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              {series.map((s) => (
                <th scope="col" className="ag-num" key={s.label}>
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day, i) => (
              <tr key={day}>
                <th scope="row">{day}</th>
                {series.map((s) => (
                  <td className="ag-num" key={s.label}>
                    {fmt(s.values[i] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Axes({ max, days }: { max: number; days: string[] }) {
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const innerW = WIDTH - PAD.left - PAD.right;
  const every = Math.max(1, Math.ceil(days.length / 8));
  return (
    <g aria-hidden="true">
      {[0, 0.5, 1].map((f) => {
        const y = PAD.top + innerH * (1 - f);
        return (
          <g key={f}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y} y2={y} stroke="#e3e5e7" />
            <text x={PAD.left - 6} y={y + 3} textAnchor="end">
              {fmt(max * f)}
            </text>
          </g>
        );
      })}
      {days.map((day, i) =>
        i % every === 0 || i === days.length - 1 ? (
          <text key={day} x={PAD.left + (innerW * (i + 0.5)) / days.length} y={HEIGHT - 8} textAnchor="middle">
            {shortDay(day)}
          </text>
        ) : null,
      )}
    </g>
  );
}

function summary(series: ChartSeries[], days: string[]) {
  const total = (s: ChartSeries) => s.values.reduce((a, b) => a + b, 0);
  return `${days[0]} to ${days[days.length - 1]}: ${series.map((s) => `${s.label} total ${fmt(total(s))}`).join("; ")}.`;
}

function Legend({ series }: { series: ChartSeries[] }) {
  if (series.length < 2) return null;
  return (
    <p className="ag-hint" aria-hidden="true">
      {series.map((s) => (
        <span key={s.label} style={{ marginRight: 12 }}>
          <span style={{ display: "inline-block", width: 10, height: 10, background: s.color, marginRight: 4 }} />
          {s.label}
        </span>
      ))}
    </p>
  );
}

export function BarChart({ title, days, series }: { title: string; days: string[]; series: ChartSeries[] }) {
  const id = useId();
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = (WIDTH - PAD.left - PAD.right) / Math.max(1, days.length);
  const barW = Math.max(1, (slot * 0.8) / Math.max(1, series.length));
  return (
    <figure style={{ margin: 0 }}>
      <svg className="ag-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-labelledby={`${id}-t ${id}-d`}>
        <title id={`${id}-t`}>{title}</title>
        <desc id={`${id}-d`}>{summary(series, days)}</desc>
        <Axes max={max} days={days} />
        {series.map((s, si) =>
          s.values.map((value, i) => {
            const h = (innerH * value) / max;
            return (
              <rect
                key={`${s.label}-${i}`}
                x={PAD.left + slot * i + slot * 0.1 + barW * si}
                y={PAD.top + innerH - h}
                width={barW}
                height={h}
                fill={s.color}
              />
            );
          }),
        )}
      </svg>
      <Legend series={series} />
      <ChartData title={title} days={days} series={series} />
    </figure>
  );
}

export function LineChart({ title, days, series }: { title: string; days: string[]; series: ChartSeries[] }) {
  const id = useId();
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = (WIDTH - PAD.left - PAD.right) / Math.max(1, days.length);
  const point = (value: number, i: number) =>
    `${(PAD.left + slot * (i + 0.5)).toFixed(1)},${(PAD.top + innerH - (innerH * value) / max).toFixed(1)}`;
  return (
    <figure style={{ margin: 0 }}>
      <svg className="ag-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-labelledby={`${id}-t ${id}-d`}>
        <title id={`${id}-t`}>{title}</title>
        <desc id={`${id}-d`}>{summary(series, days)}</desc>
        <Axes max={max} days={days} />
        {series.map((s) => (
          <polyline
            key={s.label}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            points={s.values.map(point).join(" ")}
          />
        ))}
      </svg>
      <Legend series={series} />
      <ChartData title={title} days={days} series={series} />
    </figure>
  );
}
