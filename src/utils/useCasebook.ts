import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { legalCases, matchesCase } from '../data/casebook.js'

export interface CasebookItem {
  id: string | number
  category?: string
  title?: string
  story?: string
  kind?: string
  result?: string
  insight?: string
  locator?: string
  source?: { publisher?: string; date?: string; title?: string; url?: string; credit?: string }
  lesson?: {
    topic?: string
    question?: string
    why?: string
    task?: string
    answer?: string | boolean
    [key: string]: unknown
  }
  [key: string]: unknown
}

// 两页共用案件标识和检索范围，分类与收藏各自独立。
export function useCasebook(categoryOf: (item: CasebookItem) => string | undefined, storageKey: string) {
  const route = useRoute()
  const router = useRouter()
  const pageSize = 6
  const page = ref(1)
  const category = ref('全部')
  const keyword = ref('')
  const favoritesOnly = ref(false)
  const favorites = ref(new Set<string | number>())
  const selected = ref<CasebookItem | null>(null)
  const visible = ref(false)
  const categories = ['全部', ...new Set((legalCases as CasebookItem[]).map(categoryOf))]
  const filtered = computed(() =>
    (legalCases as CasebookItem[]).filter(
      (item) =>
        (category.value === '全部' || categoryOf(item) === category.value) &&
        (!favoritesOnly.value || favorites.value.has(item.id)) &&
        matchesCase(item, keyword.value)
    )
  )
  const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))

  watch([category, keyword, favoritesOnly], () => {
    page.value = 1
  })
  watch(
    () => filtered.value.length,
    (count) => {
      page.value = Math.min(page.value, Math.max(1, Math.ceil(count / pageSize)))
    }
  )

  function resetFilters() {
    category.value = '全部'
    keyword.value = ''
    favoritesOnly.value = false
  }

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (Array.isArray(saved)) {
      const savedIds: Array<string | number> = saved
      favorites.value = new Set((legalCases as CasebookItem[]).filter((c) => savedIds.includes(c.id)).map((c) => c.id))
    }
  } catch {
    /* 部分浏览器禁用离线文件的本地存储，可继续在本页收藏。 */
  }

  function toggleFavorite(item: CasebookItem) {
    if (favorites.value.has(item.id)) favorites.value.delete(item.id)
    else favorites.value.add(item.id)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...favorites.value]))
    } catch {
      /* 当前页面内保留收藏。 */
    }
  }

  function open(item: CasebookItem) {
    selected.value = item
    visible.value = true
  }

  // 从另一页的配套链接进入时定位到相应页码，关闭弹窗后保留列表位置。
  const linked = (legalCases as CasebookItem[]).find((item) => String(item.id) === route.query.id)
  if (linked) {
    page.value = Math.floor((legalCases as CasebookItem[]).indexOf(linked) / pageSize) + 1
    open(linked)
  }
  function clearLink() {
    if (route.query.id && !visible.value) router.replace({ query: { ...route.query, id: undefined } })
  }

  return {
    pageSize,
    page,
    category,
    keyword,
    favoritesOnly,
    favorites,
    selected,
    visible,
    categories,
    filtered,
    paged,
    resetFilters,
    toggleFavorite,
    open,
    clearLink
  }
}
