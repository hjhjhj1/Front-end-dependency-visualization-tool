<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import * as d3 from 'd3'
import type { DependencyNode, DependencyEdge } from '../types'

interface Props {
  nodes: DependencyNode[]
  edges: DependencyEdge[]
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'nodeClick', node: DependencyNode): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)
let simulation: d3.Simulation<any, any> | null = null
let svg: d3.Selection<SVGSVGElement, unknown, null, undefined> | null = null
let g: d3.Selection<SVGGElement, unknown, null, undefined> | null = null
let linkGroup: d3.Selection<SVGGElement, unknown, null, undefined> | null = null
let nodeGroup: d3.Selection<SVGGElement, unknown, null, undefined> | null = null
let labelGroup: d3.Selection<SVGGElement, unknown, null, undefined> | null = null

const width = ref(800)
const height = ref(600)
const isInitialized = ref(false)

function getNodeColor(node: DependencyNode): string {
  if (node.hasVulnerability) {
    return '#ef4444'
  }
  if (node.circularDependencies.length > 0) {
    return '#f97316'
  }
  if (node.isDeprecated) {
    return '#eab308'
  }
  if (node.isDev) {
    return '#8b5cf6'
  }
  if (node.isDirect) {
    return '#3b82f6'
  }
  return '#94a3b8'
}

function getNodeBorderColor(node: DependencyNode): string {
  if (node.isDirect) {
    return '#1e40af'
  }
  return '#475569'
}

function getLinkColor(edge: DependencyEdge): string {
  if (edge.isCircular) {
    return '#ef4444'
  }
  return '#cbd5e1'
}

function getNodeRadius(node: DependencyNode): number {
  const minRadius = 8
  const maxRadius = 40
  const sizes = props.nodes.map(n => n.size)
  const minSize = Math.min(...sizes)
  const maxSize = Math.max(...sizes)
  
  if (maxSize === minSize) {
    return (minRadius + maxRadius) / 2
  }
  
  const normalized = (node.size - minSize) / (maxSize - minSize)
  return minRadius + normalized * (maxRadius - minRadius)
}

function initGraph() {
  if (!containerRef.value) return

  const rect = containerRef.value.getBoundingClientRect()
  width.value = rect.width
  height.value = Math.max(500, rect.height)

  if (svg) {
    svg.remove()
  }

  svg = d3.select(containerRef.value)
    .append('svg')
    .attr('width', width.value)
    .attr('height', height.value)
    .attr('viewBox', [0, 0, width.value, height.value])

  const zoom = d3.zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.1, 4])
    .on('zoom', (event) => {
      if (g) {
        g.attr('transform', event.transform)
      }
    })

  svg.call(zoom)

  g = svg.append('g')

  linkGroup = g.append('g').attr('class', 'links')
  nodeGroup = g.append('g').attr('class', 'nodes')
  labelGroup = g.append('g').attr('class', 'labels')

  isInitialized.value = true
}

