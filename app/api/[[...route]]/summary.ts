import { db } from "@/db/db";
import { account, category, transaction } from "@/db/schema";
import { calculatePercentageChange, fillMissingDays } from "@/lib/utils";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";
import { zValidator } from "@hono/zod-validator";
import { differenceInDays, parse, subDays, toDate } from "date-fns";
import { and, desc, eq, gte, lt, lte, sql, sum } from "drizzle-orm";
import { Hono } from "hono";
import { difference } from "next/dist/build/utils";
import z from "zod";

const app = new Hono().get(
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

    const periodLength = differenceInDays(endDate, startDate) + 1;
    const lastPeriodStartDate = subDays(startDate, periodLength);
    const lastPeriodEndDate = subDays(endDate, periodLength);

    async function fetchFinancialData(
      userId: string,
      startDate: Date,
      endDate: Date
    ) {
      return await db
        .select({
          income:
            sql`SUM(CASE WHEN ${transaction.amount} >= 0 THEN ${transaction.amount} ELSE 0 END)`.mapWith(
              Number
            ),
          expenses:
            sql`SUM(CASE WHEN ${transaction.amount} < 0 THEN ${transaction.amount} ELSE 0 END)`.mapWith(
              Number
            ),
          remaining: sum(transaction.amount).mapWith(Number),
        })
        .from(transaction)
        .innerJoin(account, eq(transaction.accountId, account.id))
        .where(
          and(
            accountId ? eq(transaction.accountId, accountId) : undefined,
            eq(account.userId, userId),
            gte(transaction.date, startDate),
            lte(transaction.date, endDate)
          )
        );
    }

    const [currentPeriod] = await fetchFinancialData(
      auth.userId,
      startDate,
      endDate
    );
    const [lastPeriod] = await fetchFinancialData(
      auth.userId,
      lastPeriodStartDate,
      lastPeriodEndDate
    );
    const incomeChange = calculatePercentageChange(
      lastPeriod.income,
      currentPeriod.income
    );
    const expensesChange = calculatePercentageChange(
      lastPeriod.expenses,
      currentPeriod.expenses
    );
    const remainingChange = calculatePercentageChange(
      lastPeriod.remaining,
      currentPeriod.remaining
    );

    const categories = await db
      .select({
        name: category.name,
        value: sql`SUM(${transaction.amount})`.mapWith(Number),
      })
      .from(transaction)
      .innerJoin(account, eq(transaction.accountId, account.id))
      .innerJoin(category, eq(transaction.categoryId, category.id))
      .where(
        and(
          accountId ? eq(transaction.accountId, accountId) : undefined,
          eq(account.userId, auth.userId),
          lt(transaction.amount, 0),
          gte(transaction.date, startDate),
          lte(transaction.date, endDate)
        )
      )
      .groupBy(category.name)
      .orderBy(desc(sql`SUM(${transaction.amount})`));

    const topCategories = categories.slice(0, 3);
    const otherCategories = categories.slice(3);
    const otherCategoriesSum = otherCategories.reduce(
      (sum, category) => sum + category.value,
      0
    );

    const finalCategories = topCategories;
    if (otherCategoriesSum > 0) {
      finalCategories.push({
        name: "Other",
        value: otherCategoriesSum,
      });
    }

    const activeDays = await db
      .select({
        date: transaction.date,
        income:
          sql`SUM(CASE WHEN ${transaction.amount} >= 0 THEN ${transaction.amount} ELSE 0 END)`.mapWith(
            Number
          ),
        expenses:
          sql`SUM(CASE WHEN ${transaction.amount} < 0 THEN ABS(${transaction.amount}) ELSE 0 END)`.mapWith(
            Number
          ),
      })
      .from(transaction)
      .innerJoin(account, eq(transaction.accountId, account.id))
      .where(
        and(
          accountId ? eq(transaction.accountId, accountId) : undefined,
          eq(account.userId, auth.userId),
          gte(transaction.date, startDate),
          lte(transaction.date, endDate)
        )
      )
      .groupBy(transaction.date)
      .orderBy(transaction.date);

    const days = fillMissingDays(activeDays, startDate, endDate);

    return c.json({
      data: {
        remainingAmount: currentPeriod.remaining,
        remainingChange: remainingChange,
        incomeAmount: currentPeriod.income,
        incomeChange: incomeChange,
        expensesAmount: currentPeriod.expenses,
        expensesChange: expensesChange,
        categories: finalCategories,
        days: days,
      },
    });
  }
);

export default app;
