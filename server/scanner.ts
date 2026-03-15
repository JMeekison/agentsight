import * as cheerio from "cheerio";
import type { CheckResult, ScanResults, FixFiles, ScanResponse } from "@shared/schema";

// Fetch with timeout and error handling
async function safeFetch(url: string, timeout = 10000): Promise<Response | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "AgentsightBot/1.0 (AI Search Readiness Scanner)",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });
    clearTimeout(timer);
    return res;
  } catch {
    return null;
  }
}

async function fetchText(url: string): Promise<string | null> {
  const res = await safeFetch(url);
  if (!res || !res.ok) return null;
  return res.text();
}

// Normalize URL
function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    url = "https://" + url;
  }
  // Remove trailing slash
  return url.replace(/\/+$/, "");
}

function getBaseUrl(url: string): string {
  const u = new URL(url);
  return `${u.protocol}//${u.host}`;
}

// ── CHECK FUNCTIONS ──

async function checkLlmsTxt(baseUrl: string): Promise<CheckResult> {
  const llmsTxt = await fetchText(`${baseUrl}/llms.txt`);
  if (llmsTxt && llmsTxt.length > 50) {
    return {
      name: "llms.txt File",
      status: "pass",
      score: 15,
      maxScore: 15,
      details: `Found llms.txt (${llmsTxt.length} chars). AI models can understand your business context.`,
      category: "technical",
    };
  }
  return {
    name: "llms.txt File",
    status: "fail",
    score: 0,
    maxScore: 15,
    details: "No llms.txt found. This file helps AI models like ChatGPT and Claude understand your business, services, and key pages.",
    category: "technical",
  };
}

async function checkRobotsTxt(baseUrl: string): Promise<{ check: CheckResult; content: string | null }> {
  const robotsTxt = await fetchText(`${baseUrl}/robots.txt`);

  if (!robotsTxt) {
    return {
      check: {
        name: "robots.txt AI Crawler Access",
        status: "warn",
        score: 5,
        maxScore: 15,
        details: "No robots.txt found. While AI crawlers can access your site, a robots.txt with explicit AI bot permissions signals intent.",
        category: "technical",
      },
      content: null,
    };
  }

  const aiCrawlers = ["GPTBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot", "Google-Extended", "anthropic-ai"];
  const blocked: string[] = [];
  const allowed: string[] = [];

  for (const crawler of aiCrawlers) {
    const pattern = new RegExp(`User-agent:\\s*${crawler}[\\s\\S]*?(?=User-agent:|$)`, "i");
    const match = robotsTxt.match(pattern);
    if (match) {
      if (/Disallow:\s*\/\s*$/m.test(match[0])) {
        blocked.push(crawler);
      } else {
        allowed.push(crawler);
      }
    }
  }

  // Check for blanket disallow
  const blanketBlock = /User-agent:\s*\*[\s\S]*?Disallow:\s*\/\s*$/m.test(robotsTxt);

  if (blocked.length > 0) {
    return {
      check: {
        name: "robots.txt AI Crawler Access",
        status: "fail",
        score: 0,
        maxScore: 15,
        details: `Blocking AI crawlers: ${blocked.join(", ")}. These bots need access to index your site for AI search results.`,
        category: "technical",
      },
      content: robotsTxt,
    };
  }

  if (blanketBlock && allowed.length === 0) {
    return {
      check: {
        name: "robots.txt AI Crawler Access",
        status: "fail",
        score: 3,
        maxScore: 15,
        details: "Blanket disallow for all bots. AI crawlers are blocked by default. Add explicit allow rules for AI bots.",
        category: "technical",
      },
      content: robotsTxt,
    };
  }

  if (allowed.length > 0) {
    return {
      check: {
        name: "robots.txt AI Crawler Access",
        status: "pass",
        score: 15,
        maxScore: 15,
        details: `AI crawlers explicitly allowed: ${allowed.join(", ")}. Your site is accessible to AI search engines.`,
        category: "technical",
      },
      content: robotsTxt,
    };
  }

  return {
    check: {
      name: "robots.txt AI Crawler Access",
      status: "warn",
      score: 8,
      maxScore: 15,
      details: "robots.txt exists but doesn't explicitly mention AI crawlers. Adding specific rules for GPTBot, ClaudeBot, etc. signals your intent.",
      category: "technical",
    },
    content: robotsTxt,
  };
}

