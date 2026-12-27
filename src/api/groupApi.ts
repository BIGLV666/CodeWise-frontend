import request from './request'

/**
 * 小组（service-quiz-nest）接口。
 *
 * 网关前缀 `/api/quiz/**`，request 的 baseURL 已含 `/api`，这里只写 `/quiz/...`。
 * 小组 id / 题目 id 一律按字符串处理（后端 Long 自增，不排除以后换成雪花 id）。
 */

/** 加入方式，与后端 GroupType 对齐。 */
export type GroupType = 'FREE' | 'APPROVAL' | 'INVITE'

/** 成员角色，与后端 GroupMemberRole 对齐。 */
export type GroupMemberRole = 'MEMBER' | 'ADMIN' | 'ROOT'

/** 成员加入状态，与后端 GroupJoinStatus 对齐。 */
export type GroupJoinStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export const GROUP_TYPE_LABELS: Record<GroupType, string> = {
  FREE: '公开加入',
  APPROVAL: '申请审批',
  INVITE: '邀请加入',
}

export const GROUP_TYPE_HINTS: Record<GroupType, string> = {
  FREE: '任何人都可以直接加入',
  APPROVAL: '提交申请后等待管理员审批',
  INVITE: '需要管理员发送邀请码或邀请链接',
}

export const GROUP_ROLE_LABELS: Record<GroupMemberRole, string> = {
  ROOT: '组长',
  ADMIN: '管理员',
  MEMBER: '成员',
}

/** 小组基础信息（后端返回 Group 实体）。 */
export interface GroupInfo {
  groupId: string
  groupName: string
  /** 创建人（ROOT）的用户 id。 */
  userId: string
  groupDescription?: string | null
  groupType: GroupType
  /** APPROVED 成员数（含 ROOT）。 */
  memberCount?: number | null
  createTime?: string
  updateTime?: string
}

/** 小组发现列表项（后端 GroupVO，带组长昵称/头像）。 */
export interface DiscoverGroup {
  groupId: string
  groupName: string
  groupDescription?: string | null
  ownerId?: string | null
  groupType: GroupType
  memberCount?: number | null
  ownerNickName?: string | null
  ownerAvatarUrl?: string | null
}

export interface GroupCursorPage {
  records: DiscoverGroup[]
  nextCursor?: string | number | null
  hasNext?: boolean
  total?: number | null
}

/** 当前用户已加入的小组（只含 APPROVED）。 */
export interface UserGroup {
  groupId: string
  groupName: string
  role: GroupMemberRole
  memberCount: number
  joinTime?: string | null
}

/** 当前用户与小组的关系（未申请/已退出时为 null）。 */
export interface GroupMembership {
  groupId: string
  groupMemberId: string
  userId: string
  role: GroupMemberRole
  joinStatus: GroupJoinStatus
  joinTime?: string | null
}

/** 成员列表项（status=0/1/2 分别对应待审批/已加入/已拒绝）。 */
export interface GroupMember {
  groupId: string
  groupMemberId: string
  userId: string
  avatarUrl?: string | null
  nickName?: string | null
  role: GroupMemberRole
  joinTime?: string | null
}

export interface CreateGroupPayload {
  groupName: string
  groupDescription?: string
  groupType: GroupType
  /** 建组前先调 getCreateToken() 拿到的一次性凭证。 */
  token: string
}

export interface UpdateGroupPayload {
  groupId: string | number
  groupName: string
  groupDescription?: string
  groupType: GroupType
}

/** 小组题库列表里的题目瘦身信息（QuestionBriefDto）。 */
export interface GroupQuestionBrief {
  questionId: string | number
  title: string
  difficulty?: number | null
  tags?: string | null
  status?: number
  createUserId?: string | number
  totalSubmit?: number | null
  totalAc?: number | null
  passRate?: string | number | null
  createTime?: string
}

/** 小组题库条目：dto 是题目本身，groupQuestionId 是小组内的索引 id。 */
export interface GroupQuestionItem {
  dto: GroupQuestionBrief
  groupQuestionId: string
}

/** 小组题目详情（GroupQuestionVo）。 */
export interface GroupQuestionDetail {
  questionDto: GroupQuestionBrief & {
    description?: string
    inputDesc?: string
    outputDesc?: string
    sampleInput?: string
    sampleOutput?: string
    hint?: string
    timeLimit?: number
    memoryLimit?: number
    source?: string
    /** 0-下架 1-正常 2-审核 3-私密/小组题 */
    status?: number
  }
  groupQuestionId: string
}

