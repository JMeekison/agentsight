import { pgTable, text, serial, integer, json, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const scans = pgTable("scans", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  score: integer("score").notNull(),
  results: json("results").notNull(),
  fixes: json("fixes").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertScanSchema = createInsertSchema(scans).omit({ id: true, createdAt: true });
export type InsertScan = z.infer<typeof insertScanSchema>;
export type Scan = typeof scans.$inferSelect;

// Types for scan results
export interface CheckResult {
  name: string;
  status: "pass" | "warn" | "fail";
  score: number;
  maxScore: number;
  details: string;
  category: "technical" | "content" | "accessibility";
}

export interface ScanResults {
  url: string;
  score: number;
  maxScore: number;
  grade: string;
  checks: CheckResult[];
  metadata: {
    title: string;
    description: string;
    pageCount: number;
    scanDuration: number;
  };
}

export interface FixFiles {
  llmsTxt: string;
  schemaMarkup: string;
  robotsTxtPatch: string;
  actionChecklist: string[];
}

export interface ScanResponse {
  results: ScanResults;
  fixes: FixFiles;
}