function checkSchemaMarkup($: cheerio.CheerioAPI): CheckResult {
  const jsonLdScripts: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const content = $(el).html();
    if (content) jsonLdScripts.push(content);
  });

  const microdata = $("[itemscope]").length;
  const rdfa = $("[typeof]").length;

  const totalStructured = jsonLdScripts.length + (microdata > 0 ? 1 : 0) + (rdfa > 0 ? 1 : 0);

  if (totalStructured === 0) {
    return {
      name: "Schema Markup (Structured Data)",
      status: "fail",
      score: 0,
      maxScore: 20,
      details: "No structured data found. Schema markup (JSON-LD) helps AI engines understand your business type, products, FAQs, and services.",
      category: "technical",
    };
  }

  // Parse JSON-LD to check for key types
  const schemaTypes: string[] = [];
  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse(script);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item["@type"]) {
          const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
          schemaTypes.push(...types);
        }
      }
    } catch {}
  }

  const importantTypes = ["Organization", "LocalBusiness", "Product", "FAQPage", "HowTo", "Article", "WebSite", "Service"];
  const foundImportant = schemaTypes.filter((t) => importantTypes.includes(t));

  if (foundImportant.length >= 2) {
    return {
      name: "Schema Markup (Structured Data)",
      status: "pass",
      score: 20,
      maxScore: 20,
      details: `Found ${jsonLdScripts.length} JSON-LD blocks with types: ${schemaTypes.join(", ")}. AI engines can parse your business data effectively.`,
      category: "technical",
    };
  }

  return {
    name: "Schema Markup (Structured Data)",
    status: "warn",
    score: 10,
    maxScore: 20,
    details: `Found basic schema (${schemaTypes.join(", ") || "microdata/RDFa"}), but missing key types for AI search (Organization, FAQPage, Product, etc.).`,
    category: "technical",
  };
}

function checkMetaTags($: cheerio.CheerioAPI): CheckResult {
  const title = $("title").text().trim();
  const description = $('meta[name="description"]').attr("content")?.trim() || "";
  const ogTitle = $('meta[property="og:title"]').attr("content");
  const ogDesc = $('meta[property="og:description"]').attr("content");
  const ogImage = $('meta[property="og:image"]').attr("content");
  const canonical = $('link[rel="canonical"]').attr("href");

  let score = 0;
  const issues: string[] = [];

  if (title && title.length > 10 && title.length < 70) score += 3;
  else issues.push(title ? "Title tag needs optimization (ideal: 30-60 chars)" : "Missing title tag");

  if (description && description.length > 50 && description.length < 170) score += 3;
  else issues.push(description ? "Meta description needs optimization (ideal: 120-155 chars)" : "Missing meta description");

  if (ogTitle && ogDesc) score += 2;
  else issues.push("Missing Open Graph tags (og:title, og:description)");

  if (ogImage) score += 1;
  else issues.push("Missing og:image for social/AI previews");

  if (canonical) score += 1;
  else issues.push("Missing canonical URL");

  if (score >= 8) {
    return {
      name: "Meta Tags & Open Graph",
      status: "pass",
      score: 10,
      maxScore: 10,
      details: "Meta tags are well-configured. Title, description, and Open Graph data help AI engines understand and cite your pages.",
      category: "content",
    };
  }

  return {
    name: "Meta Tags & Open Graph",
    status: score >= 5 ? "warn" : "fail",
    score,
    maxScore: 10,
    details: `Issues: ${issues.join("; ")}`,
    category: "content",
  };
}

