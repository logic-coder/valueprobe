<template>
  <div v-if="usable" class="dcf__track" :data-testid="testid">
    <div class="dcf__track-bar">
      <input
        class="dcf__track-input"
        type="range"
        :min="lower"
        :max="upper"
        step="0.01"
        :value="current"
        :aria-label="inputLabel"
        :disabled="current == null"
        @change="emit('update:current', Number($event.target.value))"
      />
      <div
        v-if="origin != null && offOrigin"
        class="dcf__tick"
        :style="{ left: position(origin) }"
        aria-hidden="true"
      >
        <div class="dcf__tick-stem" />
        <div class="dcf__tick-label">{{ label }}</div>
      </div>
    </div>
    <button
      v-if="offOrigin"
      type="button"
      class="dcf__track-reset"
      :aria-label="resetLabel"
      @click="emit('reset')"
    >
      {{ label }}
    </button>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  current: { type: Number, default: null },
  origin: { type: Number, default: null },
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  label: { type: String, default: '' },
  inputLabel: { type: String, default: '' },
  resetLabel: { type: String, default: '' },
  testid: { type: String, default: 'assumption-track' },
})
const emit = defineEmits(['update:current', 'reset'])

const lower = ref(props.min)
const upper = ref(props.max)
const includeCurrent = () => {
  if (!Number.isFinite(props.current)) return
  lower.value = Math.min(lower.value, props.current)
  upper.value = Math.max(upper.value, props.current)
}
watch(() => [props.min, props.max], ([min, max]) => {
  lower.value = min
  upper.value = max
  includeCurrent()
}, { immediate: true })
watch(() => props.current, includeCurrent, { immediate: true })

const usable = computed(() => Number.isFinite(lower.value) && Number.isFinite(upper.value) && upper.value > lower.value)
const offOrigin = computed(() => (
  props.current != null && props.origin != null && Number.isFinite(props.current) && Number.isFinite(props.origin)
    && Math.abs(props.current - props.origin) > 1e-9
))
const position = (value) => {
  const span = upper.value - lower.value
  const pct = ((Number(value) - lower.value) / span) * 100
  return Math.min(100, Math.max(0, pct)).toFixed(3) + '%'
}
</script>
