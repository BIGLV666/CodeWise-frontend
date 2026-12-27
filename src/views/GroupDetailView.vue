<template>
  <div class="group-detail-page">
    <AppNavBar active="groups" />

    <main class="detail-shell">
      <div class="back-line">
        <el-button text :icon="ArrowLeft" @click="backToGroups">返回小组</el-button>
      </div>

      <el-alert
        v-if="loadError"
        class="page-error"
        type="error"
        :closable="false"
        :title="loadError"
      />

      <section v-if="group" v-loading="loading" class="group-hero panel">
        <div class="group-head">
          <div class="group-avatar">{{ avatarText(group.groupName) }}</div>
          <div class="group-head-main">
            <div class="title-row">
              <h1>{{ group.groupName }}</h1>
              <el-tag size="small" effect="plain">{{ GROUP_TYPE_LABELS[group.groupType] }}</el-tag>
              <el-tag v-if="isOwner" size="small" type="warning" effect="plain">组长</el-tag>
              <el-tag v-else-if="isAdmin" size="small" type="success" effect="plain">管理员</el-tag>
              <el-tag v-else-if="isMember" size="small" type="success" effect="plain">已加入</el-tag>
              <el-tag v-else-if="memberState === 'pending'" size="small" type="info" effect="plain">待审批</el-tag>
            </div>
            <p class="group-desc">{{ group.groupDescription || '暂无小组简介' }}</p>
            <div class="group-meta">
              <span>小组 ID：{{ group.groupId }}</span>
              <span>{{ group.memberCount || 0 }} 名成员</span>
              <span>创建于 {{ formatDate(group.createTime) }}</span>
            </div>
          </div>

          <div class="group-actions">
            <template v-if="canManage">
              <el-button :icon="Edit" @click="openEdit">编辑</el-button>
              <el-button :icon="Bell" @click="openBroadcast">广播</el-button>
              <el-button
                v-if="group.groupType === 'INVITE'"
                :icon="Promotion"
                @click="openInvite"
              >
                邀请成员
              </el-button>
            </template>
            <el-button
              v-if="isMember"
              type="danger"
              plain
              :loading="leaving"
              @click="handleLeave"
            >
              退出小组
            </el-button>
            <el-button
              v-else-if="memberState === 'pending'"
              :loading="canceling"
              @click="cancelApplication"
            >
              撤销申请
            </el-button>
            <el-button
              v-else-if="memberState === 'non-member'"
              type="primary"
              :loading="joining"
              @click="handleJoin"
            >
              {{ joinButtonLabel }}
            </el-button>
            <el-button
              v-else-if="memberState === 'unknown'"
              :icon="Refresh"
              :loading="loading"
              @click="loadGroup"
            >
              重新检查
            </el-button>
          </div>
        </div>

        <div v-if="memberState === 'pending'" class="join-strip">
          <p>入组申请已提交，等待组长或管理员审批；在通过前可以撤销申请。</p>
        </div>

        <div v-if="memberState === 'non-member'" class="join-strip">
          <p>{{ GROUP_TYPE_HINTS[group.groupType] }}</p>
          <p v-if="applicationRejected" class="join-tip">上次申请未通过，可以重新提交申请。</p>
          <div v-if="group.groupType === 'INVITE'" class="join-token-row">
            <el-input
              v-model="joinToken"
              maxlength="6"
              placeholder="6 位数字邀请码"
              class="join-token-input"
            />
            <span class="join-token-hint">支持站内信邀请码或管理员分享的邀请链接</span>
          </div>
        </div>
      </section>

      <section v-if="group && isMember" class="panel content-panel">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="小组题库" name="questions">
            <div class="question-toolbar">
              <div>
                <strong>{{ questions.length }}</strong>
                <span> 道题目</span>
              </div>
              <el-button v-if="canManageQuestions" type="primary" :icon="Plus" @click="openAddQuestion">添加题目</el-button>
            </div>

            <el-empty
              v-if="!questionsLoading && questions.length === 0"
              description="小组题库还是空的，先添加一道平台题目吧"
              :image-size="72"
            />

            <div v-else v-loading="questionsLoading" class="question-list">
              <article
                v-for="item in questions"
                :key="item.groupQuestionId"
                class="question-row"
                role="link"
                tabindex="0"
                @click="openQuestion(item)"
                @keydown.enter="openQuestion(item)"
              >
                <div class="question-main">
                  <div class="question-title-row">
                    <span class="question-id">#{{ item.dto.questionId }}</span>
                    <strong>{{ item.dto.title || '未命名题目' }}</strong>
                    <el-tag size="small" :type="difficultyTag(item.dto.difficulty)" effect="light">
                      {{ difficultyText(item.dto.difficulty) }}
                    </el-tag>
                    <el-tag v-if="item.dto.status === 0" size="small" type="info" effect="plain">已下架</el-tag>
                    <el-tag v-else-if="item.dto.status === 2" size="small" type="warning" effect="plain">审核中</el-tag>
                    <el-tag v-else-if="item.dto.status === 3" size="small" type="info" effect="plain">小组题</el-tag>
                  </div>
                  <div class="question-meta">
                    <span>{{ item.dto.totalSubmit || 0 }} 次提交</span>
                    <span>通过率 {{ passRateText(item.dto) }}%</span>
                    <span v-if="item.dto.tags" class="question-tags">{{ item.dto.tags }}</span>
                  </div>
                </div>
                <div v-if="canManageQuestions" class="question-actions" @click.stop>
                  <el-button
                    v-if="item.dto.status === 3"
                    text
                    type="primary"
                    :icon="Edit"
                    @click="openEditQuestion(item)"
                  >
                    编辑
                  </el-button>
                  <el-button
                    text
                    type="danger"
                    :icon="Delete"
                    @click="removeQuestion(item)"
                  >
                    移除
                  </el-button>
                </div>
              </article>

              <div v-if="questionsHasNext" class="load-more">
                <el-button text type="primary" :loading="questionsLoading" @click="loadQuestions(false)">
                  加载更多
                </el-button>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="提交记录" name="submissions">
            <div class="question-toolbar">
              <div>
                <strong>{{ submitRecords.length }}</strong>
                <span> 条记录</span>
              </div>
              <el-button text type="primary" :icon="Refresh" @click="loadSubmissions(true)">刷新</el-button>
            </div>

            <el-empty
              v-if="!submissionsLoading && submitRecords.length === 0"
              description="组内还没有提交记录"
              :image-size="72"
            />

            <template v-else>
              <el-table
                v-loading="submissionsLoading"
                :data="submitRecords"
                stripe
                class="record-table"
                row-class-name="clickable-row"
                @row-click="openSubmission"
              >
                <el-table-column label="题目" min-width="220">
                  <template #default="{ row }">
                    <span class="record-title">{{ row.questionTitle || `题目 ${row.questionId}` }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="提交人" width="180">
                  <template #default="{ row }">
                    <span class="record-user">
                      <el-avatar :size="24" :src="normalizeAvatarUrl(row.avatarUrl)">
                        {{ avatarText(row.nickName || '组员') }}
                      </el-avatar>
                      <span>{{ row.nickName || '组员' }}</span>
                    </span>
                  </template>
                </el-table-column>
                <el-table-column label="状态" width="120">
                  <template #default="{ row }">
                    <el-tag size="small" :type="statusTagType(row.status)">
                      {{ row.status || 'PENDING' }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="提交时间" width="190">
                  <template #default="{ row }">{{ formatDate(row.createTime) }}</template>
                </el-table-column>
                <el-table-column label="操作" width="110">
                  <template #default="{ row }">
                    <el-button text type="primary" @click.stop="openSubmission(row)">查看代码</el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div v-if="submissionsHasNext" class="load-more">
                <el-button
                  text
                  type="primary"
                  :loading="submissionsLoading"
                  @click="loadSubmissions(false)"
                >
                  加载更多
                </el-button>
              </div>
            </template>
          </el-tab-pane>

          <el-tab-pane label="成员" name="members">
            <div class="question-toolbar">
              <div>
                <strong>{{ members.length }}</strong>
                <span> 名成员</span>
                <span v-if="canManage && pendingMembers.length"> · {{ pendingMembers.length }} 条待审批</span>
              </div>
              <el-button text type="primary" :icon="Refresh" :loading="membersLoading" @click="loadMembers">刷新</el-button>
            </div>

            <div v-loading="membersLoading" class="members-body">
              <template v-if="canManage && pendingMembers.length">
                <h3 class="member-section-title">待审批申请</h3>
                <div class="member-list">
                  <article v-for="member in pendingMembers" :key="member.groupMemberId" class="member-row pending">
                    <el-avatar :size="36" :src="normalizeAvatarUrl(member.avatarUrl)">
                      {{ avatarText(member.nickName || '用户') }}
                    </el-avatar>
                    <div class="member-main">
                      <strong>{{ member.nickName || `用户 ${member.userId}` }}</strong>
                      <span>用户 ID：{{ member.userId }}</span>
                    </div>
                    <div class="member-actions">
                      <el-button
                        size="small"
                        type="primary"
                        :loading="approvingId === member.groupMemberId"
                        @click="handleApprove(member, true)"
                      >
                        通过
                      </el-button>
                      <el-button
                        size="small"
                        plain
                        type="danger"
                        :loading="approvingId === member.groupMemberId"
                        @click="handleApprove(member, false)"
                      >
                        拒绝
                      </el-button>
                    </div>
                  </article>
                </div>
              </template>

              <h3 class="member-section-title">已加入成员</h3>
              <div class="member-list">
                <article v-for="member in members" :key="member.groupMemberId" class="member-row">
                  <el-avatar :size="36" :src="normalizeAvatarUrl(member.avatarUrl)">
                    {{ avatarText(member.nickName || '用户') }}
                  </el-avatar>
                  <div class="member-main">
                    <strong>
                      {{ member.nickName || `用户 ${member.userId}` }}
                      <el-tag size="small" :type="roleTagType(member.role)" effect="plain">
                        {{ GROUP_ROLE_LABELS[member.role] }}
                      </el-tag>
                      <el-tag v-if="isSelf(member)" size="small" type="info" effect="plain">我</el-tag>
                    </strong>
                    <span>用户 ID：{{ member.userId }}<template v-if="member.joinTime"> · 加入于 {{ formatDate(member.joinTime) }}</template></span>
                  </div>
                  <div class="member-actions">
                    <template v-if="canManageMember(member)">
                      <el-button
                        v-if="isOwner && member.role !== 'ROOT'"
                        size="small"
                        :loading="roleUpdatingId === member.userId"
                        @click="toggleRole(member)"
                      >
                        {{ member.role === 'ADMIN' ? '取消管理员' : '设为管理员' }}
                      </el-button>
                      <el-button
                        v-if="canKick(member)"
                        size="small"
                        plain
                        type="danger"
                        :loading="kickingId === member.userId"
                        @click="handleKick(member)"
                      >
                        移除
                      </el-button>
                    </template>
                  </div>
                </article>
              </div>

              <template v-if="canManage && rejectedMembers.length">
                <h3 class="member-section-title">已拒绝申请</h3>
                <div class="member-list">
                  <article v-for="member in rejectedMembers" :key="member.groupMemberId" class="member-row muted">
                    <el-avatar :size="36" :src="normalizeAvatarUrl(member.avatarUrl)">
                      {{ avatarText(member.nickName || '用户') }}
                    </el-avatar>
                    <div class="member-main">
                      <strong>{{ member.nickName || `用户 ${member.userId}` }}</strong>
                      <span>用户 ID：{{ member.userId }}</span>
                    </div>
                  </article>
                </div>
              </template>
            </div>
          </el-tab-pane>

          <el-tab-pane label="小组信息" name="about">
            <el-descriptions :column="2" border class="about-table">
              <el-descriptions-item label="小组名称">{{ group.groupName }}</el-descriptions-item>
              <el-descriptions-item label="小组 ID">{{ group.groupId }}</el-descriptions-item>
              <el-descriptions-item label="加入方式">
                {{ GROUP_TYPE_LABELS[group.groupType] }}
              </el-descriptions-item>
              <el-descriptions-item label="成员数">{{ group.memberCount || 0 }}</el-descriptions-item>
              <el-descriptions-item label="组长用户 ID">{{ group.userId }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDate(group.createTime) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDate(group.updateTime) }}</el-descriptions-item>
              <el-descriptions-item label="简介" :span="2">
                {{ group.groupDescription || '暂无小组简介' }}
              </el-descriptions-item>
            </el-descriptions>
            <p class="about-tip">
              小组题库只对本组已加入成员可见；平台题目只建立小组索引，自建题目由小组共享维护。
            </p>
          </el-tab-pane>
        </el-tabs>
      </section>

      <section v-else-if="group && memberState === 'pending'" class="panel locked-panel">
        <el-empty description="申请审批通过后即可查看小组题库与组内提交记录" :image-size="88" />
      </section>

      <section v-else-if="group && memberState === 'non-member'" class="panel locked-panel">
        <el-empty description="加入小组后可以查看小组题库与组内提交记录" :image-size="88" />
      </section>

      <section v-else-if="group && memberState === 'unknown'" class="panel locked-panel">
        <el-empty description="暂时无法确认你的成员身份，请点击右上角重新检查" :image-size="88" />
      </section>
    </main>

    <!-- 编辑小组 -->
    <el-dialog v-model="editVisible" title="编辑小组" width="480px">
      <el-form :model="editForm" label-position="top">
        <el-form-item label="小组名称" required>
          <el-input v-model="editForm.groupName" maxlength="40" show-word-limit />
        </el-form-item>
        <el-form-item label="小组简介">
          <el-input v-model="editForm.groupDescription" type="textarea" :rows="3" maxlength="200" show-word-limit />
        </el-form-item>
        <el-form-item label="加入方式">
          <el-radio-group v-model="editForm.groupType" class="type-radios">
            <el-radio v-for="type in GROUP_TYPES" :key="type" :value="type" border>
              <span class="radio-label">{{ GROUP_TYPE_LABELS[type] }}</span>
              <small>{{ GROUP_TYPE_HINTS[type] }}</small>
            </el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="editSaving" @click="submitEdit">保存</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 添加/编辑题目 -->
    <el-dialog v-model="addVisible" :title="questionEditingId ? '编辑题目' : '添加题目'" width="min(760px, 94vw)" destroy-on-close>
      <el-radio-group v-if="!questionEditingId" v-model="addMode" class="add-mode">
        <el-radio-button value="platform">从题库选择</el-radio-button>
        <el-radio-button value="custom">自建题目</el-radio-button>
      </el-radio-group>

      <div v-if="!questionEditingId && addMode === 'platform'" class="add-form platform-form">
        <p class="form-tip mode-tip">
          从题库搜索并选择题目，添加后只在小组内建立索引；题目本体与公开状态保持平台原样。
        </p>
        <QuestionPicker
          v-model="addForm.questionId"
          :disabled-ids="existingQuestionIds"
          disabled-label="已在小组中"
          placeholder="按题目标题搜索，或输入题目 ID"
        />
      </div>

      <div v-else class="add-form custom-form">
        <p v-if="!questionEditingId" class="form-tip mode-tip">
          自建题目会创建为小组私密题目，仅本组成员可见；平台题目不支持在组内修改。
        </p>
        <section class="form-section">
          <h4>基础信息</h4>
          <el-form label-position="top">
            <el-form-item label="标题" required>
              <el-input v-model="addForm.title" maxlength="200" show-word-limit placeholder="题目名称" />
            </el-form-item>
            <div class="form-grid">
              <el-form-item label="时间限制（ms）" required>
                <el-input-number v-model="addForm.timeLimit" :min="1" :step="100" controls-position="right" />
              </el-form-item>
              <el-form-item label="内存限制（MB）" required>
                <el-input-number v-model="addForm.memoryLimit" :min="1" :step="32" controls-position="right" />
              </el-form-item>
            </div>
            <el-form-item label="标签">
              <el-input v-model="addForm.tags" clearable placeholder="逗号分隔，例如：数组,双指针" />
              <p class="field-hint">用于小组题库展示和知识点分类，可留空。</p>
            </el-form-item>
          </el-form>
        </section>

        <section class="form-section">
          <h4>题面内容</h4>
          <el-form label-position="top">
            <el-form-item label="题目描述" required>
              <el-input
                v-model="addForm.description"
                type="textarea"
                :rows="5"
                placeholder="支持 Markdown，可写题目背景、数据范围、输入输出示例等"
              />
            </el-form-item>
            <div class="form-grid">
              <el-form-item label="输入描述">
                <el-input v-model="addForm.inputDesc" type="textarea" :rows="2" placeholder="输入格式与数据范围" />
              </el-form-item>
              <el-form-item label="输出描述">
                <el-input v-model="addForm.outputDesc" type="textarea" :rows="2" placeholder="输出格式要求" />
              </el-form-item>
            </div>
            <div class="form-grid">
              <el-form-item label="样例输入">
                <el-input v-model="addForm.sampleInput" type="textarea" :rows="3" class="mono-input" placeholder="示例输入" />
              </el-form-item>
              <el-form-item label="样例输出">
                <el-input v-model="addForm.sampleOutput" type="textarea" :rows="3" class="mono-input" placeholder="示例输出" />
              </el-form-item>
            </div>
            <el-form-item label="提示（可选）">
              <el-input v-model="addForm.hint" type="textarea" :rows="2" placeholder="解题思路或注意事项" />
            </el-form-item>
          </el-form>
        </section>
      </div>

      <template #footer>
        <div class="dialog-footer">
          <el-button @click="addVisible = false">取消</el-button>
          <el-button type="primary" :loading="adding" @click="submitQuestion">
            {{ questionEditingId ? '保存修改' : addMode === 'platform' && !questionEditingId ? '添加所选题目' : '创建题目' }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 邀请成员 -->
    <el-dialog v-model="inviteVisible" title="邀请成员" width="540px">
      <div class="invite-body">
        <section class="invite-link-section">
          <div class="invite-link-head">
            <div>
              <strong>邀请链接</strong>
              <p>24 小时内有效、仅可使用一次；每个小组最多保留 20 个有效链接。</p>
            </div>
            <el-button size="small" :loading="linkGenerating" @click="generateInviteLink">生成链接</el-button>
          </div>
          <div v-if="inviteLink" class="invite-link-row">
            <el-input ref="inviteLinkInput" v-model="inviteLink" readonly />
            <el-button :icon="CopyDocument" @click="copyInviteLink">复制</el-button>
          </div>
        </section>

        <div class="invite-divider"><span>或发送站内信邀请</span></div>

        <div class="invite-search">
          <el-input
            v-model="inviteKeyword"
            placeholder="输入昵称或用户名搜索用户"
            clearable
            @keyup.enter="searchInviteUsers"
          />
          <el-button :loading="inviteSearching" @click="searchInviteUsers">搜索</el-button>
        </div>
        <p class="form-tip">搜索接口每分钟最多 5 次，请避免连续点击。</p>

        <div v-if="inviteResults.length" class="invite-results">
          <button
            v-for="user in inviteResults"
            :key="user.userId"
            type="button"
            class="invite-user"
            :class="{ active: inviteTarget?.userId === user.userId }"
            @click="inviteTarget = user"
          >
            <el-avatar :size="30" :src="normalizeAvatarUrl(user.avatarUrl)">
              {{ avatarText(user.nickName || user.userName || '用户') }}
            </el-avatar>
            <span class="invite-user-copy">
              <strong>{{ user.nickName || user.userName || '用户' }}</strong>
              <small>@{{ user.userName || user.userId }} · ID {{ user.userId }}</small>
            </span>
            <el-icon v-if="inviteTarget?.userId === user.userId" class="invite-check">
              <Check />
            </el-icon>
          </button>
        </div>

        <el-form label-position="top" class="invite-form">
          <el-form-item label="邀请留言">
            <el-input
              v-model="inviteContent"
              type="textarea"
              :rows="3"
              maxlength="200"
              show-word-limit
              placeholder="可选，会随邀请站内信一起发送"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="inviteVisible = false">取消</el-button>
          <el-button type="primary" :loading="inviteSending" @click="sendInvite">
            发送邀请
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 发送广播 -->
    <el-dialog v-model="broadcastVisible" title="发送小组广播" width="500px">
      <el-form label-position="top">
        <el-form-item label="广播内容" required>
          <el-input
            v-model="broadcastText"
            type="textarea"
            :rows="5"
            maxlength="500"
            show-word-limit
            placeholder="输入要发送给全体组员的消息"
          />
        </el-form-item>
      </el-form>
      <p class="form-tip">广播会以站内信发送给除你之外的全部已加入成员。</p>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="broadcastVisible = false">取消</el-button>
          <el-button type="primary" :loading="broadcasting" @click="submitBroadcast">发送广播</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 提交详情 -->
    <el-dialog v-model="submissionVisible" title="提交详情" width="720px">
      <div v-loading="submissionLoading" class="submission-detail">
        <template v-if="submissionDetail">
          <div class="submission-meta">
            <strong>{{ submissionDetail.questionTitle || `题目 ${submissionDetail.questionId}` }}</strong>
            <el-tag size="small" :type="statusTagType(submissionDetail.submitStatus)">
              {{ submissionDetail.submitStatus || 'PENDING' }}
            </el-tag>
            <span v-if="submissionDetail.language">语言：{{ submissionDetail.language }}</span>
            <span v-if="submissionDetail.timeUsed != null">耗时：{{ submissionDetail.timeUsed }}ms</span>
            <span v-if="submissionDetail.memoryUsed != null">内存：{{ submissionDetail.memoryUsed }}KB</span>
            <span v-if="submissionDetail.submitTime || submissionDetail.createTime">
              提交时间：{{ formatDate(submissionDetail.submitTime || submissionDetail.createTime || '') }}
            </span>
          </div>
          <pre class="submission-code">{{ submissionDetail.submitContent || '（无代码内容）' }}</pre>
        </template>
        <el-empty v-else-if="!submissionLoading" description="没有可显示的提交内容" :image-size="72" />
      </div>
    </el-dialog>

    <!-- 退出小组（组长选择继承人） -->
    <el-dialog v-model="leaveDialogVisible" title="退出小组" width="460px">
      <p class="leave-tip">你是小组组长，退出前请选择新的组长；如果不选择，系统会自动把组长转交给其他成员。</p>
      <el-select v-model="leaveHeirId" placeholder="选择新的组长（可选）" clearable class="leave-select">
        <el-option
          v-for="member in leaveCandidates"
          :key="member.userId"
          :label="member.nickName || `用户 ${member.userId}`"
          :value="member.userId"
        />
      </el-select>
      <p class="form-tip">如果是最后一名成员退出，小组及其自建题目会被一并清理。</p>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="leaveDialogVisible = false">取消</el-button>
          <el-button type="danger" :loading="leaving" @click="confirmLeave">确认退出</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 小组详情页：小组信息、成员与审批、角色/踢人、广播、邀请链接/站内信邀请、
 * 小组题库增删改、组内提交记录与详情。权限一律以 /membership 返回的成员角色为准。
 */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { InputInstance } from 'element-plus'
import {
  ArrowLeft,
  Bell,
  Check,
  CopyDocument,
  Delete,
  Edit,
  Plus,
  Promotion,
  Refresh,
} from '@element-plus/icons-vue'
import AppNavBar from '@/components/layout/AppNavBar.vue'
import QuestionPicker from '@/components/QuestionPicker.vue'
import groupApi, {
  GROUP_ROLE_LABELS,
  GROUP_TYPE_HINTS,
  GROUP_TYPE_LABELS,
  type GroupInfo,
  type GroupMember,
  type GroupMemberRole,
  type GroupMembership,
  type GroupQuestionBrief,
  type GroupQuestionCursorPage,
  type GroupQuestionDetail,
  type GroupQuestionItem,
  type GroupQuestionPayload,
  type GroupSubmitRecord,
  type GroupSubmitRecordDetail,
  type GroupSubmitRecordPage,
  type GroupType,
} from '@/api/groupApi'
import userApi from '@/api/userApi'
import type UserDto from '@/types/UserDto'
import { errorText, isLocalFailure, unwrap } from '@/api/request'
import { logWarn } from '@/utils/logger'
import { normalizeAvatarUrl } from '@/utils/avatar'
import { useUserStore } from '@/stores/User'

type TagType = 'success' | 'warning' | 'danger' | 'info'
type MemberState = 'checking' | 'member' | 'pending' | 'non-member' | 'unknown'
type TabKey = 'questions' | 'submissions' | 'members' | 'about'

const GROUP_TYPES: GroupType[] = ['FREE', 'APPROVAL', 'INVITE']

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const groupId = computed(() => {
  const raw = route.params.groupId
  return String(Array.isArray(raw) ? raw[0] : raw || '')
})

const loading = ref(false)
const loadError = ref('')
const group = ref<GroupInfo | null>(null)
const membership = ref<GroupMembership | null>(null)
const memberState = ref<MemberState>('checking')
const applicationRejected = ref(false)
const joining = ref(false)
const leaving = ref(false)
const canceling = ref(false)
const joinToken = ref('')
const activeTab = ref<TabKey>('questions')

const isMember = computed(() => memberState.value === 'member')
const role = computed<GroupMemberRole | null>(() =>
  isMember.value ? membership.value?.role ?? null : null,
)
const isOwner = computed(() => role.value === 'ROOT')
const isAdmin = computed(() => role.value === 'ADMIN')
const canManage = computed(() => isOwner.value || isAdmin.value)
const canManageQuestions = computed(() => canManage.value)
const joinButtonLabel = computed(() => {
  if (!group.value) return '加入小组'
  if (group.value.groupType === 'APPROVAL') return applicationRejected.value ? '重新申请' : '申请加入'
  if (group.value.groupType === 'INVITE') return '使用邀请码加入'
  return '加入小组'
})

// 组件会在路由参数变化时复用；用序号丢弃旧请求，避免慢响应覆盖新小组的数据。
let groupLoadSeq = 0
let questionLoadSeq = 0
let submissionLoadSeq = 0
let memberLoadSeq = 0
let inviteSearchSeq = 0

const questions = ref<GroupQuestionItem[]>([])
const questionsLoading = ref(false)
const questionsHasNext = ref(false)
const questionNextCursor = ref<string | null>(null)

const submitRecords = ref<GroupSubmitRecord[]>([])
const submissionsLoading = ref(false)
const submissionsHasNext = ref(false)
const submissionsNextCursor = ref<string | null>(null)
const submissionsLoaded = ref(false)

const members = ref<GroupMember[]>([])
const pendingMembers = ref<GroupMember[]>([])
const rejectedMembers = ref<GroupMember[]>([])
const membersLoading = ref(false)
const membersLoaded = ref(false)
const approvingId = ref('')
const kickingId = ref('')
const roleUpdatingId = ref('')

const addVisible = ref(false)
const adding = ref(false)
const addMode = ref<'platform' | 'custom'>('platform')
const questionEditingId = ref<string | null>(null)
const existingQuestionIds = computed(() =>
  questions.value.map((item) => String(item.dto.questionId)).filter(Boolean),
)
const addForm = reactive({
  questionId: '',
  title: '',
  description: '',
  inputDesc: '',
  outputDesc: '',
  sampleInput: '',
  sampleOutput: '',
  hint: '',
  tags: '',
  timeLimit: 1000,
  memoryLimit: 256,
})

const editVisible = ref(false)
const editSaving = ref(false)
const editForm = reactive({
  groupName: '',
  groupDescription: '',
  groupType: 'FREE' as GroupType,
})

const inviteVisible = ref(false)
const inviteSearching = ref(false)
const inviteSending = ref(false)
const inviteKeyword = ref('')
const inviteResults = ref<UserDto[]>([])
const inviteTarget = ref<UserDto | null>(null)
const inviteContent = ref('')
const inviteLink = ref('')
const inviteLinkInput = ref<InputInstance>()
const linkGenerating = ref(false)

const broadcastVisible = ref(false)
const broadcastText = ref('')
const broadcasting = ref(false)

const submissionVisible = ref(false)
const submissionLoading = ref(false)
const submissionDetail = ref<GroupSubmitRecordDetail | null>(null)

const leaveDialogVisible = ref(false)
const leaveCandidates = ref<GroupMember[]>([])
const leaveHeirId = ref('')

onMounted(() => {
  readTokenFromQuery()
  void loadGroup()
})

watch(activeTab, (tab) => {
  if (tab === 'submissions' && !submissionsLoaded.value) {
    void loadSubmissions(true)
  }
  if (tab === 'members' && !membersLoaded.value) {
    void loadMembers()
  }
})

// 组件按路由 name 复用：直接在两个小组之间前进/后退时不会重新挂载，需要手动换数据。
watch(groupId, (value, previous) => {
  if (!value || value === previous) return
  groupLoadSeq += 1
  questionLoadSeq += 1
  submissionLoadSeq += 1
  memberLoadSeq += 1
  inviteSearchSeq += 1
  group.value = null
  membership.value = null
  loadError.value = ''
  applicationRejected.value = false
  memberState.value = 'checking'
  questions.value = []
  members.value = []
  pendingMembers.value = []
  rejectedMembers.value = []
  submitRecords.value = []
  questionsLoading.value = false
  submissionsLoading.value = false
  membersLoading.value = false
  questionsHasNext.value = false
  submissionsHasNext.value = false
  membersLoaded.value = false
  submissionsLoaded.value = false
  questionNextCursor.value = null
  submissionsNextCursor.value = null
  joinToken.value = ''
  readTokenFromQuery()
  activeTab.value = 'questions'
  void loadGroup()
})

function readTokenFromQuery() {
  const raw = Array.isArray(route.query.token) ? route.query.token[0] : route.query.token
  if (raw) joinToken.value = String(raw)
}

function backToGroups() {
  router.push('/groups')
}

function applyMembership(next: GroupMembership | null) {
  membership.value = next
  applicationRejected.value = next?.joinStatus === 'REJECTED'
  if (next?.joinStatus === 'APPROVED') memberState.value = 'member'
  else if (next?.joinStatus === 'PENDING') memberState.value = 'pending'
  else memberState.value = 'non-member'
}

async function loadGroup() {
  const targetGroupId = groupId.value
  if (!targetGroupId) {
    loadError.value = '缺少小组 ID'
    memberState.value = 'unknown'
    return
  }
  const requestId = ++groupLoadSeq
  loading.value = true
  loadError.value = ''
  memberState.value = 'checking'
  try {
    const result = await groupApi.getGroup(targetGroupId, true)
    if (requestId !== groupLoadSeq || targetGroupId !== groupId.value) return
    const info = unwrap<GroupInfo | null>(result, null)
    if (!info) {
      loadError.value = '小组不存在或已被删除'
      memberState.value = 'unknown'
      return
    }
    group.value = info
    try {
      const memRes = await groupApi.getMembership(targetGroupId, true)
      if (requestId !== groupLoadSeq || targetGroupId !== groupId.value) return
      applyMembership(unwrap<GroupMembership | null>(memRes, null))
    } catch (error) {
      if (requestId !== groupLoadSeq || targetGroupId !== groupId.value) return
      membership.value = null
      memberState.value = 'unknown'
      logWarn('加载小组成员关系失败:', error)
      return
    }
    if (membership.value?.joinStatus === 'APPROVED') {
      await loadQuestions(true)
    } else {
      questions.value = []
      questionsHasNext.value = false
      questionNextCursor.value = null
    }
  } catch (error) {
    if (requestId !== groupLoadSeq || targetGroupId !== groupId.value) return
    loadError.value = errorText(error, '小组信息加载失败，请稍后重试')
    memberState.value = 'unknown'
    logWarn('加载小组信息失败:', error)
  } finally {
    if (requestId === groupLoadSeq) loading.value = false
  }
}

async function refreshGroupInfo() {
  const targetGroupId = groupId.value
  if (!targetGroupId) return
  try {
    const result = await groupApi.getGroup(targetGroupId, true)
    const info = unwrap<GroupInfo | null>(result, null)
    if (info && targetGroupId === groupId.value) {
      group.value = { ...(group.value || info), ...info }
    }
  } catch (error) {
    logWarn('刷新小组信息失败:', error)
  }
}

function mapQuestionItem(raw: any): GroupQuestionItem {
  return {
    groupQuestionId: String(raw?.groupQuestionId ?? ''),
    dto: {
      ...(raw?.dto || {}),
      questionId: String(raw?.dto?.questionId ?? ''),
    },
  }
}

function applyQuestionPage(page: GroupQuestionCursorPage | null, reset: boolean) {
  const records = Array.isArray(page?.records) ? page!.records.map(mapQuestionItem) : []
  questions.value = reset ? records : [...questions.value, ...records]
  questionNextCursor.value = page?.nextCursor == null ? null : String(page.nextCursor)
  questionsHasNext.value = Boolean(page?.hasNext)
}

async function loadQuestions(reset: boolean) {
  if (!isMember.value || questionsLoading.value) return
  const targetGroupId = groupId.value
  const requestId = ++questionLoadSeq
  questionsLoading.value = true
  try {
    const result = await groupApi.listQuestions(targetGroupId, {
      pageSize: 20,
      lastId: reset ? null : questionNextCursor.value,
    })
    if (requestId !== questionLoadSeq || targetGroupId !== groupId.value) return
    const page = unwrap<GroupQuestionCursorPage | null>(result, null)
    applyQuestionPage(page, reset)
  } catch (error) {
    if (requestId === questionLoadSeq) logWarn('加载小组题库失败:', error)
  } finally {
    if (requestId === questionLoadSeq) questionsLoading.value = false
  }
}

function mapSubmitRecord(raw: any): GroupSubmitRecord {
  return {
    groupSubmitRecordId: String(raw?.groupSubmitRecordId ?? ''),
    submitRecordId: String(raw?.submitRecordId ?? ''),
    questionId: String(raw?.questionId ?? ''),
    questionTitle: raw?.questionTitle || '',
    nickName: raw?.nickName || null,
    avatarUrl: raw?.avatarUrl || null,
    status: raw?.status || null,
    createTime: raw?.createTime,
  }
}

async function loadSubmissions(reset: boolean) {
  if (!isMember.value || submissionsLoading.value) return
  const targetGroupId = groupId.value
  const requestId = ++submissionLoadSeq
  submissionsLoading.value = true
  try {
    const result = await groupApi.listSubmitRecords(targetGroupId, {
      pageSize: 20,
      lastId: reset ? null : submissionsNextCursor.value,
    })
    if (requestId !== submissionLoadSeq || targetGroupId !== groupId.value) return
    const page = unwrap<GroupSubmitRecordPage | null>(result, null)
    const records = Array.isArray(page?.records) ? page!.records.map(mapSubmitRecord) : []
    submitRecords.value = reset ? records : [...submitRecords.value, ...records]
    submissionsNextCursor.value = page?.nextCursor == null ? null : String(page.nextCursor)
    submissionsHasNext.value = Boolean(page?.hasNext)
    submissionsLoaded.value = true
  } catch (error) {
    if (requestId === submissionLoadSeq) logWarn('加载小组提交记录失败:', error)
  } finally {
    if (requestId === submissionLoadSeq) submissionsLoading.value = false
  }
}

function mapMember(raw: any, fallbackRole: GroupMemberRole = 'MEMBER'): GroupMember {
  return {
    groupId: String(raw?.groupId ?? ''),
    groupMemberId: String(raw?.groupMemberId ?? ''),
    userId: String(raw?.userId ?? ''),
    avatarUrl: raw?.avatarUrl ?? null,
    nickName: raw?.nickName ?? null,
    role: (raw?.role as GroupMemberRole) || fallbackRole,
    joinTime: raw?.joinTime ?? null,
  }
}

async function loadMembers() {
  if (!isMember.value || membersLoading.value) return
  const targetGroupId = groupId.value
  const requestId = ++memberLoadSeq
  membersLoading.value = true
  try {
    if (canManage.value) {
      const [approvedRes, pendingRes, rejectedRes] = await Promise.all([
        groupApi.listMembers(targetGroupId, 1, true),
        groupApi.listMembers(targetGroupId, 0, true),
        groupApi.listMembers(targetGroupId, 2, true),
      ])
      if (requestId !== memberLoadSeq || targetGroupId !== groupId.value) return
      const approved = unwrap<GroupMember[]>(approvedRes, [])
      const pending = unwrap<GroupMember[]>(pendingRes, [])
      const rejected = unwrap<GroupMember[]>(rejectedRes, [])
      members.value = Array.isArray(approved) ? approved.map((m) => mapMember(m)) : []
      pendingMembers.value = Array.isArray(pending) ? pending.map((m) => mapMember(m)) : []
      rejectedMembers.value = Array.isArray(rejected) ? rejected.map((m) => mapMember(m)) : []
    } else {
      const approvedRes = await groupApi.listMembers(targetGroupId, 1, true)
      if (requestId !== memberLoadSeq || targetGroupId !== groupId.value) return
      const approved = unwrap<GroupMember[]>(approvedRes, [])
      members.value = Array.isArray(approved) ? approved.map((m) => mapMember(m)) : []
      pendingMembers.value = []
      rejectedMembers.value = []
    }
    membersLoaded.value = true
  } catch (error) {
    if (requestId === memberLoadSeq) {
      logWarn('加载小组成员失败:', error)
      ElMessage.error(errorText(error, '加载成员列表失败'))
    }
  } finally {
    if (requestId === memberLoadSeq) membersLoading.value = false
  }
}

function isSelf(member: GroupMember) {
  return member.userId === String(userStore.getUserId || '')
}

function canManageMember(member: GroupMember) {
  if (!canManage.value) return false
  if (member.role === 'ROOT') return false
  return true
}

function canKick(member: GroupMember) {
  if (!canManage.value || isSelf(member) || member.role === 'ROOT') return false
  if (isOwner.value) return true
  return isAdmin.value && member.role === 'MEMBER'
}

function openQuestion(item: GroupQuestionItem) {
  router.push({
    name: 'group-question',
    params: { groupId: groupId.value, groupQuestionId: item.groupQuestionId },
  })
}

function avatarText(name: string) {
  return (name || '小组').slice(0, 2)
}

function difficultyText(value?: number | null) {
  const map: Record<number, string> = { 1: '简单', 2: '中等', 3: '困难' }
  return map[Number(value)] || '未标注'
}

function difficultyTag(value?: number | null): TagType {
  const map: Record<number, TagType> = { 1: 'success', 2: 'warning', 3: 'danger' }
  return map[Number(value)] || 'info'
}

function roleTagType(value?: GroupMemberRole | null): TagType {
  if (value === 'ROOT') return 'warning'
  if (value === 'ADMIN') return 'success'
  return 'info'
}

function passRateText(item: GroupQuestionBrief) {
  const total = Number(item.totalSubmit || 0)
  if (!total) return '0.0'
  return ((Number(item.totalAc || 0) / total) * 100).toFixed(1)
}

function statusTagType(status?: string | null): TagType {
  if (status === 'AC') return 'success'
  if (!status || status === 'PENDING') return 'info'
  return 'danger'
}

function formatDate(value?: string) {
  if (!value) return '未知'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function handleJoin() {
  if (!group.value) return
  const targetGroupId = groupId.value
  const targetGroupType = group.value.groupType
  if (targetGroupType === 'INVITE' && !joinToken.value.trim()) {
    ElMessage.warning('该小组需要邀请码或邀请链接，请先填写')
    return
  }
  joining.value = true
  try {
    const result = await groupApi.joinGroup(targetGroupId, joinToken.value.trim() || undefined)
    if (targetGroupId !== groupId.value) return
    const next = unwrap<GroupMembership | null>(result, null)
    if (next?.joinStatus === 'PENDING') {
      membership.value = next
      applicationRejected.value = false
      memberState.value = 'pending'
      ElMessage.success('入组申请已提交，等待管理员审批')
    } else if (next?.joinStatus === 'APPROVED') {
      ElMessage.success('已加入小组')
      await loadGroup()
    } else if (targetGroupType === 'APPROVAL') {
      memberState.value = 'pending'
      ElMessage.success('入组申请已提交，等待管理员审批')
    } else {
      ElMessage.success('已加入小组')
      await loadGroup()
    }
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '加入小组失败'))
    }
  } finally {
    joining.value = false
  }
}

