<template>
  <div class="auth-page cw-studio">
    <header class="brand-bar">
      <RouterLink to="/"><BrandLogo :size="26" /></RouterLink>
      <RouterLink class="text-action" to="/">返回首页</RouterLink>
    </header>
    <main class="auth-shell">
      <section class="login-column" aria-labelledby="login-title">
        <div class="login-panel">
          <img src="@/assets/codewise-keycaps.webp" width="204" height="87" alt="" />
          <h1 id="login-title">登录 CodeWise</h1>
          <el-radio-group v-model="loginMode" class="mode-switch" size="small">
            <el-radio-button value="password">密码登录</el-radio-button>
            <el-radio-button value="code">验证码登录</el-radio-button>
          </el-radio-group>

          <el-form
            v-if="loginMode === 'password'"
            ref="loginFormRef"
            :model="loginForm"
            :rules="rules"
            label-position="top"
            size="large"
            class="login-form"
            @submit.prevent="handleLogin"
          >
            <el-form-item label="用户名或邮箱" prop="username">
              <el-input
                v-model.trim="loginForm.username"
                maxlength="254"
                :prefix-icon="User"
                autocomplete="username"
                placeholder="请输入用户名或邮箱"
                clearable
              />
            </el-form-item>
            <el-form-item label="密码" prop="password">
              <el-input
                v-model="loginForm.password"
                :prefix-icon="Lock"
                type="password"
                autocomplete="current-password"
                placeholder="请输入密码"
                show-password
              />
            </el-form-item>

            <div class="form-options">
              <el-checkbox v-model="loginForm.remember">记住账号</el-checkbox>
              <button type="button" class="text-action" @click="router.push('/forgot-password')">找回密码</button>
            </div>
            <el-button
              type="primary"
              native-type="submit"
              class="login-button"
              :loading="loading"
            >登录</el-button>
            <p class="register-row">
              还没有账号？
              <button type="button" class="text-action strong" @click="router.push('/register')">免费注册</button>
            </p>
          </el-form>

          <el-form
            v-else
            ref="codeFormRef"
            :model="codeForm"
            :rules="codeRules"
            label-position="top"
            size="large"
            class="login-form"
            @submit.prevent="handleCodeLogin"
          >
            <el-form-item label="邮箱" prop="email">
              <el-input
                v-model.trim="codeForm.email"
                maxlength="254"
                :prefix-icon="Message"
                autocomplete="email"
                placeholder="请输入已注册的邮箱"
                clearable
              />
            </el-form-item>
            <el-form-item label="验证码" prop="code">
              <div class="code-row">
                <el-input
                  v-model.trim="codeForm.code"
                  :prefix-icon="Key"
                  autocomplete="one-time-code"
                  placeholder="6 位验证码"
                  maxlength="6"
                />
                <el-button
                  class="code-button"
                  :disabled="countdown > 0 || sendingCode"
                  :loading="sendingCode"
                  @click="sendLoginCode"
                >
                  {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
                </el-button>
              </div>
            </el-form-item>

            <el-button
              type="primary"
              native-type="submit"
              class="login-button"
              :loading="loading"
            >登录</el-button>
            <p class="register-row">
              还没有账号？
              <button type="button" class="text-action strong" @click="router.push('/register')">免费注册</button>
            </p>
          </el-form>
          <p class="privacy-note">
            登录即表示你同意
            <button type="button" class="text-action" @click="openLegalDoc('usage')">《使用规范》</button>
            与
            <button type="button" class="text-action" @click="openLegalDoc('privacy')">《隐私说明》</button>
          </p>
        </div>
      </section>
    </main>

    <!-- 平台声明弹窗：与 /legal/:doc 同源正文 -->
    <LegalDocDialog v-model="legalDialogVisible" :doc="legalDialogDoc" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Key, Lock, Message, User } from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import userApi from '@/api/userApi'
import LegalDocDialog from '@/components/legal/LegalDocDialog.vue'
import { useUserStore } from '@/stores/User'
import type { LegalDocKey } from '@/utils/legalDocs'
import type UserDto from '@/types/UserDto'
import { logWarn } from '@/utils/logger'

const REMEMBERED_ACCOUNT_KEY = 'codewise_remembered_account'
const CODE_COUNTDOWN_SECONDS = 60

// 平台声明弹窗：登录页只提供入口，正文统一由 LegalDocDialog 渲染。
const legalDialogVisible = ref(false)
const legalDialogDoc = ref<LegalDocKey>('usage')

function openLegalDoc(doc: LegalDocKey) {
  legalDialogDoc.value = doc
  legalDialogVisible.value = true
}

const loginFormRef = ref<FormInstance>()
const codeFormRef = ref<FormInstance>()
const loading = ref(false)
const sendingCode = ref(false)
const countdown = ref(0)
const loginMode = ref<'password' | 'code'>('password')
const router = useRouter()
const userStore = useUserStore()
const loginForm = reactive({ username: '', password: '', remember: false })
const codeForm = reactive({ email: '', code: '' })
let countdownTimer: number | undefined

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名或邮箱', trigger: 'blur' },
    { min: 3, message: '账号至少需要 3 个字符', trigger: 'blur' },
    { max: 254, message: '账号最多 254 个字符', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少需要 6 个字符', trigger: 'blur' },
  ],
}

