import {
  pgTable, uuid, text, boolean, timestamp, integer, bigint, numeric, date, jsonb,
  primaryKey, uniqueIndex, index,
} from "drizzle-orm/pg-core";

/* Money is numeric(14,2); quantities and per-piece costs are numeric(14,4). Stock is always counted in pieces. */
const money = (name: string) => numeric(name, { precision: 14, scale: 2, mode: "number" });
const qty4 = (name: string) => numeric(name, { precision: 14, scale: 4, mode: "number" });
const id = () => uuid("id").primaryKey().defaultRandom();
const orgId = () => uuid("org_id").notNull().references(() => organizations.id, { onDelete: "cascade" });
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- Tenancy, users, access ---------- */

export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  /* Platform (owner console) fields: ACTIVE | SUSPENDED; plan and notes are free text kept by the platform owner. */
  status: text("status").$type<"ACTIVE" | "SUSPENDED">().notNull().default("ACTIVE"),
  plan: text("plan").notNull().default("Trial"),
  notes: text("notes").notNull().default(""),
  statusReason: text("status_reason").notNull().default(""),
  statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
  statusChangedBy: text("status_changed_by"),
  createdAt: created(),
});

export const roles = pgTable("roles", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
  permissions: text("permissions").array().notNull().default([]),
  accessFrom: text("access_from"), // HH:MM, null = any time
  accessTo: text("access_to"),
  createdAt: created(),
}, (t) => [uniqueIndex("roles_org_name").on(t.orgId, t.name)]);

export const users = pgTable("users", {
  id: id(),
  orgId: orgId(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  roleId: uuid("role_id").references(() => roles.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [uniqueIndex("users_email").on(t.email)]);

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the cookie token
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: created(),
});

/* Failed sign-in counters for lockout. key is "email:<address>" or "ip:<address>". */
export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  firstAt: timestamp("first_at", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

/* One-time password reset links; id is the sha256 of the emailed token. */
export const passwordResets = pgTable("password_resets", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: created(),
});

/* Per-organization document number counters (never reused). */
export const counters = pgTable("counters", {
  orgId: orgId(),
  key: text("key").notNull(),
  value: bigint("value", { mode: "number" }).notNull(),
}, (t) => [primaryKey({ columns: [t.orgId, t.key] })]);

/* ---------- Company setup ---------- */

export type InvoiceAppearance = {
  titleCash: string; titleSales: string;
  batch: boolean; bonus: boolean; disc: boolean; vat: boolean; due: boolean; ref: boolean;
  outstanding: boolean; sigs: boolean;
  terms: string[]; sig: string[];
};
export type PaymentDetails = { bank: string; accName: string; accNo: string; paybill: string; paybillAcc: string };
export type PriceFormula = { basis: "avg" | "last"; minX: number; wsX: number; maxX: number };

export const companyProfiles = pgTable("company_profiles", {
  orgId: uuid("org_id").primaryKey().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kraPin: text("kra_pin").notNull().default(""),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  pobox: text("pobox").notNull().default(""),
  address: text("address").notNull().default(""),
  web: text("web").notNull().default(""),
  logo: text("logo").notNull().default(""), // PNG data URL, at most 320 px
  closedTo: date("closed_to"), // transactions closed up to (period lock)
  invoice: jsonb("invoice").$type<InvoiceAppearance>().notNull(),
  payment: jsonb("payment").$type<PaymentDetails>().notNull(),
  priceFormula: jsonb("price_formula").$type<PriceFormula>().notNull(),
});

export const salesReps = pgTable("sales_reps", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  target: money("target").notNull().default(0),
}, (t) => [uniqueIndex("sales_reps_org_name").on(t.orgId, t.name)]);

/* ---------- Inventory ---------- */