/** 撤销 APPROVAL 小组的待审批申请：后端允许 PENDING 记录调用退出接口。 */
async function cancelApplication() {
  const targetGroupId = groupId.value
  canceling.value = true
  try {
    await groupApi.leaveGroup(targetGroupId)
    if (targetGroupId === groupId.value) {
      await loadGroup()
      ElMessage.success('已撤销入组申请')
    }
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '撤销申请失败'))
    }
  } finally {
    canceling.value = false
  }
}

async function handleLeave() {
  if (!group.value) return
  if (isOwner.value) {
    await openLeaveDialog()
    return
  }
  try {
    await ElMessageBox.confirm(
      '退出后将无法查看该小组题库。如果你是最后一名成员，小组会被删除。',
      '退出小组',
      { type: 'warning', confirmButtonText: '退出', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  await doLeave()
}

async function openLeaveDialog() {
  const targetGroupId = groupId.value
  try {
    const res = await groupApi.listMembers(targetGroupId, 1, true)
    const list = unwrap<GroupMember[]>(res, [])
    leaveCandidates.value = (Array.isArray(list) ? list.map((m) => mapMember(m)) : [])
      .filter((member) => member.userId !== String(userStore.getUserId || ''))
    leaveHeirId.value = ''
    if (leaveCandidates.value.length === 0) {
      try {
        await ElMessageBox.confirm(
          '你是最后一名成员，退出后小组及其自建题目会被一并清理。确定退出吗？',
          '退出小组',
          { type: 'warning', confirmButtonText: '退出并清理', cancelButtonText: '取消' },
        )
      } catch {
        return
      }
      await doLeave()
      return
    }
    leaveDialogVisible.value = true
  } catch (error) {
    ElMessage.error(errorText(error, '加载成员列表失败'))
  }
}

async function confirmLeave() {
  await doLeave(leaveHeirId.value || undefined)
  leaveDialogVisible.value = false
}

async function doLeave(lastRoot?: string) {
  const targetGroupId = groupId.value
  leaving.value = true
  try {
    await groupApi.leaveGroup(targetGroupId, lastRoot)
    ElMessage.success('已退出小组')
    router.replace('/groups')
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '退出小组失败'))
    }
  } finally {
    leaving.value = false
  }
}

