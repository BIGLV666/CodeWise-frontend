<template>
  <div class="auth-page cw-studio account-screen">
    <header class="brand-bar">
      <RouterLink to="/"><BrandLogo :size="26" /></RouterLink>
      <RouterLink to="/login">返回登录</RouterLink>
    </header>
    <main class="auth-shell">
      <section class="panel">

        <div class="panel-heading">
          <h1>找回密码</h1>
          <p>通过注册邮箱验证身份后设置新密码。</p>
        </div>

        <el-steps :active="step" align-center finish-status="success" class="steps">
          <el-step title="验证邮箱" />
          <el-step title="设置新密码" />
        </el-steps>

        <el-form
          v-if="step === 0"
          ref="emailFormRef"
          :model="form"
          :rules="emailRules"
          label-position="top"
          size="large"
          class="auth-form"
          @submit.prevent="sendCode"
        >
          <el-form-item label="注册邮箱" prop="email">
            <el-input
              v-model.trim="form.email"
              maxlength="254"
              :prefix-icon="Message"
              autocomplete="email"
              placeholder="请输入注册时使用的邮箱"
              clearable
            />
          </el-form-item>

          <el-button
            type="primary"
            native-type="submit"
            class="primary-button"
            :loading="sending"
          >发送验证码</el-button>
        </el-form>

        <el-form
          v-else
          ref="resetFormRef"
          :model="form"
          :rules="resetRules"
          label-position="top"
          size="large"
          class="auth-form"
          @submit.prevent="resetPassword"
        >
          <el-form-item label="验证码" prop="code">
            <div class="code-row">
              <el-input
                v-model.trim="form.code"
                :prefix-icon="Key"
                autocomplete="one-time-code"
                placeholder="6 位验证码"
                maxlength="6"
              />
              <el-button
                class="code-button"
                :disabled="countdown > 0 || sending"
                :loading="sending"
                @click="sendCode"
              >
                {{ countdown > 0 ? `${countdown}s` : '重新发送' }}
              </el-button>
            </div>
          </el-form-item>

          <el-form-item label="新密码" prop="password">
            <el-input
              v-model="form.password"
              :prefix-icon="Lock"
              type="password"
              autocomplete="new-password"
              placeholder="至少 6 位"
              show-password
            />
          </el-form-item>

          <el-form-item label="确认新密码" prop="confirmPassword">
            <el-input
              v-model="form.confirmPassword"
              :prefix-icon="Lock"
              type="password"
              autocomplete="new-password"
              placeholder="再次输入新密码"
              show-password
            />
          </el-form-item>

          <el-button
            type="primary"
            native-type="submit"
            class="primary-button"
            :loading="submitting"
          >重置密码</el-button>

          <button type="button" class="text-action back-action" @click="backToEmail">
            换个邮箱
          </button>
        </el-form>

        <p class="footer-row">
          想起密码了？
          <button type="button" class="text-action strong" @click="router.replace('/login')">返回登录</button>
        </p>

        <!-- 平台声明入口：忘记密码同样需要告知信息如何使用 -->
        <p class="legal-row">
          <button type="button" class="text-action" @click="openLegalDoc('usage')">《使用规范》</button>
          <span class="legal-sep">·</span>
          <button type="button" class="text-action" @click="openLegalDoc('privacy')">《隐私说明》</button>
        </p>
      </section>
    </main>

    <LegalDocDialog v-model="legalDialogVisible" :doc="legalDialogDoc" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Key, Lock, Message } from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import userApi from '@/api/userApi'
import LegalDocDialog from '@/components/legal/LegalDocDialog.vue'
import type { LegalDocKey } from '@/utils/legalDocs'
import { logWarn } from '@/utils/logger'

const CODE_COUNTDOWN_SECONDS = 60

// 平台声明弹窗
const legalDialogVisible = ref(false)
const legalDialogDoc = ref<LegalDocKey>('usage')

function openLegalDoc(doc: LegalDocKey) {
  legalDialogDoc.value = doc
  legalDialogVisible.value = true
}

const router = useRouter()
const emailFormRef = ref<FormInstance>()
const resetFormRef = ref<FormInstance>()
const step = ref(0)
const sending = ref(false)
const submitting = ref(false)
const countdown = ref(0)
const form = reactive({ email: '', code: '', password: '', confirmPassword: '' })
let countdownTimer: number | undefined

const emailRules: FormRules = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
    { max: 254, message: '邮箱最多 254 个字符', trigger: 'blur' },
  ],
}

const resetRules: FormRules = {
  code: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: '验证码为 6 位数字', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码至少需要 6 个字符', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.password) callback(new Error('两次输入的密码不一致'))
        else callback()
      },
      trigger: 'blur',
    },
  ],
}

onBeforeUnmount(() => {
  if (countdownTimer) window.clearInterval(countdownTimer)
})

function startCountdown() {
  countdown.value = CODE_COUNTDOWN_SECONDS
  if (countdownTimer) window.clearInterval(countdownTimer)
  countdownTimer = window.setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0 && countdownTimer) {
      window.clearInterval(countdownTimer)
      countdownTimer = undefined
    }
  }, 1000)
}

async function sendCode() {
  if (sending.value || countdown.value > 0) return
  const targetRef = step.value === 0 ? emailFormRef.value : resetFormRef.value
  // 第二步重发时表单里没有 email 字段，直接沿用已确认的邮箱。
  if (step.value === 0) {
    const valid = await targetRef?.validateField('email').then(() => true).catch(() => false)
    if (!valid) return
  }

  sending.value = true
  try {
    await userApi.updataPasswordForEmail(form.email)
    ElMessage.success('验证码已发送，请查收邮件')
    startCountdown()
    step.value = 1
  } catch (error) {
    logWarn('发送验证码失败:', error)
  } finally {
    sending.value = false
  }
}

async function resetPassword() {
  if (!resetFormRef.value || submitting.value) return
  const valid = await resetFormRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    await userApi.updatefromcode(form.email, form.code, form.password)
    ElMessage.success('密码已重置，请使用新密码登录')
    await router.replace('/login')
  } catch (error) {
    logWarn('重置密码失败:', error)
  } finally {
    submitting.value = false
  }
}

function backToEmail() {
  step.value = 0
  form.code = ''
  form.password = ''
  form.confirmPassword = ''
}
</script>

<style scoped>
.panel-heading p, .footer-row, .legal-row { color: var(--cw-text-3); text-align: center; }
.panel-heading p { margin: -12px 0 26px; }
.steps { margin: 24px 0; }
.steps :deep(.el-step__title) { font-size: 14px; }
.code-row { display: flex; gap: 10px; width: 100%; }
.code-row .el-input { flex: 1; min-width: 0; }
.text-action { padding: 0; border: none; background: none; color: var(--cw-brand); font: inherit; cursor: pointer; }
.text-action:hover { text-decoration: underline; }
.back-action { display: block; margin: 18px auto; }
.footer-row { margin-top: 28px; }
.legal-row, .legal-row button { font-size: 12px; color: var(--cw-text-3); }
.legal-sep { margin: 0 5px; }
</style>