export const items = pgTable("items", {
  id: id(),
  orgId: orgId(),
  code: text("code").notNull(),
  barcode: text("barcode").notNull().default(""),
  description: text("description").notNull(),
  ingredient: text("ingredient").notNull().default(""),
  packSize: qty4("pack_size").notNull().default(1), // pieces per pack
  subgroup: text("subgroup").notNull().default("Pharmaceutical"),
  taxCode: text("tax_code").notNull().default("VAT 0 %"),
  retailPrice: money("retail_price").notNull().default(0), // all prices per pack
  tradePrice: money("trade_price").notNull().default(0),
  wholesalePrice: money("wholesale_price").notNull().default(0),
  minPrice: money("min_price").notNull().default(0),
  maxPrice: money("max_price").notNull().default(0),
  lastCost: qty4("last_cost").notNull().default(0), // per piece
  avgCost: qty4("avg_cost").notNull().default(0), // per piece
  inclusive: boolean("inclusive").notNull().default(false),
  physical: boolean("physical").notNull().default(true),
  controlled: boolean("controlled").notNull().default(false),
  blocked: boolean("blocked").notNull().default(false),
  createdAt: created(),
}, (t) => [uniqueIndex("items_org_code").on(t.orgId, t.code), index("items_org_desc").on(t.orgId, t.description)]);

/*
 * The stock ledger. Posted rows make up stock on hand (IN adds, OUT removes, in pieces).
 * Manual inventory journals live here as unposted rows until they are posted.
 */
export const stockMovements = pgTable("stock_movements", {
  id: id(),
  orgId: orgId(),
  no: bigint("no", { mode: "number" }).notNull(),
  date: date("date").notNull(),
  itemId: uuid("item_id").notNull().references(() => items.id),
  io: text("io").$type<"IN" | "OUT">().notNull(),
  qty: qty4("qty").notNull(), // pieces, always > 0
  enteredQty: qty4("entered_qty"), // manual journals: quantity as typed, with pw
  pw: text("pw").$type<"W" | "P">().notNull().default("W"),
  unitCost: qty4("unit_cost").notNull().default(0), // per piece
  total: money("total").notNull().default(0),
  price: qty4("price"),
  batch: text("batch").notNull().default(""),
  expiry: text("expiry").notNull().default(""), // YYYY-MM or YYYY-MM-DD, '' = none
  docType: text("doc_type").notNull(), // PURCHASE, CASH_INV, SALES_INV, CREDIT_NOTE, GOODS_RETURNED, EXPIRED, EXCESS, STOCK_TAKE
  docId: uuid("doc_id"),
  docNo: text("doc_no").notNull().default(""),
  reference: text("reference").notNull().default(""),
  note: text("note").notNull().default(""),
  partyName: text("party_name").notNull().default(""),
  userName: text("user_name").notNull().default(""),
  posted: boolean("posted").notNull().default(false),
  postedByName: text("posted_by_name"),
  postedAt: timestamp("posted_at", { withTimezone: true }),
  createdAt: created(),
}, (t) => [
  index("sm_org_item").on(t.orgId, t.itemId, t.posted),
  index("sm_org_doc").on(t.orgId, t.docId),
  index("sm_org_date").on(t.orgId, t.date),
]);