async function handleApprove(member: GroupMember, approved: boolean) {
  approvingId.value = member.groupMemberId
  try {
    await groupApi.approveMember(member.groupMemberId, approved)
    ElMessage.success(approved ? '已通过该申请' : '已拒绝该申请')
    await loadMembers()
    await refreshGroupInfo()
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '审批失败'))
    }
  } finally {
    approvingId.value = ''
  }
}

async function toggleRole(member: GroupMember) {
  const nextRole = member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN'
  roleUpdatingId.value = member.userId
  try {
    await groupApi.updateMemberRole(groupId.value, member.userId, nextRole)
    ElMessage.success(nextRole === 'ADMIN' ? '已设为管理员' : '已取消管理员')
    await loadMembers()
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '设置成员角色失败'))
    }
  } finally {
    roleUpdatingId.value = ''
  }
}

async function handleKick(member: GroupMember) {
  try {
    await ElMessageBox.confirm(
      `确定把「${member.nickName || `用户 ${member.userId}`}」移出小组吗？`,
      '移除成员',
      { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  kickingId.value = member.userId
  try {
    await groupApi.kickMember(groupId.value, member.userId)
    ElMessage.success('成员已移除')
    await loadMembers()
    await refreshGroupInfo()
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '移除成员失败'))
    }
  } finally {
    kickingId.value = ''
  }
}

