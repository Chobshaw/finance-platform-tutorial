import { createInsertSchema } from "drizzle-zod";
import { relations, sql } from "drizzle-orm";
import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { z } from "zod";

export const account = pgTable("account", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  plaidId: text("plaid_id"),
  name: text("name").notNull(),
  userId: text("user_id").notNull(),
});

export const accountRelations = relations(account, ({ many }) => ({
  transactions: many(transaction),
}));

export const insertAccountSchema = createInsertSchema(account);

export const category = pgTable("category", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  plaidId: text("plaid_id"),
  name: text("name").notNull(),
  userId: text("user_id").notNull(),
});

export const categoryRelations = relations(category, ({ many }) => ({
  transactions: many(transaction),
}));

export const insertCategorySchema = createInsertSchema(category);

export const transaction = pgTable("transaction", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  amount: integer("amount").notNull(),
  payee: text("payee").notNull(),
  notes: text("notes"),
  date: timestamp("date", { mode: "date", withTimezone: true }).notNull(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => account.id, { onDelete: "cascade" }),
  categoryId: uuid("category_id").references(() => category.id, {
    onDelete: "set null",
  }),
});

export const transactionRelations = relations(transaction, ({ one }) => ({
  account: one(account, {
    fields: [transaction.accountId],
    references: [account.id],
  }),
  category: one(category, {
    fields: [transaction.categoryId],
    references: [category.id],
  }),
}));

export const insertTransactionSchema = createInsertSchema(transaction, {
  date: z.coerce.date(),
}).omit({ id: true });
