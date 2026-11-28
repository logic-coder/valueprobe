<template>
  <button
    ref="trigger"
    type="button"
    class="a-popover"
    :aria-label="label || undefined"
    aria-haspopup="true"
    :aria-expanded="open"
    :aria-controls="menuId"
    @pointerenter="hoverOpen"
    @pointerleave="hoverClose"
    @blur="closeOnBlur"
    @click="open = !open"
  >
    <slot />
    <q-menu
      :id="menuId"
      v-model="open"
      no-parent-event
      no-focus
      :anchor="anchor"
      :self="self"
      :offset="[0, 8]"
      class="a-popover__card"
      :max-width="maxWidth || undefined"
    >
      <div ref="content" @pointerenter="clearHide" @pointerleave="hoverClose">
        <slot name="content" />
      </div>
    </q-menu>
  </button>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, useId } from 'vue'

const props = defineProps({
  placement: { type: String, default: 'top' },
  maxWidth: { type: String, default: '' },
  label: { type: String, default: '' },
})
const trigger = ref(null)
const content = ref(null)
const open = ref(false)
const menuId = useId()
let hideTimer

const clearHide = () => {
  window.clearTimeout(hideTimer)
}
const hoverOpen = (event) => {
  if (event.pointerType === 'touch') return
  clearHide()
  open.value = true
}
const hoverClose = (event) => {
  if (event.pointerType === 'touch') return
  const active = document.activeElement
  if (trigger.value?.contains(active) || content.value?.contains(active)) return
  clearHide()
  hideTimer = window.setTimeout(() => { open.value = false }, 150)
}
const closeOnBlur = (event) => {
  if (content.value?.contains(event.relatedTarget)) return
  clearHide()
  open.value = false
}
onBeforeUnmount(clearHide)
const above = computed(() => !String(props.placement).startsWith('bottom'))
// Anchor an edge to an edge. Pairing two "middle" origins makes Quasar's
// CSS anchor path set left and right to 0, which stretches the card across
// the column and drops it on top of the icon.
const anchor = computed(() => (above.value ? 'top left' : 'bottom left'))
const self = computed(() => (above.value ? 'bottom left' : 'top left'))
</script>

<style scoped>
.a-popover {
  display: inline-flex;
  align-items: center;
  min-width: 32px;
  min-height: 32px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: start;
  cursor: help;
}
@media (max-width: 1023px) {
  .a-popover { min-width: 44px; min-height: 44px; }
}
</style>
