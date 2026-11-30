import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const employees = sqliteTable(
  "employees",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    title: text("title").notNull(),
    department: text("department").notNull(),
    managerId: text("manager_id"),
    contractType: text("contract_type").notNull(),
    hiredAt: text("hired_at").notNull(),
    status: text("status").notNull(),
    location: text("location").notNull(),
    avatar: text("avatar"),
    demoRole: text("demo_role"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("employees_email_unique").on(table.email),
    index("employees_manager_idx").on(table.managerId),
    index("employees_status_idx").on(table.status),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    role: text("role").notNull(),
    employeeId: text("employee_id").notNull(),
    expiresAt: integer("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("sessions_token_hash_unique").on(table.tokenHash)],
);

export const admissions = sqliteTable(
  "admissions",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    startDate: text("start_date").notNull(),
    progress: integer("progress").notNull().default(0),
    ownerId: text("owner_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("admissions_status_idx").on(table.status)],
);

export const onboardingTasks = sqliteTable(
  "onboarding_tasks",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category").notNull(),
    ownerRole: text("owner_role").notNull(),
    dueAt: text("due_at").notNull(),
    status: text("status").notNull(),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("onboarding_tasks_employee_idx").on(table.employeeId)],
);

export const requests = sqliteTable(
  "requests",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    details: text("details").notNull(),
    startDate: text("start_date"),
    endDate: text("end_date"),
    status: text("status").notNull(),
    reviewerId: text("reviewer_id"),
    decisionReason: text("decision_reason"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("requests_employee_idx").on(table.employeeId),
    index("requests_status_idx").on(table.status),
  ],
);

export const documents = sqliteTable(
  "documents",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull(),
    expiresOn: text("expires_on"),
    status: text("status").notNull(),
    restricted: integer("restricted").notNull().default(0),
    fileLabel: text("file_label").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("documents_employee_idx").on(table.employeeId),
    index("documents_expiry_idx").on(table.expiresOn),
  ],
);

export const trainingAssignments = sqliteTable(
  "training_assignments",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category").notNull(),
    dueAt: text("due_at").notNull(),
    status: text("status").notNull(),
    duration: text("duration").notNull(),
    imagePath: text("image_path"),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("training_employee_idx").on(table.employeeId),
    index("training_due_idx").on(table.dueAt),
  ],
);

export const attendance = sqliteTable(
  "attendance",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    workDate: text("work_date").notNull(),
    checkIn: text("check_in"),
    checkOut: text("check_out"),
    status: text("status").notNull(),
    correctionReason: text("correction_reason"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("attendance_employee_idx").on(table.employeeId),
    index("attendance_date_idx").on(table.workDate),
  ],
);

export const announcements = sqliteTable(
  "announcements",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    body: text("body").notNull(),
    imagePath: text("image_path"),
    audience: text("audience").notNull(),
    publishedAt: text("published_at").notNull(),
  },
  (table) => [index("announcements_published_idx").on(table.publishedAt)],
);

export const policies = sqliteTable(
  "policies",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    body: text("body").notNull(),
    audience: text("audience").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
);

export const offboardings = sqliteTable(
  "offboardings",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    startDate: text("start_date").notNull(),
    dueAt: text("due_at").notNull(),
    reasonDemo: text("reason_demo").notNull(),
    createdAt: text("created_at").notNull(),
    completedAt: text("completed_at"),
  },
  (table) => [index("offboardings_status_idx").on(table.status)],
);

export const offboardingTasks = sqliteTable(
  "offboarding_tasks",
  {
    id: text("id").primaryKey(),
    offboardingId: text("offboarding_id")
      .notNull()
      .references(() => offboardings.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    ownerRole: text("owner_role").notNull(),
    dueAt: text("due_at").notNull(),
    status: text("status").notNull(),
    completedAt: text("completed_at"),
  },
  (table) => [index("offboarding_task_parent_idx").on(table.offboardingId)],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    actorId: text("actor_id").notNull(),
    actorName: text("actor_name").notNull(),
    actorRole: text("actor_role").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("audit_created_idx").on(table.createdAt)],
);

export const automationRules = sqliteTable("automation_rules", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  thresholdDays: integer("threshold_days").notNull(),
  enabled: integer("enabled").notNull().default(1),
  explanation: text("explanation").notNull(),
  updatedAt: text("updated_at").notNull(),
});

