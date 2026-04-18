import type { SimulationNodeDatum, SimulationLinkDatum } from 'd3'

export interface PackageLockDependency {
  version: string
  resolved?: string
  integrity?: string
  dependencies?: Record<string, PackageLockDependency>
  dev?: boolean
  optional?: boolean
  peer?: boolean
  requires?: Record<string, string>
  bundlesize?: number
}

export interface PackageLockJson {
  name?: string
  version?: string
  lockfileVersion: number
  requires?: boolean
  packages?: Record<string, PackageLockDependency>
  dependencies?: Record<string, PackageLockDependency>
}

export interface PackageJson {
  name?: string
  version?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
}

export interface DependencyNode extends SimulationNodeDatum {
  id: string
  name: string
  version: string
  size: number
  isDirect: boolean
  isDev: boolean
  isDeprecated: boolean
  hasVulnerability: boolean
  vulnerabilities: Vulnerability[]
  circularDependencies: string[]
  latestVersion?: string
}

export interface DependencyEdge extends SimulationLinkDatum<DependencyNode> {
  source: string | DependencyNode
  target: string | DependencyNode
  isCircular: boolean
}

export interface Vulnerability {
  id: string
  severity: 'critical' | 'high' | 'medium' | 'low'
  title: string
  affectedVersions: string
  fixedVersion?: string
}

export interface OptimizationSuggestion {
  type: 'unused' | 'duplicate' | 'replaceable' | 'outdated'
  packageName: string
  currentVersion: string
  suggestion: string
  reason: string
  alternative?: string
}

export interface AnalysisResult {
  nodes: DependencyNode[]
  edges: DependencyEdge[]
  directDependencies: string[]
  devDependencies: string[]
  circularDependencies: string[][]
  outdatedPackages: string[]
  deprecatedPackages: string[]
  vulnerablePackages: string[]
  duplicatePackages: Record<string, string[]>
  suggestions: OptimizationSuggestion[]
  totalSize: number
}
