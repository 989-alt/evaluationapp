// 성적(성취 수준) 단계. 사용자가 이름을 바꾸고 단계를 더하거나 뺄 수 있습니다.
// 수준은 단계 목록의 순번(0이 가장 높음)으로 저장합니다.
import type { EvalPlan, GradeMap, StudentResult } from './types'

export const DEFAULT_LEVELS = ['매우잘함', '잘함', '보통', '노력요함']
export const MIN_LEVELS = 2
/** 키보드 1~9로 고를 수 있는 만큼 */
export const MAX_LEVELS = 9
export const MAX_LEVEL_NAME = 12

const squash = (s: string) => String(s ?? '').replace(/\s+/g, '')

export function levelName(levels: string[], l: number): string {
  return levels[l] ?? `${l + 1}단계`
}

/** 단계 위치를 네 가지 색(lv-0 가장 높음 ~ lv-3 가장 낮음)에 나눠 줍니다 */
export function levelBand(l: number, n: number): 0 | 1 | 2 | 3 {
  if (n <= 1 || l <= 0) return 0
  if (l >= n - 1) return 3
  return Math.min(3, Math.max(0, Math.round((l * 3) / (n - 1)))) as 0 | 1 | 2 | 3
}
export const levelClass = (l: number, n: number) => `lv-${levelBand(l, n)}`

/**
 * 단계 l의 평가 기준 문장. 기준 문장 수가 단계 수와 같으면 그대로,
 * 다르면(평가계획을 올린 뒤 단계를 바꾼 경우) 위치가 가장 가까운 문장을 씁니다.
 */
export function criterionAt(criteria: string[] | undefined, l: number, n: number): string {
  const c = criteria ?? []
  if (!c.length || l < 0) return ''
  if (c.length === n) return c[l] ?? ''
  const i = n <= 1 ? 0 : Math.round((l * (c.length - 1)) / (n - 1))
  return c[Math.min(c.length - 1, i)] ?? ''
}

/** 기준 문장 배열을 단계 수에 맞춘 새 배열로 만듭니다(편집할 때 씀) */
export function criteriaFor(criteria: string[] | undefined, n: number): string[] {
  return Array.from({ length: n }, (_, l) => criterionAt(criteria, l, n))
}

/** 저장된 단계 목록이 쓸 만한지 확인하고, 아니면 기본값으로 */
export function sanitizeLevels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_LEVELS]
  const out = raw.map((x) => String(x ?? '').trim()).filter(Boolean)
  const unique = new Set(out.map(squash)).size === out.length
  if (!unique || out.length < MIN_LEVELS || out.length > MAX_LEVELS) return [...DEFAULT_LEVELS]
  return out
}

/** 단계 이름 검사. 문제가 있으면 안내 문구, 없으면 null */
export function levelNameError(name: string, levels: string[], index: number | null): string | null {
  const v = name.trim()
  if (!v) return '단계 이름을 입력하세요'
  if (v.length > MAX_LEVEL_NAME) return `단계 이름은 ${MAX_LEVEL_NAME}자 이하로 입력하세요`
  if (/^\d+$/.test(v)) return '숫자만으로 된 이름은 쓸 수 없습니다(Excel에서 숫자는 단계 번호로 읽습니다)'
  if (levels.some((x, i) => i !== index && squash(x) === squash(v))) return '같은 이름의 단계가 이미 있습니다'
  return null
}

/** Excel 칸 값 → 단계 순번. 단계 이름(띄어쓰기 무시) 또는 1부터 시작하는 번호 */
export function parseLevelCell(v: unknown, levels: string[]): number | null {
  const s = squash(String(v ?? ''))
  if (!s) return null
  const byName = levels.findIndex((x) => squash(x) === s)
  if (byName >= 0) return byName
  if (/^\d+$/.test(s)) {
    const k = Number(s)
    if (k >= 1 && k <= levels.length) return k - 1
  }
  return null
}

/** 새 단계를 넣을 기본 이름 */
export function nextLevelName(levels: string[]): string {
  for (let i = 1; ; i++) {
    const name = i === 1 ? '새 단계' : `새 단계 ${i}`
    if (!levels.some((x) => squash(x) === squash(name))) return name
  }
}

// ---------- 단계를 지울 때 함께 고칠 데이터 ----------

/** 단계 at을 지운 뒤의 수준 번호. 지운 단계는 null, 그보다 낮은 단계는 한 칸 올라옵니다 */
export function shiftLevel(l: number, at: number): number | null {
  if (l === at) return null
  return l > at ? l - 1 : l
}

/** 지울 단계로 입력된 성적 칸 수 */
export function countGradesAt(grades: GradeMap, at: number): number {
  let n = 0
  for (const row of Object.values(grades)) for (const l of Object.values(row ?? {})) if (l === at) n++
  return n
}

export function gradesWithout(grades: GradeMap, at: number): GradeMap {
  const out: GradeMap = {}
  for (const [student, row] of Object.entries(grades)) {
    const next: Record<string, number> = {}
    for (const [id, l] of Object.entries(row ?? {})) {
      const s = shiftLevel(l, at)
      if (s !== null) next[id] = s
    }
    out[Number(student)] = next
  }
  return out
}

/**
 * 생성된 평어의 수준 번호도 같이 옮깁니다. 지운 단계로 쓴 문장은 -1로 두어
 * 지금 성적과 맞지 않음(다시 생성 필요)으로 표시되게 합니다.
 */
export function resultsWithout(results: StudentResult[], at: number): StudentResult[] {
  return results.map((r) => ({
    ...r,
    subjects: r.subjects.map((sc) => ({ ...sc, levels: sc.levels.map((l) => shiftLevel(l, at) ?? -1) })),
  }))
}

/** 기준 문장이 단계와 하나씩 맞물린 성취기준만 그 단계의 문장을 뺍니다 */
export function plansWithout(plans: EvalPlan[], at: number, n: number): EvalPlan[] {
  return plans.map((p) => ({
    ...p,
    standards: p.standards.map((s) => (s.criteria?.length === n ? { ...s, criteria: s.criteria.filter((_, i) => i !== at) } : s)),
  }))
}

/** 맨 아래에 단계를 더할 때: 단계와 맞물린 기준 문장 배열 끝에 빈 문장을 붙여 기존 대응을 지킵니다 */
export function plansWithAdded(plans: EvalPlan[], n: number): EvalPlan[] {
  return plans.map((p) => ({
    ...p,
    standards: p.standards.map((s) => (s.criteria?.length === n ? { ...s, criteria: [...s.criteria, ''] } : s)),
  }))
}
