import { createFileRoute, Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { SUBJECT_META } from "@/lib/shiftlife/content/syllabus";
import { subjectStats } from "@/lib/shiftlife/analytics";
import { useAppStore } from "@/lib/shiftlife/store";
import type { SubjectId } from "@/lib/shiftlife/types";

export const Route = createFileRoute("/study")({ component: StudyPage });

const ORDER: SubjectId[] = ["maths", "reasoning", "english", "gk", "computer", "typing"];

function StudyPage() {
  const topics = useAppStore((s) => s.topics);
  const stats = subjectStats(useAppStore.getState());
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Study</h1>
      <p className="text-sm text-muted-foreground">
        SSC CHSL tracker. Pattern fields are editable in Settings / Exam — nothing here is an official notice.
      </p>
      <div className="space-y-3">
        {ORDER.map((id) => {
          const meta = SUBJECT_META[id];
          const list = topics.filter((t) => t.subjectId === id);
          const done = list.filter((t) => t.status === "completed").length;
          const st = stats[id];
          return (
            <Link key={id} to="/study/$subject" params={{ subject: id }} className="block">
              <Card>
                <CardContent className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-xl">{meta.title}</h2>
                      <p className="text-sm text-muted-foreground">{meta.blurb}</p>
                    </div>
                    <Badge tone="mute">{meta.tier}</Badge>
                  </div>
                  <Progress value={list.length ? (done / list.length) * 100 : 0} />
                  <p className="text-xs text-muted-foreground">
                    {done}/{list.length} modules · {st.attempted} questions · {st.accuracy}% accuracy · {st.minutes}m
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
      <Link to="/mistakes" className="block text-sm underline">
        Open mistake notebook
      </Link>
    </div>
  );
}
