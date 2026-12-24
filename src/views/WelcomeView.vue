<script setup lang="ts">
import { computed, ref } from 'vue'
import CoachDrawer from '@/components/CoachDrawer.vue'
import BrandLogo from '@/components/brand/BrandLogo.vue'
import keycaps from '@/assets/codewise-keycaps.webp'

const rounds = [
  { values: [4, 7, 9], choices: [1, 2, 3], hint: '从 0 开始，给每个元素依次标上下标。再试一次。' },
  {
    values: [8, 6, 2, 5, 1],
    choices: [3, 4, 5],
    hint: '第一个元素的下标是 0。数到第五个时，下标是多少？',
  },
] as const

const round = ref<0 | 1>(0)
const selected = ref<number | null>(null)
const example = computed(() => rounds[round.value])
const lastIndex = computed(() => example.value.values.length - 1)
const correct = computed(() => selected.value === lastIndex.value)
const feedback = computed(() => {
  if (selected.value === null) return '选一个下标，看看它指向哪里。'
  if (correct.value)
    return round.value === 0
      ? '答对了。a[2] 取到 9，下标比数组长度小 1。'
      : '两题都通过了！长度为 n 的数组，最后一个下标是 n − 1。'
  return selected.value > lastIndex.value
    ? '这个位置已经越界了。' + example.value.hint
    : '你选中了倒数第二个元素。再往后移一格试试。'
})

function nextRound() {
  round.value = round.value === 0 ? 1 : 0
  selected.value = null
}
const coachOpen = ref(false)
const practicePrompt = () =>
  '我在练习 Java 数组下标，数组是 [' + example.value.values.join(', ') +
  ']。请先问我怎么找到最后一项，等我回答后再提示。'
</script>

<template>
  <div class="welcome">
    <header>
      <nav aria-label="主导航">
        <a href="#top" class="brand" aria-label="CodeWise 返回顶部">
          <BrandLogo :size="29" />
        </a>
        <div class="nav-links">
          <a href="#try">互动体验</a>
          <RouterLink to="/home">题库</RouterLink>
          <RouterLink to="/review">错题复习</RouterLink>
          <button class="coach-trigger" @click="coachOpen = true">学习教练</button>
        </div>
        <RouterLink class="login" to="/login">登录</RouterLink>
      </nav>
    </header>

    <main id="top">
      <section class="hero">
        <h1>CodeWise</h1>
        <p>写代码，也读懂每一次出错。</p>
        <div class="actions">
          <a class="pill" href="#try">试做一题</a>
          <RouterLink class="pill outline" to="/home">进入题库</RouterLink>
        </div>
        <img :src="keycaps" width="2240" height="960" alt="" fetchpriority="high" />
      </section>

      <section id="try" class="practice">
        <div class="intro">
          <span>Java · 数组下标</span>
          <h2>最后一个，<br />是第几个？</h2>
          <p>找出最后一个元素的下标。选错了可以跟着提示再试，选对了就换个数组练一遍。</p>
          <button class="coach-trigger" @click="coachOpen = true">打开学习教练</button>
        </div>
        <div class="example">
          <div class="progress">
            <span>{{ round === 0 ? '读代码' : '换一组数字' }}</span>
            <span>0{{ round + 1 }} / 02</span>
          </div>
          <code><b>int</b>[] a = &#123;{{ example.values.join(', ') }}&#125;;</code>
          <div class="array" aria-hidden="true">
            <div v-for="(v, i) in example.values" :key="i" :class="{ picked: selected === i }">
              {{ v }}
            </div>
          </div>
          <fieldset :disabled="correct">
            <legend>哪个表达式能取到最后一个元素？</legend>
            <button
              v-for="index in example.choices"
              :key="index"
              :aria-pressed="selected === index"
              @click="selected = index"
            >
              a[{{ index }}]
            </button>
          </fieldset>
          <p role="status" :class="{ pass: correct }">{{ feedback }}</p>
          <button v-if="correct" class="next" @click="nextRound">
            {{ round ? '重新练习' : '试试变式 →' }}
          </button>
        </div>
      </section>

      <section class="finish">
        <h2>把错题，再做对一次。</h2>
        <p>回到做题记录，按复习计划巩固还不熟悉的知识点。</p>
        <RouterLink class="pill" to="/review">查看今日复习</RouterLink>
      </section>
    </main>
    <CoachDrawer v-model="coachOpen" :get-prompt="practicePrompt" />
    <footer>
      <strong>CodeWise</strong>
      <RouterLink to="/legal/usage">使用规范</RouterLink>
      <RouterLink to="/legal/privacy">隐私说明</RouterLink>
    </footer>
  </div>
