import { Hono } from "hono";
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";

import { db } from "@/db/db";
import {
  account,
  category,
  insertTransactionSchema,
  transaction,
} from "@/db/schema";
import { z } from "zod";
import { parse, subDays } from "date-fns";

const app = new Hono()
  .get(
    "/",
    clerkMiddleware(),
    zValidator(
      "query",
      z.object({
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        accountId: z.string().optional(),
      })
    ),
    async (c) => {
      const auth = getAuth(c);
      const { fromDate, toDate, accountId } = c.req.valid("query");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const defaultToDate = new Date();
      const defaultFromDate = subDays(defaultToDate, 30);

      const startDate = fromDate
        ? parse(fromDate, "yyyy-MM-dd", new Date())
        : defaultFromDate;
      const endDate = toDate
        ? parse(toDate, "yyyy-MM-dd", new Date())
        : defaultToDate;

      const data = await db
        .select({
          id: transaction.id,
          accountId: account.id,
          accountName: account.name,
          categoryId: category.id,
          categoryName: category.name,
          payee: transaction.payee,
          amount: transaction.amount,
          notes: transaction.notes,
          date: transaction.date,
        })
        .from(transaction)
        .innerJoin(account, eq(transaction.accountId, account.id))
        .leftJoin(category, eq(transaction.categoryId, category.id))
        .where(
          and(
            accountId ? eq(transaction.accountId, accountId) : undefined,
            eq(account.userId, auth.userId),
            gte(transaction.date, startDate),
            lte(transaction.date, endDate)
          )
        )
        .orderBy(desc(transaction.date));

      return c.json({
        data,
      });
    }
  )
  .get(
    "/:id",
    clerkMiddleware(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = getAuth(c);
      const { id } = c.req.valid("param");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const [data] = await db
        .select({
          id: transaction.id,
          accountId: account.id,
          categoryId: transaction.categoryId,
          payee: transaction.payee,
          amount: transaction.amount,
          notes: transaction.notes,
          date: transaction.date,
        })
        .from(transaction)
        .innerJoin(account, eq(transaction.accountId, account.id))
        .where(and(eq(transaction.id, id), eq(account.userId, auth.userId)))
        .orderBy(desc(transaction.date));

      if (!data) {
        return c.json({ error: "Account not found" }, 404);
      }

      return c.json({ data });
    }
  )
  .post(
    "/",
    clerkMiddleware(),
    zValidator("json", insertTransactionSchema),
    async (c) => {
      const auth = getAuth(c);
      const values = c.req.valid("json");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const [data] = await db
        .insert(transaction)
        .values({ ...values })
        .returning();

      return c.json({ data }, 201);
    }
  )
  .post(
    "/bulk-create",
    clerkMiddleware(),
    zValidator("json", z.array(insertTransactionSchema)),
    async (c) => {
      const auth = getAuth(c);
      const values = c.req.valid("json");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const data = await db
        .insert(transaction)
        .values(values.map((value) => ({ ...value })))
        .returning();

      return c.json({ data }, 201);
    }
  )
  .post(
    "/bulk-delete",
    clerkMiddleware(),
    zValidator("json", z.object({ ids: z.array(z.string()) })),
    async (c) => {
      const auth = getAuth(c);
      const values = c.req.valid("json");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const transactionsToDelete = db.$with("transactions_to_delete").as(
        db
          .select({ id: transaction.id })
          .from(transaction)
          .innerJoin(account, eq(transaction.accountId, account.id))
          .where(
            and(
              eq(account.userId, auth.userId),
              inArray(transaction.id, values.ids)
            )
          )
      );

      const data = await db
        .with(transactionsToDelete)
        .delete(transaction)
        .where(
          inArray(
            transaction.id,
            db
              .select({ id: transactionsToDelete.id })
              .from(transactionsToDelete)
          )
        )
        .returning({ id: transaction.id });

      return c.json({ data });
    }
  )
  .patch(
    "/:id",
    clerkMiddleware(),
    zValidator("param", z.object({ id: z.string() })),
    zValidator("json", insertTransactionSchema),
    async (c) => {
      const auth = getAuth(c);
      const { id } = c.req.valid("param");
      const values = c.req.valid("json");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const transactionsToUpdate = db.$with("transactions_to_update").as(
        db
          .select({ id: transaction.id })
          .from(transaction)
          .innerJoin(account, eq(transaction.accountId, account.id))
          .where(and(eq(account.userId, auth.userId), eq(transaction.id, id)))
      );

      const [data] = await db
        .with(transactionsToUpdate)
        .update(transaction)
        .set(values)
        .where(
          inArray(
            transaction.id,
            db
              .select({ id: transactionsToUpdate.id })
              .from(transactionsToUpdate)
          )
        )
        .returning({ id: transaction.id });

      if (!data) {
        return c.json({ error: "Transaction not found" }, 404);
      }

      return c.json({ data });
    }
  )
  .delete(
    "/:id",
    clerkMiddleware(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = getAuth(c);
      const { id } = c.req.valid("param");

      if (!auth?.userId) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const transactionsToDelete = db.$with("transactions_to_delete").as(
        db
          .select({ id: transaction.id })
          .from(transaction)
          .innerJoin(account, eq(transaction.accountId, account.id))
          .where(and(eq(account.userId, auth.userId), eq(transaction.id, id)))
      );

      const [data] = await db
        .with(transactionsToDelete)
        .delete(transaction)
        .where(
          inArray(
            transaction.id,
            db
              .select({ id: transactionsToDelete.id })
              .from(transactionsToDelete)
          )
        )
        .returning();

      if (!data) {
        return c.json({ error: "Account not found" }, 404);
      }

      return c.json({ data });
    }
  );

export default app;
