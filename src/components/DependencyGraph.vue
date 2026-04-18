<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import * as d3 from 'd3'
import type { DependencyNode, DependencyEdge } from '../types'

interface Props {
  nodes: DependencyNode[]
  edges: DependencyEdge[]
}

interface NodePosition extends DependencyNode {
  x: number
  y: number
  vx: number
  vy: number
  fx: number | null
  fy: number | null
  radius: number
}

interface EdgeWithPositions extends DependencyEdge {
  source: NodePosition | string
  target: NodePosition | string
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'nodeClick', node: DependencyNode): void
}>()

const containerRef = ref<HTMLDivElement | null>(null)

let canvas: HTMLCanvasElement | null = null
let ctx: CanvasRenderingContext2D | null = null
let simulation: d3.Simulation<NodePosition, EdgeWithPositions> | null = null
let nodePositions: NodePosition[] = []
let edgePositions: EdgeWithPositions[] = []

const width = ref(800)
const height = ref(600)
const isInitialized = ref(false)

const transform = ref({ x: 0, y: 0, k: 1 })
const isDragging = ref(false)
const dragStart = ref({ x: 0, y: 0 })
const lastTransform = ref({ x: 0, y: 0, k: 1 })
const hoveredNodeId = ref<string | null>(null)
const selectedNodeId = ref<string | null>(null)
const draggingNode = ref<NodePosition | null>(null)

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
  const minRadius = 10
  const maxRadius = 45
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

  canvas = document.createElement('canvas')
  canvas.width = width.value
  canvas.height = height.value
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.cursor = 'grab'
  
  ctx = canvas.getContext('2d')
  
  if (containerRef.value.firstChild) {
    containerRef.value.innerHTML = ''
  }
  containerRef.value.appendChild(canvas)

  canvas.addEventListener('mousedown', handleMouseDown)
  canvas.addEventListener('mousemove', handleMouseMove)
  canvas.addEventListener('mouseup', handleMouseUp)
  canvas.addEventListener('mouseleave', handleMouseUp)
  canvas.addEventListener('wheel', handleWheel, { passive: false })
  canvas.addEventListener('click', handleClick)

  isInitialized.value = true
}

function screenToCanvas(screenX: number, screenY: number): { x: number; y: number } {
  return {
    x: (screenX - transform.value.x) / transform.value.k,
    y: (screenY - transform.value.y) / transform.value.k
  }
}

function findNodeAtPoint(x: number, y: number): NodePosition | null {
  for (let i = nodePositions.length - 1; i >= 0; i--) {
    const node = nodePositions[i]
    const dx = x - node.x
    const dy = y - node.y
    if (dx * dx + dy * dy <= node.radius * node.radius) {
      return node
    }
  }
  return null
}

function handleMouseDown(event: MouseEvent) {
  if (!canvas) return
  
  const rect = canvas.getBoundingClientRect()
  const screenX = event.clientX - rect.left
  const screenY = event.clientY - rect.top
  const canvasPos = screenToCanvas(screenX, screenY)
  
  const node = findNodeAtPoint(canvasPos.x, canvasPos.y)
  
  if (node) {
    draggingNode.value = node
    if (simulation) {
      simulation.alphaTarget(0.3).restart()
    }
    node.fx = node.x
    node.fy = node.y
    canvas.style.cursor = 'grabbing'
  } else {
    isDragging.value = true
    dragStart.value = { x: event.clientX, y: event.clientY }
    lastTransform.value = { ...transform.value }
    canvas.style.cursor = 'grabbing'
  }
}

function handleMouseMove(event: MouseEvent) {
  if (!canvas) return
  
  const rect = canvas.getBoundingClientRect()
  const screenX = event.clientX - rect.left
  const screenY = event.clientY - rect.top
  const canvasPos = screenToCanvas(screenX, screenY)
  
  if (draggingNode.value) {
    draggingNode.value.fx = canvasPos.x
    draggingNode.value.fy = canvasPos.y
    return
  }
  
  if (isDragging.value) {
    const dx = event.clientX - dragStart.value.x
    const dy = event.clientY - dragStart.value.y
    transform.value.x = lastTransform.value.x + dx
    transform.value.y = lastTransform.value.y + dy
    return
  }
  
  const node = findNodeAtPoint(canvasPos.x, canvasPos.y)
  hoveredNodeId.value = node ? node.id : null
  canvas.style.cursor = node ? 'pointer' : 'grab'
}

function handleMouseUp() {
  if (draggingNode.value) {
    if (simulation) {
      simulation.alphaTarget(0)
    }
    draggingNode.value.fx = null
    draggingNode.value.fy = null
    draggingNode.value = null
  }
  
  isDragging.value = false
  if (canvas) {
    canvas.style.cursor = 'grab'
  }
}

function handleWheel(event: WheelEvent) {
  event.preventDefault()
  
  if (!canvas) return
  
  const rect = canvas.getBoundingClientRect()
  const mouseX = event.clientX - rect.left
  const mouseY = event.clientY - rect.top
  
  const delta = event.deltaY > 0 ? 0.9 : 1.1
  const newK = Math.max(0.1, Math.min(4, transform.value.k * delta))
  const scaleChange = newK / transform.value.k
  
  transform.value.x = mouseX - scaleChange * (mouseX - transform.value.x)
  transform.value.y = mouseY - scaleChange * (mouseY - transform.value.y)
  transform.value.k = newK
}

