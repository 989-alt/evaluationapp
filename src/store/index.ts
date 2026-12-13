import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  BehaviorResult, BehaviorStudent, CreativeAssign, CreativeInput, CreativeResult, EvalPlan, GradeMap, Level, ModeAResult,
  ModelInfo, NeisPayload, Provider, Settings, StudentResult,
} from '@/lib/types'
import { repairPlan } from '@/lib/plan'
import {
  DEFAULT_LEVELS, MAX_LEVELS, MIN_LEVELS, gradesWithout, levelNameError, nextLevelName, plansWithAdded, plansWithout, resultsWithout, sanitizeLevels,
} from '@/lib/levels'
import { LEGACY_LEVEL_KEYS } from '@/lib/types'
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
  /** 성적 단계 이름 바꾸기. 문제가 있으면 안내 문구를 돌려주고 바꾸지 않습니다 */
  renameLevel: (index: number, name: string) => string | null
  /** 맨 아래에 단계 추가. 더한 단계의 순번(못 더하면 null) */
  addLevel: () => number | null
  /** 단계 삭제. 그 단계로 입력된 성적은 비우고, 아래 단계는 한 칸씩 올라옵니다 */
  removeLevel: (index: number) => void

  plans: EvalPlan[]
  activePlanId: string | null
  addPlan: (p: EvalPlan) => void
  updatePlan: (id: string, patch: Partial<EvalPlan>) => void
  removePlan: (id: string) => void
  setActivePlan: (id: string | null) => void

  // 방식 A
  modeASelected: string[]
  /** 단계별 예시 평어 개수(settings.levels와 같은 길이) */
  modeACounts: number[]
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
  levels: [...DEFAULT_LEVELS],
}

/** 방식 A 기본 개수: 가장 낮은 단계만 2개 */
const defaultCounts = (n: number) => Array.from({ length: n }, (_, i) => (i === n - 1 ? 2 : 3))

/** 예전(4단계 고정) 방식 A 결과를 단계 배열 형식으로 */
function repairModeA(r: any): ModeAResult | null {
  if (!r || typeof r !== 'object') return null
  if (Array.isArray(r.levels)) {
    const levels = r.levels.map((a: unknown) => (Array.isArray(a) ? a.map(String) : []))
    const names = Array.isArray(r.levelNames) && r.levelNames.length === levels.length ? r.levelNames.map(String) : levels.map((_: unknown, i: number) => DEFAULT_LEVELS[i] ?? `${i + 1}단계`)
    return { ...r, levels, levelNames: names }
  }
  const levels = LEGACY_LEVEL_KEYS.map((k) => (Array.isArray(r.levels?.[k]) ? r.levels[k].map(String) : []))
  return { ...r, levels, levelNames: [...DEFAULT_LEVELS] }
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      settings: defaultSettings,
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      renameLevel: (index, name) => {
        const s = get()
        const levels = s.settings.levels
        if (index < 0 || index >= levels.length) return '없는 단계입니다'
        const err = levelNameError(name, levels, index)
        if (err) return err
        const next = levels.map((x, i) => (i === index ? name.trim() : x))
        set({ settings: { ...s.settings, levels: next } })
        return null
      },
      addLevel: () => {
        const s = get()
        const levels = s.settings.levels
        if (levels.length >= MAX_LEVELS) return null
        set({
          settings: { ...s.settings, levels: [...levels, nextLevelName(levels)] },
          plans: plansWithAdded(s.plans, levels.length),
          modeACounts: [...s.modeACounts.slice(0, levels.length), 2],
        })
        return levels.length
      },
      removeLevel: (index) => {
        const s = get()
        const levels = s.settings.levels
        if (levels.length <= MIN_LEVELS || index < 0 || index >= levels.length) return
        set({
          settings: { ...s.settings, levels: levels.filter((_, i) => i !== index) },
          grades: gradesWithout(s.grades, index),
          results: resultsWithout(s.results, index),
          plans: plansWithout(s.plans, index, levels.length),
          modeACounts: s.modeACounts.filter((_, i) => i !== index),
        })
      },

      plans: [],
      activePlanId: null,
      addPlan: (p) => set((s) => ({ plans: [p, ...s.plans], activePlanId: p.id })),
      updatePlan: (id, patch) => set((s) => ({ plans: s.plans.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
      removePlan: (id) => set((s) => ({ plans: s.plans.filter((p) => p.id !== id), activePlanId: s.activePlanId === id ? (s.plans.find((p) => p.id !== id)?.id ?? null) : s.activePlanId })),
      setActivePlan: (id) => set({ activePlanId: id }),

      modeASelected: [],
      modeACounts: defaultCounts(DEFAULT_LEVELS.length),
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
        const levels = sanitizeLevels(ps.levels)
        const n = levels.length
        // 단계 수와 길이가 다르면 맞춥니다(예전 저장값은 4개 고정)
        const rawCounts = Array.isArray(p.modeACounts) ? p.modeACounts.map((x) => Math.max(0, Math.min(20, Number(x) || 0))) : []
        const modeACounts = rawCounts.length === n ? rawCounts : defaultCounts(n).map((d, i) => rawCounts[i] ?? d)
        const modeAResults = Array.isArray(p.modeAResults) ? p.modeAResults.map(repairModeA).filter((x): x is ModeAResult => !!x) : current.modeAResults
        return { ...current, ...p, plans, modeACounts, modeAResults, settings: { ...current.settings, ...ps, useShared, levels }, copied: {} }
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
