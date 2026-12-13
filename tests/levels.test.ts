import test from 'node:test'
import assert from 'node:assert/strict'
import {
  criterionAt, criteriaFor, gradesWithout, levelBand, levelNameError, nextLevelName, parseLevelCell, plansWithAdded, plansWithout,
  resultsWithout, sanitizeLevels, shiftLevel, countGradesAt, DEFAULT_LEVELS,
} from '../src/lib/levels.ts'
import { resultSync } from '../src/lib/sync.ts'
import type { EvalPlan, StudentResult } from '../src/lib/types.ts'

test('색 띠: 맨 위는 0, 맨 아래는 3', () => {
  assert.deepEqual([0, 1, 2, 3].map((l) => levelBand(l, 4)), [0, 1, 2, 3])
  assert.deepEqual([0, 1, 2].map((l) => levelBand(l, 3)), [0, 2, 3])
  assert.deepEqual([0, 1].map((l) => levelBand(l, 2)), [0, 3])
  assert.equal(levelBand(5, 6), 3)
})

test('기준 문장: 길이가 같으면 그대로, 다르면 가까운 위치', () => {
  const c = ['A', 'B', 'C', 'D']
  assert.equal(criterionAt(c, 2, 4), 'C')
  assert.deepEqual(criteriaFor(c, 3), ['A', 'C', 'D'])
  assert.deepEqual(criteriaFor(c, 2), ['A', 'D'])
  assert.equal(criterionAt([], 0, 4), '')
  assert.equal(criterionAt(c, -1, 4), '')
})

test('저장된 단계 검사', () => {
  assert.deepEqual(sanitizeLevels(undefined), DEFAULT_LEVELS)
  assert.deepEqual(sanitizeLevels(['상', '중', '하']), ['상', '중', '하'])
  assert.deepEqual(sanitizeLevels(['상']), DEFAULT_LEVELS)
  assert.deepEqual(sanitizeLevels(['상', '상 ']), DEFAULT_LEVELS)
})

test('이름 검사', () => {
  const lv = ['매우잘함', '잘함', '보통']
  assert.equal(levelNameError(' 탁월 ', lv, 0), null)
  assert.ok(levelNameError('', lv, 0))
  assert.ok(levelNameError('잘 함', lv, 0))
  assert.equal(levelNameError('잘함', lv, 1), null) // 자기 자신은 괜찮음
  assert.ok(levelNameError('3', lv, 0))
  assert.ok(levelNameError('가'.repeat(13), lv, 0))
  assert.equal(nextLevelName(['새 단계']), '새 단계 2')
})

test('Excel 칸: 이름(띄어쓰기 무시)이나 1부터의 번호', () => {
  const lv = ['상', '중', '하']
  assert.equal(parseLevelCell(' 중 ', lv), 1)
  assert.equal(parseLevelCell('3', lv), 2)
  assert.equal(parseLevelCell('4', lv), null)
  assert.equal(parseLevelCell('', lv), null)
  assert.equal(parseLevelCell('매우 잘함', DEFAULT_LEVELS), 0)
})

test('단계를 지우면 성적은 비우고 아래 단계는 올라온다', () => {
  assert.equal(shiftLevel(2, 2), null)
  assert.equal(shiftLevel(3, 2), 2)
  assert.equal(shiftLevel(1, 2), 1)
  const g = { 5: { a: 0, b: 2, c: 3 }, 6: { a: 2 } }
  assert.equal(countGradesAt(g, 2), 2)
  assert.deepEqual(gradesWithout(g, 2), { 5: { a: 0, c: 2 }, 6: {} })
})

const plan: EvalPlan = {
  id: 'p', title: 't', createdAt: 0, creative: [],
  standards: [
    { id: 'a', subject: '국어', code: '[A]', text: '', criteria: ['A0', 'A1', 'A2', 'A3'] },
    { id: 'c', subject: '국어', code: '[C]', text: '', criteria: ['C0', 'C1', 'C2', 'C3'] },
  ],
}

test('단계를 지우면 기준 문장도 빠지고, 결과는 옮겨진 수준과 그대로 맞는다', () => {
  const [p] = plansWithout([plan], 2, 4)
  assert.deepEqual(p.standards[0].criteria, ['A0', 'A1', 'A3'])
  const r: StudentResult = { student: 5, generatedAt: 1, subjects: [{ subject: '국어', text: 'x', standardIds: ['a', 'c'], levels: [0, 3] }] }
  const [moved] = resultsWithout([r], 2)
  assert.deepEqual(moved.subjects[0].levels, [0, 2])
  // 5번 성적 a=0, c=3(노력요함) → 보통(2)을 지우면 c=2. 결과도 c=2로 옮겨져 그대로 ok
  const grades = gradesWithout({ 5: { a: 0, c: 3 } }, 2)
  assert.equal(resultSync(p, grades, 24, moved), 'ok')
})

test('지운 단계로 쓴 결과는 다시 생성 필요(stale)', () => {
  const r: StudentResult = { student: 5, generatedAt: 1, subjects: [{ subject: '국어', text: 'x', standardIds: ['a', 'c'], levels: [0, 2] }] }
  const grades = gradesWithout({ 5: { a: 0, c: 2 } }, 2) // c 성적은 비워짐
  const [moved] = resultsWithout([r], 2)
  assert.deepEqual(moved.subjects[0].levels, [0, -1])
  assert.equal(resultSync(plansWithout([plan], 2, 4)[0], grades, 24, moved), 'stale')
})

test('단계를 더하면 단계와 맞물린 기준 문장 끝에 빈 문장', () => {
  const odd = { ...plan, standards: [...plan.standards, { id: 'z', subject: '국어', code: '[Z]', text: '', criteria: ['Z0', 'Z1'] }] }
  const [p] = plansWithAdded([odd], 4)
  assert.deepEqual(p.standards[0].criteria, ['A0', 'A1', 'A2', 'A3', ''])
  assert.deepEqual(p.standards[2].criteria, ['Z0', 'Z1'])
})
