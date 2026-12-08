import { PrismaClient } from "@prisma/client";
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
export const FREE_RUNS = 3;
export const FREE_ROWS = 1000;
export const getUser = () => prisma.user.upsert({ where: { id: "demo" }, update: {}, create: { id: "demo" } });
