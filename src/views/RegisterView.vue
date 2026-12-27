<template>
	<div class="register-container cw-studio account-screen">
    <header class="brand-bar">
      <RouterLink to="/"><BrandLogo :size="26" /></RouterLink>
      <RouterLink to="/login">返回登录</RouterLink>
    </header>
    <main class="auth-shell">
      <section class="panel">
        <h1>创建 CodeWise 账号</h1>
        <el-form ref="registerFormRef" :model="registerForm" :rules="registerRules" label-position="top" size="large"
				class="register-form">
				<!-- 用户名 -->
				<el-form-item label="用户名" prop="username">
					<el-input v-model="registerForm.username" placeholder="请设置用户名（4-16位字母或数字）" :prefix-icon="User"
						clearable />
				</el-form-item>

				<!-- 邮箱 -->
				<el-form-item label="邮箱" prop="email">
					<el-input v-model="registerForm.email" maxlength="254" placeholder="请输入邮箱地址" :prefix-icon="Message" clearable />
				</el-form-item>

				<!-- 密码 -->
				<el-form-item label="密码" prop="password">
					<el-input v-model="registerForm.password" type="password" placeholder="请设置密码（6-20位）"
						:prefix-icon="Lock" show-password clearable />
					<!-- 密码强度指示器 -->
					<div class="password-strength" v-if="registerForm.password">
						<el-progress :percentage="passwordStrength.score" :color="passwordStrength.color"
							:stroke-width="6" :show-text="false" />
						<span class="strength-text" :style="{ color: passwordStrength.color }">
							{{ passwordStrength.text }}
						</span>
					</div>
				</el-form-item>

				<!-- 确认密码 -->
				<el-form-item label="确认密码" prop="confirmPassword">
					<el-input v-model="registerForm.confirmPassword" type="password" placeholder="请再次输入密码"
						:prefix-icon="Lock" show-password clearable />
				</el-form-item>

				<!-- 验证码 -->
				<el-form-item label="验证码" prop="captcha">
					<div class="captcha-wrapper">
						<el-input v-model="registerForm.captcha" placeholder="请输入验证码" :prefix-icon="Key" clearable
							style="flex: 1;" />
						<el-button type="primary" :disabled="isCaptchaDisabled" @click="sendCaptcha"
							class="captcha-btn">
							{{ captchaButtonText }}
						</el-button>
					</div>
				</el-form-item>

				<!-- 使用规范与隐私说明：勾选前可点开阅读，弹窗与 /legal/* 同源 -->
				<el-form-item prop="agree">
					<div class="agree-row">
						<el-checkbox v-model="registerForm.agree">我已阅读并同意</el-checkbox>
						<el-link type="primary" :underline="'hover'" @click.prevent="openLegalDoc('usage')">《使用规范》</el-link>
						<span class="agree-joiner">与</span>
						<el-link type="primary" :underline="'hover'" @click.prevent="openLegalDoc('privacy')">《隐私说明》</el-link>
					</div>
				</el-form-item>

				<!-- 注册按钮 -->
				<el-form-item>
					<el-button type="primary" size="large" :loading="loading" @click="handleRegister"
						class="register-btn">
						注册
					</el-button>
				</el-form-item>

				<!-- 跳转登录 -->

				<div class="register-footer">
					<span>已有账号？<el-link type="primary" @click="goToLogin">立即登录</el-link></span>
					<el-link type="primary" @click="showResetDialog">忘记密码</el-link>
				</div>

			</el-form>
		  </section>
    </main>

		<!-- 平台声明弹窗：注册页与登录/忘记密码/个人主页共用同一份正文 -->
		<LegalDocDialog v-model="legalDialogVisible" :doc="legalDialogDoc" />
		

		<!-- 忘记密码对话框 -->
		<el-dialog v-model="resetDialogVisible" title="找回密码" width="min(460px, 92vw)" :before-close="handleResetDialogClose">
			<el-form ref="resetFormRef" :model="resetForm" :rules="resetRules" label-position="top" size="large">
				<el-form-item label="邮箱" prop="email">
					<el-input v-model="resetForm.email" maxlength="254" placeholder="请输入注册时使用的邮箱" :prefix-icon="Message" clearable />
				</el-form-item>
				<el-form-item label="验证码" prop="captcha">
					<div class="captcha-wrapper">
						<el-input v-model="resetForm.captcha" placeholder="请输入验证码" :prefix-icon="Key" clearable style="flex: 1;" />
						<el-button type="primary" :disabled="isResetCaptchaDisabled" @click="sendResetCaptcha" class="captcha-btn">
							{{ resetCaptchaButtonText }}
						</el-button>
					</div>
				</el-form-item>
				<el-form-item label="新密码" prop="password">
					<el-input v-model="resetForm.password" type="password" placeholder="请设置新密码（6-20位）" :prefix-icon="Lock" show-password clearable />
				</el-form-item>
				<el-form-item label="确认密码" prop="confirmPassword">
					<el-input v-model="resetForm.confirmPassword" type="password" placeholder="请再次输入新密码" :prefix-icon="Lock" show-password clearable />
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button @click="handleResetDialogClose">取消</el-button>
				<el-button type="primary" :loading="resetLoading" @click="handleResetPassword">确认修改</el-button>
			</template>
		</el-dialog>
	</div>

</template>

<script setup lang="ts">
import { ref, reactive, computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Message, Lock, Key } from '@element-plus/icons-vue'
import type { FormInstance, FormRules } from 'element-plus'
import userApi from '@/api/userApi'
import LegalDocDialog from '@/components/legal/LegalDocDialog.vue'
import type { LegalDocKey } from '@/utils/legalDocs'
// ====== 路由 ======
const router = useRouter()

// ====== 平台声明（使用规范 / 隐私说明）======
const legalDialogVisible = ref(false)
const legalDialogDoc = ref<LegalDocKey>('usage')

const openLegalDoc = (doc: LegalDocKey) => {
	legalDialogDoc.value = doc
	legalDialogVisible.value = true
}

// ====== 表单引用 ======
const registerFormRef = ref<FormInstance>()

// ====== 表单数据 ======
const registerForm = reactive({
	username: '',
	email: '',
	phone: '',
	password: '',
	confirmPassword: '',
	captcha: '',
	agree: false
})

// ====== 加载状态 ======
const loading = ref(false)


// ====== 密码强度计算 ======
const passwordStrength = computed(() => {
	const pwd = registerForm.password
	let score = 0
	let text = '弱'
	let color = '#f56c6c'

	if (pwd.length >= 6) {
		score += 20
		if (pwd.length >= 10) score += 20
	}
	if (/[a-z]/.test(pwd)) score += 20
	if (/[A-Z]/.test(pwd)) score += 20
	if (/[0-9]/.test(pwd)) score += 20
	if (/[^a-zA-Z0-9]/.test(pwd)) score += 20

	if (score >= 80) { text = '强'; color = '#67c23a' }
	else if (score >= 50) { text = '中'; color = '#e6a23c' }
	else if (score > 0) { text = '弱'; color = '#f56c6c' }

	return { score, text, color }
})

// ====== 表单验证规则 ======
const validateConfirmPassword = (rule: any, value: string, callback: any) => {
	if (value !== registerForm.password) {
		callback(new Error('两次输入的密码不一致'))
	} else {
		callback()
	}
}

const validateAgree = (rule: any, value: any, callback: any) => {
	if (!registerForm.agree) {
		callback(new Error('请先阅读并同意《使用规范》与《隐私说明》'))
	} else {
		callback()
	}
}

const registerRules: FormRules = {
	username: [
		{ required: true, message: '请输入用户名', trigger: 'blur' },
		{ min: 4, max: 16, message: '用户名长度为 4-16 位', trigger: 'blur' },
		{ pattern: /^[a-zA-Z0-9_]+$/, message: '用户名只能包含字母、数字和下划线', trigger: 'blur' }
	],
	email: [
		{ required: true, message: '请输入邮箱地址', trigger: 'blur' },
		{ type: 'email', message: '请输入正确的邮箱格式', trigger: 'blur' },
		{ max: 254, message: '邮箱最多 254 个字符', trigger: 'blur' }
	],
	password: [
		{ required: true, message: '请输入密码', trigger: 'blur' },
		{ min: 6, max: 20, message: '密码长度为 6-20 位', trigger: 'blur' }
	],
	confirmPassword: [
		{ required: true, message: '请再次输入密码', trigger: 'blur' },
		{ validator: validateConfirmPassword, trigger: 'blur' }
	],
	captcha: [
		{ required: true, message: '请输入验证码', trigger: 'blur' },
	],
	agree: [
		{ validator: validateAgree, trigger: 'change' }
	]
}
// ====== 验证码 ======
const isCaptchaDisabled = ref(false)
const captchaButtonText = ref('获取验证码')
const countdownSeconds = ref(60)
let countdownTimer: ReturnType<typeof setInterval> | null = null
/// ====== 发送验证码 ======
const sendCaptcha = async () => {
	const valid = await registerFormRef.value?.validateField('email').then(() => true).catch(() => false)
	if (!valid) return
	if (!registerForm.email) {
		ElMessage.warning('请先输入邮箱地址')
		return
	}
	if (!/^[\w-]+(\.[\w-]+)*@[\w-]+(\.[\w-]+)+$/.test(registerForm.email)) {
		ElMessage.warning('请输入正确的邮箱地址')
		return
	}



	try {
		// ✅ 发送验证码请求
		const response: any = await userApi.emailRegister(registerForm.email, registerForm.password, registerForm.username)


		if (response.code === 200) {
			// 成功：开始倒计时
			// ✅ 禁用按钮，开始倒计时
			isCaptchaDisabled.value = true
			countdownSeconds.value = 60
			captchaButtonText.value = `${countdownSeconds.value}s`

			ElMessage.success('验证码已发送到您的邮箱')

			countdownTimer = setInterval(() => {
				// ✅ 每秒减 1
				countdownSeconds.value--

				if (countdownSeconds.value <= 0) {
					// ✅ 倒计时结束
					if (countdownTimer) {
						clearInterval(countdownTimer)
						countdownTimer = null
					}
					isCaptchaDisabled.value = false
					captchaButtonText.value = '获取验证码'
				} else {
					// ✅ 更新按钮文字
					captchaButtonText.value = `${countdownSeconds.value}s`
				}

			}, 1000)
		}
	} catch (error) {

		// 不启动倒计时
	}
}


// ====== 忘记密码相关 ======
const resetDialogVisible = ref(false)
const resetFormRef = ref<FormInstance>()
const resetLoading = ref(false)

const resetForm = reactive({
	email: '',
	captcha: '',
	password: '',
	confirmPassword: ''
})

const validateResetConfirmPassword = (rule: any, value: string, callback: any) => {
	if (value !== resetForm.password) {
		callback(new Error('两次输入的密码不一致'))
	} else {
		callback()
	}
}

const resetRules: FormRules = {
	email: [
		{ required: true, message: '请输入邮箱地址', trigger: 'blur' },
		{ type: 'email', message: '请输入正确的邮箱格式', trigger: 'blur' },
		{ max: 254, message: '邮箱最多 254 个字符', trigger: 'blur' }
	],
	captcha: [
		{ required: true, message: '请输入验证码', trigger: 'blur' },
	],
	password: [
		{ required: true, message: '请输入新密码', trigger: 'blur' },
		{ min: 6, max: 20, message: '密码长度为 6-20 位', trigger: 'blur' }
	],
	confirmPassword: [
		{ required: true, message: '请再次输入新密码', trigger: 'blur' },
		{ validator: validateResetConfirmPassword, trigger: 'blur' }
	]
}


onBeforeUnmount(() => {
	if (countdownTimer) {
		clearInterval(countdownTimer)
		countdownTimer = null
	}
	if (resetCountdownTimer) {
		clearInterval(resetCountdownTimer)
		resetCountdownTimer = null
	}
})





const isResetCaptchaDisabled = ref(false)
const resetCaptchaButtonText = ref('获取验证码')
const resetCountdownSeconds = ref(60)
let resetCountdownTimer: ReturnType<typeof setInterval> | null = null

const showResetDialog = () => {
	resetDialogVisible.value = true
}

const handleResetDialogClose = () => {
	resetFormRef.value?.resetFields()
	resetDialogVisible.value = false
}



onBeforeUnmount(() => {
	if (countdownTimer) {
		clearInterval(countdownTimer)
		countdownTimer = null
	}
	if (resetCountdownTimer) {
		clearInterval(resetCountdownTimer)
		resetCountdownTimer = null
	}
})

// ====== 注册提交 ======
const handleRegister = async () => {
	if (!registerFormRef.value) return

	await registerFormRef.value.validate(async (valid) => {
		if (!valid) return

		loading.value = true
		try {
			const res: any = await userApi.register(registerForm.email, registerForm.captcha)
			if (res.code === 200) {
				ElMessage.success('注册成功，请登录')
				await router.replace('/login')
			}

		} catch (error) {
		} finally {
			loading.value = false
		}
	})
}

onBeforeUnmount(() => {
	if (countdownTimer) {
		clearInterval(countdownTimer)
		countdownTimer = null
	}
	if (resetCountdownTimer) {
		clearInterval(resetCountdownTimer)
		resetCountdownTimer = null
	}
})


// ====== 忘记密码相关 ======



const sendResetCaptcha = async () => {
	const valid = await resetFormRef.value?.validateField('email').then(() => true).catch(() => false)
	if (!valid) return
	if (!resetForm.email) {
		ElMessage.warning('请先输入邮箱地址')
		return
	}
	if (!/^[\w-]+(\.[\w-]+)*@[\w-]+(\.[\w-]+)+$/.test(resetForm.email)) {
		ElMessage.warning('请输入正确的邮箱地址')
		return
	}

	try {
		// 调用发送重置密码验证码的API，请根据实际后端接口调整
        const response: any = await userApi.updataPasswordForEmail(resetForm.email)
		if (response.code === 200) {
			isResetCaptchaDisabled.value = true
			resetCountdownSeconds.value = 60
			resetCaptchaButtonText.value = `${resetCountdownSeconds.value}s`
			ElMessage.success('验证码已发送到您的邮箱')

			resetCountdownTimer = setInterval(() => {
				resetCountdownSeconds.value--
				if (resetCountdownSeconds.value <= 0) {
					if (resetCountdownTimer) {
						clearInterval(resetCountdownTimer)
						resetCountdownTimer = null
					}
					isResetCaptchaDisabled.value = false
					resetCaptchaButtonText.value = '获取验证码'
				} else {
					resetCaptchaButtonText.value = `${resetCountdownSeconds.value}s`
				}	
			}, 1000)
		}
	} catch (error) {
	}
}

const handleResetPassword = async () => {
	if (!resetFormRef.value) return
	await resetFormRef.value.validate(async (valid) => {
		if (!valid) return
		
		resetLoading.value = true
		try {
			// 调用重置密码的API，请根据实际后端接口调整
            const res: any = await userApi.updatefromcode(resetForm.email, resetForm.captcha, resetForm.password)
			if (res.code === 200) {
				ElMessage.success('密码修改成功，请登录')
				handleResetDialogClose()
				router.replace('/login')
			}
		} catch (error) {
		} finally {
			resetLoading.value = false
		}
	})
}

// ====== 跳转登录 ======
const goToLogin = () => {
	router.replace('/login')
}
</script>

<style scoped>
.password-strength { width: 100%; display: flex; gap: 12px; align-items: center; }
.password-strength .el-progress { flex: 1; }
.strength-text { font-size: 12px; }
.captcha-wrapper, .register-footer, .agree-row { display: flex; align-items: center; width: 100%; }
.captcha-wrapper { gap: 10px; }
.captcha-wrapper .el-input { min-width: 0; }
.agree-row { flex-wrap: wrap; line-height: 1.6; }
.agree-row :deep(.el-checkbox__label), .agree-row .el-link { font-size: 13px; }
.agree-joiner { color: var(--cw-text-3); }
.register-footer { justify-content: space-between; color: var(--cw-text-3); font-size: 14px; }
</style>
