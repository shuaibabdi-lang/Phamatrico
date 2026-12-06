CREATE TABLE "allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"cash_tx_id" uuid NOT NULL,
	"sales_doc_id" uuid,
	"purchase_doc_id" uuid,
	"amount" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"cashbook_id" uuid,
	"party_type" text NOT NULL,
	"customer_id" uuid,
	"supplier_id" uuid,
	"account_code" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"method" text DEFAULT 'Cash' NOT NULL,
	"cheque_date" date,
	"account_no" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cashbook_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"account_no" text DEFAULT '' NOT NULL,
	"type" text DEFAULT 'BANK' NOT NULL,
	"opening_balance" numeric(14, 2) DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_profiles" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kra_pin" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"pobox" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"web" text DEFAULT '' NOT NULL,
	"logo" text DEFAULT '' NOT NULL,
	"closed_to" date,
	"invoice" jsonb NOT NULL,
	"payment" jsonb NOT NULL,
	"price_formula" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "counters" (
	"org_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" bigint NOT NULL,
	CONSTRAINT "counters_org_id_key_pk" PRIMARY KEY("org_id","key")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"county" text DEFAULT '' NOT NULL,
	"town" text DEFAULT '' NOT NULL,
	"category" text DEFAULT 'RETAIL CUSTOMERS' NOT NULL,
	"credit_limit" numeric(14, 2) DEFAULT 0 NOT NULL,
	"pay_term" text DEFAULT 'Cash on Delivery' NOT NULL,
	"opening_balance" numeric(14, 2) DEFAULT 0 NOT NULL,
	"pin" text DEFAULT '' NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"registered" boolean DEFAULT true NOT NULL,
	"customer_type" text DEFAULT 'cash' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expense_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"account_id" uuid NOT NULL,
	"payee" text DEFAULT '' NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"cashbook_id" uuid,
	"mode" text DEFAULT 'Cash' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"barcode" text DEFAULT '' NOT NULL,
	"description" text NOT NULL,
	"ingredient" text DEFAULT '' NOT NULL,
	"pack_size" numeric(14, 4) DEFAULT 1 NOT NULL,
	"subgroup" text DEFAULT 'Pharmaceutical' NOT NULL,
	"tax_code" text DEFAULT 'VAT 0 %' NOT NULL,
	"retail_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"trade_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"wholesale_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"min_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"max_price" numeric(14, 2) DEFAULT 0 NOT NULL,
	"last_cost" numeric(14, 4) DEFAULT 0 NOT NULL,
	"avg_cost" numeric(14, 4) DEFAULT 0 NOT NULL,
	"inclusive" boolean DEFAULT false NOT NULL,
	"physical" boolean DEFAULT true NOT NULL,
	"controlled" boolean DEFAULT false NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "party_journals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"customer_id" uuid,
	"supplier_id" uuid,
	"party_name" text NOT NULL,
	"type" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_doc_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"doc_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"pack_size" numeric(14, 4) DEFAULT 1 NOT NULL,
	"pw" text DEFAULT 'W' NOT NULL,
	"qty" numeric(14, 4) NOT NULL,
	"bonus" numeric(14, 4) DEFAULT 0 NOT NULL,
	"price" numeric(14, 4) DEFAULT 0 NOT NULL,
	"disc_pct" numeric(7, 2) DEFAULT 0 NOT NULL,
	"vat_pct" numeric(7, 2) DEFAULT 0 NOT NULL,
	"batches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"batch" text DEFAULT '' NOT NULL,
	"expiry" text DEFAULT '' NOT NULL,
	"unit_cost" numeric(14, 4),
	"source_line_id" uuid
);
--> statement-breakpoint
CREATE TABLE "purchase_docs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"time" text,
	"supplier_id" uuid,
	"supplier_name" text NOT NULL,
	"pay_due" date,
	"supplier_date" date,
	"order_no" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"grn" text DEFAULT '' NOT NULL,
	"purchase_code" text DEFAULT 'PURCHASE-LOCAL' NOT NULL,
	"cu_no" text DEFAULT '' NOT NULL,
	"comments" text DEFAULT '' NOT NULL,
	"currency" text DEFAULT 'Kshs' NOT NULL,
	"exch_rate" numeric(14, 4),
	"amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"permissions" text[] DEFAULT '{}' NOT NULL,
	"access_from" text,
	"access_to" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_doc_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"doc_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"pack_size" numeric(14, 4) DEFAULT 1 NOT NULL,
	"pw" text DEFAULT 'W' NOT NULL,
	"qty" numeric(14, 4) NOT NULL,
	"bonus" numeric(14, 4) DEFAULT 0 NOT NULL,
	"price" numeric(14, 4) DEFAULT 0 NOT NULL,
	"disc_pct" numeric(7, 2) DEFAULT 0 NOT NULL,
	"vat_pct" numeric(7, 2) DEFAULT 0 NOT NULL,
	"requested" numeric(14, 4),
	"rx" text DEFAULT '' NOT NULL,
	"batch" text DEFAULT '' NOT NULL,
	"expiry" text DEFAULT '' NOT NULL,
	"unit_cost" numeric(14, 4),
	"source_line_id" uuid
);
--> statement-breakpoint
CREATE TABLE "sales_docs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"time" text,
	"customer_id" uuid,
	"customer_name" text NOT NULL,
	"sales_rep" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"order_no" text DEFAULT '' NOT NULL,
	"pay_term" text DEFAULT 'Cash on Delivery' NOT NULL,
	"pricing" text DEFAULT 'WHOLESALE' NOT NULL,
	"cu_no" text DEFAULT '' NOT NULL,
	"method" text DEFAULT 'Cash' NOT NULL,
	"tendered" numeric(14, 2),
	"amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"expiry" date,
	"comments" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"delivered_by" text DEFAULT '' NOT NULL,
	"source_doc_id" uuid,
	"printed" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_reps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"target" numeric(14, 2) DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"no" bigint NOT NULL,
	"date" date NOT NULL,
	"item_id" uuid NOT NULL,
	"io" text NOT NULL,
	"qty" numeric(14, 4) NOT NULL,
	"entered_qty" numeric(14, 4),
	"pw" text DEFAULT 'W' NOT NULL,
	"unit_cost" numeric(14, 4) DEFAULT 0 NOT NULL,
	"total" numeric(14, 2) DEFAULT 0 NOT NULL,
	"price" numeric(14, 4),
	"batch" text DEFAULT '' NOT NULL,
	"expiry" text DEFAULT '' NOT NULL,
	"doc_type" text NOT NULL,
	"doc_id" uuid,
	"doc_no" text DEFAULT '' NOT NULL,
	"reference" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"party_name" text DEFAULT '' NOT NULL,
	"user_name" text DEFAULT '' NOT NULL,
	"posted" boolean DEFAULT false NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_take_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"stock_take_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"batch" text DEFAULT '' NOT NULL,
	"expiry" text DEFAULT '' NOT NULL,
	"system_qty" numeric(14, 4) NOT NULL,
	"counted_qty" numeric(14, 4),
	"counted_by_name" text
);
--> statement-breakpoint
CREATE TABLE "stock_takes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"subgroup" text,
	"status" text DEFAULT 'COUNTING' NOT NULL,
	"created_by_name" text NOT NULL,
	"posted_by_name" text,
	"posted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'Trade Creditors' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"country" text DEFAULT 'Kenya' NOT NULL,
	"town" text DEFAULT '' NOT NULL,
	"currency" text DEFAULT 'Kshs' NOT NULL,
	"credit_limit" numeric(14, 2) DEFAULT 0 NOT NULL,
	"opening_balance" numeric(14, 2) DEFAULT 0 NOT NULL,
	"pin" text DEFAULT '' NOT NULL,
	"blocked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_cash_tx_id_cash_transactions_id_fk" FOREIGN KEY ("cash_tx_id") REFERENCES "public"."cash_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_sales_doc_id_sales_docs_id_fk" FOREIGN KEY ("sales_doc_id") REFERENCES "public"."sales_docs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_purchase_doc_id_purchase_docs_id_fk" FOREIGN KEY ("purchase_doc_id") REFERENCES "public"."purchase_docs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_cashbook_id_cashbook_accounts_id_fk" FOREIGN KEY ("cashbook_id") REFERENCES "public"."cashbook_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cashbook_accounts" ADD CONSTRAINT "cashbook_accounts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_profiles" ADD CONSTRAINT "company_profiles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "counters" ADD CONSTRAINT "counters_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_accounts" ADD CONSTRAINT "expense_accounts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_account_id_expense_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."expense_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_cashbook_id_cashbook_accounts_id_fk" FOREIGN KEY ("cashbook_id") REFERENCES "public"."cashbook_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_journals" ADD CONSTRAINT "party_journals_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_journals" ADD CONSTRAINT "party_journals_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_journals" ADD CONSTRAINT "party_journals_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_doc_lines" ADD CONSTRAINT "purchase_doc_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_doc_lines" ADD CONSTRAINT "purchase_doc_lines_doc_id_purchase_docs_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."purchase_docs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_doc_lines" ADD CONSTRAINT "purchase_doc_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_docs" ADD CONSTRAINT "purchase_docs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_docs" ADD CONSTRAINT "purchase_docs_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_doc_lines" ADD CONSTRAINT "sales_doc_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_doc_lines" ADD CONSTRAINT "sales_doc_lines_doc_id_sales_docs_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."sales_docs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_doc_lines" ADD CONSTRAINT "sales_doc_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_docs" ADD CONSTRAINT "sales_docs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_docs" ADD CONSTRAINT "sales_docs_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_reps" ADD CONSTRAINT "sales_reps_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_take_lines" ADD CONSTRAINT "stock_take_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_take_lines" ADD CONSTRAINT "stock_take_lines_stock_take_id_stock_takes_id_fk" FOREIGN KEY ("stock_take_id") REFERENCES "public"."stock_takes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_take_lines" ADD CONSTRAINT "stock_take_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_takes" ADD CONSTRAINT "stock_takes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alloc_tx" ON "allocations" USING btree ("cash_tx_id");--> statement-breakpoint