export interface GroupQuestionCursorPage {
  records: GroupQuestionItem[]
  nextCursor?: string | number | null
  hasNext?: boolean
  total?: number | null
}

/**
 * 添加/修改题目：`questionId` 非空表示引用平台题目，其余字段忽略；
 * 为空时按自建题目处理，必须提供 title/description/timeLimit/memoryLimit。
 */
export interface GroupQuestionPayload {
  questionId?: number
  title?: string
  description?: string
  inputDesc?: string
  outputDesc?: string
  sampleInput?: string
  sampleOutput?: string
  hint?: string
  /** 逗号分隔的标签串（后端字段是 String）。 */
  tags?: string
  timeLimit?: number
  memoryLimit?: number
}

export interface GroupSubmitRecord {
  groupSubmitRecordId: string
  submitRecordId: string
  questionId: string
  questionTitle: string
  nickName?: string | null
  avatarUrl?: string | null
  status?: string | null
  createTime?: string
}

export interface GroupSubmitRecordPage {
  records: GroupSubmitRecord[]
  nextCursor?: string | number | null
  hasNext?: boolean
  total?: number | null
}

/** 组内提交详情（后端 SubmitRecord 实体）。 */
export interface GroupSubmitRecordDetail {
  submitRecordId: string
  questionId: string
  questionTitle?: string | null
  userId?: string | null
  submitTime?: string | null
  submitContent?: string | null
  submitStatus?: string | null
  timeUsed?: number | null
  memoryUsed?: number | null
  judgeStatus?: string | null
  language?: string | null
  submitScene?: string | null
  createTime?: string | null
}

export interface SendInvitationPayload {
  toUserId: string | number
  /** 邀请人留言，最多 200 字。 */
  content?: string
}

const idOf = (value: unknown) => (value == null ? '' : String(value))

