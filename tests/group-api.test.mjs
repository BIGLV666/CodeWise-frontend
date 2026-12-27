import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('小组 API 覆盖发现/我的小组/成员管理/审批/广播/邀请链接/提交详情', () => {
  const api = read('src/api/groupApi.ts')
  for (const path of [
    "'/quiz/groups/cursor'",
    "'/quiz/groups/mine'",
    '/membership',
    '/members',
    '/approval',
    '/role',
    '/broadcast',
    '/invitation-link',
    '/question/group/submit-records/',
  ]) {
    assert.ok(api.includes(path), `groupApi 缺少接口：${path}`)
  }
  for (const method of [
    'listGroups', 'listMyGroups', 'getMembership', 'listMembers', 'approveMember',
    'updateMemberRole', 'kickMember', 'sendBroadcast', 'createInvitationLink',
    'getSubmitRecord', 'updateQuestion',
  ]) {
    assert.match(api, new RegExp(`\\b${method}\\(`), `groupApi 缺少方法：${method}`)
  }
  assert.match(api, /lastRoot/, 'leaveGroup 应支持指定组长继承人')
})

test('小组页面接线到完整接口', () => {
  const groups = read('src/views/GroupsView.vue')
  assert.match(groups, /groupApi\.listMyGroups\(/)
  assert.match(groups, /groupApi\.listGroups\(/)
  const detail = read('src/views/GroupDetailView.vue')
  for (const call of [
    'groupApi.getMembership(', 'groupApi.listMembers(', 'groupApi.approveMember(',
    'groupApi.updateMemberRole(', 'groupApi.kickMember(', 'groupApi.sendBroadcast(',
    'groupApi.createInvitationLink(', 'groupApi.getSubmitRecord(', 'groupApi.updateQuestion(',
  ]) {
    assert.ok(detail.includes(call), `GroupDetailView 未调用 ${call}`)
  }
})

test('学习报告前端已删除', () => {
  for (const path of [
    'src/views/LearningReportView.vue',
    'src/composables/useLearningReport.ts',
    'src/utils/learningReport.ts',
    'tests/learning-report.test.mjs',
  ]) {
    assert.equal(existsSync(new URL('../' + path, import.meta.url)), false, `${path} 应已删除`)
  }
  const router = read('src/router/index.ts')
  assert.doesNotMatch(router, /path:\s*'\/report'/)
  const nav = read('src/components/layout/AppNavBar.vue')
  assert.doesNotMatch(nav, /学习报告/)
})

test('计划页与小组加题使用题库选择器而不是手输题目 ID', () => {
  const picker = read('src/components/QuestionPicker.vue')
  assert.match(picker, /questionApi\.cursorquestions\(/)
  assert.match(picker, /questionApi\.getQuestionById\(/)
  assert.match(picker, /disabledIds/)
  assert.match(picker, /selectedType/)

  const plan = read('src/views/PlanView.vue')
  assert.match(plan, /import QuestionPicker from '@\/components\/QuestionPicker\.vue'/)
  assert.match(plan, /<QuestionPicker v-model="createForm\.questionId"/)
  assert.doesNotMatch(plan, /请输入题目 ID/)

  const detail = read('src/views/GroupDetailView.vue')
  assert.match(detail, /import QuestionPicker from '@\/components\/QuestionPicker\.vue'/)
  assert.match(detail, /<QuestionPicker[\s\S]*v-model="addForm\.questionId"/)
  assert.match(detail, /:disabled-ids="existingQuestionIds"/)
  assert.doesNotMatch(detail, /v-model="addForm\.questionId"\s*:min=/)
  assert.match(detail, /class="form-section"/)
  assert.match(detail, /mode-tip/)
})
