import { NextResponse } from "next/server";
import { z } from "zod";

export const jsonError = (error: string, status: number, extra?: object) =>
  NextResponse.json({ error, ...extra }, { status });

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export const isUuid = (value: string) => z.uuid().safeParse(value).success;