function updateGraph() {
  if (!isInitialized.value || !linkGroup || !nodeGroup || !labelGroup) return

  const nodes = [...props.nodes]
  const edges = [...props.edges]

  if (nodes.length === 0) {
    linkGroup.selectAll('*').remove()
    nodeGroup.selectAll('*').remove()
    labelGroup.selectAll('*').remove()
    return
  }

  linkGroup.selectAll('line').remove()
  nodeGroup.selectAll('circle').remove()
  labelGroup.selectAll('text').remove()

  if (simulation) {
    simulation.stop()
  }

  simulation = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(edges).id((d: any) => d.id).distance(100))
    .force('charge', d3.forceManyBody().strength(-300))
    .force('center', d3.forceCenter(width.value / 2, height.value / 2))
    .force('collision', d3.forceCollide().radius((d: any) => getNodeRadius(d) + 5))

  const link = linkGroup
    .selectAll('line')
    .data(edges)
    .enter()
    .append('line')
    .attr('stroke', (d) => getLinkColor(d))
    .attr('stroke-width', (d) => d.isCircular ? 2 : 1)
    .attr('stroke-opacity', 0.6)

  const node = nodeGroup
    .selectAll('circle')
    .data(nodes)
    .enter()
    .append('circle')
    .attr('r', (d) => getNodeRadius(d))
    .attr('fill', (d) => getNodeColor(d))
    .attr('stroke', (d) => getNodeBorderColor(d))
    .attr('stroke-width', 2)
    .attr('cursor', 'pointer')
    .on('click', (_event, d) => {
      emit('nodeClick', d)
    })
    .call(d3.drag<SVGCircleElement, DependencyNode>()
      .on('start', dragstarted)
      .on('drag', dragged)
      .on('end', dragended))

  const label = labelGroup
    .selectAll('text')
    .data(nodes)
    .enter()
    .append('text')
    .attr('dy', -5)
    .attr('text-anchor', 'middle')
    .attr('font-size', '10px')
    .attr('font-weight', (d) => d.isDirect ? 'bold' : 'normal')
    .attr('fill', '#374151')
    .attr('pointer-events', 'none')
    .text((d) => {
      const radius = getNodeRadius(d)
      if (radius < 15) return ''
      const name = d.name.length > 12 ? d.name.substring(0, 12) + '...' : d.name
      return name
    })

  const versionLabel = labelGroup
    .selectAll('text.version')
    .data(nodes)
    .enter()
    .append('text')
    .attr('dy', 15)
    .attr('text-anchor', 'middle')
    .attr('font-size', '8px')
    .attr('fill', '#6b7280')
    .attr('pointer-events', 'none')
    .text((d) => {
      const radius = getNodeRadius(d)
      if (radius < 20) return ''
      return d.version
    })

  if (simulation) {
    simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => (d.source as any).x)
        .attr('y1', (d: any) => (d.source as any).y)
        .attr('x2', (d: any) => (d.target as any).x)
        .attr('y2', (d: any) => (d.target as any).y)

      node
        .attr('cx', (d: any) => d.x)
        .attr('cy', (d: any) => d.y)

      label
        .attr('x', (d: any) => d.x)
        .attr('y', (d: any) => d.y)

      versionLabel
        .attr('x', (d: any) => d.x)
        .attr('y', (d: any) => d.y)
    })
  }

  function dragstarted(event: d3.D3DragEvent<SVGCircleElement, any, any>, d: any) {
    if (!event.active && simulation) simulation.alphaTarget(0.3).restart()
    d.fx = d.x
    d.fy = d.y
  }

  function dragged(event: d3.D3DragEvent<SVGCircleElement, any, any>, d: any) {
    d.fx = event.x
    d.fy = event.y
  }

  function dragended(event: d3.D3DragEvent<SVGCircleElement, any, any>, d: any) {
    if (!event.active && simulation) simulation.alphaTarget(0)
    d.fx = null
    d.fy = null
  }
}

function handleResize() {
  if (!containerRef.value) return
  
  const rect = containerRef.value.getBoundingClientRect()
  width.value = rect.width
  height.value = Math.max(500, rect.height)

  if (svg) {
    svg.attr('width', width.value).attr('height', height.value)
  }

  if (simulation) {
    simulation.force('center', d3.forceCenter(width.value / 2, height.value / 2))
    simulation.alpha(0.3).restart()
  }
}

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  initGraph()
  updateGraph()
  
  resizeObserver = new ResizeObserver(handleResize)
  if (containerRef.value) {
    resizeObserver.observe(containerRef.value)
  }
})

onUnmounted(() => {
  if (simulation) {
    simulation.stop()
  }
  if (resizeObserver && containerRef.value) {
    resizeObserver.unobserve(containerRef.value)
  }
})

watch(() => [props.nodes, props.edges], () => {
  nextTick(() => {
    updateGraph()
  })
}, { deep: true })
</script>

<template>
  <div class="graph-container">
    <div class="legend">
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #3b82f6"></span>
        <span>直接依赖</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #8b5cf6"></span>
        <span>开发依赖</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #94a3b8"></span>
        <span>传递依赖</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #eab308"></span>
        <span>已废弃</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #f97316"></span>
        <span>循环依赖</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background-color: #ef4444"></span>
        <span>安全漏洞</span>
      </div>
    </div>
    <div ref="containerRef" class="graph-area"></div>
    <div class="hint">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="12" y1="16" x2="12" y2="12"></line>
        <line x1="12" y1="8" x2="12.01" y2="8"></line>
      </svg>
      拖拽节点可重新定位 | 滚轮缩放 | 点击节点查看详情
    </div>
  </div>
</template>

<style scoped>
.graph-container {
  width: 100%;
  height: 100%;
  min-height: 500px;
  display: flex;
  flex-direction: column;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  background-color: #fafafa;
  position: relative;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 12px 16px;
  background-color: #ffffff;
  border-bottom: 1px solid #e5e7eb;
  border-radius: 8px 8px 0 0;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #6b7280;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1px solid #475569;
}

.graph-area {
  flex: 1;
  min-height: 400px;
  position: relative;
}

.hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 16px;
  background-color: #f3f4f6;
  border-top: 1px solid #e5e7eb;
  border-radius: 0 0 8px 8px;
  font-size: 12px;
  color: #6b7280;
}
</style>
