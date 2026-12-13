import { useState } from 'react'
import { Card, toast } from '@/components/ui'
import { useStore } from '@/store'
import { MAX_LEVELS, MIN_LEVELS, countGradesAt, levelClass } from '@/lib/levels'

/**
 * 성적 단계 편집. 이름을 두 번 누르면(또는 Enter) 고치고, ✕로 지우고, "+ 단계 추가"로 맨 아래에 더합니다.
 * 성적 입력 버튼과 따로 두어, 이름을 고치려다 성적이 바뀌는 일이 없게 합니다.
 */
export function LevelEditor({ disabled = false, note }: { disabled?: boolean; note?: string }) {
  const levels = useStore((s) => s.settings.levels)
  const renameLevel = useStore((s) => s.renameLevel)
  const addLevel = useStore((s) => s.addLevel)
  const removeLevel = useStore((s) => s.removeLevel)
  const [editing, setEditing] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const n = levels.length

  const start = (i: number) => {
    if (disabled) return
    setEditing(i)
    setDraft(useStore.getState().settings.levels[i] ?? '')
    setError('')
  }
  const commit = () => {
    if (editing === null) return
    const err = renameLevel(editing, draft)
    if (err) return setError(err)
    setEditing(null)
    setError('')
  }
  const cancel = () => {
    setEditing(null)
    setError('')
  }
  const add = () => {
    const i = addLevel()
    if (i !== null) start(i)
  }
  const remove = (i: number) => {
    const name = levels[i]
    const used = countGradesAt(useStore.getState().grades, i)
    const below = i < n - 1 ? ` 아래 단계(${levels.slice(i + 1).join(', ')})는 한 칸씩 올라갑니다.` : ''
    const msg = used
      ? `"${name}" 단계를 지웁니다. 이 단계로 입력된 성적 ${used}칸은 비워집니다.${below} 계속할까요?`
      : `"${name}" 단계를 지울까요?${below}`
    if (!confirm(msg)) return
    if (editing !== null) cancel()
    removeLevel(i)
    toast(`"${name}" 단계를 지웠습니다`)
  }

  return (
    <Card className="px-6 py-4 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 text-[15px] font-bold mr-1">성적 단계</h2>
        {levels.map((name, i) =>
          editing === i ? (
            <input
              key={i}
              autoFocus
              value={draft}
              maxLength={20}
              aria-label={`${i + 1}단계 이름`}
              onChange={(e) => { setDraft(e.target.value); setError('') }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); commit() }
                else if (e.key === 'Escape') { e.preventDefault(); cancel() }
              }}
              onBlur={commit}
              onFocus={(e) => e.currentTarget.select()}
              className={`field !w-[130px] !py-1 !px-2.5 !rounded-full text-[13px] font-bold ${error ? '!border-lv3-ink' : ''}`}
            />
          ) : (
            <span key={i} className={`pill ${levelClass(i, n)} !pr-1 gap-1 select-none`}>
              <span className="text-[11px] opacity-60">{i + 1}</span>
              <span
                role="button"
                tabIndex={disabled ? -1 : 0}
                title={disabled ? undefined : '두 번 누르면 이름을 고칩니다'}
                aria-label={`${name} 단계 이름 고치기`}
                className={disabled ? '' : 'cursor-text'}
                onDoubleClick={() => start(i)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); start(i) } }}
              >
                {name}
              </span>
              <button
                type="button"
                aria-label={`${name} 단계 지우기`}
                title={n <= MIN_LEVELS ? `단계는 ${MIN_LEVELS}개 이상이어야 합니다` : '이 단계 지우기'}
                disabled={disabled || n <= MIN_LEVELS}
                onClick={() => remove(i)}
                className="w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] opacity-50 hover:opacity-100 hover:bg-white/60 cursor-pointer disabled:opacity-20 disabled:cursor-not-allowed"
              >
                ✕
              </button>
            </span>
          ),
        )}
        <button type="button" className="btn btn-sm !py-0.5" disabled={disabled || n >= MAX_LEVELS} onClick={add} title={n >= MAX_LEVELS ? `단계는 ${MAX_LEVELS}개까지입니다` : '맨 아래에 단계를 더합니다'}>
          + 단계 추가
        </button>
      </div>
      {error ? (
        <div className="text-[12px] text-lv3-ink" role="alert">{error}</div>
      ) : (
        <div className="text-[12px] text-muted">
          높은 단계부터 순서대로입니다. 이름을 두 번 누르면 고칠 수 있고, Enter로 저장, Esc로 취소합니다.{note ? ` ${note}` : ''}
        </div>
      )}
    </Card>
  )
}
