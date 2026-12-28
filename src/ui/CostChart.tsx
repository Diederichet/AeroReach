import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export default function CostChart({
  rows,
}: {
  rows: { name: string; cost: number }[];
}) {
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={200}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ left: 12, right: 24 }}
        >
          <CartesianGrid horizontal={false} stroke="#e2e7e3" />
          <XAxis
            type="number"
            tickFormatter={(v) => "$" + v}
            tick={{ fontSize: 12 }}
            minTickGap={16}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tick={{ fontSize: 12 }}
          />
          <Tooltip formatter={(v) => "$" + Number(v).toFixed(2)} />
          <Bar dataKey="cost" name="Fuel cost" fill="#39786b" barSize={23} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
