import {
  index,
  bigint,
  doublePrecision,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { user } from "./auth-schema";

export const projectStatus = pgEnum("project_status", [
  "draft",
  "in_review",
  "approved",
  "rejected",
]);

export const workspaceRole = pgEnum("workspace_role", [
  "owner",
  "admin",
  "member",
  "viewer",
]);

export const workspaceInvitationRole = pgEnum("workspace_invitation_role", [
  "member",
  "viewer",
]);

export const modelVersionStatus = pgEnum("model_version_status", [
  "pending_upload",
  "processing",
  "ready",
  "failed",
]);

export const annotationStatus = pgEnum("annotation_status", [
  "open",
  "resolved",
]);

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [uniqueIndex("workspaces_slug_unique").on(table.slug)],
);

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),

    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    role: workspaceRole("role").default("member").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "workspace_members_pk",
      columns: [table.workspaceId, table.userId],
    }),
    index("workspace_members_user_id_idx").on(table.userId),
  ],
);

export const workspaceInvitations = pgTable(
  "workspace_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: workspaceInvitationRole("role").default("member").notNull(),
    tokenHash: text("token_hash").notNull(),
    invitedByUserId: text("invited_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    acceptedByUserId: text("accepted_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
    }).notNull(),
    acceptedAt: timestamp("accepted_at", {
      withTimezone: true,
    }),
    revokedAt: timestamp("revoked_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("workspace_invitations_token_hash_unique").on(table.tokenHash),
    index("workspace_invitations_workspace_email_idx").on(
      table.workspaceId,
      table.email,
    ),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    status: projectStatus("status").default("draft").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("projects_workspace_id_idx").on(table.workspaceId)],
);

export const modelVersions = pgTable(
  "model_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),

    version: integer("version").notNull(),

    originalFilename: text("original_filename").notNull(),

    storageKey: text("storage_key").notNull(),

    contentType: text("content_type").notNull(),

    fileSizeBytes: bigint("file_size_bytes", {
      mode: "number",
    }).notNull(),

    status: modelVersionStatus("status").default("pending_upload").notNull(),

    uploadedByUserId: text("uploaded_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("model_versions_project_version_unique").on(
      table.projectId,
      table.version,
    ),
    uniqueIndex("model_versions_storage_key_unique").on(table.storageKey),
    index("model_versions_project_id_idx").on(table.projectId),
  ],
);

export const annotations = pgTable(
  "annotations",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    modelVersionId: uuid("model_version_id")
      .notNull()
      .references(() => modelVersions.id, {
        onDelete: "cascade",
      }),

    authorUserId: text("author_user_id").references(() => user.id, {
      onDelete: "set null",
    }),

    body: text("body").notNull(),

    meshName: text("mesh_name"),

    gltfNodeIndex: integer("gltf_node_index"),

    positionX: doublePrecision("position_x").notNull(),
    positionY: doublePrecision("position_y").notNull(),
    positionZ: doublePrecision("position_z").notNull(),

    status: annotationStatus("status").default("open").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("annotations_model_version_id_idx").on(table.modelVersionId),
  ],
);

export const annotationComments = pgTable(
  "annotation_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    annotationId: uuid("annotation_id")
      .notNull()
      .references(() => annotations.id, {
        onDelete: "cascade",
      }),

    authorUserId: text("author_user_id").references(() => user.id, {
      onDelete: "set null",
    }),

    body: text("body").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("annotation_comments_annotation_id_idx").on(table.annotationId),
  ],
);

export const workspacesRelations = relations(workspaces, ({ many }) => ({
  projects: many(projects),
  members: many(workspaceMembers),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  workspace: one(workspaces, {
    fields: [projects.workspaceId],
    references: [workspaces.id],
  }),
  modelVersions: many(modelVersions),
}));

export const modelVersionsRelations = relations(
  modelVersions,
  ({ one, many }) => ({
    project: one(projects, {
      fields: [modelVersions.projectId],
      references: [projects.id],
    }),
    uploadedBy: one(user, {
      fields: [modelVersions.uploadedByUserId],
      references: [user.id],
    }),
    annotations: many(annotations),
  }),
);

export const annotationsRelations = relations(annotations, ({ one, many }) => ({
  modelVersion: one(modelVersions, {
    fields: [annotations.modelVersionId],
    references: [modelVersions.id],
  }),

  author: one(user, {
    fields: [annotations.authorUserId],
    references: [user.id],
  }),

  comments: many(annotationComments),
}));

export const annotationCommentsRelations = relations(
  annotationComments,
  ({ one }) => ({
    annotation: one(annotations, {
      fields: [annotationComments.annotationId],
      references: [annotations.id],
    }),

    author: one(user, {
      fields: [annotationComments.authorUserId],
      references: [user.id],
    }),
  }),
);

export const workspaceMembersRelations = relations(
  workspaceMembers,
  ({ one }) => ({
    workspace: one(workspaces, {
      fields: [workspaceMembers.workspaceId],
      references: [workspaces.id],
    }),
    user: one(user, {
      fields: [workspaceMembers.userId],
      references: [user.id],
    }),
  }),
);

export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;

export type WorkspaceInvitation = typeof workspaceInvitations.$inferSelect;
export type NewWorkspaceInvitation = typeof workspaceInvitations.$inferInsert;

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

export type ModelVersion = typeof modelVersions.$inferSelect;
export type NewModelVersion = typeof modelVersions.$inferInsert;

export type Annotation = typeof annotations.$inferSelect;
export type NewAnnotation = typeof annotations.$inferInsert;

export type AnnotationComment = typeof annotationComments.$inferSelect;
export type NewAnnotationComment = typeof annotationComments.$inferInsert;

export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type NewWorkspaceMember = typeof workspaceMembers.$inferInsert;
