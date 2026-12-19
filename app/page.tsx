"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Inbox,
  Workflow,
  ListChecks,
  ChartNoAxesCombined,
  ScrollText,
  BookOpen,
  Users,
  Timer,
  Settings,
  ArrowUpRight,
  ChevronRight,
  Building2,
  Bell,
  Plus,
  CalendarDays,
  Sparkles,
  ArrowRight,
  Menu,
  Check,
  CircleCheck,
  TriangleAlert,
  Clock3,
  GitPullRequest,
  Box,
  ShieldCheck,
  Play,
  Search,
  X,
  FileText,
  ArrowLeft,
  Send,
  Printer,
  TrendingUp,
} from "lucide-react";
import { ReactFlow, Controls, Background, Position } from "@xyflow/react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { Desk, RequestItem, Form } from "../lib/engine";
import type { Catalog } from "../lib/data";
const pages = [
  "Overview",
  "AI Inbox",
  "Workflows",
  "Approvals",
  "Intelligence",
  "Audit trail",
  "Policies",
  "Directory",
  "Simulation",
  "Settings",
];
const icons = [
  LayoutDashboard,
  Inbox,
  Workflow,
  ListChecks,
  ChartNoAxesCombined,
  ScrollText,
  BookOpen,
  Users,
  Timer,
  Settings,
];
const money = (n: number) => "₹" + (n / 100).toLocaleString("en-IN");
const short = (day: string) =>
  new Date(day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const initials = (s: string) =>
  s
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
const pending = (r: RequestItem) =>
  ["In review", "Ready to release"].includes(r.state);
const active = (r: RequestItem) =>
  !["Completed", "Answered", "Rejected"].includes(r.state);
const badge = (s: string) => (
  <span
    className={
      "pill " +
      (["Completed", "Answered", "approved"].includes(s)
        ? "green"
        : s === "Rejected" || s === "blacklisted"
          ? "red"
          : s === "In review"
            ? "purple"
            : "orange")
    }
  >
    {s}
  </span>
);
const blank: Form = {
  title: "",
  body: "",
  owner: "E01",
  qty: 1,
  vendor: "",
  total: 0,
  intent: "purchase",
  urgent: false,
  reason: "",
  single: "",
  confirmed: false,
  sensitive: false,
  quotes: 0,
  mode: "Manual",
  documents: false,
};
function Chart({ db }: { db: Catalog }) {
  const [month, set] = useState("09");
  const days = Array.from({ length: month === "09" ? 30 : 31 }, (_, i) => {
    const key = "2026-" + month + "-" + String(i + 1).padStart(2, "0");
    const [Received, Closed] = db.perDay[key] || [0, 0];
    return { day: short(key), Received, Closed };
  });
  return (
    <section className="chart">
      <div className="row">
        <h2>Workflow activity</h2>
        <select
          aria-label="Chart month"
          value={month}
          onChange={(e) => set(e.target.value)}
        >
          <option value="09">Sep 2026</option>
          <option value="08">Aug 2026</option>
        </select>
      </div>
      <div className="legend">
        <b />
        Received <b />
        Closed <small>Historical cases</small>
      </div>
      <div style={{ height: 195 }}>
        <ResponsiveContainer>
          <AreaChart data={days} margin={{ right: 16, top: 10 }}>
            <defs>
              {["#6355ED", "#13AE93"].map((color, i) => (
                <linearGradient
                  key={i}
                  id={"fill" + i}
                  x1="0"
                  x2="0"
                  y1="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={color} stopOpacity=".2" />
                  <stop offset="100%" stopColor={color} stopOpacity=".008" />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#e7ebf3"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="day"
              interval="preserveStartEnd"
              minTickGap={24}
              tickLine={false}
              axisLine={false}
              tickMargin={9}
            />
            <YAxis
              width={30}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip />
            {["Received", "Closed"].map((k, i) => (
              <Area
                key={k}
                type="monotone"
                dataKey={k}
                stroke={i ? "#13ae93" : "#6355ed"}
                strokeWidth={2.4}
                fill={"url(#fill" + i + ")"}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
async function api(payload: object) {
  const response = await fetch("/api/desk", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...payload, proof: localStorage.fpProof }),
  });
  const result = await response.json();
  if (result.error) throw Error(result.error);
  if (result.proof) localStorage.fpProof = result.proof;
  return result;
}
export default function App() {
  const [desk, update] = useState<Desk>(),
    [catalog, load] = useState<Catalog>(),
    [page, show] = useState(0),
    [focus, select] = useState(""),
    [user, act] = useState("E12"),
    [storage, store] = useState(""),
    [err, warn] = useState(""),
    [busy, wait] = useState(false),
    [q, filter] = useState(""),
    [drawer, toggle] = useState(false),
    [form, set] = useState<Form>(blank),
    [edit, editing] = useState(false),
    [note, comment] = useState(""),
    [node, pick] = useState(-1),
    [code, key] = useState(""),
    [msg, toast] = useState("");
  function go(i: number, id = "") {
    if (i === 1) set(blank);
    show(i);
    select(id);
    filter("");
    warn("");
    toggle(false);
    editing(false);
    comment("");
    pick(-1);
    window.scrollTo(0, 0);
  }
  async function send(op: string, values: object = {}) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const out = await api({
        op,
        rev: desk?.rev,
        actor: user,
        id: focus,
        note,
        ...values,
      });
      if (out.catalog) load(out.catalog);
      if (out.parsed) {
        set({ ...form, ...out.parsed });
        toast("Analysis ready for review");
      }
      if (out.desk) {
        update(out.desk);
        store(out.storage);
      }
      if (out.focus) go(2, out.focus);
      if (["sample", "reset"].includes(op)) go(0);
      if (op !== "read" && !out.parsed)
        toast(op === "advance" ? "Clock advanced" : "Workspace updated");
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void send("read");
  }, []);
  useEffect(() => {
    const t = setTimeout(() => toast(""), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  if (!desk || !catalog)
    return (
      <main>
        <section>
          <h2>FlowPilot AI</h2>
          {err || "Opening your demo workspace…"}
          {err && (
            <div className="actions">
              <button onClick={() => location.reload()}>Retry</button>
              <button
                onClick={() => {
                  if (confirm("Clear this browser’s demo snapshot?")) {
                    localStorage.removeItem("fpProof");
                    location.reload();
                  }
                }}
              >
                Clear saved demo
              </button>
            </div>
          )}
        </section>
      </main>
    );
  const d = desk,
    c = catalog,
    items = d.items,
    current = items.find((x) => x.id === focus),
    review = items.filter(pending),
    live = items.filter(active),
    late = review.filter((r) => r.waiting >= (r.urgent ? 2 : 3));
  const employee = (id: string) => c.people.find((e) => e.id === id);
  const name = (id: string) => employee(id)?.name || "Unassigned";
  const vendor = (id: string) => c.vendors.find((v) => v.id === id);
  const search = (
    <div className="search">
      <Search />
      <input
        value={q}
        onChange={(e) => filter(e.target.value)}
        placeholder="Search records…"
      />
    </div>
  );
  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  function open(i = 0) {
    const m = c.inbox[i - 1];
    if (m && items.some((r) => r.id === m.id)) {
      go(2, m.id);
      return;
    }
    go(1);
    set(
      m
        ? {
            ...blank,
            title: m.subject,
            body: m.body,
            owner: m.from_id,
            id: m.id,
          }
        : blank,
    );
  }
  const primary = (
    <button className="primary" onClick={() => open()}>
      <Plus />
      New request
    </button>
  );
  const switcher = (
    <select
      aria-label="Demo identity"
      value={user}
      onChange={(e) => act(e.target.value)}
    >
      {c.people.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name}
        </option>
      ))}
    </select>
  );
  function table(list: RequestItem[]) {
    return (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Request",
                "Requester",
                "Amount",
                "Current step",
                "Status",
                "",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} onClick={() => go(2, r.id)}>
                <td>
                  <button className="text">{r.title}</button>
                  <small>
                    {r.id} · {r.dept}
                  </small>
                </td>
                <td>{name(r.owner)}</td>
                <td>{r.total ? money(r.total) : "—"}</td>
                <td>
                  {active(r) ? r.steps[r.at]?.label : r.po || "Closed"}
                  <small>{pending(r) ? name(r.steps[r.at]?.actor) : ""}</small>
                </td>
                <td>{badge(r.state)}</td>
                <td>
                  <ChevronRight />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && (
          <p>No matching requests. Start with a sample from the inbox.</p>
        )}
      </div>
    );
  }
  function logs(id?: string) {
    return (
      <section>
        <h2>Execution history</h2>
        {d.events
          .filter(
            (e) => (!id || e.id === id) && match(Object.values(e).join(" ")),
          )
          .map((e, i) => (
            <div className="event" key={i}>
              <span className="square">
                <ScrollText />
              </span>
              <div>
                <strong>{e.action}</strong> · {e.actor}
                <p>{e.detail}</p>
                <small>
                  {e.time} · {e.rule}
                </small>
              </div>
              <button onClick={() => go(2, e.id)}>{e.id}</button>
            </div>
          ))}
        {!d.events.length && <p>No events yet.</p>}
      </section>
    );
  }
  function fields() {
    const change = (patch: Partial<Form>) => set({ ...form, ...patch });
    const buy = form.intent === "purchase";
    return (
      <section className="compose">
        <div className="row">
          <h2>{edit ? "Update evidence" : form.id || "New request"}</h2>
          <span className="pill purple">{form.mode}</span>
        </div>
        <label>
          Employee
          <select
            disabled={!!form.id}
            value={form.owner}
            onChange={(e) => change({ owner: e.target.value })}
          >
            {c.people
              .filter((p) => p.department !== "Management")
              .map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name} · {p.department}
                </option>
              ))}
          </select>
        </label>
        <label>
          Subject
          <input
            disabled={edit}
            value={form.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <label>
          Request email
          <textarea
            disabled={edit}
            rows={4}
            value={form.body}
            onChange={(e) => change({ body: e.target.value })}
          />
        </label>
        {!edit && (
          <button
            className="primary"
            disabled={busy || !form.body}
            onClick={() => send("analyse", { text: form.body, code })}
          >
            <Sparkles />
            Analyse request
          </button>
        )}
        <hr />
        <h2>Check extracted details</h2>
        <div className="two">
          <label>
            Intent
            <select
              disabled={edit}
              value={form.intent}
              onChange={(e) =>
                change({ intent: e.target.value as Form["intent"] })
              }
            >
              {["purchase", "onboarding", "policy", "followup"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Supplier
            <select
              value={form.vendor}
              onChange={(e) => change({ vendor: e.target.value })}
            >
              <option value="">Unknown supplier</option>
              {c.vendors.map((v) => (
                <option value={v.id} key={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {buy && (
          <>
            <div className="two">
              <label>
                Total in ₹{" "}
                <input
                  type="number"
                  step=".01"
                  min={0}
                  value={form.total / 100 || ""}
                  onChange={(e) =>
                    change({ total: Math.round(+e.target.value * 100) })
                  }
                />
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  min={1}
                  value={form.qty || ""}
                  onChange={(e) => change({ qty: +e.target.value })}
                />
              </label>
            </div>
            <label>
              <input
                type="checkbox"
                checked={form.confirmed}
                onChange={(e) => change({ confirmed: e.target.checked })}
              />
              Confirm tax-inclusive total
            </label>
            <label>
              Written quotes supplied (simulated)
              <select
                value={form.quotes}
                onChange={(e) => change({ quotes: +e.target.value })}
              >
                {[0, 1, 2, 3].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.sensitive}
                onChange={(e) => change({ sensitive: e.target.checked })}
              />
              Uses employee or customer data
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.urgent}
                onChange={(e) => change({ urgent: e.target.checked })}
              />
              Urgent
            </label>
            {form.urgent && (
              <input
                placeholder="Why is this urgent?"
                value={form.reason}
                onChange={(e) => change({ reason: e.target.value })}
              />
            )}
            <label>
              Single-source justification, if applicable
              <input
                value={form.single}
                onChange={(e) => change({ single: e.target.value })}
              />
            </label>
          </>
        )}
        {form.intent === "onboarding" && (
          <label>
            <input
              type="checkbox"
              checked={form.documents}
              onChange={(e) => change({ documents: e.target.checked })}
            />
            Simulate GST, PAN and bank proof
          </label>
        )}
        {edit && (
          <input
            placeholder="Reply to reviewer"
            value={note}
            onChange={(e) => comment(e.target.value)}
          />
        )}
        <button
          className="primary"
          disabled={busy || !form.title || !form.body || !form.qty}
          onClick={() => send(edit ? "edit" : "add", { input: form })}
        >
          <Send />
          {edit ? "Save and recheck" : "Submit request"}
        </button>
      </section>
    );
  }
  function detail(r: RequestItem) {
    const step = r.steps[r.at],
      can = step?.actor === user;
    if (edit) return fields();
    const graph = [
      { label: "Request received", actor: r.owner, why: r.body, rule: r.mode },
      {
        label: "Policy checks",
        actor: "",
        why:
          "Combined amount " +
          money(r.aggregate) +
          " · " +
          r.need +
          " quotes required",
        rule: "P-01–05",
      },
      ...r.steps,
    ];
    if (
      active(r) &&
      !graph.some((s) => s.label === "Release order") &&
      r.intent === "purchase"
    )
      graph.push({
        label: "Release order",
        actor: "",
        rule: "P-09",
        why: "Independent confirmation required.",
      });
    if (r.po)
      graph.push({
        label: "Order issued",
        actor: r.signed["Release order"],
        rule: "P-09",
        why: r.po + " · no money moved",
      });
    const nodes = graph.map((s, i) => {
      const done =
        r.state === "Completed" ||
        i === 0 ||
        (i === 1 &&
          !["Rejected", "Needs info", "Manual review"].includes(r.state)) ||
        !!r.signed[s.label];
      return {
        id: String(i),
        position: { x: 0, y: i * 106 },
        data: {
          label: (
            <>
              <strong>{s.label}</strong>
              <small>
                {s.rule} ·{" "}
                {done
                  ? "Done"
                  : s === step
                    ? r.state
                    : r.state === "Rejected"
                      ? "Closed"
                      : "Upcoming"}
              </small>
            </>
          ),
        },
        className: done
          ? "done"
          : s === step
            ? "waiting"
            : r.state === "Rejected"
              ? "failed"
              : "",
      };
    });
    const choice = graph[node] || step;
    return (
      <>
        <div className="row bar">
          <button onClick={() => go(2)}>
            <ArrowLeft />
            All workflows
          </button>
          {badge(r.state)}
          <button onClick={() => go(5)}>
            <ScrollText />
            Audit trail
          </button>
        </div>
        <div className="split">
          <div className="canvas">
            <ReactFlow
              key={r.id + r.state + r.at}
              nodes={nodes}
              nodesDraggable={false}
              nodesConnectable={false}
              edges={nodes
                .slice(1)
                .map((n, i) => ({
                  id: "e" + i,
                  source: String(i),
                  target: n.id,
                  animated: true,
                }))}
              fitView
              fitViewOptions={{ padding: 0.22, maxZoom: 1.2 }}
              onNodeClick={(_, n) => pick(+n.id)}
            >
              <Background color="#414b68" />
              <Controls />
            </ReactFlow>
          </div>
          <section className="inspect">
            <h2>
              {r.id} · {r.title}
            </h2>
            <p>{r.body}</p>
            <hr />
            {[
              [name(r.owner), r.dept],
              ["Vendor", vendor(r.vendor)?.name || "Unknown"],
              ["Total", money(r.total)],
              ["Current budget", money(d.balance[r.dept])],
              ["Quotes (demo)", r.quotes + " of " + r.need],
              ["Combined value", money(r.aggregate)],
            ].map(([a, b]) => (
              <div key={a} className="row line">
                {a}
                <strong>{b}</strong>
              </div>
            ))}
            {r.related.length > 0 && (
              <p className="warning">
                P-05 · Possible split with {r.related.join(", ")}
              </p>
            )}
            {choice && (
              <div className="info">
                <b>
                  {choice.label} · {choice.rule}
                </b>
                <p>{choice.why}</p>
                {choice.actor && name(choice.actor)}
              </div>
            )}
            {r.answer && <p>{r.answer}</p>}
            {active(r) && step && (
              <>
                <h3>Next action · {step.label}</h3>
                <p>
                  {name(step.actor)}{" "}
                  {pending(r) && " · " + r.waiting + " working days elapsed"}
                </p>
                {step.actor && !can && (
                  <button className="primary" onClick={() => act(step.actor)}>
                    Act as {name(step.actor)}
                    <ArrowRight />
                  </button>
                )}
                {can && r.state === "Needs info" && (
                  <button
                    className="primary"
                    onClick={() => {
                      set(r);
                      editing(true);
                    }}
                  >
                    Update information
                  </button>
                )}
                {can && pending(r) && (
                  <>
                    <textarea
                      placeholder="Decision or reason"
                      value={note}
                      onChange={(e) => comment(e.target.value)}
                    />
                    <div className="actions">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => send("approve")}
                      >
                        <Check />
                        {r.state === "Ready to release"
                          ? "Release mock order"
                          : "Approve"}
                      </button>
                      <button disabled={busy} onClick={() => send("reject")}>
                        Reject
                      </button>
                      <button disabled={busy} onClick={() => send("clarify")}>
                        Clarify
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            {r.po && (
              <div className="info">
                <b>{r.po} · Simulated order</b>
                <p>
                  {r.qty} × {r.title} · {money(r.total)}
                </p>
                {Object.entries(r.signed).map(([k, v]) => (
                  <p key={k}>
                    {k} · {name(v)}
                  </p>
                ))}
                <p>Balance after release {money(r.paid!)}</p>
                <button onClick={() => window.print()}>
                  <Printer />
                  Print record
                </button>
              </div>
            )}
          </section>
        </div>
        {logs(r.id)}
      </>
    );
  }
  const max = c.stages[0],
    fin = c.stages.find((s) => s.step === "finance approval")!;
  const advance = (
    <div className="actions">
      {[1, 2, 3].map((days) => (
        <button
          disabled={busy}
          key={days}
          onClick={() => send("advance", { days })}
        >
          +{days} working day{days > 1 ? "s" : ""}
        </button>
      ))}
    </div>
  );
  const headings = [
    "Operations overview",
    "AI inbox",
    "Workflows",
    "Approval centre",
    "Process intelligence",
    "Audit trail",
    "Policy centre",
    "Directory",
    "Simulation centre",
    "Settings",
  ];
  return (
    <div className={drawer ? "opened" : ""}>
      <aside>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 34 34">
            <rect width="34" height="34" rx="10" fill="#5847e9" />
            <path
              d="M7 22L15 10H28L24 16H17L13 22ZM13 26L18 19H24L19 26Z"
              fill="white"
            />
          </svg>
          FlowPilot <em>AI</em>
        </div>
        <div className="org">
          <Building2 />
          <div>
            Meridian<small>Components Pvt Ltd</small>
          </div>
        </div>
        <nav>
          {pages.map((p, i) => {
            const Icon = icons[i];
            return (
              <div key={p}>
                {[0, 4, 7].includes(i) && (
                  <label>
                    {i === 0
                      ? "Workspace"
                      : i === 4
                        ? "Insights"
                        : "Organisation"}
                  </label>
                )}
                <button
                  className={page === i ? "selected" : ""}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {p}
                  {(i === 1 || i === 3) && (
                    <b>
                      {i === 1
                        ? c.inbox.filter(
                            (m) => !items.some((r) => r.id === m.id),
                          ).length
                        : review.length}
                    </b>
                  )}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="bottom">
          <span className="dot" />
          Demo workspace<small>{storage} · Fictional data</small>
        </div>
      </aside>
      <main>
        <header>
          <button className="mobile" onClick={() => toggle(!drawer)}>
            {drawer ? <X /> : <Menu />}
          </button>
          <div className="crumb">
            Workspace <ChevronRight /> <strong>{pages[page]}</strong>
          </div>
          <button onClick={() => go(8)}>
            <CalendarDays />
            {short(d.day)} {d.day.slice(0, 4)}
          </button>
          <button aria-label="Activity" onClick={() => go(5)}>
            <Bell />
          </button>
          <div className="identity">
            <span>{initials(name(user))}</span>
            <div>
              {switcher}
              <small>{employee(user)?.role}</small>
            </div>
          </div>
        </header>
        <article>
          <div className="row heading">
            <div>
              <h1>{current ? current.title : headings[page]}</h1>
              <p>
                {current
                  ? "Select a stage to inspect the policy and decision."
                  : [
                      "Monitor requests, approvals and workflow performance.",
                      "Review incoming messages or write a new request.",
                      "Track each request from intake to purchase order.",
                      "Select a pending task to review evidence and switch demo roles.",
                      "Historical performance across " +
                        c.cases +
                        " cases and " +
                        c.events.toLocaleString() +
                        " steps.",
                      "Recorded decisions, notifications and simulated actions.",
                      "Meridian purchasing rules · P-01 through P-10",
                      "Fictional employee records, suppliers and budgets.",
                      "Test routing and deadlines without waiting in real time.",
                      "Local demo controls and connected services.",
                    ][page]}
              </p>
            </div>
            <div className="actions">
              {page === 0 && (
                <button onClick={() => go(8)}>
                  <Play />
                  Run demo
                </button>
              )}
              {page < 3 && !current && primary}
              {page === 2 && current && (
                <button onClick={() => send("advance", { days: 1 })}>
                  <Timer />
                  +1 working day
                </button>
              )}
            </div>
          </div>
          {(err || msg || busy) && (
            <button
              className={"toast " + (err ? "red" : "")}
              onClick={() => {
                warn("");
                toast("");
              }}
            >
              {err || (busy ? "Working…" : msg)}
              <X />
            </button>
          )}
          {page === 0 && (
            <>
              <div className="metrics">
                {[
                  live.length,
                  review.length,
                  items.filter((r) => r.state === "Completed").length,
                  late.length,
                ].map((v, i) => {
                  const Icon = [Workflow, Clock3, CircleCheck, TriangleAlert][
                    i
                  ];
                  return (
                    <button key={i} onClick={() => go([2, 3, 2, 8][i])}>
                      <span
                        className={
                          "square " + ["purple", "orange", "green", "red"][i]
                        }
                      >
                        <Icon />
                      </span>
                      <div>
                        {
                          [
                            "Active workflows",
                            "Pending approvals",
                            "Completed",
                            "Overdue tasks",
                          ][i]
                        }
                        <strong>{v}</strong>
                      </div>
                      <ArrowUpRight />
                    </button>
                  );
                })}
              </div>
              <div className="pair">
                <Chart db={c} />
                <section className="insights">
                  <div className="row">
                    <h2>
                      <Sparkles />
                      Operational insights
                    </h2>
                    <button
                      className="text"
                      aria-label="Intelligence"
                      onClick={() => go(4)}
                    >
                      <ArrowUpRight />
                    </button>
                  </div>
                  {[
                    [
                      "Delivery wait leads at " + max.wait.toFixed(1) + "h",
                      "Review supplier schedules",
                      4,
                    ],
                    [
                      "Finance queue · " + fin.wait.toFixed(1) + "h average",
                      "Review the approval queue",
                      4,
                    ],
                    [
                      "Missing information · " +
                        live.filter((r) => r.state === "Needs info").length,
                      "Check outstanding evidence",
                      2,
                    ],
                  ].map(([k, v, to], i) => {
                    const Icon = [Box, Clock3, FileText][i];
                    return (
                      <button key={i} onClick={() => go(+to)}>
                        <span className="square">
                          <Icon />
                        </span>
                        <div>
                          {k}
                          <small>{v}</small>
                        </div>
                        <ChevronRight />
                      </button>
                    );
                  })}
                </section>
              </div>
              <section className="flat">
                <div className="row">
                  <h2>Recent workflows</h2>
                  <button className="text" onClick={() => go(2)}>
                    View all <ArrowRight />
                  </button>
                </div>
                {table(items.slice(0, 5))}
              </section>
            </>
          )}
          {page === 1 && (
            <div className="split">
              <section className="list">
                {search}
                {c.inbox.map(
                  (m, i) =>
                    match(m.from + m.subject + m.id) && (
                      <button
                        className={form.id === m.id ? "selected" : ""}
                        onClick={() => open(i + 1)}
                        key={m.id}
                      >
                        <span className="avatar">{initials(m.from)}</span>
                        <div>
                          {m.subject}
                          <small>
                            {m.from} · {m.id}
                          </small>
                        </div>
                        {items.some((r) => r.id === m.id) ? (
                          <Check />
                        ) : (
                          <ChevronRight />
                        )}
                      </button>
                    ),
                )}
              </section>
              {fields()}
            </div>
          )}
          {page === 2 && current && detail(current)}
          {(page === 3 || (page === 2 && !current)) && (
            <section>
              {search}
              {table(
                (page === 3 ? review : items).filter((r) =>
                  match(
                    [
                      r.owner,
                      r.id,
                      r.title,
                      r.dept,
                      r.state,
                      name(r.owner),
                    ].join(" "),
                  ),
                ),
              )}
            </section>
          )}
          {page === 4 && (
            <>
              <div className="pair">
                <section>
                  <h2>Where time is lost</h2>
                  <p>Average elapsed waiting time · hours</p>
                  {c.stages.map((s) => (
                    <div key={s.step} className="rank">
                      <b>{s.step}</b>
                      <div>
                        <i style={{ width: (s.wait / max.wait) * 100 + "%" }} />
                      </div>
                      {s.wait.toFixed(2)}
                    </div>
                  ))}
                </section>
                <section>
                  <h2>Recommended actions</h2>
                  <div className="info">
                    <b>Review supplier schedules</b>
                    <p>
                      Delivery waits average {max.wait.toFixed(2)} hours across{" "}
                      {max.count} cases. Compare dispatch commitments before
                      placing the next order.
                    </p>
                  </div>
                  <div className="info">
                    <b>Schedule daily finance reviews</b>
                    <p>
                      Finance approvals wait {fin.wait.toFixed(2)} hours for{" "}
                      {fin.work.toFixed(2)} hours of processing across{" "}
                      {fin.count} steps. Test a daily review queue and compare
                      wait times.
                    </p>
                  </div>
                  <p>
                    Waiting ends when work starts. These are elapsed hours,
                    including weekends. Working-day deadlines are tracked
                    separately.
                  </p>
                </section>
              </div>
              <Chart db={c} />
            </>
          )}
          {page === 5 && (
            <>
              {search}
              {logs()}
            </>
          )}
          {page === 6 && (
            <section>
              {search}
              {c.policies.filter(match).map((s) => (
                <details key={s}>
                  <summary>{s.split("\n")[0]}</summary>
                  <p style={{ whiteSpace: "pre-line" }}>
                    {s.slice(s.indexOf("\n"))}
                  </p>
                </details>
              ))}
            </section>
          )}
          {page === 7 && (
            <>
              {search}
              <div className="pair">
                <section>
                  <h2>Employees</h2>
                  {c.people
                    .filter((e) => match(Object.values(e).join(" ")))
                    .map((e) => (
                      <div className="event" key={e.id}>
                        <span className="avatar">{initials(e.name)}</span>
                        <div>
                          {e.name}
                          <small>
                            {e.department} · {e.role}
                          </small>
                          {e.on_leave_from && (
                            <small>
                              Leave {e.on_leave_from} to {e.on_leave_to} ·{" "}
                              {name(e.delegate)}
                            </small>
                          )}
                        </div>
                      </div>
                    ))}
                </section>
                <div>
                  <section>
                    <h2>Suppliers</h2>
                    {c.vendors
                      .filter((v) => match(v.name))
                      .map((v) => (
                        <div key={v.id} className="row line">
                          {v.name}
                          {badge(
                            d.approved.includes(v.id) ? "approved" : v.status,
                          )}
                        </div>
                      ))}
                  </section>
                  <section>
                    <h2>Budgets remaining</h2>
                    {Object.entries(d.balance).map(([k, v]) => (
                      <div className="row line" key={k}>
                        {k}
                        <b>{money(v)}</b>
                      </div>
                    ))}
                  </section>
                </div>
              </div>
            </>
          )}
          {page === 8 && (
            <>
              <section>
                <h2>Business clock · {d.day}</h2>
                <p>
                  Monday to Friday · remind on day 2 and escalate on day 3.
                  Urgent tasks use days 1 and 2.
                </p>
                {advance}
              </section>
              <section>
                <h2>Start a scenario</h2>
                <p>
                  Choose a fresh workspace below to replay processed emails.
                  Samples use the current simulated date.
                </p>
                <div className="two">
                  {[1, 5, 9, 10, 3, 11, 2, 31].map((i) => (
                    <button key={i} onClick={() => open(i)}>
                      {c.inbox[i - 1].id} · {c.inbox[i - 1].subject}
                      <ArrowRight />
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h2>Reset this demo</h2>
                <p>
                  Start empty on 3 Nov for purchases or 10 Nov for delegate
                  routing. Restoring samples loads eight simulated requests.
                </p>
                <div className="actions">
                  {[
                    "2026-11-03",
                    "2026-11-10",
                    "2026-12-01",
                    "Restore samples",
                  ].map((date) => (
                    <button
                      key={date}
                      onClick={() =>
                        confirm(
                          "Replace this browser’s demo and all of its actions?",
                        ) &&
                        (date.startsWith("2")
                          ? send("reset", { date })
                          : send("sample"))
                      }
                    >
                      {date}
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {page === 9 && (
            <section>
              <h2>Demo workspace</h2>
              <p>Storage · {storage}</p>
              <p>
                {c.people.length} employees · {c.inbox.length} samples ·{" "}
                {c.registered} registered vendors · {c.policies.length} policies
              </p>
              <p>
                AI Inbox uses a local intent classifier unless OpenRouter is
                configured on the server. Use fictional text only.
              </p>
              <label>
                Optional hosted AI access code
                <input
                  value={code}
                  type="password"
                  onChange={(e) => key(e.target.value)}
                />
              </label>
              <p>
                Role switching simulates employee identities. Orders and
                messages are recorded in this demo only.
              </p>
            </section>
          )}
        </article>
      </main>
    </div>
  );
}
