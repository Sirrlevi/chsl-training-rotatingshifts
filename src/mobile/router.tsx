/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Client-only router for the Android (Capacitor) build.
 *
 * `src/routes/__root.tsx` renders a full <html> document for server rendering, which does
 * not work inside an APK. This file re-creates the same route tree under a small SPA root
 * and uses hash-based URLs (#/planner) so it works from the app's local files.
 *
 * If you add a new page in `src/routes/`, import it below and add it to `addChildren([...])`.
 */
import {
  createHashHistory,
  createRootRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { AppProviders } from "@/components/providers";
import { AppErrorComponent } from "@/lib/error-component";

import { Route as IndexRouteImport } from "@/routes/index";
import { Route as AnalyticsRouteImport } from "@/routes/analytics";
import { Route as AttendanceRouteImport } from "@/routes/attendance";
import { Route as CalendarRouteImport } from "@/routes/calendar";
import { Route as ExamRouteImport } from "@/routes/exam";
import { Route as FitnessRouteImport } from "@/routes/fitness";
import { Route as HolidaysRouteImport } from "@/routes/holidays";
import { Route as IncomeRouteImport } from "@/routes/income";
import { Route as MistakesRouteImport } from "@/routes/mistakes";
import { Route as PlannerRouteImport } from "@/routes/planner";
import { Route as SalaryRouteImport } from "@/routes/salary";
import { Route as SettingsRouteImport } from "@/routes/settings";
import { Route as SleepRouteImport } from "@/routes/sleep";
import { Route as StudyRouteImport } from "@/routes/study";
import { Route as TypingRouteImport } from "@/routes/typing";
import { Route as PracticeTopicIdRouteImport } from "@/routes/practice.$topicId";
import { Route as StudySubjectRouteImport } from "@/routes/study.$subject";

const rootRoute = createRootRoute({
  component: () => (
    <AppProviders>
      <Outlet />
    </AppProviders>
  ),
});

function top(RouteImport: any, path: string) {
  return RouteImport.update({ id: path, path, getParentRoute: () => rootRoute } as any);
}

const routeTree = rootRoute.addChildren([
  top(IndexRouteImport, "/"),
  top(AnalyticsRouteImport, "/analytics"),
  top(AttendanceRouteImport, "/attendance"),
  top(CalendarRouteImport, "/calendar"),
  top(ExamRouteImport, "/exam"),
  top(FitnessRouteImport, "/fitness"),
  top(HolidaysRouteImport, "/holidays"),
  top(IncomeRouteImport, "/income"),
  top(MistakesRouteImport, "/mistakes"),
  top(PlannerRouteImport, "/planner"),
  top(SalaryRouteImport, "/salary"),
  top(SettingsRouteImport, "/settings"),
  top(SleepRouteImport, "/sleep"),
  top(StudyRouteImport, "/study"),
  top(TypingRouteImport, "/typing"),
  top(PracticeTopicIdRouteImport, "/practice/$topicId"),
  // The subject page is a sibling of /study (the study list page has no <Outlet/>),
  // so it is mounted directly under the root here.
  top(StudySubjectRouteImport, "/study/$subject"),
] as any);

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
  defaultErrorComponent: AppErrorComponent,
});
