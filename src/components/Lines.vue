<script setup lang="ts">
// Righe di una regione della pagina: testo, link o pulsante, una riga per cella di altezza.
// Le etichette in ciano sono titoli per chi usa un lettore di schermo; le righe di seguito di una voce
// a più righe (alias) restano cliccabili ma fuori dal giro del tab, così la voce si annuncia una volta.
import { safeHref, type Line } from '../lib/teletext'

defineProps<{ lines: Line[]; row0: number }>()
</script>

<template>
  <template v-for="(l, k) in lines" :key="k">
    <button
      v-if="l.act"
      class="ln"
      :class="[l.bg && `bg-${l.bg}`, { dhl: l.dh }]"
      :style="{ '--row': row0 + k }"
      :aria-label="l.label"
      :aria-current="l.current ? 'page' : undefined"
      :aria-hidden="l.alias ? 'true' : undefined"
      :tabindex="l.alias ? -1 : undefined"
      @click="l.act"
    >
      <span v-for="(s, j) in l.segs" :key="j" :class="[`fg-${s.fg ?? 'white'}`, s.bg && `bg-${s.bg}`]">{{ s.t }}</span>
    </button>
    <p
      v-else
      class="ln"
      :class="[l.bg && `bg-${l.bg}`, { dhl: l.dh }]"
      :style="{ '--row': row0 + k }"
      :role="l.heading ? 'heading' : undefined"
      :aria-level="l.heading ? 2 : undefined"
    >
      <template v-for="(s, j) in l.segs" :key="j">
        <a v-if="safeHref(s.href)" :href="safeHref(s.href)" target="_blank" rel="noopener" :class="`fg-${s.fg ?? 'white'}`">{{ s.t }}</a>
        <span v-else :class="[`fg-${s.fg ?? 'white'}`, s.bg && `bg-${s.bg}`, { flash: s.flash }]">{{ s.t }}</span>
      </template>
    </p>
  </template>
</template>