function checkContentStructure($: cheerio.CheerioAPI): CheckResult {
  const h1Count = $("h1").length;
  const h2Count = $("h2").length;
  const h3Count = $("h3").length;
  const paragraphs = $("p").length;
  const lists = $("ul, ol").length;
  const tables = $("table").length;
  const faqPatterns = $("details, [itemtype*='FAQPage'], .faq, #faq, .accordion").length;

  let score = 0;
  const details: string[] = [];

  if (h1Count === 1) {
    score += 3;
  } else {
    details.push(h1Count === 0 ? "Missing H1 heading" : `Multiple H1 tags (${h1Count}) — should have exactly 1`);
  }

  if (h2Count >= 2) {
    score += 3;
    details.push(`Good heading hierarchy (${h2Count} H2s, ${h3Count} H3s)`);
  } else {
    score += 1;
    details.push("Weak heading structure — add more H2/H3 subheadings for AI readability");
  }

  if (paragraphs >= 3) score += 2;
  else details.push("Limited text content — AI needs substantial text to understand your business");

  if (lists > 0 || tables > 0) {
    score += 2;
    details.push("Structured content (lists/tables) detected — AI can extract this easily");
  } else {
    details.push("No lists or tables — structured formats help AI extract and cite information");
  }

  if (faqPatterns > 0) {
    score += 3;
    details.push("FAQ section detected — great for conversational AI queries");
  }

  return {
    name: "Content Structure & Hierarchy",
    status: score >= 10 ? "pass" : score >= 5 ? "warn" : "fail",
    score: Math.min(score, 15),
    maxScore: 15,
    details: details.join(". ") || "Content structure analysis complete.",
    category: "content",
  };
}

async function checkSitemap(baseUrl: string): Promise<CheckResult> {
  const sitemapUrls = [
    `${baseUrl}/sitemap.xml`,
    `${baseUrl}/sitemap_index.xml`,
    `${baseUrl}/sitemap.txt`,
  ];

  for (const url of sitemapUrls) {
    const content = await fetchText(url);
    if (content && content.length > 100) {
      const urlCount = (content.match(/<loc>/gi) || []).length || (content.split("\n").filter((l) => l.trim().startsWith("http")).length);
      return {
        name: "XML Sitemap",
        status: "pass",
        score: 10,
        maxScore: 10,
        details: `Sitemap found with ~${urlCount || "multiple"} URLs. AI crawlers use sitemaps to discover all your pages efficiently.`,
        category: "technical",
      };
    }
  }

  return {
    name: "XML Sitemap",
    status: "fail",
    score: 0,
    maxScore: 10,
    details: "No sitemap found. A sitemap.xml helps AI crawlers discover all your pages, not just the homepage.",
    category: "technical",
  };
}

function checkPageSpeed(html: string, $: cheerio.CheerioAPI): CheckResult {
  const htmlSize = Buffer.byteLength(html, "utf8");
  const images = $("img").length;
  const lazyImages = $("img[loading='lazy']").length;
  const scripts = $("script[src]").length;
  const inlineScripts = $("script:not([src])").length;

  let score = 0;
  const details: string[] = [];

  if (htmlSize < 100000) {
    score += 3;
  } else {
    details.push(`Large HTML (${Math.round(htmlSize / 1024)}KB) — may slow AI crawler processing`);
  }

  if (images > 0 && lazyImages / images > 0.5) {
    score += 2;
    details.push("Good use of lazy loading for images");
  } else if (images > 5) {
    details.push("Consider adding lazy loading to images for faster crawling");
  } else {
    score += 2;
  }

  if (scripts < 15) {
    score += 3;
    details.push(`${scripts} external scripts — reasonable for AI crawler performance`);
  } else {
    score += 1;
    details.push(`${scripts} external scripts — heavy JS can interfere with AI content extraction`);
  }

  // Check for render-blocking patterns
  const hasPrerender = $('meta[name="robots"]').attr("content")?.includes("noindex");
  if (hasPrerender) {
    score -= 2;
    details.push("Warning: noindex meta tag detected — this prevents all search indexing");
  }

  return {
    name: "Page Performance & Crawlability",
    status: score >= 6 ? "pass" : score >= 3 ? "warn" : "fail",
    score: Math.min(Math.max(score, 0), 8),
    maxScore: 8,
    details: details.join(". ") || "Page performance is adequate for AI crawlers.",
    category: "accessibility",
  };
}