async function openSubmission(row: GroupSubmitRecord) {
  if (!row.groupSubmitRecordId) return
  submissionDetail.value = null
  submissionVisible.value = true
  submissionLoading.value = true
  try {
    const result = await groupApi.getSubmitRecord(row.groupSubmitRecordId, true)
    const raw = unwrap<GroupSubmitRecordDetail | any>(result, null)
    if (!raw) {
      ElMessage.warning('没有找到提交详情')
      return
    }
    submissionDetail.value = {
      submitRecordId: String(raw.submitRecordId ?? row.submitRecordId ?? ''),
      questionId: String(raw.questionId ?? row.questionId ?? ''),
      questionTitle: raw.questionTitle ?? row.questionTitle ?? '',
      userId: raw.userId == null ? null : String(raw.userId),
      submitTime: raw.submitTime ?? raw.createTime ?? row.createTime ?? null,
      submitContent: raw.submitContent ?? null,
      submitStatus: raw.submitStatus ?? raw.status ?? row.status ?? null,
      timeUsed: raw.timeUsed ?? null,
      memoryUsed: raw.memoryUsed ?? null,
      judgeStatus: raw.judgeStatus ?? null,
      language: raw.language ?? null,
      submitScene: raw.submitScene ?? null,
      createTime: raw.createTime ?? null,
    }
  } catch (error) {
    submissionVisible.value = false
    ElMessage.error(errorText(error, '加载提交详情失败'))
    logWarn('加载小组提交详情失败:', error)
  } finally {
    submissionLoading.value = false
  }
}

