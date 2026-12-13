import type { Level, Standard } from '@/lib/types'
import { DEFAULT_LEVELS, criterionAt, levelBand, levelName } from '@/lib/levels'

export const SYSTEM_TEACHER = `당신은 한국 초등학교 담임 교사의 학교생활기록부 작성을 돕는 보조자입니다. 반드시 요청된 JSON만 출력합니다. 설명, 머리말, 코드펜스를 붙이지 않습니다.`

export function endingRule(ending: '함' | '하였음') {
  return ending === '함'
    ? '모든 문장은 반드시 "함."으로 끝냅니다(설명함, 표현함, 참여함). "-냄." "-임." "-음." "-됨." "-림." "-남."으로 끝내지 않습니다. 나타냄은 나타내어 표현함, 그림은 그려 표현함, 뛰어남은 뛰어나게 수행함처럼 "함."으로 끝나게 고쳐 씁니다.'
    : '모든 문장은 반드시 "하였음."으로 끝냅니다(설명하였음, 표현하였음, 참여하였음). "-냈음." "-이었음." "-되었음." "-렸음."으로 끝내지 않고 "하였음."으로 끝나게 고쳐 씁니다.'
}

/**
 * 문체 규칙. 교과 평어·행발·창체 모든 생성 프롬프트에 COMMON_RULES로 함께 들어갑니다.
 * 초안 검토에서 되풀이된 문제(어려운 한자어, 만연체, 강조 부사 남발, 수준과 어긋난 문체, 동의어 치환, 쉼표·종결어미)를 막습니다.
 */
export const STYLE_RULES = `- 어휘: 초등학생이 읽어도 이해할 수 있는 쉬운 일상어와 교과서 용어만 씁니다. 논문, 보고서, 공문서에 쓰는 한자어와 전문어는 쓰지 않습니다. 쓰지 않는 말의 예: 다각적, 다각도, 면밀히, 실효성, 함양, 고취, 도출, 제고, 메커니즘, 파급력, 권익, 생존권, 인도주의적, 논거, 담화 맥락, 실태, 구사, 상이한, 성패, 영토적, 양식, 단가, 기보, 감흥, 심미적, 조형, 유기적, 대두, 난제, 본질적, 보편적. 입력 자료에 이런 말이 있어도 쉬운 말로 풀어 씁니다(기보함은 악보로 적음, 구사함은 사용함, 함양함은 기름, 상이한은 서로 다른).
- 다른 학생을 가리킬 때는 친구라고 씁니다. 동료, 급우, 또래 집단 같은 말은 쓰지 않습니다.
- 문장 길이: 한 문장은 공백 포함 70자 안팎으로 쓰고 90자를 넘기지 않습니다. 한 문장에는 학생이 한 일 하나와 그 결과만 담습니다. "-하고", "-하며", "-하여"로 내용을 셋 이상 이어 붙이지 않습니다.
- 강조 수식어: 매우, 구체적, 명확, 주도적, 적극적, 깊이 있게, 논리적, 탁월 같은 강조하는 말은 한 문단에 모두 합쳐 한 번까지만 씁니다. 같은 수식어를 되풀이하지 않습니다.
- 뜻이 겹치는 말을 겹쳐 쓰지 않습니다(논리적인 논거, 오차 없이 정밀하게, 설득력 있게 구체적으로, 향상되는 발전 가능성, 사고의 폭을 깊이 있게 심화함). 분량을 채우려고 수식어를 덧붙이지 않습니다.
- 수준에 맞는 문체: 수준이 낮을수록 추상적인 개념어를 줄이고 학생이 실제로 한 행동(자료 찾기, 예시 들기, 안내에 따라 정리하기, 친구의 설명을 듣고 따라 하기)을 담백하게 씁니다. 어려운 말을 길게 늘어놓은 뒤 끝에만 "교사의 도움을 받아", "어느 정도", "노력함"을 붙이지 않습니다.
- 여러 문장을 서로 다르게 쓸 때는 낱말만 어려운 비슷한 말로 바꾸지 않습니다. 문장 구조나 눈여겨본 행동을 바꿉니다.
- 조사와 호응을 확인합니다. 받침에 맞는 조사를 쓰고(신뢰를, 감정에 공감하며), 성찰과 반성은 자기 자신에 대해서만 쓰며, 영향은 발휘함이 아니라 줌으로 씁니다.`

