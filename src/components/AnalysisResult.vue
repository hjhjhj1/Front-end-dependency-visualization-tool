<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AnalysisResult, OptimizationSuggestion } from '../types'

interface Props {
  analysis: AnalysisResult | null
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'export'): void
}>()

const activeTab = ref<'overview' | 'suggestions' | 'duplicates' | 'vulnerabilities'>('overview')

const stats = computed(() => {
  if (!props.analysis) return null
  
  return {
    totalPackages: props.analysis.nodes.length,
    directDependencies: props.analysis.directDependencies.length,
    devDependencies: props.analysis.devDependencies.length,
    transitiveDependencies: props.analysis.nodes.filter(n => !n.isDirect).length,
    circularDependencies: props.analysis.circularDependencies.length,
    outdatedPackages: props.analysis.outdatedPackages.length,
    deprecatedPackages: props.analysis.deprecatedPackages.length,
    vulnerablePackages: props.analysis.vulnerablePackages.length,
    duplicatePackages: Object.keys(props.analysis.duplicatePackages).length,
    totalSize: props.analysis.totalSize,
  }
})

const hasWarnings = computed(() => {
  if (!stats.value) return false
  return stats.value.circularDependencies > 0 ||
         stats.value.vulnerablePackages > 0 ||
         stats.value.deprecatedPackages > 0 ||
         stats.value.duplicatePackages > 0
})

const sortedSuggestions = computed(() => {
  if (!props.analysis) return []
  
  const priority = {
    'outdated': 0,
    'duplicate': 1,
    'replaceable': 2,
    'unused': 3,
  }
  
  return [...props.analysis.suggestions].sort((a, b) => {
    return (priority[a.type] || 99) - (priority[b.type] || 99)
  })
})

const suggestionTypeLabels: Record<OptimizationSuggestion['type'], string> = {
  unused: '未使用',
  duplicate: '重复安装',
  replaceable: '可替换',
  outdated: '过期/废弃',
}
</script>

