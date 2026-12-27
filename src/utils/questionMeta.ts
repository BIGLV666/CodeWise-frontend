/** 题目 ID 规整：只接受正整数或纯数字字符串，返回十进制字符串。 */
export function key(value: unknown): string {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : ''
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : ''
}

const clean = (v: unknown) => typeof v === 'string' ? v.trim() : ''

/** 题目标签解析：兼容 JSON 数组串与逗号/顿号/分号分隔的字符串。 */
export function tagsOf(value: unknown) {
  let items: unknown = value
  if (typeof value === 'string') {
    try { items = JSON.parse(value) } catch { items = value.split(/[,，、;；]/) }
  }
  return [...new Set((Array.isArray(items) ? items : [items]).map(clean).filter(Boolean))]
}
