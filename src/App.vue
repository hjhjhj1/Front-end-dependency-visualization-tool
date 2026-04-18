<script setup lang="ts">
import { ref, computed } from 'vue'
import type {
  PackageLockJson,
  PackageJson,
  DependencyNode,
  AnalysisResult,
} from './types'
import { parsePackageLock } from './utils/parser'
import { analyzeDependencies } from './utils/analyzer'
import {
  generateOptimizedPackageJson,
  downloadPackageJson,
  generateAnalysisReport,
  downloadReport,
} from './utils/exporter'
import FileUploader from './components/FileUploader.vue'
import DependencyGraph from './components/DependencyGraph.vue'
import NodeDetail from './components/NodeDetail.vue'
import AnalysisResultComponent from './components/AnalysisResult.vue'

const packageLock = ref<PackageLockJson | null>(null)
const packageJson = ref<PackageJson | null>(null)
const parsedNodes = ref<DependencyNode[]>([])
const parsedEdges = ref<{ source: string; target: string; isCircular: boolean }[]>([])
const directDependencies = ref<string[]>([])
const devDependencies = ref<string[]>([])
const analysisResult = ref<AnalysisResult | null>(null)
const selectedNode = ref<DependencyNode | null>(null)
const errorMessage = ref<string>('')
const isAnalyzing = ref(false)
const analysisProgress = ref('')

const hasData = computed(() => {
  return packageLock.value !== null
})

const hasAnalysis = computed(() => {
  return analysisResult.value !== null
})

const activeView = ref<'upload' | 'visualize'>('upload')

function handleFileUploaded(data: { packageLock: PackageLockJson; packageJson?: PackageJson }) {
  errorMessage.value = ''
  packageLock.value = data.packageLock
  packageJson.value = data.packageJson || null
  
  try {
    const parsed = parsePackageLock(data.packageLock, data.packageJson)
    parsedNodes.value = parsed.nodes
    parsedEdges.value = parsed.edges as unknown as { source: string; target: string; isCircular: boolean }[]
    directDependencies.value = parsed.directDependencies
    devDependencies.value = parsed.devDependencies
    activeView.value = 'visualize'
    
    startAnalysis()
  } catch (error) {
    errorMessage.value = '解析 package-lock.json 文件时出错'
    console.error(error)
  }
}

function handleFileError(message: string) {
  errorMessage.value = message
}

async function startAnalysis() {
  if (parsedNodes.value.length === 0) return
  
  isAnalyzing.value = true
  analysisProgress.value = '正在分析依赖关系...'
  
  try {
    analysisProgress.value = '检测循环依赖...'
    await new Promise(resolve => setTimeout(resolve, 200))
    
    analysisProgress.value = '检查安全漏洞...'
    await new Promise(resolve => setTimeout(resolve, 200))
    
    analysisProgress.value = '获取最新版本信息...'
    
    const result = await analyzeDependencies(
      parsedNodes.value,
      parsedEdges.value,
      directDependencies.value,
      devDependencies.value,
      packageJson.value || undefined
    )
    
    analysisResult.value = result
    parsedNodes.value = result.nodes
    parsedEdges.value = result.edges as unknown as { source: string; target: string; isCircular: boolean }[]
    analysisProgress.value = ''
  } catch (error) {
    console.error('分析过程中出错:', error)
    errorMessage.value = '分析过程中出现错误'
  } finally {
    isAnalyzing.value = false
  }
}

function handleNodeClick(node: DependencyNode) {
  selectedNode.value = node
}

function handleCloseNodeDetail() {
  selectedNode.value = null
}

function handleExportPackageJson() {
  if (!packageJson.value || !analysisResult.value) return
  
  const optimized = generateOptimizedPackageJson(
    packageJson.value,
    analysisResult.value
  )
  downloadPackageJson(optimized)
}

function handleExportReport() {
  if (!analysisResult.value) return
  
  const report = generateAnalysisReport(
    analysisResult.value,
    packageJson.value || undefined
  )
  downloadReport(report)
}