function openEdit() {
  if (!group.value) return
  editForm.groupName = group.value.groupName
  editForm.groupDescription = group.value.groupDescription || ''
  editForm.groupType = group.value.groupType
  editVisible.value = true
}

async function submitEdit() {
  const groupName = editForm.groupName.trim()
  if (!groupName) {
    ElMessage.warning('请输入小组名称')
    return
  }
  editSaving.value = true
  try {
    await groupApi.updateGroup({
      groupId: Number(groupId.value),
      groupName,
      groupDescription: editForm.groupDescription.trim() || undefined,
      groupType: editForm.groupType,
    })
    // 后端更新响应是不完整的 Group（memberCount/createTime 为 null，userId 变成操作人），
    // 不能拿它覆盖本地对象，否则会把组长误判成自己。只合并本次修改的字段。
    if (group.value) {
      group.value = {
        ...group.value,
        groupName,
        groupDescription: editForm.groupDescription.trim(),
        groupType: editForm.groupType,
      }
    }
    editVisible.value = false
    ElMessage.success('小组信息已更新')
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '保存小组信息失败'))
    }
  } finally {
    editSaving.value = false
  }
}

function resetQuestionForm() {
  addForm.questionId = ''
  addForm.title = ''
  addForm.description = ''
  addForm.inputDesc = ''
  addForm.outputDesc = ''
  addForm.sampleInput = ''
  addForm.sampleOutput = ''
  addForm.hint = ''
  addForm.tags = ''
  addForm.timeLimit = 1000
  addForm.memoryLimit = 256
}

