import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { getUserCompliance } from "../db";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

const requireCompliance = t.middleware(async opts => {
  const path = Array.isArray(opts.path) ? opts.path.join(".") : String(opts.path);
  if (path === "auth.compliance" || path === "auth.completeCompliance") return opts.next();
  if (!opts.ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  const compliance = await getUserCompliance(opts.ctx.user.id);
  if (!compliance?.adultVerified || !compliance.emailVerified) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Conclua a confirmação de maioridade e identidade antes de usar esta operação." });
  }
  return opts.next();
});

export const protectedProcedure = t.procedure.use(requireUser).use(requireCompliance);

export const adminProcedure = t.procedure.use(requireUser).use(requireCompliance).use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
