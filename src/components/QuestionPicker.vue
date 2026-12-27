<template>
  <div class="question-picker">
    <div class="picker-toolbar">
      <el-input
        v-model="keyword"
        :placeholder="placeholder"
        clearable
        :prefix-icon="Search"
        @input="scheduleSearch"
        @keyup.enter="reload"
      />
      <el-button :icon="Refresh" :loading="loading" aria-label="刷新题目列表" @click="reload" />
    </div>

    <div class="picker-types">
      <el-segmented v-model="selectedType" :options="typeOptions" size="small" @change="reload" />
      <span v-if="selectedQuestion || modelValue" class="picker-selected-text">
        已选：#{{ selectedQuestion?.questionId || modelValue }}
        <template v-if="selectedQuestion"> {{ selectedQuestion.title }}</template>
        <el-button link type="primary" size="small" @click="clearSelection">清除</el-button>
      </span>
    </div>

    <div v-loading="loading" class="picker-results">
      <button
        v-for="item in items"
        :key="item.questionId"
        type="button"
        class="picker-row"
        :class="{ selected: String(item.questionId) === String(modelValue), disabled: disabledSet.has(String(item.questionId)) }"
        :disabled="disabledSet.has(String(item.questionId))"
        @click="choose(item)"
      >
        <span class="picker-id">#{{ item.questionId }}</span>
        <span class="picker-main">
          <strong>{{ item.title }}</strong>
          <span class="picker-meta">
            <el-tag size="small" :type="difficultyTag(item.difficulty)" effect="light">
              {{ difficultyText(item.difficulty) }}
            </el-tag>
            <span v-if="tagsOf(item.tags).length">{{ tagsOf(item.tags).slice(0, 3).join(' · ') }}</span>
            <span v-if="item.totalSubmit > 0">通过率 {{ passRate(item) }}%</span>
          </span>
        </span>
        <el-tag v-if="disabledSet.has(String(item.questionId))" size="small" type="info" effect="plain">
          {{ disabledLabel }}
        </el-tag>
        <el-icon v-else-if="String(item.questionId) === String(modelValue)" class="picker-check">
          <Check />
        </el-icon>
      </button>

      <el-empty
        v-if="!loading && items.length === 0"
        :description="emptyText"
        :image-size="64"
      />

      <div v-if="hasNext" class="picker-more">
        <el-button text type="primary" :loading="loading" @click="loadMore">加载更多</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, Refresh, Search } from '@element-plus/icons-vue'
import questionApi from '@/api/questionApi'
import { unwrap } from '@/api/request'
import { tagsOf } from '@/utils/questionMeta'
import { logWarn } from '@/utils/logger'

type QuestionTypeFilter = 'ALL' | 'ACM' | 'FUNCTION'

interface PickerQuestion {
  questionId: string
  title: string
  difficulty: number
  tags: string
  totalSubmit: number
  totalAc: number
  passRate: number
}

const props = withDefaults(defineProps<{
  modelValue: string
  disabledIds?: Array<string | number>
  disabledLabel?: string
  placeholder?: string
  type?: QuestionTypeFilter
}>(), {
  disabledIds: () => [],
  disabledLabel: '已添加',
  placeholder: '按题目标题搜索，或输入题目 ID',
  type: 'ALL',
})

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
}>()

const typeOptions = [
  { label: '全部题目', value: 'ALL' },
  { label: '标准输入输出', value: 'ACM' },
  { label: '核心函数', value: 'FUNCTION' },
]

const keyword = ref('')
const selectedType = ref<QuestionTypeFilter>(props.type)
const items = ref<PickerQuestion[]>([])
const selectedQuestion = ref<PickerQuestion | null>(null)
const loading = ref(false)
const hasNext = ref(false)
const nextCursor = ref<string | null>(null)

let searchTimer: ReturnType<typeof window.setTimeout> | undefined
let requestSeq = 0

const disabledSet = computed(() => new Set(props.disabledIds.map((id) => String(id))))
const emptyText = computed(() => {
  if (keyword.value.trim()) return '没有找到匹配的题目'
  return '题库暂时没有可选择的题目'
})

watch(() => props.type, (value) => {
  if (value !== selectedType.value) {
    selectedType.value = value
    void reload()
  }
})

watch(() => props.modelValue, (value) => {
  if (!value) selectedQuestion.value = null
})

onMounted(() => {
  void fetchPage(true)
})

onBeforeUnmount(() => {
  requestSeq += 1
  if (searchTimer) window.clearTimeout(searchTimer)
})

function scheduleSearch() {
  if (searchTimer) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => void reload(), 260)
}

function reload() {
  if (searchTimer) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
  void fetchPage(true)
}

function loadMore() {
  if (loading.value || !hasNext.value) return
  void fetchPage(false)
}

