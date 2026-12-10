import { Suspense } from "react";
import DashboardClient from "@/components/DashboardClient";
import { createClient } from "@/lib/supabase/server";
import type { CourseRow } from "@/types/course";

async function fetchAllCourses(): Promise<CourseRow[]> {
  const supabase = await createClient();
  const pageSize = 1000;
  const allRows: CourseRow[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("courses")
      .select("*")
      .order("순번", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      console.error("Failed to fetch courses:", error);
      break;
    }

    if (!data || data.length === 0) {
      break;
    }

    allRows.push(...(data as unknown as CourseRow[]));
    if (data.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return allRows;
}

async function CoursesDashboardLoader() {
  const courses = await fetchAllCourses();
  return <DashboardClient courses={courses} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface-variant text-[14px]">
          인천대학교 2026-2학기 교과목 데이터를 불러오는 중입니다...
        </div>
      }
    >
      <CoursesDashboardLoader />
    </Suspense>
  );
}
