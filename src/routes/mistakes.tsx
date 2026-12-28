import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAppStore } from "@/lib/shiftlife/store";

export const Route = createFileRoute("/mistakes")({ component: MistakesPage });

function MistakesPage() {
  const rows = useAppStore((s) => s.mistakes);
  const resolve = useAppStore((s) => s.resolveMistake);
  const open = rows.filter((m) => !m.resolved);
  const done = rows.filter((m) => m.resolved);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Mistake notebook</h1>
      <p className="text-sm text-muted-foreground">Wrong answers land here with a retry date. Nothing is marked complete for you.</p>
      {open.length === 0 ? <p className="text-sm text-muted-foreground">No open mistakes.</p> : null}
      {open.map((m) => (
        <Card key={m.id}>
          <CardContent className="space-y-2">
            <p className="text-sm">{m.stem}</p>
            <p className="text-sm text-muted-foreground">You: {m.given}</p>
            <p className="text-sm">Correct: {m.answer}</p>
            <p className="text-sm text-muted-foreground">{m.explanation}</p>
            <p className="text-xs text-muted-foreground">Retry {m.retryDate}</p>
            <div className="flex gap-2">
              <Button size="sm" asChild>
                <Link to="/practice/$topicId" params={{ topicId: m.topicId }}>
                  Retry
                </Link>
              </Button>
              <Button size="sm" variant="outline" onClick={() => resolve(m.id)}>
                Mark reviewed
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {done.length ? <p className="text-xs text-muted-foreground">{done.length} reviewed</p> : null}
    </div>
  );
}
