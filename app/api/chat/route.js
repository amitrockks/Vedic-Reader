import { z } from "zod";
import { ReadingInput } from "../../../lib/context.js";
import { streamReading, errorResponse } from "../../../lib/reading.js";
import { guardedChat, loginRequired } from "../../../lib/billing/gate.js";
import { clientIp } from "../../../lib/auth/current-user.js";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = ReadingInput.extend({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(100000) }))
    .min(1)
    .max(40),
  part: z.number().int().min(1).max(4).optional(), // write only this part of the full reading
  fresh: z.boolean().optional(), // skip the saved answer and write a new one
});

export async function POST(request) {
  try {
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
    const { messages, part, fresh, ...input } = parsed.data;
    const last = messages[messages.length - 1];
    if (messages[0].role !== "user" || last.role !== "user" || last.content.length > 2000) {
      return Response.json({ error: "Invalid conversation." }, { status: 400 });
    }
    if (part && messages.length !== 1) return Response.json({ error: "Invalid conversation." }, { status: 400 });
    const run = (opts = {}) => streamReading(input, messages, undefined, part, { fresh, ...opts });
    if (!loginRequired()) return await run();
    return await guardedChat({ input, part, fresh, followUp: !part && messages.length > 1, run, ip: clientIp(request) });
  } catch (err) {
    return errorResponse(err);
  }
}
