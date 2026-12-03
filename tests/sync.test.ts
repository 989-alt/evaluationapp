import test from 'node:test'
import assert from 'node:assert/strict'
import { gradeEntriesFromRows, resultSync } from '../src/lib/sync.ts'
import type { EvalPlan, GradeMap, Standard, StudentResult } from '../src/lib/types.ts'

const std = (id: string, subject: string, code: string): Standard => ({ id, subject, code, text: code, criteria: ['a', 'b', 'c', 'd'] })
const plan: EvalPlan = {
  id: 'p', title: 't', createdAt: 0, creative: [],
  standards: [std('k1', '국어', '[6국01-01]'), std('k2', '국어', '[6국01-02]'), std('m1', '수학', '[6수01-01]'), std('d1', '도덕', '[6도03-04]')],
}
const result = (student: number, subjects: Array<[string, string[], number[]]>): StudentResult => ({
  student, generatedAt: 1,
  subjects: subjects.map(([subject, standardIds, levels]) => ({ subject, text: '문장함.', standardIds, levels: levels as any })),
})

test('성적과 결과가 같으면 ok', () => {
  const grades: GradeMap = { 5: { d1: 3 } }
  assert.equal(resultSync(plan, grades, 24, result(5, [['도덕', ['d1'], [3]]])), 'ok')
})

test('5번: 예전에 넣었던 국어·수학 성적을 지우고 도덕 수준을 바꾸면 예전 결과는 stale', () => {
  // 예전 실행: 국어·수학 잘함, 도덕 잘함으로 생성됨
  const old = result(5, [['국어', ['k1', 'k2'], [1, 1]], ['수학', ['m1'], [1]], ['도덕', ['d1'], [1]]])
  // 지금 성적: 국어·수학 미응시, 도덕 노력요함
  const grades: GradeMap = { 5: { d1: 3 } }
  assert.equal(resultSync(plan, grades, 24, old), 'stale')
})

test('15번: 성적을 모두 비웠는데 예전 결과가 남아 있으면 orphan', () => {
  const old = result(15, [['국어', ['k1'], [0]]])
  assert.equal(resultSync(plan, { 15: {} }, 24, old), 'orphan')
  assert.equal(resultSync(plan, {}, 24, old), 'orphan')
})

test('학생 수 밖 번호의 결과는 orphan', () => {
  const grades: GradeMap = { 30: { k1: 0 } }
  assert.equal(resultSync(plan, grades, 24, result(30, [['국어', ['k1'], [0]]])), 'orphan')
})

test('다른 평가계획으로 만든 결과는 other(건드리지 않음)', () => {
  assert.equal(resultSync(plan, {}, 24, result(3, [['국어', ['zz'], [0]]])), 'other')
  assert.equal(resultSync(null, {}, 24, result(3, [['국어', ['k1'], [0]]])), 'other')
})

test('Excel: 빈 칸은 그 칸의 기존 성적을 지운다', () => {
  const rows = [
    ['번호', '국어-[6국01-01]', '수학-[6수01-01]', '도덕-[6도03-04]', '모르는열'],
    ['5', '', '', '노력요함', ''],
    ['15', '', '', '', ''],
    ['7', '2', '매우잘함', '?', ''],
  ]
  const r = gradeEntriesFromRows(rows, plan.standards)
  assert.deepEqual(r.entries, [
    [5, 'k1', null], [5, 'm1', null], [5, 'd1', 3],
    [15, 'k1', null], [15, 'm1', null], [15, 'd1', null],
    [7, 'k1', 1], [7, 'm1', 0],
  ])
  assert.deepEqual(r.unmatched, ['모르는열'])
  assert.equal(r.filled, 3)
  assert.equal(r.cleared, 5)
  assert.deepEqual([...r.students], [5, 7])
  assert.equal(r.maxStudent, 7)
})