export const COMMON_RULES = `- 주어(학생 이름, "학생은" 등)는 쓰지 않습니다.
- 문장부호와 문자: 문장 끝의 온점(.) 말고는 어떤 특수문자도 쓰지 않습니다. 반점(,)과 가운뎃점(·)도 쓰지 않으며, 나열할 때는 "과", "와", "및", "이나"로 잇습니다. 따옴표, 괄호, 느낌표, 물음표, 물결표, 퍼센트 기호, 이모지, 줄바꿈, 영어 알파벳, 아라비아 숫자를 쓰지 않습니다. 수는 한글로 씁니다(두 자리 수, 세 가지).
- 과장된 수식이나 평가 기준에 없는 내용을 지어내지 않습니다.
- 사람 이름, 학교 이름, 지역 이름을 쓰지 않습니다.
${STYLE_RULES}`

/** levels: 지금 쓰는 성적 단계 이름(높은 순) */
export const planExtractPrompt = (levels: string[] = DEFAULT_LEVELS) => `첨부된 "교수학습 및 평가 계획" 문서에서 평가 항목을 빠짐없이 추출하여 아래 JSON 하나로만 출력하세요.

규칙:
- subjects: 문서의 교과 순서를 유지합니다. 교과명은 "국어", "도덕", "사회", "수학", "과학", "실과", "체육", "음악", "미술", "영어" 등 문서 표기 그대로.
- 각 성취기준(standards)마다 다음을 채웁니다. code는 "[6국05-01]" 같은 대괄호 코드. 한 칸에 코드가 두 개 이상이면 하나의 항목으로 묶고 code에 모두 적고 warnings에 그 사실을 적습니다.
- criteria는 반드시 ${levels.length}개 문자열 배열, 순서는 [${levels.join(', ')}](높은 수준부터). 문서의 수준 수가 이와 다르면 빈 문자열로 두지 말고 위치가 가장 가까운 수준의 문장을 옮기고 warnings에 적습니다.
- 문장은 문서 그대로 옮기되 줄바꿈으로 끊긴 단어는 이어 붙입니다.
- creative(창의적 체험활동): 영역(자율/동아리/진로)별 목표, 평가 요소 목록, 평가 방법, 시기.

출력 형식:
{
  "school": "학교명 또는 빈 문자열",
  "grade": "6학년",
  "semester": "2학기",
  "year": "2025",
  "subjects": [
    {
      "name": "국어",
      "standards": [
        {
          "code": "[6국05-01]",
          "text": "성취기준 본문",
          "unit": "단원명",
          "area": "평가 영역",
          "element": "평가 요소",
          "method": "수업·평가 방법 (대괄호 안의 평가 방법만, 예: 정의적 능력 평가, 논술형)",
          "period": "9월",
          "criteria": [${levels.map((l) => JSON.stringify(`${l} 기준`)).join(', ')}]
        }
      ]
    }
  ],
  "creative": [
    { "area": "자율", "goal": "목표", "elements": ["평가 요소1", "평가 요소2"], "method": "실기, 포트폴리오", "period": "9월" }
  ],
  "warnings": ["검토가 필요한 항목 설명"]
}`

/** 단계 위치(색 띠와 같은 네 갈래)별 어조. 수준을 강조 부사가 아니라 학생이 한 행동의 내용으로 드러냅니다 */
const TONE_BY_BAND = [
  '스스로 해내고 배운 것을 다른 상황에 적용하거나 자기 생각을 더한 모습을 씁니다. "매우"나 "탁월하게"를 되풀이하지 말고 무엇을 어떻게 해냈는지로 수준을 드러냅니다.',
  '배운 내용을 정확하게 알맞게 해낸 모습을 씁니다. "매우" 같은 최상급은 쓰지 않습니다.',
  '기본 내용은 이해하고 해냈으나 일부가 부족한 모습을 씁니다. "대체로", "어느 정도" 가운데 하나만 쓰고 학생이 실제로 한 행동을 중심으로 담백하게 씁니다.',
  '선생님의 안내나 친구의 도움을 받아 해낸 기초적인 행동 하나를 짧고 쉬운 말로 씁니다. 어려운 개념어를 쓰지 않고 격려하는 어조로 씁니다.',
]