</template>

<style scoped>
.welcome {
  --ink: #171719;
  --blue: #0669d7;
  --muted: #64646b;
  --cloud: #f5f5f7;
  color: var(--ink);
  background: white;
  font-family:
    -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, 'PingFang SC', 'Microsoft YaHei',
    sans-serif;
}
.welcome * {
  box-sizing: border-box;
}
h1,
h2,
p,
fieldset {
  margin: 0;
}
a {
  color: inherit;
  text-decoration: none;
}
a:hover {
  color: var(--blue);
}
button {
  cursor: pointer;
  border: 0;
  font: inherit;
}
:focus-visible {
  outline: 3px solid #509bfa;
  outline-offset: 4px;
}
header {
  position: sticky;
  top: 0;
  z-index: 2;
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px);
  border-bottom: 1px solid #0000000f;
}
nav,
footer,
.nav-links,
.brand,
.actions,
.progress,
.array {
  display: flex;
  align-items: center;
}
nav,
footer {
  max-width: 1120px;
  margin: auto;
  padding: 0 28px;
  justify-content: space-between;
}
nav {
  height: 62px;
  font-size: 14px;
}
.brand { --wordmark-size: 21px; }
.coach-trigger { border: none; padding: 0; font: inherit; background: none; color: inherit; }
.nav-links {
  gap: clamp(22px, 4vw, 58px);
}
.login {
  padding: 5px 18px;
  border-radius: 22px;
  background: var(--ink);
  color: white;
  font-size: 13px;
}
.login:hover {
  background: #37373c;
  color: white;
}
.hero,
.finish {
  text-align: center;
}
.hero {
  padding: clamp(48px, 8dvh, 92px) 0 clamp(12px, 3vw, 48px);
  overflow: clip;
}
h1 {
  font-size: clamp(58px, 7.1vw, 108px);
  font-weight: 700;
  letter-spacing: -0.065em;
  line-height: 1.05;
  padding-right: 0.05em;
}
.hero p {
  font-weight: 500;
  font-size: clamp(20px, 2.2vw, 34px);
  line-height: 1.4;
  letter-spacing: -0.035em;
  margin: 12px 0 24px;
}
.actions {
  justify-content: center;
  gap: 15px;
}
.pill {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  background: var(--blue);
  color: white;
  border: 1px solid var(--blue);
  padding: 0 25px;
  min-height: 46px;
  font-size: 16px;
  border-radius: 40px;
  transition: background 0.2s;
}
.outline {
  color: var(--blue);
  background: transparent;
}
.pill:hover {
  color: white;
  background: #0074ea;
}
.hero img {
  display: block;
  margin: 16px auto 0;
  width: min(88%, 1090px, 119dvh);
  height: auto;
}
.practice {
  scroll-margin-top: 62px;
  background: var(--cloud);
  display: grid;
  grid-template-columns: 0.92fr 1.08fr;
  align-items: center;
  gap: 5vw;
  padding: clamp(70px, 9vw, 142px) max(6vw, calc((100% - 1040px) / 2));
}
.intro span,
.progress {
  font-size: 16px;
  font-weight: 600;
}
h2 {
  font-size: clamp(38px, 4.4vw, 66px);
  line-height: 1.14;
  letter-spacing: -0.05em;
}
.intro h2 {
  margin-top: 16px;
}
.intro p,
.finish p {
  color: var(--muted);
  font-size: clamp(17px, 1.5vw, 21px);
  line-height: 1.65;
  margin: 22px 0;
  letter-spacing: -0.015em;
}
.intro p {
  max-width: 19em;
}
.intro .coach-trigger {
  font-size: 17px;
  color: var(--blue);
}
.intro .coach-trigger:hover,
footer a:hover {
  text-decoration: underline;
}
.example {
  background: #17181d;
  color: white;
  min-width: 0;
  padding: clamp(24px, 3vw, 44px);
  border-radius: 30px;
  box-shadow: 0 22px 50px -25px #17181d77;
}
.progress {
  justify-content: space-between;
  font-size: 14px;
  color: #bbbdc6;
}
code,
.array,
fieldset button {
  font-family: var(--cw-font-mono);
}
code {
  display: block;
  font-size: clamp(15px, 1.5vw, 21px);
  margin-top: 24px;
}
code b {
  color: #91bfff;
  font-weight: 500;
}
.array {
  gap: 8px;
  margin: 20px 0 28px;
}
.array div {
  background: #303137;
  display: grid;
  place-items: center;
  width: 17%;
  max-width: 64px;
  aspect-ratio: 1;
  font-size: 23px;
  border-radius: 14px;
  transition: background 0.2s;
}
.array .picked {
  background: var(--blue);
}
fieldset {
  border: none;
  padding: 0;
  min-width: 0;
}
legend {
  padding: 0;
  font-size: 16px;
  margin-bottom: 15px;
}
fieldset button {
  border-radius: 24px;
  border: 1px solid #75777e;
  font-size: 16px;
  background: transparent;
  color: white;
  width: 30%;
  min-height: 42px;
  margin-right: 3%;
}
fieldset button:hover:enabled,
fieldset [aria-pressed='true'] {
  background: white;
  color: var(--ink);
}
fieldset button:disabled {
  cursor: default;
}
.example p {
  font-size: 15px;
  color: #c3c6d1;
  margin-top: 20px;
  min-height: 3.2em;
}
.example .pass {
  color: #82eab3;
}
.next {
  border-radius: 24px;
  background: white;
  color: var(--ink);
  padding: 9px 18px;
  margin-top: 10px;
}
.finish {
  padding: clamp(78px, 11vw, 170px) 24px;
}
footer {
  border-top: 1px solid #dedee3;
  padding-block: 26px;
  color: var(--muted);
  font-size: 13px;
  gap: 24px;
}
footer strong {
  margin-right: auto;
  letter-spacing: -0.02em;
}
@media (max-width: 768px) {
  nav {
    height: 56px;
    padding: 0 20px;
  }
  .brand { --wordmark-size: 18px; }
  .nav-links {
    margin-left: auto;
    margin-right: 18px;
    font-size: 13px;
  }
  .nav-links a:not(:last-child) {
    display: none;
  }
  .hero {
    padding: 72px 0 56px;
  }
  .hero img {
    width: 100%;
    margin: 40px auto 0;
  }
  .hero p {
    margin-top: 13px;
  }
  .practice {
    grid-template-columns: 1fr;
    gap: 36px;
    padding: 60px max(20px, calc((100% - 500px) / 2));
    scroll-margin-top: 56px;
  }
  .intro p {
    max-width: 100%;
  }
  footer {
    gap: 16px;
    padding-inline: 20px;
  }
}
@media (max-width: 560px) {
  .pill {
    padding: 0 19px;
    font-size: 15px;
  }
  .example {
    padding: 22px 18px;
    border-radius: 22px;
  }
  .practice {
    padding-inline: 16px;
  }
  .intro {
    padding: 0 6px;
  }
  .array div {
    font-size: 19px;
    border-radius: 10px;
  }
  .nav-links {
    margin-right: 12px;
  }
  .login {
    padding: 6px 13px;
  }
}
</style>
