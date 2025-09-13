import { NodeSpec, PlanStep, ConnectionSpec } from "./types";

export interface N8nConnection {
  node: string;
  type: string;
  index: number;
}

export class ConnectionsBuilder {
  buildConnections(nodes: NodeSpec[], plan: PlanStep[]): Record<string, any> {
    console.log('🔗 Building workflow connections...');
    
    const connections: Record<string, any> = {};
    
    try {
      // Build dependency map from plan
      const dependencyMap = this.buildDependencyMap(plan);
      
      // Initialize all nodes with empty connections (n8n requires outbound format)
      for (const node of nodes) {
        connections[node.name] = { main: [] };
      }
      
      // Create outbound connections for each node (source → target format)
      for (const node of nodes) {
        const planStep = plan.find(step => step.id === node.id);
        if (!planStep) continue;
        
        this.buildOutboundConnections(node, planStep, dependencyMap, nodes, connections);
      }
      
      // Special handling for routing nodes (Switch) 
      this.addSwitchOutboundConnections(connections, nodes, plan);
      
      console.log('✅ Connections built successfully');
      return connections;
    } catch (error: any) {
      console.error('Error building connections:', error);
      throw new Error(`Failed to build connections: ${error.message}`);
    }
  }

  private buildDependencyMap(plan: PlanStep[]): Map<string, string[]> {
    const dependencyMap = new Map<string, string[]>();
    
    for (const step of plan) {
      dependencyMap.set(step.id, step.dependencies);
    }
    
    return dependencyMap;
  }

  private buildOutboundConnections(
    sourceNode: NodeSpec,
    planStep: PlanStep, 
    dependencyMap: Map<string, string[]>,
    allNodes: NodeSpec[],
    connections: Record<string, any>
  ): void {
    // Find all nodes that depend on this source node (targets)
    const targetNodeIds: string[] = [];
    
    for (const [nodeId, dependencies] of dependencyMap.entries()) {
      if (dependencies.includes(sourceNode.id)) {
        targetNodeIds.push(nodeId);
      }
    }
    
    if (targetNodeIds.length === 0) {
      return; // No outbound connections
    }

    // Build outbound connections in n8n format: main: [[ { node, type, index } ]]
    if (this.isSwitchNode(sourceNode)) {
      // Switch nodes have multiple output branches (one per condition)
      connections[sourceNode.name].main = this.buildSwitchOutputBranches(sourceNode, targetNodeIds, allNodes);
    } else {
      // Standard nodes have single output that can fan out to multiple targets
      const singleOutputBranch: N8nConnection[] = [];
      
      for (const targetId of targetNodeIds) {
        const targetNode = allNodes.find(n => n.id === targetId);
        if (targetNode) {
          singleOutputBranch.push({
            node: targetNode.name,
            type: 'main',
            index: 0
          });
        }
      }
      
      // All targets go under main[0] for non-router nodes
      connections[sourceNode.name].main = singleOutputBranch.length > 0 ? [singleOutputBranch] : [];
    }
  }

  private buildSwitchOutputBranches(
    switchNode: NodeSpec,
    targetNodeIds: string[],
    allNodes: NodeSpec[]
  ): N8nConnection[][] {
    // Switch nodes need separate output branches for each condition
    const branches: N8nConnection[][] = [];
    
    // Get switch rules/conditions from parameters
    const rules = switchNode.parameters.rules || [];
    const maxBranches = Math.max(rules.length, targetNodeIds.length, 2); // At least 2 branches
    
    for (let i = 0; i < maxBranches; i++) {
      const branchConnections: N8nConnection[] = [];
      
      // Assign target nodes to branches (round-robin if needed)
      if (i < targetNodeIds.length) {
        const targetNode = allNodes.find(n => n.id === targetNodeIds[i]);
        if (targetNode) {
          branchConnections.push({
            node: targetNode.name,
            type: 'main',
            index: 0
          });
        }
      }
      
      branches.push(branchConnections);
    }
    
    return branches;
  }

