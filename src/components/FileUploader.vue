<script setup lang="ts">
import { ref } from 'vue'
import type { PackageLockJson, PackageJson } from '../types'

const emit = defineEmits<{
  (e: 'uploaded', data: { packageLock: PackageLockJson; packageJson?: PackageJson }): void
  (e: 'error', message: string): void
}>()

const isDragging = ref(false)
const selectedFile = ref<File | null>(null)
const isLoading = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

function triggerFileInput() {
  if (fileInputRef.value) {
    fileInputRef.value.click()
  }
}

function handleDragOver(event: DragEvent) {
  event.preventDefault()
  event.stopPropagation()
  isDragging.value = true
}

function handleDragLeave(event: DragEvent) {
  event.preventDefault()
  event.stopPropagation()
  isDragging.value = false
}

function handleDrop(event: DragEvent) {
  event.preventDefault()
  event.stopPropagation()
  isDragging.value = false

  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    handleFiles(files)
  }
}

function handleFileInput(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files
  if (files && files.length > 0) {
    handleFiles(files)
    input.value = ''
  }
}

async function handleFiles(files: FileList) {
  isLoading.value = true
  selectedFile.value = null

  let packageLockFile: File | null = null
  let packageJsonFile: File | null = null

  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    if (file.name === 'package-lock.json') {
      packageLockFile = file
    } else if (file.name === 'package.json') {
      packageJsonFile = file
    }
  }

  if (!packageLockFile) {
    emit('error', '请上传 package-lock.json 文件')
    isLoading.value = false
    return
  }

  try {
    const packageLockText = await readFileAsText(packageLockFile)
    const packageLock = JSON.parse(packageLockText) as PackageLockJson

    let packageJson: PackageJson | undefined
    if (packageJsonFile) {
      const packageJsonText = await readFileAsText(packageJsonFile)
      packageJson = JSON.parse(packageJsonText) as PackageJson
    }

    selectedFile.value = packageLockFile
    emit('uploaded', { packageLock, packageJson })
  } catch (error) {
    emit('error', '文件解析失败，请确保文件格式正确')
  } finally {
    isLoading.value = false
  }
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve(reader.result as string)
    }
    reader.onerror = () => {
      reject(reader.error)
    }
    reader.readAsText(file)
  })
}
</script>

<template>
  <div class="uploader-container">
    <div
      class="upload-area"
      :class="{ 'dragging': isDragging, 'has-file': selectedFile }"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
      @click="triggerFileInput"
    >
      <input
        ref="fileInputRef"
        type="file"
        accept=".json,package-lock.json,package.json"
        multiple
        style="display: none"
        @change="handleFileInput"
      />
      
      <div v-if="isLoading" class="loading-content">
        <div class="spinner"></div>
        <p>解析文件中...</p>
      </div>
      
      <div v-else-if="selectedFile" class="success-content">
        <svg class="success-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
          <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        <p>文件已上传: {{ selectedFile.name }}</p>
        <p class="hint">点击或拖拽上传新文件</p>
      </div>
      
      <div v-else class="empty-content">
        <svg class="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="17 8 12 3 7 8"></polyline>
          <line x1="12" y1="3" x2="12" y2="15"></line>
        </svg>
        <p>拖拽 package-lock.json 文件到此处</p>
        <p class="hint">或点击选择文件</p>
        <p class="info">支持同时上传 package-lock.json 和 package.json</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.uploader-container {
  width: 100%;
  max-width: 600px;
  margin: 0 auto;
}

.upload-area {
  border: 2px dashed #d1d5db;
  border-radius: 12px;
  padding: 60px 40px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s ease;
  background-color: #f9fafb;
}

.upload-area:hover,
.upload-area.dragging {
  border-color: #3b82f6;
  background-color: #eff6ff;
}

.upload-area.has-file {
  border-color: #10b981;
  background-color: #ecfdf5;
}

.empty-content,
.success-content,
.loading-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.upload-icon,
.success-icon {
  width: 48px;
  height: 48px;
  color: #6b7280;
  margin-bottom: 8px;
}

.success-icon {
  color: #10b981;
}

p {
  margin: 0;
  font-size: 16px;
  color: #374151;
}

.hint {
  font-size: 14px;
  color: #6b7280;
}

.info {
  font-size: 12px;
  color: #9ca3af;
  margin-top: 8px;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #e5e7eb;
  border-top-color: #3b82f6;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
