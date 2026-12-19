import { parse } from "csv-parse/sync";
import { readFileSync, readdirSync } from "node:fs";
import inbox from "../data/requests/inbox.json";
const read = (p: string) => readFileSync(process.cwd() + "/data/" + p, "utf8");
const csv = (p: string): Record<string, string>[] =>
  parse(read(p + ".csv"), { columns: true, skip_empty_lines: true });
export const people = csv("org/employees"),
  vendors = csv("org/vendors"),
  budgets = csv("org/budgets_2026Q4");
// Discover unlisted onboarding candidates without changing the supplier CSV.
export const registered = vendors.length;
for (const m of inbox) {
  const name = m.body.match(/please onboard ([^.]+)\./i)?.[1]?.trim();
  if (name && !vendors.some((v) => v.name === name))
    vendors.push({
      name,
      id: "candidate-" + m.id,
      status: "pending_onboarding",
      category: "unverified",
      note: "From " + m.id,
    });
}
const policies = readdirSync(process.cwd() + "/data/policies")
  .sort()
  .map((file) =>
    read("policies/" + file)
      .replace(/^# /, "")
      .trim(),
  );
const history = csv("history/past_cases");
const stages = [...new Set(history.map((r) => r.step))]
  .map((step) => {
    const rows = history.filter((r) => r.step === step);
    const hours = (start: string, end: string) =>
      rows.reduce(
        (sum, r) =>
          sum + (Date.parse(r[end] + "Z") - Date.parse(r[start] + "Z")),
        0,
      ) /
      3600000 /
      rows.length;
    return {
      step: step.replaceAll("_", " "),
      count: rows.length,
      wait: hours("became_ready_at", "work_started_at"),
      work: hours("work_started_at", "completed_at"),
    };
  })
  .sort((a, b) => b.wait - a.wait);
const perDay: Record<string, number[]> = {};
for (const r of history)
  if (["request_received", "closed"].includes(r.step)) {
    const date = (
      r.step === "closed" ? r.completed_at : r.became_ready_at
    ).slice(0, 10);
    const day = (perDay[date] ??= [0, 0]);
    day[Number(r.step === "closed")]++;
  }
export const data = {
  people,
  vendors,
  registered,
  budgets,
  policies,
  inbox,
  stages,
  perDay,
  events: history.length,
  cases: new Set(history.map((r) => r.case_id)).size,
};
export type Catalog = typeof data;
