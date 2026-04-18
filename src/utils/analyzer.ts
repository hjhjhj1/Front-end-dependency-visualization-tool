import type {
  DependencyNode,
  DependencyEdge,
  Vulnerability,
  OptimizationSuggestion,
  AnalysisResult,
  PackageJson,
} from '../types'
import * as semver from 'semver'
import axios from 'axios'

const KNOWN_VULNERABILITIES: Record<string, Vulnerability[]> = {
  'lodash': [
    {
      id: 'CVE-2021-23337',
      severity: 'high',
      title: 'Prototype Pollution in lodash',
      affectedVersions: '<4.17.21',
      fixedVersion: '4.17.21',
    },
  ],
  'axios': [
    {
      id: 'CVE-2023-45857',
      severity: 'medium',
      title: 'Axios Cross-Site Request Forgery Vulnerability',
      affectedVersions: '<0.28.0 || >=1.0.0 <1.6.0',
      fixedVersion: '0.28.0, 1.6.0',
    },
  ],
  'jsonwebtoken': [
    {
      id: 'CVE-2022-23529',
      severity: 'high',
      title: 'jsonwebtoken vulnerable to Authentication Bypass',
      affectedVersions: '<9.0.0',
      fixedVersion: '9.0.0',
    },
  ],
  'minimatch': [
    {
      id: 'CVE-2022-3517',
      severity: 'high',
      title: 'Regular Expression Denial of Service in minimatch',
      affectedVersions: '<3.0.5',
      fixedVersion: '3.0.5',
    },
  ],
}

export function detectCircularDependencies(
  nodes: DependencyNode[],
  edges: DependencyEdge[]
): string[][] {
  const adjacencyList: Map<string, string[]> = new Map()
  const circularPaths: string[][] = []
  const visited: Set<string> = new Set()
  const recursionStack: Map<string, number> = new Map()

  for (const node of nodes) {
    adjacencyList.set(node.id, [])
  }

  for (const edge of edges) {
    const sourceId = typeof edge.source === 'string' ? edge.source : edge.source.id
    const targetId = typeof edge.target === 'string' ? edge.target : edge.target.id
    const targets = adjacencyList.get(sourceId)
    if (targets) {
      targets.push(targetId)
    }
  }

  function dfs(nodeId: string, path: string[]) {
    if (recursionStack.has(nodeId)) {
      const startIndex = recursionStack.get(nodeId)!
      const circularPath = path.slice(startIndex)
      circularPath.push(nodeId)
      
      const normalizedPath = normalizeCircularPath(circularPath)
      if (!isDuplicatePath(circularPaths, normalizedPath)) {
        circularPaths.push(normalizedPath)
      }
      return
    }

    if (visited.has(nodeId)) {
      return
    }

    visited.add(nodeId)
    recursionStack.set(nodeId, path.length)
    path.push(nodeId)

    const neighbors = adjacencyList.get(nodeId) || []
    for (const neighbor of neighbors) {
      dfs(neighbor, [...path])
    }

    recursionStack.delete(nodeId)
    path.pop()
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      dfs(node.id, [])
    }
  }

  return circularPaths
}

function normalizeCircularPath(path: string[]): string[] {
  if (path.length < 2) return path
  
  const minIndex = path.indexOf(path.reduce((min, val) => val < min ? val : min, path[0]))
  const normalized = [...path.slice(minIndex, -1), ...path.slice(0, minIndex)]
  return normalized
}

function isDuplicatePath(existingPaths: string[][], newPath: string[]): boolean {
  for (const existing of existingPaths) {
    if (existing.length !== newPath.length) continue
    
    const doubled = [...existing, ...existing]
    for (let i = 0; i < existing.length; i++) {
      const slice = doubled.slice(i, i + newPath.length)
      if (JSON.stringify(slice) === JSON.stringify(newPath)) {
        return true
      }
    }
  }
  return false
}

