export const coachUrl =
  'https://robot.chaoxing.com/coze/web?unitId=344046&robotId=f060f99ce28543f3bb5db38a94d5f91d'

// 可在构建时恢复原版做题助手和实时分析。
export const useChaoxingCoach = import.meta.env.VITE_QUESTION_COACH !== 'legacy'
