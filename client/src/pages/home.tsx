import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { PerplexityAttribution } from "@/components/PerplexityAttribution";
import {
  Search,
  Shield,
  FileCode,
  Bot,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Zap,
  FileText,
  Code2,
  ClipboardList,
  Globe,
  ArrowRight,
  Loader2,
  Eye,
} from "lucide-react";
import type { ScanResponse, CheckResult } from "@shared/schema";

function AgentsightLogo() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-label="Agentsight logo">
      <rect x="2" y="2" width="28" height="28" rx="6" stroke="currentColor" strokeWidth="2" />
      <circle cx="16" cy="14" r="5" stroke="currentColor" strokeWidth="2" />
      <path d="M8 26c0-4.418 3.582-8 8-8s8 3.582 8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="14" r="1.5" fill="currentColor" />
    </svg>
  );
}

function StatusIcon({ status }: { status: CheckResult["status"] }) {
  if (status === "pass") return <CheckCircle2 className="h-5 w-5 text-emerald-500" />;
  if (status === "warn") return <AlertTriangle className="h-5 w-5 text-amber-500" />;
  return <XCircle className="h-5 w-5 text-red-500" />;
}

function ScoreRing({ score, maxScore, grade }: { score: number; maxScore: number; grade: string }) {
  const pct = Math.round((score / maxScore) * 100);
  const circumference = 2 * Math.PI * 54;
  const offset = circumference - (pct / 100) * circumference;
  const color =
    pct >= 80 ? "text-emerald-500" : pct >= 60 ? "text-amber-500" : "text-red-500";

  return (
    <div className="relative w-40 h-40 mx-auto">
      <svg className="w-40 h-40 -rotate-90" viewBox="0 0 120 120">
        <circle
          cx="60" cy="60" r="54"
          fill="none"
          stroke="hsl(var(--border))"
          strokeWidth="8"
        />
        <circle
          cx="60" cy="60" r="54"
          fill="none"
          className={color}
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-3xl font-bold ${color}`}>{grade}</span>
        <span className="text-sm text-muted-foreground">{pct}/100</span>
      </div>
    </div>
  );
}

function downloadFile(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const { toast } = useToast();

  const scanMutation = useMutation({
    mutationFn: async (scanUrl: string) => {
      const res = await apiRequest("POST", "/api/scan", { url: scanUrl });
      return res.json() as Promise<ScanResponse>;
    },
    onSuccess: (data) => {
      setScanData(data);
    },
    onError: (error: Error) => {
      let msg = "Could not scan this URL. Please check it and try again.";
      try {
        const match = error.message.match(/\{.*\}/);
        if (match) msg = JSON.parse(match[0]).error || msg;
      } catch {}
      toast({
        title: "Scan Failed",
        description: msg,
        variant: "destructive",
      });
    },
  });

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setScanData(null);
    scanMutation.mutate(url.trim());
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/60 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-primary">
            <AgentsightLogo />
            <span className="font-semibold text-foreground tracking-tight">Agentsight</span>
          </div>
          <Badge variant="secondary" className="text-xs">Beta</Badge>
        </div>
      </header>

      {/* Hero / Scan Section */}
      {!scanData && (
        <section className="py-16 sm:py-24 px-4 sm:px-6">
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
              <Eye className="h-3.5 w-3.5" />
              AI Search Readiness Scanner
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground mb-3">
              Can AI find your business?
            </h1>
            <p className="text-muted-foreground mb-10 max-w-lg mx-auto leading-relaxed">
              60% of searches now end without a click. AI tools like ChatGPT and Perplexity
              are replacing Google for millions of users. Scan your website to see how visible
              you are to AI search — and get fix files you can deploy today.
            </p>

            <form onSubmit={handleScan} className="flex gap-2 max-w-lg mx-auto" data-testid="scan-form">
              <div className="relative flex-1">
                <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  data-testid="url-input"
                  type="text"
                  placeholder="yourwebsite.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="pl-10 h-11"
                  disabled={scanMutation.isPending}
                />
              </div>
              <Button
                data-testid="scan-button"
                type="submit"
                disabled={scanMutation.isPending || !url.trim()}
                className="h-11 px-6"
              >
                {scanMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Scanning
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 mr-2" />
                    Scan
                  </>
                )}
              </Button>
            </form>

            {scanMutation.isPending && (
              <div className="mt-8 max-w-lg mx-auto">
                <div className="flex items-center gap-3 text-sm text-muted-foreground mb-3">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Analyzing your website for AI search readiness...
                </div>
                <Progress value={33} className="h-1.5" />
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-muted-foreground">
                  {["Checking llms.txt", "Analyzing robots.txt", "Scanning schema", "Testing structure"].map((step) => (
                    <div key={step} className="flex items-center gap-1.5">
                      <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                      {step}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Feature cards */}
            {!scanMutation.isPending && (
              <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
                {[
                  { icon: Shield, title: "8-Point AI Audit", desc: "Checks llms.txt, robots.txt, schema, meta tags, content structure, sitemap, performance, and trust signals" },
                  { icon: FileCode, title: "Fix Files Generated", desc: "Download ready-to-deploy llms.txt, JSON-LD schema markup, and robots.txt patches" },
                  { icon: Zap, title: "Plain-English Actions", desc: "Get a prioritized checklist of what to fix first — no jargon, no guesswork" },
                ].map((f) => (
                  <Card key={f.title} className="border-border/60">
                    <CardContent className="pt-5 pb-4 px-4">
                      <f.icon className="h-5 w-5 text-primary mb-3" />
                      <h3 className="font-semibold text-sm mb-1">{f.title}</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Results Section */}
      {scanData && (
        <section className="py-8 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto">
            {/* Back / Rescan */}
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-semibold text-foreground">Scan Results</h2>
                <p className="text-sm text-muted-foreground mt-0.5 truncate max-w-md">
                  {scanData.results.url}
                </p>
              </div>
              <Button
                data-testid="new-scan-button"
                variant="outline"
                size="sm"
                onClick={() => { setScanData(null); setUrl(""); }}
              >
                New Scan
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Score Card */}
              <Card className="border-border/60">
                <CardContent className="pt-6 pb-4 text-center">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-4">
                    AI Readiness Score
                  </p>
                  <ScoreRing
                    score={scanData.results.score}
                    maxScore={scanData.results.maxScore}
                    grade={scanData.results.grade}
                  />
                  <p className="text-sm text-muted-foreground mt-4">
                    {scanData.results.score}/{scanData.results.maxScore} points
                  </p>
                  <div className="mt-4 flex justify-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      {scanData.results.checks.filter((c) => c.status === "pass").length} pass
                    </span>
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                      {scanData.results.checks.filter((c) => c.status === "warn").length} warn
                    </span>
                    <span className="flex items-center gap-1.5">
                      <XCircle className="h-3.5 w-3.5 text-red-500" />
                      {scanData.results.checks.filter((c) => c.status === "fail").length} fail
                    </span>
                  </div>
                  <div className="mt-4 pt-4 border-t border-border/60 text-xs text-muted-foreground">
                    Scanned in {(scanData.results.metadata.scanDuration / 1000).toFixed(1)}s
                  </div>
                </CardContent>
              </Card>

              {/* Check Details */}
              <Card className="lg:col-span-2 border-border/60">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Detailed Checks</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 pt-0">
                  {scanData.results.checks.map((check) => (
                    <div
                      key={check.name}
                      data-testid={`check-${check.name.toLowerCase().replace(/\s+/g, "-")}`}
                      className="flex items-start gap-3 p-3 rounded-lg hover:bg-muted/40 transition-colors"
                    >
                      <StatusIcon status={check.status} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-medium">{check.name}</h4>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {check.score}/{check.maxScore}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                          {check.details}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Fix Files & Actions */}
            <div className="mt-6">
              <Tabs defaultValue="fixes" className="w-full">
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="fixes" className="gap-1.5">
                    <Download className="h-3.5 w-3.5" />
                    Fix Files
                  </TabsTrigger>
                  <TabsTrigger value="checklist" className="gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5" />
                    Action Plan
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="fixes" className="mt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Card className="border-border/60">
                      <CardContent className="pt-5 pb-4">
                        <div className="flex items-center gap-2 mb-3">
                          <FileText className="h-4 w-4 text-primary" />
                          <h4 className="font-medium text-sm">llms.txt</h4>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                          Upload to your website root. Helps ChatGPT, Claude, and Perplexity understand your business.
                        </p>
                        <Button
                          data-testid="download-llms-txt"
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => downloadFile(scanData.fixes.llmsTxt, "llms.txt")}
                        >
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                          Download llms.txt
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="border-border/60">
                      <CardContent className="pt-5 pb-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Code2 className="h-4 w-4 text-primary" />
                          <h4 className="font-medium text-sm">Schema Markup</h4>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                          Add to your HTML &lt;head&gt;. JSON-LD structured data for AI search engines.
                        </p>
                        <Button
                          data-testid="download-schema"
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => downloadFile(scanData.fixes.schemaMarkup, "schema-markup.html")}
                        >
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                          Download Schema
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="border-border/60">
                      <CardContent className="pt-5 pb-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Bot className="h-4 w-4 text-primary" />
                          <h4 className="font-medium text-sm">robots.txt Patch</h4>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                          Add AI crawler rules to your robots.txt so GPTBot, ClaudeBot, and others can index your site.
                        </p>
                        <Button
                          data-testid="download-robots"
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => downloadFile(scanData.fixes.robotsTxtPatch, "robots-txt-patch.txt")}
                        >
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                          Download Patch
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                <TabsContent value="checklist" className="mt-4">
                  <Card className="border-border/60">
                    <CardContent className="pt-5 pb-4">
                      <h4 className="font-medium text-sm mb-4 flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 text-primary" />
                        Your AI Search Action Plan
                      </h4>
                      <div className="space-y-3">
                        {scanData.fixes.actionChecklist.map((action, i) => (
                          <div key={i} className="flex items-start gap-3">
                            <div className="flex items-center justify-center h-5 w-5 rounded-full bg-primary/10 text-primary text-xs font-bold shrink-0 mt-0.5">
                              {i + 1}
                            </div>
                            <p className="text-sm text-foreground leading-relaxed">{action}</p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>

            {/* CTA */}
            <div className="mt-8 text-center py-8 border-t border-border/60">
              <p className="text-sm text-muted-foreground mb-3">
                Need help implementing these fixes?
              </p>
              <Button
                variant="outline"
                onClick={() => { setScanData(null); setUrl(""); }}
                className="gap-2"
              >
                Scan Another Site
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-border/60 py-6 px-4 sm:px-6 mt-auto">
        <div className="max-w-5xl mx-auto flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <AgentsightLogo />
            <span>Agentsight</span>
          </div>
          <PerplexityAttribution />
        </div>
      </footer>
    </div>
  );
}
