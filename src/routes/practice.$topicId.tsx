import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { questionsForTopic } from "@/lib/shiftlife/content/lessons";
import { useAppStore } from "@/lib/shiftlife/store";
import { uid } from "@/lib/utils";
import type { PracticeQuestion } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/practice/$topicId")({ component: PracticePage });

function PracticePage() {
  const { topicId } = Route.useParams();
  const topic = useAppStore((s) => s.topics.find((t) => t.id === topicId));
  const custom = useAppStore((s) => s.customQuestions);
  const record = useAppStore((s) => s.recordAttempt);
  const addQ = useAppStore((s) => s.addCustomQuestion);
  const questions = useMemo(() => questionsForTopic(topicId, custom), [topicId, custom]);
  const [idx, setIdx] = useState(0);
  const [given, setGiven] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [mode, setMode] = useState<"learn" | "practice" | "timed">("practice");
  const [started] = useState(() => Date.now());
  const [limit, setLimit] = useState(0);
  const [importText, setImportText] = useState("");
  const q = questions[idx];

  if (!topic) return <p>Topic not found.</p>;

  const check = (value?: string) => {
    if (!q) return;
    const g = (value ?? given).trim();
    const ok = normalize(g) === normalize(q.answer);
    record({
      questionId: q.id,
      topicId: q.topicId,
      subjectId: q.subjectId,
      given: g,
      correct: ok,
      seconds: Math.max(1, Math.round((Date.now() - started) / 1000)),
      mode,
      stem: q.stem,
      answer: q.answer,
      explanation: q.explanation,
    });
    setRevealed(true);
    toast(ok ? "Correct" : "Saved to mistake notebook");
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        <Link to="/study/$subject" params={{ subject: topic.subjectId }} className="underline">
          {topic.subjectId}
        </Link>
      </p>
      <h1 className="font-display text-3xl">{topic.title}</h1>
      <div className="flex flex-wrap gap-1">
        {(["learn", "practice", "timed"] as const).map((m) => (
          <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} onClick={() => setMode(m)}>
            {m}
          </Button>
        ))}
      </div>
      {mode === "timed" ? (
        <p className="text-xs text-muted-foreground">Timer is local to this session. Set a minute cap if you want, then work the set.</p>
      ) : null}
      {mode === "timed" ? (
        <Input type="number" value={limit} onChange={(e) => setLimit(Number(e.target.value) || 0)} placeholder="Optional minutes" />
      ) : null}
      {q ? (
        <Card>
          <CardContent className="space-y-3">
            <div className="flex justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {idx + 1}/{questions.length}
              </p>
              <Badge tone={q.source === "verified-pyq" ? "ok" : "mute"}>
                {q.source === "verified-pyq" ? "Verified PYQ" : q.source === "user" ? "Your question" : "Generated practice — not an official SSC question"}
              </Badge>
            </div>
            <p className="text-base">{q.stem}</p>
            {q.options ? (
              <div className="grid gap-2">
                {q.options.map((opt) => (
                  <Button
                    key={opt}
                    variant={given === opt ? "default" : "outline"}
                    className="h-auto min-h-11 justify-start whitespace-normal py-2 text-left"
                    onClick={() => {
                      setGiven(opt);
                      if (!revealed) check(opt);
                    }}
                  >
                    {opt}
                  </Button>
                ))}
              </div>
            ) : (
              <Input value={given} onChange={(e) => setGiven(e.target.value)} placeholder="Type the answer" />
            )}
            {!q.options ? (
              <Button onClick={() => check()} disabled={revealed}>
                Check
              </Button>
            ) : null}
            {revealed ? (
              <div className="rounded-md bg-muted p-3 text-sm">
                <p>Answer: {q.answer}</p>
                <p className="mt-1 text-muted-foreground">{q.explanation}</p>
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setIdx((i) => Math.max(0, i - 1));
                  setGiven("");
                  setRevealed(false);
                }}
              >
                Prev
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  setIdx((i) => Math.min(questions.length - 1, i + 1));
                  setGiven("");
                  setRevealed(false);
                }}
              >
                Next
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">No questions yet. Add your own below.</p>
      )}
      <Card>
        <CardContent className="space-y-2">
          <p className="font-medium">Add a question you own</p>
          <p className="text-xs text-muted-foreground">
            Paste material you have the right to use. It is stored only on this device and labelled as yours — never as a PYQ.
          </p>
          <Textarea value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Question | answer | explanation" />
          <Button
            variant="outline"
            onClick={() => {
              const [stem, answer, explanation] = importText.split("|").map((s) => s.trim());
              if (!stem || !answer) return;
              const row: PracticeQuestion = {
                id: uid("uq"),
                topicId,
                subjectId: topic.subjectId,
                stem,
                answer,
                explanation: explanation || "",
                difficulty: 2,
                source: "user",
                tags: ["user"],
              };
              addQ(row);
              setImportText("");
              toast("Saved locally");
            }}
          >
            Save question
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/₹/g, "").replace(/,/g, "").replace(/\s+/g, " ").trim();
}