<template>
  <div v-if="analysis" class="analysis-result">
    <div class="tabs">
      <button
        :class="['tab-btn', { active: activeTab === 'overview' }]"
        @click="activeTab = 'overview'"
      >
        概览
      </button>
      <button
        :class="['tab-btn', { active: activeTab === 'suggestions' }]"
        @click="activeTab = 'suggestions'"
      >
        优化建议
        <span v-if="sortedSuggestions.length > 0" class="tab-badge">
          {{ sortedSuggestions.length }}
        </span>
      </button>
      <button
        :class="['tab-btn', { active: activeTab === 'duplicates' }]"
        @click="activeTab = 'duplicates'"
      >
        重复安装
        <span v-if="stats && stats.duplicatePackages > 0" class="tab-badge">
          {{ stats.duplicatePackages }}
        </span>
      </button>
      <button
        :class="['tab-btn', { active: activeTab === 'vulnerabilities' }]"
        @click="activeTab = 'vulnerabilities'"
      >
        安全漏洞
        <span v-if="stats && stats.vulnerablePackages > 0" class="tab-badge danger">
          {{ stats.vulnerablePackages }}
        </span>
      </button>
    </div>
    
    <div class="tab-content">
      <div v-if="activeTab === 'overview' && stats" class="overview-content">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
              </svg>
              <span>总依赖数</span>
            </div>
            <div class="stat-value">{{ stats.totalPackages }}</div>
          </div>
          
          <div class="stat-card">
            <div class="stat-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                <line x1="18" y1="20" x2="18" y2="10"></line>
                <line x1="12" y1="20" x2="12" y2="4"></line>
                <line x1="6" y1="20" x2="6" y2="14"></line>
              </svg>
              <span>直接依赖</span>
            </div>
            <div class="stat-value">{{ stats.directDependencies }}</div>
          </div>
          
          <div class="stat-card">
            <div class="stat-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
              <span>开发依赖</span>
            </div>
            <div class="stat-value">{{ stats.devDependencies }}</div>
          </div>
          
          <div class="stat-card">
            <div class="stat-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <span>估算体积</span>
            </div>
            <div class="stat-value">{{ stats.totalSize }} KB</div>
          </div>
        </div>
        
        <div v-if="hasWarnings" class="warnings-summary">
          <h3>需要关注的问题</h3>
          <div class="warning-cards">
            <div v-if="stats.vulnerablePackages > 0" class="warning-card critical">
              <div class="warning-count">{{ stats.vulnerablePackages }}</div>
              <div class="warning-label">安全漏洞</div>
            </div>
            <div v-if="stats.deprecatedPackages > 0" class="warning-card warning">
              <div class="warning-count">{{ stats.deprecatedPackages }}</div>
              <div class="warning-label">已废弃包</div>
            </div>
            <div v-if="stats.circularDependencies > 0" class="warning-card warning">
              <div class="warning-count">{{ stats.circularDependencies }}</div>
              <div class="warning-label">循环依赖</div>
            </div>
            <div v-if="stats.duplicatePackages > 0" class="warning-card info">
              <div class="warning-count">{{ stats.duplicatePackages }}</div>
              <div class="warning-label">重复安装</div>
            </div>
          </div>
        </div>
        
        <div class="quick-actions">
          <button class="action-btn primary" @click="emit('export')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            导出优化后的 package.json
          </button>
        </div>
      </div>
      
      <div v-if="activeTab === 'suggestions'" class="suggestions-content">
        <div v-if="sortedSuggestions.length === 0" class="empty-list">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>
          </svg>
          <p>暂无优化建议，项目依赖状况良好！</p>
        </div>
        
        <div v-else class="suggestions-list">
          <div
            v-for="(suggestion, index) in sortedSuggestions"
            :key="index"
            :class="['suggestion-item', suggestion.type]"
          >
            <div class="suggestion-header">
              <span :class="['type-badge', suggestion.type]">
                {{ suggestionTypeLabels[suggestion.type] }}
              </span>
              <span class="package-name">{{ suggestion.packageName }}</span>
              <span v-if="suggestion.currentVersion" class="version">
                {{ suggestion.currentVersion }}
              </span>
            </div>
            <p class="suggestion-text">{{ suggestion.suggestion }}</p>
            <p class="suggestion-reason">{{ suggestion.reason }}</p>
          </div>
        </div>
      </div>
      
      <div v-if="activeTab === 'duplicates'" class="duplicates-content">
        <div v-if="Object.keys(analysis.duplicatePackages).length === 0" class="empty-list">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          <p>没有发现重复安装的包</p>
        </div>
        
        <div v-else class="duplicates-list">
          <div
            v-for="(versions, name) in analysis.duplicatePackages"
            :key="name"
            class="duplicate-item"
          >
            <div class="package-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
              <span class="package-name">{{ name }}</span>
            </div>
            <div class="versions-list">
              <span class="label">已安装版本:</span>
              <div class="versions">
                <span v-for="version in versions" :key="version" class="version-tag">
                  {{ version }}
                </span>
              </div>
            </div>
            <p class="hint">建议统一版本以减少打包体积</p>
          </div>
        </div>
      </div>
      
      <div v-if="activeTab === 'vulnerabilities'" class="vulnerabilities-content">
        <div v-if="stats?.vulnerablePackages === 0" class="empty-list">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
            <polyline points="22 4 12 14.01 9 11.01"></polyline>
          </svg>
          <p>未检测到已知安全漏洞</p>
        </div>
        
        <div v-else class="vulnerabilities-list">
          <div
            v-for="node in analysis.nodes.filter(n => n.hasVulnerability)"
            :key="node.id"
            class="vulnerability-item"
          >
            <div class="vuln-header">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span class="package-name">{{ node.name }}</span>
              <span class="version">{{ node.version }}</span>
            </div>
            <div class="vuln-details">
              <div
                v-for="vuln in node.vulnerabilities"
                :key="vuln.id"
                class="vuln-detail"
              >
                <span :class="['severity', vuln.severity]">
                  {{ vuln.severity.toUpperCase() }}
                </span>
                <span class="vuln-title">{{ vuln.title }}</span>
                <p class="vuln-info">影响版本: {{ vuln.affectedVersions }}</p>
                <p v-if="vuln.fixedVersion" class="vuln-fix">
                  已修复版本: {{ vuln.fixedVersion }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  
  <div v-else class="empty-state">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
      <circle cx="11" cy="11" r="8"></circle>
      <path d="M21 21l-4.35-4.35"></path>
    </svg>
    <p>上传 package-lock.json 文件进行分析</p>
  </div>
</template>

<style scoped>
.analysis-result {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tabs {
  display: flex;
  gap: 4px;
  padding: 8px;
  background-color: #f3f4f6;
  border-radius: 8px;
  margin-bottom: 16px;
}

.tab-btn {
  flex: 1;
  padding: 8px 12px;
  border: none;
  background: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.tab-btn:hover {
  background-color: #e5e7eb;
  color: #374151;
}

.tab-btn.active {
  background-color: #ffffff;
  color: #111827;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.tab-badge {
  padding: 1px 6px;
  background-color: #f59e0b;
  color: #fff;
  border-radius: 10px;
  font-size: 10px;
  font-weight: 600;
}

.tab-badge.danger {
  background-color: #ef4444;
}

.tab-content {
  flex: 1;
  overflow-y: auto;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin-bottom: 24px;
}

.stat-card {
  padding: 16px;
  background-color: #f9fafb;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}

.stat-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  color: #6b7280;
  font-size: 13px;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #111827;
}

.warnings-summary {
  margin-bottom: 24px;
}

.warnings-summary h3 {
  margin: 0 0 12px 0;
  font-size: 14px;
  font-weight: 600;
  color: #374151;
}

.warning-cards {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.warning-card {
  padding: 16px;
  border-radius: 8px;
  text-align: center;
}

.warning-card.critical {
  background-color: #fef2f2;
  border: 1px solid #fecaca;
}

.warning-card.warning {
  background-color: #fffbeb;
  border: 1px solid #fed7aa;
}

.warning-card.info {
  background-color: #eff6ff;
  border: 1px solid #bfdbfe;
}

.warning-count {
  font-size: 28px;
  font-weight: 700;
  margin-bottom: 4px;
}

.warning-card.critical .warning-count {
  color: #dc2626;
}

.warning-card.warning .warning-count {
  color: #d97706;
}

.warning-card.info .warning-count {
  color: #2563eb;
}

.warning-label {
  font-size: 12px;
  color: #6b7280;
}

.quick-actions {
  display: flex;
  justify-content: center;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 24px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn.primary {
  background-color: #3b82f6;
  color: #fff;
}

.action-btn.primary:hover {
  background-color: #2563eb;
}

.empty-list {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  color: #9ca3af;
  gap: 12px;
}

.empty-list p {
  margin: 0;
  font-size: 14px;
}

.suggestions-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.suggestion-item {
  padding: 16px;
  border-radius: 8px;
  border-left: 4px solid;
}

.suggestion-item.outdated {
  background-color: #fef2f2;
  border-left-color: #ef4444;
}

.suggestion-item.duplicate {
  background-color: #fffbeb;
  border-left-color: #f59e0b;
}

.suggestion-item.replaceable {
  background-color: #f0fdf4;
  border-left-color: #22c55e;
}

.suggestion-item.unused {
  background-color: #f3f4f6;
  border-left-color: #9ca3af;
}

.suggestion-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.type-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.suggestion-item.outdated .type-badge {
  background-color: #fee2e2;
  color: #991b1b;
}

.suggestion-item.duplicate .type-badge {
  background-color: #fef3c7;
  color: #92400e;
}

.suggestion-item.replaceable .type-badge {
  background-color: #dcfce7;
  color: #166534;
}

.suggestion-item.unused .type-badge {
  background-color: #e5e7eb;
  color: #4b5563;
}

.package-name {
  font-weight: 600;
  color: #111827;
}

.version {
  font-size: 12px;
  color: #6b7280;
  font-family: monospace;
}

.suggestion-text {
  margin: 0 0 4px 0;
  font-size: 14px;
  color: #374151;
  font-weight: 500;
}

.suggestion-reason {
  margin: 0;
  font-size: 13px;
  color: #6b7280;
}

.duplicates-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.duplicate-item {
  padding: 16px;
  background-color: #fffbeb;
  border: 1px solid #fed7aa;
  border-radius: 8px;
}

.package-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  color: #92400e;
}

.versions-list {
  margin-bottom: 8px;
}

.versions-list .label {
  font-size: 12px;
  color: #6b7280;
  margin-right: 8px;
}

.versions {
  display: inline-flex;
  gap: 8px;
  flex-wrap: wrap;
}

.version-tag {
  padding: 2px 8px;
  background-color: #fef3c7;
  border-radius: 4px;
  font-size: 12px;
  font-family: monospace;
  color: #92400e;
}

.hint {
  margin: 0;
  font-size: 12px;
  color: #92400e;
  font-style: italic;
}

.vulnerabilities-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vulnerability-item {
  padding: 16px;
  background-color: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
}

.vuln-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  color: #991b1b;
}

.vuln-details {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vuln-detail {
  padding: 12px;
  background-color: #fee2e2;
  border-radius: 6px;
}

.vuln-title {
  font-size: 13px;
  font-weight: 600;
  color: #7f1d1d;
  margin-left: 8px;
}

.vuln-info,
.vuln-fix {
  margin: 4px 0 0 0;
  font-size: 12px;
  color: #4b5563;
}

.severity {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  color: #fff;
}

.severity.critical {
  background-color: #7f1d1d;
}

.severity.high {
  background-color: #b91c1c;
}

.severity.medium {
  background-color: #d97706;
}

.severity.low {
  background-color: #059669;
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
