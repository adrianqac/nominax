CREATE TABLE "companies" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"addr1" text DEFAULT '' NOT NULL,
	"addr2" text DEFAULT '' NOT NULL,
	"next_check" integer DEFAULT 1001 NOT NULL,
	"off_x" numeric(5, 2) DEFAULT 0 NOT NULL,
	"off_y" numeric(5, 2) DEFAULT 0 NOT NULL,
	"deposit_schedule" text DEFAULT 'monthly' NOT NULL,
	"suta_rate" numeric(6, 3) DEFAULT 2.7 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"addr1" text DEFAULT '' NOT NULL,
	"addr2" text DEFAULT '' NOT NULL,
	"pay_type" text NOT NULL,
	"rate" numeric(12, 2) DEFAULT 0 NOT NULL,
	"freq" text NOT NULL,
	"status" text DEFAULT 'single' NOT NULL,
	"step2" boolean DEFAULT false NOT NULL,
	"w4_credits" numeric(12, 2) DEFAULT 0 NOT NULL,
	"w4_other_income" numeric(12, 2) DEFAULT 0 NOT NULL,
	"w4_deductions" numeric(12, 2) DEFAULT 0 NOT NULL,
	"w4_extra_withholding" numeric(12, 2) DEFAULT 0 NOT NULL,
	"exempt" boolean DEFAULT false NOT NULL,
	"tipped" boolean DEFAULT false NOT NULL,
	"tips_on_check" boolean DEFAULT false NOT NULL,
	"no_tax_tips" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_rate_positive" CHECK ("employees"."rate" > 0)
);
--> statement-breakpoint
CREATE TABLE "pay_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"company_id" text NOT NULL,
	"employee_id" text NOT NULL,
	"employee_name" text NOT NULL,
	"pay_type" text NOT NULL,
	"freq" text NOT NULL,
	"rate" numeric(12, 2) DEFAULT 0 NOT NULL,
	"tipped" boolean DEFAULT false NOT NULL,
	"pay_date" date NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"check_no" integer,
	"reg_hours" numeric(9, 4) DEFAULT 0 NOT NULL,
	"ot_hours" numeric(9, 4) DEFAULT 0 NOT NULL,
	"reg_pay" numeric(12, 2) DEFAULT 0 NOT NULL,
	"ot_pay" numeric(12, 2) DEFAULT 0 NOT NULL,
	"extra_pay" numeric(12, 2) DEFAULT 0 NOT NULL,
	"tips" numeric(12, 2) DEFAULT 0 NOT NULL,
	"tips_offset" numeric(12, 2) DEFAULT 0 NOT NULL,
	"cash" numeric(12, 2) DEFAULT 0 NOT NULL,
	"gross" numeric(12, 2) DEFAULT 0 NOT NULL,
	"fed_withheld" numeric(12, 2) DEFAULT 0 NOT NULL,
	"ss_withheld" numeric(12, 2) DEFAULT 0 NOT NULL,
	"medicare_withheld" numeric(12, 2) DEFAULT 0 NOT NULL,
	"add_medicare_withheld" numeric(12, 2) DEFAULT 0 NOT NULL,
	"net" numeric(12, 2) DEFAULT 0 NOT NULL,
	"employer_ss" numeric(12, 2) DEFAULT 0 NOT NULL,
	"employer_medicare" numeric(12, 2) DEFAULT 0 NOT NULL,
	"ss_wages" numeric(12, 2) DEFAULT 0 NOT NULL,
	"ss_tips" numeric(12, 2) DEFAULT 0 NOT NULL,
	"add_medicare_wages" numeric(12, 2) DEFAULT 0 NOT NULL,
	"uncollected_ss" numeric(12, 2) DEFAULT 0 NOT NULL,
	"uncollected_medicare" numeric(12, 2) DEFAULT 0 NOT NULL,
	"fed_short" numeric(12, 2) DEFAULT 0 NOT NULL,
	"qualified_ot" numeric(12, 2) DEFAULT 0 NOT NULL,
	"no_tax_tips" numeric(12, 2) DEFAULT 0 NOT NULL,
	"min_wage_shortfall" numeric(12, 2) DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_runs_period_valid" CHECK ("pay_runs"."period_start" <= "pay_runs"."period_end")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"active_company_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
ALTER TABLE "companies" ADD CONSTRAINT "companies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_runs" ADD CONSTRAINT "pay_runs_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "companies_user_id_idx" ON "companies" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "employees_company_id_idx" ON "employees" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "pay_runs_company_date_idx" ON "pay_runs" USING btree ("company_id","pay_date");--> statement-breakpoint
CREATE INDEX "pay_runs_employee_date_idx" ON "pay_runs" USING btree ("employee_id","pay_date");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");