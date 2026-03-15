import type { Express } from "express";
import type { Server } from "http";
import { scanUrl } from "./scanner";

export async function registerRoutes(server: Server, app: Express) {
  app.post("/api/scan", async (req, res) => {
    try {
      const { url } = req.body;
      if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "URL is required" });
      }

      // Basic URL validation
      let testUrl = url.trim();
      if (!testUrl.startsWith("http://") && !testUrl.startsWith("https://")) {
        testUrl = "https://" + testUrl;
      }
      try {
        new URL(testUrl);
      } catch {
        return res.status(400).json({ error: "Invalid URL format" });
      }

      const result = await scanUrl(url);
      return res.json(result);
    } catch (error: any) {
      return res.status(422).json({ error: error.message || "Scan failed. Please try again." });
    }
  });
}