/** 성적 단계 설명. 단계 수와 이름은 사용자가 정합니다 */
export function levelTone(levels: string[] = DEFAULT_LEVELS) {
  const n = levels.length
  const scale = `   - 성취 수준은 모두 ${n}단계이며 높은 순서대로 ${levels.map((l) => `"${l}"`).join(' > ')}입니다. 단계 이름을 문장에 그대로 쓰지 않습니다.`
  return [scale, ...levels.map((l, i) => `   - ${l}: ${TONE_BY_BAND[levelBand(i, n)]}`)].join('\n')
}

export function modeAPrompt(stds: Standard[], counts: number[], sentences: 1 | 2, ending: '함' | '하였음', levels: string[] = DEFAULT_LEVELS) {
  const n = levels.length
  const items = stds.map((s) => ({
    standardId: s.id, code: s.code, text: s.text, element: s.element,
    criteria: Object.fromEntries(levels.map((l, i) => [l, criterionAt(s.criteria, i, n)])),
  }))
  const want = levels.map((l, i) => ({ l, c: counts[i] ?? 0 })).filter((x) => x.c > 0)
  return `다음 성취기준들에 대해 수준별 예시 평어(교과학습발달상황 세부능력 및 특기사항 문장)를 생성하세요.

[입력]
${JSON.stringify(items, null, 1)}

[규칙]
- 각 성취기준마다 수준별 개수: ${want.map((x) => `${x.l} ${x.c}개`).join(', ')}. 개수를 정확히 지키고, 여기에 없는 수준은 빈 배열로 둡니다.
- 각 평어는 ${sentences === 1 ? '1문장' : '2문장'}입니다. 해당 수준의 criteria 문장을 근거로 하되 그대로 베끼지 말고 쉬운 말로 바꿔 씁니다.
${levelTone(levels)}
- 같은 수준 안의 문장끼리는 문장 구조나 눈여겨본 행동이 서로 달라야 합니다. 평가 요소(element)에 드러난 구체적 활동을 활용합니다.
- ${endingRule(ending)}
${COMMON_RULES}

[출력(JSON만)]
{ "items": [{ "standardId": "...", "levels": { ${levels.map((l) => `${JSON.stringify(l)}: ["..."]`).join(', ')} } }] }`
}

export interface StudentSubjectInput {
  subject: string
  items: Array<{ standardId: string; code: string; text: string; element?: string; level: Level; criterion: string }>
}

export function modeBPrompt(student: number, subjects: StudentSubjectInput[], sentences: 1 | 2, ending: '함' | '하였음', avoid: string[], targetBytes = 700, levels: string[] = DEFAULT_LEVELS) {
  const targetChars = Math.round(targetBytes / 3)
  const data = subjects.map((s) => ({
    subject: s.subject,
    standards: s.items.map((it) => ({ code: it.code, standard: it.text, element: it.element, level: levelName(levels, it.level), criterion: it.criterion })),
  }))
  return `학생 ${student}번의 교과별 "학기말 종합의견(교과학습발달상황)"을 작성하세요.

[학생 성적 데이터]
${JSON.stringify(data, null, 1)}

[작성 규칙]
1. 교과마다 하나의 문단을 씁니다. 그 교과의 성취기준마다 ${sentences === 1 ? '정확히 1문장' : '정확히 2문장'}을 쓰고, 성취기준 순서대로 이어 붙여 한 문단(줄바꿈 없음)으로 만듭니다. 교과 문단 하나의 분량은 공백 포함 ${targetChars}자(한글 1자 = 3Byte 기준 약 ${targetBytes}Byte)를 넘지 않게 합니다. 성취기준이 많은 교과는 문장을 더 짧게 씁니다. 성취기준이 적어 분량이 남아도 문장을 늘이거나 수식어를 덧붙여 채우지 않습니다. 문장 수와 문장 길이 규칙이 분량보다 먼저입니다.
2. 각 문장은 해당 성취기준의 level(성취 수준)과 criterion(평가 기준 문장)을 근거로 합니다. criterion을 그대로 베끼지 말고 쉬운 말로 자연스럽게 바꿔 쓰며, 입력에 없는 성취기준이나 교과의 문장은 쓰지 않습니다. criterion이 비어 있으면 성취기준과 수준만으로 씁니다.
${levelTone(levels)}
3. ${endingRule(ending)}
${COMMON_RULES}
${avoid.length ? `4. 다음 문장들은 다른 학생에게 이미 쓴 문장입니다. 같은 문장이나 어순만 바꾼 문장을 쓰지 말고 표현을 달리하세요:\n${avoid.map((a) => '- ' + a).join('\n')}` : ''}

[출력(JSON만)]
{ "student": ${student}, "subjects": [ { "subject": "국어", "text": "문장1. 문장2." } ] }`
}