function resetUpload() {
  packageLock.value = null
  packageJson.value = null
  parsedNodes.value = []
  parsedEdges.value = []
  directDependencies.value = []
  devDependencies.value = []
  analysisResult.value = null
  selectedNode.value = null
  errorMessage.value = ''
  activeView.value = 'upload'
}
</script>

<template>
  <div class="app-container">
    <header class="app-header">
      <div class="header-left">
        <div class="logo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="28" height="28">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="2" y1="12" x2="22" y2="12"></line>
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
          </svg>
        </div>
        <div class="header-title">
          <h1>依赖可视化工具</h1>
          <p class="subtitle">分析 npm 项目依赖关系</p>
        </div>
      </div>
      
      <div v-if="hasData" class="header-actions">
        <button v-if="hasAnalysis" class="action-btn secondary" @click="handleExportReport">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
          </svg>
          导出报告
        </button>
        <button class="action-btn secondary" @click="resetUpload">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <polyline points="23 4 23 10 17 10"></polyline>
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
          </svg>
          重新上传
        </button>
      </div>
    </header>
    
    <main class="app-main">
      <div v-if="errorMessage" class="error-banner">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
        <span>{{ errorMessage }}</span>
        <button class="close-error" @click="errorMessage = ''">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      
      <div v-if="activeView === 'upload'" class="upload-section">
        <div class="upload-info">
          <h2>开始分析您的项目依赖</h2>
          <p>上传 package-lock.json 文件以获取完整的依赖关系分析</p>
        </div>
        
        <FileUploader
          @uploaded="handleFileUploaded"
          @error="handleFileError"
        />
        
        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon" style="background-color: #dbeafe; color: #1e40af;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            <h3>循环依赖检测</h3>
            <p>自动检测并标记循环依赖关系，帮助您重构代码</p>
          </div>
          
          <div class="feature-card">
            <div class="feature-icon" style="background-color: #fee2e2; color: #991b1b;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                <line x1="12" y1="9" x2="12" y2="13"></line>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            </div>
            <h3>安全漏洞扫描</h3>
            <p>对照已知漏洞库，标记存在安全风险的依赖包</p>
          </div>
          
          <div class="feature-card">
            <div class="feature-icon" style="background-color: #fffbeb; color: #92400e;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </div>
            <h3>版本检查</h3>
            <p>对比 npm 最新版本，标记过期和废弃的依赖包</p>
          </div>
          
          <div class="feature-card">
            <div class="feature-icon" style="background-color: #f0fdf4; color: #166534;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </div>
            <h3>优化导出</h3>
            <p>导出优化后的 package.json，包含版本统一建议</p>
          </div>
        </div>
      </div>
      
      <div v-else class="visualize-section">
        <div v-if="isAnalyzing" class="analysis-overlay">
          <div class="analysis-content">
            <div class="spinner large"></div>
            <p class="progress-text">{{ analysisProgress }}</p>
          </div>
        </div>
        
        <div class="main-content">
          <div class="left-panel">
            <div class="panel-header">
              <h2>依赖关系图</h2>
              <div v-if="hasAnalysis" class="stats-badge">
                <span>{{ parsedNodes.length }} 个依赖</span>
              </div>
            </div>
            <div class="graph-container">
              <DependencyGraph
                :nodes="parsedNodes"
                :edges="parsedEdges"
                @node-click="handleNodeClick"
              />
            </div>
          </div>
          
          <div class="right-panel">
            <div class="panel-section detail-section">
              <div class="panel-header">
                <h3>包详情</h3>
              </div>
              <div class="detail-container">
                <NodeDetail :node="selectedNode" @close="handleCloseNodeDetail" />
              </div>
            </div>
            
            <div class="panel-section analysis-section">
              <div class="panel-header">
                <h3>分析结果</h3>
              </div>
              <div class="analysis-container">
                <AnalysisResultComponent
                  :analysis="analysisResult"
                  @export="handleExportPackageJson"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.app-container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.app-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 24px;
  background-color: var(--bg-primary);
  border-bottom: 1px solid var(--border-color);
  box-shadow: var(--shadow-sm);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.logo {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
  border-radius: var(--radius-lg);
  color: white;
}

