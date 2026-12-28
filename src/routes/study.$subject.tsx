import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { STATIC_NOTES } from "@/lib/shiftlife/content/gk";
import { lessonForTopic } from "@/lib/shiftlife/content/lessons";
import { SUBJECT_META } from "@/lib/shiftlife/content/syllabus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useAppStore } from "@/lib/shiftlife/store";
import type { SubjectId, TopicStatus } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/study/$subject")({ component: SubjectPage });

const STATUSES: TopicStatus[] = ["not-started", "learning", "practice", "revision", "completed"];

function SubjectPage() {
  const { subject } = Route.useParams();
  const subjectId = subject as SubjectId;
  const meta = SUBJECT_META[subjectId];
  // Select the stable array and filter afterwards — a selector that returns a new array on
  // every call makes React re-render forever ("Maximum update depth exceeded", error #185).
  const allTopics = useAppStore((s) => s.topics);
  const topics = useMemo(() => allTopics.filter((t) => t.subjectId === subjectId), [allTopics, subjectId]);
  const setStatus = useAppStore((s) => s.setTopicStatus);
  const setNotes = useAppStore((s) => s.setTopicNotes);
  const setConf = useAppStore((s) => s.setTopicConfidence);
  const affairs = useAppStore((s) => s.currentAffairs);
  if (!meta) {
    return <p>Unknown subject.</p>;
  }
  return (
    <div className="space-y-4">
      <p className="text-xs tracking-widest text-muted-foreground uppercase">{meta.tier}</p>
      <h1 className="font-display text-3xl">{meta.title}</h1>
      <p className="text-sm text-muted-foreground">{meta.blurb}</p>
      {subjectId === "english" ? <VocabBox /> : null}
      {subjectId === "gk" ? (
        <Card>
          <CardContent className="space-y-2">
            <p className="text-xs uppercase text-muted-foreground">Current affairs</p>
            {affairs.map((a) => (
              <div key={a.id} className="rounded-md bg-muted p-3">
                <p className="font-medium">{a.title}</p>
                <p className="text-sm text-muted-foreground">{a.body}</p>
                <p className="text-xs text-muted-foreground">
                  {a.date} · {a.source}
                </p>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Stale undated notes are not shown as current. Add dated items on the Exam tracker.
            </p>
          </CardContent>
        </Card>
      ) : null}
      {topics.map((t) => {
        const lesson = lessonForTopic(t.id);
        const acc = t.questionsAttempted ? Math.round((t.questionsCorrect / t.questionsAttempted) * 100) : 0;
        const note = STATIC_NOTES[t.id];
        return (
          <Card key={t.id}>
            <CardContent className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-muted-foreground">{t.chapter}</p>
                  <h2 className="font-display text-xl">{t.title}</h2>
                </div>
                {t.beginner ? <Badge tone="ok">Foundation</Badge> : null}
              </div>
              <Progress value={statusPct(t.status)} />
              <p className="text-xs text-muted-foreground">
                {t.minutesSpent}m · {t.questionsAttempted} q · {acc}% · confidence {t.confidence}/5
                {t.nextRevision ? ` · revise ${t.nextRevision}` : ""}
              </p>
              {lesson ? (
                <details className="rounded-md bg-muted p-3 text-sm">
                  <summary className="cursor-pointer font-medium">{lesson.title}</summary>
                  <p className="mt-2 whitespace-pre-wrap">{lesson.body}</p>
                  {lesson.examples.map((ex, i) => (
                    <div key={i} className="mt-3">
                      <p className="font-medium">{ex.prompt}</p>
                      <ol className="mt-1 list-decimal pl-4 text-muted-foreground">
                        {ex.steps.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ol>
                      <p className="mt-1">Answer: {ex.answer}</p>
                    </div>
                  ))}
                </details>
              ) : note ? (
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{note}</p>
              ) : null}
              <div className="flex flex-wrap gap-1">
                {STATUSES.map((st) => (
                  <Button key={st} size="sm" variant={t.status === st ? "default" : "outline"} onClick={() => setStatus(t.id, st)}>
                    {st.replace("-", " ")}
                  </Button>
                ))}
              </div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`size-9 rounded-md ${t.confidence === n ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                    onClick={() => setConf(t.id, n as 1 | 2 | 3 | 4 | 5)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <Textarea
                value={t.notes}
                onChange={(e) => setNotes(t.id, e.target.value)}
                placeholder="Your notes (saved on this device)"
              />
              <Button asChild className="w-full">
                <Link to="/practice/$topicId" params={{ topicId: t.id }}>
                  Practice
                </Link>
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function VocabBox() {
  const vocab = useAppStore((s) => s.vocab);
  const add = useAppStore((s) => s.addVocab);
  const [word, setWord] = useState("");
  const [meaning, setMeaning] = useState("");
  const [example, setExample] = useState("");
  return (
    <Card>
      <CardContent className="space-y-2">
        <h2 className="font-display text-xl">Word bank</h2>
        <Input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Word" />
        <Input value={meaning} onChange={(e) => setMeaning(e.target.value)} placeholder="Meaning" />
        <Input value={example} onChange={(e) => setExample(e.target.value)} placeholder="Example" />
        <Button
          size="sm"
          onClick={() => {
            if (!word.trim() || !meaning.trim()) return;
            add({ word: word.trim(), meaning: meaning.trim(), example, nextRevision: null, mastered: false });
            setWord("");
            setMeaning("");
            setExample("");
            toast("Word saved");
          }}
        >
          Save word
        </Button>
        {vocab.slice(0, 8).map((v) => (
          <p key={v.id} className="text-sm">
            <span className="font-medium">{v.word}</span> — {v.meaning}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}

function statusPct(s: TopicStatus): number {
  return { "not-started": 0, learning: 25, practice: 50, revision: 75, completed: 100 }[s];
}