export function behaviorPrompt(students: Array<{ id: number; traits: Array<{ name: string; status: string }> }>, targetBytes: number, ending: '함' | '하였음') {
  // 모델은 요청 분량보다 짧게 쓰는 경향이 있어 범위를 목표의 위쪽에 둡니다
  const minChars = Math.ceil(targetBytes / 3)
  const maxChars = Math.ceil((targetBytes + 150) / 3)
  const sentences = Math.max(4, Math.round(targetBytes / 110))
  return `담임 교사로서 학생별 "행동특성 및 종합의견"을 작성하세요. 학생은 출석번호로만 구분합니다.

[데이터]
${JSON.stringify(students, null, 1)}

[규칙]
1. 분량: 공백 포함 반드시 ${minChars}자 이상 ${maxChars}자 이하 (한글 1자 = 3Byte 기준 ${targetBytes}~${targetBytes + 150}Byte). 대략 ${sentences}~${sentences + 2}문장이 됩니다. ${minChars}자에 못 미치면 구체적인 행동 사례나 성장 모습을 한 문장 더 덧붙여 채웁니다. 출력 전에 글자 수를 세어 확인하세요.
2. 긍정(status "긍정") 특성은 구체적 행동 사례와 함께 서술하고, 지도필요(status "지도필요") 특성은 성장 가능성을 담아 완곡하게 서술합니다. 학습·인성·예체능 순으로 자연스럽게 잇습니다.
3. ${endingRule(ending)}
${COMMON_RULES}
4. 학생마다 서로 다른 표현을 사용합니다. 같은 문장을 반복하지 않습니다.
5. 특성 이름을 그대로 옮겨 적지 말고 행동으로 풀어 씁니다.

[출력(JSON만)]
{ "items": [{ "id": 1, "text": "..." }] }`
}

/** 목표 분량에 못 미친 행발 문단을 내용은 유지한 채 보강합니다 */
export function behaviorExpandPrompt(items: Array<{ id: number; text: string }>, targetBytes: number, ending: '함' | '하였음') {
  const minChars = Math.ceil(targetBytes / 3)
  const maxChars = Math.ceil((targetBytes + 150) / 3)
  return `다음 "행동특성 및 종합의견" 문단들은 분량이 부족합니다. 각 문단을 공백 포함 ${minChars}~${maxChars}자(약 ${targetBytes}Byte)가 되도록 보강하세요.

[문단]
${JSON.stringify(items, null, 1)}

[규칙]
1. 이미 있는 내용과 어조는 그대로 두고, 같은 특성에 대한 구체적인 행동 사례나 성장 모습을 문장으로 덧붙여 분량을 채웁니다. 새로운 특성을 지어내지 않습니다.
2. 반드시 ${minChars}자 이상이 되게 합니다. 출력 전에 글자 수를 세어 확인하세요.
3. ${endingRule(ending)}
${COMMON_RULES}

[출력(JSON만)]
{ "items": [{ "id": 1, "text": "..." }] }`
}

export function creativePrompt(inputs: Array<{ text: string; count: number }>, ending: '함' | '하였음') {
  return `입력된 창의적 체험활동 특기사항 문장과 뜻이 같되 표현이 다른 문장을 생성하세요.

[입력]
${JSON.stringify(inputs, null, 1)}

[규칙]
1. 항목마다 count 개수만큼 정확히 생성합니다.
2. 원문의 활동과 긍정적 맥락을 유지하되 문장 구조와 강조하는 행동을 서로 다르게 합니다. 원문의 낱말을 더 어려운 비슷한 말로 바꾸는 방식은 쓰지 않습니다.
3. ${endingRule(ending)}
${COMMON_RULES}

[출력(JSON만)]
{ "items": [{ "original": "...", "variations": ["...", "..."] }] }`
}
