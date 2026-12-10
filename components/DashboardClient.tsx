"use client";

import React, { useMemo, useState } from "react";
import { InteractiveBarChart, type ChartDatum } from "@/components/DashboardCharts";
import type { CollegeSummary, CourseRow } from "@/types/course";

type NavKey = "dashboard" | "courses" | "foreign" | "timetable";

interface DashboardClientProps {
  courses: CourseRow[];
}

export default function DashboardClient({ courses }: DashboardClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeNav, setActiveNav] = useState<NavKey>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [selectedCollege, setSelectedCollege] = useState<string>("전체");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("전체");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState("");
  const [aiError, setAiError] = useState<string | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareSearch, setCompareSearch] = useState("");
  const [compareCourses, setCompareCourses] = useState<CourseRow[]>([]);
  const [aiCompareLoading, setAiCompareLoading] = useState(false);
  const [aiCompareReport, setAiCompareReport] = useState("");
  const [aiCompareError, setAiCompareError] = useState<string | null>(null);

  // Sidebar: 교양 최상단 + 각 단과대학(학과 모두 펼침)
  const collegeDepartments = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const c of courses) {
      const col = (c["대학(원)"] || "기타").trim();
      const dept = (c["학과(부)"] || "").trim();
      if (!map.has(col)) map.set(col, new Set());
      if (dept) map.get(col)!.add(dept);
    }

    const entries = Array.from(map.entries()).map(([college, depts]) => ({
      college,
      departments: Array.from(depts).sort((a, b) => a.localeCompare(b, "ko")),
    }));

    entries.sort((a, b) => {
      const aIsLiberal = a.college.includes("교양");
      const bIsLiberal = b.college.includes("교양");
      if (aIsLiberal && !bIsLiberal) return -1;
      if (!aIsLiberal && bIsLiberal) return 1;
      return a.college.localeCompare(b.college, "ko");
    });

    return entries;
  }, [courses]);

  const filteredCollegeDepartments = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return collegeDepartments;

    return collegeDepartments
      .map(({ college, departments }) => {
        const collegeMatches = college.toLowerCase().includes(q);
        const matchingDepts = departments.filter((d) =>
          d.toLowerCase().includes(q)
        );
        if (collegeMatches) {
          return { college, departments };
        }
        if (matchingDepts.length > 0) {
          return { college, departments: matchingDepts };
        }
        return null;
      })
      .filter((item): item is { college: string; departments: string[] } => item !== null);
  }, [collegeDepartments, sidebarSearch]);

  // 현재 선택된 대학/학과 범위의 강좌
  const scopedCourses = useMemo(() => {
    return courses.filter((c) => {
      if (activeNav === "foreign" && c.원어강의 !== "Y") return false;
      if (activeNav === "timetable" && !savedIds.includes(c.순번)) return false;
      if (selectedCollege !== "전체" && (c["대학(원)"] || "기타").trim() !== selectedCollege) {
        return false;
      }
      if (selectedDepartment !== "전체" && (c["학과(부)"] || "").trim() !== selectedDepartment) {
        return false;
      }
      return true;
    });
  }, [courses, activeNav, savedIds, selectedCollege, selectedDepartment]);

  // 4 KPIs
  const kpi = useMemo(() => {
    const totalCourses = scopedCourses.length;
    let totalEnrollment = 0;
    let totalCapacity = 0;
    let foreignCourses = 0;

    for (const c of scopedCourses) {
      totalEnrollment += Number(c.수강 ?? 0);
      totalCapacity += Number(c.정원 ?? 0);
      if (c.원어강의 === "Y") foreignCourses += 1;
    }

    const foreignRate = totalCourses > 0 ? (foreignCourses / totalCourses) * 100 : 0;
    const fillRate = totalCapacity > 0 ? (totalEnrollment / totalCapacity) * 100 : 0;

    return {
      totalCourses,
      totalEnrollment,
      totalCapacity,
      foreignCourses,
      foreignRate,
      fillRate,
    };
  }, [scopedCourses]);

  // 이수구분별 강좌수 & 평균 수강인원
  const categoryStats = useMemo(() => {
    const map = new Map<string, { count: number; enrollment: number }>();
    for (const c of scopedCourses) {
      const key = (c.이수구분 || "기타").trim();
      const entry = map.get(key) ?? { count: 0, enrollment: 0 };
      entry.count += 1;
      entry.enrollment += Number(c.수강 ?? 0);
      map.set(key, entry);
    }

    const entries = Array.from(map.entries()).sort((a, b) => b[1].count - a[1].count);

    const countData: ChartDatum[] = entries.map(([label, v]) => ({
      label,
      value: v.count,
      unit: "개",
    }));

    const avgEnrollData: ChartDatum[] = entries.map(([label, v]) => ({
      label,
      value: v.count > 0 ? Math.round(v.enrollment / v.count) : 0,
      unit: "명",
      subLabel: `총 ${v.enrollment.toLocaleString()}명`,
    }));

    return { countData, avgEnrollData };
  }, [scopedCourses]);

  // 수업방법 유형 분포 & 학점 구성 비율
  const methodAndCreditStats = useMemo(() => {
    const methodMap = new Map<string, number>();
    const creditMap = new Map<string, number>();

    for (const c of scopedCourses) {
      const method = (c.수업유형 || c.수업구분 || "기타").trim();
      methodMap.set(method, (methodMap.get(method) ?? 0) + 1);

      const credit = c.학점 != null ? `${c.학점}학점` : "기타";
      creditMap.set(credit, (creditMap.get(credit) ?? 0) + 1);
    }

    const methodData: ChartDatum[] = Array.from(methodMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, value]) => ({ label, value, unit: "개" }));

    const creditData: ChartDatum[] = Array.from(creditMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value, unit: "개" }));

    return { methodData, creditData };
  }, [scopedCourses]);

  // 담당 교수별 강좌 수 TOP 8, 요일별 수업 강좌 수, 수업 시간별 강좌 수
  const scheduleAndProfStats = useMemo(() => {
    const profMap = new Map<string, number>();
    const dayOrder = ["월", "화", "수", "목", "금", "토"];
    const dayMap = new Map<string, number>(dayOrder.map((d) => [d, 0]));
    const timeBuckets = new Map<string, number>([
      ["오전 (09~12시)", 0],
      ["오후 (12~15시)", 0],
      ["늦은오후 (15~18시)", 0],
      ["야간 (18시~)", 0],
      ["시간미지정", 0],
    ]);

    for (const c of scopedCourses) {
      const prof = (c.담당교수 || "").trim();
      if (prof && prof !== "-") {
        profMap.set(prof, (profMap.get(prof) ?? 0) + 1);
      }

      const timeStr = c["시간표(시간)"] || c["시간표(교시)"] || "";
      for (const d of dayOrder) {
        if (timeStr.includes(`${d}(`)) {
          dayMap.set(d, (dayMap.get(d) ?? 0) + 1);
        }
      }

      const match = timeStr.match(/(\d{2}):\d{2}/);
      if (!match) {
        timeBuckets.set("시간미지정", (timeBuckets.get("시간미지정") ?? 0) + 1);
      } else {
        const hour = Number(match[1]);
        if (hour < 12) {
          timeBuckets.set("오전 (09~12시)", (timeBuckets.get("오전 (09~12시)") ?? 0) + 1);
        } else if (hour < 15) {
          timeBuckets.set("오후 (12~15시)", (timeBuckets.get("오후 (12~15시)") ?? 0) + 1);
        } else if (hour < 18) {
          timeBuckets.set(
            "늦은오후 (15~18시)",
            (timeBuckets.get("늦은오후 (15~18시)") ?? 0) + 1
          );
        } else {
          timeBuckets.set("야간 (18시~)", (timeBuckets.get("야간 (18시~)") ?? 0) + 1);
        }
      }
    }

    const profTop8: ChartDatum[] = Array.from(profMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, value]) => ({ label, value, unit: "강좌" }));

    const dayData: ChartDatum[] = dayOrder.map((d) => ({
      label: `${d}요일`,
      value: dayMap.get(d) ?? 0,
      unit: "강좌",
    }));

    const timeData: ChartDatum[] = Array.from(timeBuckets.entries()).map(([label, value]) => ({
      label,
      value,
      unit: "강좌",
    }));

    return { profTop8, dayData, timeData };
  }, [scopedCourses]);

  // 대학별 강좌 분석 요약 (전체 기준)
  const collegeSummaries = useMemo<CollegeSummary[]>(() => {
    const map = new Map<
      string,
      {
        courseCount: number;
        enrollment: number;
        capacity: number;
        foreignCount: number;
        majorRequiredCount: number;
        liberalCount: number;
      }
    >();

    for (const c of courses) {
      const name = (c["대학(원)"] || "기타").trim();
      const entry = map.get(name) ?? {
        courseCount: 0,
        enrollment: 0,
        capacity: 0,
        foreignCount: 0,
        majorRequiredCount: 0,
        liberalCount: 0,
      };
      entry.courseCount += 1;
      entry.enrollment += Number(c.수강 ?? 0);
      entry.capacity += Number(c.정원 ?? 0);
      if (c.원어강의 === "Y") entry.foreignCount += 1;
      if (c.이수구분?.includes("전공필수")) entry.majorRequiredCount += 1;
      if (c.이수구분?.includes("교양")) entry.liberalCount += 1;
      map.set(name, entry);
    }

    return Array.from(map.entries())
      .map(([name, v]) => {
        const foreignRate = v.courseCount > 0 ? (v.foreignCount / v.courseCount) * 100 : 0;
        const fillRate = v.capacity > 0 ? (v.enrollment / v.capacity) * 100 : 0;

        let badgeLabel = "전공·선택 중심";
        let badgeVariant: "success" | "status" = "status";

        if (foreignRate >= 15) {
          badgeLabel = "원어강좌 활발";
          badgeVariant = "success";
        } else if (v.liberalCount > v.courseCount * 0.4) {
          badgeLabel = "교양·세미나";
        } else if (v.majorRequiredCount > v.courseCount * 0.2) {
          badgeLabel = "전공필수 중심";
        }

        return {
          name,
          courseCount: v.courseCount,
          enrollment: v.enrollment,
          capacity: v.capacity,
          foreignCount: v.foreignCount,
          foreignRate,
          fillRate,
          badgeLabel,
          badgeVariant,
        };
      })
      .sort((a, b) => b.enrollment - a.enrollment);
  }, [courses]);

  // 상세 강좌 검색 필터
  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedCourses;
    return scopedCourses.filter(
      (c) =>
        (c.교과목명 ?? "").toLowerCase().includes(q) ||
        (c.학수번호 ?? "").toLowerCase().includes(q) ||
        (c.담당교수 ?? "").toLowerCase().includes(q) ||
        (c["학과(부)"] ?? "").toLowerCase().includes(q)
    );
  }, [scopedCourses, searchQuery]);

  const toggleSaveCourse = (id: number) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const scopeTitle = useMemo(() => {
    if (selectedCollege === "전체") return "인천대학교 2026-2학기 전체";
    if (selectedDepartment === "전체") return `인천대학교 2026-2학기 · ${selectedCollege}`;
    return `인천대학교 2026-2학기 · ${selectedCollege} · ${selectedDepartment}`;
  }, [selectedCollege, selectedDepartment]);

  const handleAnalyzeCourses = async () => {
    setAiModalOpen(true);
    setAiLoading(true);
    setAiReport("");
    setAiError(null);

    try {
      const res = await fetch("/api/analyze-courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopeTitle,
          summary: {
            kpi,
            categoryCount: categoryStats.countData,
            categoryAvgEnrollment: categoryStats.avgEnrollData,
            methodDistribution: methodAndCreditStats.methodData,
            creditDistribution: methodAndCreditStats.creditData,
            topProfessors: scheduleAndProfStats.profTop8,
            dayDistribution: scheduleAndProfStats.dayData,
            timeDistribution: scheduleAndProfStats.timeData,
          },
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`분석 요청 실패 (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        setAiReport(fullText);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI 분석 중 오류가 발생했습니다.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!aiReport) return;
    const blob = new Blob([aiReport], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeScope = scopeTitle.replace(/[^\w가-힣-]+/g, "_");
    a.href = url;
    a.download = `${safeScope}_강의분석.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const compareSearchResults = useMemo(() => {
    const q = compareSearch.trim().toLowerCase();
    if (!q) return [];
    return courses
      .filter(
        (c) =>
          (c.교과목명 ?? "").toLowerCase().includes(q) ||
          (c.학수번호 ?? "").toLowerCase().includes(q) ||
          (c.담당교수 ?? "").toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [courses, compareSearch]);

  const handleToggleCompareCourse = (course: CourseRow) => {
    setCompareCourses((prev) => {
      if (prev.some((c) => c.순번 === course.순번)) {
        return prev.filter((c) => c.순번 !== course.순번);
      }
      if (prev.length >= 3) return prev;
      return [...prev, course];
    });
  };

  const handleAiCompare = async () => {
    if (compareCourses.length < 2) return;
    setAiCompareLoading(true);
    setAiCompareReport("");
    setAiCompareError(null);

    try {
      const res = await fetch("/api/compare-courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courses: compareCourses.map((c) => ({
            학수번호: c.학수번호,
            교과목명: c.교과목명,
            대학: c["대학(원)"],
            학과: c["학과(부)"],
            이수구분: c.이수구분,
            학점: c.학점,
            담당교수: c.담당교수,
            수강인원: c.수강,
            정원: c.정원,
            시간표: c["시간표(시간)"],
            원어강의: c.원어강의,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`비교 요청 실패 (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        fullText += decoder.decode(value, { stream: true });
        setAiCompareReport(fullText);
      }
    } catch (err) {
      setAiCompareError(
        err instanceof Error ? err.message : "AI 비교 중 오류가 발생했습니다."
      );
    } finally {
      setAiCompareLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface">
      {/* Persistent Left Sidebar */}
      {sidebarOpen && (
        <aside className="w-full lg:w-64 shrink-0 bg-surface-container-low border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between lg:min-h-screen">
          <div className="p-4 flex flex-col gap-5">
            {/* Brand Header */}
            <div className="flex items-center justify-between px-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  setActiveNav("dashboard");
                  setSelectedCollege("전체");
                  setSelectedDepartment("전체");
                }}
                className="flex items-center gap-2 text-on-surface cursor-pointer"
              >
                <img
                  src="/INU.png"
                  alt="인천대학교 로고"
                  className="w-6 h-6 object-contain rounded-sm"
                />
                <span className="font-title text-[15px] font-semibold text-on-surface">
                  UniCourse
                </span>
              </button>
              <span className="px-2 py-0.5 rounded-sm bg-surface-container text-[11px] font-medium text-on-surface-variant">
                인천대 26-2
              </span>
            </div>

            {/* 사이드바 상단 검색창: 대학 및 학과 검색 */}
            <div className="relative">
              <span
                className="material-symbols-outlined text-[16px] text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="대학 또는 학과 검색..."
                aria-label="대학 또는 학과 검색"
                className="w-full bg-surface-container-lowest border border-outline-variant rounded pl-8 pr-3 py-1.5 text-[12px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
              />
            </div>

            {/* Sidebar Navigation: 교양 및 단과대학(학과 모두 펼침) 최상단 배치 */}
            <nav aria-label="주 메뉴" className="flex flex-col gap-5">
              {/* Group 1: 교양 및 단과대학 */}
              <div className="flex flex-col gap-2">
                <span className="px-2 text-[12px] font-medium text-on-surface-variant">
                  교양 · 단과대학
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCollege("전체");
                    setSelectedDepartment("전체");
                    setCurrentPage(1);
                    setActiveNav("dashboard");
                  }}
                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[13px] font-semibold transition-colors cursor-pointer ${
                    selectedCollege === "전체"
                      ? "bg-surface-container text-on-surface"
                      : "text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <span>전체</span>
                </button>
                <div className="flex flex-col gap-3">
                  {filteredCollegeDepartments.map(({ college, departments }) => {
                    const isCollegeActive =
                      selectedCollege === college && selectedDepartment === "전체";
                    return (
                      <div key={college} className="flex flex-col gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCollege(college);
                            setSelectedDepartment("전체");
                            setCurrentPage(1);
                            setActiveNav("dashboard");
                          }}
                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[13px] font-semibold transition-colors cursor-pointer ${
                            isCollegeActive
                              ? "bg-surface-container text-on-surface"
                              : "text-on-surface hover:bg-surface-container"
                          }`}
                        >
                          <span className="truncate">{college}</span>
                        </button>
                        {departments.length > 0 && (
                          <ul className="flex flex-col gap-0.5 pl-3 border-l border-outline-variant ml-2">
                            {departments.map((dept) => {
                              const isDeptActive =
                                selectedCollege === college &&
                                selectedDepartment === dept;
                              return (
                                <li key={`${college}-${dept}`}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCollege(college);
                                      setSelectedDepartment(dept);
                                      setCurrentPage(1);
                                      setActiveNav("dashboard");
                                    }}
                                    className={`w-full text-left px-2 py-1 rounded text-[12px] transition-colors cursor-pointer truncate ${
                                      isDeptActive
                                        ? "bg-surface-container text-on-surface font-medium"
                                        : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                                    }`}
                                  >
                                    {dept}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </nav>
          </div>
        </aside>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface">
        {/* Top Header Bar with Breadcrumb */}
        <header className="h-14 border-b border-outline-variant px-6 flex items-center justify-between bg-surface">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="사이드 메뉴 접기"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                dock_to_left
              </span>
            </button>
            <span className="h-4 w-px bg-outline-variant shrink-0" aria-hidden="true" />

            {/* Breadcrumb: 소속대학 > 학과 단계적 표시 */}
            <nav aria-label="브레드크럼" className="flex items-center gap-1.5 text-[14px] min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedCollege("전체");
                  setSelectedDepartment("전체");
                  setActiveNav("dashboard");
                }}
                className={`hover:underline cursor-pointer truncate ${
                  selectedCollege === "전체"
                    ? "font-semibold text-on-surface"
                    : "text-on-surface-variant"
                }`}
              >
                인천대학교 2026-2학기
              </button>

              {selectedCollege !== "전체" && (
                <>
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">
                    chevron_right
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDepartment("전체")}
                    className={`hover:underline cursor-pointer truncate ${
                      selectedDepartment === "전체"
                        ? "font-semibold text-on-surface"
                        : "text-on-surface-variant"
                    }`}
                  >
                    {selectedCollege}
                  </button>
                </>
              )}

              {selectedDepartment !== "전체" && (
                <>
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">
                    chevron_right
                  </span>
                  <span className="font-semibold text-on-surface truncate">
                    {selectedDepartment}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface text-[13px] font-medium hover:bg-surface-container transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                compare_arrows
              </span>
              <span>비교하기</span>
            </button>
            <button
              type="button"
              onClick={handleAnalyzeCourses}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-[13px] font-medium hover:bg-secondary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                auto_awesome
              </span>
              <span>AI 강의 분석</span>
            </button>
          </div>
        </header>

        {/* Main Dashboard Content */}
        <main className="flex-1 p-6 flex flex-col gap-6">
          {/* 1. 4 KPI Metric Cards: 총 강좌수, 총 수강인원, 평균 수강률, 원어 강의 비율 */}
          <section
            aria-label="핵심 교과목 지표"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
          >
            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="p-5 flex flex-col gap-1.5">
                <h2 className="text-[13px] font-medium text-on-surface-variant">총 강좌수</h2>
                <p className="font-display text-[28px] md:text-[34px] leading-[40px] font-bold text-on-surface tabular-nums">
                  {kpi.totalCourses.toLocaleString()}개
                </p>
              </div>
              <footer className="px-5 py-2 bg-surface-container-low border-t border-outline-variant text-[12px] text-on-surface-variant">
                선택 범위 개설 강좌
              </footer>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="p-5 flex flex-col gap-1.5">
                <h2 className="text-[13px] font-medium text-on-surface-variant">총 수강인원</h2>
                <p className="font-display text-[28px] md:text-[34px] leading-[40px] font-bold text-on-surface tabular-nums">
                  {kpi.totalEnrollment.toLocaleString()}명
                </p>
              </div>
              <footer className="px-5 py-2 bg-surface-container-low border-t border-outline-variant text-[12px] text-on-surface-variant tabular-nums">
                총 정원 {kpi.totalCapacity.toLocaleString()}명 기준
              </footer>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="p-5 flex flex-col gap-1.5">
                <h2 className="text-[13px] font-medium text-on-surface-variant">평균 수강률</h2>
                <p className="font-display text-[28px] md:text-[34px] leading-[40px] font-bold text-on-surface tabular-nums">
                  {kpi.fillRate.toFixed(1)}%
                </p>
              </div>
              <footer className="px-5 py-2 bg-surface-container-low border-t border-outline-variant text-[12px] text-on-surface-variant">
                정원 대비 수강 신청 비율
              </footer>
            </article>

            <article className="h-full bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="p-5 flex flex-col gap-1.5">
                <h2 className="text-[13px] font-medium text-on-surface-variant">원어 강의 비율</h2>
                <p className="font-display text-[28px] md:text-[34px] leading-[40px] font-bold text-on-surface tabular-nums">
                  {kpi.foreignRate.toFixed(1)}%
                </p>
              </div>
              <footer className="px-5 py-2 bg-surface-container-low border-t border-outline-variant text-[12px] text-success font-medium tabular-nums">
                {kpi.foreignCourses.toLocaleString()}개 원어강좌 개설
              </footer>
            </article>
          </section>

          {/* 2. 이수구분별 강좌수 & 이수구분별 평균 수강인원 */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InteractiveBarChart
              title="이수구분별 강좌수"
              subtitle="막대 위에 마우스를 올리면 정확한 강좌 수와 비중을 확인할 수 있습니다."
              data={categoryStats.countData}
              unit="개"
            />
            <InteractiveBarChart
              title="이수구분별 평균 수강인원"
              subtitle="각 이수구분별 1강좌당 평균 수강인원입니다."
              data={categoryStats.avgEnrollData}
              unit="명"
              accentColor="#535F78"
            />
          </section>

          {/* 3. 수업방법 유형 분포 & 학점 구성 비율 */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <InteractiveBarChart
              title="수업방법 유형 분포"
              subtitle="강의(이론), 실험/실습, RISE 등 수업유형별 분포입니다."
              data={methodAndCreditStats.methodData}
              unit="개"
              horizontal
            />
            <InteractiveBarChart
              title="학점 구성 비율"
              subtitle="개설 강좌의 학점(1~3학점 등) 구성 비율입니다."
              data={methodAndCreditStats.creditData}
              unit="개"
              horizontal
              accentColor="#535F78"
            />
          </section>

          {/* 4. 담당 교수별 강좌 수 TOP 8, 요일별 수업 강좌 수, 수업 시간별 강좌 수 */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <InteractiveBarChart
              title="담당 교수별 강좌 수 TOP 8"
              subtitle="개설 강좌 수 기준 상위 8명의 교수진입니다."
              data={scheduleAndProfStats.profTop8}
              unit="강좌"
              horizontal
            />
            <InteractiveBarChart
              title="요일별 수업 강좌 수"
              subtitle="월~토요일 요일별 배정된 강좌 수입니다."
              data={scheduleAndProfStats.dayData}
              unit="강좌"
            />
            <InteractiveBarChart
              title="수업 시간별 강좌 수"
              subtitle="시작 시간대별 강좌 분포입니다."
              data={scheduleAndProfStats.timeData}
              unit="강좌"
              accentColor="#535F78"
            />
          </section>

          {/* 5. 대학별 강좌 분석 요약 */}
          <section
            aria-label="대학별 강좌 분석 요약"
            className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-on-surface">
                대학별 강좌 분석 요약
              </h2>
              <span className="text-[12px] font-medium text-on-surface-variant">
                클릭 시 해당 단과대학으로 필터링됩니다
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low">
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      단과대학
                    </th>
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      개설 강좌
                    </th>
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      수강 인원
                    </th>
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      평균 수강률
                    </th>
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      원어강의 비율
                    </th>
                    <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                      주요 구분
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {collegeSummaries.map((col) => (
                    <tr
                      key={col.name}
                      onClick={() => {
                        setSelectedCollege(col.name);
                        setSelectedDepartment("전체");
                      }}
                      className="hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-3.5 text-[14px] text-on-surface font-medium">
                        {col.name}
                      </td>
                      <td className="px-6 py-3.5 font-display text-[14px] text-on-surface tabular-nums">
                        {col.courseCount.toLocaleString()}개
                      </td>
                      <td className="px-6 py-3.5 font-display text-[14px] text-on-surface tabular-nums">
                        {col.enrollment.toLocaleString()}명
                      </td>
                      <td className="px-6 py-3.5 font-display text-[14px] text-on-surface tabular-nums">
                        {col.fillRate.toFixed(1)}%
                      </td>
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 rounded-full bg-surface-container overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full"
                              style={{ width: `${Math.min(col.foreignRate, 100)}%` }}
                            />
                          </div>
                          <span className="font-display text-[12px] text-on-surface tabular-nums">
                            {col.foreignRate.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex items-center px-2 py-1 rounded-sm text-[12px] font-medium ${
                            col.badgeVariant === "success"
                              ? "bg-success-container text-on-success-container"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          {col.badgeLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 6. 상세 강좌 정보 */}
          {selectedCollege === "전체" ? (
            <section
              aria-label="상세 강좌 안내"
              className="bg-surface-container-lowest border border-outline-variant rounded-xl px-6 py-12 text-center flex flex-col items-center justify-center gap-2"
            >
              <span
                className="material-symbols-outlined text-[28px] text-on-surface-variant"
                aria-hidden="true"
              >
                filter_list
              </span>
              <p className="text-[14px] font-medium text-on-surface">
                사이드바 또는 위 &lsquo;대학별 강좌 분석 요약&rsquo;에서 대학 목록을 클릭하여 필터링한 후 상세 강좌를 확인해 주세요.
              </p>
            </section>
          ) : (
            <section
              aria-label="상세 강좌 정보"
              className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden flex flex-col"
            >
              <div className="px-6 py-4 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-on-surface">
                    상세 강좌 정보 ({filteredCourses.length.toLocaleString()}개)
                  </h2>
                  <p className="text-[12px] text-on-surface-variant">
                    교과목명, 학수번호, 담당교수, 학과로 검색할 수 있습니다.
                  </p>
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="교과목명, 교수명, 학수번호..."
                  className="bg-surface-container-lowest border border-outline-variant rounded px-3 py-1.5 text-[13px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none w-64"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-container-low">
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        학수번호
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        교과목명
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        소속 (대학/학과)
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        이수구분 · 학점
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        담당교수
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        수강 / 정원
                      </th>
                      <th className="px-6 py-2.5 text-[12px] font-medium text-on-surface-variant">
                        시간표
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredCourses
                      .slice((currentPage - 1) * 100, currentPage * 100)
                      .map((course) => (
                        <tr
                          key={course.순번}
                          className="hover:bg-surface-container-low transition-colors"
                        >
                          <td className="px-6 py-3 font-mono text-[12px] text-on-surface-variant">
                            {course.학수번호}
                          </td>
                          <td className="px-6 py-3 text-[14px] text-on-surface font-medium">
                            <div className="flex items-center gap-2">
                              <span>{course.교과목명}</span>
                              {course.원어강의 === "Y" && (
                                <span className="px-1.5 py-0.5 rounded-sm bg-success-container text-on-success-container text-[11px] font-medium">
                                  원어
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-3 text-[13px] text-on-surface-variant">
                            {course["대학(원)"]} · {course["학과(부)"]}
                          </td>
                          <td className="px-6 py-3 text-[13px] text-on-surface-variant">
                            {course.이수구분 || "-"} · {course.학점 ?? 0}학점
                          </td>
                          <td className="px-6 py-3 text-[13px] text-on-surface">
                            {course.담당교수 || "-"}
                          </td>
                          <td className="px-6 py-3 font-display text-[13px] text-on-surface tabular-nums">
                            {course.수강 ?? 0} / {course.정원 ?? 0}명
                          </td>
                          <td className="px-6 py-3 text-[12px] text-on-surface-variant max-w-xs truncate">
                            {course["시간표(시간)"] || "-"}
                          </td>
                        </tr>
                      ))}
                    {filteredCourses.length === 0 && (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-6 py-12 text-center text-[14px] text-on-surface-variant"
                        >
                          조건에 해당하는 강좌가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filteredCourses.length > 100 && (
                <div className="px-6 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-between text-[12px] text-on-surface-variant">
                  <span>
                    전체 {filteredCourses.length.toLocaleString()}개 중{" "}
                    {((currentPage - 1) * 100 + 1).toLocaleString()}~
                    {Math.min(currentPage * 100, filteredCourses.length).toLocaleString()}개 표시
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-40 cursor-pointer"
                    >
                      이전
                    </button>
                    <span className="font-display tabular-nums">
                      {currentPage} / {Math.ceil(filteredCourses.length / 100)}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= Math.ceil(filteredCourses.length / 100)}
                      onClick={() =>
                        setCurrentPage((p) =>
                          Math.min(Math.ceil(filteredCourses.length / 100), p + 1)
                        )
                      }
                      className="px-3 py-1 rounded border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-40 cursor-pointer"
                    >
                      다음
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-outline-variant bg-surface-container-low px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-on-surface-variant">
          <span>Powered by Seoyun Jang</span>
          <div className="flex items-center gap-4">
            <a
              href="https://www.inu.ac.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-on-surface hover:underline transition-colors"
            >
              인천대학교 홈페이지
            </a>
            <span className="h-3 w-px bg-outline-variant" aria-hidden="true" />
            <a
              href="https://portal.inu.ac.kr"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-on-surface hover:underline transition-colors"
            >
              INU 포털
            </a>
          </div>
        </footer>
      </div>

      {/* AI 강의 분석 결과 모달 */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="AI 강의 분석 리포트"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <header className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[20px] text-primary">
                  auto_awesome
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-on-surface truncate">
                    AI 강의 분석 — {scopeTitle}
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">
                    Gemini 3.1 Flash-Lite 기반 실시간 요약 리포트
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  disabled={!aiReport || aiLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-[12px] font-medium hover:bg-secondary disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    download
                  </span>
                  <span>.md 다운로드</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiModalOpen(false)}
                  aria-label="닫기"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </header>

            <div className="p-6 overflow-y-auto flex-1 text-[14px] leading-relaxed text-on-surface">
              {aiError ? (
                <div className="p-4 rounded bg-danger-container text-on-danger-container text-[13px]">
                  {aiError}
                </div>
              ) : aiLoading && !aiReport ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                  <span className="material-symbols-outlined text-[28px] animate-spin">
                    progress_activity
                  </span>
                  <span className="text-[13px]">
                    {scopeTitle} 데이터를 분석하고 있습니다...
                  </span>
                </div>
              ) : (
                <pre className="whitespace-pre-wrap font-body text-[14px] leading-7 text-on-surface">
                  {aiReport}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 교과목 비교하기 모달 */}
      {compareModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="교과목 비교하기"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <header className="px-6 py-4 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[20px] text-primary">
                  compare_arrows
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-on-surface">
                    교과목 비교하기 ({compareCourses.length}/3 선택됨)
                  </h2>
                  <p className="text-[11px] text-on-surface-variant">
                    검색을 통해 2~3개의 교과목을 선택하고 한눈에 비교해 보세요.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleAiCompare}
                  disabled={compareCourses.length < 2 || aiCompareLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary text-[12px] font-medium hover:bg-secondary disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    auto_awesome
                  </span>
                  <span>{aiCompareLoading ? "AI 비교 중..." : "AI 비교하기"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCompareModalOpen(false)}
                  aria-label="닫기"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </header>

            <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">
              {/* 과목 검색 입력 */}
              <div>
                <div className="relative">
                  <span
                    className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={compareSearch}
                    onChange={(e) => setCompareSearch(e.target.value)}
                    placeholder="비교할 교과목명, 학수번호, 담당교수를 검색하세요 (최대 3개)..."
                    className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg pl-9 pr-3 py-2 text-[13px] text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
                  />
                </div>

                {compareSearchResults.length > 0 && (
                  <ul className="mt-1.5 border border-outline-variant rounded-lg bg-surface-container-lowest divide-y divide-outline-variant max-h-52 overflow-y-auto">
                    {compareSearchResults.map((course) => {
                      const selected = compareCourses.some((c) => c.순번 === course.순번);
                      return (
                        <li
                          key={course.순번}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-container-low"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-on-surface truncate">
                              {course.교과목명}{" "}
                              <span className="font-mono text-[11px] text-on-surface-variant">
                                ({course.학수번호})
                              </span>
                            </p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {course["대학(원)"]} · {course["학과(부)"]} · {course.담당교수 || "-"}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={!selected && compareCourses.length >= 3}
                            onClick={() => handleToggleCompareCourse(course)}
                            className={`px-2.5 py-1 rounded text-[12px] font-medium shrink-0 cursor-pointer disabled:opacity-40 ${
                              selected
                                ? "bg-surface-container text-on-surface border border-outline-variant"
                                : "bg-primary text-on-primary hover:bg-secondary"
                            }`}
                          >
                            {selected ? "제거" : "추가"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* 선택된 교과목 비교 카드 */}
              {compareCourses.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-on-surface-variant border border-dashed border-outline-variant rounded-xl">
                  위 검색창에서 비교할 교과목을 2~3개 추가해 주세요.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {compareCourses.map((course) => (
                    <article
                      key={course.순번}
                      className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] text-on-surface-variant">
                            {course.학수번호}
                          </span>
                          <h3 className="text-[15px] font-semibold text-on-surface truncate">
                            {course.교과목명}
                          </h3>
                          <p className="text-[12px] text-on-surface-variant truncate">
                            {course["대학(원)"]} · {course["학과(부)"]}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleCompareCourse(course)}
                          aria-label="비교에서 제거"
                          className="text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                      </div>

                      <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-[12px] border-t border-outline-variant pt-3">
                        <div>
                          <dt className="text-on-surface-variant">이수구분</dt>
                          <dd className="font-medium text-on-surface">
                            {course.이수구분 || "-"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">학점</dt>
                          <dd className="font-display font-medium text-on-surface">
                            {course.학점 ?? 0}학점
                          </dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">수강 / 정원</dt>
                          <dd className="font-display font-medium text-on-surface tabular-nums">
                            {course.수강 ?? 0} / {course.정원 ?? 0}명
                          </dd>
                        </div>
                        <div>
                          <dt className="text-on-surface-variant">담당교수</dt>
                          <dd className="font-medium text-on-surface truncate">
                            {course.담당교수 || "-"}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-on-surface-variant">시간표</dt>
                          <dd className="font-medium text-on-surface break-words">
                            {course["시간표(시간)"] || "-"}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}

              {/* AI 비교 결과 */}
              {(aiCompareError || aiCompareLoading || aiCompareReport) && (
                <section className="border border-outline-variant rounded-xl p-5 bg-surface-container-lowest flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-on-surface">
                    <span className="material-symbols-outlined text-[18px] text-primary">
                      auto_awesome
                    </span>
                    <span>AI 비교 분석 결과 (Gemini 3.1 Flash-Lite)</span>
                  </div>
                  {aiCompareError ? (
                    <p className="text-[13px] text-danger">{aiCompareError}</p>
                  ) : aiCompareLoading && !aiCompareReport ? (
                    <p className="text-[13px] text-on-surface-variant">
                      선택된 교과목들을 비교 분석하고 있습니다...
                    </p>
                  ) : (
                    <pre className="whitespace-pre-wrap font-body text-[13px] leading-6 text-on-surface">
                      {aiCompareReport}
                    </pre>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