function checkContactAndTrust($: cheerio.CheerioAPI): CheckResult {
  const bodyText = $("body").text().toLowerCase();
  const links = $("a").map((_, el) => $(el).attr("href") || "").get();

  let score = 0;
  const details: string[] = [];

  // Check for contact info
  const hasPhone = /\(\d{3}\)\s*\d{3}[-.]?\d{4}|\d{3}[-.]?\d{3}[-.]?\d{4}/.test(bodyText);
  const hasEmail = /[\w.-]+@[\w.-]+\.\w{2,}/.test(bodyText);
  const hasAddress = /\d+\s+[\w\s]+(?:street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd)/i.test(bodyText);
  const hasContactPage = links.some((l) => /contact|about/i.test(l));

  if (hasPhone || hasEmail) score += 2;
  else details.push("No visible contact info (phone/email) — AI uses this for trust signals");

  if (hasAddress || hasContactPage) score += 1;
  else details.push("No physical address or contact page link found");

  // Check for social proof
  const hasSocial = links.some((l) => /facebook|twitter|x\.com|linkedin|instagram|youtube/i.test(l));
  if (hasSocial) {
    score += 2;
    details.push("Social media links found — good for entity verification");
  } else {
    details.push("No social media links — these help AI verify your business identity");
  }

  // Check for reviews/testimonials patterns
  const hasReviews = $("[itemtype*='Review'], .review, .testimonial, [data-rating]").length > 0;
  if (hasReviews) {
    score += 2;
    details.push("Reviews/testimonials detected — strong trust signal for AI recommendations");
  }

  return {
    name: "Trust Signals & Entity Identity",
    status: score >= 5 ? "pass" : score >= 2 ? "warn" : "fail",
    score: Math.min(score, 7),
    maxScore: 7,
    details: details.join(". ") || "Trust signals analysis complete.",
    category: "content",
  };
}

// ── FIX GENERATION ──

function generateLlmsTxt(url: string, $: cheerio.CheerioAPI): string {
  const baseUrl = getBaseUrl(url);
  const title = $("title").text().trim() || new URL(url).hostname;
  const description = $('meta[name="description"]').attr("content")?.trim() || "";

  // Extract nav links
  const navLinks: { text: string; href: string }[] = [];
  $("nav a, header a, [role='navigation'] a").each((_, el) => {
    const text = $(el).text().trim();
    const href = $(el).attr("href");
    if (text && href && !href.startsWith("#") && !href.startsWith("javascript")) {
      const fullUrl = href.startsWith("http") ? href : `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`;
      navLinks.push({ text, href: fullUrl });
    }
  });

  // Deduplicate
  const seen = new Set<string>();
  const uniqueLinks = navLinks.filter((l) => {
    if (seen.has(l.href)) return false;
    seen.add(l.href);
    return true;
  }).slice(0, 20);

  let llmsTxt = `# ${title}\n\n`;
  llmsTxt += `> ${description || `${title} - Official website`}\n\n`;
  llmsTxt += `This file provides information about ${title} to help AI assistants understand our business and direct users to the right resources.\n\n`;

  if (uniqueLinks.length > 0) {
    llmsTxt += `## Main Pages\n\n`;
    for (const link of uniqueLinks) {
      llmsTxt += `- [${link.text}](${link.href}): ${link.text} page\n`;
    }
    llmsTxt += "\n";
  }

  llmsTxt += `## About\n\n`;
  llmsTxt += `- [Homepage](${baseUrl}): Main entry point for ${title}\n`;

  return llmsTxt;
}

