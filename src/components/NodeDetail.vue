<script setup lang="ts">
import { computed } from 'vue'
import type { DependencyNode } from '../types'

interface Props {
  node: DependencyNode | null
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'close'): void
}>()

const statusBadges = computed(() => {
  const badges: { text: string; class: string }[] = []
  
  if (props.node) {
    if (props.node.isDirect) {
      badges.push({ text: '直接依赖', class: 'badge-direct' })
    }
    if (props.node.isDev) {
      badges.push({ text: '开发依赖', class: 'badge-dev' })
    }
    if (props.node.isDeprecated) {
      badges.push({ text: '已废弃', class: 'badge-deprecated' })
    }
    if (props.node.hasVulnerability) {
      badges.push({ text: '有漏洞', class: 'badge-vulnerability' })
    }
    if (props.node.circularDependencies.length > 0) {
      badges.push({ text: '循环依赖', class: 'badge-circular' })
    }
  }
  
  return badges
})

const hasWarnings = computed(() => {
  if (!props.node) return false
  return props.node.isDeprecated || 
         props.node.hasVulnerability || 
         props.node.circularDependencies.length > 0
})
</script>

<template>
  <div v-if="node" class="node-detail">
    <div class="detail-header">
      <h3 class="package-name">{{ node.name }}</h3>
      <button class="close-btn" @click="emit('close')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>
    
    <div class="badges">
      <span v-for="badge in statusBadges" :key="badge.text" :class="['badge', badge.class]">
        {{ badge.text }}
      </span>
    </div>
    
    <div class="detail-content">
      <div class="detail-item">
        <span class="label">当前版本</span>
        <span class="value">{{ node.version }}</span>
      </div>
      
      <div v-if="node.latestVersion" class="detail-item">
        <span class="label">最新版本</span>
        <span :class="['value', node.version !== node.latestVersion ? 'outdated' : '']">
          {{ node.latestVersion }}
          <span v-if="node.version !== node.latestVersion" class="update-badge">可更新</span>
        </span>
      </div>
      
      <div class="detail-item">
        <span class="label">估算体积</span>
        <span class="value">{{ node.size }} KB</span>
      </div>
    </div>
    
    <div v-if="hasWarnings" class="warnings-section">
      <h4 class="section-title">警告信息</h4>
      
      <div v-if="node.hasVulnerability" class="warning-item critical">
        <div class="warning-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span>安全漏洞</span>
        </div>
        <div class="warning-details">
          <div v-for="vuln in node.vulnerabilities" :key="vuln.id" class="vuln-item">
            <span :class="['severity', vuln.severity]">{{ vuln.severity.toUpperCase() }}</span>
            <span class="vuln-title">{{ vuln.title }}</span>
            <p class="vuln-desc">影响版本: {{ vuln.affectedVersions }}</p>
            <p v-if="vuln.fixedVersion" class="vuln-fix">已修复版本: {{ vuln.fixedVersion }}</p>
          </div>
        </div>
      </div>
      
      <div v-if="node.isDeprecated" class="warning-item warning">
        <div class="warning-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
            <line x1="12" y1="9" x2="12" y2="13"></line>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
          <span>已废弃</span>
        </div>
        <p class="warning-text">该包已被作者标记为废弃，建议寻找替代方案</p>
      </div>
      
      <div v-if="node.circularDependencies.length > 0" class="warning-item warning">
        <div class="warning-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
          <span>循环依赖</span>
        </div>
        <div class="circular-list">
          <span>循环依赖于: </span>
          <span v-for="(dep, index) in node.circularDependencies" :key="dep" class="circular-dep">
            {{ dep }}<span v-if="index < node.circularDependencies.length - 1">, </span>
          </span>
        </div>
      </div>
    </div>
  </div>
  
  <div v-else class="empty-state">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" y1="16" x2="12" y2="12"></line>
      <line x1="12" y1="8" x2="12.01" y2="8"></line>
    </svg>
    <p>点击图表中的节点查看详细信息</p>
  </div>
</template>

<style scoped>
.node-detail {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.package-name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #111827;
}

.close-btn {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  color: #6b7280;
  transition: all 0.2s;
}

.close-btn:hover {
  background-color: #f3f4f6;
  color: #374151;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}

.badge {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.badge-direct {
  background-color: #dbeafe;
  color: #1e40af;
}

.badge-dev {
  background-color: #ede9fe;
  color: #5b21b6;
}

.badge-deprecated {
  background-color: #fef3c7;
  color: #92400e;
}

.badge-vulnerability {
  background-color: #fee2e2;
  color: #991b1b;
}

.badge-circular {
  background-color: #ffedd5;
  color: #9a3412;
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 24px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.label {
  font-size: 12px;
  color: #6b7280;
  font-weight: 500;
}

.value {
  font-size: 14px;
  color: #111827;
  font-weight: 500;
}

.value.outdated {
  color: #dc2626;
}

.update-badge {
  margin-left: 8px;
  padding: 2px 6px;
  background-color: #fef3c7;
  color: #92400e;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.warnings-section {
  flex: 1;
  overflow-y: auto;
}

.section-title {
  margin: 0 0 12px 0;
  font-size: 14px;
  font-weight: 600;
  color: #374151;
}

.warning-item {
  margin-bottom: 16px;
  padding: 12px;
  border-radius: 8px;
}

.warning-item.critical {
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.warning-item.warning {
  background-color: #fffbeb;
  border: 1px solid #fed7aa;
}

.warning-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-weight: 600;
}

.warning-item.critical .warning-header {
  color: #991b1b;
}

.warning-item.warning .warning-header {
  color: #92400e;
}

.warning-text {
  margin: 0;
  font-size: 13px;
  color: #4b5563;
}

.warning-details {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vuln-item {
  padding: 10px;
  background-color: #fee2e2;
  border-radius: 6px;
}

.severity {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  margin-right: 8px;
}

.severity.critical {
  background-color: #7f1d1d;
  color: #fff;
}

.severity.high {
  background-color: #b91c1c;
  color: #fff;
}

.severity.medium {
  background-color: #d97706;
  color: #fff;
}

.severity.low {
  background-color: #059669;
  color: #fff;
}

.vuln-title {
  font-size: 13px;
  font-weight: 600;
  color: #7f1d1d;
}

.vuln-desc,
.vuln-fix {
  margin: 4px 0 0 0;
  font-size: 12px;
  color: #4b5563;
}

.circular-list {
  font-size: 13px;
  color: #4b5563;
}

.circular-dep {
  font-weight: 600;
  color: #92400e;
}

.empty-state {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  gap: 12px;
}

.empty-state p {
  margin: 0;
  font-size: 14px;
}
</style>