export function detectDuplicatePackages(nodes: DependencyNode[]): Record<string, string[]> {
  const packageVersions: Map<string, string[]> = new Map()

  for (const node of nodes) {
    if (!packageVersions.has(node.name)) {
      packageVersions.set(node.name, [])
    }
    const versions = packageVersions.get(node.name)!
    if (!versions.includes(node.version)) {
      versions.push(node.version)
    }
  }

  const duplicates: Record<string, string[]> = {}
  for (const [name, versions] of packageVersions.entries()) {
    if (versions.length > 1) {
      duplicates[name] = versions
    }
  }

  return duplicates
}

export function checkPackageVulnerabilities(
  nodes: DependencyNode[]
): { vulnerablePackages: string[]; nodeVulnerabilities: Map<string, Vulnerability[]> } {
  const vulnerablePackages: string[] = []
  const nodeVulnerabilities: Map<string, Vulnerability[]> = new Map()

  for (const node of nodes) {
    const vulnerabilities = KNOWN_VULNERABILITIES[node.name]
    if (vulnerabilities) {
      const matchedVulns: Vulnerability[] = []
      
      for (const vuln of vulnerabilities) {
        try {
          if (semver.satisfies(node.version, vuln.affectedVersions)) {
            matchedVulns.push(vuln)
          }
        } catch (e) {
          // Ignore invalid semver
        }
      }

      if (matchedVulns.length > 0) {
        vulnerablePackages.push(node.id)
        nodeVulnerabilities.set(node.id, matchedVulns)
      }
    }
  }

  return { vulnerablePackages, nodeVulnerabilities }
}

export async function checkLatestVersions(
  nodes: DependencyNode[]
): Promise<{ outdatedPackages: string[]; deprecatedPackages: string[]; latestVersions: Map<string, string> }> {
  const outdatedPackages: string[] = []
  const deprecatedPackages: string[] = []
  const latestVersions: Map<string, string> = new Map()

  const uniquePackages = new Set<string>()
  for (const node of nodes) {
    uniquePackages.add(node.name)
  }

  for (const pkgName of uniquePackages) {
    try {
      const response = await axios.get(`https://registry.npmjs.org/${encodeURIComponent(pkgName)}`, {
        timeout: 5000,
      })
      
      const data = response.data
      const latestVersion = data['dist-tags']?.latest
      
      if (latestVersion) {
        latestVersions.set(pkgName, latestVersion)
        
        const nodesWithName = nodes.filter(n => n.name === pkgName)
        for (const node of nodesWithName) {
          try {
            const currentVersion = node.version.replace(/^[\^~]/, '')
            if (semver.lt(currentVersion, latestVersion)) {
              if (!outdatedPackages.includes(node.id)) {
                outdatedPackages.push(node.id)
              }
            }
          } catch (e) {
            // Ignore version comparison errors
          }
        }
      }

      if (data.deprecated) {
        const nodesWithName = nodes.filter(n => n.name === pkgName)
        for (const node of nodesWithName) {
          if (!deprecatedPackages.includes(node.id)) {
            deprecatedPackages.push(node.id)
          }
        }
      }
    } catch (error) {
      // Silently handle network errors
      console.warn(`Failed to fetch package info for ${pkgName}`)
    }
  }

  return { outdatedPackages, deprecatedPackages, latestVersions }
}

