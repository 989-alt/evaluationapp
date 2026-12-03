import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  BehaviorResult, BehaviorStudent, CreativeAssign, CreativeInput, CreativeResult, EvalPlan, GradeMap, Level, ModeAResult,
  ModelInfo, NeisPayload, Provider, Settings, StudentResult,
} from '@/lib/types'
import { repairPlan } from '@/lib/plan'
import { SHARED_CLIENT, type Client } from '@/llm/provider'

/** 크롬 확장(2차)이 읽는 나이스 입력 데이터. API 키가 든 저장소 본체 대신 이 키만 읽게 합니다 */
export const NEIS_STORAGE_KEY = 'saenggibu-neis'
function mirrorNeis(payloads: NeisPayload[]) {
  try {
    localStorage.setItem(NEIS_STORAGE_KEY, JSON.stringify({ version: 1, payloads }))
  } catch {
    // 저장 공간이 없거나 막힌 경우 무시
  }
}

interface State {
  settings: Settings
  setSettings: (p: Partial<Settings>) => void

  plans: EvalPlan[]
  activePlanId: string | null
  addPlan: (p: EvalPlan) => void
  updatePlan: (id: string, patch: Partial<EvalPlan>) => void
  removePlan: (id: string) => void
  setActivePlan: (id: string | null) => void

  // 방식 A
  modeASelected: string[]
  modeACounts: [number, number, number, number]
  modeAResults: ModeAResult[]
  setModeA: (p: Partial<Pick<State, 'modeASelected' | 'modeACounts' | 'modeAResults'>>) => void

  // 방식 B
  studentCount: number
  grades: GradeMap
  setStudentCount: (n: number) => void
  setGrade: (student: number, standardId: string, level: Level | null) => void
  setGradesBulk: (entries: Array<[number, string, Level | null]>) => void
  clearGrades: () => void
  results: StudentResult[]
  upsertResult: (r: StudentResult) => void
  updateSubjectText: (student: number, subject: string, text: string) => void
  /** 지정한 학생들의 결과를 지웁니다 */
  removeResults: (students: number[]) => void
  clearResults: () => void

  // 행발
  behaviorStudents: BehaviorStudent[]
  setBehaviorStudents: (s: BehaviorStudent[]) => void
  behaviorResults: BehaviorResult[]
  setBehaviorResults: (r: BehaviorResult[]) => void

  // 창체
  creativeInputs: CreativeInput[]
  setCreativeInputs: (i: CreativeInput[]) => void
  creativeResults: CreativeResult[]
  setCreativeResults: (r: CreativeResult[]) => void
  /** 영역별 학생 배정 (학생 수는 studentCount 공유) */
  creativeAssign: CreativeAssign
  setCreativeAssign: (area: string, student: number, text: string) => void
  setCreativeAssignBulk: (area: string, entries: Array<[number, string]>) => void
  clearCreativeAssign: (area: string) => void

  // copied markers (not persisted)
  copied: Record<string, true>
  markCopied: (id: string) => void

  // NEIS handoff
  neisPayloads: NeisPayload[]
  setNeisPayloads: (p: NeisPayload[]) => void

  resetAll: () => void
}