function openAddQuestion() {
  questionEditingId.value = null
  addMode.value = 'platform'
  resetQuestionForm()
  addVisible.value = true
}

async function openEditQuestion(item: GroupQuestionItem) {
  const targetGroupId = groupId.value
  try {
    const result = await groupApi.getQuestion(targetGroupId, item.groupQuestionId, true)
    if (targetGroupId !== groupId.value) return
    const detail = unwrap<GroupQuestionDetail | null>(result, null)
    if (!detail?.questionDto) {
      ElMessage.warning('题目不存在或无法读取')
      return
    }
    const q = detail.questionDto
    resetQuestionForm()
    addForm.title = q.title || ''
    addForm.description = q.description || ''
    addForm.inputDesc = q.inputDesc || ''
    addForm.outputDesc = q.outputDesc || ''
    addForm.sampleInput = q.sampleInput || ''
    addForm.sampleOutput = q.sampleOutput || ''
    addForm.hint = q.hint || ''
    addForm.tags = q.tags || ''
    addForm.timeLimit = Number(q.timeLimit || 1000)
    addForm.memoryLimit = Number(q.memoryLimit || 256)
    questionEditingId.value = item.groupQuestionId
    addVisible.value = true
  } catch (error) {
    ElMessage.error(errorText(error, '加载题目详情失败'))
  }
}

