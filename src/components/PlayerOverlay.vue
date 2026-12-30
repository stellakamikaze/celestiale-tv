<script setup lang="ts">
// Il player in sovrimpressione: due righe teletext sul fondo del video, avanti e indietro in differita.
import { computed } from 'vue'
import { duration } from '../lib/teletext'

const props = defineProps<{ offsetS: number; durS: number; shiftMs: number; cols: number; folded: boolean; mix: boolean }>()
export type OverlayAct = 'prev' | 'back' | 'fwd' | 'next' | 'live' | 'mix'
const emit = defineEmits<{ act: [id: OverlayAct] }>()

const delayed = computed(() => Math.abs(props.shiftMs) >= 1000)
const elapsed = computed(() => duration(props.offsetS))
const total = computed(() => duration(props.durS))
// Barra a sottocelle: due per cella, il pieno in giallo sulla traccia blu.
const barCells = computed(() => Math.max(props.cols - [...elapsed.value].length - [...total.value].length - 4, 4))
const fill = computed(() => Math.round(Math.min(Math.max(props.offsetS / (props.durS || 1), 0), 1) * barCells.value * 2))

const keys = computed(() => {
  const f = props.folded
  return [
    { id: 'prev' as const, t: '|◀', label: 'Video precedente' },
    { id: 'back' as const, t: f ? '-30' : '-30s', label: 'Indietro di 30 secondi' },
    { id: 'fwd' as const, t: f ? '+30' : '+30s', label: 'Avanti di 30 secondi' },
    { id: 'next' as const, t: '▶|', label: 'Video successivo' },
    { id: 'live' as const, t: f ? 'DIR' : 'DIRETTA', label: 'Torna in diretta', on: delayed.value },
    { id: 'mix' as const, t: props.mix ? (f ? 'PAG' : 'PAGINA') : 'MIX', label: props.mix ? 'Torna alla pagina' : 'Mix: video a tutto schermo' },
  ]
})
</script>

<template>
  <div class="overlay" :class="{ tight: folded }" role="group" aria-label="Controlli del video">
    <p class="ln row">
      <span class="fg-white bg-blue">{{ ' ' + elapsed + ' ' }}</span>
      <svg class="bar" :style="{ width: `calc(${barCells} * var(--cw))` }" :viewBox="`0 0 ${barCells * 2} 3`" preserveAspectRatio="none" aria-hidden="true">
        <rect x="0" y="1" :width="barCells * 2" height="1" class="track" />
        <rect x="0" y="0" :width="fill" height="3" class="done" />
      </svg>
      <span class="fg-white bg-blue">{{ ' ' + total + ' ' }}</span>
    </p>
    <p class="ln row keys">
      <button
        v-for="k in keys"
        :key="k.id"
        class="key"
        :class="k.on ? 'bg-red fg-white' : 'bg-blue fg-yellow'"
        :aria-label="k.label"
        @click="emit('act', k.id)"
      >{{ k.t }}</button>
    </p>
  </div>
</template>

<style scoped>
.overlay { position: relative; z-index: 3; display: grid; grid-template-rows: var(--ch) var(--ch); }
.row { display: flex; align-items: stretch; background: var(--black); width: auto; }
.bar { height: var(--ch); display: block; shape-rendering: crispEdges; }
.track { fill: var(--blue); }
.done { fill: var(--yellow); }
.keys { gap: var(--cw); }
.tight .key { padding: 0; }
.key { font: inherit; border: 0; padding: 0 var(--cw); height: var(--ch); line-height: var(--ch); cursor: pointer; white-space: pre; }
.key:hover { background: var(--white); color: var(--black); }
.key:focus-visible { outline: none; background: var(--yellow); color: var(--black); }
.key:active { background: var(--yellow); color: var(--black); }
</style>
