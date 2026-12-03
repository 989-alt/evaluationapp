import type { EvalPlan, GradeMap, Level, Standard, StudentResult } from './types'

/**
 * 생성된 결과가 지금 입력된 성적과 맞는지.
 * - ok: 교과·성취기준·수준이 지금 성적과 같음
 * - stale: 생성한 뒤 성적이 바뀜(다시 생성해야 함)
 * - orphan: 지금은 성적이 하나도 없는 학생(또는 학생 수 밖 번호)의 예전 결과
 * - other: 다른 평가계획으로 만든 결과(비교하지 않음)
 */
export type ResultSync = 'ok' | 'stale' | 'orphan' | 'other'

export function resultSync(plan: EvalPlan | null, grades: GradeMap, studentCount: number, r: StudentResult): ResultSync {
  if (!plan) return 'other'
  const planIds = new Set(plan.standards.map((s) => s.id))
  const ids = r.subjects.flatMap((sc) => sc.standardIds)
  if (ids.length && !ids.some((id) => planIds.has(id))) return 'other'

  // buildStudentInput과 같은 순서: 교과는 평가계획에 처음 나온 순서, 성취기준은 계획 순서
  const row = r.student <= studentCount ? (grades[r.student] ?? {}) : {}
  const expected = new Map<string, string[]>()
  for (const s of plan.standards) {
    const lv = row[s.id]
    if (lv === undefined) continue
    const list = expected.get(s.subject) ?? []
    list.push(`${s.id}:${lv}`)
    expected.set(s.subject, list)
  }
  if (!expected.size) return 'orphan'
  // 문장 없이 오류만 기록된 결과는 비교할 것이 없음(오류로 따로 다룸)
  if (!r.subjects.length) return 'ok'

  const want = [...expected].map(([subject, list]) => `${subject}|${list.join(',')}`).join('\n')
  const have = r.subjects.map((sc) => `${sc.subject}|${sc.standardIds.map((id, i) => `${id}:${sc.levels[i]}`).join(',')}`).join('\n')
  return want === have ? 'ok' : 'stale'
}

// ---------- Excel 성적표 ----------

const SHORT = ['매우잘함', '잘함', '보통', '노력요함']

function parseLevel(v: string): Level | null {
  const s = String(v ?? '').replace(/\s+/g, '')
  if (!s) return null
  const byName = SHORT.indexOf(s)
  if (byName >= 0) return byName as Level
  if (/^[1-4]$/.test(s)) return (Number(s) - 1) as Level
  return null
}

const normHeader = (s: string) => String(s ?? '').replace(/[\s[\]]/g, '')

export interface GradeImport {
  /** [번호, 성취기준 id, 수준]. 수준 null은 그 칸을 비움 */
  entries: Array<[number, string, Level | null]>
  /** 평가계획에서 찾지 못한 열 제목 */
  unmatched: string[]
  /** 수준을 채운 칸 수 */
  filled: number
  /** 빈 칸이라 비운 칸 수 */
  cleared: number
  /** 수준이 하나라도 채워진 학생 */
  students: Set<number>
  maxStudent: number
}

/**
 * 성적표 행(첫 줄 제목)을 성적 입력으로 바꿉니다.
 * 표에 있는 학생의 빈 칸은 "평가 안 함"으로 보고 기존 성적을 지웁니다.
 * (예전에는 빈 칸을 건너뛰어, 앞서 넣어 둔 성적이 그대로 남았습니다.)
 * 알아볼 수 없는 값이 든 칸은 건드리지 않습니다.
 */
export function gradeEntriesFromRows(rows: string[][], ordered: Standard[]): GradeImport {
  const header = rows[0] ?? []
  const colMap: Array<string[] | null> = header.map((h, i) => {
    if (i === 0) return null
    const k = normHeader(h)
    if (!k) return null
    const hits = ordered.filter((s) => {
      const code = normHeader(s.code)
      return !!code && (k === code || k === normHeader(s.subject) + '-' + code)
    })
    return hits.length ? hits.map((s) => s.id) : null
  })
  const unmatched = header.filter((h, i) => i > 0 && String(h).trim() && !colMap[i]).map((h) => String(h).trim())
  const out: GradeImport = { entries: [], unmatched, filled: 0, cleared: 0, students: new Set(), maxStudent: 0 }
  for (const r of rows.slice(1)) {
    const n = parseInt(String(r[0] ?? '').replace(/[^0-9]/g, ''), 10)
    if (!Number.isFinite(n) || n < 1 || n > 60) continue
    for (let i = 1; i < header.length; i++) {
      const ids = colMap[i]
      if (!ids) continue
      const cell = String(r[i] ?? '').trim()
      const lv = parseLevel(cell)
      if (lv === null && cell) continue // 알 수 없는 값
      for (const id of ids) out.entries.push([n, id, lv])
      if (lv === null) out.cleared += ids.length
      else {
        out.filled += ids.length
        out.students.add(n)
        out.maxStudent = Math.max(out.maxStudent, n)
      }
    }
  }
  return out
}
