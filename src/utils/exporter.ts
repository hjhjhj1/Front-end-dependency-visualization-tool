import type { PackageJson, AnalysisResult } from '../types'
import * as semver from 'semver'

export function generateOptimizedPackageJson(
  originalPackageJson: PackageJson | undefined,
  analysisResult: AnalysisResult
): PackageJson {
  const optimized: PackageJson = {
    ...originalPackageJson,
  }

  if (optimized.dependencies) {
    optimized.dependencies = optimizeDependencies(
      optimized.dependencies,
      analysisResult
    )
  }

  if (optimized.devDependencies) {
    optimized.devDependencies = optimizeDependencies(
      optimized.devDependencies,
      analysisResult
    )
  }

  return optimized
}

function optimizeDependencies(
  deps: Record<string, string>,
  analysisResult: AnalysisResult
): Record<string, string> {
  const optimized: Record<string, string> = {}

  for (const [name, version] of Object.entries(deps)) {
    const nodes = analysisResult.nodes.filter(n => n.name === name)
    
    if (nodes.length > 0) {
      const versions = nodes.map(n => n.version)
      const uniqueVersions = [...new Set(versions)]
      
      if (uniqueVersions.length > 1) {
        const latestVersion = uniqueVersions.reduce((latest, v) => {
          try {
            return semver.gt(v.replace(/^[\^~]/, ''), latest.replace(/^[\^~]/, '')) ? v : latest
          } catch {
            return latest
          }
        }, uniqueVersions[0])
        
        optimized[name] = version.startsWith('^') ? `^${latestVersion.replace(/^[\^~]/, '')}` :
                          version.startsWith('~') ? `~${latestVersion.replace(/^[\^~]/, '')}` :
                          latestVersion
      } else {
        const node = nodes[0]
        if (node.latestVersion) {
          try {
            const currentClean = version.replace(/^[\^~]/, '')
            const latestClean = node.latestVersion.replace(/^[\^~]/, '')
            
            if (semver.lt(currentClean, latestClean)) {
              const majorDiff = semver.diff(currentClean, latestClean)
              
              if (majorDiff === 'major') {
                optimized[name] = version
              } else {
                optimized[name] = version.startsWith('^') ? `^${latestClean}` :
                                  version.startsWith('~') ? `~${latestClean}` :
                                  latestClean
              }
            } else {
              optimized[name] = version
            }
          } catch {
            optimized[name] = version
          }
        } else {
          optimized[name] = version
        }
      }
    } else {
      optimized[name] = version
    }
  }

  return optimized
}

export function downloadPackageJson(packageJson: PackageJson, filename: string = 'package.optimized.json'): void {
  const jsonString = JSON.stringify(packageJson, null, 2)
  const blob = new Blob([jsonString], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  
  URL.revokeObjectURL(url)
}

export function generateAnalysisReport(
  analysisResult: AnalysisResult,
  originalPackageJson?: PackageJson
): string {
  const lines: string[] = []
  
  lines.push('# 依赖分析报告')
  lines.push('')
  lines.push(`**分析时间**: ${new Date().toLocaleString()}`)
  lines.push('')
  
  lines.push('## 概览')
  lines.push('')
  lines.push(`- **总依赖数**: ${analysisResult.nodes.length}`)
  lines.push(`- **直接依赖**: ${analysisResult.directDependencies.length}`)
  lines.push(`- **开发依赖**: ${analysisResult.devDependencies.length}`)
  lines.push(`- **估算总体积**: ${analysisResult.totalSize} KB`)
  lines.push('')
  
  if (analysisResult.vulnerablePackages.length > 0) {
    lines.push('## ⚠️ 安全漏洞')
    lines.push('')
    lines.push(`发现 ${analysisResult.vulnerablePackages.length} 个存在已知安全漏洞的包:`)
    lines.push('')
    
    const vulnerableNodes = analysisResult.nodes.filter(n => n.hasVulnerability)
    for (const node of vulnerableNodes) {
      lines.push(`### ${node.name} (${node.version})`)
      lines.push('')
      for (const vuln of node.vulnerabilities) {
        lines.push(`- **${vuln.severity.toUpperCase()}**: ${vuln.title}`)
        lines.push(`  - 影响版本: ${vuln.affectedVersions}`)
        if (vuln.fixedVersion) {
          lines.push(`  - 已修复版本: ${vuln.fixedVersion}`)
        }
      }
      lines.push('')
    }
  }
  
  if (analysisResult.deprecatedPackages.length > 0) {
    lines.push('## ⚠️ 已废弃的包')
    lines.push('')
    lines.push(`发现 ${analysisResult.deprecatedPackages.length} 个已被标记为废弃的包:`)
    lines.push('')
    
    const deprecatedNodes = analysisResult.nodes.filter(n => n.isDeprecated)
    for (const node of deprecatedNodes) {
      lines.push(`- ${node.name} (${node.version})`)
    }
    lines.push('')
  }
  
  if (analysisResult.circularDependencies.length > 0) {
    lines.push('## ⚠️ 循环依赖')
    lines.push('')
    lines.push(`发现 ${analysisResult.circularDependencies.length} 个循环依赖:`)
    lines.push('')
    
    for (const cycle of analysisResult.circularDependencies) {
      const packageNames = cycle.map(id => id.split('@')[0])
      lines.push(`- ${packageNames.join(' → ')}`)
    }
    lines.push('')
  }
  
  if (Object.keys(analysisResult.duplicatePackages).length > 0) {
    lines.push('## ⚠️ 重复安装的包')
    lines.push('')
    lines.push(`发现 ${Object.keys(analysisResult.duplicatePackages).length} 个包被安装了多个版本:`)
    lines.push('')
    
    for (const [name, versions] of Object.entries(analysisResult.duplicatePackages)) {
      lines.push(`- **${name}**: ${versions.join(', ')}`)
    }
    lines.push('')
  }
  
  if (analysisResult.suggestions.length > 0) {
    lines.push('## 优化建议')
    lines.push('')
    
    const typeLabels: Record<string, string> = {
      outdated: '过期/废弃',
      duplicate: '重复安装',
      replaceable: '可替换',
      unused: '未使用',
    }
    
    const grouped = analysisResult.suggestions.reduce((acc, s) => {
      if (!acc[s.type]) acc[s.type] = []
      acc[s.type].push(s)
      return acc
    }, {} as Record<string, typeof analysisResult.suggestions>)
    
    for (const [type, suggestions] of Object.entries(grouped)) {
      lines.push(`### ${typeLabels[type] || type}`)
      lines.push('')
      
      for (const s of suggestions) {
        lines.push(`- **${s.packageName}**${s.currentVersion ? ` (${s.currentVersion})` : ''}`)
        lines.push(`  - 建议: ${s.suggestion}`)
        lines.push(`  - 原因: ${s.reason}`)
      }
      lines.push('')
    }
  }
  
  if (originalPackageJson) {
    lines.push('---')
    lines.push('')
    lines.push('## 原始 package.json')
    lines.push('')
    lines.push('```json')
    lines.push(JSON.stringify(originalPackageJson, null, 2))
    lines.push('```')
  }
  
  return lines.join('\n')
}

export function downloadReport(report: string, filename: string = 'dependency-analysis-report.md'): void {
  const blob = new Blob([report], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  
  URL.revokeObjectURL(url)
}