function generateSchemaMarkup(url: string, $: cheerio.CheerioAPI): string {
  const title = $("title").text().trim() || new URL(url).hostname;
  const description = $('meta[name="description"]').attr("content")?.trim() || `${title} official website`;
  const baseUrl = getBaseUrl(url);

  // Detect business type from content
  const bodyText = $("body").text().toLowerCase();
  let businessType = "Organization";
  if (/restaurant|menu|dining|food|cafe|bistro/i.test(bodyText)) businessType = "Restaurant";
  else if (/shop|store|buy|cart|product|price/i.test(bodyText)) businessType = "Store";
  else if (/doctor|clinic|health|medical|dental/i.test(bodyText)) businessType = "MedicalBusiness";
  else if (/lawyer|attorney|legal|law firm/i.test(bodyText)) businessType = "LegalService";
  else if (/plumber|electrician|contractor|repair|hvac/i.test(bodyText)) businessType = "HomeAndConstructionBusiness";
  else if (/salon|spa|beauty|hair|nail/i.test(bodyText)) businessType = "HealthAndBeautyBusiness";

  // Extract social links
  const socialLinks: string[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (/facebook\.com|twitter\.com|x\.com|linkedin\.com|instagram\.com|youtube\.com/i.test(href)) {
      socialLinks.push(href);
    }
  });

  // Build schema
  const schema: any = {
    "@context": "https://schema.org",
    "@type": businessType,
    name: title,
    description: description,
    url: baseUrl,
  };

  if (socialLinks.length > 0) {
    schema.sameAs = [...new Set(socialLinks)];
  }

  // Extract phone if present
  const phoneMatch = bodyText.match(/\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
  if (phoneMatch) {
    schema.telephone = phoneMatch[0];
  }

  // Build WebSite schema
  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: title,
    url: baseUrl,
  };

  // Extract FAQ content if present
  const faqItems: { question: string; answer: string }[] = [];
  $("details").each((_, el) => {
    const q = $(el).find("summary").text().trim();
    const a = $(el).text().replace(q, "").trim();
    if (q && a) faqItems.push({ question: q, answer: a.substring(0, 300) });
  });

  // Also check for common FAQ patterns
  $(".faq-item, .faq__item, [class*='faq'] > div").each((_, el) => {
    const q = $(el).find("h3, h4, .question, dt").first().text().trim();
    const a = $(el).find("p, .answer, dd").first().text().trim();
    if (q && a) faqItems.push({ question: q, answer: a.substring(0, 300) });
  });

  let output = `<!-- Organization/Business Schema -->\n<script type="application/ld+json">\n${JSON.stringify(schema, null, 2)}\n</script>\n\n`;
  output += `<!-- WebSite Schema -->\n<script type="application/ld+json">\n${JSON.stringify(websiteSchema, null, 2)}\n</script>`;

  if (faqItems.length > 0) {
    const faqSchema = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqItems.slice(0, 10).map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    };
    output += `\n\n<!-- FAQ Schema -->\n<script type="application/ld+json">\n${JSON.stringify(faqSchema, null, 2)}\n</script>`;
  }

  return output;
}

function generateRobotsTxtPatch(existingRobots: string | null): string {
  const aiCrawlerRules = `# ── AI Search Crawlers ──
# Allow AI search engines to index your site for AI-powered search results

User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: anthropic-ai
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: cohere-ai
Allow: /
`;

  if (!existingRobots) {
    return `# robots.txt for AI Search Optimization
# Generated by Agentsight

User-agent: *
Allow: /

Sitemap: [YOUR_SITEMAP_URL]

${aiCrawlerRules}`;
  }

  return `# ── ADD THESE LINES TO YOUR EXISTING robots.txt ──
# Paste the following at the END of your current robots.txt file

${aiCrawlerRules}`;
}