CREATE INDEX "alloc_sales" ON "allocations" USING btree ("sales_doc_id");--> statement-breakpoint
CREATE INDEX "alloc_purchase" ON "allocations" USING btree ("purchase_doc_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_tx_org_kind_no" ON "cash_transactions" USING btree ("org_id","kind","no");--> statement-breakpoint
CREATE UNIQUE INDEX "cashbook_org_name" ON "cashbook_accounts" USING btree ("org_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_org_code" ON "customers" USING btree ("org_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "expense_accounts_org_name" ON "expense_accounts" USING btree ("org_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "expenses_org_no" ON "expenses" USING btree ("org_id","no");--> statement-breakpoint
CREATE UNIQUE INDEX "items_org_code" ON "items" USING btree ("org_id","code");--> statement-breakpoint
CREATE INDEX "items_org_desc" ON "items" USING btree ("org_id","description");--> statement-breakpoint
CREATE UNIQUE INDEX "party_journals_org_kind_no" ON "party_journals" USING btree ("org_id","kind","no");--> statement-breakpoint
CREATE INDEX "pdl_doc" ON "purchase_doc_lines" USING btree ("doc_id");--> statement-breakpoint
CREATE INDEX "pdl_source" ON "purchase_doc_lines" USING btree ("source_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_docs_org_kind_no" ON "purchase_docs" USING btree ("org_id","kind","no");--> statement-breakpoint
CREATE INDEX "purchase_docs_supplier" ON "purchase_docs" USING btree ("org_id","supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_org_name" ON "roles" USING btree ("org_id","name");--> statement-breakpoint
CREATE INDEX "sdl_doc" ON "sales_doc_lines" USING btree ("doc_id");--> statement-breakpoint
CREATE INDEX "sdl_source" ON "sales_doc_lines" USING btree ("source_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_docs_org_kind_no" ON "sales_docs" USING btree ("org_id","kind","no");--> statement-breakpoint
CREATE INDEX "sales_docs_org_kind_date" ON "sales_docs" USING btree ("org_id","kind","date");--> statement-breakpoint
CREATE INDEX "sales_docs_customer" ON "sales_docs" USING btree ("org_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_reps_org_name" ON "sales_reps" USING btree ("org_id","name");--> statement-breakpoint
CREATE INDEX "sm_org_item" ON "stock_movements" USING btree ("org_id","item_id","posted");--> statement-breakpoint
CREATE INDEX "sm_org_doc" ON "stock_movements" USING btree ("org_id","doc_id");--> statement-breakpoint
CREATE INDEX "sm_org_date" ON "stock_movements" USING btree ("org_id","date");--> statement-breakpoint
CREATE INDEX "stl_take" ON "stock_take_lines" USING btree ("stock_take_id");--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_org_code" ON "suppliers" USING btree ("org_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email" ON "users" USING btree ("email");