const codeRules: FormRules = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
    { max: 254, message: '邮箱最多 254 个字符', trigger: 'blur' },
  ],
  code: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: '验证码为 6 位数字', trigger: 'blur' },
  ],
}

onMounted(() => {
  const remembered = localStorage.getItem(REMEMBERED_ACCOUNT_KEY)
  if (!remembered) return
  loginForm.username = remembered
  loginForm.remember = true
  // 记住的账号是邮箱时，切到验证码登录可直接复用。
  if (remembered.includes('@')) codeForm.email = remembered
})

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

async function sendLoginCode() {
  if (sendingCode.value || countdown.value > 0) return
  // 只校验邮箱字段，避免未填验证码就报错。
  const valid = await codeFormRef.value?.validateField('email').then(() => true).catch(() => false)
  if (!valid) return

  sendingCode.value = true
  try {
    await userApi.getEmailCode(codeForm.email)
    ElMessage.success('验证码已发送，请查收邮件')
    startCountdown()
  } catch (error) {
    logWarn('发送验证码失败:', error)
  } finally {
    sendingCode.value = false
  }
}

/** 登录成功后的共用收尾：落库身份并跳转。 */
async function applyLoginResult(payload: any, rememberAccount?: string) {
  const user = payload?.user
  if (!payload?.token || !user) throw new Error('登录响应缺少用户信息')

  const userDto: UserDto = { ...user, userId: String(user.userId) }
  userStore.setLoginData({ token: String(payload.token), userDto })
  if (rememberAccount) localStorage.setItem(REMEMBERED_ACCOUNT_KEY, rememberAccount)
  else localStorage.removeItem(REMEMBERED_ACCOUNT_KEY)

  ElMessage.success('登录成功')
  const redirect = router.currentRoute.value.query.redirect
  await router.replace(typeof redirect === 'string' && redirect ? redirect : '/home')
}

async function handleCodeLogin() {
  if (!codeFormRef.value || loading.value) return
  const valid = await codeFormRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const response: any = await userApi.emailLoginForCode(codeForm.email, codeForm.code)
    await applyLoginResult(response?.data ?? response, codeForm.email)
  } catch (error) {
    logWarn('验证码登录失败:', error)
  } finally {
    loading.value = false
  }
}

async function handleLogin() {
  if (!loginFormRef.value || loading.value) return
  const valid = await loginFormRef.value.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const response: any = await userApi.login(loginForm.username, loginForm.password)
    await applyLoginResult(
      response?.data ?? response,
      loginForm.remember ? loginForm.username : undefined,
    )
  } catch (error) {
    logWarn('登录失败:', error)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-page { background: white; min-height: 100vh; min-height: 100dvh; }
.brand-bar, .form-options { display: flex; align-items: center; justify-content: space-between; }
.brand-bar { max-width: 1080px; margin: auto; padding: 0 24px; height: 60px; }
.brand-bar a { display: inline-flex; text-decoration: none; }
.auth-shell { padding: clamp(12px, 5vh, 64px) 22px 32px; }
.login-column { max-width: 378px; margin: auto; text-align: center; }
h1 { margin: 8px 0 28px; font-size: clamp(30px,5vw,38px); line-height: 1.2; letter-spacing: -.045em; }
.mode-switch { display: flex; border-radius: 13px; padding: 4px; background: var(--cw-bg-subtle); margin-bottom: 25px; }
.mode-switch :deep(.el-radio-button) { flex: 1; }
.mode-switch :deep(.el-radio-button .el-radio-button__inner) {
  width: 100%; padding: 10px 4px; border: none; border-radius: 10px; font-size: 14px;
  color: var(--cw-text-2); background: transparent; box-shadow: none;
}
.mode-switch :deep(.el-radio-button.is-active .el-radio-button__inner) {
  background: white; color: var(--cw-text-1); box-shadow: 0 1px 5px #0002; font-weight: 600;
}
.login-form :deep(.el-input__wrapper) { border-radius: 12px; min-height: 48px; padding: 0 15px; }
.login-form :deep(.el-form-item__label) { color: var(--cw-text-1); font-weight: 500; }
.login-form :deep(.el-form-item__label::before) { display: none; }
.code-row { display: flex; gap: 10px; width: 100%; }
.code-row .el-input { min-width: 0; }
.code-button { height: 48px; border-radius: 12px; }
.form-options { margin: -10px 0 14px; }
.text-action { border: 0; padding: 0; color: var(--cw-brand); background: none; font: inherit; font-size: 14px; cursor: pointer; }
.text-action:hover { text-decoration: underline; }
.login-button { height: 48px; width: 100%; border-radius: 24px; font-size: 16px; }
.register-row { margin: 20px 0 0; font-size: 14px; }
.privacy-note { margin: 32px 0 0; color: var(--cw-text-3); font-size: 12px; line-height: 1.8; }
.privacy-note button { font-size: inherit; }
</style>
