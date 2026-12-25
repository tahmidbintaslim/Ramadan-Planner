// Daily-content review (/admin/daily-content). POST server functions behind authMiddleware (401 when signed out);
// admin rights and the input are checked inside the Impl on every call (src/server/daily-content-admin-impl.ts).
import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/server/auth-middleware";
import { callAuthed } from "@/server/call-authed";
import {
  listDailyContentImpl,
  reviewDailyContentImpl,
  saveDailyContentImpl,
} from "@/server/daily-content-admin-impl";
import type {
  DailyContentAdminDTO,
  DailyContentAdminResult,
  ReviewDailyContentInput,
  SaveDailyContentInput,
} from "./daily-content-admin-schemas";

const listFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(({ context }) => listDailyContentImpl(context.userId));

const saveFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => input)
  .handler(({ data, context }) => saveDailyContentImpl(context.userId, data));

const reviewFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => input)
  .handler(({ data, context }) => reviewDailyContentImpl(context.userId, data));

export async function listDailyContentAction(): Promise<DailyContentAdminResult<DailyContentAdminDTO[]>> {
  return callAuthed(() => listFn());
}

export async function saveDailyContentAction(
  input: SaveDailyContentInput,
): Promise<DailyContentAdminResult<DailyContentAdminDTO>> {
  return callAuthed(() => saveFn({ data: input }));
}

export async function reviewDailyContentAction(
  input: ReviewDailyContentInput,
): Promise<DailyContentAdminResult<DailyContentAdminDTO>> {
  return callAuthed(() => reviewFn({ data: input }));
}
