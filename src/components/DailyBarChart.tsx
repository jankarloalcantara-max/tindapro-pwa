export function DailyBarChart({
  data,
}: {
  data: Array<{ day: string; total: number }>;
}) {
  if (data.length === 0) return null;
  const maxY = Math.max(...data.map((d) => d.total), 100) * 1.15;
  const width = Math.max(320, data.length * 46);
  const height = 170;
  const padL = 10;
  const padR = 10;
  const padT = 18;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const step = plotW / data.length;
  const barW = Math.min(28, step * 0.6);

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', minWidth: Math.min(width, 320), height: 170, display: 'block' }}
      >
        <line
          x1={padL}
          y1={padT + plotH}
          x2={width - padR}
          y2={padT + plotH}
          stroke="#dce4dd"
          strokeWidth={1}
        />
        {data.map((d, i) => {
          const barH = Math.max(2, (d.total / maxY) * plotH);
          const x = padL + i * step + (step - barW) / 2;
          const y = padT + plotH - barH;
          return (
            <g key={d.day}>
              <rect x={x} y={y} width={barW} height={barH} rx={4} fill="#2e7d32" />
              <text
                x={x + barW / 2}
                y={y - 4}
                textAnchor="middle"
                fontSize={9}
                fill="#617064"
              >
                {Math.round(d.total)}
              </text>
              <text
                x={x + barW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize={10}
                fill="#617064"
              >
                {d.day.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
