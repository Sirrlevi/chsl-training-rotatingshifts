import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/lib/shiftlife/store";
import { useClock } from "@/hooks/use-clock";

export const Route = createFileRoute("/exam")({ component: ExamPage });

function ExamPage() {
  const exam = useAppStore((s) => s.exam);
  const patch = useAppStore((s) => s.patchExam);
  const { dateKey } = useClock();
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl">Exam tracker</h1>
      <p className="rounded-md bg-muted p-3 text-sm">
        Dates and statuses you type here are yours. ShiftLife never claims an SSC notice is official. Verify on the Commission website.
      </p>
      <Card>
        <CardContent className="space-y-3">
          <Label>Exam name</Label>
          <Input defaultValue={exam.examName} onBlur={(e) => patch({ examName: e.target.value })} />
          <Label>Notice URL</Label>
          <Input defaultValue={exam.noticeUrl} onBlur={(e) => patch({ noticeUrl: e.target.value })} />
          <Label>Notice status (your words)</Label>
          <Input defaultValue={exam.noticeStatus} onBlur={(e) => patch({ noticeStatus: e.target.value })} />
          <Label>Application status</Label>
          <Input defaultValue={exam.applicationStatus} onBlur={(e) => patch({ applicationStatus: e.target.value })} />
          <Label>Application deadline (your entry)</Label>
          <Input type="date" defaultValue={exam.applicationDeadline} onBlur={(e) => patch({ applicationDeadline: e.target.value })} />
          <Label>Admit card</Label>
          <Input defaultValue={exam.admitCardStatus} onBlur={(e) => patch({ admitCardStatus: e.target.value })} />
          <Label>Exam city</Label>
          <Input defaultValue={exam.examCity} onBlur={(e) => patch({ examCity: e.target.value })} />
          <Label>Exam date (your entry)</Label>
          <Input type="date" defaultValue={exam.examDate} onBlur={(e) => patch({ examDate: e.target.value })} />
          <Label>Result status</Label>
          <Input defaultValue={exam.resultStatus} onBlur={(e) => patch({ resultStatus: e.target.value })} />
          <Label>Notes</Label>
          <Textarea defaultValue={exam.notes} onBlur={(e) => patch({ notes: e.target.value })} />
          <Button
            variant="outline"
            onClick={() => {
              patch({ lastVerified: dateKey });
              toast("Marked as last checked by you — not an official confirmation");
            }}
          >
            I checked the official site today
          </Button>
          {exam.lastVerified ? <p className="text-xs text-muted-foreground">You last checked {exam.lastVerified}</p> : null}
        </CardContent>
      </Card>
      <AddAffair />
      <p className="text-xs text-muted-foreground">
        CGL remains a later optional goal. Do not mix CGL vacancy rumours into this CHSL tracker.
      </p>
    </div>
  );
}

function AddAffair() {
  const add = useAppStore((s) => s.addCurrentAffairs);
  return (
    <Card>
      <CardContent className="space-y-2">
        <h2 className="font-display text-xl">Add current affairs</h2>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const title = String(fd.get("title") ?? "").trim();
            const source = String(fd.get("source") ?? "").trim();
            const date = String(fd.get("date") ?? "").trim();
            if (!title || !source || !date) {
              toast("Title, source and date are required");
              return;
            }
            add({
              title,
              body: String(fd.get("body") ?? ""),
              source,
              date,
              topic: String(fd.get("topic") ?? "CA"),
            });
            e.currentTarget.reset();
            toast("Saved with source and date");
          }}
        >
          <Input name="title" placeholder="Headline" />
          <Input name="source" placeholder="Source (newspaper / PIB / magazine)" />
          <Input name="date" type="date" />
          <Input name="topic" placeholder="Topic" />
          <Textarea name="body" placeholder="Notes" />
          <Button type="submit" className="w-full">
            Save
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
