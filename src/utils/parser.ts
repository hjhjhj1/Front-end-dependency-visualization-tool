import type {
  PackageLockJson,
  PackageJson,
  DependencyNode,
  DependencyEdge,
  PackageLockDependency,
} from '../types'

export function parsePackageLock(
  packageLock: PackageLockJson,
  packageJson?: PackageJson
): {
  nodes: DependencyNode[]
  edges: DependencyEdge[]
  directDependencies: string[]
  devDependencies: string[]
} {
  const nodes: Map<string, DependencyNode> = new Map()
  const edges: DependencyEdge[] = []
  const directDependencies: string[] = []
  const devDependencies: string[] = []

  const directDeps = packageJson?.dependencies || {}
  const directDevDeps = packageJson?.devDependencies || {}

  for (const [name, _version] of Object.entries(directDeps)) {
    directDependencies.push(name)
  }

  for (const [name, _version] of Object.entries(directDevDeps)) {
    devDependencies.push(name)
  }

  if (packageLock.lockfileVersion >= 2 && packageLock.packages) {
    parseLockfileV2(packageLock.packages, nodes, edges, directDependencies, devDependencies)
  } else if (packageLock.dependencies) {
    parseLockfileV1(packageLock.dependencies, nodes, edges, directDependencies, devDependencies, '')
  }

  return {
    nodes: Array.from(nodes.values()),
    edges,
    directDependencies,
    devDependencies,
  }
}

function parseLockfileV2(
  packages: Record<string, PackageLockDependency>,
  nodes: Map<string, DependencyNode>,
  edges: DependencyEdge[],
  directDependencies: string[],
  devDependencies: string[]
) {
  const depsMap: Map<string, { version: string; deps: string[]; isDev: boolean }> = new Map()

  for (const [path, pkg] of Object.entries(packages)) {
    if (!path) continue

    const nameMatch = path.match(/node_modules\/([^/]+)$/)
    if (!nameMatch) continue

    const name = nameMatch[1]
    const isDev = pkg.dev === true
    const isDirect = directDependencies.includes(name) || devDependencies.includes(name)

    const deps: string[] = []
    if (pkg.dependencies) {
      for (const [depName, _depVersion] of Object.entries(pkg.dependencies)) {
        deps.push(depName)
      }
    }
    if (pkg.requires) {
      for (const [depName, _depVersion] of Object.entries(pkg.requires)) {
        if (!deps.includes(depName)) {
          deps.push(depName)
        }
      }
    }

    depsMap.set(`${name}@${pkg.version}`, {
      version: pkg.version,
      deps,
      isDev,
    })

    const nodeId = `${name}@${pkg.version}`
    if (!nodes.has(nodeId)) {
      nodes.set(nodeId, {
        id: nodeId,
        name,
        version: pkg.version,
        size: pkg.bundlesize || estimatePackageSize(name, pkg.version),
        isDirect,
        isDev,
        isDeprecated: false,
        hasVulnerability: false,
        vulnerabilities: [],
        circularDependencies: [],
      })
    }
  }

  for (const [nodeId, { deps, isDev }] of depsMap.entries()) {
    for (const depName of deps) {
      const depEntry = findMatchingDependency(depName, depsMap, isDev)
      if (depEntry) {
        edges.push({
          source: nodeId,
          target: depEntry,
          isCircular: false,
        })
      }
    }
  }
}

function parseLockfileV1(
  dependencies: Record<string, PackageLockDependency>,
  nodes: Map<string, DependencyNode>,
  edges: DependencyEdge[],
  directDependencies: string[],
  devDependencies: string[],
  parentPath: string,
  isParentDev: boolean = false
) {
  for (const [name, pkg] of Object.entries(dependencies)) {
    const isDirect = parentPath === '' && (directDependencies.includes(name) || devDependencies.includes(name))
    const isDev = isParentDev || devDependencies.includes(name)
    const nodeId = `${name}@${pkg.version}`

    if (!nodes.has(nodeId)) {
      nodes.set(nodeId, {
        id: nodeId,
        name,
        version: pkg.version,
        size: pkg.bundlesize || estimatePackageSize(name, pkg.version),
        isDirect,
        isDev,
        isDeprecated: false,
        hasVulnerability: false,
        vulnerabilities: [],
        circularDependencies: [],
      })
    }

    if (parentPath) {
      edges.push({
        source: parentPath,
        target: nodeId,
        isCircular: false,
      })
    }

    if (pkg.dependencies) {
      parseLockfileV1(pkg.dependencies, nodes, edges, directDependencies, devDependencies, nodeId, isDev)
    }

    if (pkg.requires) {
      for (const [reqName, _reqVersion] of Object.entries(pkg.requires)) {
        const reqNode = findNodeByName(nodes, reqName)
        if (reqNode) {
          const existingEdge = edges.find(
            (e) => e.source === nodeId && e.target === reqNode.id
          )
          if (!existingEdge) {
            edges.push({
              source: nodeId,
              target: reqNode.id,
              isCircular: false,
            })
          }
        }
      }
    }
  }
}

function findMatchingDependency(
  depName: string,
  depsMap: Map<string, { version: string; deps: string[]; isDev: boolean }>,
  isDev: boolean
): string | null {
  const candidates: string[] = []

  for (const [key] of depsMap.entries()) {
    if (key.startsWith(`${depName}@`)) {
      candidates.push(key)
    }
  }

  if (candidates.length === 0) return null
  if (candidates.length === 1) return candidates[0]

  for (const candidate of candidates) {
    const info = depsMap.get(candidate)
    if (info && info.isDev === isDev) {
      return candidate
    }
  }

  return candidates[0]
}

function findNodeByName(nodes: Map<string, DependencyNode>, name: string): DependencyNode | null {
  for (const node of nodes.values()) {
    if (node.name === name) {
      return node
    }
  }
  return null
}

function estimatePackageSize(name: string, version: string): number {
  let baseSize = 10

  if (name.includes('react') || name.includes('vue') || name.includes('angular')) {
    baseSize = 50
  } else if (name.includes('lodash') || name.includes('ramda')) {
    baseSize = 30
  } else if (name.includes('typescript')) {
    baseSize = 60
  } else if (name.includes('webpack') || name.includes('vite') || name.includes('rollup')) {
    baseSize = 40
  } else if (name.includes('babel')) {
    baseSize = 35
  } else if (name.includes('jest') || name.includes('mocha') || name.includes('vitest')) {
    baseSize = 25
  } else if (name.includes('eslint')) {
    baseSize = 20
  } else if (name.includes('@types/')) {
    baseSize = 5
  }

  const majorVersion = parseInt(version.split('.')[0].replace('^', '').replace('~', ''), 10)
  if (!isNaN(majorVersion)) {
    baseSize = Math.max(5, baseSize + majorVersion * 2)
  }

  return baseSize
}