async function submitQuestion() {
  let payload: GroupQuestionPayload
  if (!questionEditingId.value && addMode.value === 'platform') {
    if (!/^\d+$/.test(addForm.questionId) || Number(addForm.questionId) <= 0) {
      ElMessage.warning('请先从题库选择一道题目')
      return
    }
    payload = { questionId: Number(addForm.questionId) }
  } else {
    if (!addForm.title.trim()) {
      ElMessage.warning('请输入题目标题')
      return
    }
    if (!addForm.description.trim()) {
      ElMessage.warning('请输入题目描述')
      return
    }
    if (Number(addForm.timeLimit) <= 0) {
      ElMessage.warning('时间限制必须为正整数')
      return
    }
    if (Number(addForm.memoryLimit) <= 0) {
      ElMessage.warning('内存限制必须为正整数')
      return
    }
    payload = {
      title: addForm.title.trim(),
      description: addForm.description.trim(),
      inputDesc: addForm.inputDesc.trim(),
      outputDesc: addForm.outputDesc.trim(),
      sampleInput: addForm.sampleInput,
      sampleOutput: addForm.sampleOutput,
      hint: addForm.hint.trim(),
      tags: addForm.tags.trim(),
      timeLimit: Number(addForm.timeLimit),
      memoryLimit: Number(addForm.memoryLimit),
    }
  }

  adding.value = true
  try {
    if (questionEditingId.value) {
      await groupApi.updateQuestion(groupId.value, questionEditingId.value, payload)
      ElMessage.success('题目已更新')
    } else {
      await groupApi.addQuestion(groupId.value, payload)
      ElMessage.success('题目已加入小组题库')
    }
    addVisible.value = false
    await loadQuestions(true)
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, questionEditingId.value ? '修改题目失败' : '添加题目失败'))
    }
  } finally {
    adding.value = false
  }
}

async function removeQuestion(item: GroupQuestionItem) {
  try {
    await ElMessageBox.confirm(
      `确定把「${item.dto.title || '该题目'}」移出小组题库吗？平台题目只会移除小组索引。`,
      '移除题目',
      { type: 'warning', confirmButtonText: '移除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await groupApi.deleteQuestion(groupId.value, item.groupQuestionId)
    questions.value = questions.value.filter(
      (question) => question.groupQuestionId !== item.groupQuestionId,
    )
    ElMessage.success('题目已移出小组题库')
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '移除题目失败'))
    }
  }
}

function openInvite() {
  inviteSearchSeq += 1
  inviteKeyword.value = ''
  inviteResults.value = []
  inviteTarget.value = null
  inviteContent.value = ''
  inviteLink.value = ''
  inviteSearching.value = false
  linkGenerating.value = false
  inviteVisible.value = true
}

async function generateInviteLink() {
  linkGenerating.value = true
  try {
    const result = await groupApi.createInvitationLink(groupId.value)
    const link = unwrap<string>(result, '')
    if (!link) {
      ElMessage.warning('生成邀请链接失败，请重试')
      return
    }
    inviteLink.value = link
    await nextTick()
    inviteLinkInput.value?.select?.()
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '生成邀请链接失败'))
    }
  } finally {
    linkGenerating.value = false
  }
}

async function copyInviteLink() {
  if (!inviteLink.value) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(inviteLink.value)
    } else {
      inviteLinkInput.value?.select?.()
      document.execCommand('copy')
    }
    ElMessage.success('邀请链接已复制')
  } catch {
    inviteLinkInput.value?.select?.()
    ElMessage.warning('复制失败，请手动复制链接')
  }
}

function openBroadcast() {
  broadcastText.value = ''
  broadcasting.value = false
  broadcastVisible.value = true
}

async function submitBroadcast() {
  const text = broadcastText.value.trim()
  if (!text) {
    ElMessage.warning('请输入广播内容')
    return
  }
  broadcasting.value = true
  try {
    await groupApi.sendBroadcast(groupId.value, text)
    broadcastVisible.value = false
    ElMessage.success('广播已发送')
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '发送广播失败'))
    }
  } finally {
    broadcasting.value = false
  }
}

async function searchInviteUsers() {
  const name = inviteKeyword.value.trim()
  if (!name) {
    ElMessage.warning('请输入昵称或用户名')
    return
  }
  const requestId = ++inviteSearchSeq
  // 新搜索必须清掉上一次选择，否则不改选直接发送会发给旧用户。
  inviteTarget.value = null
  inviteResults.value = []
  inviteSearching.value = true
  try {
    const result = await userApi.findUsers({ name }, true)
    if (requestId !== inviteSearchSeq) return
    inviteResults.value = unwrap<UserDto[]>(result, [])
    if (inviteResults.value.length === 0) ElMessage.info('没有找到匹配的用户')
  } catch (error) {
    if (requestId !== inviteSearchSeq) return
    // 后端搜索无结果时返回 4040101，而不是空数组。
    if ((error as { bizCode?: number } | null)?.bizCode === 4040101) {
      inviteResults.value = []
      ElMessage.info('没有找到匹配的用户')
    } else {
      ElMessage.error(errorText(error, '搜索用户失败'))
      logWarn('搜索邀请用户失败:', error)
    }
  } finally {
    if (requestId === inviteSearchSeq) inviteSearching.value = false
  }
}

async function sendInvite() {
  if (!inviteTarget.value) {
    ElMessage.warning('请先搜索并选择要邀请的用户')
    return
  }
  // 搜索接口返回的 userId 是字符串，发送邀请的 DTO 是 Long，这里显式转成数字。
  const toUserId = Number(inviteTarget.value.userId)
  if (!Number.isFinite(toUserId) || toUserId <= 0) {
    ElMessage.error('该用户 ID 无效，请重新搜索')
    return
  }
  const targetGroupId = groupId.value
  inviteSending.value = true
  try {
    await groupApi.sendInvitation(targetGroupId, {
      toUserId,
      content: inviteContent.value.trim() || undefined,
    })
    if (targetGroupId !== groupId.value) return
    ElMessage.success('邀请码已通过站内信发送')
    inviteVisible.value = false
  } catch (error) {
    if (isLocalFailure(error)) {
      ElMessage.error(errorText(error, '发送邀请失败'))
    }
  } finally {
    inviteSending.value = false
  }
}
</script>

<style scoped>
.group-detail-page {
  min-height: 100vh;
  min-height: 100dvh;
  background: var(--cw-bg-page);
}

.detail-shell {
  width: min(1080px, calc(100% - 48px));
  margin: 0 auto;
  padding: 18px 0 56px;
}

.back-line {
  margin-bottom: 10px;
}

.page-error {
  margin-bottom: 16px;
}

.panel {
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius-lg);
  background: var(--cw-bg-card);
  box-shadow: var(--cw-shadow-card);
}

.group-hero {
  padding: 24px;
}

.group-head {
  display: flex;
  align-items: flex-start;
  gap: 18px;
}

