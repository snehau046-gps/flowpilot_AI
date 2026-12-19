import { NextRequest, NextResponse } from "next/server";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import postgres from "postgres";
import { data } from "../../../lib/data";
import { analyse } from "../../../lib/parser";
import { run, seed, Desk } from "../../../lib/engine";
export const runtime = "nodejs";
const sql = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL, {
      max: 1,
      prepare: false,
      idle_timeout: 10,
    })
  : null;
const portable = !sql && !!(process.env.VERCEL || process.env.SESSION_SECRET);
const storage = sql
  ? "PostgreSQL"
  : portable
    ? "Signed browser demo"
    : "SQLite";
const ddl =
  "CREATE TABLE IF NOT EXISTS flowpilot_demos (id TEXT PRIMARY KEY,rev INTEGER NOT NULL,body TEXT NOT NULL)";
function sign(body: string, id: string) {
  if (!process.env.SESSION_SECRET)
    throw Error("Set SESSION_SECRET or DATABASE_URL on this deployment.");
  return createHmac("sha256", process.env.SESSION_SECRET)
    .update(id + body)
    .digest("hex");
}
async function open(id: string, proof?: string) {
  const initial = seed();
  if (portable) {
    let desk = initial;
    if (proof) {
      const body = proof.slice(64);
      if (
        proof.length < 66 ||
        !timingSafeEqual(
          Buffer.from(proof.slice(0, 64), "ascii"),
          Buffer.from(sign(body, id)),
        )
      )
        throw Error("Session expired. Clear site data to restart this demo.");
      desk = JSON.parse(body);
    }
    return { desk, save: async () => true };
  }
  if (sql) {
    await sql.unsafe(ddl);
    await sql`INSERT INTO flowpilot_demos VALUES (${id},0,${JSON.stringify(initial)}) ON CONFLICT DO NOTHING`;
    const [row] = await sql`SELECT body from flowpilot_demos WHERE id=${id}`;
    return {
      desk: JSON.parse(row.body) as Desk,
      save: async (d: Desk) =>
        (
          await sql`UPDATE flowpilot_demos SET body=${JSON.stringify(d)}, rev=${d.rev} WHERE id=${id} AND rev=${d.rev - 1}`
        ).count === 1,
    };
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync("flowpilot.sqlite");
  db.exec(ddl);
  db.prepare("INSERT OR IGNORE INTO flowpilot_demos VALUES (?,0,?)").run(
    id,
    JSON.stringify(initial),
  );
  const desk = JSON.parse(
    String(
      db.prepare("SELECT body FROM flowpilot_demos WHERE id=?").get(id)?.body,
    ),
  ) as Desk;
  db.close();
  return {
    desk,
    save: async (d: Desk) => {
      const db = new DatabaseSync("flowpilot.sqlite");
      try {
        return (
          db
            .prepare(
              "UPDATE flowpilot_demos SET rev=?,body=? WHERE id=? AND rev=?",
            )
            .run(d.rev, JSON.stringify(d), id, d.rev - 1).changes === 1
        );
      } finally {
        db.close();
      }
    },
  };
}
export async function POST(req: NextRequest) {
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return new Response(null, { status: 403 });
    const raw = await req.text();
    if (raw.length > 2500000)
      throw Error("Demo is full. Reset before adding more.");
    const b = JSON.parse(raw);
    let id = req.cookies.get("fp-demo")?.value || "";
    if (!/^[a-f0-9-]{36}$/.test(id)) id = randomUUID();
    if (
      b.op === "analyse" &&
      typeof b.text === "string" &&
      b.text.length <= 3000
    ) {
      if (
        process.env.VERCEL &&
        process.env.OPENROUTER_API_KEY &&
        (!process.env.AI_ACCESS_CODE || b.code !== process.env.AI_ACCESS_CODE)
      ) {
        const { extract } = await import("../../../lib/parser");
        return NextResponse.json({ parsed: extract(b.text) });
      }
      return NextResponse.json({ parsed: await analyse(b.text) });
    }
    const { desk, save } = await open(
      id,
      typeof b.proof === "string" ? b.proof : undefined,
    );
    let focus;
    if (b.op !== "read") {
      if (desk.rev !== b.rev)
        throw Error("Workflow changed. Refresh before continuing.");
      focus = run(desk, b);
      desk.rev++;
      if (!(await save(desk)))
        throw Error("Concurrent update. Refresh before continuing.");
    }
    const body = JSON.stringify(desk);
    const response = NextResponse.json(
      {
        desk,
        catalog: b.op === "read" ? data : undefined,
        storage,
        focus,
        proof: portable ? sign(body, id) + body : undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set("fp-demo", id, {
      httpOnly: true,
      sameSite: "lax",
      secure: !!process.env.VERCEL,
      maxAge: 2592000,
      path: "/",
    });
    return response;
  } catch (e) {
    const msg =
      e instanceof Error &&
      e.constructor === Error &&
      !/postgres|password|connection/i.test(e.message)
        ? e.message
        : "Unable to process request. Check fields and storage settings.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