function normalize(raw: any): PickerQuestion | null {
  const questionId = String(raw?.questionId ?? raw?.question_id ?? '')
  if (!/^\d+$/.test(questionId)) return null
  return {
    questionId,
    title: String(raw?.questionTitle ?? raw?.title ?? raw?.question_title ?? '未命名题目'),
    difficulty: Number(raw?.difficulty ?? 1),
    tags: typeof raw?.tags === 'string' ? raw.tags : '',
    totalSubmit: Number(raw?.totalSubmit ?? raw?.total_submit ?? 0),
    totalAc: Number(raw?.totalAc ?? raw?.total_ac ?? 0),
    passRate: Number(raw?.passRate ?? raw?.pass_rate ?? 0),
  }
}

async function fetchPage(reset: boolean) {
  const requestId = ++requestSeq
  const searchText = keyword.value.trim()
  loading.value = true
  try {
    const records: PickerQuestion[] = []
    // 输入纯数字时额外按题目 ID 精确查找（列表接口只支持标题模糊匹配）。
    if (reset && /^\d+$/.test(searchText)) {
      try {
        const res = await questionApi.getQuestionById(searchText, true)
        const found = normalize(unwrap<any>(res, null))
        if (found && found.questionId === searchText) records.push(found)
      } catch {
        // 查不到按普通搜索处理
      }
    }

    const params: Record<string, unknown> = { pageSize: 20 }
    if (!reset && nextCursor.value) params.lastId = nextCursor.value
    if (searchText) params.title = searchText
    if (selectedType.value !== 'ALL') params.type = selectedType.value
    const res: any = await questionApi.cursorquestions(params)
    if (requestId !== requestSeq) return
    const data = unwrap<any>(res, {})
    const rawRecords = Array.isArray(data?.records) ? data.records : []
    for (const raw of rawRecords) {
      const item = normalize(raw)
      if (item && !records.some((existing) => existing.questionId === item.questionId)) {
        records.push(item)
      }
    }
    const merged = reset ? records : [...items.value, ...records]
    items.value = merged.filter(
      (item, index) => merged.findIndex((other) => other.questionId === item.questionId) === index,
    )
    nextCursor.value = data?.nextCursor == null ? null : String(data.nextCursor)
    hasNext.value = Boolean(data?.hasNext)
    if (String(selectedQuestion.value?.questionId) === String(props.modelValue)) {
      const fresh = items.value.find((item) => item.questionId === String(props.modelValue))
      if (fresh) selectedQuestion.value = fresh
    }
  } catch (error) {
    if (requestId !== requestSeq) return
    if (reset) {
      items.value = []
      hasNext.value = false
      nextCursor.value = null
    }
    logWarn('加载题库失败:', error)
  } finally {
    if (requestId === requestSeq) loading.value = false
  }
}

function choose(item: PickerQuestion) {
  if (disabledSet.value.has(item.questionId)) return
  selectedQuestion.value = item
  emit('update:modelValue', item.questionId)
}

function clearSelection() {
  selectedQuestion.value = null
  emit('update:modelValue', '')
}

function difficultyText(value: number) {
  const map: Record<number, string> = { 1: '简单', 2: '中等', 3: '困难' }
  return map[Number(value)] || '未标注'
}

function difficultyTag(value: number) {
  const map: Record<number, 'success' | 'warning' | 'danger' | 'info'> = {
    1: 'success', 2: 'warning', 3: 'danger',
  }
  return map[Number(value)] || 'info'
}

function passRate(item: PickerQuestion) {
  const rate = item.passRate > 1 ? item.passRate / 100 : item.passRate
  if (Number.isFinite(rate) && rate > 0) return (rate * 100).toFixed(1)
  if (item.totalSubmit > 0) return ((item.totalAc / item.totalSubmit) * 100).toFixed(1)
  return '0.0'
}
</script>

<style scoped>
.question-picker {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.picker-toolbar {
  display: flex;
  gap: 8px;
}

.picker-types {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.picker-selected-text {
  color: var(--cw-text-2);
  font-size: 12px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-results {
  max-height: 280px;
  min-height: 120px;
  overflow-y: auto;
  border: 1px solid var(--cw-border);
  border-radius: var(--cw-radius);
  background: var(--cw-bg-card);
}

.picker-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 0;
  border-bottom: 1px solid var(--cw-border);
  background: var(--cw-bg-card);
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease;
}

.picker-row:last-of-type {
  border-bottom: 0;
}

.picker-row:hover:not(.disabled) {
  background: var(--cw-bg-page);
}

.picker-row.selected {
  background: var(--cw-brand-soft);
}

.picker-row.disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.picker-id {
  flex: 0 0 auto;
  color: var(--cw-text-faint);
  font-family: var(--cw-font-mono);
  font-size: 12px;
}

.picker-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.picker-main strong {
  overflow: hidden;
  color: var(--cw-text-1);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.picker-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  color: var(--cw-text-3);
  font-size: 12px;
}

.picker-check {
  flex: 0 0 auto;
  color: var(--cw-brand-dark);
}

.picker-more {
  padding: 8px 0;
  display: flex;
  justify-content: center;
}
</style>