const groupApi = {
  /** 获取建组一次性凭证（10 分钟有效，重复提交会被拒绝）。 */
  getCreateToken() {
    return request.get<string>('/quiz/groups/token')
  },

  createGroup(data: CreateGroupPayload) {
    return request.post<GroupInfo>('/quiz/groups', data)
  },

  /** 修改小组：后端是全量覆盖，名称/描述/加入方式都要传。 */
  updateGroup(data: UpdateGroupPayload) {
    return request.put<GroupInfo>('/quiz/groups', data)
  },

  /** `silent` 用于详情页自行展示页面级错误，避免和全局提示重复。 */
  getGroup(groupId: string | number, silent = false) {
    return request.get<GroupInfo>(`/quiz/groups/${encodeURIComponent(String(groupId))}`, {
      silent,
    })
  },

  /** 小组发现列表（按 group_id 升序游标分页，需要登录）。 */
  listGroups(
    params: { lastGroupId?: string | number | null; pageSize?: number } = {},
    silent = false,
  ) {
    return request.get<GroupCursorPage>('/quiz/groups/cursor', {
      params: {
        lastGroupId: params.lastGroupId ?? undefined,
        pageSize: params.pageSize ?? 20,
      },
      silent,
    })
  },

  /** 当前用户已加入的小组（只含 APPROVED）。 */
  listMyGroups(silent = false) {
    return request.get<UserGroup[]>('/quiz/groups/mine', { silent })
  },

  /** 当前用户与小组的关系：未申请/已退出返回 null。 */
  getMembership(groupId: string | number, silent = false) {
    return request.get<GroupMembership | null>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/membership`,
      { silent },
    )
  },

  /**
   * 小组成员列表。status：0 待审批、1 已加入（默认）、2 已拒绝；
   * 0/2 仅本组 ROOT/ADMIN 可查。
   */
  listMembers(groupId: string | number, status: 0 | 1 | 2 = 1, silent = false) {
    return request.get<GroupMember[]>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/members`,
      { params: status === 1 ? undefined : { status }, silent },
    )
  },

  /** 审批加入申请：通过或拒绝。 */
  approveMember(groupMemberId: string | number, approved: boolean, context?: string) {
    return request.put<void>(
      `/quiz/groups/members/${encodeURIComponent(String(groupMemberId))}/approval`,
      { approved, context: context?.trim() || undefined },
    )
  },

  /** 设置/取消管理员（仅 ROOT；role 只接受 ADMIN/MEMBER）。 */
  updateMemberRole(groupId: string | number, userId: string | number, role: 'ADMIN' | 'MEMBER') {
    return request.put<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/members/${encodeURIComponent(String(userId))}/role`,
      { role },
    )
  },

  /** 移除成员（ROOT 可移除 ADMIN/MEMBER，ADMIN 只能移除 MEMBER）。 */
  kickMember(groupId: string | number, userId: string | number) {
    return request.delete<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/members/${encodeURIComponent(String(userId))}`,
    )
  },

  /** 发送小组广播（仅 ROOT/ADMIN，发送人不会收到自己的广播）。 */
  sendBroadcast(groupId: string | number, context: string) {
    return request.post<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/broadcast`,
      { context },
    )
  },

  /** 生成小组邀请链接（仅 INVITE 小组 ROOT/ADMIN；24h、一次性、每组≤20）。 */
  createInvitationLink(groupId: string | number) {
    return request.post<string>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/invitation-link`,
    )
  },

  /**
   * 小组题库游标分页（仅本组 APPROVED 成员可看）。
   *
   * `silent` 用于详情页自行展示页面级错误，避免和全局提示重复。
   */
  listQuestions(
    groupId: string | number,
    params: { pageSize?: number; lastId?: string | number | null } = {},
    silent = false,
  ) {
    return request.get<GroupQuestionCursorPage>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/questions`,
      {
        params: {
          pageSize: params.pageSize ?? 20,
          lastId: params.lastId ?? undefined,
        },
        silent,
      },
    )
  },

  addQuestion(groupId: string | number, data: GroupQuestionPayload) {
    return request.post<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/questions`,
      data,
    )
  },

  /** `silent` 用于做题页自行渲染「非成员 / 题目不存在」状态。 */
  getQuestion(groupId: string | number, groupQuestionId: string | number, silent = false) {
    return request.get<GroupQuestionDetail>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/questions/${encodeURIComponent(String(groupQuestionId))}`,
      { silent },
    )
  },

  /** 修改小组自建题目（平台题目不允许在组内修改）。 */
  updateQuestion(
    groupId: string | number,
    groupQuestionId: string | number,
    data: GroupQuestionPayload,
  ) {
    return request.put<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/questions/${encodeURIComponent(String(groupQuestionId))}`,
      data,
    )
  },

  deleteQuestion(groupId: string | number, groupQuestionId: string | number) {
    return request.delete<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/questions/${encodeURIComponent(String(groupQuestionId))}`,
    )
  },

  /**
   * 加入小组：FREE 直接加入、APPROVAL 落 PENDING、INVITE 必须带邀请码/邀请链接令牌。
   * 返回加入后的成员关系，可据此区分已加入与待审批。
   */
  joinGroup(groupId: string | number, token?: string) {
    return request.post<GroupMembership>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/join`,
      token ? { token } : null,
    )
  },

  /** 退出小组/撤销申请；ROOT 可指定继承人（lastRoot），未指定时后端自动晋升。 */
  leaveGroup(groupId: string | number, lastRoot?: string | number) {
    return request.delete<boolean>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/members/me`,
      { params: lastRoot == null ? undefined : { lastRoot } },
    )
  },

  /** 向指定用户发送邀请码站内信（仅 ROOT/ADMIN，且仅 INVITE 小组）。 */
  sendInvitation(groupId: string | number, data: SendInvitationPayload) {
    return request.post<void>(
      `/quiz/groups/${encodeURIComponent(String(groupId))}/invitations`,
      data,
    )
  },

  /** 小组提交记录（仅本组 APPROVED 成员可看，跨题目、按时间倒序）。 */
  listSubmitRecords(
    groupId: string | number,
    params: { pageSize?: number; lastId?: string | number | null } = {},
  ) {
    return request.get<GroupSubmitRecordPage>(
      `/question/group/${encodeURIComponent(String(groupId))}/submit-records`,
      {
        params: {
          pageSize: params.pageSize ?? 20,
          lastId: params.lastId ?? undefined,
        },
      },
    )
  },

  /** 小组提交详情：本组成员可看他人代码，提交者本人退组后仍可看。 */
  getSubmitRecord(groupSubmitRecordId: string | number, silent = false) {
    return request.get<GroupSubmitRecordDetail>(
      `/question/group/submit-records/${encodeURIComponent(String(groupSubmitRecordId))}`,
      { silent },
    )
  },
}

export { idOf }
export default groupApi
