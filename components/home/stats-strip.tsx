import { stats } from "@/data/workshop";
import { formatCompactPlus, formatGroupedPlus } from "@/lib/format";

function StatCell({
  label,
  value,
  format,
}: {
  label: string;
  value: number;
  format: "compact" | "grouped";
}) {
  const display =
    format === "compact" ? formatCompactPlus(value) : formatGroupedPlus(value);

  return (
    <div>
      <p className="font-mono text-3xl tabular-nums text-accent-2 sm:text-4xl">
        {display}
      </p>
      <p className="mt-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-muted">
        {label}
      </p>
    </div>
  );
}

export function StatsStrip() {
  return (
    <section className="border-y border-white/10 bg-ink-soft px-4 py-12">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
        {stats.map((cell) => (
          <StatCell
            key={cell.id}
            label={cell.label}
            value={cell.value}
            format={cell.format}
          />
        ))}
      </div>
    </section>
  );
}
