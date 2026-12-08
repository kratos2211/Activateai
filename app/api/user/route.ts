import { NextResponse } from "next/server";
import { prisma, getUser } from "@/lib/prisma";

export async function GET() {
  try { return NextResponse.json(await getUser()); }
  catch { return NextResponse.json({ error: "Database unavailable. Run `npm run db:migrate`." }, { status: 500 }); }
}

export async function POST(req: Request) {
  try {
    const { action } = await req.json();
    if (action !== "upgrade") return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    await getUser();
    return NextResponse.json(await prisma.user.update({ where: { id: "demo" }, data: { plan: "PRO" } }));
  } catch { return NextResponse.json({ error: "Could not update plan." }, { status: 500 }); }
}
