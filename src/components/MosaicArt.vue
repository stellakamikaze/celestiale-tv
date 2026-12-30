<script setup lang="ts">
// Un mosaico grande: rettangoli pieni su una griglia di sottocelle, in un solo SVG.
// Con i glifi a sestante affiancati resterebbe una frangia d'antialiasing a ogni bordo di cella.
import type { Mosaic } from '../lib/teletext'

defineProps<{ art: Mosaic }>()
</script>

<template>
  <svg class="mosaic" :viewBox="`0 0 ${art.w} ${art.h}`" preserveAspectRatio="none" aria-hidden="true">
    <rect v-for="(r, k) in art.rects" :key="k" :x="r.x" :y="r.y" :width="r.w" :height="r.h" :class="`fill-${r.c}`" />
  </svg>
</template>

<style scoped>
.mosaic { display: block; width: 100%; height: 100%; shape-rendering: crispEdges; }
.fill-black { fill: var(--black); } .fill-red { fill: var(--red); } .fill-green { fill: var(--green); }
.fill-yellow { fill: var(--yellow); } .fill-blue { fill: var(--blue); } .fill-magenta { fill: var(--magenta); }
.fill-cyan { fill: var(--cyan); } .fill-white { fill: var(--white); }
</style>