.header-title h1 {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 2px;
}

.subtitle {
  font-size: 13px;
  color: var(--text-tertiary);
}

.header-actions {
  display: flex;
  gap: 12px;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  font-size: 14px;
  font-weight: 500;
  transition: all var(--transition-fast);
  border: none;
}

.action-btn.primary {
  background-color: var(--primary-color);
  color: white;
}

.action-btn.primary:hover {
  background-color: var(--primary-hover);
}

.action-btn.secondary {
  background-color: var(--bg-tertiary);
  color: var(--text-secondary);
}

.action-btn.secondary:hover {
  background-color: var(--border-hover);
}

.app-main {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.error-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 24px;
  background-color: #fef2f2;
  border-bottom: 1px solid #fecaca;
  color: #991b1b;
}

.error-banner span {
  flex: 1;
}

.close-error {
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;
  border-radius: var(--radius-sm);
  color: #991b1b;
}

.close-error:hover {
  background-color: #fee2e2;
}

.upload-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  overflow-y: auto;
}

.upload-info {
  text-align: center;
  margin-bottom: 32px;
}

.upload-info h2 {
  font-size: 28px;
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--text-primary);
}

.upload-info p {
  font-size: 16px;
  color: var(--text-tertiary);
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24px;
  margin-top: 48px;
  max-width: 900px;
}

.feature-card {
  text-align: center;
  padding: 24px 16px;
  background-color: var(--bg-primary);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-color);
  transition: all var(--transition-normal);
}

.feature-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-md);
}

.feature-icon {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-lg);
  margin: 0 auto 16px;
}

.feature-card h3 {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 8px;
  color: var(--text-primary);
}

.feature-card p {
  font-size: 13px;
  color: var(--text-tertiary);
  line-height: 1.5;
}

.visualize-section {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
}

.analysis-overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(255, 255, 255, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.analysis-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid var(--border-color);
  border-top-color: var(--primary-color);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.spinner.large {
  width: 64px;
  height: 64px;
  border-width: 4px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.progress-text {
  font-size: 16px;
  color: var(--text-secondary);
  font-weight: 500;
}

.main-content {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 16px 24px;
  overflow: hidden;
}

.left-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: var(--bg-primary);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-color);
  overflow: hidden;
}

.right-panel {
  width: 400px;
  min-width: 400px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.panel-header h2,
.panel-header h3 {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
}

.stats-badge {
  padding: 4px 12px;
  background-color: var(--bg-tertiary);
  border-radius: var(--radius-sm);
  font-size: 12px;
  color: var(--text-tertiary);
}

.graph-container {
  flex: 1;
  padding: 16px;
  min-height: 0;
}

.panel-section {
  display: flex;
  flex-direction: column;
  background-color: var(--bg-primary);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border-color);
  overflow: hidden;
}

.detail-section {
  flex: 1;
  min-height: 0;
}

.analysis-section {
  flex: 1.5;
  min-height: 0;
}

.detail-container,
.analysis-container {
  flex: 1;
  padding: 16px;
  min-height: 0;
  overflow-y: auto;
}

@media (max-width: 1200px) {
  .features-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  
  .main-content {
    flex-direction: column;
  }
  
  .right-panel {
    width: 100%;
    min-width: 100%;
    flex-direction: row;
  }
  
  .panel-section {
    flex: 1;
  }
}

@media (max-width: 768px) {
  .app-header {
    padding: 12px 16px;
  }
  
  .header-title h1 {
    font-size: 18px;
  }
  
  .features-grid {
    grid-template-columns: 1fr;
  }
  
  .right-panel {
    flex-direction: column;
  }
}
</style>