function generateActionChecklist(checks: CheckResult[]): string[] {
  const actions: string[] = [];

  for (const check of checks) {
    if (check.status === "fail" || check.status === "warn") {
      switch (check.name) {
        case "llms.txt File":
          actions.push("Upload the generated llms.txt file to your website's root directory (same location as robots.txt)");
          break;
        case "robots.txt AI Crawler Access":
          actions.push("Update your robots.txt to allow AI crawlers — use the generated patch file");
          break;
        case "Schema Markup (Structured Data)":
          actions.push("Add the generated JSON-LD schema markup to your homepage's <head> section");
          break;
        case "Meta Tags & Open Graph":
          actions.push("Add or optimize meta title, description, and Open Graph tags on all pages");
          break;
        case "Content Structure & Hierarchy":
          actions.push("Restructure content with clear H1/H2/H3 hierarchy and add FAQ sections");
          actions.push("Add bullet lists and tables where appropriate — AI extracts structured content more reliably");
          break;
        case "XML Sitemap":
          actions.push("Create and submit an XML sitemap at /sitemap.xml listing all important pages");
          break;
        case "Trust Signals & Entity Identity":
          actions.push("Add visible contact information, social media links, and customer reviews to build entity trust");
          break;
        case "Page Performance & Crawlability":
          actions.push("Optimize page performance — reduce script count, add lazy loading to images");
          break;
      }
    }
  }

  if (actions.length === 0) {
    actions.push("Your site is well-optimized for AI search. Monitor your visibility monthly and keep content fresh.");
  }

  return actions;
}

// ── GRADE CALCULATOR ──
function calculateGrade(score: number, maxScore: number): string {
  const pct = (score / maxScore) * 100;
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 45) return "D";
  return "F";
}

// ── MAIN SCAN FUNCTION ──
export async function scanUrl(rawUrl: string): Promise<ScanResponse> {
  const startTime = Date.now();
  const url = normalizeUrl(rawUrl);
  const baseUrl = getBaseUrl(url);

  // Fetch the main page
  const html = await fetchText(url);
  if (!html) {
    throw new Error(`Could not fetch ${url}. Please check the URL and try again.`);
  }

  const $ = cheerio.load(html);

  // Run all checks
  const [llmsCheck, robotsResult, sitemapCheck] = await Promise.all([
    checkLlmsTxt(baseUrl),
    checkRobotsTxt(baseUrl),
    checkSitemap(baseUrl),
  ]);

  const schemaCheck = checkSchemaMarkup($);
  const metaCheck = checkMetaTags($);
  const contentCheck = checkContentStructure($);
  const speedCheck = checkPageSpeed(html, $);
  const trustCheck = checkContactAndTrust($);

  const checks: CheckResult[] = [
    llmsCheck,
    robotsResult.check,
    schemaCheck,
    metaCheck,
    contentCheck,
    sitemapCheck,
    speedCheck,
    trustCheck,
  ];

  const totalScore = checks.reduce((sum, c) => sum + c.score, 0);
  const maxScore = checks.reduce((sum, c) => sum + c.maxScore, 0);

  const results: ScanResults = {
    url,
    score: totalScore,
    maxScore,
    grade: calculateGrade(totalScore, maxScore),
    checks,
    metadata: {
      title: $("title").text().trim() || new URL(url).hostname,
      description: $('meta[name="description"]').attr("content")?.trim() || "",
      pageCount: 1,
      scanDuration: Date.now() - startTime,
    },
  };

  const fixes: FixFiles = {
    llmsTxt: generateLlmsTxt(url, $),
    schemaMarkup: generateSchemaMarkup(url, $),
    robotsTxtPatch: generateRobotsTxtPatch(robotsResult.content),
    actionChecklist: generateActionChecklist(checks),
  };

  return { results, fixes };
}
