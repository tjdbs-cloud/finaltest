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

    allRows.push(...(data as CourseRow[]));
    if (data.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return allRows;
}

export default async function HomePage() {
  const courses = await fetchAllCourses();
  return <DashboardClient courses={courses} />;
}