export const stockTakes = pgTable("stock_takes", {
  id: id(),
  orgId: orgId(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  description: text("description").notNull().default(""),
  subgroup: text("subgroup"), // null = all items
  status: text("status").$type<"COUNTING" | "POSTED" | "CANCELLED">().notNull().default("COUNTING"),
  createdByName: text("created_by_name").notNull(),
  postedByName: text("posted_by_name"),
  postedAt: timestamp("posted_at", { withTimezone: true }),
  createdAt: created(),
});

export const stockTakeLines = pgTable("stock_take_lines", {
  id: id(),
  orgId: orgId(),
  stockTakeId: uuid("stock_take_id").notNull().references(() => stockTakes.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id),
  batch: text("batch").notNull().default(""),
  expiry: text("expiry").notNull().default(""),
  systemQty: qty4("system_qty").notNull(),
  countedQty: qty4("counted_qty"),
  countedByName: text("counted_by_name"),
}, (t) => [index("stl_take").on(t.stockTakeId)]);

/* ---------- Parties ---------- */

export const customers = pgTable("customers", {
  id: id(),
  orgId: orgId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  county: text("county").notNull().default(""),
  town: text("town").notNull().default(""),
  category: text("category").notNull().default("RETAIL CUSTOMERS"),
  creditLimit: money("credit_limit").notNull().default(0), // 0 = no credit allowed
  payTerm: text("pay_term").notNull().default("Cash on Delivery"),
  openingBalance: money("opening_balance").notNull().default(0),
  pin: text("pin").notNull().default(""),
  blocked: boolean("blocked").notNull().default(false),
  registered: boolean("registered").notNull().default(true),
  customerType: text("customer_type").$type<"cash" | "sales">().notNull().default("cash"),
  createdAt: created(),
}, (t) => [uniqueIndex("customers_org_code").on(t.orgId, t.code)]);

export const suppliers = pgTable("suppliers", {
  id: id(),
  orgId: orgId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull().default("Trade Creditors"),
  email: text("email").notNull().default(""),
  phone: text("phone").notNull().default(""),
  country: text("country").notNull().default("Kenya"),
  town: text("town").notNull().default(""),
  currency: text("currency").notNull().default("Kshs"),
  creditLimit: money("credit_limit").notNull().default(0),
  openingBalance: money("opening_balance").notNull().default(0),
  pin: text("pin").notNull().default(""),
  blocked: boolean("blocked").notNull().default(false),
  createdAt: created(),
}, (t) => [uniqueIndex("suppliers_org_code").on(t.orgId, t.code)]);

/* ---------- Sales documents ---------- */

export type SalesKind = "QUOTE" | "CASH_INV" | "SALES_INV" | "CREDIT_NOTE" | "DELIVERY_NOTE";
export type DocStatus = "DRAFT" | "POSTED";

const posting = {
  status: text("status").$type<DocStatus>().notNull().default("DRAFT"),
  createdByName: text("created_by_name").notNull(),
  postedByName: text("posted_by_name"),
  postedAt: timestamp("posted_at", { withTimezone: true }),
  createdAt: created(),
};

export const salesDocs = pgTable("sales_docs", {
  id: id(),
  orgId: orgId(),
  kind: text("kind").$type<SalesKind>().notNull(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  time: text("time"), // HH:MM when posted
  customerId: uuid("customer_id").references(() => customers.id),
  customerName: text("customer_name").notNull(),
  salesRep: text("sales_rep").notNull().default(""),
  reference: text("reference").notNull().default(""),
  orderNo: text("order_no").notNull().default(""),
  payTerm: text("pay_term").notNull().default("Cash on Delivery"),
  pricing: text("pricing").$type<"WHOLESALE" | "RETAIL">().notNull().default("WHOLESALE"),
  cuNo: text("cu_no").notNull().default(""),
  method: text("method").notNull().default("Cash"),
  tendered: money("tendered"),
  amount: money("amount").notNull().default(0),
  expiry: date("expiry"), // quotation valid until
  comments: text("comments").notNull().default(""),
  reason: text("reason").notNull().default(""), // credit note reason / delivery notes
  deliveredBy: text("delivered_by").notNull().default(""),
  sourceDocId: uuid("source_doc_id"), // quotation for invoices, invoice for delivery notes
  printed: integer("printed").notNull().default(0),
  ...posting,
}, (t) => [
  uniqueIndex("sales_docs_org_kind_no").on(t.orgId, t.kind, t.no),
  index("sales_docs_org_kind_date").on(t.orgId, t.kind, t.date),
  index("sales_docs_customer").on(t.orgId, t.customerId),
]);

export const salesDocLines = pgTable("sales_doc_lines", {
  id: id(),
  orgId: orgId(),
  docId: uuid("doc_id").notNull().references(() => salesDocs.id, { onDelete: "cascade" }),
  lineNo: integer("line_no").notNull(),
  itemId: uuid("item_id").notNull().references(() => items.id),
  code: text("code").notNull(),
  name: text("name").notNull(),
  packSize: qty4("pack_size").notNull().default(1),
  pw: text("pw").$type<"W" | "P">().notNull().default("W"),
  qty: qty4("qty").notNull(),
  bonus: qty4("bonus").notNull().default(0),
  price: qty4("price").notNull().default(0), // per line unit (pack for W, piece for P)
  discPct: numeric("disc_pct", { precision: 7, scale: 2, mode: "number" }).notNull().default(0),
  vatPct: numeric("vat_pct", { precision: 7, scale: 2, mode: "number" }).notNull().default(0),
  requested: qty4("requested"), // quantity ordered on the source quotation
  rx: text("rx").notNull().default(""), // prescription label directions
  batch: text("batch").notNull().default(""),
  expiry: text("expiry").notNull().default(""),
  unitCost: qty4("unit_cost"), // per piece, set when posted
  sourceLineId: uuid("source_line_id"), // credit note / delivery note -> invoice line
}, (t) => [index("sdl_doc").on(t.docId), index("sdl_source").on(t.sourceLineId)]);

/* ---------- Purchase documents ---------- */

export type PurchaseKind = "SUP_INV" | "GOODS_RET";
export type BatchSplit = { batch: string; expiry: string; qty: number };

export const purchaseDocs = pgTable("purchase_docs", {
  id: id(),
  orgId: orgId(),
  kind: text("kind").$type<PurchaseKind>().notNull(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  time: text("time"),
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  supplierName: text("supplier_name").notNull(),
  payDue: date("pay_due"),
  supplierDate: date("supplier_date"),
  orderNo: text("order_no").notNull().default(""),
  reference: text("reference").notNull().default(""),
  grn: text("grn").notNull().default(""),
  purchaseCode: text("purchase_code").notNull().default("PURCHASE-LOCAL"),
  cuNo: text("cu_no").notNull().default(""),
  comments: text("comments").notNull().default(""),
  currency: text("currency").notNull().default("Kshs"),
  exchRate: numeric("exch_rate", { precision: 14, scale: 4, mode: "number" }),
  amount: money("amount").notNull().default(0),
  ...posting,
}, (t) => [
  uniqueIndex("purchase_docs_org_kind_no").on(t.orgId, t.kind, t.no),
  index("purchase_docs_supplier").on(t.orgId, t.supplierId),
]);

export const purchaseDocLines = pgTable("purchase_doc_lines", {
  id: id(),
  orgId: orgId(),
  docId: uuid("doc_id").notNull().references(() => purchaseDocs.id, { onDelete: "cascade" }),
  lineNo: integer("line_no").notNull(),
  itemId: uuid("item_id").notNull().references(() => items.id),
  code: text("code").notNull(),
  name: text("name").notNull(),
  packSize: qty4("pack_size").notNull().default(1),
  pw: text("pw").$type<"W" | "P">().notNull().default("W"),
  qty: qty4("qty").notNull(), // supplier invoice: packs; goods returned: pieces
  bonus: qty4("bonus").notNull().default(0),
  price: qty4("price").notNull().default(0), // supplier invoice: per pack; goods returned: per piece
  discPct: numeric("disc_pct", { precision: 7, scale: 2, mode: "number" }).notNull().default(0),
  vatPct: numeric("vat_pct", { precision: 7, scale: 2, mode: "number" }).notNull().default(0),
  batches: jsonb("batches").$type<BatchSplit[]>().notNull().default([]), // supplier invoice receipt split (pieces)
  batch: text("batch").notNull().default(""), // goods returned
  expiry: text("expiry").notNull().default(""),
  unitCost: qty4("unit_cost"),
  sourceLineId: uuid("source_line_id"), // goods returned -> supplier invoice line
}, (t) => [index("pdl_doc").on(t.docId), index("pdl_source").on(t.sourceLineId)]);

/* ---------- Cashbook ---------- */

export const cashbookAccounts = pgTable("cashbook_accounts", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  accountNo: text("account_no").notNull().default(""),
  type: text("type").$type<"CASH" | "BANK" | "MOBILE_MONEY">().notNull().default("BANK"),
  openingBalance: money("opening_balance").notNull().default(0),
  createdAt: created(),
}, (t) => [uniqueIndex("cashbook_org_name").on(t.orgId, t.name)]);

/* Customer receipts and supplier payments. */
export const cashTransactions = pgTable("cash_transactions", {
  id: id(),
  orgId: orgId(),
  kind: text("kind").$type<"RECEIPT" | "PAYMENT">().notNull(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  cashbookId: uuid("cashbook_id").references(() => cashbookAccounts.id),
  partyType: text("party_type").$type<"Customer" | "Supplier" | "Other">().notNull(),
  customerId: uuid("customer_id").references(() => customers.id),
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  accountCode: text("account_code").notNull().default(""),
  name: text("name").notNull(),
  amount: money("amount").notNull(),
  method: text("method").notNull().default("Cash"),
  chequeDate: date("cheque_date"),
  accountNo: text("account_no").notNull().default(""),
  reference: text("reference").notNull().default(""),
  description: text("description").notNull().default(""),
  note: text("note").notNull().default(""),
  ...posting,
}, (t) => [uniqueIndex("cash_tx_org_kind_no").on(t.orgId, t.kind, t.no)]);

export const allocations = pgTable("allocations", {
  id: id(),
  orgId: orgId(),
  cashTxId: uuid("cash_tx_id").notNull().references(() => cashTransactions.id, { onDelete: "cascade" }),
  salesDocId: uuid("sales_doc_id").references(() => salesDocs.id),
  purchaseDocId: uuid("purchase_doc_id").references(() => purchaseDocs.id),
  amount: money("amount").notNull(),
}, (t) => [index("alloc_tx").on(t.cashTxId), index("alloc_sales").on(t.salesDocId), index("alloc_purchase").on(t.purchaseDocId)]);

/* Customer and supplier balance adjustments. */
export const partyJournals = pgTable("party_journals", {
  id: id(),
  orgId: orgId(),
  kind: text("kind").$type<"CUSTOMER" | "SUPPLIER">().notNull(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  customerId: uuid("customer_id").references(() => customers.id),
  supplierId: uuid("supplier_id").references(() => suppliers.id),
  partyName: text("party_name").notNull(),
  type: text("type").$type<"DEBIT" | "CREDIT">().notNull(),
  amount: money("amount").notNull(),
  reference: text("reference").notNull().default(""),
  reason: text("reason").notNull(),
  ...posting,
}, (t) => [uniqueIndex("party_journals_org_kind_no").on(t.orgId, t.kind, t.no)]);

/* ---------- General ledger ---------- */

export const expenseAccounts = pgTable("expense_accounts", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  code: text("code").notNull().default(""),
  createdAt: created(),
}, (t) => [uniqueIndex("expense_accounts_org_name").on(t.orgId, t.name)]);

export const expenses = pgTable("expenses", {
  id: id(),
  orgId: orgId(),
  no: text("no").notNull(),
  date: date("date").notNull(),
  accountId: uuid("account_id").notNull().references(() => expenseAccounts.id),
  payee: text("payee").notNull().default(""),
  amount: money("amount").notNull(),
  cashbookId: uuid("cashbook_id").references(() => cashbookAccounts.id),
  mode: text("mode").notNull().default("Cash"),
  reference: text("reference").notNull().default(""),
  description: text("description").notNull().default(""),
  ...posting,
}, (t) => [uniqueIndex("expenses_org_no").on(t.orgId, t.no)]);
