import Link from "next/link";
import { connection } from "next/server";
import {
  buildShoppingList,
  fmtQty,
  getPlanWithIngredientsForWeek,
} from "../../../lib/shopping";
import { DAYS, parseWeekSel } from "../../../lib/plan";
import { berlinWeekdayIndex } from "../../../lib/time";
import { requireUserId } from "../../../lib/auth";
import { ShoppingRow } from "./ShoppingRow";
import { ResetButton } from "./ResetButton";
import { CopyMarkdownButton } from "./CopyMarkdownButton";

/** Auswahl "nur die nächsten N Tage einkaufen" (null = ganze Woche). */
const WINDOW_OPTIONS = [null, 2, 3, 4] as const;

function parseDays(v: string | undefined): number | null {
  const n = Number(v);
  return (WINDOW_OPTIONS as readonly (number | null)[]).includes(n) && n > 0
    ? n
    : null;
}

export default async function ShoppingPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; tage?: string }>;
}) {
  await connection();
  const userId = await requireUserId();
  const sp = await searchParams;
  const week = parseWeekSel(sp.week);
  const days = parseDays(sp.tage);
  const planHref = week === "next" ? "/plan?week=next" : "/plan";
  const plan = await getPlanWithIngredientsForWeek(userId, week);

  if (!plan) {
    return (
      <div className="space-y-6">
        <header>
          <Link href={planHref} className="text-sm text-ink-subtle hover:underline">
            ← Plan
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Einkaufsliste
          </h1>
        </header>
        <div className="rounded-card border border-dashed border-line-strong p-8 text-center">
          <p className="text-ink-muted">
            Noch kein Plan für {week === "next" ? "nächste" : "diese"} Woche.
            Erstelle zuerst einen auf{" "}
            <Link href={planHref} className="underline">
              /plan
            </Link>
            .
          </p>
        </div>
      </div>
    );
  }

  // Teil-Einkauf: ab heute (laufende Woche) bzw. ab Montag (nächste Woche).
  const fromDay = week === "this" ? berlinWeekdayIndex() : 0;
  const items = buildShoppingList(
    plan,
    days ? { fromDay, days } : undefined,
  );
  const lastDay = days ? Math.min(fromDay + days - 1, 6) : 6;
  const windowLabel = days
    ? fromDay === lastDay
      ? DAYS[fromDay]
      : `${DAYS[fromDay]}–${DAYS[lastDay]}`
    : null;

  const tabHref = (n: number | null) => {
    const q = new URLSearchParams();
    if (week === "next") q.set("week", "next");
    if (n) q.set("tage", String(n));
    const qs = q.toString();
    return qs ? `/plan/shopping?${qs}` : "/plan/shopping";
  };

  const checkedKeys = new Set(
    plan.shoppingState.filter((s) => s.checked).map((s) => s.itemKey),
  );
  const total = items.length;
  const done = items.filter((i) => checkedKeys.has(i.itemKey)).length;

  const markdown =
    `# Einkaufsliste${windowLabel ? ` (${windowLabel})` : ""}\n\n` +
    items
      .filter((it) => !checkedKeys.has(it.itemKey))
      .map((it) => {
        const qty = fmtQty(it.qty, it.unit);
        return `- [ ] ${it.name}${qty ? ` — ${qty}` : ""}`;
      })
      .join("\n") +
    "\n";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={planHref} className="text-sm text-ink-subtle hover:underline">
            ← Plan
          </Link>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Einkaufsliste
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {done} von {total} erledigt
            {windowLabel
              ? ` · Zutaten für ${windowLabel}, Mengen bis ${DAYS[6]} (bis dahin nichts nachkaufen)`
              : ` · aus ${new Set(plan.meals.map((m) => m.recipeId)).size} Rezepten der Woche`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {total > 0 && <CopyMarkdownButton markdown={markdown} />}
          {total > 0 && <ResetButton planId={plan.id} />}
        </div>
      </header>

      <div className="inline-flex rounded-full border border-line p-1">
        {WINDOW_OPTIONS.map((n) => (
          <Link
            key={n ?? "all"}
            href={tabHref(n)}
            className={
              "rounded-full px-4 py-1.5 text-sm font-medium transition-colors " +
              (n === days
                ? "bg-contrast text-on-contrast"
                : "text-ink-muted hover:text-ink")
            }
          >
            {n ? `${n} Tage` : "Ganze Woche"}
          </Link>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-ink-subtle">
          {days
            ? "Keine Zutaten in diesem Zeitraum."
            : "Keine Zutaten in den Rezepten dieser Woche."}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line">
          {items.map((it) => (
            <ShoppingRow
              key={it.itemKey}
              planId={plan.id}
              itemKey={it.itemKey}
              label={it.name}
              qty={fmtQty(it.qty, it.unit)}
              sources={it.fromRecipes}
              initialChecked={checkedKeys.has(it.itemKey)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