function handleClick(event: MouseEvent) {
  if (isDragging.value || draggingNode.value) return
  
  if (!canvas) return
  
  const rect = canvas.getBoundingClientRect()
  const screenX = event.clientX - rect.left
  const screenY = event.clientY - rect.top
  const canvasPos = screenToCanvas(screenX, screenY)
  
  const node = findNodeAtPoint(canvasPos.x, canvasPos.y)
  
  if (node) {
    selectedNodeId.value = node.id
    emit('nodeClick', node)
  } else {
    selectedNodeId.value = null
  }
}

function render() {
  if (!ctx || !canvas) return
  
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  
  ctx.save()
  ctx.translate(transform.value.x, transform.value.y)
  ctx.scale(transform.value.k, transform.value.k)
  
  for (const edge of edgePositions) {
    const source = typeof edge.source === 'string' 
      ? nodePositions.find(n => n.id === edge.source)
      : edge.source
    const target = typeof edge.target === 'string'
      ? nodePositions.find(n => n.id === edge.target)
      : edge.target
    
    if (!source || !target) continue
    
    ctx.beginPath()
    ctx.moveTo(source.x, source.y)
    ctx.lineTo(target.x, target.y)
    ctx.strokeStyle = getLinkColor(edge)
    ctx.lineWidth = edge.isCircular ? 2 : 1
    ctx.globalAlpha = 0.6
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  
  for (const node of nodePositions) {
    const isHovered = hoveredNodeId.value === node.id
    const isSelected = selectedNodeId.value === node.id
    const radius = node.radius
    
    if (isSelected) {
      ctx.beginPath()
      ctx.arc(node.x, node.y, radius + 6, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(59, 130, 246, 0.2)'
      ctx.fill()
    }
    
    ctx.beginPath()
    ctx.arc(node.x, node.y, radius, 0, Math.PI * 2)
    ctx.fillStyle = getNodeColor(node)
    ctx.fill()
    
    ctx.strokeStyle = getNodeBorderColor(node)
    ctx.lineWidth = isHovered || isSelected ? 3 : 2
    ctx.stroke()
    
    if (radius >= 15) {
      ctx.fillStyle = '#374151'
      ctx.font = node.isDirect ? 'bold 10px sans-serif' : '10px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      
      const name = node.name.length > 12 
        ? node.name.substring(0, 12) + '...' 
        : node.name
      
      ctx.fillText(name, node.x, node.y - 4)
      
      if (radius >= 22) {
        ctx.fillStyle = '#6b7280'
        ctx.font = '8px sans-serif'
        ctx.fillText(node.version, node.x, node.y + 10)
      }
    }
  }
  
  ctx.restore()
  
  requestAnimationFrame(render)
}

function updateGraph() {
  if (!isInitialized.value) return

  if (props.nodes.length === 0) {
    nodePositions = []
    edgePositions = []
    return
  }

  if (simulation) {
    simulation.stop()
  }

  nodePositions = props.nodes.map(node => ({
    ...node,
    x: width.value / 2 + (Math.random() - 0.5) * 200,
    y: height.value / 2 + (Math.random() - 0.5) * 200,
    vx: 0,
    vy: 0,
    fx: null,
    fy: null,
    radius: getNodeRadius(node),
  }))

  edgePositions = props.edges.map(edge => ({
    ...edge,
  })) as EdgeWithPositions[]

  const nodeMap = new Map(nodePositions.map(n => [n.id, n]))
  edgePositions.forEach(edge => {
    if (typeof edge.source === 'string') {
      const sourceNode = nodeMap.get(edge.source)
      if (sourceNode) edge.source = sourceNode
    }
    if (typeof edge.target === 'string') {
      const targetNode = nodeMap.get(edge.target)
      if (targetNode) edge.target = targetNode
    }
  })

  const nodeCount = nodePositions.length
  const baseDistance = Math.max(120, Math.min(250, 800 / Math.sqrt(nodeCount)))
  const chargeStrength = Math.max(-800, Math.min(-200, -500 - nodeCount * 5))
  const collisionPadding = Math.max(8, Math.min(20, 10 + nodeCount * 0.1))

  simulation = d3.forceSimulation(nodePositions)
    .force('link', 
      d3.forceLink(edgePositions)
        .id((d: any) => d.id)
        .distance(baseDistance)
        .strength(0.3)
    )
    .force('charge', 
      d3.forceManyBody()
        .strength(chargeStrength)
        .distanceMax(Math.max(400, width.value / 2))
    )
    .force('center', 
      d3.forceCenter(width.value / 2, height.value / 2)
    )
    .force('collision', 
      d3.forceCollide()
        .radius((d: any) => (d as NodePosition).radius + collisionPadding)
        .strength(0.8)
        .iterations(2)
    )
    .force('x', 
      d3.forceX(width.value / 2).strength(0.05)
    )
    .force('y', 
      d3.forceY(height.value / 2).strength(0.05)
    )
    .alphaDecay(0.02)
    .velocityDecay(0.4)

  render()
}

function handleResize() {
  if (!containerRef.value) return
  
  const rect = containerRef.value.getBoundingClientRect()
  const oldWidth = width.value
  const oldHeight = height.value
  width.value = rect.width
  height.value = Math.max(500, rect.height)

  if (canvas) {
    canvas.width = width.value
    canvas.height = height.value
  }

  if (simulation && oldWidth !== width.value && oldHeight !== height.value) {
    simulation.force('center', d3.forceCenter(width.value / 2, height.value / 2))
    simulation.force('x', d3.forceX(width.value / 2).strength(0.1))
    simulation.force('y', d3.forceY(height.value / 2).strength(0.1))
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
      拖拽节点可重新定位 | 滚轮缩放 | 点击节点查看详情 | 拖拽空白区域平移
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
  overflow: hidden;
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
