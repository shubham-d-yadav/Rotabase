import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ ok: true, service: "rotabase", db: "connected" });
  } catch {
    return NextResponse.json({ ok: false, service: "rotabase", db: "error" }, { status: 503 });
  }
}
