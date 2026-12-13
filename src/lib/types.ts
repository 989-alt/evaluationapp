/** 성취 수준: 설정의 단계 목록(settings.levels)에서의 순번. 0이 가장 높은 단계 */
export type Level = number
/** 예전 방식 A 결과의 수준 키(저장 데이터 이전에만 씀) */
export const LEGACY_LEVEL_KEYS = ['veryGood', 'good', 'average', 'needsEffort'] as const

export interface Standard {
  id: string
  subject: string
  code: string // e.g. [6국05-01]
  text: string // 성취기준 본문
  unit?: string
  area?: string
  element?: string // 평가 요소
  method?: string // 평가 방법
  period?: string // 시기
  /** 단계별 평가 기준 문장(단계 순서). 단계 수와 다르면 lib/levels의 criterionAt으로 대응합니다 */
  criteria: string[]
}

export interface CreativeArea {
  area: string // 자율 / 동아리 / 진로
  goal?: string
  elements?: string[]
  method?: string
  period?: string
}

export interface EvalPlan {
  id: string
  title: string
  school?: string
  grade?: string
  semester?: string
  createdAt: number
  standards: Standard[]
  creative: CreativeArea[]
  warnings?: string[]
}

export type Provider = 'google' | 'anthropic' | 'openai'

export interface ModelInfo {
  id: string
  name: string
  tier?: 'recommended' | 'fast' | 'best' | 'other'
  note?: string
  pdf?: boolean
}

export interface Settings {
  /** true 면 기본 제공(프록시, Claude Sonnet 고정), false 면 아래 apiKey 사용 */
  useShared: boolean
  apiKey: string
  provider: Provider | null
  model: string
  models: ModelInfo[]
  ending: '함' | '하였음'
  sentencesPerStandard: 1 | 2
  behaviorBytes: number
  /** 교과 평어 한 교과 문단의 목표 바이트(한 번 생성 기준) */
  subjectBytes: number
  persistResults: boolean
  guideSeen: boolean
  /** 성적 단계 이름(높은 순). 기본 매우잘함·잘함·보통·노력요함 */
  levels: string[]
}

// 방식 A 결과
export interface ModeAResult {
  standardId: string
  code: string
  text: string
  /** 단계 순서대로의 예시 평어 */
  levels: string[][]
  /** 생성할 때의 단계 이름 */
  levelNames: string[]
}

// 방식 B
export type GradeMap = Record<number, Record<string, Level>> // student -> standardId -> level

export interface SubjectComment {
  subject: string
  text: string
  standardIds: string[]
  levels: Level[]
  edited?: boolean
}

export interface StudentResult {
  student: number
  subjects: SubjectComment[]
  generatedAt: number
  /** 생성할 때의 성취기준당 문장 수 */
  sentences?: 1 | 2
  error?: string
}

export interface BehaviorStudent {
  id: number
  checks: Record<string, 1 | 2> // trait -> 1 긍정, 2 지도필요
}

export interface BehaviorResult {
  student: number
  text: string
}

export interface CreativeInput {
  text: string
  count: number
  /** 자율 / 동아리 / 진로 / 기타 */
  area?: string
}

/** 영역 -> 학생 번호 -> 배정한 문장 */
export type CreativeAssign = Record<string, Record<number, string>>

export interface CreativeResult {
  original: string
  variations: string[]
}

export interface NeisPayload {
  version: 1
  createdAt: number
  kind: 'subject' | 'behavior' | 'creative'
  subject?: string
  rows: Array<{
    student: number
    text: string
    standards?: Array<{ code: string; level: string; criterion: string }>
  }>
}