export function generateOptimizationSuggestions(
  nodes: DependencyNode[],
  _edges: DependencyEdge[],
  circularDependencies: string[][],
  duplicatePackages: Record<string, string[]>,
  outdatedPackages: string[],
  vulnerablePackages: string[],
  _packageJson?: PackageJson
): OptimizationSuggestion[] {
  const suggestions: OptimizationSuggestion[] = []

  for (const [pkgName, versions] of Object.entries(duplicatePackages)) {
    suggestions.push({
      type: 'duplicate',
      packageName: pkgName,
      currentVersion: versions.join(', '),
      suggestion: `建议统一 ${pkgName} 版本以减少打包体积`,
      reason: `该包被安装了 ${versions.length} 次不同版本 (${versions.join(', ')})，可能导致打包体积增大`,
    })
  }

  for (const nodeId of vulnerablePackages) {
    const node = nodes.find(n => n.id === nodeId)
    if (node) {
      suggestions.push({
        type: 'outdated',
        packageName: node.name,
        currentVersion: node.version,
        suggestion: '建议升级到安全版本',
        reason: '该包存在已知安全漏洞',
      })
    }
  }

  for (const nodeId of outdatedPackages) {
    const node = nodes.find(n => n.id === nodeId)
    if (node && !vulnerablePackages.includes(nodeId)) {
      suggestions.push({
        type: 'outdated',
        packageName: node.name,
        currentVersion: node.version,
        suggestion: '建议检查是否需要升级到最新版本',
        reason: '该包有可用的更新版本',
      })
    }
  }

  if (circularDependencies.length > 0) {
    for (const cycle of circularDependencies) {
      const packageNames = cycle.map(id => id.split('@')[0]).join(' → ')
      suggestions.push({
        type: 'replaceable',
        packageName: cycle[0].split('@')[0],
        currentVersion: '',
        suggestion: '建议重构代码以消除循环依赖',
        reason: `检测到循环依赖: ${packageNames}`,
      })
    }
  }

  const REPLACABLE_PACKAGES: Record<string, { alternative: string; reason: string }> = {
    'lodash': {
      alternative: 'lodash-es 或直接使用 ES6+ 特性',
      reason: '现代 JavaScript 支持很多 lodash 的功能，lodash-es 支持 tree-shaking',
    },
    'moment': {
      alternative: 'dayjs 或 date-fns',
      reason: 'moment 已停止维护，体积较大',
    },
  }

  for (const node of nodes) {
    if (REPLACABLE_PACKAGES[node.name] && node.isDirect) {
      const info = REPLACABLE_PACKAGES[node.name]
      suggestions.push({
        type: 'replaceable',
        packageName: node.name,
        currentVersion: node.version,
        suggestion: `考虑替换为 ${info.alternative}`,
        reason: info.reason,
        alternative: info.alternative,
      })
    }
  }

  return suggestions
}

export async function analyzeDependencies(
  nodes: DependencyNode[],
  edges: DependencyEdge[],
  directDependencies: string[],
  devDependencies: string[],
  packageJson?: PackageJson
): Promise<AnalysisResult> {
  const circularDependencies = detectCircularDependencies(nodes, edges)
  const duplicatePackages = detectDuplicatePackages(nodes)
  const { vulnerablePackages, nodeVulnerabilities } = checkPackageVulnerabilities(nodes)
  const { outdatedPackages, deprecatedPackages, latestVersions } = await checkLatestVersions(nodes)

  const updatedNodes = nodes.map(node => {
    const updated = { ...node }
    
    if (deprecatedPackages.includes(node.id)) {
      updated.isDeprecated = true
    }
    
    if (vulnerablePackages.includes(node.id)) {
      updated.hasVulnerability = true
      updated.vulnerabilities = nodeVulnerabilities.get(node.id) || []
    }
    
    for (const cycle of circularDependencies) {
      if (cycle.includes(node.id)) {
        const cyclePackages = cycle.filter(id => id !== node.id).map(id => id.split('@')[0])
        updated.circularDependencies = [...new Set([...updated.circularDependencies, ...cyclePackages])]
      }
    }
    
    const latest = latestVersions.get(node.name)
    if (latest) {
      updated.latestVersion = latest
    }
    
    return updated
  })

  const updatedEdges = edges.map(edge => {
    const isCircular = circularDependencies.some(cycle => {
      for (let i = 0; i < cycle.length - 1; i++) {
        if (cycle[i] === edge.source && cycle[i + 1] === edge.target) {
          return true
        }
      }
      if (cycle[cycle.length - 1] === edge.source && cycle[0] === edge.target) {
        return true
      }
      return false
    })
    
    return { ...edge, isCircular }
  })

  const suggestions = generateOptimizationSuggestions(
    updatedNodes,
    updatedEdges,
    circularDependencies,
    duplicatePackages,
    outdatedPackages,
    vulnerablePackages,
    packageJson
  )

  const totalSize = updatedNodes.reduce((sum, node) => sum + node.size, 0)

  return {
    nodes: updatedNodes,
    edges: updatedEdges,
    directDependencies,
    devDependencies,
    circularDependencies,
    outdatedPackages,
    deprecatedPackages,
    vulnerablePackages,
    duplicatePackages,
    suggestions,
    totalSize,
  }
}