  private addSwitchOutboundConnections(
    connections: Record<string, any>,
    nodes: NodeSpec[],
    plan: PlanStep[]
  ) {
    // This method is now redundant since switch handling is done in buildOutboundConnections
    // But keeping for backwards compatibility if needed
    return;
  }


  private isSwitchNode(node: NodeSpec): boolean {
    return node.type.includes('switch') || node.type.includes('if');
  }

  // Validate connections structure (updated for outbound format)
  validateConnections(connections: Record<string, any>, nodes: NodeSpec[]): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];
    
    // Check that all source nodes exist and their targets are valid
    for (const [sourceNodeName, nodeConnections] of Object.entries(connections)) {
      if (!nodes.find(n => n.name === sourceNodeName)) {
        errors.push(`Connection references non-existent source node: ${sourceNodeName}`);
        continue;
      }
      
      if (nodeConnections.main && Array.isArray(nodeConnections.main)) {
        // Validate outbound connections: main: [[ { node, type, index } ]]
        for (const outputBranch of nodeConnections.main) {
          if (Array.isArray(outputBranch)) {
            for (const connection of outputBranch) {
              if (!nodes.find(n => n.name === connection.node)) {
                errors.push(`Connection from ${sourceNodeName} references non-existent target node: ${connection.node}`);
              }
            }
          }
        }
      }
    }
    
    // Check that there's at least one trigger node
    const hasTrigger = nodes.some(node => this.isTriggerNode(node));
    if (!hasTrigger) {
      errors.push('Workflow must have at least one trigger node');
    }
    
    // Check for orphaned nodes (except triggers) - need to check if any source connects to them
    const nonTriggerNodes = nodes.filter(node => !this.isTriggerNode(node));
    for (const node of nonTriggerNodes) {
      const hasIncomingConnection = this.hasIncomingConnectionOutbound(node, connections);
      if (!hasIncomingConnection) {
        errors.push(`Node ${node.name} has no incoming connections`);
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  private isTriggerNode(node: NodeSpec): boolean {
    const triggerTypes = ['webhook', 'trigger', 'manual', 'cron', 'telegram'];
    return triggerTypes.some(type => 
      node.type.toLowerCase().includes(type) || 
      node.name.toLowerCase().includes(type)
    );
  }

  private hasIncomingConnectionOutbound(node: NodeSpec, connections: Record<string, any>): boolean {
    // Check if any source node connects to this target node (outbound format)
    for (const [sourceNodeName, nodeConnections] of Object.entries(connections)) {
      if (nodeConnections.main && Array.isArray(nodeConnections.main)) {
        for (const outputBranch of nodeConnections.main) {
          if (Array.isArray(outputBranch)) {
            for (const connection of outputBranch) {
              if (connection.node === node.name) {
                return true;
              }
            }
          }
        }
      }
    }
    return false;
  }

  // Helper method to create a simple linear connection flow
  createLinearFlow(nodes: NodeSpec[]): Record<string, any> {
    const connections: Record<string, any> = {};
    
    for (let i = 1; i < nodes.length; i++) {
      const currentNode = nodes[i];
      const previousNode = nodes[i - 1];
      
      connections[currentNode.name] = {
        main: [{
          node: previousNode.name,
          type: 'main',
          index: 0
        }]
      };
    }
    
    return connections;
  }

  // Helper method for debugging connections
  debugConnections(connections: Record<string, any>): void {
    console.log('🔍 Connection Debug:');
    for (const [nodeName, nodeConnections] of Object.entries(connections)) {
      console.log(`  ${nodeName}:`);
      if (nodeConnections.main) {
        nodeConnections.main.forEach((conn: any, index: number) => {
          if (Array.isArray(conn)) {
            console.log(`    Output ${index}: [${conn.map((c: any) => c.node).join(', ')}]`);
          } else {
            console.log(`    Input: ${conn.node}`);
          }
        });
      }
    }
  }
}