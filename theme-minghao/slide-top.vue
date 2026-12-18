<script setup lang="ts">
import { useSlideContext } from '@slidev/client'
import { computed } from 'vue'

const { $page, $frontmatter, $slidev } = useSlideContext()

const showPageNumber = computed(() => {
  if ($frontmatter.pageNumber === false)
    return false
  if ($frontmatter.pageNumber === true)
    return true
  const defaultLayout = ($slidev.configs as Record<string, any> | undefined)?.defaults?.layout as string | undefined
  const layout = ($frontmatter.layout as string | undefined) ?? defaultLayout ?? ($page.value === 1 ? 'cover' : 'default')
  return layout !== 'cover'
})
</script>

<template>
  <div
    v-if="showPageNumber"
    class="minghao-page-number"
    aria-hidden="true"
  >
    {{ $page }}
  </div>
</template>
