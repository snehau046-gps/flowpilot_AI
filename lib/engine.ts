import { data, people, vendors, budgets } from "./data";
import { extract } from "./parser";
import { z } from "zod";
export const form = z.object({
  id: z
    .string()
    .regex(/^R\d{3,6}$/)
    .optional(),
  title: z.string().trim().min(1).max(110),
  body: z.string().trim().min(1).max(3000),
  owner: z.string(),
  vendor: z.string(),
  qty: z.number().int().positive().max(100000),
  total: z.number().int().min(0).max(1e12),
  confirmed: z.boolean(),
  quotes: z.number().int().min(0).max(3),
  single: z.string().max(500),
  urgent: z.boolean(),
  reason: z.string().max(500),
  sensitive: z.boolean(),
  intent: z.enum(["purchase", "onboarding", "policy", "followup"]),
  mode: z.string().max(30),
  documents: z.boolean(),
});
export type Form = z.infer<typeof form>;
export type Step = { label: string; rule: string; actor: string; why: string };
export type RequestItem = Form & {
  id: string;
  day: string;
  dept: string;
  steps: Step[];
  at: number;
  state: string;
  waiting: number;
  signed: Record<string, string>;
  po: string;
  aggregate: number;
  related: string[];
  need: number;
  question: string;
  answer: string;
  paid?: number;
};
export type Desk = {
  rev: number;
  day: string;
  items: RequestItem[];
  balance: Record<string, number>;
  approved: string[];
  events: {
    id: string;
    time: string;
    actor: string;
    rule: string;
    action: string;
    detail: string;
  }[];
};
export const person = (id: string) => people.find((p) => p.id === id);
const manager = (id: string) => person(id)?.reports_to || "";
function route(
  id: string,
  r: RequestItem,
  d: Desk,
  seen: string[] = [],
): string {
  const user = person(id);
  if (!user || seen.includes(id)) return "";
  const next = [...seen, id];
  if (id === r.owner) return route(manager(id), r, d, next);
  if (
    user.on_leave_from &&
    user.on_leave_from <= d.day &&
    user.on_leave_to >= d.day
  ) {
    return (
      (user.delegate !== r.owner && route(user.delegate, r, d, next)) ||
      route(manager(id), r, d, next)
    );
  }
  return id;
}
export function empty(): Desk {
  return {
    rev: 0,
    day: "2026-12-01",
    items: [],
    events: [],
    approved: [],
    balance: Object.fromEntries(
      budgets.map((b) => [b.department, Number(b.remaining_inr) * 100]),
    ),
  };
}
function log(
  d: Desk,
  r: RequestItem,
  action: string,
  detail: string,
  rule = "P-10",
  actor = "FlowPilot",
) {
  d.events.unshift({
    id: r.id,
    time: d.day,
    action,
    detail,
    rule,
    actor: person(actor)?.name || actor,
  });
}
function notify(d: Desk, r: RequestItem, detail: string) {
  log(d, r, "Notification", person(r.owner)?.name + " · " + detail, "P-06");
}
function review(d: Desk, r: RequestItem) {
  if (["Completed", "Rejected", "Answered"].includes(r.state)) return;
  const prev = r.steps[r.at],
    previousState = r.state;
  const stages: Step[] = [];
  let block = false;
  function add(
    label: string,
    rule: string,
    why: string,
    actor: string,
    manual = false,
  ) {
    const who = manual ? actor : route(actor, r, d);
    stages.push({
      label,
      rule: who !== actor ? rule + " · P-07/08" : rule,
      actor: who,
      why:
        why +
        (who !== actor
          ? " Original assignment unavailable or conflicted."
          : ""),
    });
  }
  function halt(label: string, why: string, rule: string, manual = false) {
    if (block) return;
    block = true;
    add(label, rule, why, manual ? "" : r.owner, true);
  }
  const v = vendors.find((v) => v.id === r.vendor);
  const black = v?.status === "blacklisted";
  const onboarding = r.intent === "onboarding";
  if (black) {
    r.state = "Rejected";
    r.steps = [];
    log(d, r, "Rejected", "Blacklisted vendor · " + v.name, "P-03");
    log(d, r, "Notify Procurement", "Vendor blocked · " + v.name, "P-03");
    notify(d, r, r.state);
    return;
  }
  const related = d.items.filter(
    (x) =>
      x.id !== r.id &&
      x.vendor === r.vendor &&
      !!x.vendor &&
      x.dept === r.dept &&
      x.intent === "purchase" &&
      x.state !== "Rejected" &&
      Math.abs(Date.parse(r.day) - Date.parse(x.day)) <= 7 * 86400000,
  );
  r.aggregate = r.total + related.reduce((s, x) => s + x.total, 0);
  r.related = related.map((x) => x.id);
  const a = r.aggregate;
  r.need = a > 20000000 ? 3 : a > 5000000 ? 2 : 0;
  if (r.question) halt("Clarification", r.question, "P-10");
  if (!v)
    halt(
      "Supplier needed",
      "Choose a supplier from the directory or refer a new vendor to Procurement.",
      "P-03",
    );
  if (onboarding) {
    if (v?.status === "approved" || d.approved.includes(r.vendor))
      halt(
        "Already registered",
        "Supplier already approved. No further onboarding required.",
        "P-03",
        true,
      );
    if (!r.documents)
      halt(
        "Vendor documents",
        "Record simulated GST, PAN and bank proof.",
        "P-03",
      );
    add(
      "Procurement onboarding",
      "P-03",
      "Confirm the vendor documents.",
      "E14",
    );
    add(
      "Finance onboarding",
      "P-03",
      "Confirm bank proof and complete onboarding.",
      "E11",
    );
  } else {
    if (v && v.status !== "approved" && !d.approved.includes(v.id))
      halt("Onboarding needed", "Complete vendor onboarding first.", "P-03");
    if (!r.confirmed || !r.total)
      halt("Confirm price", "Confirm the final tax-inclusive total.", "P-01");
    if (a === 5000000)
      halt(
        "Boundary review",
        "P-02 does not define exactly ₹50,000. Refer to Procurement.",
        "P-02",
        true,
      );
    if (r.urgent && !r.reason.trim())
      halt("Urgency reason", "Give a reason or use normal priority.", "P-06");
    if (!r.single.trim() && r.quotes < r.need)
      halt(
        "Written quotes",
        "Provide " +
          r.need +
          " written quotations. " +
          r.quotes +
          " simulated so far.",
        "P-02",
      );
    if (related.length)
      add(
        "Split review",
        "P-05",
        "Review possible splitting with " + r.related.join(", ") + ".",
        "E14",
      );
    if (r.single.trim()) add("Single source", "P-02", r.single, "E14");
    if (
      r.sensitive ||
      (v?.category === "software" && /data|HR analytics/i.test(r.body))
    )
      add(
        "IT security",
        "P-03",
        "Review access to employee or customer records.",
        "E09",
      );
    if (r.total > d.balance[r.dept])
      add(
        "Budget exception",
        "P-04",
        "Written Finance Head exception required for excess spending.",
        r.owner === "E11" ? "" : "E11",
        true,
      );
    const head =
      people.find((p) => p.department === r.dept && p.role.includes("Head"))
        ?.id || "";
    add(
      a <= 2500000 ? "Line manager" : "Department head",
      "P-01",
      "Approval tier based on the combined tax-inclusive amount.",
      a <= 2500000 ? manager(r.owner) : head,
    );
    if (a > 10000000)
      add("Finance head", "P-01", "Combined value exceeds ₹1,00,000.", "E11");
    if (a > 50000000)
      add("Director", "P-01", "Combined value exceeds ₹5,00,000.", "E12");
    add(
      "Release order",
      "P-08 · P-09",
      "Independent confirmation issues one simulated purchase order.",
      ["E13", "E14"].find(
        (id) => !Object.values(r.signed).includes(id) && r.owner !== id,
      ) || "",
      true,
    );
  }
  // If the aggregate or budget changes, require a fresh chain of approvals.
  const oldAmount = (r as RequestItem & { lastAmount?: number }).lastAmount;
  if (
    ((oldAmount !== undefined && oldAmount !== a) ||
      (stages.some((s) => s.label === "Budget exception") &&
        !r.steps.some((s) => s.label === "Budget exception"))) &&
    Object.keys(r.signed).length
  ) {
    r.signed = {};
    log(
      d,
      r,
      "Recheck",
      "Amount or required exception changed. Previous approvals reset.",
      "P-04 · P-05",
    );
  }
  Object.assign(r, { lastAmount: a });
  const at = stages.findIndex((s) => !Object.hasOwn(r.signed, s.label));
  r.steps = stages;
  r.at = at;
  if (at < 0) {
    if (onboarding) {
      if (!d.approved.includes(r.vendor)) d.approved.push(r.vendor);
      log(d, r, "Vendor onboarded", v?.name || "", "P-03");
    } else {
      r.po = "PO-" + r.id;
      d.balance[r.dept] -= r.total;
      r.paid = d.balance[r.dept];
      log(
        d,
        r,
        "Order issued",
        r.po + " · simulated purchase · INR " + r.total / 100,
        "P-09",
      );
    }
    r.state = "Completed";
    notify(d, r, "Completed");
    return;
  }
  const s = stages[at];
  if (
    !block &&
    s.actor &&
    ["Department head", "Finance head", "Director", "Line manager"].includes(
      s.label,
    ) &&
    ["Department head", "Finance head", "Director", "Line manager"].some(
      (k) => r.signed[k] === s.actor,
    )
  ) {
    s.actor = "";
    s.why += " Repeated authority requires manual resolution.";
  }
  r.state = !s.actor
    ? "Manual review"
    : block
      ? "Needs info"
      : s.label === "Release order"
        ? "Ready to release"
        : "In review";
  if (
    prev?.label !== s.label ||
    prev?.actor !== s.actor ||
    previousState !== r.state
  ) {
    r.waiting = 0;
    log(
      d,
      r,
      s.label,
      s.why + " " + (person(s.actor)?.name || "Manual review"),
      s.rule,
    );
    notify(d, r, r.state + " · " + s.label);
    if (block) log(d, r, "Mock email", s.why, s.rule);
    if (s.label === "Release order")
      log(d, r, "PO prepared", "Draft awaiting release", "P-09");
  }
}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
function refresh(d: Desk) {
  for (const r of d.items) review(d, r);
}
function add(d: Desk, input: unknown) {
  const f = form.parse(input);
  const owner = person(f.owner);
  check(
    owner && owner.department in d.balance,
    "Select an employee with a departmental budget.",
  );
  const id = f.id || "R" + (1000 + d.items.length);
  check(
    !d.items.some((r) => r.id === id),
    "Already processed. Open the existing workflow.",
  );
  if (f.id)
    check(
      data.inbox.some((m) => m.id === id && m.from_id === f.owner),
      "Sender mismatch",
    );
  const r: RequestItem = {
    ...f,
    dept: owner.department,
    id,
    steps: [],
    at: 0,
    day: d.day,
    waiting: 0,
    state: "Received",
    signed: {},
    po: "",
    aggregate: 0,
    need: 0,
    related: [],
    question: "",
    answer: "",
  };
  if (f.intent === "policy" || f.intent === "followup") {
    const prior = d.items.find(
      (t) =>
        t.owner === r.owner &&
        t.intent === "purchase" &&
        (!/laptop/i.test(f.body) || /laptop/i.test(t.body)),
    );
    r.answer =
      f.intent === "policy"
        ? "P-01 requires approval even below ₹25,000. See Policies for all thresholds."
        : prior
          ? prior.id + " · " + prior.title + " · " + prior.state
          : "No matching purchase yet. Submit the original request first.";
    r.state = "Answered";
  }
  d.items.unshift(r);
  log(d, r, "Submitted", r.title + " · " + r.mode, "P-10", r.owner);
  if (r.answer) notify(d, r, r.answer);
  else {
    log(
      d,
      r,
      "Policy checks",
      "Supplier " +
        (vendors.find((x) => x.id === r.vendor)?.name || "unknown") +
        " · INR " +
        f.total / 100 +
        " · balance INR " +
        d.balance[r.dept] / 100,
      "P-01–05",
    );
    for (const x of d.items)
      if (
        x.id !== id &&
        x.intent === "purchase" &&
        r.intent === "purchase" &&
        x.dept === r.dept &&
        r.vendor &&
        x.vendor === r.vendor &&
        !["Completed", "Rejected"].includes(x.state) &&
        Math.abs(Date.parse(x.day) - Date.parse(r.day)) <= 604800000
      ) {
        x.signed = {};
        log(
          d,
          x,
          "Recheck",
          "Related submission " + id + " · previous approvals reset",
          "P-05",
        );
      }
    refresh(d);
  }
  return r;
}
export const command = z.object({
  op: z.enum([
    "add",
    "edit",
    "approve",
    "reject",
    "clarify",
    "advance",
    "reset",
    "sample",
  ]),
  id: z.string().optional(),
  actor: z.string().optional(),
  note: z.string().trim().max(500).default(""),
  input: form.optional(),
  days: z.number().int().min(1).max(5).optional(),
  date: z.enum(["2026-11-03", "2026-11-10", "2026-12-01"]).optional(),
});
export function run(d: Desk, input: unknown) {
  const c = command.parse(input);
  if (c.op === "reset" || c.op === "sample") {
    const rev = d.rev;
    Object.assign(d, c.op === "reset" ? empty() : seed(), { rev });
    if (c.date) d.day = c.date;
    return;
  }
  if (c.op === "add") return add(d, c.input).id;
  if (c.op === "advance") {
    for (let i = 0; i < (c.days || 1); i++) {
      const dt = new Date(d.day);
      do {
        dt.setUTCDate(dt.getUTCDate() + 1);
      } while ([0, 6].includes(dt.getUTCDay()));
      d.day = dt.toISOString().slice(0, 10);
      refresh(d);
      for (const r of d.items)
        if (r.state === "In review") {
          const actor = r.steps[r.at].actor;
          r.waiting++;
          if (r.waiting === (r.urgent ? 1 : 2))
            log(
              d,
              r,
              "Reminder",
              person(actor)?.name + " · response due",
              "P-06",
            );
          if (r.waiting === (r.urgent ? 2 : 3)) {
            log(
              d,
              r,
              "Escalation",
              person(manager(actor))?.name ||
                "No superior · manual intervention needed",
              "P-06",
            );
            notify(d, r, "Escalated for follow-up. Approval still required.");
          }
        }
    }
    return;
  }
  const r = d.items.find((x) => x.id === c.id);
  check(r, "Unknown workflow");
  const s = r.steps[r.at];
  check(
    s &&
      s.actor &&
      s.actor === c.actor &&
      !["Completed", "Rejected"].includes(r.state),
    "This identity cannot act on this step.",
  );
  if (c.op === "edit") {
    if (r.question) check(c.note, "Please reply to the reviewer.");
    check(r.state === "Needs info", "No open information request");
    const f = form.parse(c.input);
    check(
      f.owner === r.owner && f.intent === r.intent && f.id === r.id,
      "Invalid update",
    );
    Object.assign(r, f, { question: "", signed: {} });
    log(
      d,
      r,
      "Information updated",
      c.note || "Recheck documents and price",
      "P-10",
      r.owner,
    );
    refresh(d);
    return r.id;
  }
  check(
    r.state === "In review" || r.state === "Ready to release",
    "No active approval",
  );
  check(c.actor !== r.owner, "Self approval blocked");
  if (c.op !== "approve" || s.label === "Budget exception")
    check(c.note, "A written reason is required.");
  if (c.op === "reject") {
    r.state = "Rejected";
    r.at = -1;
    log(d, r, "Rejected", c.note, s.rule, s.actor);
    notify(d, r, c.note);
    refresh(d);
    return r.id;
  }
  if (c.op === "clarify") {
    r.question = c.note;
    r.signed = {};
    log(d, r, "Clarification requested", c.note, s.rule, s.actor);
  } else {
    if (s.label === "Release order")
      check(
        !Object.values(r.signed).includes(s.actor) && !r.po,
        "Independent release required",
      );
    r.signed[s.label] = s.actor;
    log(d, r, s.label + " confirmed", c.note || s.why, s.rule, s.actor);
  }
  refresh(d);
  return r.id;
}
export function sample(i: number) {
  const m = data.inbox[i - 1];
  return {
    ...extract(m.body),
    id: m.id,
    title: m.subject,
    body: m.body,
    owner: m.from_id,
    quotes: 0,
    confirmed: false,
    documents: false,
    single: "",
  };
}
export function seed() {
  const d = empty();
  for (const i of [5, 23, 12, 11, 3, 20, 30, 1]) {
    const f = sample(i);
    add(d, {
      ...f,
      confirmed: true,
      quotes: i === 1 ? 0 : 3,
      mode: "Sample scenario",
    });
  }
  return d;
}