.group-avatar {
  width: 64px;
  height: 64px;
  border-radius: var(--cw-radius-lg);
  background: var(--cw-brand-soft);
  color: var(--cw-brand-dark);
  font-size: 22px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
}

.group-head-main {
  flex: 1 1 auto;
  min-width: 0;
}

.title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.title-row h1 {
  margin: 0;
  color: var(--cw-text-1);
  font-size: 26px;
  line-height: 1.25;
}

.group-desc {
  margin: 8px 0 0;
  color: var(--cw-text-2);
  font-size: 14px;
  line-height: 1.6;
}

.group-meta {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  color: var(--cw-text-3);
  font-size: 12px;
}

.group-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  flex: 0 0 auto;
}

.join-strip {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px dashed var(--cw-border);
}

.join-strip > p {
  margin: 0;
  color: var(--cw-text-2);
  font-size: 13px;
}

.join-token-row {
  margin-top: 10px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.join-token-input {
  width: 220px;
}

.join-token-hint {
  color: var(--cw-text-3);
  font-size: 12px;
}

.join-tip {
  margin-top: 8px !important;
  color: var(--cw-warning) !important;
  font-size: 12px !important;
}

.content-panel {
  margin-top: 18px;
  padding: 8px 24px 24px;
}

.question-toolbar {
  min-height: 42px;
  margin-bottom: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--cw-text-3);
  font-size: 13px;
}

.question-toolbar strong {
  color: var(--cw-text-1);
  font-size: 16px;
}

.question-list {
  display: flex;
  flex-direction: column;
}

.question-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 12px;
  border-top: 1px solid var(--cw-border);
  cursor: pointer;
  transition: background-color 160ms ease;
}

.question-row:hover {
  background: var(--cw-bg-page);
}

.question-main {
  flex: 1 1 auto;
  min-width: 0;
}

.question-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}

.question-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.question-title-row strong {
  overflow: hidden;
  color: var(--cw-text-1);
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.question-id {
  flex: 0 0 auto;
  color: var(--cw-text-faint);
  font-family: var(--cw-font-mono);
  font-size: 12px;
}

.question-meta {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  color: var(--cw-text-3);
  font-size: 12px;
}

.question-tags {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.load-more {
  padding: 16px 0 4px;
  display: flex;
  justify-content: center;
}

.record-table {
  border-radius: var(--cw-radius);
}

.record-table :deep(.clickable-row) {
  cursor: pointer;
}

.record-title {
  color: var(--cw-text-1);
  font-size: 13px;
}

.record-user {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--cw-text-2);
  font-size: 13px;
}

.members-body {
  min-height: 120px;
}

.member-section-title {
  margin: 14px 0 8px;
  color: var(--cw-text-2);
  font-size: 13px;
  font-weight: 600;
}

.member-section-title:first-child {
  margin-top: 0;
}

.member-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
  overflow: hidden;
}

.member-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: var(--cw-bg-card);
}

.member-row + .member-row {
  border-top: 1px solid var(--cw-border);
}

.member-row.pending {
  background: var(--cw-bg-page);
}

.member-row.muted {
  opacity: 0.7;
}

.member-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.member-main strong {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  color: var(--cw-text-1);
  font-size: 14px;
}

.member-main span {
  color: var(--cw-text-3);
  font-size: 12px;
}

.member-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  flex: 0 0 auto;
}

.about-table {
  margin-top: 6px;
}

.about-tip {
  margin: 16px 0 0;
  color: var(--cw-text-3);
  font-size: 12px;
  line-height: 1.6;
}

.locked-panel {
  margin-top: 18px;
  padding: 18px;
}

.type-radios {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.type-radios :deep(.el-radio) {
  height: auto;
  margin-right: 0;
  padding: 10px 12px;
}

.radio-label {
  display: block;
  color: var(--cw-text-1);
  font-weight: 600;
}

.type-radios small {
  display: block;
  margin-top: 2px;
  color: var(--cw-text-3);
  font-size: 12px;
  font-weight: 400;
}

.add-mode {
  margin-bottom: 14px;
}

.add-form {
  max-height: 62vh;
  overflow-y: auto;
  padding-right: 4px;
}

.mode-tip {
  margin-bottom: 12px;
}

.platform-form {
  padding-top: 2px;
}

.form-section {
  padding: 14px 16px 4px;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
  background: var(--cw-bg-page);
}

.form-section + .form-section {
  margin-top: 12px;
}

.form-section h4 {
  margin: 0 0 12px;
  color: var(--cw-text-1);
  font-size: 14px;
  font-weight: 600;
}

.form-section :deep(.el-form-item) {
  margin-bottom: 14px;
}

.field-hint {
  margin: 4px 0 0;
  color: var(--cw-text-faint);
  font-size: 12px;
  line-height: 1.5;
}

.mono-input :deep(textarea) {
  font-family: var(--cw-font-mono);
  font-size: 13px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.form-tip {
  margin: 0;
  color: var(--cw-text-3);
  font-size: 12px;
  line-height: 1.6;
}

.invite-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.invite-link-section {
  padding: 14px;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
  background: var(--cw-bg-page);
}

.invite-link-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.invite-link-head strong {
  color: var(--cw-text-1);
  font-size: 14px;
}

.invite-link-head p {
  margin: 4px 0 0;
  color: var(--cw-text-3);
  font-size: 12px;
  line-height: 1.5;
}

.invite-link-row {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.invite-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 4px 0;
  color: var(--cw-text-faint);
  font-size: 12px;
}

.invite-divider::before,
.invite-divider::after {
  content: '';
  flex: 1 1 auto;
  height: 1px;
  background: var(--cw-border);
}

.invite-search {
  display: flex;
  gap: 8px;
}

.invite-results {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
}

.invite-user {
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-bottom: 1px solid var(--cw-border);
  background: var(--cw-bg-card);
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
}

.invite-user:last-child {
  border-bottom: 0;
}

.invite-user:hover,
.invite-user.active {
  background: var(--cw-brand-soft);
}

.invite-user-copy {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.invite-user-copy strong {
  overflow: hidden;
  color: var(--cw-text-1);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.invite-user-copy small {
  overflow: hidden;
  color: var(--cw-text-3);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.invite-check {
  color: var(--cw-brand-dark);
}

.invite-form {
  margin-top: 4px;
}

.submission-detail {
  min-height: 160px;
}

.submission-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  color: var(--cw-text-3);
  font-size: 12px;
}

.submission-meta strong {
  color: var(--cw-text-1);
  font-size: 15px;
}

.submission-code {
  margin: 0;
  max-height: 52vh;
  overflow: auto;
  padding: 14px;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
  background: var(--cw-bg-page);
  color: var(--cw-text-1);
  font-family: var(--cw-font-mono);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre;
}

.leave-tip {
  margin: 0 0 12px;
  color: var(--cw-text-2);
  font-size: 13px;
  line-height: 1.6;
}

.leave-select {
  width: 100%;
  margin-bottom: 10px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 1024px) {
  .detail-shell {
    width: calc(100% - 32px);
  }

  .content-panel {
    padding: 6px 16px 20px;
  }
}

@media (max-width: 768px) {
  .detail-shell {
    padding: 12px 0 40px;
  }

  .group-hero {
    padding: 18px 16px;
  }

  .group-head {
    flex-wrap: wrap;
  }

  .group-avatar {
    width: 52px;
    height: 52px;
    font-size: 18px;
  }

  .title-row h1 {
    font-size: 21px;
  }

  .group-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .join-token-row {
    align-items: stretch;
    flex-direction: column;
  }

  .join-token-input {
    width: 100%;
  }

  .member-row {
    flex-wrap: wrap;
  }

  .member-actions {
    width: 100%;
    justify-content: flex-start;
  }

  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .add-form {
    max-height: 48vh;
  }

  .invite-link-row {
    align-items: stretch;
    flex-direction: column;
  }

  .record-table :deep(.el-table__body-wrapper) {
    overflow-x: auto;
  }
}
</style>