const defaultSettings: Settings = {
  useShared: true,
  apiKey: '',
  provider: null,
  model: '',
  models: [],
  ending: '함',
  sentencesPerStandard: 1,
  behaviorBytes: 700,
  subjectBytes: 700,
  persistResults: true,
  guideSeen: false,
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      settings: defaultSettings,
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),

      plans: [],
      activePlanId: null,
      addPlan: (p) => set((s) => ({ plans: [p, ...s.plans], activePlanId: p.id })),
      updatePlan: (id, patch) => set((s) => ({ plans: s.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      removePlan: (id) => set((s) => ({ plans: s.plans.filter((p) => p.id !== id), activePlanId: s.activePlanId === id ? (s.plans.find((p) => p.id !== id)?.id ?? null) : s.activePlanId })),
      setActivePlan: (id) => set({ activePlanId: id }),

      modeASelected: [],
      modeACounts: [3, 3, 3, 2],
      modeAResults: [],
      setModeA: (p) => set(p),

      studentCount: 24,
      grades: {},
      setStudentCount: (n) => set({ studentCount: Math.max(1, Math.min(60, n)) }),
      setGrade: (student, standardId, level) =>
        set((s) => {
          const row = { ...(s.grades[student] ?? {}) }
          if (level === null) delete row[standardId]
          else row[standardId] = level
          return { grades: { ...s.grades, [student]: row } }
        }),
      setGradesBulk: (entries) =>
        set((s) => {
          const g: GradeMap = { ...s.grades }
          for (const [student, standardId, level] of entries) {
            const row = { ...(g[student] ?? {}) }
            if (level === null) delete row[standardId]
            else row[standardId] = level
            g[student] = row
          }
          return { grades: g }
        }),
      clearGrades: () => set({ grades: {} }),
      results: [],
      upsertResult: (r) => set((s) => ({ results: [...s.results.filter((x) => x.student !== r.student), r].sort((a, b) => a.student - b.student) })),
      updateSubjectText: (student, subject, text) =>
        set((s) => ({
          results: s.results.map((r) => (r.student !== student ? r : { ...r, subjects: r.subjects.map((sc) => (sc.subject === subject ? { ...sc, text, edited: true } : sc)) })),
        })),
      removeResults: (students) => set((s) => ({ results: s.results.filter((r) => !students.includes(r.student)) })),
      clearResults: () => set({ results: [] }),

      behaviorStudents: [{ id: 1, checks: {} }],
      setBehaviorStudents: (behaviorStudents) => set({ behaviorStudents }),
      behaviorResults: [],
      setBehaviorResults: (behaviorResults) => set({ behaviorResults }),

      creativeInputs: [{ text: '', count: 3 }],
      setCreativeInputs: (creativeInputs) => set({ creativeInputs }),
      creativeResults: [],
      setCreativeResults: (creativeResults) => set({ creativeResults }),
      creativeAssign: {},
      setCreativeAssign: (area, student, text) =>
        set((s) => {
          const row = { ...(s.creativeAssign[area] ?? {}) }
          if (text) row[student] = text
          else delete row[student]
          return { creativeAssign: { ...s.creativeAssign, [area]: row } }
        }),
      setCreativeAssignBulk: (area, entries) =>
        set((s) => {
          const row = { ...(s.creativeAssign[area] ?? {}) }
          for (const [student, text] of entries) {
            if (text) row[student] = text
            else delete row[student]
          }
          return { creativeAssign: { ...s.creativeAssign, [area]: row } }
        }),
      clearCreativeAssign: (area) =>
        set((s) => {
          const next = { ...s.creativeAssign }
          delete next[area]
          return { creativeAssign: next }
        }),

      copied: {},
      markCopied: (id) => set((s) => ({ copied: { ...s.copied, [id]: true } })),

      neisPayloads: [],
      setNeisPayloads: (neisPayloads) => set({ neisPayloads }),

      resetAll: () => {
        localStorage.removeItem('saenggibu-v2')
        localStorage.removeItem(NEIS_STORAGE_KEY)
        location.reload()
      },
    }),
    {
      name: 'saenggibu-v2',
      version: 1,
      // v0(버전 없음) → v1: 구조 변경 없음. migrate가 없으면 zustand가 저장된 상태를 버립니다
      migrate: (persisted) => persisted as State,
      // 기본 병합은 얕아서 나중에 추가한 settings 필드가 사라지므로 settings는 한 단계 더 병합합니다
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        const plans = Array.isArray(p.plans) ? p.plans.map(repairPlan) : current.plans
        // 기본 제공이 생기기 전 사용자: 키를 넣어 둔 사람은 계속 자기 키, 없던 사람은 기본 제공
        const ps = (p.settings ?? {}) as Partial<Settings>
        const useShared = ps.useShared ?? !ps.apiKey
        return { ...current, ...p, plans, settings: { ...current.settings, ...ps, useShared }, copied: {} }
      },
      partialize: (s) => {
        const { copied, ...rest } = s
        void copied
        if (!s.settings.persistResults) {
          return { ...rest, modeAResults: [], results: [], behaviorResults: [], creativeResults: [], creativeAssign: {} } as any
        }
        return rest as any
      },
    },
  ),
)

export function useActivePlan(): EvalPlan | null {
  return useStore((s) => s.plans.find((p) => p.id === s.activePlanId) ?? null)
}

export function useClient(): Client | null {
  const { useShared, apiKey, provider, model } = useStore((s) => s.settings)
  if (useShared) return SHARED_CLIENT
  if (!apiKey || !provider || !model) return null
  return { key: apiKey, provider: provider as Provider, model }
}

export function modelsByTier(models: ModelInfo[]) {
  const t = (k: ModelInfo['tier']) => models.filter((m) => m.tier === k)
  return { recommended: t('recommended'), fast: t('fast'), best: t('best'), other: t('other') }
}

// 나이스 데이터가 바뀔 때마다 별도 키에 복사합니다
useStore.subscribe((s, prev) => {
  if (s.neisPayloads !== prev.neisPayloads) mirrorNeis(s.neisPayloads)
})
if (useStore.getState().neisPayloads.length) mirrorNeis(useStore.getState().neisPayloads)
