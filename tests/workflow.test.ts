import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, seed, sample, run, Desk } from "../lib/engine";
import { extract } from "../lib/parser";
import { data } from "../lib/data";
const submit = (d: Desk, i: number, over = {}) => {
  run(d, {
    op: "add",
    input: { ...sample(i), confirmed: true, quotes: 3, ...over },
  });
  return d.items[0];
};
const approve = (d: Desk, id: string, actor: string, note = "") =>
  run(d, { op: "approve", id, actor, note });
test("all 31 emails import once and enter the engine", () => {
  const d = empty();
  for (let i = 1; i <= 31; i++) submit(d, i);
  assert.equal(d.items.length, 31);
  assert.match(d.items[0].answer, /R001/);
  assert.throws(() => submit(d, 1));
});
test("history and calculated elapsed waits", () => {
  assert.equal(data.events, 2475);
  assert.equal(data.cases, 300);
  assert.equal(data.stages[0].wait.toFixed(2), "75.74");
  assert.equal(data.stages[1].wait.toFixed(2), "72.38");
});
test("local extraction", () => {
  assert.equal(sample(8).total, 11200000);
  assert.equal(sample(20).qty, 10);
  assert.equal(extract("Buy four monitors at ₹28,000 each").total, 11200000);
  assert.equal(extract("Please order laptops for 2.5 lakh").total, 25000000);
  assert.equal(sample(18).qty, 1);
});
for (const [price, need, tier] of [
  [24999, 0, 1],
  [25000, 0, 1],
  [25001, 0, 1],
  [49999, 0, 1],
  [50000, 0, 1],
  [50001, 2, 1],
  [100000, 2, 1],
  [100001, 2, 2],
  [200000, 2, 2],
  [200001, 3, 2],
  [500000, 3, 2],
  [500001, 3, 3],
]) {
  test("threshold INR " + price, () => {
    const r = submit(empty(), 1, { total: price * 100 });
    assert.equal(r.need, need);
    assert.equal(r.steps.filter((s) => s.rule === "P-01").length, tier);
    if (price === 50000) assert.equal(r.state, "Manual review");
  });
}
test("sample R001 missing evidence, permissions, independent release, one debit", () => {
  const d = seed(),
    r = d.items[0];
  assert.equal(r.state, "Needs info");
  assert.throws(() => approve(d, r.id, "E01"));
  run(d, { op: "edit", actor: "E01", id: r.id, input: { ...r, quotes: 2 } });
  assert.throws(() => approve(d, r.id, "E01"));
  approve(d, r.id, "E05");
  assert.throws(() => approve(d, r.id, "E05"));
  approve(d, r.id, "E13");
  assert.equal(r.po, "PO-R001");
  assert.throws(() => approve(d, r.id, "E13"));
  assert.equal(d.balance.Engineering, 31000000);
});
test("split, rejection, aggregate", () => {
  const d = empty(),
    a = submit(d, 9),
    b = submit(d, 10);
  assert.equal(a.aggregate, 4400000);
  assert.equal(b.steps[0].label, "Split review");
  run(d, { op: "reject", actor: "E14", id: b.id, note: "Duplicate" });
  assert.equal(a.aggregate, 2200000);
});
test("urgent reminders, escalation, overdue and no duplicates", () => {
  const d = empty(),
    r = submit(d, 2, { urgent: true, reason: "Line down" });
  run(d, { op: "advance", days: 4 });
  assert.equal(d.events.filter((e) => e.action === "Reminder").length, 1);
  assert.equal(d.events.filter((e) => e.action === "Escalation").length, 1);
  assert.equal(r.state, "In review");
});
test("leave and self-approval conflict", () => {
  const d = empty();
  d.day = "2026-11-10";
  assert.equal(submit(d, 2).steps[0].actor, "E16");
  assert.equal(submit(d, 8).steps[0].actor, "E12");
});
test("vendor and security", () => {
  assert.equal(submit(empty(), 5).state, "Rejected");
  assert.equal(submit(empty(), 11).steps[0].label, "IT security");
  assert.equal(submit(empty(), 4).state, "Needs info");
  assert.equal(submit(empty(), 1, { vendor: "V09" }).state, "Needs info");
});
test("exception needs a written reason", () => {
  const d = empty(),
    r = submit(d, 3);
  assert.throws(() => approve(d, r.id, "E11"));
  approve(d, r.id, "E11", "Authorised demo exception");
  assert.equal(r.steps[r.at].actor, "E06");
});
test("self request cannot be approved by its originator", () => {
  const d = empty(),
    r = submit(d, 7);
  assert.throws(() => approve(d, r.id, "E05"));
  assert.equal(r.steps[0].actor, "E12");
});
test("new vendor onboarding includes procurement and finance", () => {
  const d = empty(),
    r = submit(d, 19, { documents: true });
  assert.equal(r.steps[0].actor, "E14");
  approve(d, r.id, "E14");
  assert.equal(d.approved.length, 0);
  approve(d, r.id, "E11");
  assert.ok(d.approved.includes(r.vendor));
});
test("normal escalation and clarification", () => {
  const d = empty(),
    r = submit(d, 2);
  run(d, { op: "advance", days: 3 });
  assert.equal(d.events.filter((e) => e.action === "Reminder").length, 1);
  assert.equal(d.events.filter((e) => e.action === "Escalation").length, 1);
  run(d, { op: "clarify", id: r.id, actor: "E05", note: "Please confirm." });
  assert.throws(() =>
    run(d, { op: "edit", id: r.id, actor: r.owner, input: r }),
  );
  run(d, { op: "edit", id: r.id, actor: r.owner, note: "Confirmed", input: r });
  assert.equal(r.state, "In review");
  assert.equal(r.waiting, 0);
});
